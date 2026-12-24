// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { marked } from "marked";
import { parseFragment } from "parse5";
import { elements, text, type Node } from "../support/html.ts";
import { vocabComparisonPath, vocabTermPath } from "@vaportown/contracts";
import { renderVocabComparisonMarkdown, renderVocabIndexMarkdown, renderVocabSkillMarkdown, renderVocabTermMarkdown, VOCAB_LOOK_COMMAND, VOCAB_SKILL_SETUP } from "@vaportown/domain";
import { VOCAB_COMPARISONS, VOCAB_TERMS, VOCAB_TERM_MAP } from "../../apps/web/src/data/vocab/index.ts";
import { MODEL_LINKS } from "../../apps/web/src/data/model-nav.ts";
import { DIAGRAM_CATALOG } from "../../apps/web/src/lib/vapor-diagrams/catalog.ts";
import { loadBlogBundle } from "../../apps/web/blog/build.mjs";
import { renderLandingRouteHtml } from "../../apps/web/blog/landing-prerender.mjs";
import { escapeFallbackHtml, highlightToHtmlAsync } from "../../apps/web/src/lib/highlighter.ts";
import { BLOG_NAV_ITEMS } from "../../apps/web/src/data/blog/manifest.ts";
import { musicSitemapPaths } from "../../apps/web/src/music-route.ts";
import { ROUTE_PAGE_META } from "../../apps/web/src/data/route-meta.ts";
import { COMPARE_PAGES } from "../../apps/web/src/data/comparisons.ts";
import { PRODUCT_COMPARISONS } from "../../apps/web/src/data/product-comparisons.ts";
import { DOC_PAGES } from "../../apps/web/src/data/docs.ts";
import { FORUM_THREADS, renderForumThreadMarkdown } from "../../apps/web/src/data/forum-threads.ts";
import { MODEL_PAGES } from "../../apps/web/src/data/models.ts";
import { TOOL_NAV_ITEMS } from "../../apps/web/src/data/tool-nav.ts";
import { TEMPLATE_PAGES, formatTemplatePageMarkdown } from "../../apps/web/src/data/templates.ts";
import { CLI_TERMS, FREE_FEATURES, PRICING, PRO_FEATURES, TRIAL_SUMMARY } from "../../apps/web/src/data/plan-features.ts";
import { SETUP, vlint } from "../../apps/web/src/data/guide-setup.ts";
import { CLI_QUICK_SETUP, DOWNLOAD, HOME, INSTALL, LOCAL_BIN_PATH, MAC_DMG_URL, MAC_HOST_SETUP, REPOS } from "../../apps/web/src/data/product.ts";
import { buildMarketingMarkdownDocs } from "../../apps/web/src/data/marketing-markdown.ts";

test("Getting started links each product to its next step without a Studio directory", () => {
  const docs = buildMarketingMarkdownDocs("https://vapor.town");
  assert.ok(!("/studio" in ROUTE_PAGE_META));
  assert.ok(!docs.some(({ routePath, content }) => routePath === "/studio" || /vapor\.town\/studio\b/.test(content)));
  const guide = DOC_PAGES.find(page => page.slug === "getting-started")!;
  const choices = guide.sections.filter(section => ["what-vapor-does", "related-tools"].includes(section.id));
  const copy = choices.flatMap(section => [...(section.bullets ?? []), ...(section.paragraphs ?? [])]).join("\n");
  for (const url of ["/app", "/app#ios", "/harness", "/browser", "/forum", "/music", "/developers", "/blog/measuring-ai-subscription-subsidies"]) {
    assert.ok(copy.includes("](" + url + ")"), url);
  }
  assert.match(copy, /iOS test build/);
  assert.match(copy, /Vapor Pro/);
  assert.ok(!/Missions|Field|reset|daemon|vapord/.test(JSON.stringify(guide.sections[0])));
});
import {
  RECEIPT_FINDING,
  VLINT_DOC_PAGES,
  VLINT_INSTALL,
  VLINT_OVERVIEW,
  getVlintDocBySlug,
  renderVlintDocMarkdown,
  renderVlintSections,
} from "../../apps/web/src/data/vlint-docs.ts";
import { VLINT_NAV_ITEMS, getVlintNavItemBySlug, renderVlintStandaloneLlmsTxt } from "../../apps/web/src/data/vlint-nav.ts";

const origin = "https://vapor.town";

