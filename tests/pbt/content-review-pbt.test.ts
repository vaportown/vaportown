// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { attachWatches, extractHtml, inventory, passages, serialize, sitemapFiles, verifyPublishedRegistry } from "../../scripts/content-review.mjs";
import { archiveRelease, unpackedBytes } from "../../scripts/content-browser.mjs";
import { CUMULUS_VERSION } from "../../apps/web/src/data/product.ts";
import { HOW_VAPOR_WORKS_DIAGRAM_SPEC, VAPOR_DIAGRAM_SPEC } from "../../apps/web/src/lib/vapor-diagrams/catalog.ts";
import { escapeXml, renderDiagram } from "../../apps/web/src/lib/vapor-diagrams/render.ts";
import { verifyRelease } from "../../scripts/verify-content.mjs";
import { monthlyPlan } from "../../scripts/content-plans.mjs";

it("keeps one route list per claim so a second key cannot discard coverage", () => {
  const file = readFileSync("config/public-claims.json", "utf8");
  const routes: Record<string, string[]> = JSON.parse(file);
  const declared = [...file.matchAll(/"([a-z0-9_.-]+)"\s*:\s*\[/gi)].map((m) => m[1]);
  assert.deepEqual(declared, Object.keys(routes));
  for (const key of ["cli.handoff", "cli.rotation"]) {
    for (const article of ["above-the-harness", "rex-and-the-layer-above-the-harness"]) {
      assert.ok(routes[key]?.includes(`blog/${article}.md`), key + " in " + article);
    }
  }
});

it("keeps the handoff limits readable in both diagram themes and icon sets", () => {
  for (const theme of ["dark", "light"] as const) {
    for (const iconMode of ["vector", "nerd-font"] as const) {
      const options = { theme, iconMode };
      const handoff = renderDiagram(HOW_VAPOR_WORKS_DIAGRAM_SPEC, options);
      assert.doesNotMatch(handoff, /…<\/text>/);
      assert.match(handoff, /Up to 20/);
      const client = VAPOR_DIAGRAM_SPEC.columns.flatMap((column) => column.cards)
        .find((card) => card.id === "pty-client");
      assert.ok(client?.subcards?.length);
      const overview = renderDiagram(VAPOR_DIAGRAM_SPEC, options);
      for (const line of client.subcards.flatMap((card) => card.lines)) {
        assert.ok(overview.includes(escapeXml(line)), "Clipped terminal label: " + line);
      }
    }
  }
});

it("checks handoff promises in live guides and their HTML copies without rewriting dated posts", () => {
  const assertions = [
    "Hands over the last 20 turns", "Last 20 conversation turns", "20-turn handoff file",
    "Full conversation transcript saved on disk", "a copy of the full transcript",
    "the handoff file is standard Markdown", "the stalled process exited and launches the next ready account",
  ];
  fc.assert(fc.property(fc.constantFrom(...assertions), fc.constantFrom(" ", "\t", "\u00a0"), (phrase, gap) => {
    const copy = phrase.replaceAll(" ", gap);
    for (const path of ["index.md", "harness.md", "docs/getting-started.md", "docs/in-place-rotation.md"]) {
      assert.throws(() => passages(path, "Intro\n" + copy), /:2:.*cli\.handoff/);
    }
    for (const path of ["index.html", "harness/index.html", "docs/getting-started/index.html", "docs/in-place-rotation/index.html"]) {
      assert.throws(() => passages(path, "<p>" + copy.replace("20", "<em>20</em>") + "</p>"), /cli\.handoff/);
    }
    assert.doesNotThrow(() => passages("blog/rex-and-the-layer-above-the-harness.md", copy));
  }));
  assert.throws(() => passages("models/claude-pro-vs-max-5x-20x.md", "A compact handoff summary of the active Git worktree state"), /cli\.handoff/);
  for (const text of ["Up to 20 recent messages", "The last 20 lines in the log", "A 20-turn benchmark"]) {
    assert.doesNotThrow(() => passages("index.md", text));
  }
});

it("flags Trail pins and legacy commands in current guides while keeping named measurements", () => {
  const mac = "docs/mac-mini-always-on-coding-agent-host.md";
  const calculator = "tools/agent-cost-calculator.md";
  fc.assert(fc.property(fc.nat(), fc.nat(), fc.nat(), fc.boolean(), (major, minor, patch, prefix) => {
    const version = (prefix ? "v" : "") + [major, minor, patch].join(".");
    const pin = "Vapor Trail " + version;
    assert.throws(() => passages(mac, "Setup\n" + pin), /:2:.*trail\.install/);
    assert.throws(() => passages("compare/test/index.html", "<p>Use <em>" + pin + "</em></p>"), /trail\.install/);
    assert.throws(() => passages(calculator, "gh release download " + version + " --repo vaportown/vapor-trail"), /trail\.install/);
    assert.throws(() => passages(calculator, "# Vapor Trail zero-prompt usage ledger (" + version + ")"), /trail\.install/);
    assert.doesNotThrow(() => passages("blog/measurement.md", pin));
    assert.doesNotThrow(() => passages(mac, "Cumulus " + version + " watches Vapor Trail commands."));
    assert.doesNotThrow(() => passages(mac, "Review Vapor Trail with Cumulus " + version + "."));
  }));
  for (const text of ["brew install vaportown/tap/vapor-trail", "vapor-mac/releases/latest/download/install.sh",
    "trail status --provider openai", "trail status --days 14", "trail turns --limit 20", "trail fuel --fee 200", "trail sync --agy"]) {
    assert.throws(() => passages("models/test.md", text), /trail\.(install|commands)/);
  }
  const basis = "Basis: models.dev 2026-12-06 standard-text-v1 snapshot bundled in [Vapor Trail v0.2.0](https://github.com/vaportown/vapor-trail).";
  assert.throws(() => passages(calculator, basis), /trail\.install/);
  assert.throws(() => passages(calculator, basis + " Install Vapor Trail v0.2.0."), /trail\.install/);
  assert.throws(() => passages("docs/missions.md", "Install Trail 0.1.3"), /trail\.install/);
  assert.doesNotThrow(() => passages("docs/missions.md", "The download includes the CLI, daemon, and Trail 0.1.3."));
  assert.doesNotThrow(() => passages(mac, "vapor trail badge --days 30\nvapor trail fuel --account work --month 2026-12 --fee 200"));
});

it("isolates the monthly amount, currency, and interval from annual changes and response order", () => {
  fc.assert(fc.property(fc.nat(), fc.nat(), fc.boolean(), (amountCents, annualCents, reverse) => {
    const monthly = { id: "monthly", amountCents, interval: "month", currency: "USD", untracked: annualCents };
    const plans = [monthly, { id: "annual", amountCents: annualCents }];
    assert.deepEqual(monthlyPlan({ ok: true, plans: reverse ? plans.reverse() : plans }),
      { amountCents, currency: "usd", interval: "month" });
    assert.throws(() => monthlyPlan({ ok: true, plans: [monthly, monthly] }));
    assert.throws(() => monthlyPlan({ ok: true, plans: [{ ...monthly, amountCents: -1 }] }));
  }));
  assert.throws(() => monthlyPlan({ ok: true, plans: [] }));
  assert.throws(() => monthlyPlan({ ok: false }));
});

it("keeps visible text, accessible labels, and search metadata together across inline markup", () => {
  const word = fc.stringMatching(/^[a-zA-Z0-9]{1,16}$/);
  fc.assert(fc.property(word, word, fc.constantFrom("b", "i", "span", "code"), (a, b, tag) => {
    const body = "<meta name=description content='" + a + "'><meta property='og:title' content='" + b +
      "'><p>" + a + " &amp; <" + tag + ">" + b + "</" + tag + ">.</p><img alt='alt'>" +
      "<button aria-label='button' title='title'>Use</button>" +
      "<script>hidden()</script><style>hidden</style><template>hidden</template><svg><text>hidden</text></svg>";
    assert.deepEqual(extractHtml(body), [a, b, a + " & " + b + ".", "alt", "button", "title", "Use"]);
  }));
});

it("preserves inert examples, line addresses, and single-passage contexts through serialization", () => {
  const fragment = fc.oneof(fc.string(), fc.constantFrom("\n", "\r", "\u001c", "\u001d", "\u001e", "\u0085",
    "\u2028", "\u2029", "# watch[bad]", "<!-- claim[example] -->", "// claim[example]"));
  fc.assert(fc.property(fc.array(fragment, { minLength: 1 }), (parts) => {
    const rows = passages("article.md", parts.join("\n"));
    const lines = serialize(rows).split(/[\n\r\v\f\u001c-\u001e\u0085\u2028\u2029]/);
    for (const row of rows) {
      assert.equal(lines[row.line - 1], "> " + row.text);
      assert.equal(lines[row.line], "");
      assert.ok(row.text.trim());
    }
  }));
});

it("binds the installed CLI and signed commit to the site's release tag", () => {
  fc.assert(fc.property(fc.stringMatching(/^[a-f0-9]{40}$/), (commit) => {
    const version = CUMULUS_VERSION;
    const release = { commit, tag: "v" + version, version };
    assert.equal(verifyRelease(release), commit);
    assert.throws(() => verifyRelease({ ...release, tag: release.tag + "0" }));
    assert.throws(() => verifyRelease({ ...release, version: version + "-dev" }));
    assert.throws(() => verifyRelease({ ...release, commit: commit.slice(1) }));
  }));
});

it("measures the named release by unpacked bytes and rejects an unrelated archive", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 2 ** 31 }), fc.nat(), (bytes, patch) => {
    const version = "0.9." + patch;
    const asset = "VaporBrowser-" + version + "-macos.zip";
    const url = "https://github.com/vaportown/vapor-browser/releases/download/v" + version + "/" + asset;
    const registry = { claims: { "browser.archive": { sources: [{ url }] } } };
    assert.equal(archiveRelease(registry, { version }).asset, asset);
    assert.throws(() => archiveRelease(registry, { version: version + "-preview" }));
    assert.throws(() => archiveRelease(registry, { version: "0.10." + patch }));
    assert.equal(unpackedBytes("Archive: zip\n---------                     -------\n " + bytes + "     239 files\n"), bytes);
    assert.throws(() => unpackedBytes("partial archive " + bytes));
  }));
});

