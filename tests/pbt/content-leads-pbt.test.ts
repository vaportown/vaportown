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

it("separates aliases, reference material, and syndication from current copy", () => {
  const docs = ["index.html", "docs.md", "docs.html", "blog/story/index.html", "blog/rss.xml", "llms-full.txt",
    "music/legacy/index.html", "music-assets/2/skill.md", "404.html"];
  const rows = docs.map((doc, i) => row(doc, i + 1, "Vapor 1.2.3"));
  const report = collectLeads(rows);
  assert.deepEqual(report.groups.map(g => g.scope), ["current"]);
  assert.equal(report.groups[0].locations.length, 4);
  assert.equal(collectLeads(rows, { all: true }).groups.length, 4);
  assert.equal(collectLeads(rows, { route: "/music/legacy" }).groups[0].scope, "alias");
  assert.equal(collectLeads(rows, { route: "/docs" }).groups[0].locations.length, 2);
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

it("flags automatic renewal even when a plan has no other pricing signal", () => {
  const { groups } = collectLeads([row("pricing.md", 1, "Your plan renews automatically.", [])]);
  assert.equal(groups.length, 1);
  assert.ok(groups[0].signals.includes("access"));
});

it("does not fill every early slot with copies of one kind of change", () => {
  const rows = Array.from({ length: 30 }, (_, i) => row("app.md", i + 1, "Release 1.2." + i, ["version"]));
  rows.push(row("pricing.md", 31, "Your free trial requires a card", []));
  const { groups } = collectLeads(rows, { limit: 2 });
  assert.equal(new Set(groups.map(g => g.action)).size, 2);
});

it("alternates product and Blog leads within the same priority and review action", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 30 }), fc.integer({ min: 1, max: 30 }), (products, reports) => {
    const rows = [
      ...Array.from({ length: products }, (_, i) => row("docs/start.md", i + 1, "Vapor 1.2." + i)),
      ...Array.from({ length: reports }, (_, i) => row("blog/item.md", i + 1, "Linux 6.1." + i,
        ["version", "compatibility"])),
      row("blog/index.html", 1, "Your free trial requires a card", []),
    ];
    const { groups } = collectLeads(rows);
    // The first round has one release and one trial. The second release comes from Blog.
    assert.equal(new Set(groups.slice(0, 2).map(g => g.action)).size, 2);
    const releases = groups.filter(g => g.signals.includes("version"));
    assert.equal(releases.length, products + reports);
    for (let i = 0; i < 2 * Math.min(products, reports); i++) {
      assert.equal(releases[i].locations[0].document, i % 2 ? "blog/item.md" : "docs/start.md");
    }
    assert.deepEqual(collectLeads([...rows].reverse(), { limit: 3 }).groups, groups.slice(0, 3));
  }), { seed: 512394, numRuns: 60 });
});

it("keeps all locations of a shared release and ranks Blog on its own route", () => {
  const rows = [
    row("blog.md", 1, "Linux 6.1.2", ["version", "compatibility", "amount"]),
    row("blog/index.html", 1, "Vapor 1.2.3"),
    row("blogroom/index.html", 1, "Vapor 1.2.3"),
    row("blog/item/index.html", 2, "Linux 6.1.3", ["version", "compatibility"]),
  ];
  const { groups } = collectLeads(rows, { limit: 1 });
  assert.deepEqual(groups[0].locations.map(l => l.document), ["blog/index.html", "blogroom/index.html"]);
  assert.equal(collectLeads(rows, { route: "/blog", limit: 1 }).groups[0].text, "Linux 6.1.2");
  assert.equal(collectLeads(rows).summary.matched, rows.length);
});

it("surfaces decisions, data boundaries, and operating conditions before labels", () => {
  const examples = [
    ["The service selects the first compatible provider.", "selection"],
    ["The scheduler requests its highest supported effort.", "selection"],
    ["The preview is enabled by default.", "default"],
    ["The client never sends files to a server.", "handling"],
    ["The comparison runs in your browser.", "handling"],
    ["The report cannot contact a provider.", "handling"],
    ["The importer replaces your saved settings.", "storage"],
    ["The agent works without an account.", "requirement"],
    ["Both processes run without a connection.", "requirement"],
    ["Multiple tasks cannot share the same profile.", "requirement"],
    ["The console cannot supply a missing login.", "requirement"],
    ["The business tier offers a higher quota.", "allowance"],
    ["Install on a fresh machine only", "setup"],
    ["Only in the selected package prefix", "setup"],
  ] as const;
  const facts = examples.map(([text], i) => row("guide.md", i + 1, text, []));
  const labels = ["Costs and limits", "Download on Linux", "--accent: 40%;", "Does the client work without an account?"];
  const noise = labels.map((label, i) => row("index.html", i + 1, label, ["amount", "compatibility"]));
  const { groups } = collectLeads([...noise, ...facts]);
  assert.deepEqual(groups.slice(0, examples.length).map(g => g.text).sort(), facts.map(r => r.text).sort());
  for (const [text, signal] of examples) {
    const match = groups.find(g => g.text === text);
    assert.equal(match?.priority, "high", text);
    assert.ok(match?.signals.includes(signal), text);
  }
  assert.equal(groups.length, examples.length + labels.length);
});

it("keeps questions, navigation, and example comments out of the new priority cues", () => {
  const labels = [
    "Do imports replace your saved settings?", "## Backups are on by default",
    "- [Runs without an account](https://example.org)", "// Imports are enabled by default.",
    "Which model should I choose?", "Check the performance of every engine.",
    "Find out what runs locally.", "See what runs in your browser.",
    "A plan buys access within a provider's limits.", "The client never sends automated keystrokes.",
    "Never upload, edit, or remove a file.", "Install only the helper.",
  ];
  assert.equal(collectLeads(labels.map((s, i) => row("docs.md", i + 1, s, []))).groups.length, 0);
});

it("demotes CSS, link metadata, and questions with broad signals but preserves precise warnings", () => {
  const rows = [
    row("docs.md", 1, "--opacity: 78%;", ["amount"]),
    row("docs.md", 2, "border-radius: 50%;", ["amount"]),
    row("docs.md", 3, "- **Canonical URL:** https://example.org/linux", ["compatibility"]),
    row("docs.md", 4, "Can I use the server on Linux?", ["compatibility"]),
    row("docs.md", 5, "Does uninstall remove the free trial?", []),
    row("docs.md", 6, "The server runs on Linux.", ["compatibility"]),
  ];
  const report = collectLeads(rows);
  assert.deepEqual(report.groups.map(g => g.priority), ["high", "medium", "low", "low", "low", "low"]);
  assert.deepEqual(report.groups.slice(0, 2).map(g => g.text), rows.slice(-2).map(r => r.text));
});

it("keeps each scoped warning even when Markdown puts the title on a fence", () => {
  fc.assert(fc.property(
    fc.constantFrom("Install on a new host only", "Only for the active prefix"),
    fc.constantFrom("sh", "bash", "powershell"), fc.boolean(), (label, lang, covered) => {
      const rows = [row("guide.md", 1, "\x60\x60\x60" + lang + " " + label, ["absolute"]),
        row("guide/index.html", 1, label, ["absolute"], covered ? ["setup"] : [])];
      const report = collectLeads(rows);
      assert.equal(report.groups.length, covered ? 1 : 2);
      assert.ok(report.groups.every(g => g.priority === "high" && g.signals.includes("setup")));
      assert.deepEqual(collectLeads([...rows].reverse()), report);
    },
  ), { numRuns: 18, seed: 7102 });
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
