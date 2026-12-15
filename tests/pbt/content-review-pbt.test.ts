// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { attachWatches, extractHtml, inventory, parseQuery, previewPassages, previewRows, passages, serialize, sitemapFiles, verifyCatalogRows, verifyPublishedRegistry, verifyWatchScope } from "../../scripts/content-review.mjs";
import { archiveRelease, unpackedBytes } from "../../scripts/content-browser.mjs";
import { CLI_HOST_SETUP, CLI_QUICK_SETUP, CLI_VERSION, CUMULUS_VERSION, LOCAL_BIN_PATH, MAC_DMG_URL, MAC_VERSION, PINNED_CLI_INSTALL } from "../../apps/web/src/data/product.ts";
import { HOW_VAPOR_WORKS_DIAGRAM_SPEC, VAPOR_DIAGRAM_SPEC } from "../../apps/web/src/lib/vapor-diagrams/catalog.ts";
import { escapeXml, renderDiagram } from "../../apps/web/src/lib/vapor-diagrams/render.ts";
import { verifyRelease } from "../../scripts/content-pins.mjs";
import { buildWorkstationBootstrap, SUBSCRIPTION_POOL_PORTFOLIOS } from "../../apps/web/src/data/tools/catalog.ts";
import { AGENT_RATE_MODELS, ratesFor } from "../../apps/web/src/data/tools/rates.ts";
import { ACCOUNT_DELETION_STEPS, accountDeletionFailureMessage } from "../../apps/web/src/server/account-deletion.ts";
import { passageCases, passageSuites } from "../../scripts/content-exercise.mjs";
import { monthlyPlan, planReview } from "../../scripts/content-plans.mjs";
import { musicReferences, verifyMissionInstall, verifyMonthlyOffer } from "../../scripts/content-examples.mjs";

it("runs both coverage checks against a full pull request base and preserves failure codes", () => {
  // Run only these fixed lines. The property job has Bash but no Cumulus install.
  const guard = '[[ "$BASE" =~ ^[0-9a-f]{40}$ ]] || exit 2';
  const compare = 'cumulus coverage --since "$BASE" --fail-on-loss --fail-on-exclusion --candidates';
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const step = [
    "        if: github.event_name == 'pull_request'",
    "        env:",
    "          BASE: ${{ github.event.pull_request.base.sha }}",
    "        run: |",
    "          " + guard,
    "          " + compare,
  ].join("\n");
  const start = workflow.indexOf(step + "\n");
  const install = workflow.lastIndexOf("uses: vaportown/cumulus@", start);
  assert.ok(start >= 0 && install >= 0 && !/^  [^ ]/m.test(workflow.slice(install, start)),
    "Install Cumulus in the same job before comparing the pull request base");
  const script = ['cumulus() { printf "%s\\n" "$@"; return "$RESULT"; }', guard, compare].join("\n");
  function run(base: string, result: number) {
    return spawnSync("bash", ["-e", "-c", script], { encoding: "utf8", env: { BASE: base, RESULT: String(result) } });
  }
  const sha = fc.uint8Array({ minLength: 20, maxLength: 20 }).map(bytes => Buffer.from(bytes).toString("hex"));
  fc.assert(fc.property(sha, (base) => {
    for (const result of [0, 1, 2]) {
      const accepted = run(base, result);
      assert.equal(accepted.status, result, accepted.stderr);
      assert.equal(accepted.stdout, `coverage\n--since\n${base}\n--fail-on-loss\n--fail-on-exclusion\n--candidates\n`);
    }
    const short = run(base.slice(1), 0);
    assert.equal(short.status, 2);
    assert.equal(short.stdout, "");
  }), { numRuns: 6 });
  for (const base of ["", "HEAD", "-".repeat(40), "b".repeat(41), "a".repeat(40) + "\n"]) {
    const invalid = run(base, 0);
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, "");
  }
});

it("keeps the generated workstation commands in order and reviews each line separately", () => {
  const route = "tools/coding-agent-workstation-bootstrap";
  const script = buildWorkstationBootstrap({
    platform: "macos-arm64", harnesses: ["claude", "codex", "agy"], seatsPerHarness: 2,
    includeVaporBrowser: true, includeVaporTrail: true,
  }).installScript;
  const html = (s: string) => "<pre><code><span>" + escapeXml(s) + "</span></code></pre>";
  const md = (s: string) => "```sh\n" + s + "\n```";
  const commands = script.split("\n");
  const expected = commands.map((s) => s.trim().replace(/\s+/gu, " ")).filter(Boolean);
  const cases = [
    [route + "/index.html", html], [route + ".md", md], ["llms-full.txt", md],
  ] as const;
  for (const [name, render] of cases) {
    const lines = passages(name, render(script)).map(({ text }: { text: string }) => text);
    assert.deepEqual(lines.filter((s: string) => !s.startsWith("```")), expected);
    assert.throws(() => passages(name, render(script) + "\n\n" + render(script)), /tools\.workstation/);
    assert.throws(() => passages(name, "No setup example"), /tools\.workstation/);
    const wrong = render(script.replace("vapor daemon install", "vapor daemon status"));
    for (const pair of [[wrong, render(script)], [render(script), wrong]]) {
      assert.throws(() => passages(name, pair.join("\n\n")), /tools\.workstation/);
    }
  }
  for (const invalid of [
    html(script).replace("<code>", "<code>exit 0<br>"),
    html(script).replace("<code>", "<code><div>exit 0</div>"),
    html(script).replace("<pre>", "<pre hidden>"),
    html(script).replace("<span>", "<span hidden>"),
    "<section hidden>" + html(script) + "</section>",
  ]) assert.throws(() => passages(route + "/index.html", invalid), /tools\.workstation/);
  const other = md("echo other example");
  assert.doesNotThrow(() => passages("llms-full.txt", [other, md(script), other].join("\n\n")));
  assert.deepEqual(extractHtml(html("first\nsecond")), ["first second"]);
  const reversed = script.replace("vapor harness import\nvapor harness status", "vapor harness status\nvapor harness import");
  assert.notEqual(reversed, script);
  for (const [name, render] of cases) assert.throws(() => passages(name, render(reversed)), /tools\.workstation/);
  fc.assert(fc.property(fc.integer({ min: 0, max: commands.length - 1 }), (index) => {
    const shortened = commands.toSpliced(index, 1).join("\n");
    for (const [name, render] of cases) assert.throws(() => passages(name, render(shortened)), /tools\.workstation/);
  }), { numRuns: 80, seed: 3721 });
});

