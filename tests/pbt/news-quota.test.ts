// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { geminiQuota, GeminiQuotaError, REVIEWER } from "../../scripts/news-model.mjs";
import { missionStep } from "../../scripts/news-recovery.mjs";
import { readState } from "../../scripts/news-state.mjs";

const now = Date.parse("2026-06-10T23:45:00Z");
const reset = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
const bucket = (hours: number, remaining: unknown) =>
  ({ remaining_fraction: remaining, reset_time: reset(hours) });

it("uses the last reset of exhausted Gemini windows and ignores unrelated usage", () => {
  fc.assert(fc.property(fc.boolean(), fc.boolean(), fc.boolean(), fc.jsonValue(),
    (five, week, reverse, noise) => {
      const buckets = [bucket(5, five ? 0 : 0.0001), bucket(168, week ? 0 : 1), bucket(-1, 0)];
      if (reverse) buckets.reverse();
      const groups = [{ name: "Other models", buckets: [bucket(170, 0)] },
        { name: "Gemini Models", buckets }, { name: "Other", buckets: noise }];
      const result = geminiQuota({ command: { data: { groups } } }, now);
      assert.deepEqual(result, week || five ? { resetAt: reset(week ? 168 : 5) } : null);
      assert.equal(geminiQuota({ response: JSON.stringify(groups) }, now), null);
      assert.doesNotThrow(() => geminiQuota(noise, now));
    }));
});

it("requires a numeric zero and reports an unknown reset without logging service output", () => {
  for (const invalid of [null, undefined, -1, "0", false, {}, [], NaN, 0.01]) {
    const groups = [{ name: "Gemini Models", buckets: [bucket(8, invalid)] }];
    assert.equal(geminiQuota({ groups }, now), null);
  }
  const exhausted = { remaining_fraction: 0, reset_time: "private text" };
  assert.deepEqual(geminiQuota({ groups: [{ name: "Gemini Models", buckets: [exhausted] }] }, now),
    { resetAt: null });
  assert.equal(geminiQuota({ groups: [{ name: "Gemini Models", buckets: [bucket(0, 0)] }] }, now), null);
});

it("imports only the requested fields and types, even when an answer supplies another schema", async t => {
  const state = mkdtempSync(join(tmpdir(), "news-answers-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const schema = { type: "object", properties: { sources: { type: "array", items: { type: "object",
    properties: { index: { type: "integer" }, excerpt: { type: "string" } } } } } };
  const pending = missionStep(state, "sources", "item", async () => { throw new GeminiQuotaError({ resetAt: null }); });
  await assert.rejects(pending.model(REVIEWER, schema, "original"), { code: "GEMINI_QUOTA" });
  const path = join(state, pending.request);
  const request = readState(path);
  const read = () => missionStep(state, "sources", "item", () => assert.fail("Unexpected call"))
    .model(REVIEWER, schema, "original");
  await fc.assert(fc.asyncProperty(fc.integer(), fc.string(), fc.jsonValue(), async (index, excerpt, noise) => {
    const output = { sources: [{ index, excerpt }] };
    writeFileSync(path, JSON.stringify({ ...request, output }));
    assert.deepEqual(await read(), output);
    for (const changed of [
      { output: { ...output, approved: noise } },
      { output: { sources: [{ index, excerpt, extra: noise }] } },
      { output: { sources: [{ index: String(index), excerpt }] } },
      { output, schema: { ...schema, extra: noise } },
    ]) {
      writeFileSync(path, JSON.stringify({ ...request, ...changed }));
      await assert.rejects(read(), /Invalid recovery file/);
    }
  }));
});
