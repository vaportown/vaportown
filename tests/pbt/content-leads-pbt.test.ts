// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { collectLeads, formatLeads, parseOptions, readPassages } from "../../scripts/content-leads.mjs";

function row(document: string, n: number, text: string, signals = ["version"], watches: string[] = []) {
  return { document, text, signals, watches, extractedLine: n, line: 2 * n - 1 };
}

it("flags unwatched removal instructions with their location for a recovery check", () => {
  fc.assert(fc.property(
    fc.constantFrom("rm -rf ~/.codex", "rm -fr ~/.app", "rm -R ~/state", "rm --recursive ~/.data",
      "npm uninstall -g example", "brew uninstall --cask example", "vapor daemon uninstall"),
    fc.constantFrom("", "  ", "On Linux, run ", "$ "),
    (command, start) => {
      const report = collectLeads([
        row("docs/reset.md", 7, start + command, []),
        row("docs/reset.md", 8, "Keep a backup of your settings", []),
        row("docs/reset.md", 9, "rm -f scratch.txt", []),
        row("docs/reset.md", 10, command, [], ["cli.uninstall"]),
      ]);
      assert.equal(report.groups.length, 1);
      const [group] = report.groups;
      assert.equal(group.priority, "high");
      assert.equal(group.action, "Check what gets removed and how to recover");
      assert.deepEqual(group.locations.map(({ extractedLine }: { extractedLine: number }) => extractedLine), [7]);
    },
  ));
});

it("distinguishes a permission example from a removal command without dropping either", () => {
  for (const policy of ['"Bash(rm -rf /*)"', "An accidental rm -rf or force-push"]) {
    const { groups } = collectLeads([
      row("rules.md", 1, policy, []),
      row("rules.md", 2, "rm -rf ~/.cache/example", []),
    ]);
    assert.equal(groups.length, 2);
    assert.ok(groups.every(({ priority }: { priority: string }) => priority === "high"));
    const actions = new Map(groups.map(({ text, action }: { text: string; action: string }) => [text, action]));
    assert.equal(actions.get(policy), "Check the stated scope of the removal policy");
    assert.equal(actions.get("rm -rf ~/.cache/example"), "Check what gets removed and how to recover");
  }
});

it("keeps every unwatched location while grouping exact repeats and preserving qualifiers", () => {
  fc.assert(fc.property(fc.array(fc.tuple(
    fc.constantFrom("pricing.md", "pricing/index.html", "docs/install.md", "blog/demo.md", "llms-full.txt"),
    fc.constantFrom("Free", "Free for 30 days", "Free for 30 days.", "FREE", "Free after opt-in"),
    fc.boolean(),
  ), { minLength: 1, maxLength: 70 }), (examples) => {
    const rows = examples.map(([doc, text, watched], i) => row(doc, i + 1, text, ["amount"], watched ? ["plan"] : []));
    const report = collectLeads(rows, { all: true });
    const locations: string[] = [];
    const keys = new Set<string>();
    for (const group of report.groups) {
      keys.add(JSON.stringify([group.scope, group.text]));
      for (const loc of group.locations) {
        locations.push(JSON.stringify([group.text, loc.document, loc.extractedLine, loc.line]));
      }
    }
    assert.equal(keys.size, report.groups.length);
    assert.deepEqual(locations.sort(), rows.filter(r => !r.watches.length)
      .map(r => JSON.stringify([r.text, r.document, r.extractedLine, r.line])).sort());
    assert.deepEqual(report, collectLeads([...rows].reverse(), { all: true }));
    assert.deepEqual(report.groups.slice(0, 2), collectLeads(rows, { all: true, limit: 2 }).groups);
  }), { seed: 820316, numRuns: 120 });
});

it("filters watched siblings before grouping and reports a document with no leads", () => {
  const text = "Version 1.2.3";
  const rows = [
    row("app.md", 1, text, ["version"], ["app.install"]),
    row("app/index.html", 3, text), row("app/index.html", 5, text),
    row("app-guide.md", 1, text), row("other.md", 8, text),
  ];
  const [group] = collectLeads(rows, { route: "/app/" }).groups;
  assert.deepEqual(group.locations, [
    { document: "app/index.html", extractedLine: 3, line: 5 },
    { document: "app/index.html", extractedLine: 5, line: 9 },
  ]);
  assert.equal(collectLeads(rows, { route: "app.md" }).groups.length, 0);
  assert.throws(() => collectLeads(rows, { route: "/absent" }), /route/i);
});