it("keeps the Mission install URL, requested release, and success chain together", () => {
  const code = [PINNED_CLI_INSTALL + " &&", LOCAL_BIN_PATH + " &&", "vapor --version &&", "vapor trail --version"].join("\n");
  const url = "https://raw.githubusercontent.com/vaportown/vapor/v" + CLI_VERSION + "/scripts/install.sh";
  assert.equal(PINNED_CLI_INSTALL, [
    "(",
    "  installer=$(curl -fsSL " + url + ") &&",
    '  test -n "$installer" &&',
    "  printf '%s\\n' \"$installer\" | VAPOR_VERSION=v" + CLI_VERSION + " sh",
    ")",
  ].join("\n"));
  const formats = [
    ["llms-full.txt", (s: string) => "```sh\ninstaller=$(curl -fsSL example)\n```\n\n```sh Install on a fresh host\n" + s + "\n```"],
    ["docs/missions.md", (s: string) => "```sh Install on a fresh host\n" + s + "\n```"],
    ["docs/missions/index.html", (s: string) => "<pre><code>" + escapeXml(s) + "</code></pre>"],
  ] as const;
  for (const [name, render] of formats) {
    verifyMissionInstall(name, render(code));
    const interrupted = code.replace(") &&\n  test", ") ||\n  test");
    const wrongURL = code.replace(url, url.replace("v" + CLI_VERSION, "main"));
    const wrongVersion = code.replace("VAPOR_VERSION=v" + CLI_VERSION, "VAPOR_VERSION=latest");
    for (const stale of [interrupted, wrongURL, wrongVersion]) {
      assert.notEqual(stale, code);
      assert.throws(() => verifyMissionInstall(name, render(stale)), /cli\.missions/);
      assert.throws(() => verifyMissionInstall(name, render(stale) + "\n\n" + render(code)), /cli\.missions/);
    }
    const lines = code.split("\n");
    for (let i = 0; i < lines.length; i++) {
      assert.throws(() => verifyMissionInstall(name, render(lines.toSpliced(i, 1).join("\n"))), /cli\.missions/);
    }
  }
  const doc = "docs/missions/index.html";
  const rendered = "<pre><code>" + code.split("\n").map(line =>
    '<span class="line">' + escapeXml(line) + "</span>").join("\n") + "</code></pre>";
  const needle = "VAPOR_VERSION=v" + CLI_VERSION;
  const digit = needle.slice(-1);
  const alter = (html: string) => rendered.replace(needle, needle.slice(0, -1) + html);
  verifyMissionInstall(doc, "<pre>vapor --version</pre>" + rendered);
  for (const changed of [
    alter("<span hidden>" + digit + "</span>"),
    alter('<span style="display:none">' + digit + "</span>"),
    alter('<span aria-hidden="true">' + digit + "</span>"),
    alter("<br>" + digit),
    "<section hidden>" + rendered + "</section>",
    '<section style="visibility: hidden">' + rendered + "</section>",
  ]) assert.throws(() => verifyMissionInstall(doc, changed), /cli\.missions/);
});

