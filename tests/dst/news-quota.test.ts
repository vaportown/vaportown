// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { collectSources, currentItems } from "../../scripts/news-capture.mjs";
import { collectTbpn, scanEpisode, transcriptWindows } from "../../scripts/news-tbpn.mjs";
import { fingerprint, readState, writeState } from "../../scripts/news-state.mjs";
import { quotaAwareModel, resumableModel, REVIEWER, WRITER } from "../../scripts/news-model.mjs";
import { researchLead } from "../../scripts/news-sources.mjs";

const nowMs = Date.parse("2026-06-10T23:45:00Z");
const stamp = new Date(nowMs).toISOString();
const cues = Array.from({ length: 145 }, (_, i) => ({
  start: i * 60, end: (i + 1) * 60, text: "River announced its compiler release number " + i,
}));
const batches = transcriptWindows(cues);
const config = { feedUrl: "podcast", youtubeChannelId: "channel" };
const rss = "<rss><item><guid>news</guid><title>Releases</title><pubDate>" + stamp + "</pubDate>" +
  "<link>https://share.transistor.fm/s/news</link><itunes:duration>8700</itunes:duration></item></rss>";
const feed = { config, nowMs, getText: async (url: string) => ({ text: url === "podcast" ? rss : "<feed/>" }),
  broadcast: async () => ({}) };
const captions = async () => ({ via: "fixture", cues });