it("separates history, aliases, reference material, and syndication from current product copy", () => {
  const docs = ["index.md", "index.html", "templates/check.md", "docs/start.md", "blog/old.md", "buildlog.md",
    "blog/feed.xml", "llms-full.txt", "ra/docs/skill.md", "vlint/docs/skill.md", "vocab/tag.md"];
  const rows = docs.map((doc, i) => row(doc, i + 1, "Vapor 1.2.3"));
  const report = collectLeads(rows);
  assert.deepEqual(report.groups.map(g => g.scope), ["current"]);
  assert.equal(report.groups[0].locations.length, 4);
  assert.equal(collectLeads(rows, { all: true }).groups.length, 5);
  assert.equal(collectLeads(rows, { route: "/blog/old" }).groups[0].scope, "history");
  assert.equal(collectLeads(rows, { route: "/" }).groups[0].locations.length, 2);
  assert.equal(collectLeads(rows, { route: "/llms-full.txt" }).groups[0].scope, "feed");
});

it("leads with a release, keeps missed procedures and defaults, and sends navigation noise below facts", () => {
  const rows = [
    row("docs/start.md", 1, "Every page", ["absolute"]),
    row("docs/start.md", 2, "Use 127.0.0.1:8118", ["version"]),
    row("docs/start.md", 3, "Install Vapor 0.7.24 on macOS", ["version", "compatibility"]),
    row("templates/check.md", 4, "trail forecast --fuel 22", []),
    row("privacy.md", 5, "Telemetry is enabled by default.", []),
    row("pricing.md", 6, "You may qualify for a free trial.", []),
    row("index.md", 7, "Chapter heading", []),
    row("index.md", 8, "Vapor 0.7.24 is current.", ["version"], ["cli"]),
    row("pricing.md", 9, "A renewal payment can fail.", []),
    row("docs/trail.md", 10, "Use --include-text to save replies.", []),
    row("docs/install.md", 11, "Vapor runs on Linux.", ["compatibility"]),
  ];
  const report = collectLeads(rows);
  assert.equal(report.groups[0].text, rows[2].text);
  assert.equal(report.groups.length, 9);
  assert.equal(report.summary.added, 5);
  assert.equal(report.summary.unwatched, 4);
  assert.equal(report.groups.at(-3)?.priority, "medium");
  assert.ok(report.groups.slice(-2).every(group => group.priority === "low"));
});

it("does not fill every early slot with copies of one kind of change", () => {
  const rows = Array.from({ length: 30 }, (_, i) => row("app.md", i + 1, "Release 1.2." + i, ["version"]));
  rows.push(row("pricing.md", 31, "Your free trial requires a card", []));
  const { groups } = collectLeads(rows, { limit: 2 });
  assert.equal(new Set(groups.map(g => g.action)).size, 2);
});

it("keeps JSON complete and bounds only the terminal excerpt and group count", () => {
  const text = "\x1b[31m" + "long ".repeat(250) + "Vapor 0.7.24";
  const report = collectLeads([row("docs/usage.md", 4, text)]);
  assert.equal(report.groups[0].text, text);
  const plain = formatLeads(report);
  assert.match(plain, /docs\/usage.md:4/);
  assert.doesNotMatch(plain, /\x1b/);
  assert.ok(plain.length < 720);
  assert.equal(parseOptions(["--pinned", "--candidate"]).candidate, true);
  assert.throws(() => parseOptions(["--pinned"]), /--candidate/);
  assert.equal(parseOptions(["--all", "--json", "--limit", "7"]).limit, 7);
  for (const args of [["--limit", "0"], ["--limit", "1.5"], ["--limit", "1e4"], ["--route", ""], ["--other"]]) {
    assert.throws(() => parseOptions(args));
  }
});

it("rejects a damaged inventory even when a different route is selected", () => {
  const data = row("docs/intro.md", 1, "Vapor 0.3.0");
  assert.deepEqual(readPassages(JSON.stringify(data) + "\n"), [data]);
  for (const other of ["{", "null", JSON.stringify({ ...data, watches: null }), JSON.stringify({ ...data, line: 0 })]) {
    assert.throws(() => readPassages(JSON.stringify(data) + "\n" + other), /line 2/);
  }
  assert.throws(() => readPassages(""), /empty/);
});
