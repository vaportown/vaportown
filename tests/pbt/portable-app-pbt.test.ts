// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import fc from "fast-check";
import {
  APP_FIELDS,
  APP_LAYOUTS,
  APP_PROPERTIES,
  parseAppDefinition,
  type AppDefinition,
} from "@vaportown/contracts";
import { appChanges, applyAppEdits, mergeAppEdits, selectAppEdits } from "@vaportown/domain";
import { appFragment, verifyAppProposal, verifyAppRelease, verifyLinkedApp } from "../../apps/web/src/lib/portable-app.ts";

const fixture = JSON.parse(readFileSync(new URL("../fixtures/portable-app-v1.json", import.meta.url), "utf8"));
const base = parseAppDefinition(JSON.stringify(fixture.release.definition));
const label = fc.array(fc.constantFrom("é", "\\", "🎵", "0", ":", "歌", '"', ",", "{", "]", "e\u0301"),
  { minLength: 1, maxLength: 20 }).map(parts => parts.join(""));
const edit = fc.record({
  name: label, itemLabel: label, layout: fc.constantFrom(...APP_LAYOUTS),
  fields: fc.uniqueArray(fc.constantFrom(...APP_FIELDS)),
}, { requiredKeys: [] });
const options = { numRuns: 150, seed: 1311 };

// spec[verify app.definition.portable+2]
it("round trips edited source and refuses every extra property and repeated key", () => {
  fc.assert(fc.property(edit, fc.integer({ min: 1, max: 2147483647 }), fc.jsonValue(), (edits, version, value) => {
    const def = { ...base, version, ...edits };
    assert.deepEqual(parseAppDefinition(JSON.stringify(def, null, 4)), def);
    const raw = JSON.stringify(def);
    for (const key of ["binding", ...Object.keys(def)]) {
      const injected = "{" + JSON.stringify(key) + ":" + JSON.stringify(value) + "," + raw.slice(1);
      assert.throws(() => parseAppDefinition(injected));
    }
  }), options);
});

it("counts escaped keys once and requires the exact integer token outside string literals", () => {
  const def = { ...base, version: 1, name: '"\\":{},[]' };
  const source = JSON.stringify(def).replace('"version"', '"\\u0076ersion"');
  assert.deepEqual(parseAppDefinition("\r\n\t" + source + " ".repeat(7000)), def);
  assert.throws(() => parseAppDefinition('{"version":1,' + source.slice(1)), /Ambiguous/);
  for (const token of ["1.0", "1e0", "1.000000000000000001"]) {
    assert.throws(() => parseAppDefinition(source.replace('ersion":1', 'ersion":' + token)), /Ambiguous/);
  }
});

// spec[verify app.revision.proposal]
it("projects only the requested edits and reapplying all differences reconstructs the edited source", () => {
  fc.assert(fc.property(edit, fc.subarray([...APP_PROPERTIES]), (edits, keys) => {
    const next = { ...base, ...edits };
    const changed = appChanges(base, next);
    const selected = keys.filter(k => Object.hasOwn(changed, k));
    assert.deepEqual(selectAppEdits(changed, selected), Object.fromEntries(selected.map(k => [k, next[k]])));
    assert.deepEqual(applyAppEdits(base, changed), next);
  }), options);
});

// spec[verify app.revision.update]
it("retains every active property on conflict and otherwise combines independent edits", () => {
  fc.assert(fc.property(edit, edit, (local, proposed) => {
    const current = { ...base, ...local, version: base.version + 1 };
    const candidate = { ...base, ...proposed };
    const preview = mergeAppEdits(base, current, proposed);
    const expected: AppDefinition = { ...current };
    const conflicts = [];
    for (const key of APP_PROPERTIES) {
      const distinct = new Set([base, current, candidate].map(def => JSON.stringify(def[key])));
      if (distinct.size === 3) conflicts.push(key);
      if (JSON.stringify(base[key]) !== JSON.stringify(candidate[key])) Object.assign(expected, { [key]: candidate[key] });
    }
    assert.deepEqual(preview.conflicts, conflicts);
    assert.deepEqual(preview.definition, conflicts.length ? current : expected);
    assert.deepEqual(applyAppEdits(current, preview.edits), preview.definition);
  }), options);
});

// spec[verify app.revision.signed+3]
it("keeps the exact UTF-8 file in the fragment and refuses changed links", async () => {
  const link = appFragment(fixture.release);
  assert.deepEqual(await verifyLinkedApp(link), fixture.release);
  await fc.assert(fc.asyncProperty(label, fc.integer({ min: 5, max: link.length - 1 }), async (name, i) => {
    const file = { ...fixture.release, definition: { ...base, name } };
    const fragment = appFragment(file);
    assert.equal(fragment, "#app/" + Buffer.from(JSON.stringify(file)).toString("base64url"));
    await assert.rejects(verifyLinkedApp(fragment));
    const changed = link.slice(0, i) + (link[i] === "A" ? "B" : "A") + link.slice(i + 1);
    await assert.rejects(verifyLinkedApp(changed));
  }), options);
});

// spec[verify app.revision.signed+3]
it("rejects one-byte mutations anywhere in a signed release or proposal", async () => {
  await fc.assert(fc.asyncProperty(fc.boolean(), fc.nat(), fc.integer({ min: 1, max: 127 }), async (change, n, mask) => {
    const text = JSON.stringify(change ? fixture.proposal : fixture.release);
    const i = n % text.length;
    const invalid = text.slice(0, i) + String.fromCharCode(text.charCodeAt(i) ^ mask) + text.slice(i + 1);
    if (change) await assert.rejects(verifyAppProposal(invalid));
    else await assert.rejects(verifyAppRelease(invalid));
  }), options);
});