it("puts the default CLI in PATH before starting the service in a new shell", () => {
  // The installer runs in a child shell. Its message cannot update the caller.
  assert.deepEqual(CLI_QUICK_SETUP.split("\n"), [
    "(",
    "  installer=$(curl -fsSL https://vapor.town/install.sh) &&",
    '  test -n "$installer" &&',
    "  printf '%s\\n' \"$installer\" | sh",
    ") &&",
    'export PATH="$HOME/.local/bin:$PATH" &&',
    "vapor --version &&",
    "vapor daemon install &&",
    "vapor daemon status &&",
    "  vapor harness import &&",
    "  vapor harness status",
  ]);
  assert.equal(CLI_HOST_SETUP, CLI_QUICK_SETUP.replace("https://vapor.town/install.sh",
    "https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh"));
  // A fresh interactive zsh treats a pasted # as a command.
  for (const script of [CLI_QUICK_SETUP, CLI_HOST_SETUP]) assert.doesNotMatch(script, /^\s*#/m);
  assert.equal(MAC_DMG_URL, "https://github.com/vaportown/vapor-mac/releases/download/v" +
    MAC_VERSION + "/Vapor-" + MAC_VERSION + "-macos.dmg");
});

it("checks both Music fallback links against one versioned directory", () => {
  const example = (base: string, next = base) =>
    '<!doctype html><body><noscript><p><a href="' + base + '/docs/language.md">Read the score language in Markdown</a> or ' +
    '<a href="' + next + '/docs/reference.md">look up an instrument or effect</a>.</p></noscript></body>';
  fc.assert(fc.property(fc.uint8Array({ minLength: 8, maxLength: 8 }), (bytes) => {
    const folder = "2.9.1-" + Buffer.from(bytes).toString("hex");
    const base = "/music-assets/" + folder;
    const html = example(base);
    assert.equal(musicReferences(html, "2.9.1"), folder);
    for (const bad of [example(base.replace("2.9.1", "2.9.0")), example(base + "/.."),
      example(base, base + "0"), html.replace("language.md", "reference.md"), html + html,
      html.replaceAll("noscript", "div"), html.replace("Markdown", "HTML")]) {
      assert.throws(() => musicReferences(bad, "2.9.1"));
    }
  }), { seed: 291, numRuns: 60 });
});

it("edits each occurrence of repeated and Unicode text in isolation", () => {
  const claims = { guide: { mentions: ["A"] }, faq: { dependsOn: ["guide"] }, price: { dependsOn: ["faq"] } };
  const prefix = "same long heading ".repeat(3);
  const words = fc.constantFrom("한글", "🏔️ prices", "e\u0301", "é", "```", "> quote", "A", "AA", "A > A",
    prefix + "A", prefix + "B", "quote > " + prefix + "A", "> ".repeat(16) + "A");
  fc.assert(fc.property(fc.array(words, { minLength: 1, maxLength: 72 }), (texts) => {
    const rows = texts.map((text, i) => ({ text, line: i * 2 + 1, watches: text.includes("A") ? ["guide"] : [] }));
    const files = new Map([["guide.txt", rows]]);
    const source = serialize(rows);
    const suites = [...passageSuites(files, claims, 4096)];
    for (const suite of suites) assert.ok(Buffer.byteLength(JSON.stringify(suite)) <= 4096);
    const cases = suites.flatMap(({ cases }) => Object.values(cases)) as {
      before: string; after: string; path: string; expect: string[];
    }[];
    assert.equal(cases.length, texts.length);
    cases.forEach(({ before, after, path, expect }, i) => {
      assert.equal(path, "guide.txt");
      assert.equal(source.indexOf(before), source.lastIndexOf(before));
      assert.ok(source.includes(before));
      const expected = source.split("\n");
      expected[2 * i] += " (limited to the preview)";
      assert.equal(source.replace(before, () => after), expected.join("\n"));
      assert.deepEqual(expect, texts[i]!.includes("A") ? ["faq", "guide", "price"] : []);
    });
  }), { numRuns: 150, seed: 4719 });
});

it("agrees with String.includes on overlapping watches and appended text", () => {
  const word = fc.constantFrom("a", "aa", "aaa", "aaaa", "aba", "bab", "a ", "a (", "> ", "🏔️", "한글", "e\u0301", "é");
  fc.assert(fc.property(fc.array(word, { minLength: 1, maxLength: 12 }),
    fc.array(word, { minLength: 1, maxLength: 8 }), (words, phrases) => {
      const text = words.join("");
      const claims = Object.fromEntries(phrases.map((phrase, i) => ["word" + i, { mentions: [phrase] }]));
      const matching = (input: string) => phrases.flatMap((s, i) => input.includes(s) ? ["word" + i] : []).sort();
      const watches = matching("> " + text);
      const files = new Map([["guide.txt", [{ text, line: 1, watches }]]]);
      const [suite] = passageSuites(files, claims);
      assert.deepEqual(suite!.cases["page.1.line.1"].expect, matching("> " + text + " (limited to the preview)"));
    }), { numRuns: 250, seed: 8181 });
});

it("distinguishes completing a new literal from a missed baseline watch", () => {
  const files = new Map([["guide.txt", [{ text: "Run vlint check", line: 1, watches: [] }]]]);
  const [suite] = passageSuites(files, { run: { mentions: ["vlint check "] }, next: { dependsOn: ["run"] } });
  assert.deepEqual(suite!.cases["page.1.line.1"].expect, ["next", "run"]);
  assert.throws(() => [...passageSuites(files, { run: { mentions: ["vlint check"] } })]);
});

it("keeps the file and line when all labels across pages are identical", () => {
  const pages = ["first.txt", "second.txt"].map((path) => [path,
    Array.from({ length: 35 }, (_, i) => ({ text: "🔁", line: i * 2 + 1, watches: [] }))] as const);
  const suites = [...passageSuites(new Map(pages), {}, 1600)];
  assert.ok(suites.length > 1);
  const cases = suites.flatMap(({ cases }) => Object.keys(cases));
  assert.equal(cases.length, 70);
  assert.equal(new Set(cases).size, 70);
  assert.throws(() => [...passageSuites(new Map(pages), {}, 50)], /first.txt:1/);
});

it("isolates a watch and reopens every dependent of a shared passage", () => {
  const control = { watches: [] };
  const shared = { watches: ["guide", "price"] };
  const narrow = { watches: ["guide"] };
  const claims = { guide: {}, price: {}, faq: { dependsOn: ["price"] }, offer: { dependsOn: ["faq"] } };
  const probes = passageCases([shared, control, narrow], claims);
  assert.deepEqual(probes, [
    { row: control, expected: [] },
    { row: narrow, expected: ["guide"] },
    { row: shared, expected: ["faq", "guide", "offer", "price"] },
  ]);
  assert.equal(passageCases([control, shared], claims).length, 2);
  assert.throws(() => passageCases([control], claims), /No published watches/);
  assert.throws(() => passageCases([shared], claims), /negative control/);
});

it("matches the paths from a passage through a generated dependency graph", () => {
  fc.assert(fc.property(fc.array(fc.nat(1023), { minLength: 1, maxLength: 10 }), fc.nat(1023), (masks, selected) => {
    const ids = masks.map((_, i) => "c" + i);
    const includes = (bits: number) => (_: string, i: number) => Boolean(bits & (1 << i));
    const claims = Object.fromEntries(ids.map((id, i) =>
      [id, { dependsOn: ids.slice(0, i).filter(includes(masks[i]!)) }]));
    const watches = ids.filter(includes(selected | 1));
    const reaches = (id: string): boolean => watches.includes(id) || claims[id]!.dependsOn.some(reaches);
    const [, probe] = passageCases([{ watches: [] }, { watches }], claims);
    assert.deepEqual(probe!.expected, ids.filter(reaches).sort());
  }));
});

it("checks the monthly offer even when the displayed HTML is unchanged", () => {
  const offer = { "@type": "Offer", name: "Vapor Pro (monthly)", price: "10",
    priceCurrency: "USD", url: "https://vapor.town/pricing" };
  const html = (overrides = {}) => {
    const data = { "@graph": [{ "@type": "SoftwareApplication", "@id": "https://vapor.town/#software",
      offers: [{ "@type": "Offer", name: "Local", price: "0" }, { ...offer, ...overrides }] }] };
    return '<p>Vapor Pro costs $10 per month.</p><script type="application/ld+json">' + JSON.stringify(data) + "</script>";
  };
  const monthly = { amountCents: 1000, interval: "month", currency: "usd" };
  verifyMonthlyOffer(html(), monthly);
  assert.deepEqual(extractHtml(html({ price: "99" })), extractHtml(html()));
  for (const edit of [{ price: "99" }, { price: null }, { name: "Vapor Pro (yearly)" },
    { priceCurrency: "EUR" }, { url: "https://vapor.town/" }, { "@type": "Thing" }]) {
    assert.throws(() => verifyMonthlyOffer(html(edit), monthly));
  }
  assert.throws(() => verifyMonthlyOffer(html() + html(), monthly));
  assert.throws(() => verifyMonthlyOffer("<p>No offer</p>", monthly));
  assert.throws(() => verifyMonthlyOffer(html(), { ...monthly, interval: "year" }));
  fc.assert(fc.property(fc.integer({ min: 1, max: 999_999 }), amountCents => {
    const changed = html({ price: (amountCents / 100).toFixed(2) });
    verifyMonthlyOffer(changed, { ...monthly, amountCents });
    assert.throws(() => verifyMonthlyOffer(changed, { ...monthly, amountCents: amountCents + 1 }));
  }));
});


it("keeps a plan with its price and terms through markup, row moves, and label swaps", () => {
  const values = fc.uniqueArray(fc.integer({ min: 1, max: 999 }), { minLength: 2, maxLength: 2 });
  fc.assert(fc.property(values, fc.constantFrom("span", "div", "em", "p", "b"), ([a, b], tag) => {
    const row = (name: string, price: number) => `<tr><th><strong>Team ${name}</strong></th>` +
      `<td><${tag} title="details">$${price}</${tag}></td><td>per<br>seat</td></tr>`;
    const standard = row("Standard", a);
    const premium = row("Premium", b);
    const rows = (body: string) => extractHtml(`<table>${body}</table>`);
    const select = (body: string) => rows(body).filter((s: string) => s.includes("Team Standard"));
    const expected = [`| Team Standard | $${a} | per seat |`];
    assert.deepEqual(select(standard + premium), expected);
    assert.deepEqual(select(premium + standard), expected);
    assert.deepEqual(select(row("Premium", a) + row("Standard", b)), [`| Team Standard | $${b} | per seat |`]);
    assert.ok(rows(standard).includes("details"));
    assert.ok(!rows(standard).includes("$" + a));
  }));
  assert.deepEqual(extractHtml("<p>Before</p><table><tr><td>X<td><td>after</table><p>After</p>"),
    ["Before", "| X |  | after |", "After"]);
});

it("compares the labels and amounts in both published price tables", () => {
  const a = "models/example/index.html";
  const b = "models/example.md";
  const html = "<table><tr><th>Plan<th>Price<tr><td><b>Team</b><td>$20<tr><td>Pro<td>$25</table>";
  const md = "| Plan | Price |\n| --- | ---: |\n| **Team** | $20 |\n| `Pro` | $25 |";
  const check = (body: string, twin: string) => verifyCatalogRows(new Map([
    [a + ".txt", passages(a, body)], [b + ".txt", passages(b, twin)],
  ]));
  check(html, md);
  assert.throws(() => check(html, md.replace("$25", "$20")), /models\/example/);
  assert.throws(() => check(html.replace("Pro", "Team"), md), /models\/example/);
  assert.throws(() => check("", ""), /missing catalog table/);
});

it("detects two matching publications that put the study values in the wrong columns", () => {
  const rows = [
    ["Plan", "Model", "Monthly fee in study", "Estimated monthly API value"],
    ["Claude Ultra", "claude-opus-5-5", "$200", "$11,726"],
    ["Claude Ultra", "claude-fable-5-2", "$200", "$2,460"],
    ["Google AI Ultra 20x", "gemini-4-neon", "$200", "$10,436"],
    ["Google AI Ultra 20x", "gemini-4-carbon", "$200", "$3,477"],
    ["ChatGPT Pro 200", "gpt-6.2-sol", "$200", "$4,484"],
    ["ChatGPT Pro 200", "gpt-6.2-astra", "$200", "$3,538"],
  ];
  const page = "tools/agent-cost-calculator";
  const a = page + "/index.html", b = page + ".md";
  function check(input: string[][]) {
    const html = "<table>" + input.map(row => "<tr><td>" + row.join("<td>")).join("") + "</table>";
    const md = input.map(row => "| " + row.join(" | ") + " |");
    md.splice(1, 0, "| --- | --- | ---: | ---: |");
    verifyCatalogRows(new Map([[a + ".txt", passages(a, html)], [b + ".txt", passages(b, md.join("\n"))]]));
  }
  check(rows);
  for (const [i, row] of rows.entries()) {
    for (const j of row.keys()) {
      const changed = rows.map(r => [...r]);
      changed[i]![j] += " changed";
      assert.throws(() => check(changed), /benchmark/);
    }
  }
  for (const i of rows.keys()) assert.throws(() => check(rows.filter((_, j) => i !== j)), /benchmark/);
  assert.throws(() => check([...rows, rows[1]!]), /benchmark/);
  const extra = ["Example Plan", "Model Q", "$100", "$7,000"];
  assert.throws(() => check([...rows, extra]), /benchmark/);
  assert.throws(() => check([rows[1]!, ...rows]), /benchmark/);
  assert.throws(() => check(rows.map(([plan, model, fee, api]) => [plan!, model!, api!, fee!])), /benchmark/);
});

it("compares the setup paths and sample tool sizes in each published format", () => {
  for (const path of ["docs/cli-skills-and-mcp-setup", "tools/mcp-vs-cli-token-estimator"]) {
    const a = path + "/index.html";
    const b = path + ".md";
    const html = "<table><tr><th>Tool<th>Path<tr><td>Agent<td><code>local.json</code></table>";
    const check = (value: string) => verifyCatalogRows(new Map([
      [a + ".txt", passages(a, html)],
      [b + ".txt", passages(b, "| Tool | Path |\n| --- | --- |\n| Agent | `" + value + "` |")],
    ]));
    check("local.json");
    assert.throws(() => check("global.json"), /tables differ/);
    assert.throws(() => check("local.json` or `global.json"), /tables differ/);
  }
});

it("compares linked labels and mixed code and prose inside setup cells", () => {
  const page = "docs/cli-skills-and-mcp-setup";
  const a = page + "/index.html";
  const b = page + ".md";
  const html = '<table><tr><th>Client<th>Path<tr><td><a href="https://example.org/cli">CLI</a><td><code>local</code> or <code>global</code></table>';
  const md = "| Client | Path |\n| --- | --- |\n| [CLI](https://example.org/cli) | `local` or `global` |";
  const check = (markdown: string) => verifyCatalogRows(new Map([
    [a + ".txt", passages(a, html)],
    [b + ".txt", passages(b, markdown)],
  ]));
  check(md);
  for (const [old, next] of [["CLI", "SDK"], [" or ", " and "], ["global", "local"]] as const) {
    assert.throws(() => check(md.replace(old, next)), /tables differ/);
  }
});

it("keeps literal upstream names out of review prose and model copy", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const { claims } = JSON.parse(read("cumulus.json"));
  for (const [id, claim] of Object.entries(claims) as [string, Record<string, unknown>][]) {
    const { sources, mentions, terms, targets, ...prose } = claim;
    assert.doesNotMatch(JSON.stringify(prose), /\b(?:accounts?|tasks?)\b/i, id);
  }
  const cases = JSON.parse(read("cumulus.tests.json")).cases;
  for (const [id, entry] of Object.entries(cases) as [string, Record<string, unknown>][]) {
    const { path, before, after, repository, ...fields } = entry;
    const upstream = ["vapor", "mac", "trail"].includes(String(repository));
    const content = upstream ? fields : entry;
    assert.doesNotMatch(JSON.stringify([id, content]), /\b(?:accounts?|tasks?)\b/i, id);
  }
  const diagram = read("apps/web/src/lib/vapor-diagrams/catalog.ts")
    .replace('meta: "name_task"', "")
    .replaceAll(/(?:id|to): "(?:accounts|account-pool)"/g, "");
  assert.doesNotMatch(diagram, /(?:^|[^a-z])(?:accounts?|tasks?)(?:$|[^a-z])/i);
  const legacy = "https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans";
  assert.doesNotMatch(read("apps/web/src/data/models.ts").replaceAll(legacy, ""), /\baccounts?\b/i);
  const pages = JSON.parse(read("config/public-claims.json")) as Record<string, string[]>;
  for (const [id, paths] of Object.entries(pages)) {
    assert.deepEqual(retiredRouteWords(id), [], id);
    for (const path of paths) {
      if (["account/index.html", "docs/rex-task-dispatch.md", "docs/rex-task-dispatch/index.html"].includes(path)) continue;
      assert.deepEqual(retiredRouteWords(path), [], id + " " + path);
    }
  }
});

