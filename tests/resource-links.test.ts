// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";
import { parse } from "parse5";
import { elements, text } from "./support/html.ts";
import { extractHtml } from "../scripts/content-review.mjs";
import { OPENCODE_CLI_VERSION, REPOS } from "../apps/web/src/data/product.ts";
import { DIRECTORY_SECTIONS } from "../apps/web/src/data/directory-markdown.ts";
import { COMPARE_PAGES } from "../apps/web/src/data/comparisons.ts";
import { WORKFLOWS, workflowPath } from "../apps/web/src/data/system-nav.ts";
import { TOOL_NAV_ITEMS } from "../apps/web/src/data/tool-nav.ts";
import { TEMPLATE_NAV_ITEMS } from "../apps/web/src/data/template-nav.ts";

const base = "https://vapor.town";
const root = "apps/web/dist/client";
const read = (path: string) => readFileSync(join(root, path), "utf8");
const html = (path: string) => read(join(path, "index.html"));
const attributes = (node: ReturnType<typeof elements>[number]) =>
  Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));

function structured(page: string, type: string) {
  const json = page.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1];
  assert.ok(json);
  const entry = JSON.parse(json)["@graph"].find((node: { "@type": string }) => node["@type"] === type);
  assert.ok(entry, type);
  return entry;
}

it("reaches each canonical HTML page in the sitemap from a real link before JavaScript", () => {
  const pages = new Map<string, Set<string>>();
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!/(^|\/)index\.html$/.test(file)) continue;
    const path = "/" + file.replace(/\/?index\.html$/, "");
    const page = read(file);
    if (!page.includes(`rel="canonical" href="${base}${path}"`) || /name="robots"[^>]*noindex/.test(page)) continue;
    const links = new Set<string>();
    for (const a of elements(parse(page), "a")) {
      const attr = attributes(a);
      if (!attr.href || (!attr["aria-label"] && !text(a).trim() && !elements(a, "img").length)) continue;
      const url = new URL(attr.href, base + path);
      if (url.origin === base) links.add(url.pathname);
    }
    pages.set(path, links);
  }
  const listed = new Set([...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(match => new URL(match[1]!).pathname).filter(path => !/\.[a-z0-9]+$/i.test(path)));
  assert.deepEqual(listed, new Set(pages.keys()), "Only canonical HTML belongs in the page list");
  const visited = new Set(["/"]);
  for (const path of visited) {
    for (const link of pages.get(path) ?? []) if (pages.has(link)) visited.add(link);
  }
  assert.deepEqual([...listed].filter(path => !visited.has(path)), [], "Unreachable without the app");
  const home = read("/index.md");
  for (const path of ["/directory", "/workflows", "/compare", "/models"]) {
    assert.ok(pages.get("/")?.has(path), path);
    assert.ok(home.includes("(" + base + path + ")"), path);
  }
});