function workspace(t: TestContext) {
  const state = mkdtempSync(join(tmpdir(), "news-quota-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  return state;
}

const reset = new Date(nowMs + 60_000).toISOString();
const usage = (remaining: number) => ({ command: { data: { groups: [{ name: "Gemini Models",
  buckets: [{ remaining_fraction: remaining, reset_time: reset }] }] } } });

it("shares one quota check across workers, honors a reset and reads saved work before calling the CLI", async t => {
  const state = workspace(t);
  let now = nowMs, calls = 0, probes = 0;
  const invoke = async () => ({ answer: ++calls });
  const cache = resumableModel(state, "2026-06-10", invoke);
  await cache(WRITER, {}, "previous");
  const guarded = quotaAwareModel({ clock: () => now, invoke, usage: async () => {
    probes++;
    return usage(now === nowMs ? 0 : 1);
  } });
  const run = resumableModel(state, "2026-06-10", guarded);
  assert.deepEqual(await run(WRITER, {}, "previous"), { answer: 1 });
  assert.equal(probes, 0);
  await Promise.all([WRITER, REVIEWER, WRITER].map(name =>
    assert.rejects(run(name, {}, "new"), { code: "GEMINI_QUOTA", resetAt: reset })));
  assert.deepEqual([calls, probes], [1, 1]);
  now += 60_000;
  assert.deepEqual(await run(WRITER, {}, "new"), { answer: 2 });
  assert.deepEqual([calls, probes], [2, 2]);
});

it("rechecks concurrent failures once and preserves ordinary errors when usage is unknown", async () => {
  let calls = 0, probes = 0;
  const model = quotaAwareModel({ clock: () => nowMs,
    usage: async () => usage(++probes === 1 ? 1 : 0),
    invoke: async () => { calls++; throw new Error("No structured output (3)."); } });
  await Promise.all([1, 2].map(() => assert.rejects(model(WRITER, {}, "prompt"), { code: "GEMINI_QUOTA" })));
  await assert.rejects(model(REVIEWER, {}, "other"), { code: "GEMINI_QUOTA" });
  assert.deepEqual([calls, probes], [2, 2]);
  const unknown = quotaAwareModel({ usage: async () => { throw new Error("private usage output"); },
    invoke: async () => { throw new Error("No structured output (3)."); } });
  await assert.rejects(unknown(WRITER, {}, "quota exceeded"), { message: "No structured output (3)." });
});

it("lets the Mission finish the exact timed windows during a quota outage, including a restart", async t => {
  const state = workspace(t);
  let calls = 0, probes = 0;
  const model = quotaAwareModel({ clock: () => nowMs, usage: async () => {
    probes++;
    return usage(0);
  }, invoke: async () => { calls++; throw new Error("Unexpected call"); } });
  const run = () => collectTbpn({ state, ...feed, model,
    scan: (ep: object, options: object) => scanEpisode(ep, { ...options, captions }) });
  const first = await run();
  assert.equal(first.status, "partial");
  const gaps = first.errors[0].pendingWindows;
  assert.equal(gaps.length, batches.length);
  assert.equal(gaps[0].resetAt, reset);
  assert.ok(!JSON.stringify(first).includes(cues.at(-1)!.text));
  assert.deepEqual([calls, probes], [0, 1]);
  const files = gaps.map((gap: { request: string }) => join(state, gap.request));
  for (const [n, path] of files.entries()) {
    const work = readState(path);
    assert.equal(work.output, null);
    assert.equal(statSync(path).mode & 0o777, 0o600);
    assert.ok(work.prompt.includes(batches[n]!.at(-1)!.text));
    const anchor = batches[n]!.at(-1)!.text;
    work.output = { stories: [{ title: anchor, query: anchor, anchor }] };
    writeState(path, work);
  }
  const closing = files.at(-1);
  const valid = readState(closing);
  const damaged = [
    { ...valid, id: "earlier" }, { ...valid, prompt: "Edited transcript" },
    { ...valid, output: { stories: [null] } },
    { ...valid, output: { stories: [{ title: "Extra", query: "invented", anchor: "not in this transcript" }] } },
    { ...valid, output: { stories: [{ title: "Wrong", query: "invented", anchor: "iver announced its compiler releas" }] } },
  ];
  for (const input of ["malformed private answer", ...damaged]) {
    if (typeof input === "string") writeFileSync(closing, input);
    else writeState(closing, input);
    const partial = await run();
    assert.equal(partial.status, "partial");
    assert.equal(partial.items.length, 11);
    assert.equal(partial.lastPublishedAt, null);
    assert.equal(partial.errors[0].pendingWindows[0].request, gaps.at(-1).request);
    assert.ok(!JSON.stringify(partial.errors).includes("private answer"));
  }
  writeState(closing, valid);
  const restored = await run();
  assert.equal(restored.status, "ok");
  assert.equal(restored.lastPublishedAt, stamp);
  assert.equal(restored.items.length, 12);
  assert.equal(restored.items.at(-1).startSeconds, 144 * 60);
  assert.deepEqual(restored.reports[0].missionWindows, gaps.map((g: { window: number }) => g.window));
  assert.deepEqual([calls, probes], [0, 1]);
});

it("keeps the same transcript request if optional chapter hints disappear during recovery", async t => {
  const state = workspace(t);
  const ep = { guid: "chapters", duration: 8700, link: "https://share.transistor.fm/s/news", chapters: "hints" };
  let reads = 0;
  const scan = () => scanEpisode(ep, { state, captions, getText: async () => {
    if (++reads > 1) throw new Error("No chapters");
    return { text: JSON.stringify({ chapters: [{ startTime: 0, endTime: 8700, title: "Compiler releases" }] }) };
  }, model: quotaAwareModel({ clock: () => nowMs, usage: async () => usage(0),
    invoke: async () => assert.fail("No model capacity") }) });
  await assert.rejects(scan(), (error: { pendingWindows: { request: string }[] }) => {
    for (const { request } of error.pendingWindows) {
      const path = join(state, request);
      const work = readState(path);
      assert.ok(work.prompt.includes("Compiler releases"));
      writeState(path, { ...work, output: { stories: [] } });
    }
    return true;
  });
  assert.equal((await scan()).report.missionWindows.length, 12);
  assert.equal(reads, 1);
});

it("keeps the final window pending when the saved result is damaged and the provider fails", async t => {
  const state = workspace(t);
  const last = batches.at(-1)!;
  const cache = join(state, "episodes", fingerprint("news"), "window-" + fingerprint([1, last]) + ".json");
  let offline = false, calls = 0;
  const extract = async (batch: typeof cues) => {
    calls++;
    if (offline) throw new Error();
    const { text, start, end } = batch.at(-1)!;
    return [{ title: text, query: text, start, end }];
  };
  const run = () => collectTbpn({ state, ...feed,
    scan: (ep: object) => scanEpisode(ep, { state, captions, extract }) });
  assert.equal((await run()).items.length, 12);
  const full = readState(cache);
  offline = true;
  for (const bad of ["{", "{}", '{"stories":[]}', JSON.stringify({ ...full, stories: [{ start: -1 }] })]) {
    writeState(join(state, "candidates-tbpn.json"), { lastPublishedAt: null });
    writeFileSync(cache, bad);
    calls = 0;
    const result = await run();
    assert.equal(result.status, "partial");
    assert.equal(result.items.length, 11);
    assert.equal(result.errors[0].pendingWindows[0].window, 12);
    assert.equal(result.lastPublishedAt, null);
    assert.equal(calls, 2);
  }
  offline = false;
  assert.equal((await run()).items.length, 12);
});

it("uses only the saved public documents for source recovery and refuses a fabricated quotation", async t => {
  const state = workspace(t);
  const secret = "private timeline text";
  const url = "https://river.example/releases";
  const candidate = { clusterId: "river", primaryUrl: url, items: [
    { channel: "x-feed", id: "x:1", title: secret, authorHandle: secret, url }] };
  const excerpt = "River ships a compiler for Linux on small systems.";
  let reads = 0;
  const options = { state, shortlistId: "first", model: quotaAwareModel({
    clock: () => nowMs, usage: async () => usage(0), invoke: async () => assert.fail("Gemini is unavailable"),
  }), fetchEvidence: async () => {
    reads++;
    return { title: "River release", publisher: "River", url, extract: (excerpt + " ").repeat(11) };
  }, search: async (query: string) => ({ query, links: [], failed: [] }) };
  const held = await researchLead(candidate, options);
  assert.equal(held.failed, true);
  assert.equal(held.resetAt, reset);
  assert.deepEqual(held.originals, []);
  const path = join(state, held.request);
  const work = readState(path);
  assert.ok(!JSON.stringify([held, work]).includes(secret));
  assert.ok(work.prompt.includes(excerpt));
  const retry = () => researchLead(candidate, { ...options, prepared: held.prepared });
  const original = { index: 0, basis: "Release notes", excerpt };
  writeState(path, { ...work, output: { sources: [{ ...original, excerpt: "This is absent from the release notes." }] } });
  const invalid = await retry();
  assert.equal(invalid.failed, true);
  assert.equal(invalid.request, held.request);
  assert.deepEqual(invalid.originals, []);
  writeState(path, { ...work, output: { sources: [original] } });
  const fixed = await retry();
  assert.equal(fixed.failed, false);
  assert.equal(fixed.originals[0].support, excerpt);
  assert.equal(fixed.request, held.request);
  assert.equal(reads, 1);
  const different = await researchLead(candidate, { ...options, shortlistId: "second" });
  assert.equal(different.failed, true);
  assert.notEqual(different.request, held.request);
  writeState(path, { ...work, output: { sources: [] } });
  const rejected = await retry();
  assert.equal(rejected.failed, false);
  assert.equal(rejected.originals.length, 0);
});

it("retries missing documents and search results separately from a saved source decision", async t => {
  const state = workspace(t);
  const original = "https://river.example/release";
  const unrelated = "https://example.org/roundup";
  const excerpt = "River can compile the Linux kernel with fewer steps.";
  for (const outage of ["search", "document"]) {
    const candidate = { clusterId: outage, primaryUrl: outage === "search" ? unrelated : original,
      items: [{ channel: "hacker-news", title: "River compiler", url: unrelated }] };
    let offline = true, searches = 0;
    const reads: string[] = [];
    const options = { state, shortlistId: "selected", search: async () => {
      searches++;
      if (outage === "search" && offline) throw new Error("Search offline");
      return { links: [{ url: original }], failed: [] };
    }, fetchEvidence: async (url: string) => {
      reads.push(url);
      if (offline && url === original) return null;
      return { url, title: "River", extract: url === original ? excerpt.repeat(10) : "Unrelated news. ".repeat(40) };
    } };
    const model = quotaAwareModel({ clock: () => nowMs, usage: async () => usage(0),
      invoke: async () => assert.fail("No model capacity") });
    const held = await researchLead(candidate, { ...options, model });
    const path = join(state, held.request);
    const saved = readState(path);
    assert.match(saved.prompt, /Unrelated news/);
    assert.ok(!saved.prompt.includes(excerpt));
    // Exercise both a completed local answer and a provider that returns
    // before the Mission has answered the request.
    if (outage === "search") writeState(path, { ...saved, output: { sources: [] } });
    offline = false;
    const retry = { ...options, prepared: held.prepared };
    let checks = 0;
    const found = await researchLead(candidate, { ...retry,
      model: async (_name: string, _schema: object, prompt: string) => {
        checks++;
        if (prompt === saved.prompt) return { sources: [] };
        assert.ok(prompt.includes(excerpt));
        assert.doesNotMatch(prompt, /Unrelated news/);
        return { sources: [{ index: 0, basis: "Release", excerpt }] };
      } });
    assert.equal(found.failed, false);
    assert.equal(found.originals[0].url, original);
    assert.equal(checks, outage === "search" ? 1 : 2);
    assert.equal(searches, outage === "search" ? 2 : 1);
    assert.equal(reads.filter(url => url === unrelated).length, 1);
    assert.equal(reads.filter(url => url === original).length, outage === "document" ? 2 : 1);
    // If quota remains empty, the new evidence needs its own answer.
    writeState(path, { ...saved, output: { sources: [] } });
    const again = await researchLead(candidate, { ...retry, model });
    assert.equal(again.failed, true);
    assert.notEqual(again.request, held.request);
    assert.ok(readState(join(state, again.request)).prompt.includes(excerpt));
    assert.deepEqual(readState(path).output, { sources: [] });
  }
});

it("retains three completed windows when Gemini runs out mid-episode and retries only the other nine", async t => {
  const state = workspace(t);
  assert.equal(batches.length, 12);
  const calls: number[] = [];
  let now = nowMs, probes = 0;
  const model = quotaAwareModel({ clock: () => now,
    usage: async () => usage(++probes === 2 ? 0 : 1),
    invoke: async (_model: string, _schema: object, prompt: string) => {
      const anchor = prompt.split("\n").at(-1);
      const index = batches.findIndex(w => w.at(-1).text === anchor) + 1;
      calls.push(index);
      if (now === nowMs && index > 3) throw new Error("No structured output (3).");
      return { stories: [{ title: anchor, query: anchor, anchor }] };
    } });
  const tbpn = () => collectTbpn({ state, ...feed, model,
    scan: (ep: object, options: object) => scanEpisode(ep, { ...options, captions }) });
  let otherCalls = 0;
  const other = (key: string) => async () => {
    otherCalls++;
    const data = { status: "ok", syncedAt: stamp, items: [] };
    writeState(join(state, "candidates-" + key + ".json"), data);
    return data;
  };
  const jobs = { tbpn, hn: other("hn"), x: other("x") };
  const run = () => collectSources({ state, jobs, clock: () => now, retry: true });
  const candidates = () => readState(join(state, "candidates-tbpn.json"));
  const first = await run();
  assert.equal(first.complete, false);
  assert.equal(candidates().lastPublishedAt, null);
  assert.equal(currentItems(candidates(), nowMs).length, 3);
  assert.equal(first.sources.tbpn.items, 3);
  assert.equal(first.sources.tbpn.errors[0].pendingWindows.length, 9);
  assert.ok(first.sources.tbpn.errors[0].pendingWindows.every((w: { request: string }) => w.request));
  assert.ok(calls.length <= 5, "Only the two calls already in flight can fail.");
  assert.equal(probes, 2);
  assert.equal(candidates().recentEpisodes.length, 0);
  now = Date.parse(reset);
  calls.length = 0;
  const second = await run();
  assert.equal(second.complete, true);
  assert.equal(otherCalls, 2);
  assert.equal(probes, 3);
  assert.deepEqual(calls, [4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(candidates().lastPublishedAt, stamp);
  assert.equal(new Set(candidates().items.map((i: { id: string }) => i.id)).size, 12);
  assert.equal(candidates().items.length, 12);
});
