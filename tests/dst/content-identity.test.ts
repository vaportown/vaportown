// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { setImmediate as turn } from "node:timers/promises";
import { captureException, refreshAnalyticsIdentity, trackEvent } from "../../apps/web/src/lib/analytics.ts";
import { parseSeeds } from "../support/dst-seeds.ts";

type Event = { event: string; distinct_id: string; properties: Record<string, unknown> };
const first = "acct_" + "a".repeat(32);
const second = "acct_" + "b".repeat(32);

// spec[verify telemetry.identity.opaque-id-only]
it("keeps delayed session replies from linking a signed-out visit to a previous user", async (t) => {
  const saved = new Map<string, string>();
  let denied = false;
  const tab = {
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
  for (const [key, value] of Object.entries({ window: tab, navigator: nav, document: { referrer: "" }, fetch: request })) {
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
  assert.equal(reads.length, 0);

  for (const seed of parseSeeds(24)) {
    const label = "seed " + seed;
    const reply = async (index: number, id: string | null) => {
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
    assert.equal(reads.length, 3, label);

    // A sign-in may finish before a preceding sign-out read.
    denied = !!(seed & 16);
    refreshAnalyticsIdentity("signed-out");
    refreshAnalyticsIdentity("signed-in");
    await reply(4, second);
    await reply(3, null);
    const resumed = await visit();
    assert.deepEqual(resumed.map((e) => e.event), denied ? ["$pageview"] : ["$identify", "$pageview"], label);
    assert.ok(resumed.every((e) => e.distinct_id === second), label);
    assert.doesNotMatch(JSON.stringify(resumed), /private@example/);
    denied = false;
  }

  // The tab removes a score before the error reaches even the site proxy.
  const score = "https://vapor.town/music/v19.104/A=p(1)private-notes?mix=private-mix";
  captureException(new Error("Failed to load " + score), { source: "player", extra: { filename: score } });
  await turn();
  // Restored storage can also send an identity event before the error.
  const errors = events.filter((e) => e.event === "$exception");
  assert.equal(errors.length, 1);
  assert.equal(errors[0]!.properties.filename, "https://vapor.town/music/score");
  assert.doesNotMatch(JSON.stringify(events), /private-|v19\./);
});