it("keeps OpenCode launch choices, approvals and costs discoverable before JavaScript", () => {
  const path = "/docs/opencode-and-oh-my-opencode-setup-with-vapor";
  for (const from of ["/", "/harness", "/docs/getting-started", "/compare/opencode-vs-claude-code"]) {
    const links = elements(parse(html(from)), "a").map(node => attributes(node).href);
    assert.ok(links.some(href => href && new URL(href, base + from).pathname === path), from);
    const twin = read((from === "/" ? "index" : from) + ".md");
    assert.ok(twin.includes(base + path), from + " Markdown");
    assert.doesNotMatch(twin, /doesn.t launch OpenCode/);
  }
  const readme = readFileSync("README.md", "utf8");
  assert.ok(readme.includes(base + path));
  assert.match(readme, /On macOS or Linux,[^\n]+vapor opencode/);
  for (const [from, host] of [
    ["/harness", /On macOS or Linux, use Vapor CLI .* through OpenRouter/],
    ["/docs/getting-started", /On macOS or Linux, start \[?OpenCode/],
    ["/compare/opencode-vs-claude-code", /On macOS or Linux, run vapor opencode/],
  ] as const) {
    const visible = elements(parse(html(from)), "main").map(text).join(" ");
    for (const format of [visible, read(from + ".md")]) assert.match(format, host, from);
  }
  assert.ok(read("llms.txt").includes(base + path + ".md"));
  const guide = html(path);
  for (const id of ["ollama", "openrouter", "benchmarks", "budget", "when-to-pair-opencode-with-native-clis",
    "shared-agents-md-and-skills", "shared-webkit-profiles"]) {
    assert.ok(guide.includes('id="' + id + '"'), id);
  }
  const visible = elements(parse(guide), "main").map(text).join(" ");
  const keys = "https://openrouter.ai/settings/keys";
  const protocol = REPOS.vapor + "/blob/v" + OPENCODE_CLI_VERSION + "/docs/opencode.md#check-a-terminal-request-from-a-local-app";
  assert.ok(elements(parse(guide), "a").some(link => attributes(link).href === protocol));
  assert.ok(elements(parse(guide), "a").some(link => attributes(link).href === keys));
  for (const format of [read(path + ".md"), read("llms-full.txt")]) {
    assert.ok(format.includes("[OpenRouter’s API key settings](" + keys + ")"));
    assert.ok(format.includes("[check the terminal request](" + protocol + ")"));
  }
  for (const format of [visible, read(path + ".md"), read("llms-full.txt")]) {
    for (const command of ["status --json", "install", "--local", "setup", "login", "usage", "--auto", "budget 5", "resolve",
      "models --all", "--model ID", "benchmarks", "benchmarks --json", "--min-terminal-score 57"]) {
      assert.ok(format.includes("vapor opencode " + command), command);
    }
    assert.match(format, /OpenCode runs outside the subscription pool/);
    assert.match(format, /vapor opencode models`? in your own terminal to see which IDs Auto can use/);
    assert.match(format, /per prompt[\s\S]{0,40}maximum hold per request[\s\S]{0,80}reserves no funds/);
    assert.match(format, /requested`? reply means the terminal reached the project folder/);
    assert.match(format, /unconfirmed`?, look for an open terminal before trying again/);
    assert.match(format, /Cancel or return from a setup error to keep your draft/);
    assert.match(format, /Starting OpenCode closes the workspace/);
    assert.match(format, /busy[\s\S]{0,160}review_required/);
    assert.match(format, /Each Terminal-Bench score belongs to a specific test version and agent/);
    assert.match(format, /Models without a score can’t qualify/);
    assert.match(format, /On macOS or Linux, open your project folder in a separate terminal/);
    assert.match(format, /On Windows, use/);
    assert.match(format, /Continue only on macOS or Linux/);
    assert.match(format, /It doesn’t check your OpenRouter balance or list Ollama models/);
    assert.match(format, /If Vapor finds no local models[\s\S]{0,120}16,384 context tokens/);
    assert.match(format, /Choose another local model\?[\s\S]{0,30}press Enter to pick again/);
    assert.match(format, /Vapor stops when that model can’t run/);
    assert.match(format, /A local session never falls back to OpenRouter/);
    assert.match(format, /ollama ps[\s\S]{0,12}to check the active context/);
    assert.doesNotMatch(format, /If the picker is empty/);
    assert.match(format, /vapor opencode logout`? to disconnect this computer/);
    assert.match(format, /OpenRouter API key in OpenCode with Vapor 0\.7\.76, signing out or upgrading won’t revoke it/);
    assert.match(format, /When you no longer need that key, remove it in/);
    assert.match(format, /Press Enter on a blank line for/);
    assert.match(format, /The final charge can exceed the estimate/);
    assert.match(format, /It makes no payment/);
    assert.match(format, /If the receipt is missing, resolving counts the full reservation/);
    assert.match(format, /If the charge exceeded the estimate, Vapor asks whether to resume/);
    assert.match(format, /Leave sign-in, payment and starting a session to me/);
    assert.doesNotMatch(format, /doesn.t launch OpenCode/);
  }
});

it("links every directory entry and its text edition, including all workflows", () => {
  const page = html("/directory");
  const markdown = read("/directory.md");
  const passages: string[] = extractHtml(page);
  const seen = new Set<string>();
  for (const group of DIRECTORY_SECTIONS) {
    assert.ok(page.includes(`id="${group.id}"`), group.id);
    assert.ok(page.includes(`href="#${group.id}"`), group.id);
    for (const { path, mdPath, title, description } of group.entries) {
      assert.ok(!seen.has(path), path);
      seen.add(path);
      assert.ok(passages.some(line => line.includes(title + " " + description)),
        "Review the full title and summary as one passage for " + path);
      for (const link of [path, mdPath]) {
        assert.ok(page.includes(`href="${link}"`), link);
        assert.ok(markdown.includes("(" + base + link + ")"), link);
      }
    }
  }
  for (const item of WORKFLOWS) {
    const path = workflowPath(item);
    assert.ok(seen.has(path));
    const crumbs = structured(html(path), "BreadcrumbList").itemListElement;
    assert.deepEqual(crumbs.map(({ item }: { item: string }) => item), [base + "/", base + "/workflows", base + path]);
    assert.equal(crumbs.at(-1).name, item.title);
  }
});

it("describes the visible links and review dates in the public catalogs", () => {
  for (const [path, items] of [
    ["/compare", COMPARE_PAGES], ["/tools", TOOL_NAV_ITEMS], ["/templates", TEMPLATE_NAV_ITEMS],
    ["/workflows", WORKFLOWS.map(item => ({ title: item.title, path: workflowPath(item) }))],
  ] as const) {
    const page = html(path);
    const links = elements(parse(page), "a").map(anchor => {
      const attrs = attributes(anchor);
      return [attrs.href, attrs["aria-label"] || text(anchor).trim()];
    });
    const list = structured(page, "CollectionPage").mainEntity;
    assert.equal(list["@type"], "ItemList", path);
    assert.equal(list.numberOfItems, items.length, path);
    assert.equal(list.itemListElement.length, items.length, path);
    items.forEach((item, i) => {
      const entry = list.itemListElement[i];
      assert.equal(entry.position, i + 1, path);
      assert.equal(entry.url, base + item.path, path);
      assert.equal(entry.name, item.title, path);
      assert.ok(links.some(([href, name]) => href === item.path && name === item.title), item.path);
    });
  }
  for (const item of COMPARE_PAGES) {
    const page = html(item.path);
    assert.equal(structured(page, "TechArticle").mainEntityOfPage.lastReviewed, item.reviewedAt);
    assert.ok(page.includes(`<time dateTime="${item.reviewedAt}">Reviewed ${item.reviewedAt}</time>`), item.path);
  }
});

it("associates each repository with the application's source code", () => {
  for (const [path, repo] of Object.entries({ app: "vapor-mac", harness: "vapor", browser: "vapor-browser", vlint: "vlint" })) {
    const software = structured(html(path), "SoftwareApplication");
    assert.equal(software.codeRepository, undefined);
    assert.deepEqual(software.isBasedOn, { "@type": "SoftwareSourceCode", codeRepository: "https://github.com/vaportown/" + repo });
  }
});