// Match the glossary's digit, separator, camel case, and acronym boundaries.
function retiredRouteWords(value: string) {
  return value.replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z](?!(?:s|es)(?![a-z]))[a-z])/g, "$1 $2")
    .split(/[^a-z]+/i).filter((word) => /^(?:account|task)(?:s|es)?$/i.test(word));
}

it("limits route exceptions to the literal filenames", () => {
  for (const value of ["billing.account2", "account_tools/index.html", "myAccountPage", "APIAccount", "ACCOUNTs", "SubTask"]) {
    assert.equal(retiredRouteWords(value).length, 1, value);
  }
  assert.deepEqual(retiredRouteWords("accounting/Accountant/subtasks"), []);
});

it("exercises a matching source change for every published claim", () => {
  const { claims } = JSON.parse(readFileSync("cumulus.json", "utf8"));
  const { cases } = JSON.parse(readFileSync("cumulus.tests.json", "utf8"));
  type FileRef = { path: string; repository?: string };
  type Edit = FileRef & { kind?: string; expect: string[] };
  const edits: Edit[] = Object.values(cases);
  const missing = Object.keys(claims).filter((id) => !edits.some((edit) =>
    edit.kind !== "document" && edit.expect.includes(id) &&
    claims[id].sources.some((source: FileRef) =>
      source.path === edit.path && source.repository === edit.repository)));
  assert.deepEqual(missing, [], "Add a source edit per claim to cumulus.tests.json");
});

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

it("shows review help without opening an index or running Cumulus", () => {
  for (const name of ["review", "leads"]) {
    const help = execFileSync(process.execPath, ["--import", "tsx", "scripts/content-" + name + ".mjs", "--help"], {
      env: { ...process.env, CUMULUS_BIN: "no-cumulus-needed" },
      encoding: "utf8",
    });
    assert.ok(help.includes("npm run content:" + name));
    assert.match(help, /--candidate/);
    assert.match(help, /--pinned/);
    if (name === "review") {
      assert.match(help, /--fail-on-exclusion/);
      assert.match(help, /--candidates/);
      assert.match(help, /\bdecisions\.json\b/);
      assert.doesNotMatch(help, /\binputs\.json\b/);
    }
  }
});