test("diffs distinguish edits from context, including a blank addition, before and after highlighting", async () => {
  const source = "--- a/install.md\n+++ b/install.md\n  <!-- claim[cli.platforms] -->\n- <b>Old</b>\n+ Choose your platform.\n+\n  Download.";
  for (const lang of ["diff", "patch", "text"]) {
    for (const html of [escapeFallbackHtml(source, lang), await highlightToHtmlAsync(source, lang)]) {
      const root = parseFragment(html);
      assert.equal(text(root), source);
      assert.equal(elements(root, "b").length, 0);
      const changed = elements(root, "span").flatMap(span => {
        const classes = span.attrs.find(attr => attr.name === "class")?.value.split(" ") ?? [];
        return classes.filter(name => name.startsWith("diff-")).map(name => [name, text(span)]);
      });
      assert.deepEqual(changed, lang === "text" ? [] : [
        ["diff-removed", "- <b>Old</b>"],
        ["diff-added", "+ Choose your platform."],
        ["diff-added", "+"],
      ]);
    }
  }
});

test("the Cumulus reading view shows the first edit as a diff", async () => {
  const root = parseFragment(renderLandingRouteHtml("/cumulus", await loadBlogBundle()));
  const edit = elements(root, "pre").find(node => text(node).startsWith('- "os":'));
  assert.ok(edit);
  assert.deepEqual(elements(edit, "span").map(node => [node.attrs.find(attr => attr.name === "class")?.value, text(node)]), [
    ["line diff-removed", '- "os": ["macOS", "Linux"]'],
    ["line diff-added", '+ "os": ["macOS"]'],
  ]);
});

test("shell option names stay grouped without changing pasted text or parsing markup", async () => {
  const cmd = "vapor health --session ID --json\n  --label='<b>👋</b>' && tool\t--no-merge -- x--y\ncurl -fsSL url && npm install -g pkg -1";
  const options = (html: string) => {
    const root = parseFragment(html);
    assert.equal(text(root), cmd);
    assert.equal(elements(root, "b").length, 0);
    return elements(root, "span")
      .flatMap(line => line.childNodes.flatMap(node => elements(node, "span")))
      .filter((span) => span.attrs.some(({ name, value }) => name === "class" && value.split(" ").includes("shell-option")))
      .map(text);
  };
  for (const lang of ["sh", "bash", "shell", "zsh"]) {
    for (const html of [escapeFallbackHtml(cmd, lang), await highlightToHtmlAsync(cmd, lang)]) {
      assert.deepEqual(options(html), ["--session", "--json", "--label", "--no-merge", "-fsSL", "-g"]);
    }
  }
  assert.deepEqual(options(escapeFallbackHtml(cmd, "text")), []);
  assert.deepEqual(options(await highlightToHtmlAsync(cmd, "css")), []);
});

test("long installer URLs can wrap between path segments without changing the command", async () => {
  const cmd = "👋\n" + MAC_HOST_SETUP;
  for (const html of [escapeFallbackHtml(cmd, "sh"), await highlightToHtmlAsync(cmd, "bash")]) {
    const root = parseFragment(html);
    assert.equal(text(root), cmd);
    const segments = elements(root, "span")
      .flatMap(line => line.childNodes.flatMap(node => elements(node, "span")))
      .filter((span) => span.attrs.some(({ name, value }) => name === "class" && value.split(" ").includes("shell-path")))
      .map(text);
    assert.ok(segments.includes("vapor-mac/"));
    assert.equal(segments.at(-1), "install.sh)");
    assert.equal(segments.join(""), cmd.match(/https:\/\/\S+/)?.[0]);
    assert.equal(elements(root, "a").length, 0);
  }
});

function tableRows(html: string) {
  return elements(parseFragment(html), "tbody").map((body) =>
    elements(body, "tr").map((row) => elements(row, "td").map(text)),
  );
}

test("each related guide and calculator link resolves in the public catalog", () => {
  const docs = new Set(DOC_PAGES.map((item) => item.slug));
  const tools = new Set(TOOL_NAV_ITEMS.map((item) => item.slug));
  const missing: string[] = [];
  const routes = new Set([
    ...Object.keys(ROUTE_PAGE_META),
    ...musicSitemapPaths(),
    ...COMPARE_PAGES.map((page) => page.path),
    ...BLOG_NAV_ITEMS.map((post) => "/blog/" + post.slug),
    ...DOC_PAGES.map((page) => page.path),
    ...TOOL_NAV_ITEMS.map((page) => page.path),
    ...MODEL_LINKS.map((page) => page.path),
  ]);
  for (const page of COMPARE_PAGES) {
    assert.ok(page.related.length > 0, page.path);
    for (const [, path] of page.related) {
      if (!routes.has(path)) missing.push(page.path + " -> " + path);
    }
  }
  for (const page of [...FORUM_THREADS, ...MODEL_PAGES, ...TEMPLATE_PAGES]) {
    if (!docs.has(page.relatedDocSlug)) missing.push(page.path + " -> /docs/" + page.relatedDocSlug);
    if (!tools.has(page.relatedToolSlug)) missing.push(page.path + " -> /tools/" + page.relatedToolSlug);
  }
  assert.deepEqual(missing, []);
});

