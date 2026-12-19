// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { loadScore } from "../../apps/web/music/open/catalog.mjs";

test("interrupted or damaged tracks cannot replace the selected library score", async t => {
  const a = "v19.Phrase/keys:piano/A=chords:C;keys:C4";
  const b = "v19.Answer/keys:piano/A=chords:C;keys:E4";
  const hash = (score: string) => createHash("sha256").update(score).digest("hex");
  let received = Promise.withResolvers<Response>();
  // Let the transport finish even after a switch, as can happen while
  // Web Crypto is verifying a complete response from the local cache.
  const fetch = t.mock.method(globalThis, "fetch", () => received.promise);
  await assert.rejects(loadScore("missing"), /Invalid score address/);
  await assert.rejects(loadScore(hash(a), AbortSignal.abort()), { name: "AbortError" });
  assert.equal(fetch.mock.callCount(), 0);
  function request(score: string) {
    const controller = new AbortController();
    const reply = received = Promise.withResolvers<Response>();
    const result = loadScore(hash(score), controller.signal);
    assert.equal(fetch.mock.calls.at(-1)?.arguments[0], "/music-assets/scores/" + hash(score) + ".txt");
    return { controller, reply, result };
  }
  for (const first of [a, b]) {
    const next = first === a ? b : a;
    for (const order of ["early", "late"]) {
      const stale = request(first);
      stale.controller.abort();
      const rejection = assert.rejects(stale.result, { name: "AbortError" });
      const latest = request(next);
      if (order === "early") {
        stale.reply.resolve(new Response(first));
        await rejection;
      }
      latest.reply.resolve(new Response(next));
      assert.equal(await latest.result, next);
      if (order === "late") {
        stale.reply.resolve(new Response(first));
        await rejection;
      }
      for (const broken of [new Response(first), new Response(null, { status: 404 })]) {
        const failed = request(next);
        failed.reply.resolve(broken);
        await assert.rejects(failed.result, /score/);
        const retry = request(next);
        retry.reply.resolve(new Response(next));
        assert.equal(await retry.result, next);
      }
    }
  }
});
