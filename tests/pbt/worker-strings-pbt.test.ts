// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { parseAst } from "rollup/parseAst";
import { shareWorkerStrings } from "../../apps/web/worker-strings.mjs";

it("preserves repeated Worker values with arbitrary quoting, keys, directives and shadowing", async () => {
  await fc.assert(fc.asyncProperty(fc.string({ maxLength: 90 }), async suffix => {
    const value = "repeated-value-" + suffix;
    const literal = JSON.stringify(value);
    const source = `"use strict";const $0="module";
      export function run($1){
        const a=[${literal},${literal},${literal}];
        return [a,{${literal}:${literal}},$0,$1,$1===${literal},String(${literal})];
      }`;
    const shorter = shareWorkerStrings(source, parseAst);
    assert.ok(shorter.length < source.length);
    assert.ok(shorter.includes('"use strict";'));
    assert.ok(shorter.includes("{" + literal + ":"));
    const load = (text: string) => import("data:text/javascript;base64," + Buffer.from(text).toString("base64"));
    const before = await load(source);
    const after = await load(shorter);
    for (const arg of [value, "different"]) assert.deepEqual(after.run(arg), before.run(arg));
  }), { numRuns: 35 });
});

it("leaves a module with no savings alone and fails the build on syntax drift", () => {
  const tiny = 'export const app = "vapor-cli";';
  assert.equal(shareWorkerStrings(tiny, parseAst), tiny);
  const repeated = 'export const apps = ["vapor-desktop","vapor-desktop","vapor-desktop","vapor-desktop"];';
  let calls = 0;
  assert.throws(() => shareWorkerStrings(repeated, (code: string) => {
    calls++;
    return parseAst(calls === 1 ? code : code.replace("apps", "different"));
  }), /syntax tree/);
});