test("each diagram offers its exact source with JavaScript off", async () => {
  const bundle = await loadBlogBundle();
  const pages = DOC_PAGES.filter((p) => p.sections.some((s) => s.diagram));
  assert.ok(pages.length > 0);
  for (const page of pages) {
    const root = parseFragment(renderLandingRouteHtml(page.path, bundle));
    const figures = elements(root, "figure").filter((el) => el.attrs.some((a) => a.value === "diagram-frame"));
    const charts = page.sections.flatMap((s) => s.diagram ? [s.diagram.chart] : []);
    assert.equal(figures.length, charts.length, page.path);
    for (const [index, figure] of figures.entries()) {
      assert.equal(elements(figure, "button").length, 0, page.path);
      assert.ok(elements(figure, "svg").length > 0, page.path);
      const [details] = elements(figure, "details");
      assert.ok(details, page.path);
      assert.equal(elements(details, "summary").map(text).join(""), "Diagram source");
      const chart = charts[index]!;
      assert.ok(Object.hasOwn(DIAGRAM_CATALOG, chart));
      assert.deepEqual(JSON.parse(elements(details, "pre").map(text).join("")),
        DIAGRAM_CATALOG[chart as keyof typeof DIAGRAM_CATALOG], page.path);
    }
  }
});

test("the review example allows a recommendation and the supervised launch turns it off", async () => {
  const bundle = await loadBlogBundle();
  const path = "/docs/claude-code-auto-mode-and-permission-guardrails";
  const root = parseFragment(renderLandingRouteHtml(path, bundle));
  const commands = elements(root, "pre").flatMap((block) => text(block).split("\n"))
    .filter((line) => line.startsWith("vapor claude "));
  assert.deepEqual(commands, [
    "vapor claude --permission-mode default --no-auto-approve --approvals off",
    "vapor claude --permission-mode default --approvals review",
  ]);
  assert.ok(text(root).includes("VAPOR_AUTO_APPROVE=0"));
});

test("copying Mission setup cannot race the interview with a list of saved Missions", async () => {
  const bundle = await loadBlogBundle();
  for (const path of ["/docs/missions", "/blog/always-on-agent-harnesses-market-map", "/compare/openclaw-vs-hermes-agent-vs-vapor"]) {
    const root = parseFragment(renderLandingRouteHtml(path, bundle));
    const blocks = elements(root, "pre").map(text);
    const setup = blocks.filter((block) => block.includes("vapor mission setup"));
    assert.equal(setup.length, 1, path);
    assert.ok(setup[0]!.trimEnd().endsWith("vapor mission setup"), path);
    assert.ok(blocks.some((block) => block.includes("vapor mission list")), path);
    assert.match(text(root), /agent saves (?:the Mission|it)/i, path);
  }
});

