// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import {
  appProposalPayload,
  appReleasePayload,
  appReleaseReference,
  decodeAppProposal,
  decodeAppRelease,
  parseAppDefinition,
  validateAppDefinition,
  validateAppEdits,
} from "@vaportown/contracts";
import {
  appChanges,
  applyAppEdits,
  mergeAppEdits,
  previewAppProposal,
  previewAppUpdate,
  selectAppEdits,
} from "../src/portable-app.ts";
import {
  sha256Text,
  verifyAppProposal,
  verifyAppRelease,
} from "../../../apps/web/src/lib/portable-app.ts";

const source = readFileSync(new URL("../../../tests/fixtures/portable-app-v1.json", import.meta.url), "utf8");
const fixture = JSON.parse(source);
const releaseText = JSON.stringify(fixture.release);
const proposalText = JSON.stringify(fixture.proposal);
const release = decodeAppRelease(releaseText);
const proposal = decodeAppProposal(proposalText);
const update = decodeAppRelease(JSON.stringify(fixture.update));
const base = release.definition;

// spec[verify app.definition.portable+2]
it("parses editable JSON without accepting duplicate keys, extra capabilities or ambiguous versions", () => {
  const source = JSON.stringify({ ...base, name: 'Song: ":,{}\\', itemLabel: "歌🎵", fields: [] }, null, 2);
  const parsed = parseAppDefinition(source);
  assert.deepEqual(parsed, JSON.parse(source));
  assert.ok(Object.isFrozen(parsed) && Object.isFrozen(parsed.fields));
  const compact = JSON.stringify(base);
  for (const token of ["1.0", "1e0", "1.0000000000000000001", "2147483648", "0",
    '8,"version":1', '7,"\\u0076ersion":1']) {
    assert.throws(() => parseAppDefinition(compact.replace('"version":1', '"version":' + token)));
  }
  for (const changes of [
    { id: "foo/bar" }, { id: "a".repeat(65) }, { id: "x\n" }, { format: "vapor-app-v2" }, { version: "1" },
    { name: "" }, { name: "x\u202eg" }, { name: "a\0z" }, { name: "x\ud800y" }, { name: "x\u0085y" },
    { name: " \u00a0x" }, { name: "x\ufeff" }, { name: "𐐀".repeat(81) }, { itemLabel: "𐐀".repeat(41) },
    { query: "items.delete" }, { query: ["items.list"] }, { layout: "html" }, { fields: ["tag", "tag"] },
    { fields: ["title"] }, { fields: {} }, { fields: [0] }, { fields: ["note", "fuel"] },
    { records: [] }, { href: "https://example.com" }, { permissions: {} }, { code: "return []" },
    { collection: "personal" }, { ["__proto__"]: {} },
  ]) assert.throws(() => parseAppDefinition(JSON.stringify({ ...base, ...changes })));
  const max = { ...base, id: "x".repeat(64), version: 2147483647, name: "🎵".repeat(80), itemLabel: "歌".repeat(40) };
  const text = JSON.stringify(max);
  const padded = text + " ".repeat(8192 - Buffer.byteLength(text));
  assert.deepEqual(parseAppDefinition(padded), max);
  assert.throws(() => parseAppDefinition(padded + " "));
  assert.throws(() => validateAppDefinition({ ...base, fields: new Array(1) }));
  assert.throws(() => validateAppDefinition({ ...base, get name() { return "Unexpected"; } }));
  assert.throws(() => validateAppEdits({ ...base }));
});