it("keeps joint decisions separate from individual queries", () => {
  fc.assert(fc.property(fc.constantFrom("prepare", "record-batch"), fc.boolean(), fc.boolean(),
    (command, pinned, first) => {
      const flags = ["--both", ...(pinned ? ["--pinned"] : [])];
      if (first) flags.reverse();
      const args = [command, command === "prepare" ? "cli.commands" : "/tmp/review"];
      const parsed = parseQuery([...flags, ...args]);
      assert.equal(parsed.both, true);
      assert.equal(parsed.pinned, pinned);
      assert.ok(parsed.candidate && parsed.published);
      assert.deepEqual(parsed.args, args);
      for (const other of ["--both", "--candidate", "--published"]) {
        assert.throws(() => parseQuery([other, ...flags, ...args]));
      }
    }));
  assert.equal(parseQuery(["--both", "prepare"]).both, true);
  for (const args of [[], ["check"], ["record"], ["record-batch"], ["record-batch", "a", "b"],
    ["prepare", "--repo", "site=elsewhere"], ["prepare", "--help"]]) {
    assert.throws(() => parseQuery(["--both", ...args]));
  }
});

it("uses the candidate for published decisions, even before the first successful inventory", () => {
  for (const command of ["coverage", "probe", "references"]) {
    const parsed = parseQuery(["--candidate", command]);
    assert.ok(parsed.candidate && parsed.published);
  }
  const read = ["scan", "check", "affected", "find", "chunks", "explain", "candidates", "references", "probe", "coverage"];
  const edit = ["record", "prepare", "record-batch"];
  fc.assert(fc.property(fc.constantFrom(...read, ...edit), fc.boolean(), fc.boolean(), fc.boolean(),
    (command, published, pinned, candidate) => {
      const flags = [...(published ? ["--published"] : []), ...(candidate ? ["--candidate"] : []), ...(pinned ? ["--pinned"] : [])];
      for (const order of [flags, [...flags].reverse()]) {
        const args = [command, ...(command === "check" ? ["--summary"] : [])];
        const parsed = parseQuery([...order, ...args]);
        assert.equal(parsed.pinned, pinned);
        assert.equal(parsed.published, published || candidate);
        assert.equal(parsed.candidate, candidate || (published && edit.includes(command)));
        assert.equal(parsed.references, command === "references");
        assert.deepEqual(parsed.args, command === "check" ? [...args, "--require-reviews"] : args);
      }
    }));
  fc.assert(fc.property(fc.constantFrom("mac", "vapor", "cumulus", "trail"), fc.boolean(),
    (alias, split) => {
      const flag = split ? ["--in", alias] : ["--in=" + alias];
      assert.equal(parseQuery(["probe", "a", ...flag, "--stdin"]).probeAlias, alias);
      assert.throws(() => parseQuery(["probe", "a", ...flag, ...flag]));
    }));
  for (const flags of [["--in"], ["--in="], ["--in", "--stdin"], ["--in=site"]]) {
    assert.throws(() => parseQuery(["probe", "a", ...flags]));
  }
  assert.equal(parseQuery(["--candidate", "probe", "a", "--in=site"]).probeAlias, "site");
  assert.deepEqual(parseQuery(["--pinned"]).args, []);
  assert.deepEqual(parseQuery(["--pinned", "test", "--json"]).args, ["test", "--json"]);
  assert.throws(() => parseQuery(["--published", "test"]));
  assert.throws(() => parseQuery(["--candidate", "test"]));
  assert.deepEqual(parseQuery(["check", "--require-reviews"]).args, ["check", "--require-reviews"]);
  assert.throws(() => parseQuery(["references", "--repo", "app=."]));
  for (const override of [["--repo", "app=."], ["--repo=app=."]]) {
    assert.throws(() => parseQuery(["probe", "guide.md", "--stdin", ...override]));
  }
  for (const word of ["--registry-only", "--repo=app=."]) {
    const args = ["references", "--", word];
    assert.deepEqual(parseQuery(["--candidate", ...args]).args, args);
  }
  assert.throws(() => parseQuery(["--pinned", "references", "--graph", "--repo=app=."]));
  for (const bad of [["--unknown"], ["--published"], ["--candidate"], ["--pinned", "--pinned"], ["other"]]) {
    assert.throws(() => parseQuery(bad));
  }
});

it("resolves build snapshots from the project even inside a temporary candidate", () => {
  fc.assert(fc.property(fc.constantFrom("--candidate", "--published"), fc.boolean(),
    fc.constantFrom("snapshots/site", "../prior site", "archive=v1", "/tmp/site", "./--before"),
    fc.subarray(["--json", "--fail-on-loss"]), (stage, joined, dir, options) => {
      const compare = joined ? ["--against=" + dir] : ["--against", dir];
      const args = [stage, "coverage", ...options, ...compare];
      const before = [...args];
      const expected = joined ? ["--against=" + resolve(dir)] : ["--against", resolve(dir)];
      assert.deepEqual(parseQuery(args).args, ["coverage", ...options, ...expected]);
      assert.deepEqual(args, before);
    }));
  for (const stage of ["--candidate", "--published"]) {
    for (const options of [["--since", "HEAD"], ["--since=main"], ["--against="], ["--against", ""],
      ["--against"], ["--against", "--json"], ["--repo=x=."]]) {
      assert.throws(() => parseQuery([stage, "coverage", ...options]));
    }
  }
  assert.throws(() => parseQuery(["coverage", "--repo", "x=.", "--since", "HEAD"]));
});

