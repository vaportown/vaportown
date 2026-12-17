// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { collectHn, collectSources, currentItems } from "../../scripts/news-capture.mjs";
import { collectTbpn, episodeCaptions, latestBroadcast, probeVideo, scanEpisode, transcribeMedia,
  transcriptWindows } from "../../scripts/news-tbpn.mjs";
import { checkOriginals, githubIssueEvidence, publisherLinks, researchLead, searchEpisodeLeads } from "../../scripts/news-sources.mjs";
import { fingerprint, readState, writeState } from "../../scripts/news-state.mjs";
import { buildVerifiedSources, draftStory, reviewDraft } from "../../scripts/news-draft.mjs";
import { resumableModel, REVIEWER, WRITER } from "../../scripts/news-model.mjs";
import { parseSeeds } from "../support/dst-seeds.ts";

const nowMs = Date.parse("2026-12-15T23:45:00Z");
const timestamp = new Date(nowMs).toISOString();
const second = nowMs / 1000;
function workspace(t: TestContext) {
  const state = mkdtempSync(join(tmpdir(), "news-faults-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  return state;
}

it("retries only missing transcript windows and retains the closing story across a restart", async t => {
  const state = workspace(t);
  const cues = Array.from({ length: 80 }, (_, i) =>
    ({ start: i * 60, end: (i + 1) * 60, text: "Story about compiler " + i }));
  const windows = transcriptWindows(cues);
  assert.ok(windows.length > 4);
  for (const seed of parseSeeds(8)) {
    const ep = { guid: "show-" + seed, duration: 4800, link: "https://share.transistor.fm/s/episode",
      title: "Developer news", publishedAt: timestamp };
    const fault = windows[Math.abs(seed % windows.length)]![0].start;
    let reads = 0, failing = true;
    const calls: number[] = [];
    const captions = async () => {
      reads++;
      return { via: "fixture", cues };
    };
    const extract = async (batch: typeof cues) => {
      calls.push(batch[0]!.start);
      if (failing && batch[0]!.start === fault) throw new Error("temporarily offline");
      const { start, end, text } = batch.at(-1)!;
      return [{ title: text, query: text, start, end }];
    };
    await assert.rejects(scanEpisode(ep, { state, captions, extract }), /Unprocessed windows/, "seed " + seed);
    assert.equal(calls.length, windows.length + 1);
    calls.length = 0;
    failing = false;
    const { items, report } = await scanEpisode(ep, { state, captions, extract });
    assert.deepEqual(calls, [fault]);
    assert.equal(reads, 1);
    assert.equal(report.lastCue, ep.duration);
    assert.equal(items.length, windows.length);
    assert.equal(items.at(-1).discussionUrl, ep.link + "#t=1h19m0s");
    assert.deepEqual((await scanEpisode(ep, { state, captions, extract })).items, items);
    assert.equal(calls.length, 1);
  }
});

it("does not advance across a missed program, count clips, or skip a late publisher upload", async t => {
  const state = workspace(t);
  const config = { feedUrl: "podcast", youtubeChannelId: "channel" };
  const when = (i: number) => new Date(nowMs - (5 - i) * 3600000);
  const episode = (i: number) => "<item><guid>" + i + "</guid><title>Episode " + i + "</title><pubDate>" +
    when(i).toUTCString() + "</pubDate><link>https://share.transistor.fm/s/id" + i +
    "</link><itunes:duration>3600</itunes:duration></item>";
  const configXml = (n: number) => "<rss>" + Array.from({ length: n }, (_, i) => episode(i)).reverse().join("") + "</rss>";
  let fail = true, pending = true, count = 4;
  const scan = async ({ guid, publishedAt }: { guid: string; publishedAt: string }) => {
    if (guid === "1" && fail) throw new Error("offline");
    return { items: [{ id: guid, episodeGuid: guid }], report: { guid, publishedAt } };
  };
  const broadcast = async () => pending ? { pending: "live" } : {};
  const getText = async (key: string) => ({ text: key === "podcast" ? configXml(count) : "<feed/>" });
  const run = () => collectTbpn({ state, nowMs, config, scan, getText, broadcast, maxEpisodes: 3 });
  const partial = await run();
  assert.equal(partial.status, "partial");
  assert.equal(partial.remaining, 1);
  assert.equal(partial.lastPublishedAt, when(0).toISOString());
  assert.equal(partial.pending, "live");
  fail = pending = false;
  const restored = await run();
  assert.equal(restored.lastPublishedAt, when(3).toISOString());
  assert.equal(restored.status, "ok");
  assert.deepEqual(restored.items.map(i => i.id).sort(), ["0", "1", "2", "3"]);
  assert.equal((await run()).reports.length, 0);
  count = 5;
  assert.equal((await run()).items.length, 5);

  const xml = "<feed><entry><title>Live</title><published>" + timestamp +
    "</published><yt:videoId>abcdefghijk</yt:videoId></entry></feed>";
  const probe = (status: string, duration = 3600) => async () => ({ link: "video", status, duration });
  assert.deepEqual(await latestBroadcast(xml, "channel", nowMs - 1, probe("post_live")), { pending: "video" });
  assert.deepEqual(await latestBroadcast(xml, "channel", nowMs - 1, probe("was_live", 70)), {});
  const complete = await latestBroadcast(xml, "channel", nowMs - 1, probe("was_live"));
  assert.equal(complete.episode.guid, "youtube-abcdefghijk");
  await assert.rejects(probeVideo("abcdefghijk", "channel", async () => "abcdefghijk other was_live 3600"), /does not belong/);
});

it("keeps a newer broadcast eligible past a podcast clip and retries an unavailable video index", async t => {
  const state = workspace(t);
  const config = { feedUrl: "feed", youtubeChannelId: "verified" };
  const ago = (hours: number) => new Date(nowMs - hours * 3_600_000);
  const episode = (guid: string, hours: number, seconds: number) =>
    "<item><guid>" + guid + "</guid><title>Show</title><pubDate>" + ago(hours).toUTCString() +
    "</pubDate><link>https://share.transistor.fm/s/" + guid + "</link><itunes:duration>" +
    seconds + "</itunes:duration></item>";
  const feed = "<rss>" + episode("clip", 1, 60) + episode("full", 23, 7200) + "</rss>";
  const xml = "<feed><entry><title>Show</title><published>" + ago(3).toISOString() +
    "</published><yt:videoId>abcdefghijk</yt:videoId></entry></feed>";
  let offline = true;
  const getText = async (url: string) => {
    if (url !== "feed" && offline) throw new Error("unavailable");
    return { text: url === "feed" ? feed : xml };
  };
  const broadcast = (text: string, channel: string, since: number) =>
    latestBroadcast(text, channel, since, async () => ({ status: "was_live", duration: 7200, link: "video" }));
  const scan = async (report: { guid: string }) => ({ report, items: [{ id: report.guid, episodeGuid: report.guid }] });
  const run = () => collectTbpn({ state, nowMs, config, getText, broadcast, scan });
  const first = await run();
  assert.equal(first.status, "partial");
  assert.equal(first.videoError, "unavailable");
  assert.equal(first.lastPublishedAt, ago(23).toISOString());
  offline = false;
  const second = await run();
  assert.equal(second.status, "ok");
  assert.deepEqual(second.items.map(i => i.id), ["full", "youtube-abcdefghijk"]);
  assert.equal(second.lastPublishedAt, first.lastPublishedAt);
});

it("uses captions first, falls back to the official recording and cleans up audio even on failure", async t => {
  const state = workspace(t);
  const model = join(state, "model");
  writeFileSync(model, "fixture");
  const ep = { link: "https://www.youtube.com/watch?v=abcdefghijk", youtube: true, vtt: "feed", duration: 40 };
  const valid = "WEBVTT\n\n00:00:00.000 --> 00:00:40.000\nall of the show";
  const short = valid.replace("40.000", "04.000");
  for (const fault of ["none", "feed", "subtitles", "audio", "whisper"]) {
    const calls: string[] = [];
    let work = "";
    const exec = async (bin: string, args: string[], dir: string, timeout: number) => {
      assert.ok(timeout > 0 && timeout <= 1800000);
      work = dir;
      calls.push(bin);
      if (args.includes("--write-auto-subs")) writeFileSync(join(dir, "show.en.vtt"), fault === "feed" ? valid : short);
      else if (bin === "yt-dlp") {
        if (fault === "audio") throw new Error("download failed");
        writeFileSync(join(dir, "recording.webm"), "media");
      } else if (bin === "whisper-cli") writeFileSync(join(dir, "show.vtt"), fault === "whisper" ? short : valid);
    };
    const promise = episodeCaptions(ep, async () => ({ text: fault === "none" ? valid : short }),
      () => transcribeMedia(ep, { exec, model }));
    if (fault === "whisper" || fault === "audio") await assert.rejects(promise, /Incomplete|download failed/);
    else assert.equal((await promise).cues[0].end, 40);
    if (fault === "none") assert.deepEqual(calls, []);
    else assert.equal(existsSync(work), false);
    if (fault === "feed") assert.deepEqual(calls, ["yt-dlp"]);
    if (fault === "subtitles") assert.deepEqual(calls, ["yt-dlp", "yt-dlp", "ffmpeg", "whisper-cli"]);
  }
  await assert.rejects(transcribeMedia({ audio: "https://attacker.invalid/file" }, { model }), /official/);
});

it("recovers a looping transcript from the same recording and never promotes a second failed decode", async t => {
  const state = workspace(t);
  const model = join(state, "model");
  writeFileSync(model, "fixture");
  const ep = { link: "https://www.youtube.com/watch?v=abcdefghijk", youtube: true, duration: 100,
    guid: "looping", title: "News", publishedAt: timestamp, vtt: "feed" };
  const time = (i: number) => new Date(i * 1000).toISOString().slice(11, 23);
  const stuck = Array.from({ length: 25 }, (_, i) => ({
    start: i * 4, end: (i + 1) * 4, text: "A sentence keeps repeating.",
  }));
  const vtt = (healthy: boolean) => "WEBVTT\n\n" + stuck.map(({ start, end, text }, i) =>
    time(start) + " --> " + time(end) + "\n" + (healthy ? "News item " + i : text)).join("\n\n");
  const cache = join(state, "episodes", fingerprint(ep.guid), "captions.json");
  writeState(cache, { link: ep.link, via: "cached", duration: ep.duration, cues: stuck });
  let fail = true;
  const calls: string[] = [];
  const work = new Set<string>();
  const exec = async (bin: string, args: string[], dir: string) => {
    work.add(dir);
    calls.push(bin);
    if (args.includes("--write-auto-subs")) writeFileSync(join(dir, "show.en.vtt"), vtt(false));
    else if (bin === "yt-dlp") writeFileSync(join(dir, "recording.webm"), "media");
    else if (bin === "whisper-cli") {
      const reset = args.includes("-mc") && args[args.indexOf("-mc") + 1] === "0";
      writeFileSync(join(dir, args[args.indexOf("-of") + 1] + ".vtt"), vtt(reset && !fail));
    }
  };
  const captions = () => episodeCaptions(ep, async () => ({ text: vtt(false) }), () => transcribeMedia(ep, { exec, model }));
  const extract = async (cues: typeof stuck) => {
    assert.equal(cues[12]!.text, "News item 12");
    return [{ title: "A recovered story", query: "Example release", start: 48, end: 52 }];
  };
  const run = () => scanEpisode(ep, { state, captions, extract });
  await assert.rejects(run, /Repeated transcript/);
  const attempt = ["yt-dlp", "yt-dlp", "ffmpeg", "whisper-cli", "whisper-cli"];
  assert.deepEqual(calls, attempt);
  fail = false;
  const result = await run();
  assert.equal(result.items[0].startSeconds, 48);
  assert.match(result.report.via, /context reset/);
  assert.deepEqual(await run(), result);
  assert.deepEqual(calls, [...attempt, ...attempt]);
  for (const dir of work) assert.equal(existsSync(dir), false);
});

it("splits a busy HN archive, pages both halves, deduplicates top and new and replays failures", async t => {
  const state = workspace(t);
  const file = join(state, "candidates-hn.json");
  const prior = new Date(nowMs - 4 * 86400000).toISOString();
  for (const seed of parseSeeds(8)) {
    writeState(file, { lastWindowEnd: prior });
    const fault = Math.abs(seed % 4);
    let damaged = true, split = false;
    const ranges: string[] = [];
    const getText = async (url: string) => {
      const json = (x: unknown) => ({ text: JSON.stringify(x) });
      if (url.includes("algolia")) {
        if (damaged && fault === 0) throw new Error("outage");
        const query = new URL(url).searchParams;
        if (!split) {
          split = true;
          return json({ nbHits: 1705, nbPages: 18, hits: [] });
        }
        const filters = query.get("numericFilters")!;
        ranges.push(filters + ":" + query.get("page"));
        const id = 30 + ranges.length;
        return json({ nbHits: 2, nbPages: 2, hits: [id, 9].map(objectID =>
          ({ objectID, title: "Release " + objectID, created_at_i: second - 100, points: 80,
            url: "https://project.example/" + objectID })) });
      }
      if (url.endsWith("topstories.json")) return json(damaged && fault === 1 ? [] : [8, 9]);
      if (url.endsWith("newstories.json")) return json(damaged && fault === 2 ? null : [9, 10]);
      const id = Number(/(\d+)\.json$/.exec(url)![1]);
      if (damaged && fault === 3 && id === 8) throw new Error("timeout");
      return json({ id, type: "story", title: "Story", deleted: id === 9, score: 50, time: second - 250,
        url: "https://project.example/" + id });
    };
    const run = () => collectHn({ state, nowMs, minScore: 35, getText });
    const partial = await run();
    assert.equal(partial.status, "partial", "seed " + seed);
    assert.equal(readState(file).lastWindowEnd, prior);
    assert.equal(partial.windowStart, prior);
    assert.ok(!partial.items.some(i => i.id === "hn:9"));
    split = damaged = false;
    ranges.length = 0;
    const recovered = await run();
    assert.equal(recovered.status, "ok");
    assert.equal(recovered.lastWindowEnd, timestamp);
    assert.equal(new Set(ranges).size, 4);
    assert.equal(recovered.items.length, 6);
    assert.equal(new Set(recovered.items.map(i => i.id)).size, 6);
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.equal(currentItems(recovered, nowMs).length, 6);
    assert.deepEqual(currentItems(recovered, nowMs, nowMs + 1), []);
  }
});

it("does not mistake old captures or a partial collection for a completed run", async t => {
  const state = workspace(t);
  const file = join(state, "coverage.json");
  writeState(file, { finishedAt: timestamp, complete: true });
  const pending = Promise.withResolvers<void>();
  const result = collectSources({ state, clock: () => nowMs, jobs: {
    tbpn: async () => { await pending.promise; return { status: "ok", items: [1] }; },
    hn: async () => { throw new Error("offline"); },
    x: async () => ({ status: "needs_login", items: [] }),
  } });
  assert.equal(readState(file).finishedAt, undefined);
  pending.resolve();
  const report = await result;
  assert.equal(report.complete, false);
  assert.equal(report.sources.tbpn.items, 1);
  assert.equal(report.sources.hn.status, "failed");
  assert.equal(report.sources.x.status, "needs_login");
  assert.equal(readState(file).finishedAt, timestamp);
  assert.deepEqual(currentItems({ status: "ok", scannedAt: timestamp, items: [] }, nowMs + 90000000), []);
});


it("resumes only matching captures in the same pass and refreshes all three after six hours", async t => {
  const state = workspace(t);
  let now = nowMs;
  const calls: string[] = [];
  const capture = (key: string) => async () => {
    calls.push(key);
    const data = { status: "ok", syncedAt: new Date(now).toISOString(), items: [key] };
    writeState(join(state, "candidates-" + key + ".json"), data);
    return data;
  };
  const jobs = { tbpn: capture("tbpn"), hn: capture("hn"), x: capture("x") };
  const clock = () => now;
  const retry = () => collectSources({ state, jobs, clock, retry: true });
  assert.equal((await collectSources({ state, jobs: { tbpn: jobs.tbpn, hn: jobs.hn }, clock })).complete, false);
  now += 60_000;
  const full = await retry();
  assert.equal(full.complete, true);
  assert.equal(full.startedAt, timestamp);
  assert.deepEqual(calls.splice(0), ["tbpn", "hn", "x"]);
  const file = join(state, "coverage.json");
  writeState(file, { startedAt: timestamp, sources: { ...full.sources, hn: { status: "failed" } } });
  await retry();
  assert.deepEqual(calls.splice(0), ["hn"]);
  const changed = join(state, "candidates-tbpn.json");
  writeState(changed, { ...readState(changed), items: [] });
  rmSync(join(state, "candidates-x.json"));
  await retry();
  assert.deepEqual(calls.splice(0), ["tbpn", "x"]);
  now = nowMs + 6 * 3_600_000;
  assert.equal((await retry()).startedAt, new Date(now).toISOString());
  assert.deepEqual(calls, ["tbpn", "hn", "x"]);
});

it("searches each segment, retries incomplete lookups and never exports a private post as a query", async t => {
  const state = workspace(t);
  const url = "https://river.example/compiler";
  const items = Array.from({ length: 6 }, (_, i) => ({
    id: "tbpn:" + i, channel: "tbpn", title: "River compiler update number " + i, url: "https://share.transistor.fm/s/show",
    discussionUrl: "https://share.transistor.fm/s/show#t=" + i + "m1s", searchQuery: "River compiler package release highlights " + i,
  }));
  let failed = true;
  const queries: string[] = [];
  const search = async (query: string) => {
    queries.push(query);
    const hit = { title: "River compiler package release", url };
    return { query, links: query.length > 23 ? [] : [hit], failed: failed ? ["web search"] : [] };
  };
  const run = () => searchEpisodeLeads({ state, items, hn: [], search, clock: () => nowMs });
  assert.ok((await run()).every(item => item.url === url));
  assert.equal(queries.length, 12);
  failed = false;
  await run();
  assert.equal(queries.length, 24);
  await run();
  assert.equal(queries.length, 24);
  const index = readState(join(state, "episode-research.json"));
  assert.equal(Object.keys(index).length, items.length);
  assert.deepEqual(index["tbpn:5"].failed, []);
  assert.equal(index["tbpn:5"].segment, items[5]!.discussionUrl);

  const secret = "private hidden timeline content";
  const candidate = { primaryUrl: url, title: secret, items: [{ channel: "x-feed", title: secret,
    summaryText: secret, authorHandle: secret, id: "x:9", url, discussionUrl: "https://x.com/name/status/9" }] };
  const first = { url, title: "River compiler release", extract: "The compilers ship with two new options. ".repeat(14) };
  const audit = async (query: string, docs: unknown[]) => {
    assert.equal(query, first.title);
    assert.ok(!JSON.stringify(docs).includes(secret));
    return [];
  };
  const report = await researchLead(candidate, { state, search, fetchEvidence: async () => first, audit });
  assert.equal(queries.at(-1), first.title);
  assert.ok(!JSON.stringify(report).includes(secret));
  const blocked = await researchLead(candidate, { state, fetchEvidence: async () => null,
    search: () => assert.fail("No search may be based on a post"), audit });
  assert.equal(blocked.reason, "Linked public document unavailable");
  assert.equal(blocked.failed, true);
  assert.deepEqual(blocked.unavailable, [url]);
  assert.ok(!JSON.stringify(blocked).includes(secret));
});

it("keeps recent fixes and exact comment links when a long GitHub thread outgrows the extract", async () => {
  const url = "https://github.com/river/compiler/issues/34";
  const api = "https://api.github.com/repos/river/compiler/issues/34";
  const comments = Array.from({ length: 25 }, (_, index) => ({
    id: index + 1, issue_url: api, user: { login: "reporter" }, updated_at: timestamp,
    body: (index === 24 ? "The maintainer shipped the fix" : "Older report " + (index + 1)) + ".".repeat(4000),
  }));
  const calls: string[] = [];
  const getText = async (address: string) => {
    calls.push(address);
    const page = Number(new URL(address).searchParams.get("page"));
    if (address === api) return { text: JSON.stringify({ title: "Background writes", number: 34,
      state: "open", user: { login: "author" }, created_at: timestamp, updated_at: timestamp,
      body: "Large initial report".repeat(4000), comments: comments.length }) };
    if (address.endsWith("/comments/3")) return { text: JSON.stringify(comments[2]) };
    if (page) return { text: JSON.stringify(comments.slice((page - 1) * 8, page * 8)) };
    throw new Error("unavailable");
  };
  const issue = await githubIssueEvidence(url, getText);
  assert.ok(issue.extract.length < 10000);
  assert.match(issue.extract, /maintainer shipped the fix/);
  assert.match(issue.extract, /Older report 20/);
  assert.doesNotMatch(issue.extract, /Older report 19/);
  assert.deepEqual(calls, [api, api + "/comments?per_page=8&page=3", api + "/comments?per_page=8&page=4"]);
  const exact = url + "#issuecomment-3";
  const anchored = await githubIssueEvidence(exact, getText);
  assert.equal(anchored.url, exact);
  assert.match(anchored.extract, /Older report 3/);
  comments[2]!.issue_url = api + "9";
  assert.equal(await githubIssueEvidence(exact, getText), null);
  assert.equal(await githubIssueEvidence(url + "#issuecomment-4", getText), null);
  assert.equal(await githubIssueEvidence("https://example.org/path", getText), undefined);
});

it("distinguishes unavailable originals from editorial rejections and keeps working sources", async t => {
  const state = workspace(t);
  const url = "https://river.example/releases";
  const candidate = { primaryUrl: url, items: [{ channel: "hacker-news", title: "River release", id: "hn:1", url }] };
  const primary = { url, title: "River release", extract: "We released a new version of River. ".repeat(13) };
  let offline = true;
  const search = async (query: string) => {
    if (offline) throw new Error("Provider error containing private context");
    return { query, links: [], failed: [] };
  };
  const fetchEvidence = async () => { throw new Error("Response containing private context"); };
  const incomplete = await researchLead(candidate, { state, search, fetchEvidence });
  assert.equal(incomplete.failed, true);
  assert.deepEqual(incomplete.unavailable, [url]);
  assert.deepEqual(incomplete.results.failed, ["search unavailable"]);
  assert.ok(!JSON.stringify(incomplete).includes("private context"));
  const options = { state, search, fetchEvidence: async () => primary };
  const found = await researchLead(candidate, { ...options, audit: async () => [primary] });
  assert.deepEqual(found.originals, [primary]);
  assert.equal(found.failed, false);
  const audit = async () => [];
  assert.equal((await researchLead(candidate, { ...options, audit })).failed, true);
  offline = false;
  const rejected = await researchLead(candidate, { ...options, audit });
  assert.equal(rejected.failed, false);
  assert.equal(rejected.reason, "No matching original document");
  const recovered = await researchLead(candidate, { ...options, audit: async () => [primary] });
  assert.equal(recovered.failed, false);
  assert.deepEqual(recovered.unavailable, []);
  assert.deepEqual(recovered.originals, [primary]);
});

it("holds unsupported work, binds every review to the evidence and resumes after a model interruption", async t => {
  const state = workspace(t);
  const config = JSON.parse(readFileSync("news/config.json", "utf8"));
  const archive = JSON.parse(readFileSync("news/topics.json", "utf8"));
  const excerpt = "A paid River account is required to sign Linux modules.";
  const doc = { url: "https://river.example/releases/1", title: "River compiler release", publisher: "River",
    kind: "release", extract: excerpt + " Median build time was 32 seconds on the test host. " +
      "The River team released a compiler that builds Linux modules on Mac. ".repeat(11) };
  const support = "The River team released a compiler that builds Linux modules on Mac.";
  const originals = await checkOriginals("Release", [doc], async () => ({ sources: [
    { index: 9, basis: "wrong", excerpt: support },
    { index: 0, basis: "invented", excerpt: "The document does not include this sentence." },
    { index: 0, basis: "first party", excerpt: support },
  ] }));
  assert.equal(originals.length, 1);
  assert.equal(originals[0].basis, "first party");
  const secret = "Private account detailed post";
  const item = { originals, evidenceId: fingerprint(originals),
    candidate: { pillar: "systems-and-verification", channels: ["x-feed", "tbpn"], isSerendipitySlot: false,
      items: [{ channel: "x-feed", title: secret, discussionUrl: "https://x.com/private" },
        { channel: "tbpn", title: "Brief discussion", startSeconds: 62, publishedAt: timestamp,
          discussionUrl: "https://share.transistor.fm/s/first#t=1m2s" }] } };
  assert.throws(() => buildVerifiedSources({ ...item, evidenceId: "bad" }), /changed/);
  const altered = [{ ...originals[0], support: "There was a different claim in the original." }];
  assert.throws(() => buildVerifiedSources({ ...item, originals: altered, evidenceId: fingerprint(altered) }), /unsupported/);
  const sources = buildVerifiedSources(item);
  assert.equal(sources.length, 2);
  assert.equal(sources[1].title, "Episode at 1:02");
  assert.equal((await reviewDraft({}, originals, async () => ({ approved: false, issues: [] }))).length, 1);
  assert.equal((await reviewDraft({}, originals, async () => ({ issues: [] }))).length, 1);
  assert.equal((await reviewDraft({}, originals, async () => ({ approved: true, issues: ["wrong date"] })))[0], "wrong date");

  const ids = ["src-1"];
  const passage = "Signing those modules requires a paid account.";
  const fixture = { sourceIds: ids, slug: "new-report", tables: [], faqs: [], post: { summary: secret },
    title: "River builds Linux modules on a Mac", primaryEntity: "River", entities: ["River"],
    targetQuery: "River compiler Mac", dek: "River reports a median build time of 32 seconds on its test host.",
    seoDescription: "The River compiler can build Linux modules on a Mac. Check which account you need before you sign the modules.",
    directAnswer: "You can use River on a Mac to build Linux modules. " + passage,
    sections: [{ heading: "Build time", paragraphs: ["River measured a median of 32 seconds per build."], sourceIds: ids }],
    limits: "River timed builds on its own test host." };
  const finding = { kind: "exception", sourceId: ids[0], passage, excerpt,
    decision: "Use a paid River account for a release that needs signed modules." };
  const approve = (prompt: string) => ({ approved: true, issues: [], finding,
    reviewId: JSON.parse(prompt.split("\n").at(-1)!).reviewId });
  const date = "2026-12-15";
  const vars = { config, archive: { ...archive, topics: [] }, date };
  const calls: string[] = [];
  let fault = true, reviewPath = "";
  const invoke = async (name: string, schema: unknown, prompt: string) => {
    calls.push(name);
    assert.ok(!prompt.includes(secret));
    if (name === WRITER) return fixture;
    if (fault) throw new Error("timeout");
    reviewPath = join(state, "working", date, fingerprint([date, name, schema, prompt]) + ".json");
    return approve(prompt);
  };
  const model = resumableModel(state, date, invoke);
  const local = await draftStory(item, { ...vars, model });
  assert.equal(local.topic, undefined);
  assert.ok(local.proposal, JSON.stringify(local.issues));
  assert.equal(local.proposal.review, undefined);
  assert.equal(local.proposal.figures, undefined);
  assert.equal(local.proposal.post, undefined);
  const timing = local.figures.find(row => row.field === "dek");
  assert.match(timing.passages[0].text, /Median build time was 32 seconds/);
  assert.ok(!JSON.stringify(local.figures).includes(secret));
  assert.ok(!JSON.stringify(local.proposal).includes("Median build time"));
  assert.deepEqual(local.issues, []);
  assert.deepEqual(calls, [WRITER]);
  const enable = { ...vars, model, externalReview: true };
  await assert.rejects(draftStory(item, enable), /timeout/);
  fault = false;
  const approved = await draftStory(item, enable);
  assert.deepEqual(calls, [WRITER, REVIEWER, REVIEWER]);
  assert.deepEqual(approved.issues, []);
  assert.equal(approved.topic.review.reviewer, "Gemini 4 Carbon");
  assert.equal(approved.topic.review.draftedBy, "Gemini 4 Neon");
  assert.equal(approved.topic.directAnswer, fixture.directAnswer);
  assert.equal(statSync(reviewPath).mode & 0o777, 0o600);
  const evidence = readState(reviewPath).output;
  assert.deepEqual(evidence.finding, finding);
  const { review, ...article } = approved.topic;
  assert.equal(evidence.reviewId, fingerprint([article, originals]));
  assert.ok(!JSON.stringify(approved).includes(excerpt));
  assert.ok(!JSON.stringify(approved).includes(finding.decision));
  assert.ok(!JSON.stringify(approved).includes(evidence.reviewId));
  assert.equal(approved.topic.figures, undefined);
  assert.ok(!JSON.stringify(approved.topic).includes("Median build time"));
  const duplicate = await draftStory(item, { ...enable, archive: { ...archive, topics: [approved.topic] } });
  assert.equal(duplicate.topic, undefined);
  assert.match(duplicate.issues[0], /Already covered/);
  const bad = await draftStory(item, { ...enable, model: async name =>
    name === WRITER ? { ...fixture, targetQuery: {}, entities: [42] } : assert.fail("invalid shape escaped") });
  assert.equal(bad.topic, undefined);
  assert.match(bad.issues[0], /Incomplete draft/);
  const refusal = await draftStory(item, { ...enable, model: async name =>
    name === WRITER ? fixture : { approved: false, issues: [] } });
  assert.equal(refusal.topic, undefined);
  assert.match(refusal.issues[0], /did not approve/);
  for (const [override, reason] of [
    [{ finding: undefined }, /exception|scope/],
    [{ finding: { ...finding, sourceId: "tbpn" } }, /primary source/],
    [{ finding: { ...finding, excerpt: "No account is needed to sign Linux modules." } }, /excerpt/],
    [{ finding: { ...finding, passage: "Any River account can sign the modules." } }, /passage/],
    [{ issues: ["The guide contradicts this claim."] }, /contradicts/],
  ] as const) {
    const attempted: string[] = [];
    const held = await draftStory(item, { ...enable, model: async (name: string, _schema: unknown, prompt: string) => {
      attempted.push(name);
      return name === WRITER ? fixture : { ...approve(prompt), ...override };
    } });
    assert.equal(held.topic, undefined);
    assert.match(held.issues[0], reason);
    assert.deepEqual(attempted, [WRITER, REVIEWER]);
  }

  // A cached answer to the first review must not authorize a revised version.
  const title = "River can build Linux modules on macOS";
  for (const replay of [true, false]) {
    let oldApproval: ReturnType<typeof approve> | undefined;
    const revise = async (name: string, _schema: unknown, prompt: string) => {
      if (name === WRITER) return oldApproval ? { ...fixture, title } : fixture;
      if (oldApproval) return replay ? oldApproval : approve(prompt);
      oldApproval = approve(prompt);
      return { ...oldApproval, approved: false, issues: ["Identify the host system in the headline."] };
    };
    const result = await draftStory(item, { ...enable, model: revise });
    if (replay) {
      assert.equal(result.topic, undefined);
      assert.match(result.issues[0], /fresh review/);
    } else {
      assert.deepEqual(result.issues, []);
      assert.equal(result.topic.title, title);
    }
  }

  // Even a replacement that keeps the quoted sentence changes the evidence.
  for (const stage of [WRITER, REVIEWER]) {
    const changed = structuredClone(item);
    const swap = async (name: string, _schema: unknown, prompt: string) => {
      if (name === stage) changed.originals = [{ ...originals[0], extract: doc.extract + " Correction pending." }];
      return name === WRITER ? fixture : approve(prompt);
    };
    await assert.rejects(draftStory(changed, { ...enable, model: swap }), /Evidence changed/);
  }
});

it("reads recent RSS and Atom entries, isolates failed publishers and keeps old hits for manual follow-up", async t => {
  const state = workspace(t);
  const url = "https://river.example/news/compiler";
  const date = (offset: number) => new Date(nowMs + offset * 86400000).toISOString();
  const feeds = ["release", "atom", "down", "unused"].map(name => ({ name: "River",
    terms: name === "unused" ? ["other"] : ["River"], url: "https://river.example/" + name }));
  const items = [{ id: "show", searchQuery: "River compiler portability", title: "River compiler update",
    url: "https://share.transistor.fm/s/show", discussionUrl: "https://share.transistor.fm/s/show#t=30m0s" }];
  const calls: string[] = [];
  const getText = async (page: string) => {
    calls.push(page);
    if (page.endsWith("down")) throw new Error("offline");
    if (page.endsWith("atom")) return { text: '<feed><entry><title>River developer tools</title><link href="' +
      url + '/cli"/><updated>' + date(-1) + "</updated></entry></feed>" };
    const item = (link: string, days: number) => "<item><title>River compiler portability</title><link>" +
      link + "</link><description>A release</description><pubDate>" + date(days) + "</pubDate></item>";
    return { text: "<rss><channel>" + item(url, 0) + item(url + "/old", -30) + item(url + "/future", 1) +
      item("https://other.example/fake", 0) + "</channel></rss>" };
  };
  const catalog = await publisherLinks(feeds, items, { getText, nowMs });
  assert.equal(calls.length, 3);
  assert.deepEqual(catalog.links.map(l => l.url), [url, url + "/cli"]);
  assert.deepEqual(catalog.unavailable, ["River"]);
  const search = async (query: string) => ({ query, failed: [], links: [
    { title: "River compiler portability", url: "https://example.org/2024/01/01/old" },
    { title: "River compiler portability", url: "https://river.example/about" },
  ] });
  const options = { state, items, hn: [], clock: () => nowMs, search };
  assert.equal((await searchEpisodeLeads(options))[0].url, items[0]!.url);
  const index = readState(join(state, "episode-research.json"));
  assert.equal(index.show.links.length, 1);
  assert.equal(index.show.proposed, null);
  assert.equal((await searchEpisodeLeads({ ...options, publishers: catalog.links }))[0].url, url);
  const override = "https://river.example/first-hand";
  assert.equal((await searchEpisodeLeads({ ...options, overrides: { show: [override] } }))[0].url, override);
  const other = [{ ...items[0]!, id: "namesake", searchQuery: "River compiler labs changes mobile data retention policy" }];
  const unrelated = [{ title: "River compiler from development to production", publisher: "Cloud",
    url: "https://cloud.example/project/river", indexedDate: date(0) }];
  const namesake = await searchEpisodeLeads({ ...options, items: other, publishers: unrelated,
    search: async (query: string) => ({ query, failed: [], links: [] }) });
  assert.equal(namesake[0].url, items[0]!.url);
  assert.equal(readState(join(state, "episode-research.json")).namesake.proposed, null);
});
