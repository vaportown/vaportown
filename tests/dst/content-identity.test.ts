// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { setImmediate as turn } from "node:timers/promises";
import { captureException, installObservability, refreshAnalyticsIdentity, trackEvent } from "../../apps/web/src/lib/analytics.ts";
import { parseSeeds } from "../support/dst-seeds.ts";

type Event = { event: string; distinct_id: string; properties: Record<string, unknown> };
const first = "acct_" + "a".repeat(32);
const second = "acct_" + "b".repeat(32);

// spec[verify telemetry.identity.opaque-id-only]
it("keeps delayed session replies from linking a signed-out visit to a previous user", async (t) => {
  const saved = new Map<string, string>();
  let denied = false;
  const lifecycle = new EventTarget();
  const tab = {
    addEventListener: lifecycle.addEventListener.bind(lifecycle),
    removeEventListener: lifecycle.removeEventListener.bind(lifecycle),
    location: new URL("https://vapor.town/docs/faq"),
    get sessionStorage() {
      if (denied) throw new Error("storage unavailable");
      return {
        getItem: (key: string) => saved.get(key) ?? null,
        setItem: (key: string, value: string) => saved.set(key, value),
        removeItem: (key: string) => saved.delete(key),
      };
    },
  };
  const nav = { userAgent: "", doNotTrack: "0", globalPrivacyControl: false };
  const reads: ReturnType<typeof Promise.withResolvers<Response>>[] = [];
  const events: Event[] = [];
  const request = async (url: string, init: { body: string }) => {
    if (url === "/api/analytics/config") return Response.json({ enabled: true });
    if (url === "/api/auth/session") {
      const read = Promise.withResolvers<Response>();
      reads.push(read);
      return read.promise;
    }
    assert.equal(url, "/t/batch");
    events.push(...JSON.parse(init.body).batch);
    return Response.json({});
  };
  for (const [key, value] of Object.entries({ window: tab, navigator: nav, document: Object.assign(new EventTarget(), { referrer: "" }), fetch: request })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, key, before);
      else Reflect.deleteProperty(globalThis, key);
    });
  }

  async function visit() {
    await trackEvent("$pageview");
    return events.splice(0);
  }
  nav.doNotTrack = "1";
  assert.deepEqual(await visit(), []);
  nav.doNotTrack = "0";
  nav.globalPrivacyControl = true;
  assert.deepEqual(await visit(), []);
  nav.globalPrivacyControl = false;
  for (const path of ["/news", "/news/a-story"]) {
    tab.location = new URL(path, "https://vapor.town");
    assert.deepEqual(await visit(), [], path);
  }
  tab.location = new URL("https://vapor.town/docs/faq");
  assert.equal(reads.length, 0);

  for (const seed of parseSeeds(24)) {
    const label = "seed " + seed;
    const reply = async (index: number, id: string | null) => {
      await turn();
      const read = reads[index];
      assert.ok(read, label);
      if (id === null && (seed & 8)) read.reject(new Error("offline"));
      else read.resolve(Response.json({ authenticated: !!id, user: { id, email: "private@example.test" } }));
      await turn();
    };
    saved.clear();
    reads.length = 0;
    denied = false;
    refreshAnalyticsIdentity("signed-in");
    await reply(0, first);
    const linked = await visit();
    assert.deepEqual(linked.map((e) => e.event), ["$identify", "$pageview"], label);
    assert.ok(linked.every((e) => e.distinct_id === first), label);
    assert.doesNotMatch(JSON.stringify(linked), /private@example/);
    const prior = linked[0]!.properties.$anon_distinct_id;
    const session = linked[1]!.properties.$session_id;
    assert.equal((await visit()).length, 1, label);

    // A read for the old user spans sign-out. Storage may return before either reply.
    refreshAnalyticsIdentity("signed-in");
    await turn();
    denied = !!(seed & 2);
    const queued = trackEvent("$pageview");
    refreshAnalyticsIdentity("signed-out");
    await queued;
    assert.equal(events.length, 0, label);
    const anonymous = async () => {
      const batch = await visit();
      assert.deepEqual(batch.map((e) => e.event), ["$pageview"], label);
      const event = batch[0]!;
      assert.match(event.distinct_id, /^anon_/, label);
      assert.notEqual(event.distinct_id, prior, label);
      assert.notEqual(event.properties.$session_id, session, label);
      assert.equal(event.properties.$process_person_profile, false, label);
      if (!denied) assert.doesNotMatch([...saved.values()].join(" "), new RegExp(first), label);
    };
    if (!(seed & 4)) denied = false;
    await anonymous();
    for (const i of seed & 1 ? [1, 2] : [2, 1]) {
      await reply(i, i === 1 ? first : null);
      denied = false;
      await anonymous();
    }
    // A reply from a page-only cache cannot establish a new tab identity.
    if (seed & 2) {
      await reply(3, null);
      await anonymous();
    }
    assert.equal(reads.length, seed & 2 ? 4 : 3, label);
    reads.length = 0;

    // A sign-in may finish before a preceding sign-out read.
    denied = !!(seed & 16);
    refreshAnalyticsIdentity("signed-out");
    await turn();
    refreshAnalyticsIdentity("signed-in");
    await reply(1, second);
    await reply(0, null);
    const resumed = await visit();
    assert.deepEqual(resumed.map((e) => e.event), denied ? ["$pageview"] : ["$identify", "$pageview"], label);
    assert.ok(resumed.every((e) => e.distinct_id === second), label);
    assert.doesNotMatch(JSON.stringify(resumed), /private@example/);
    denied = false;
  }


  // Load a second instance with the same storage to model a restored document.
  const restored = await import(new URL("../../apps/web/src/lib/analytics.ts?history", import.meta.url).href) as typeof import("../../apps/web/src/lib/analytics.ts");
  const actualClock = Date.now;
  let now = actualClock();
  Date.now = () => now;
  t.after(() => { Date.now = actualClock; });
  const ttl = 5 * 60 * 1000;
  const replyTo = async (n: number, id: string | null) => {
    await turn();
    const p = reads[n];
    assert.ok(p, "session request " + n);
    p.resolve(Response.json({ authenticated: !!id, user: { id } }));
    await turn();
  };
  async function signIn() {
    reads.length = 0;
    saved.clear();
    events.length = 0;
    refreshAnalyticsIdentity("signed-in");
    await replyTo(0, first);
    const linked = await visit();
    const prior = linked.find(e => e.event === "$identify")?.properties.$anon_distinct_id;
    const session = linked.find(e => e.event === "$pageview")?.properties.$session_id;
    assert.ok(prior && session);
    return async (other = false) => {
      if (other) await restored.trackEvent("$pageview");
      else await trackEvent("$pageview");
      const batch = events.splice(0);
      assert.deepEqual(batch.map(e => e.event), ["$pageview"]);
      const event = batch[0]!;
      assert.match(event.distinct_id, /^anon_/);
      assert.notEqual(event.distinct_id, prior);
      assert.notEqual(event.properties.$session_id, session);
      assert.equal(event.properties.$process_person_profile, false);
    };
  }

  for (const advance of [ttl, 86_400_000, -1]) {
    const independent = await signIn();
    if (advance > 0) {
      now += ttl - 1;
      assert.equal((await visit())[0]!.distinct_id, first);
      now -= ttl - 1;
    }
    now += advance;
    await independent();
    await independent();
    await replyTo(1, null);
    await independent();
    await independent(true);
  }

  for (const oldFirst of [true, false]) {
    const independent = await signIn();
    refreshAnalyticsIdentity("signed-in");
    await turn();
    restored.refreshAnalyticsIdentity("signed-out");
    await turn();
    await independent();
    for (const n of oldFirst ? [1, 2] : [2, 1]) await replyTo(n, n === 1 ? first : null);
    await independent();
    await independent(true);
    assert.doesNotMatch([...saved.values()].join(" "), new RegExp(first));
  }

  // A suspended document keeps its JS heap. The next document in the tab
  // can sign out even when one or both documents cannot clear tab storage.
  nav.globalPrivacyControl = true;
  installObservability();
  await turn();
  nav.globalPrivacyControl = false;
  function historyEvent(type: "pagehide" | "pageshow", persisted = true) {
    lifecycle.dispatchEvent(Object.assign(new Event(type), { persisted }));
  }
  for (let mask = 0; mask < 32; ++mask) {
    const label = "history mask " + mask;
    const cached = Boolean(mask & 1);
    saved.clear();
    reads.length = 0;
    events.length = 0;
    denied = Boolean(mask & 2);
    refreshAnalyticsIdentity("signed-in");
    await turn();
    if (cached) await replyTo(0, first);
    const previous = (await visit()).at(-1)!;
    if (cached) assert.equal(previous.distinct_id, first, label);
    const queued = trackEvent("$pageview");
    historyEvent("pagehide");
    await queued;
    assert.deepEqual(await visit(), [], label);
    denied = Boolean(mask & 4);
    restored.refreshAnalyticsIdentity("signed-out");
    await replyTo(1, null);
    denied = Boolean(mask & 8);
    const late = !cached && Boolean(mask & 16);
    if (!cached && !late) await replyTo(0, first);
    historyEvent("pageshow");
    await turn();
    if (late) await replyTo(0, first);
    for (const recovered of [false, true]) {
      if (recovered) denied = false;
      const batch = await visit();
      assert.deepEqual(batch.map(e => e.event), ["$pageview"], label);
      const event = batch[0]!;
      assert.match(event.distinct_id, /^anon_/, label);
      assert.notEqual(event.distinct_id, previous.distinct_id, label);
      if (previous.properties.$session_id) assert.notEqual(event.properties.$session_id, previous.properties.$session_id, label);
      assert.equal(event.properties.$process_person_profile, false, label);
      assert.ok(reads.length >= 3, label);
      await replyTo(reads.length - 1, null);
      if (!denied) assert.doesNotMatch([...saved.values()].join(" "), new RegExp(first), label);
    }
  }

  // A fresh document may also encounter storage a sign-out could not clear.
  await signIn();
  historyEvent("pageshow", false);
  assert.equal((await visit())[0]!.distinct_id, first);
  denied = true;
  restored.refreshAnalyticsIdentity("signed-out");
  await replyTo(1, null);
  denied = false;
  const next = await import(new URL("../../apps/web/src/lib/analytics.ts?next", import.meta.url).href) as typeof import("../../apps/web/src/lib/analytics.ts");
  await next.trackEvent("$pageview");
  assert.equal(events.length, 1);
  assert.match(events[0]!.distinct_id, /^anon_/);
  assert.equal(events[0]!.properties.$process_person_profile, false);
  events.length = 0;

  // Opting out before a restore suppresses both the fresh read and the event.
  for (const optOut of ["doNotTrack", "globalPrivacyControl"]) {
    await signIn();
    historyEvent("pagehide");
    nav.doNotTrack = optOut === "doNotTrack" ? "1" : "0";
    nav.globalPrivacyControl = optOut === "globalPrivacyControl";
    historyEvent("pageshow");
    await turn();
    assert.equal(reads.length, 1);
    assert.deepEqual(await visit(), []);
    assert.equal(saved.size, 0);
    nav.doNotTrack = "0";
    nav.globalPrivacyControl = false;
  }

  // Neither an old session reply nor a clock jump may extend the cache.
  const slow = await signIn();
  refreshAnalyticsIdentity("signed-in");
  await turn();
  now += ttl;
  await replyTo(1, first);
  await slow();
  await replyTo(2, null);

  for (const signal of ["gpc", "dnt"]) {
    saved.clear();
    reads.length = 0;
    nav.globalPrivacyControl = signal === "gpc";
    nav.doNotTrack = signal === "dnt" ? "1" : "0";
    refreshAnalyticsIdentity("signed-in");
    await turn();
    assert.deepEqual(await visit(), []);
    assert.equal(reads.length, 0);
    assert.equal(saved.size, 0);
  }
  nav.doNotTrack = "0";
  nav.globalPrivacyControl = false;
  // The tab removes a score before the error reaches even the site proxy.
  const score = "https://vapor.town/music/v19.104/A=p(1)private-notes?mix=private-mix";
  const leak = "synthetic-mix(pledge'private-harmony)";
  for (const path of [score, "/MuSiC/v20./" + leak, "/music?" + leak, "/music#" + leak]) {
    captureException(new Error("Failed to load " + path), { source: "player", extra: { filename: path } });
  }
  await turn();
  // Restored storage can also send an identity event before the error.
  const errors = events.filter((e) => e.event === "$exception");
  assert.equal(errors.length, 4);
  assert.equal(errors[0]!.properties.filename, "https://vapor.town/music/score");
  assert.doesNotMatch(JSON.stringify(events), /private-|synthetic-mix|v19\./);
});
