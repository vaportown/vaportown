// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { renderDocMarkdown } from "@vaportown/domain";
import fc from "fast-check";
import { marked } from "marked";
import { POST_AGENT_BROWSERS } from "../../apps/web/src/data/blog/post-agent-browsers.tsx";
import { COMPARE_PAGES, renderComparisonMarkdown } from "../../apps/web/src/data/comparisons.ts";
import { DOC_PAGES, SITE_META } from "../../apps/web/src/data/docs.ts";
import { FORUM_THREADS, renderForumThreadMarkdown } from "../../apps/web/src/data/forum-threads.ts";
import { buildMarketingMarkdownDocs } from "../../apps/web/src/data/marketing-markdown.ts";
import { CLI_VERSION, MAC_CLI_VERSION, MAC_DMG_URL, MAC_HOST_SETUP, MAC_VERSION } from "../../apps/web/src/data/product.ts";

const marketing = buildMarketingMarkdownDocs(SITE_META.url);
const browser = marketing.find((page) => page.routePath === "/browser")!.content;
const harness = marketing.find((page) => page.routePath === "/harness")!.content;
const commands = (markdown: string) =>
  marked.lexer(markdown).flatMap((block) => block.type === "code" ? [block.text] : []);

// spec[verify app.panel.vocabulary]
test("the Mac guide names the apps where the reader needs them and explains the Field", () => {
  const page = DOC_PAGES.find(page => page.slug === "mac-app")!;
  const section = page.sections.find(section => section.id === "session-apps")!;
  const text = renderDocMarkdown({ ...page, sections: [section] }, SITE_META);
  assert.match(text, /Keep a reading list above a session/);
  assert.match(text, /⌘J[\s\S]+New tab[\s\S]+Search links[\s\S]+already pinned[\s\S]+rename the Links tab to Reading/);
  assert.match(text, /Forum shows project discussions\. Your Field holds the records/);
  assert.match(text, /Pinning a tab leaves access to those records unchanged/);
  assert.match(text, /\/docs\/plugins#field-views/);
  assert.match(text, /Unavailable here[\s\S]+connected to the Mac running the session[\s\S]+No matches[\s\S]+saved on that Mac/);
  assert.ok(DOC_PAGES.find(page => page.slug === "plugins")?.sections.some(section => section.id === "field-views"));
  assert.doesNotMatch(page.navLabel, /Field/);
});

test("the homepage links to the browser handoff without repeating its sign-in demo", () => {
  const home = marketing.find(entry => entry.routePath === "/")!.content;
  assert.match(home, /\[Vapor Browser\]\(https:\/\/vapor\.town\/browser\)/);
  assert.doesNotMatch(home, /sample sign-in/);
  assert.match(browser, /sample sign-in and two-step verification.+deployments.+Return to agent\. The tab stays/);
  assert.doesNotMatch(browser, /sample Google Sheets|Choose Work|Night Ferry|choose a ride|Send the moon/i);
  assert.match(browser, /Sign in and return the tab/);
  assert.match(browser, /Check the site and account before/);
  assert.match(browser, /interactive example.+\/browser#teach/);
});

test("each browser handoff step has a separate command and uses the returned tab ID", () => {
  const steps = commands(browser).filter((code) => /\bvapor-browser (open|snapshot|click|type|show|teach|run)\b/.test(code));
  assert.deepEqual(steps.map((code) => code.split(" ")[1]), ["open", "snapshot", "show"]);
  for (const step of steps) {
    assert.doesNotMatch(step, /[\n;&|]|tab_\d+|@e\d+|--epoch \d+/);
  }
  assert.match(steps[0]!, /^vapor-browser open https:\/\/console\.example\.com --profile work$/);
  assert.equal(steps[1], "vapor-browser snapshot TAB_ID");
  assert.match(steps[2]!, /^vapor-browser show TAB_ID --wait --message "[^"]+"$/);
  assert.match(browser, /tabId[\s\S]+done[\s\S]+snapshot/);
  assert.match(browser, /\/docs\/vapor-browser#workflows/);
});

test("the CLI page links to the guide that scopes a second host to one status read", () => {
  const guide = DOC_PAGES.find((page) => page.path === "/docs/pool-and-rex")!;
  const section = guide.sections.find((item) => item.id === "two-machines")!;
  const md = renderDocMarkdown(guide, SITE_META);
  const steps = commands(md).filter((code) => /\bssh |VAPOR_DAEMON_URL=/.test(code));
  assert.equal(steps.length, 2);
  assert.deepEqual(steps, section.codeBlocks!.map((block) => block.code));
  assert.equal(steps[0], "ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:17845:127.0.0.1:7845 user@primary-host");
  assert.equal(steps[1], "VAPOR_DAEMON_URL=http://127.0.0.1:17845 vapor harness status");
  assert.match(md, /local data.+online.+other host/);
  assert.match(md, /Ctrl\+C/);
  assert.match(harness, /\/docs\/pool-and-rex#two-machines/);
});

test("marketing links to the Mac disk image and keeps manual setup in the host guides", () => {
  // Only the agent's text block can mention the flag to rule it out.
  function withoutGuard(page: string) {
    const guard = "Omit --with-vapor and --start-new-host.";
    const preview = marked.lexer(page).find(b => b.type === "code" && b.lang === "text" && b.text.includes(guard));
    return preview ? page.replace(preview.raw, () => preview.raw.replace(guard, "")) : page;
  }
  for (const route of ["/", "/browser", "/download", "/docs/getting-started"]) {
    const page = marketing.find(entry => entry.routePath === route)?.content
      ?? renderDocMarkdown(DOC_PAGES.find(entry => entry.path === route)!, SITE_META);
    assert.equal(page.split(MAC_DMG_URL).length, 2, route);
    assert.doesNotMatch(withoutGuard(page), /--start-new-host|⌘⇧V|Install via terminal/i, route);
  }
  for (const route of ["/docs/mac-app", "/docs/mac-mini-always-on-coding-agent-host"]) {
    const page = renderDocMarkdown(DOC_PAGES.find(entry => entry.path === route)!, SITE_META);
    const setup = commands(withoutGuard(page)).filter(code => code.includes("--start-new-host"));
    assert.equal(setup.length, 1);
    assert.equal(setup[0]!.replace(/^#[^\n]+\n/, ""), MAC_HOST_SETUP);
    assert.doesNotMatch(MAC_HOST_SETUP, /^\s*open\s/m);
    const section = page.split("\n## ").find(part => part.includes(MAC_HOST_SETUP))!;
    const open = section.indexOf("Applications in Finder");
    assert.ok(open >= 0 && open < section.search(/Click Vapor in the menu bar|leave Keep unlocked off/), route);
    if (route === "/docs/mac-app") assert.match(page, /quit (?:Vapor|the app)/i);
  }
});

test("the plugin guide shows what a shared app file gives the recipient", () => {
  const guide = DOC_PAGES.find((page) => page.slug === "plugins")!;
  const section = guide.sections.find((entry) => entry.id === "field-views")!;
  for (const text of [section.paragraphs.join(" "), renderDocMarkdown(guide, SITE_META)]) {
    assert.match(text, /signed file.*reuse and share the design/);
    assert.match(text, /items and favorites stay on your device/);
    assert.match(text, /On Mac.*Apps.*New app.*Create app.*Add item.*Save.*Share.*Share app/);
    assert.match(text, /Open app.*Add app.*starts empty/);
    assert.match(text, /vapor tui.*6.*n.*s.*Enter.*new file path.*books\.vapor-app\.json.*Enter to save.*o.*Enter.*a.*Add app/);
  }
});

test("the CLI shows the first session and keeps manual approvals and a watch without merge available", () => {
  const mac = renderDocMarkdown(DOC_PAGES.find(page => page.slug === "mac-app")!, SITE_META);
  assert.ok(mac.includes("Vapor for Mac " + MAC_VERSION + " installer selects CLI and daemon " + MAC_CLI_VERSION));
  assert.ok(harness.includes("CLI and host " + CLI_VERSION));
  for (const cmd of ["vapor claude", "vapor codex", "vapor agy"]) assert.ok(harness.includes("`" + cmd + "`"));
  assert.match(harness, /automatic permission review/);
  assert.deepEqual(commands(harness).filter(code => /\bvapor claude\b/.test(code)), [
    "vapor claude --no-auto-approve --approvals off --permission-mode default",
  ]);
  const watch = harness.split("\n").find(line => line.includes("vapor land --no-merge"))!;
  assert.match(watch, /after pushing/i);
  assert.match(watch, /from your Vapor session/);
  assert.doesNotMatch(watch, /vapor land --merge/);
  assert.ok(commands(harness).includes("vapor land --forges\nvapor land --list"));
});

// Only run this fixed predicate with generated input. Never send a published
// command, article, or URL to a shell.
const predicate = (expected: string) => `END { exit (NR != 1 || $0 != "${expected}") }`;
const selectTab = "END { if (NR == 1 && /^tab_[0-9]+$/) print }";

test("browser examples check the returned status before a follow-up command", () => {
  const pages = [
    ["/browser", browser] as const,
    ...DOC_PAGES.map((p) => [p.path, renderDocMarkdown(p, SITE_META)] as const),
    ...COMPARE_PAGES.map((p) => [p.path, renderComparisonMarkdown(p, SITE_META.url)] as const),
    ...FORUM_THREADS.map((p) => [p.path, renderForumThreadMarkdown(p, SITE_META.url)] as const),
    ["/blog/" + POST_AGENT_BROWSERS.slug, POST_AGENT_BROWSERS.markdownBody] as const,
  ];
  const covered = new Set<string>();
  for (const [path, markdown] of pages) {
    for (const block of marked.lexer(markdown)) {
      if (block.type !== "code") continue;
      const lines = block.text.trim().split("\n").map((s: string) => s.trim());
      for (const [index, line] of lines.entries()) {
        const match = /\bvapor-browser (login|show|teach)\b/.exec(line);
        if (!match || index === lines.length - 1) continue;
        const operation = match[1];
        const label = path + " " + operation;
        const expected = operation === "teach" ? "learned" : "done";
        assert.equal(lines[0], "(", label);
        assert.equal(lines.at(-1), ")", label);
        assert.match(line, /^result=\$\(vapor-browser .+\) \|\| exit 1$/, label);
        if (operation === "show") assert.match(line, / --wait\b/, label);
        if (line.includes('show "$tab"')) {
          assert.equal(lines[index - 3], `tab=$(printf '%s' "$tabs" | plutil -extract "$n.tabId" raw -expect string - |`, label);
          assert.equal(lines[index - 2], `awk '${selectTab}')`, label);
          assert.equal(lines[index - 1], 'test -n "$tab" || exit 1', label);
        }
        assert.equal(lines[index + 1], `printf '%s' "$result" | plutil -extract status raw -expect string - |`, label);
        assert.equal(lines[index + 2], `awk '${predicate(expected)}' || exit 1`, label);
        covered.add(path.split("/")[1] + "/" + operation);
      }
    }
  }
  for (const key of ["docs/login", "docs/show", "docs/teach", "compare/login", "forum/show", "blog/show"]) {
    assert.ok(covered.has(key), key);
  }
});

test("the selected tab ID must be one complete line before command substitution", () => {
  for (const id of ["tab_5", "tab_5\n", "\ntab_5", "tab_5x", "--url", "", "tab_5\ntab_1"]) {
    const result = spawnSync("awk", [selectTab], { input: id + "\n", encoding: "utf8", timeout: 2000 });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, id === "tab_5" ? "tab_5\n" : "");
  }
});

test("only a single exact success status can resume the example", () => {
  for (const expected of ["done", "learned"]) {
    const check = (value: string) => {
      const result = spawnSync("awk", [predicate(expected)], { input: value + "\n", timeout: 2000 });
      assert.equal(result.status, value === expected ? 0 : 1, JSON.stringify(value));
    };
    for (const value of ["done", "learned", "cancelled", "", expected + "\n", "\n" + expected]) check(value);
    fc.assert(fc.property(fc.string({ maxLength: 28 }), (suffix) => check(expected + suffix)), { numRuns: 12 });
  }
});