test("public downloads render a reading view with the same vocabulary examples and comparisons", async () => {
  const bundle = await loadBlogBundle();
  const read = (route: string, md: string) => {
    const root = parseFragment(renderLandingRouteHtml(route, bundle, md));
    const headings = elements(root, "h1").map(text);
    assert.deepEqual(headings, [md.match(/^# (.+)$/m)?.[1]], route);
    assert.ok(elements(root, "a").some((a) => a.attrs.some((p) => p.name === "href" && p.value === route + ".md")), route);
    return root;
  };
  const index = read("/vocab", renderVocabIndexMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, origin));
  const routes = new Set(elements(index, "a").map((a) => a.attrs.find((p) => p.name === "href")?.value));
  const skill = read("/vocab/skill", renderVocabSkillMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, origin));
  assert.ok(!text(skill).includes("name: vapor-design-vocab"));
  assert.ok(text(skill).includes("Test the result"));
  for (const setup of VOCAB_SKILL_SETUP) assert.ok(text(skill).includes(setup.path));
  for (const term of VOCAB_TERMS) {
    const route = vocabTermPath(term);
    assert.ok(routes.has(route), route);
    const md = renderVocabTermMarkdown(term, origin, VOCAB_TERM_MAP, VOCAB_COMPARISONS);
    const html = read(route, md);
    const copy = text(html).replaceAll("⇧Tab", "Shift+Tab");
    assert.ok(copy.includes(term.manualCheck), route);
    assert.equal(copy.includes(VOCAB_LOOK_COMMAND), term.vlintRules.length > 0, route);
    const code = elements(html, "code").map(text);
    for (const rule of term.vlintRules) {
      assert.ok(code.includes(rule.finding) && copy.includes(rule.expectedSignal), route + " " + rule.finding);
    }
    const hrefs = elements(html, "a").flatMap((a) => a.attrs.filter((p) => p.name === "href").map((p) => p.value));
    assert.ok(hrefs.includes("/vocab") && hrefs.includes("/vocab/skill"), route);
    for (const cmp of VOCAB_COMPARISONS.filter(({ leftSlug, rightSlug }) => [leftSlug, rightSlug].includes(term.slug))) {
      assert.ok(hrefs.includes(vocabComparisonPath(cmp.slug)), cmp.slug);
    }
  }
  for (const comparison of VOCAB_COMPARISONS) {
    const route = vocabComparisonPath(comparison.slug);
    assert.ok(routes.has(route), route);
    const md = renderVocabComparisonMarkdown(comparison, origin, VOCAB_TERM_MAP);
    const copy = text(read(route, md)).replaceAll("⇧Tab", "Shift+Tab");
    assert.ok(copy.includes("How to choose") && copy.includes(comparison.decisionRule), route);
    assert.ok(copy.includes(comparison.tryExamples) && copy.includes("How to test the requested change"), route);
    assert.ok(copy.includes(comparison.manualCheck), route);
  }
  assert.throws(() => renderLandingRouteHtml("/vocab/example", bundle, "No title"), /title/i);
  for (const stream of [bundle.DOC_PAGES, bundle.VLINT_DOC_PAGES]) {
    const first = stream[0];
    const indexPath = first.path.slice(0, first.path.lastIndexOf("/"));
    assert.equal(renderLandingRouteHtml(indexPath, bundle), renderLandingRouteHtml(first.path, bundle));
  }
});

test("each installer and service choice gets a separate copy button", () => {
  const blocks = (slug: string, id: string) => {
    const section = DOC_PAGES.find(doc => doc.slug === slug)?.sections.find(part => part.id === id);
    assert.ok(section?.codeBlocks?.length, `${slug}#${id}`);
    return section.codeBlocks.map(block => block.code);
  };
  const clients = "install-and-update-claude-code-codex-and-antigravity";
  assert.deepEqual(blocks(clients, "non-root-install"), [
    `mkdir -p ~/.local/bin\n${LOCAL_BIN_PATH}`,
    INSTALL.claude,
    "npm install --prefix ~/.local -g @openai/codex",
    INSTALL.antigravity,
  ]);
  const setup = blocks(clients, "vapor-host");
  assert.deepEqual(setup, ["install", "start-service", "import-sign-ins"].flatMap(id => blocks("getting-started", id)));
  assert.deepEqual(setup.slice(1, 4), [
    "vapor daemon status",
    "vapor daemon install",
    "~/.local/bin/vapord --state ~/.config/vapor/pool.json",
  ]);
  assert.deepEqual(blocks("missions", "standing-brief").slice(1, 4), setup.slice(1, 4));
  for (const snippet of [...setup, ...blocks(clients, "multi-account-layout"), ...blocks("getting-started", "second-account")]) {
    assert.doesNotMatch(snippet, /^\s*#/m, "Interactive zsh can treat a pasted comment as a command.");
  }
});

test("a second Linux terminal can start the paired daemon without inheriting PATH", async () => {
  const bundle = await loadBlogBundle();
  const html = renderLandingRouteHtml("/docs/cloud-relay", bundle);
  assert.ok(html);
  const code = elements(parseFragment(html), "pre").map(node => text(node).trim());
  const relay = "~/.local/bin/vapord --relay --state ~/.config/vapor/pool.json";
  assert.deepEqual(code.filter(cmd => cmd.includes("vapord --relay")), [relay]);
});

test("unpairing replaces the default service definition before checking the host", () => {
  const guide = DOC_PAGES.find(doc => doc.slug === "cloud-relay");
  const steps = guide?.sections.find(section => section.id === "unpair")?.codeBlocks;
  assert.deepEqual(steps?.map(step => step.code), [
    "vapor logout",
    "vapor daemon install",
    "~/.local/bin/vapord --state ~/.config/vapor/pool.json",
    "vapor daemon status",
  ]);
});

test("the setup guides explain opening Vapor before using the menu bar", async () => {
  const bundle = await loadBlogBundle();
  for (const path of ["/docs/mac-app", "/docs/mac-mini-always-on-coding-agent-host"]) {
    const html = renderLandingRouteHtml(path, bundle);
    assert.ok(html);
    const copy = text(parseFragment(html));
    const open = copy.indexOf("Applications in Finder");
    assert.ok(open >= 0 && open < copy.search(/Click Vapor in the menu bar|leave Keep unlocked off/), path);
  }
});

test("the homepage offers a disk image and one CLI command before the app overviews", async () => {
  const html = renderLandingRouteHtml("/", await loadBlogBundle());
  const md = buildMarketingMarkdownDocs(origin).find((doc) => doc.routePath === "/");
  assert.ok(html && md);
  const page = parseFragment(html);
  const sections = elements(page, "section");
  const ids = sections.map(section => section.attrs.find(a => a.name === "id")?.value);
  assert.deepEqual(ids, [undefined, "stable", "menu", "browser", "price", "pieces"]);
  const [preview, stable] = sections;
  assert.ok(text(preview!).includes(HOME.preview.label));
  assert.deepEqual(elements(preview!, "a").map(link => link.attrs.find(a => a.name === "href")?.value),
    [HOME.preview.url, "#stable"]);
  for (const id of ["mission-introduction", "field"]) {
    assert.ok(elements(sections.at(-1)!, "article").some(el => el.attrs.some(a => a.name === "id" && a.value === id)));
  }
  const overview = md.content.indexOf("/app)");
  assert.ok(overview > 0 && overview < md.content.indexOf("## More ways to work"));
  const markdown = parseFragment(marked.parse(md.content, { async: false }));
  for (const view of [stable!, markdown]) {
    const urls = elements(view, "a").map(link => link.attrs.find(a => a.name === "href")?.value);
    assert.equal(urls.filter(url => url === MAC_DMG_URL).length, 1);
    assert.deepEqual(elements(view, "pre").map(node => text(elements(node, "code")[0]!).trim()), [
      SETUP.mac.prompt, CLI_QUICK_SETUP, SETUP.vapor.prompt,
    ]);
    assert.doesNotMatch(text(view), /Install in Terminal|Install via terminal|service setup guide|All releases/);
  }
  assert.ok(text(markdown).includes(HOME.planned));
  assert.ok(text(sections[ids.indexOf("price")]!).includes(HOME.planned));
  for (const view of [preview!, stable!]) {
    assert.ok(!text(view).includes(HOME.planned));
    assert.doesNotMatch(text(view), /See the Mac app|manifesto|Cargo/);
  }
});

test("each product comparison links the same answers and sources in script-free HTML and Markdown", async () => {
  const bundle = await loadBlogBundle();
  const docs = buildMarketingMarkdownDocs(origin);
  for (const [path, { heading, questions, link, href }] of Object.entries(PRODUCT_COMPARISONS)) {
    const html = renderLandingRouteHtml(path, bundle);
    const md = docs.find(doc => doc.routePath === path);
    assert.ok(html && md, path);
    assert.ok(COMPARE_PAGES.some(page => page.path === href), href);
    assert.ok(questions.length > 0, path);
    for (const document of [html, marked.parse(md.content, { async: false })]) {
      const root = parseFragment(document);
      const links = elements(root, "a");
      const linked = (label: string, target: string) => links.some(anchor =>
        text(anchor).includes(label) && anchor.attrs.some(attr =>
          attr.name === "href" && new URL(attr.value, origin).href === target));
      assert.ok(elements(root, "h2").map(text).includes(heading), path);
      assert.ok(linked(link, origin + href), path + " " + href);
      const titles = elements(root, "h3").map(text);
      const paragraphs = elements(root, "p").map(text);
      for (const { question, answer, source, url } of questions) {
        assert.ok(titles.includes(question), path + " " + question);
        assert.ok(paragraphs.some(paragraph => paragraph.includes(answer)), path + " " + question);
        assert.equal(new URL(url).protocol, "https:");
        assert.ok(linked(source, url), path + " " + url);
      }
    }
  }
});

test("the Browser reading view describes the workflow and links to the guide without assuming controls", async () => {
  const html = renderLandingRouteHtml("/browser", await loadBlogBundle());
  const md = buildMarketingMarkdownDocs(origin).find(doc => doc.routePath === "/browser");
  assert.ok(html && md);
  const teach = elements(parseFragment(html), "section").find(el => el.attrs.some(a => a.name === "id" && a.value === "teach"));
  assert.ok(teach);
  assert.doesNotMatch(text(teach), /Choose Start teaching/);
  assert.match(text(teach), /Deployment #184/);
  assert.ok(elements(teach, "a").some(a => a.attrs.some(attr => attr.value === "/docs/vapor-browser#workflows")));
  assert.ok(md.content.includes(origin + "/browser#teach"));
});

test("the download page has working downloads and device links without scripts", async () => {
  const html = renderLandingRouteHtml("/download", await loadBlogBundle());
  const md = buildMarketingMarkdownDocs(origin).find(doc => doc.routePath === "/download");
  assert.ok(html && md);
  const page = parseFragment(html);
  for (const view of [page, parseFragment(marked.parse(md.content, { async: false }))]) {
    const links = elements(view, "a").map(a => a.attrs.find(attr => attr.name === "href")?.value);
    assert.equal(links.filter(url => url === MAC_DMG_URL).length, 1);
    for (const href of ["/browser#install", REPOS.trail + "#install", "/app#ios", "/docs/remote-and-mobile-coding-agents#ssh-and-tmux"]) {
      assert.ok(links.some(url => url?.endsWith(href)), href);
    }
    assert.deepEqual(elements(view, "h2").map(text), ["Vapor for Mac", "Vapor CLI", "iPhone beta", "Windows", "Included tools"]);
    for (const phrase of [DOWNLOAD.local, DOWNLOAD.hosting, DOWNLOAD.cliHosts, DOWNLOAD.cli, DOWNLOAD.mac, DOWNLOAD.phone]) {
      assert.ok(text(view).includes(phrase), phrase);
    }
    for (const phrase of ["macOS 14+", "Windows", "iOS test build", "Vapor Pro", "Rex on macOS 15", HOME.planned]) {
      assert.ok(text(view).includes(phrase), phrase);
    }
    assert.deepEqual(elements(view, "pre").map(pre => text(elements(pre, "code")[0]!).trim()), [
      SETUP.mac.prompt, CLI_QUICK_SETUP, SETUP.vapor.prompt, SETUP.browser.prompt, SETUP.trail.prompt,
    ]);
    assert.doesNotMatch(text(view), /Cargo|Install via terminal|vapor daemon|vapor harness|All releases|service setup guide/);
  }
  for (const id of ["mac", "cli", "windows", "iphone", "browser", "trail"]) {
    assert.equal(html.split('id="' + id + '"').length, 2);
  }
  assert.equal(elements(page, "button").length, 0, "Copy requires JavaScript");
});

test("the Mac and download reading views separate the free iPhone request from using Cloud Relay", async () => {
  const bundle = await loadBlogBundle();
  const docs = buildMarketingMarkdownDocs(origin);
  for (const route of ["/download", "/app"]) {
    const html = renderLandingRouteHtml(route, bundle);
    const md = docs.find(doc => doc.routePath === route);
    assert.ok(html && md);
    for (const document of [html, marked.parse(md.content, { async: false })]) {
      const root = parseFragment(document);
      const requests = elements(root, "a").filter(a => text(a) === "Request iPhone beta access");
      assert.equal(requests.length, 1, route);
      const href = requests[0]!.attrs.find(attr => attr.name === "href")?.value;
      assert.ok(href && new URL(href, origin).href === origin + "/account?ios=1", route);
      const pricing = elements(root, "a").find(a => text(a).startsWith("Cloud Relay pricing"));
      const pricingHref = pricing?.attrs.find(attr => attr.name === "href")?.value;
      assert.ok(pricingHref && new URL(pricingHref, origin).href === origin + "/pricing#cloud-relay", route);
      assert.ok(text(root).includes(DOWNLOAD.beta), route);
      assert.match(text(root), /free on any plan/);
      assert.match(text(root), /Vapor Pro/);
      assert.match(text(root), /iOS test build/);
    }
  }
});

test("the pricing reading view and download carry the same plan limits and features", async () => {
  const bundle = await loadBlogBundle();
  const html = renderLandingRouteHtml("/pricing", bundle);
  const md = buildMarketingMarkdownDocs(origin).find((doc) => doc.routePath === "/pricing");
  assert.ok(html && md);
  const pro = PRO_FEATURES.map(({ title, detail }) => title + ". " + detail);
  for (const document of [html, marked.parse(md.content, { async: false })]) {
    const root = parseFragment(document);
    assert.ok(text(root).includes(CLI_TERMS));
    assert.ok(text(root).includes(TRIAL_SUMMARY));
    for (const copy of [...Object.values(PRICING), "Free on one computer", "$0 · No Vapor sign-in"]) {
      assert.ok(text(root).includes(copy), copy);
    }
    for (const target of ["/docs/cloud-relay", "/download", "/account", "/account?ios=1"]) {
      assert.ok(elements(root, "a").some((link) => link.attrs.some(({ name, value }) =>
        name === "href" && new URL(value, origin).href === new URL(target, origin).href)), target);
    }
    assert.ok(text(root).includes("You can request iPhone beta access for free."));
    const groups = elements(root, "ul").map((list) => elements(list, "li").map(text));
    const start = groups.findIndex((items) => items[0] === FREE_FEATURES[0]);
    assert.ok(start >= 0);
    assert.deepEqual(groups[start], [...FREE_FEATURES]);
    assert.deepEqual(groups[start + 1], pro);
  }
});

test("every public Forum thread has a static question, answer, decision, and working links", async () => {
  const bundle = await loadBlogBundle();
  const home = renderLandingRouteHtml("/forum", bundle);
  assert.ok(home);
  const index = buildMarketingMarkdownDocs(origin).find((doc) => doc.routePath === "/forum");
  assert.ok(index);
  const links = (html: string) => elements(parseFragment(html), "a")
    .map((a) => new URL(a.attrs.find(({ name }) => name === "href")!.value, origin).pathname);
  for (const thread of FORUM_THREADS) {
    for (const [html, target] of [[home, thread.path], [marked.parse(index.content, { async: false }), thread.mdPath]] as const) {
      assert.ok(links(html).includes(target), target);
      assert.match(text(parseFragment(html)), /Forum on the connected host/);
    }
    const html = renderLandingRouteHtml(thread.path, bundle);
    assert.ok(html, thread.path);
    for (const doc of [html, marked.parse(renderForumThreadMarkdown(thread, origin), { async: false })]) {
      const root = parseFragment(doc);
      assert.deepEqual(elements(root, "h1").map(text), [thread.title]);
      const body = text(root).replace(/\s+/g, " ");
      for (const part of [thread.questionHeading, thread.example, ...thread.steps, thread.keptDecision]) {
        assert.ok(body.includes(part.replace(/\s+/g, " ")), thread.slug + " " + part.slice(0, 45));
      }
      const code = thread.codeBlock;
      if (code) assert.ok(elements(root, "pre").some((block) => text(block).trim() === code.code.trim()));
      assert.ok(links(doc).includes("/tools/" + thread.relatedToolSlug));
      assert.ok(links(doc).includes("/docs/" + thread.relatedDocSlug));
    }
  }
});

test("every template publishes its test command and each file in HTML and Markdown", async () => {
  const bundle = await loadBlogBundle();
  const index = renderLandingRouteHtml("/templates", bundle);
  assert.ok(index, "templates index");
  const listings = elements(parseFragment(index), "a").map((a) => a.attrs.find(({ name }) => name === "href")?.value);
  for (const page of TEMPLATE_PAGES) {
    assert.ok(listings.includes(page.path), page.path);
    const html = renderLandingRouteHtml(page.path, bundle);
    assert.ok(html, page.path);
    const expected = page.files.map(({ content }) => content);
    if (page.testCommand) expected.push(page.testCommand);
    for (const document of [html, marked.parse(formatTemplatePageMarkdown(page), { async: false })]) {
      const root = parseFragment(document);
      assert.deepEqual(elements(root, "h1").map(text), [page.title], page.path);
      const blocks = elements(root, "pre").map((pre) => text(pre).trimEnd());
      for (const code of expected) assert.ok(blocks.includes(code.trimEnd()), page.path + " " + code.slice(0, 35));
    }
  }
});

// A finding can appear on several pages. Offer one example that actually names it.
function checkFindingLinks(root: Node) {
  const supported = new Set(VOCAB_TERMS.flatMap(term => term.vlintRules.map(rule => rule.finding)));
  const links = elements(root, "tr").flatMap(row => {
    const [name] = elements(row, "td");
    return name ? elements(name, "a") : [];
  });
  assert.deepEqual(new Set(links.map(text)), supported);
  assert.equal(links.length, supported.size);
  for (const link of links) {
    const href = link.attrs.find(attr => attr.name === "href")?.value;
    assert.ok(href);
    const page = new URL(href, origin);
    const term = VOCAB_TERMS.find(term => vocabTermPath(term) === page.pathname);
    assert.equal(page.origin, origin);
    assert.ok(term?.vlintRules.some(rule => rule.finding === text(link)), href);
  }
}

test("vlint publishes one overview and the same guides in navigation, Markdown, and HTML without JavaScript", async () => {
  const bundle = await loadBlogBundle();
  const markdown = buildMarketingMarkdownDocs(origin).find((doc) => doc.routePath === "/vlint")?.content;
  assert.ok(markdown);
  const html = renderLandingRouteHtml("/vlint", bundle);
  const { title, description } = VLINT_OVERVIEW;
  for (const document of [html, marked.parse(markdown, { async: false })]) {
    const root = parseFragment(document);
    assert.deepEqual(elements(root, "h1").map(text), [title]);
    assert.equal(text(root).split(title).length, 2);
    assert.equal(text(root).split(description).length, 2);
    checkFindingLinks(root);
    for (const paragraph of [vlint.bunRequirements, vlint.reuse, vlint.local]) {
      const expected = text(parseFragment(marked.parse(paragraph, { async: false }))).trim();
      assert.equal(text(root).split(expected).length, 2, paragraph);
    }
    const blocks = elements(root, "pre").map((block) => text(block).trimEnd());
    assert.ok(blocks.includes(VLINT_INSTALL.npm));
    assert.ok(blocks.includes(RECEIPT_FINDING));
  }
  const index = renderVlintStandaloneLlmsTxt(origin);
  assert.deepEqual(VLINT_DOC_PAGES.map(({ lead, sections, ...metadata }) => metadata), VLINT_NAV_ITEMS);
  assert.equal(new Set(VLINT_NAV_ITEMS.map((item) => item.slug)).size, VLINT_NAV_ITEMS.length);
  for (const doc of VLINT_DOC_PAGES) {
    const link = `[${doc.title}](${origin}${doc.mdPath})`;
    assert.ok(markdown.includes(link) && index.includes(link), doc.slug);
    assert.equal(doc.path, "/vlint/docs/" + doc.slug);
    assert.equal(doc.mdPath, doc.path + ".md");
    const raw = renderVlintDocMarkdown(doc, origin);
    const rendered = renderLandingRouteHtml(doc.path, bundle);
    const sections = renderVlintSections(doc);
    assert.ok(raw.trimEnd().endsWith(sections));
    const tab = parseFragment(marked.parse(sections, { async: false }));
    assert.equal(elements(tab, "h1").length, 0, "The article already has the guide heading");
    const anchors = elements(parseFragment(rendered), "h2").map((h) => h.attrs.find((a) => a.name === "id")?.value);
    for (const { id } of doc.sections) if (id) assert.ok(anchors.includes(id), doc.slug + "#" + id);
    for (const document of [marked.parse(raw, { async: false }), rendered]) {
      const root = parseFragment(document);
      assert.deepEqual(elements(root, "h1").map(text), [doc.title]);
      assert.ok(text(root).includes(doc.lead), doc.slug);
      if (doc.slug === "findings") checkFindingLinks(root);
    }
    if (doc.slug === "quickstart") {
      for (const document of [marked.parse(raw, { async: false }), rendered]) {
        const blocks = elements(parseFragment(document), "pre").map((block) => text(block).trimEnd());
        assert.ok(blocks.includes(RECEIPT_FINDING));
        assert.ok(blocks.some((block) => block.includes("npx vlint look receipt --at narrow,phone")));
        assert.ok(blocks.includes("npx vlint check receipt\nnpx vlint check fitted"));
      }
    }
    if (doc.slug === "reference") {
      const tables = tableRows(marked.parse(sections, { async: false }));
      const [commands, flags, exits] = tables;
      assert.ok(commands && flags && exits);
      assert.ok(commands.some(([item]) => item?.includes("<url|state>")));
      assert.ok(commands.some(([item]) => item?.includes("<journey…> | --all")));
      assert.ok(flags.some(([item]) => item === "--json"));
      assert.deepEqual(exits.map(([status]) => status), ["0", "1", "2", "3", "130 or 143"]);
      for (const document of [marked.parse(raw, { async: false }), rendered]) {
        assert.deepEqual(tableRows(document), tables);
        const body = text(parseFragment(document));
        assert.match(body, /vlint look exits 0\b/);
        assert.match(body, /vlint check\b.{0,50}\bexits? 1\b.{0,30}\bunaccepted/);
        assert.match(body, /vlint walk exit 1\b/);
        assert.match(body, /(?:arguments|configuration)[^.]*exit 2\b/);
        assert.match(body, /startup error[^.]*exit 3\b/);
      }
    }
  }
});

test("vlint guide links and aliases resolve to the same destinations in navigation and articles", () => {
  const aliases = {
    "": "quickstart",
    "what-it-finds": "findings",
    "when-to-use-it": "how-it-compares",
    "design-decisions": "how-it-works",
    verification: "findings",
    skill: "for-coding-agents",
    "from-direct": "setting-up",
  };
  for (const [slug, target] of Object.entries(aliases)) {
    assert.equal(getVlintNavItemBySlug(slug)?.slug, target);
    assert.equal(getVlintDocBySlug("/" + slug + "/")?.slug, target);
  }
  for (const item of VLINT_NAV_ITEMS) assert.equal(getVlintDocBySlug(item.slug)?.path, item.path);
  assert.equal(getVlintDocBySlug("unlisted-guide"), undefined);
});

test("pipes in vlint command alternatives stay in their table cell", () => {
  const doc = getVlintDocBySlug("reference");
  assert.ok(doc);
  const commands = doc.sections.find(({ id }) => id === "commands");
  assert.ok(commands);
  const source = commands.body.split("\n").filter((line) => line.startsWith("| "));
  const header = source.slice(0, 2);
  const rows = source.slice(2);
  assert.ok(rows.length > 1);
  fc.assert(fc.property(fc.shuffledSubarray(rows, { minLength: 1 }), (sample) => {
    const body = [...header, ...sample].join("\n");
    const markdown = renderVlintDocMarkdown({ ...doc, sections: [{ ...commands, body }] }, origin);
    const [parsed] = tableRows(marked.parse(markdown, { async: false }));
    assert.equal(parsed?.length, sample.length);
    for (const [index, row] of sample.entries()) {
      const literal = row.match(/^\| `([^`]+)` \| /)?.[1];
      assert.ok(literal, row);
      assert.equal(parsed?.[index]?.length, 2);
      assert.equal(parsed?.[index]?.[0], literal.replaceAll("\\|", "|"));
    }
  }), { seed: 901, numRuns: 40 });
});
