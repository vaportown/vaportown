// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fingerprint, readState, writeState } from "../../scripts/news-state.mjs";

it("finishes a private proposal during a quota outage without granting review or repeating collection", t => {
  const state = mkdtempSync(join(tmpdir(), "news-offline-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const load = (name: string) => readState(join(state, name));
  const answer = (name: string, output: object) => writeState(join(state, name), { ...load(name), output });
  const archive = readFileSync("news/topics.json");
  const startedAt = "2026-06-10T23:44:00Z";
  const sources: Record<string, object> = {};
  for (const key of ["hn", "x"]) {
    const data = { items: [], status: "ok", syncedAt: startedAt };
    writeState(join(state, "candidates-" + key + ".json"), data);
    sources[key] = { status: data.status, captureId: fingerprint(data) };
  }
  writeState(join(state, "coverage.json"), { startedAt, sources });
  writeFileSync(join(state, "agy"), [
    "#!/bin/sh",
    'if [ "$1 $2" != "usage --json" ]; then echo unexpected >> "$HOME/calls"; exit 3; fi',
    'echo usage >> "$HOME/calls"',
    'echo \'{"command":{"data":{"groups":[{"name":"Gemini Models","buckets":' +
      '[{"remaining_fraction":0,"reset_time":"2026-06-11T02:00:00Z"}]}]}}}\'',
  ].join("\n"), { mode: 0o700 });
  function cli(args: string, status: number, error = /2026-06-11T02:00:00/) {
    const result = spawnSync(process.execPath, ["--import", "tsx", "--import", "./tests/support/news-offline.mjs",
      "scripts/news.mjs", ...args.split(" "), "--limit", "1"], {
      env: { HOME: state, PATH: state, VAPOR_NEWS_STATE_DIR: state, INTERRUPT: status === 73 ? "1" : "" },
      timeout: 20_000, encoding: "utf8",
    });
    assert.equal(result.status, status, args + "\n" + result.stderr);
    if (status === 2) assert.match(result.stderr, error);
    if (status === 2 && !args.includes("external-review")) assert.match(result.stderr, /single retry, use .*--limit 1/);
    assert.deepEqual(readFileSync("news/topics.json"), archive);
  }

  cli("collect --retry", 2);
  const gaps = load("coverage.json").sources.tbpn.errors[0].pendingWindows;
  assert.equal(gaps.length, 12);
  for (const { window, request } of gaps) {
    const anchor = load(request).prompt.split("\n").at(-1);
    const title = "River compiler fixes broken Linux builds";
    answer(request, { stories: window === 12 ? [{ title, query: title, anchor }] : [] });
  }
  cli("collect --retry", 0);
  assert.equal(load("coverage.json").complete, true);
  assert.equal(load("shortlist.json").shortlist.length, 1);
  cli("research", 2);
  const held = load("researched-shortlist.json").held[0];
  answer(held.request, { sources: [{ index: 0, basis: "Release notes",
    excerpt: "The River compiler can build Linux modules on a Mac." }] });
  cli("research --retry", 73);
  assert.deepEqual(load("researched-shortlist.json").held, [held]);
  cli("research --retry", 0);
  assert.equal(load("researched-shortlist.json").items[0].request, held.request);
  // One fetch for the original, one for the separate search for public examples.
  assert.equal(readFileSync(join(state, "reads"), "utf8").split("\n").filter(h => h === "river.example").length, 2);

  cli("synthesize --preview", 2);
  const request = load("drafts.json").held[0].request;
  const draft = { sourceIds: ["src-1"], slug: "river-compiler-linux", title: "River builds Linux modules on a Mac",
    dek: "River added new options to build Linux modules on a Mac.",
    seoDescription: "The River compiler can build Linux modules on a Mac. Check which platform you need before you sign the new modules.",
    directAnswer: "You can use River on a Mac to build Linux modules.", primaryEntity: "River",
    entities: ["River"], targetQuery: "River compiler Linux modules", tables: [], faqs: [],
    sections: [{ heading: "Build a module", paragraphs: ["Use a Mac to build a Linux module with River."], sourceIds: ["src-1"] }],
    limits: "River measured the build on its own test host." };
  answer(request, { ...draft, approved: true });
  cli("synthesize --preview", 2, /Fill only output/);
  assert.equal(load("drafts.json").proposals.length, 0);
  answer(request, draft);
  cli("synthesize --preview", 0);
  const drafts = load("drafts.json");
  assert.equal(drafts.proposals[0].request, request);
  assert.equal(drafts.proposals[0].proposal.review, undefined);
  assert.deepEqual(drafts.proposals[0].issues, []);
  assert.equal(drafts.topics.length, 0);
  cli("synthesize --preview --external-review", 2);
  assert.equal(load("drafts.json").topics.length, 0);
  assert.equal(load("drafts.json").held[0].request, undefined);
  assert.deepEqual(load(request).output, draft);
  assert.deepEqual(readFileSync(join(state, "calls"), "utf8").trim().split("\n"), Array(4).fill("usage"));
});