it("indexes every configured watch and fails on a missing final occurrence", () => {
  const temp = mkdtempSync(join(tmpdir(), "content-review-"));
  try {
    const build = join(temp, "client");
    mkdirSync(build);
    writeFileSync(join(build, "sitemap.xml"), "<urlset><loc>https://vapor.town/</loc><loc>https://vapor.town/index.md</loc></urlset>");
    writeFileSync(join(build, "index.html"), "<p>Use Linux.</p><script>Linux</script>");
    writeFileSync(join(build, "index.md"), "<!-- claim[example] -->\n\nCosts $50");
    const config = { claims: {
      cli: { sources: [{ path: "release" }, { repository: "vapor", path: "install" }], mentions: ["Linux"], targets: [{ quote: "Use" }] },
    } };
    const occurrences = [{ path: "index.html.txt", line: 1, kind: "watch", text: "> Use Linux." }];
    const row = { id: "cli", status: "ok", reasons: [], mentions: ["Linux"], occurrences };
    const stats = inventory(build, temp, config, () => [row]);
    assert.deepEqual(stats, { files: 2, sitemap: 2, alternates: 0, claims: 1, passages: 3, watched: 1, unmapped_signals: 1 });
    const published = JSON.parse(readFileSync(join(temp, "cumulus.json"), "utf8"));
    verifyPublishedRegistry(published, config);
    const claim = published.claims.cli;
    assert.deepEqual(claim.targets, []);
    assert.deepEqual(claim.sources, [{ repository: "site", path: "release" }, { repository: "vapor", path: "install" }]);
    claim.sources[0].line = "an obsolete value";
    assert.throws(() => verifyPublishedRegistry(published, config), /published watches have changed/);
    const rows = readFileSync(join(temp, "passages.jsonl"), "utf8").trim().split("\n").map((s) => JSON.parse(s));
    assert.deepEqual(rows[0].watches, ["cli"]);
    assert.equal(rows[2].line, 3);
    assert.deepEqual(rows[2].signals, ["amount"]);
    assert.throws(() => inventory(build, temp, config, () => [{ ...row, occurrences: [] }]), /missing published watch/);
    assert.throws(() => inventory(build, temp, config, () => [row], { cli: ["index.md"] }), /missing watch on index.md/);
    assert.throws(() => inventory(build, temp, config, () => [row], { cli: [] }), /no required routes/);
    assert.throws(() => inventory(build, temp, config, () => [row], { missing: ["index.md"] }), /Assign each/);
    assert.throws(() => inventory(build, temp, config, () => [row], {}), /Assign each/);
    const linked = { claims: {
      cli: { ...config.claims.cli, dependsOn: ["source"] },
      source: { sources: [{ path: "release" }] },
    } };
    const dependency = { id: "source", status: "ok", reasons: [], occurrences: [] };
    assert.equal(inventory(build, temp, linked, () => [row, dependency], { cli: ["index.html"] }).claims, 2);
    const html = '<link rel="alternate" type="text/markdown" href="/alternate.md"><p>Use Linux.</p>';
    writeFileSync(join(build, "index.html"), html);
    assert.throws(() => inventory(build, temp, config, () => [row]), /missing Markdown twin alternate.md/);
    writeFileSync(join(build, "alternate.md"), "Related instructions");
    assert.equal(inventory(build, temp, config, () => [row]).alternates, 1);
    writeFileSync(join(build, "sitemap.xml"), "<urlset><loc>https://vapor.town/docs/example.md</loc></urlset>");
    assert.throws(() => inventory(build, temp, config, () => [row]), /missing sitemap document/);
    assert.throws(() => attachWatches(new Map(), [row]), /passage mismatch/);
    assert.throws(() => attachWatches(new Map(), [{ ...row, status: "failed", reasons: ["source missing"] }]), /source missing/);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

it("indexes page twins and feeds without interpreting script text or unrelated XML", () => {
  fc.assert(fc.property(fc.stringMatching(/^[a-z]{1,12}$/), (slug) => {
    const url = "https://vapor.town/" + slug;
    const sitemap = "<urlset><loc>" + url + "/</loc><loc>" + url + ".md</loc></urlset>";
    assert.deepEqual([...sitemapFiles(sitemap)], [slug + "/index.html", slug + ".md"]);
    const feed = "<feed><title>" + slug + "</title><content><![CDATA[<p>Use <em>" + slug +
      "</em>.</p><script>hidden()</script>]]></content></feed>";
    assert.deepEqual(passages("atom.xml", feed).map((row: { text: string }) => row.text), [slug, "Use " + slug + "."]);
  }));
  assert.throws(() => sitemapFiles("<urlset><loc>https://elsewhere.example/</loc></urlset>"));
  assert.throws(() => sitemapFiles("<!DOCTYPE urlset><urlset/>"), /document type/);
  assert.deepEqual(passages("vocab.md", "A vlint visual lint reference")[0].signals, []);
  assert.deepEqual(passages("vocab.md", "Run vlint check")[0].signals, ["procedure"]);
});

it("guards the Vapor license on both homepage representations without blocking other products", () => {
  assert.throws(() => passages("index.md", "Vapor is open source."), /license/);
  assert.throws(() => passages("index.html", "<h1>Run your swarm. Open-<b>source</b>.</h1>"), /license/);
  assert.doesNotThrow(() => passages("index.md", "vlint is open source."));
});