it("forwards reference, probe, and coverage arguments and exit codes without checkout bindings", () => {
  const temp = mkdtempSync(join(tmpdir(), "content-references-"));
  try {
    const binary = join(temp, "cumulus");
    writeFileSync(binary, [
      "#!/bin/sh",
      'if [ "$1" = --version ]; then echo "$VERSION"; exit 0; fi',
      'printf "%s\\n" "$@"',
      'exit "$RESULT"',
    ].join("\n"), { mode: 0o755 });
    const run = (args: string[], status: number, version: string = CUMULUS_VERSION) =>
      spawnSync(process.execPath, ["--import", "tsx", "scripts/content-review.mjs", ...args], {
        env: { ...process.env, PATH: temp, CUMULUS_BIN: binary, VERSION: version, RESULT: String(status) },
        encoding: "utf8",
      });
    for (const [status, flags, args] of [
      [0, [], ["coverage", "--since", "HEAD", "--json", "--candidates"]],
      [1, ["--pinned"], ["coverage", "--since=main", "--fail-on-loss", "--fail-on-exclusion", "--candidates"]],
      [2, ["--pinned"], ["coverage", "--against", "../incomplete build", "--candidates"]],
      [0, [], ["references", "--json"]],
      [0, [], ["references", "--in", "vapor", "--registry-only", "--json"]],
      [0, ["--pinned"], ["references", "--registry-only", "--in=mac"]],
      [1, ["--pinned"], ["references", "--in", "missing", "--registry-only"]],
      [0, ["--pinned"], ["references", "--graph", "--json"]],
      [1, ["--pinned"], ["references", "https://example.org/a?b=1&c=2#d", "--exact", "--summary", "--json"]],
      [2, [], ["references", "--exact"]],
      [0, [], ["probe", "guide.md", "--before=--in", "--after=--repo", "--json"]],
      [1, ["--pinned"], ["probe", "guide.md", "--stdin", "--json"]],
      [2, ["--pinned"], ["probe", "unregistered.md", "--stdin"]],
    ] as const) {
      const result = run([...flags, ...args], status);
      assert.equal(result.status, status, result.stderr);
      assert.equal(result.stdout, args.join("\n") + "\n");
    }
    for (const stage of ["--candidate", "--published"]) {
      const mixed = run([stage, "references", "--in", "vapor", "--registry-only"], 0);
      assert.equal(mixed.status, 2);
      assert.match(mixed.stderr, /--registry-only/);
      assert.equal(mixed.stdout, "");
    }
    const mismatch = run(["--pinned", "references"], 0, "0.0.0");
    assert.equal(mismatch.status, 2);
    assert.equal(mismatch.stdout, "");
    assert.match(mismatch.stderr, /Install the Cumulus release/);
    assert.equal(run(["references", "--repo=app=."], 0).status, 2);
    for (const option of [["--in", "mac"], ["--in=mac"]]) {
      const bound = run(["probe", "source.swift", "--stdin", ...option], 0);
      assert.equal(bound.status, 0);
      assert.match(bound.stdout, /--repo\nmac=/);
      assert.equal(bound.stdout.split("--repo\n").length, 2, "bind only the selected project");
    }
    for (const alias of ["missing", "toString", "__proto__"]) {
      const rejected = run(["--pinned", "probe", "file", "--in", alias, "--stdin"], 0);
      assert.equal(rejected.status, 2);
      assert.match(rejected.stderr, /Unknown source repository/);
    }
    assert.equal(run(["probe", "guide.md", "--repo=x=."], 0).status, 2);
    assert.equal(run(["--pinned", "probe", "guide.md", "--stdin"], 0, "0.0.0").status, 2);
    assert.equal(run(["--pinned", "coverage", "--since", "HEAD"], 0, "0.0.0").status, 2);
    assert.equal(run(["--published", "coverage", "--since", "HEAD"], 0).status, 2);
    const check = run(["check"], 1);
    assert.equal(check.status, 1);
    assert.match(check.stdout, /^check\n--require-reviews\n--repo\n/);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

it("recognizes review and retrieval commands in passages without a watch", () => {
  for (const command of ["test", "chunks cli.license", "prepare", "record-batch < answers.json", "references --graph", "probe guide.md --stdin", "coverage --since HEAD", "coverage --against ../previous"]) {
    assert.ok(passages("docs/index.html", "<p>cumulus " + escapeXml(command) + "</p>")[0].signals.includes("procedure"));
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
  for (const name of ["docs/missions.md", "docs/missions/index.html"]) {
    for (const example of ["The download includes the CLI, daemon, and Trail 0.1.3.", "Trail 0.1.3 release"]) {
      assert.throws(() => passages(name, example), /trail\.install/);
    }
    assert.doesNotThrow(() => passages(name, "vapor trail --version"));
  }
  assert.doesNotThrow(() => passages(mac, "vapor trail badge --days 30\nvapor trail fuel --account work --month 2026-12 --fee 200"));
});

it("keeps each Browser wait condition on its own command in guides, templates, and feeds", () => {
  const doc = "docs/vapor-browser.md";
  const article = "blog/claude-code-skills-and-skill-md";
  const wait = "vapor-browser wait tab_1";
  const missing = /browser\.wait/;
  const bad = [
    wait, "vapor-browser wait <tabId>", "vapor-browser wait --selector main",
    wait + " --selector ''", wait + ' --text ""', wait + " --selector --text Ready",
    wait + " --timeout 0 --selector main", wait + " --text Ready --timeout nan",
    wait + " --text '' --text Ready", wait + " --text", wait + " --selector",
    wait + " && echo --text Ready", wait + "; " + wait + " --text Ready",
    wait + " vapor-browser snapshot tab_1 --selector main",
    "`" + wait + "`, then `--text Ready`",
  ];
  for (const text of bad) {
    assert.throws(() => passages(doc, text), missing, text);
    assert.throws(() => passages(article + ".md", text), missing, text);
    assert.throws(() => passages("templates/test.md", text), missing, text);
  }
  assert.throws(() => passages(article + "/index.html", "<pre>" + wait + "\nvapor-browser snapshot tab_1 --selector main</pre>"), missing);
  assert.throws(() => passages("blog/feed.xml", "<feed><content><![CDATA[<pre>" + wait + "</pre>]]></content></feed>"), missing);
  fc.assert(fc.property(fc.nat(), fc.constantFrom("--text 'Ready to go'", '--text "0"', "--selector main",
    "--text false", '--selector "main > form"'), fc.integer({ min: 1, max: 120 }), (id, option, timeout) => {
    const cmd = "vapor-browser wait tab_" + id + " --timeout " + timeout + " " + option;
    assert.doesNotThrow(() => passages(doc, "Run `" + cmd + "` to continue."));
    assert.doesNotThrow(() => passages("templates/test/index.html", "<pre>" + cmd + "</pre>"));
    assert.throws(() => passages(doc, cmd + " | " + wait), missing);
  }));
  assert.doesNotThrow(() => passages(doc, "vapor-browser wait <tabId> --selector main"));
  assert.doesNotThrow(() => passages(doc, "vapor-browser snapshot tab_1"));
  assert.doesNotThrow(() => passages("blog/history.md", wait));
});

it("charges the base rate at 272,000 tokens and applies the higher rate above it", () => {
  const stepped = AGENT_RATE_MODELS.filter((m) => m.tier);
  assert.deepEqual(stepped.map((m) => m.id).sort(), ["gpt-6.2-astra", "gpt-6.2-sol"]);
  for (const model of AGENT_RATE_MODELS) {
    assert.equal(ratesFor(model, 272_000), model);
    assert.equal(ratesFor(model, 272_001), model.tier ?? model);
  }
  fc.assert(fc.property(fc.integer({ min: 1, max: 1_000_000 }), (context) => {
    for (const model of AGENT_RATE_MODELS) {
      const expected = context > 272_000 && model.vendor === "OpenAI" ? model.tier : model;
      assert.equal(ratesFor(model, context), expected);
    }
  }));
});

it("catches retired instructions across templates and model pages without editing history", () => {
  fc.assert(fc.property(
    fc.constantFrom("docs", "templates", "models", "tools", "compare"),
    fc.constantFrom("claude", "codex", "agy"),
    fc.constantFrom("harness", "pool"), fc.boolean(), fc.nat(),
    (section, provider, name, html, days) => {
      const doc = section + (html ? "/example/index.html" : "/example.md");
      const check = (text: string) => passages(doc, html ? "<p><code>" + text + "</code></p>" : text);
      const unsupported = "vapor launch " + provider + " --worktree fix";
      assert.throws(() => check(unsupported), /cli\.worktrees/);
      assert.throws(() => check("vapor " + name + " add " + provider + " --label example"), /cli\.harness/);
      assert.doesNotThrow(() => check("vapor " + name + " add --id example --provider " + provider + " --label example"));
      assert.doesNotThrow(() => check("git worktree add -b fix ../fix && cd ../fix && vapor " + provider));
      assert.throws(() => check("vapor trail status --days " + days), /trail\.commands/);
      assert.doesNotThrow(() => check("vapor trail badge --days " + days));
      assert.doesNotThrow(() => passages("blog/history.md", unsupported));
    },
  ));
  const check = (text: string) => passages("docs/example.md", text);
  for (const example of [
    "vapor trail fuel --account work --fee 10", "trail fuel --month 2026-11 --fee 10",
    "trail fuel --month YYYY-MM", "trail forecast --fuel 100", "trail forecast --fuel 1 && trail status --account work",
    "trail fuel --fee 20; trail fuel --account work --month 2026-11",
  ]) assert.throws(() => check(example), /trail\.commands/);
  for (const example of [
    "vapor trail fuel --fee 10 --month 2026-11 --account work", "vapor trail forecast --account work --fuel 1",
    "trail badge --days 30", "The trail forecast shows the remaining budget.", "trail fuel --month 2026-11",
  ]) assert.doesNotThrow(() => check(example));
});

it("locates browser text and published files when a monthly plan changes", () => {
  const plan = { amountCents: 1200, interval: "month", currency: "usd" };
  const published = {
    id: "pro.monthly", reasons: ["amount changed"],
    occurrences: [{ path: "index.html.txt", text: "> Monthly offer" }],
  };
  const annual = { id: "pro.yearly", review: "Other plan", occurrences: [] };
  fc.assert(fc.property(fc.integer({ min: 1, max: 100_000 }), fc.boolean(), (line, reverse) => {
    const price = {
      id: published.id, review: "Open the browser view.",
      occurrences: [
        { path: "Card.tsx", line, text: "Shared price" },
        { path: "Guide.tsx", line: line + 1, text: "Guide price" },
      ],
    };
    const message = planReview(plan, published, reverse ? [annual, price] : [price, annual]);
    for (const fragment of [
      "amount changed", "1200", "index.html  Monthly offer", price.review,
      `Card.tsx:${line}  Shared price`, `Guide.tsx:${line + 1}  Guide price`,
    ]) assert.ok(message.includes(fragment), fragment);
    assert.ok(!message.includes(annual.review));
  }));
  assert.throws(() => planReview(plan, published, [annual]), /pro\.monthly/);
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

it("keeps music document identity through a player rebuild and reports the actual URL", () => {
  const temp = mkdtempSync(join(tmpdir(), "content-music-"));
  try {
    const config = { claims: { cli: { mentions: ["Submit"] } } };
    const path = "music-assets/2.9.0/docs/dj.md.txt";
    const occurrence = { path, line: 1, kind: "watch", text: "> Submit score" };
    const scan = () => [{ id: "cli", status: "ok", reasons: [], mentions: ["Submit"], occurrences: [occurrence] }];
    const build = join(temp, "client");
    mkdirSync(build);
    writeFileSync(join(build, "index.html"), "<p>Music</p>");
    writeFileSync(join(build, "index.md"), "Music");
    writeFileSync(join(build, "sitemap.xml"), "<urlset><loc>https://vapor.town/</loc></urlset>");
    for (const hash of ["a".repeat(16), "b".repeat(16)]) {
      const directory = "music-assets/2.9.0-" + hash;
      const doc = directory + "/docs/dj.md";
      mkdirSync(join(build, directory, "docs"), { recursive: true });
      writeFileSync(join(build, doc), "Submit score");
      if (hash.startsWith("b")) {
        assert.throws(() => inventory(build, temp, config, scan), /duplicate review path/);
        rmSync(join(build, "music-assets/2.9.0-" + "a".repeat(16)), { recursive: true });
      }
      inventory(build, temp, config, scan);
      const json = (file: string) => JSON.parse(readFileSync(join(temp, file), "utf8"));
      assert.ok(json("cumulus.json").documents.includes(path));
      assert.deepEqual(json("coverage.json").documents.cli, [doc]);
      const line = readFileSync(join(temp, "passages.jsonl"), "utf8").split("\n").find((s) => s.includes("Submit score"));
      assert.equal(JSON.parse(line!).document, doc);
      writeFileSync(join(build, doc), "Submit another score");
      assert.throws(() => inventory(build, temp, config, scan), /passage mismatch/);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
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

it("shows pending watches in a temporary preview without weakening publication", () => {
  const temp = mkdtempSync(join(tmpdir(), "content-preview-"));
  try {
    const build = join(temp, "client");
    mkdirSync(build);
    writeFileSync(join(build, "sitemap.xml"), "<urlset><loc>https://vapor.town/</loc></urlset>");
    writeFileSync(join(build, "index.html"), "<p>Install at $10</p>");
    writeFileSync(join(build, "index.md"), "Install at $20");
    const file = join(temp, "passages.jsonl");
    writeFileSync(file, "last successful inventory");
    const config = { claims: { price: { mentions: ["$10"], maxAgeDays: 30 } } };
    const required = { price: ["index.html"] };
    const row = { id: "price", status: "review", reasons: ["expired"], mentions: ["$10"],
      occurrences: [{ path: "index.html.txt", kind: "watch", line: 1, text: "> Install at $10" }] };
    const run = (entries: unknown[]) => previewPassages(build, config, () => entries, required);
    const { rows, pending } = run([row]);
    assert.deepEqual(pending, ["price"]);
    assert.deepEqual(rows.map((r: { watches: string[] }) => r.watches), [["price"], []]);
    assert.deepEqual(run([{ ...row, status: "ok" }]).pending, []);
    assert.throws(() => run([{ ...row, status: "failed", reasons: ["price missing"] }]), /price missing/);
    assert.throws(() => run([{ ...row, occurrences: [] }]), /missing published watch/);
    assert.throws(() => run([]));
    assert.throws(() => run([row, row]));
    assert.throws(() => previewPassages(build, config, () => [row], { price: ["index.md"] }), /missing watch/);
    assert.throws(() => inventory(build, temp, config, () => [row], required), /expired/);
    assert.equal(readFileSync(file, "utf8"), "last successful inventory");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

it("checks the same claim IDs on shared prose even when a link splits a watch", () => {
  fc.assert(fc.property(
    fc.stringMatching(/^[a-z]{1,12}$/),
    fc.constantFrom("[CLI](/install)", "**CLI**", "`CLI`", "[**CLI**](/install)"),
    fc.boolean(),
    (verb, label, reverse) => {
      const visible = verb + " the CLI on Linux.";
      const text = verb + " the " + label + " on Linux.";
      const html = "docs/index.html";
      const md = "setup.md";
      const check = (gap: boolean, linked = true) => {
        const files = new Map([
          [html + ".txt", passages(html, "<p>" + visible + "</p>")],
          [md + ".txt", passages(md, text + "\n" + text)],
        ]);
        const alternates = new Map(linked ? [[html, md]] : []);
        const occurrences = [
          { path: html + ".txt", line: 1, kind: "watch", text: "> " + visible },
          { path: md + ".txt", line: 1, kind: "watch", text: "> " + text },
          { path: md + ".txt", line: 3, kind: "watch", text: "> " + text },
        ];
        const registry = { claims: { cli: {}, host: {} } };
        const claim = { id: "cli", status: "ok", reasons: [], occurrences };
        const partial = occurrences.filter((_, i) => i !== (reverse ? 0 : 2));
        previewRows({ files, registry, alternates }, [
          claim, { ...claim, id: "host", occurrences: gap ? partial : occurrences },
        ], { cli: [html, md] });
      };
      check(false);
      check(true, false);
      assert.throws(() => check(true), /watch mismatch.*docs\/index\.html.*setup\.md/);
    },
  ), { seed: 66971 });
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

it("tracks the release list across line breaks and keeps the adjacent color out of its review", () => {
  const phrases: string[] = JSON.parse(readFileSync("cumulus.json", "utf8")).claims["tools.cumulus.replay"].mentions;
  const covered = (s: string) => phrases.some((phrase) => s.includes(phrase));
  const rows = (document: string, source: string) =>
    passages(document, source).map((row: { text: string }) => row.text);
  fc.assert(fc.property(
    fc.uniqueArray(fc.constantFrom("Linux", "macOS", "FreeBSD", "Windows", "Solaris"), { minLength: 1 }),
    fc.constantFrom("clay", "sand", "emerald"),
    (os, color) => {
      const sample = JSON.stringify({ os, color }, null, 2);
      const flat = sample.replace(/\s+/g, " ");
      const md = rows("cumulus.md", "Before\n" + sample + "\nAfter");
      const html = rows("cumulus/index.html", "<p>Before</p><pre><code>" + sample + "</code></pre><p>After</p>");
      assert.deepEqual(md, html);
      assert.equal(md.join(" "), "Before " + flat + " After");
      assert.deepEqual(md.filter(covered), ['{ "os": [ "' + os.join('", "') + '" ],']);
      assert.deepEqual(md.slice(2), ['"color": "' + color + '" }', "After"]);
    },
  ), { seed: 130059 });
  const other = ['{', '"os": [', '"Linux"', '],', '"nested": {}', '}'];
  assert.deepEqual(rows("other.md", other.join("\n")), other);
  assert.deepEqual(rows("other.md", other.slice(0, 3).join("\n")), other.slice(0, 3));
});

it("separates the phone attachment limits from the browser output limits", () => {
  const { claims } = JSON.parse(readFileSync("cumulus.json", "utf8"));
  const watches: string[] = claims["ios.context"].mentions;
  const covered = (text: string) => watches.some((phrase) => text.includes(phrase));
  const browser = (limit: number) => "Cap snapshot and log outputs at " + limit + " KiB with disk spill";
  const photo = (size: number) => "Choose an image up to " + size + " MiB, an unlocked PDF, or a UTF-8 text file.";
  const copy = (size: number) => "The copy sent to the host must fit in " + size + " KiB.";
  fc.assert(fc.property(fc.integer({ min: 1, max: 4096 }), (size) => {
    for (const limit of [size, 24, 256]) {
      assert.equal(covered(browser(limit)), false);
      assert.equal(covered("The browser saved " + limit + " MiB of output."), false);
      assert.equal(covered(photo(limit)), true);
      assert.equal(covered(copy(limit)), true);
    }
  }));
});

it("keeps the buildlog fuel unit independent of capture totals and the price snapshot", () => {
  const doc = "buildlog.md";
  const read = (name: string) => readFileSync("apps/web/public/" + name, "utf8");
  const { events, trail } = JSON.parse(read("buildlog.json")).operator;
  const receipts: { calls: number; pricedCalls: number }[] = trail.receipts;
  const tally = (key: "calls" | "pricedCalls") => receipts.reduce((n, r) => n + r[key], 0);
  const source = read(doc);
  const expected = `Trail matched ${receipts.length} of ${events.length} reviewed turns. ` +
    `The matched receipts contain ${tally("calls")} model usage records and ${tally("pricedCalls")} have a reference price.`;
  const lines = passages(doc, source).map(({ text }: { text: string }) => text);
  assert.ok(lines.some((line: string) => line.includes(expected) && line.includes(trail.basis)));
  assert.ok(lines.includes("One fuel equals one cent of standard API token usage."));
});

it("watches every planner fee without treating a vendor price row as a planner example", () => {
  const { claims } = JSON.parse(readFileSync("cumulus.json", "utf8"));
  const mentions: string[] = claims["pricing.planner"].mentions;
  const covered = (row: string) => mentions.some((phrase) => row.includes(phrase));
  for (const { label, exampleFeeUsd } of SUBSCRIPTION_POOL_PORTFOLIOS) {
    assert.ok(covered("| " + label + " | $" + exampleFeeUsd + " |"), label);
  }
  fc.assert(fc.property(
    fc.constantFrom("Claude Pro", "Claude Max", "Claude Ultra", "ChatGPT Pro 200"),
    fc.integer({ min: 1, max: 10_000 }),
    (label, fee) => {
      for (const cell of [label, "**" + label + "**", "[" + label + "](/pricing)"]) {
        assert.equal(covered("| " + cell + " | $" + fee + " monthly | n/a |"), false);
      }
    },
  ));
});

it("keeps shared platform names, browser setup, and rule names out of unrelated reviews", () => {
  for (const [page, text, id] of [
    ["docs/faq", "The CLI and local service run on Apple silicon Macs and Linux", "tools.cumulus.install"],
    ["blog/agent-browsers-and-vapor-browser", "npx playwright-core install chromium", "tools.vlint.install"],
    ["vocab/uneven-gutter", "uneven-gutter", "tools.vlint.geometry"],
    ["vocab/defects/horizontal-overflow", "Eliminate horizontal overflow at 390px", "tools.vlint.receipt"],
    ["buildlog", "Worker usage follows Antigravity launch receipts", "cli.receipt"],
    ["buildlog", "Trail matched 7 of 9 reviewed turns. One fuel equals one cent.", "trail.fuel"],
    ["compare/antigravity-vs-claude-code", "A /browser request with a URL and viewport", "tools.vlint.requests"],
  ] as const) {
    for (const suffix of [".md", "/index.html"]) {
      const row = { text, document: page + suffix };
      verifyWatchScope([{ ...row, watches: ["unrelated"] }]);
      assert.throws(() => verifyWatchScope([{ ...row, watches: [id] }]), /unrelated match/);
    }
  }
});

it("limits deletion recovery messages to completed steps and never promises a refund", () => {
  for (const step of ACCOUNT_DELETION_STEPS) {
    const message = accountDeletionFailureMessage(step);
    const completed = ACCOUNT_DELETION_STEPS.slice(0, ACCOUNT_DELETION_STEPS.indexOf(step));
    assert.match(message, /try again/i);
    assert.doesNotMatch(message, /refund|subscription (?:is|was|has been) cancel|billing has stopped/i);
    assert.equal(message.includes("processed billing"), step === "devices");
    assert.equal(message.includes("devices are signed out"), completed.includes("devices"));
    assert.equal(message.includes("synced data is deleted"), completed.includes("sync"));
  }
});

it("guards the Vapor license on both homepage representations without blocking other products", () => {
  assert.throws(() => passages("index.md", "Vapor is open source."), /license/);
  assert.throws(() => passages("index.html", "<h1>Run your swarm. Open-<b>source</b>.</h1>"), /license/);
  assert.doesNotThrow(() => passages("index.md", "vlint is open source."));
});