// spec[verify app.revision.signed+3]
it("verifies the common fixture, including reuse, publisher, selected changes, and the signed update", async () => {
  assert.equal(await sha256Text(source), "f2e26912f9189b971e9172752f7568e2db13849f0908eeec22213f49c1c67ad6");
  assert.deepEqual(await verifyAppRelease(releaseText), release);
  assert.deepEqual(await verifyAppProposal(proposalText), proposal);
  assert.deepEqual(await verifyAppRelease(JSON.stringify(update)), update);
  const merged = previewAppProposal(release, release, proposal);
  assert.deepEqual({ ...merged.definition, version: 2 }, update.definition);
  assert.deepEqual(merged.edits, { layout: "author" });
  assert.deepEqual(merged.conflicts, []);
  assert.deepEqual(previewAppProposal(release, update, proposal).edits, {});
  for (const raw of [
    releaseText + "\n", " " + releaseText, releaseText.replace("Friday", "\\u0046riday"),
    releaseText.replace('"reusable":true', '"reusable":false,"reusable":true'),
    JSON.stringify({ digest: release.digest, ...fixture.release }),
    JSON.stringify({ ...release, source: "unexpected" }),
    JSON.stringify({ ...release, digest: release.digest.toUpperCase() }),
    JSON.stringify({ ...release, digest: "0".repeat(64) }),
    JSON.stringify({ ...release, signature: "0".repeat(128) }),
  ]) await assert.rejects(verifyAppRelease(raw));
  const digest = await sha256Text(appReleasePayload(release.publisher, base, false));
  await assert.rejects(verifyAppRelease(JSON.stringify({ ...release, reusable: false, digest })), /signature/);
  const edits = { layout: "date" } as const;
  const changed = await sha256Text(appProposalPayload(proposal.contributor, proposal.base, edits));
  await assert.rejects(verifyAppProposal(JSON.stringify({ ...proposal, edits, digest: changed })), /signature/);
  await assert.rejects(verifyAppProposal(releaseText));
  await assert.rejects(verifyAppRelease(proposalText));
});

// spec[verify app.share.definition]
// spec[verify app.revision.proposal]
it("shares only selected edits and requires each one to change that exact release", () => {
  const local = applyAppEdits(base, { name: "Personal mix", layout: "author", fields: ["tag"] });
  const changes = appChanges(base, local);
  const selected = selectAppEdits(changes, ["layout"]);
  assert.deepEqual(selected, proposal.edits);
  const payload = appProposalPayload(proposal.contributor, appReleaseReference(release), selected);
  assert.equal(payload, proposalText.slice(0, proposalText.lastIndexOf(',"digest":')) + "}");
  assert.throws(() => selectAppEdits(changes, ["layout", "layout"]));
  assert.throws(() => selectAppEdits(changes, ["itemLabel"]));
  assert.throws(() => appProposalPayload(proposal.contributor, proposal.base, {}));
  assert.throws(() => previewAppProposal(release, update, { ...proposal, edits: { layout: "author", name: base.name } }));
  assert.throws(() => appChanges(base, { ...base, version: 2 }));
  for (const changes of [{ publisher: proposal.contributor }, { id: "another" }, { version: 2 }, { digest: update.digest }]) {
    const altered = { ...proposal, base: { ...proposal.base, ...changes } };
    assert.throws(() => previewAppProposal(release, update, altered));
  }
  assert.throws(() => previewAppProposal(release, { ...release, digest: update.digest }, proposal));
  const next = { ...update, definition: { ...update.definition, name: "Saturday", layout: "list" as const } };
  assert.deepEqual(previewAppProposal(release, next, proposal).definition, { ...update.definition, name: "Saturday" });
});

// spec[verify app.revision.update]
it("rebases private changes, retains the previous edition on conflicts and refuses stale or foreign updates", () => {
  const mine = applyAppEdits(base, { name: "Personal mix" });
  const accepted = previewAppUpdate(release, mine, update);
  assert.deepEqual(accepted, {
    definition: { ...update.definition, name: mine.name }, edits: { name: mine.name }, conflicts: [],
  });
  assert.deepEqual(mine, { ...base, name: "Personal mix" });
  const local = applyAppEdits(mine, { layout: "tag" });
  assert.deepEqual(previewAppUpdate(release, local, update), {
    definition: local, edits: { name: local.name, layout: "tag" }, conflicts: ["layout"],
  });
  const current = applyAppEdits(base, { fields: ["author"] });
  assert.deepEqual(mergeAppEdits(base, current, { name: "Other", fields: ["note"] }),
    { definition: current, edits: {}, conflicts: ["fields"] });
  assert.throws(() => previewAppUpdate(release, mine, release));
  assert.throws(() => previewAppUpdate(update, update.definition, release));
  assert.throws(() => previewAppUpdate(release, mine, { ...update, publisher: proposal.contributor }));
  assert.throws(() => previewAppUpdate(release, mine, { ...update, definition: { ...update.definition, id: "other" } }));
});
