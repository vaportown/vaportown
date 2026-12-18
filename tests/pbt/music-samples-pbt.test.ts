// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { check } from "vapor-music";
import { comparisonExamples } from "../../apps/web/music/guide.mjs";
import { musicSampleRecipe, verifyMusicComparison } from "../../scripts/content-music.mjs";

const installed = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const root = dirname(installed.resolve("vapor-music/package.json"));
const version = installed("vapor-music/package.json").version as string;
const docs = new Map(["skill/SKILL.md", "docs/language.md", "docs/stems.md", "docs/vocals.md",
  "docs/samples.md", "README.md"].map(file => [file, readFileSync(join(root, file), "utf8")]));

function altered(path: string, before: string, after: string) {
  const text = docs.get(path)!;
  assert.ok(text.includes(before), before);
  return new Map(docs).set(path, text.replace(before, after));
}

it("checks every Music release destination even when another guide links to the same file", () => {
  const links = ["skill/SKILL.md", "docs/language.md", "docs/stems.md"].flatMap(file => Array.from(
    docs.get(file)!.matchAll(/https:\/\/github\.com\/vaportown\/vapor-music\/blob\/v[^)]+/g), ([url]) => ({ file, url })));
  assert.equal(links.length, 6);
  fc.assert(fc.property(fc.nat(999), fc.nat(999), (minor, patch) => {
    const tag = "100." + minor + "." + patch;
    const upgraded = new Map([...docs].map(([file, text]) =>
      [file, text.replaceAll("/blob/v" + version + "/", "/blob/v" + tag + "/")]));
    assert.doesNotThrow(() => musicSampleRecipe(tag, upgraded));
    for (const { file, url } of links) {
      const stale = url.replace("/blob/v" + version + "/", "/blob/v" + tag + "/");
      assert.throws(() => musicSampleRecipe(version, altered(file, url, stale)));
    }
  }), { seed: 2101, numRuns: 8 });
});

it("requires visible vocal sections and the complete Music skill pipeline", () => {
  for (const title of ["Record a connected line", "Build a local bank"]) {
    const heading = "## " + title;
    for (const bad of [heading + " twice", "~~~\n" + heading + "\n~~~", heading + "\n\n" + heading + "."]) {
      assert.throws(() => musicSampleRecipe(version, altered("docs/vocals.md", heading, bad)));
    }
  }
  assert.throws(() => musicSampleRecipe(version, altered("skill/SKILL.md", "#record-a-connected-line", "#build-a-local-bank")));
  assert.throws(() => musicSampleRecipe(version, altered("skill/SKILL.md", "docs/media.md", "docs/samples.md")));
  assert.throws(() => musicSampleRecipe(version, altered("docs/samples.md", "v19.Flash/tempo=120", "v19.Flash/tempo=140")));
  for (const fragment of ["--chop bits=lead", " > pack.json", "check - --samples", "--stems mix"]) {
    assert.throws(() => musicSampleRecipe(version, altered("skill/SKILL.md", fragment, "")));
  }
  assert.doesNotThrow(() => musicSampleRecipe(version, altered("docs/stems.md", "for a remix", "for mixing")));
});

it("keeps the comparison link, pasted code, bass, and bar-three edit in sync", () => {
  const guide = comparisonExamples(readFileSync(new URL("../../apps/web/music/docs.html", import.meta.url), "utf8"));
  assert.doesNotThrow(() => verifyMusicComparison(guide, check));
  for (const [before, after] of [
    ["https://strudel.cc/#", "https://strudel.cc/#x"],
    ["setcps(0.5)", "setcps(1)"],
    ["e5 d5 c5 b4", "d5 d5 c5 b4"],
    ["E5D5C5B4", "E5D5B4C5"],
    ["bar: 3, expectedRevision", "bar: 2, expectedRevision"],
    ["C3,G2,A2,F2", "C3,G2,C3,F2"],
    ["C5B4A4G4", "C5B4A4.."],
    ["v19.Courtyard/tempo=120", "v19.Courtyard/tempo=150"],
  ]) {
    assert.ok(guide.includes(before), before);
    assert.throws(() => verifyMusicComparison(guide.replaceAll(before, after), check), before);
  }
});
