// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

// What people and programs get from the built site behind the real Worker, on this computer only.
// Run: npm run build && node --import tsx --test tests/built-site.test.ts
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { after, before, it } from "node:test";
import { parse } from "parse5";
import { unzipSync } from "fflate";
import { createEngine, decode, paint, surface } from "@vaportown/coral";
import { macAppcast, macDownload } from "../apps/site/mac-release.mjs";
import { entries } from "../apps/site/changelog/entries.mjs";
import { posts } from "../apps/site/blog/posts.mjs";
import { musicSitemapPaths } from "../apps/web/src/music-route.ts";
import { retiredAnswer } from "../apps/web/src/server/retired-routes.ts";
import { serveBuiltSite } from "../scripts/serve-built-site.mjs";
import { attribute, readAnswer } from "./support/contact.ts";
import { elements, text, type Node } from "./support/html.ts";

const SITE = "https://vapor.town";
const changelog = ["/changelog", ...entries.map(n => "/changelog/" + n.slug)];
const guides = ["/coral", "/grid", "/docs/vapor-browser", "/docs/grid", "/docs/field", "/docs/trail", "/field", "/trail", "/docs/git-worktrees-for-coding-agents"];
const files = readdirSync("apps/web/dist/client", { recursive: true, encoding: "utf8" });
const read = (path: string) => readFileSync(path, "utf8");
const oldAddresses = read("tests/fixtures/old-addresses.txt").split("\n").filter(Boolean);
const pages = files.filter((file) => file.endsWith(".html"))
  .map((file) => `/${file.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "")}`)
  .filter((path) => retiredAnswer(path).kind === "keep");

let site: Awaited<ReturnType<typeof serveBuiltSite>>;
before(async () => { site = await serveBuiltSite(); });
after(() => site?.stop());

const ask = (path: string, init: RequestInit = {}) => fetch(new URL(path, site.origin), { redirect: "manual", ...init });
/** Asks for the headers alone, too: both answers have to agree, and only one may have a body. */
async function both(path: string) {
  const [got, head] = await Promise.all([ask(path), ask(path, { method: "HEAD" })]);
  const body = await got.text();
  assert.equal(head.status, got.status, `HEAD ${path}`);
  assert.equal(await head.text(), "", `HEAD ${path}`);
  for (const name of ["content-type", "cache-control", "location", "link", "x-robots-tag"]) {
    assert.equal(head.headers.get(name), got.headers.get(name), `HEAD ${path}: ${name}`);
  }
  return { status: got.status, headers: got.headers, body };
}
async function each<T>(list: Iterable<T>, check: (item: T) => Promise<void>) {
  const rest = [...list];
  await Promise.all(Array.from({ length: 12 }, async () => {
    for (let item = rest.pop(); item !== undefined; item = rest.pop()) await check(item);
  }));
}

/** Every address that a page names, and the elements it names them on. */
function links(node: Node): string[] {
  const own = "attrs" in node
    ? node.attrs.filter(({ name }) => ["href", "src", "action", "poster"].includes(name)).map(({ value }) => value) : [];
  return "childNodes" in node ? [...own, ...node.childNodes.flatMap(links)] : own;
}
const ids = (node: Node): string[] => [
  ...("attrs" in node ? node.attrs.filter(({ name }) => name === "id").map(({ value }) => value) : []),
  ...("childNodes" in node ? node.childNodes.flatMap(ids) : []),
];
/** Addresses in Markdown and plain text. */
const written = (text: string) => [...text.matchAll(/https:\/\/vapor\.town(\/[^\s)"'<>`\]]*)?/g)].map(([link]) => link.replace(/[.,;:]+$/, ""));

it("answers every old address with its page, one redirect, or a page that says it is gone", async () => {
  assert.equal(oldAddresses.length, 703);
  const seen = { keep: 0, redirect: 0, gone: 0 };
  const targets = new Set<string>();
  const movedFiles = ["/examples/harness-windows.json", "/examples/subscription-usage.json"];
  await each([...oldAddresses, ...movedFiles], async (address) => {
    const url = new URL(address, site.origin);
    const expected = retiredAnswer(url.pathname);
    const { status, headers, body } = await both(address);
    seen[expected.kind] += 1;
    if (expected.kind === "keep") {
      assert.equal(status, 200, address);
      return assert.notEqual(body, "", address);
    }
    assert.equal(status, expected.status, address);
    if (expected.kind === "redirect") {
      const target = new URL(expected.to, url);
      target.search ||= url.search;
      assert.equal(headers.get("location"), target.href, address);
      if (target.origin === site.origin) targets.add(target.pathname + target.hash);
    } else {
      assert.match(headers.get("content-type")!, /^text\/html/, address);
      assert.equal(headers.get("x-robots-tag"), "noindex", address);
      assert.match(body, /<a [^>]*href="\/docs"/, address);
    }
  });
  assert.ok(seen.keep > 60 && seen.redirect > 50 && seen.gone > 250, JSON.stringify(seen));
  await each(targets, async (target) => {
    const answer = await ask(target);
    const page = parse(await answer.text());
    assert.equal(answer.status, 200, target);
    const { hash } = new URL(target, site.origin);
    if (hash) assert.ok(ids(page).includes(hash.slice(1)), target);
  });
});

it("sends old session layout links to the corresponding edition of the session guide", async () => {
  const path = "/docs/session-layout";
  for (const [old, next] of [[path, "/docs#sessions"], [path + ".md", "/docs.md"]] as const) {
    const { status, headers } = await both(old);
    assert.equal(status, 308, old);
    assert.equal(headers.get("location"), site.origin + next);
  }
  const response = await ask(path, { redirect: "follow", headers: { accept: "text/markdown" } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type")!, /^text\/markdown/);
  assert.equal(await response.text(), await (await ask("/docs.md")).text());
});

it("sends each page with its security headers, and without a chance for Cloudflare to add a script", async () => {
  const required = [
    "/", "/account", "/auth", "/auth/verify", "/device", "/browser", "/docs", "/docs/mac-app",
    ...guides, ...changelog, "/pricing", "/privacy", "/spaces/", "/examples/receipt/",
    "/music/play/", "/music/embed/", "/music/legacy/", "/music/transfer/",
    ...musicSitemapPaths().filter(path => !path.endsWith(".md")).map(path => path + "/"),
    "/blog", ...posts.map(({ slug }) => "/blog/" + slug),
  ];
  assert.deepEqual(required.filter(path => !pages.includes(path)), [], "Missing pages");
  assert.deepEqual(pages.filter(path => path.startsWith("/news")), []);
  await each(pages, async (path) => {
    const { status, headers } = await both(path);
    assert.equal(status, 200, path);
    assert.match(headers.get("content-type")!, /^text\/html; charset=utf-8$/, path);
    assert.match(headers.get("cache-control")!, /no-transform/, path);
    if (path.startsWith("/examples/") || path === "/spaces/") return; // these two have a stricter policy of their own
    assert.equal(headers.get("cache-control"), "no-cache, no-transform", path);
    assert.equal(headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains", path);
    assert.equal(headers.get("x-content-type-options"), "nosniff", path);
    assert.match(headers.get("referrer-policy")!, /^(strict-origin-when-cross-origin|no-referrer)$/, path);
  });
});

it("leads every link of every page to something that exists", async () => {
  const found = new Map<string, string>();
  const documents = new Map<string, Node>();
  await each(pages, async (path) => {
    const page = parse(await (await ask(path)).text());
    documents.set(path.replace(/(.)\/$/, "$1"), page);
    for (const link of links(page)) {
      const url = new URL(link, SITE + path);
      if (url.origin === SITE) found.set(url.href, path);
    }
  });
  for (const file of ["README.md", ...readdirSync("skills", { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".md")).map((name) => `skills/${name}`)]) {
    for (const link of written(read(file))) found.set(new URL(link).href, file);
  }
  for (const file of ["llms.txt", "llms-full.txt", "sitemap.xml", "robots.txt"]) {
    for (const link of written(await (await ask(`/${file}`)).text())) found.set(new URL(link).href, file);
  }
  const wrong: string[] = [];
  await each(found, async ([href, from]) => {
    const url = new URL(href);
    if (url.pathname === "/api/contact") return; // the form, which has a test of its own
    if (retiredAnswer(url.pathname).kind !== "keep") {
      wrong.push(`${from} leads to the old address ${href}`);
    }
    let answer = await ask(url.pathname + url.search, { method: "HEAD" });
    const next = new URL(answer.headers.get("location") ?? url, site.origin);
    if (answer.status !== 200 && next.origin === site.origin) answer = await ask(next.pathname + next.search, { method: "HEAD" });
    if (answer.status !== 200 && next.origin === site.origin) wrong.push(`${from} leads to ${href}: ${answer.status}`);
    const page = documents.get(url.pathname.replace(/(.)\/$/, "$1"));
    const part = decodeURIComponent(url.hash.slice(1));
    // After "#/" comes a score that the player reads.
    if (page && part && !part.startsWith("/") && !ids(page).includes(part)) wrong.push(`${from} leads to ${href}, which has no such part`);
  });
  assert.deepEqual(wrong.sort(), []);
});

it("lists only pages that answer at the listed address and name it as their own", async () => {
  const sitemap = await (await ask("/sitemap.xml")).text();
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, address]) => address!.replace(site.origin, SITE));
  const expected = [
    "/", "/browser", "/docs", ...guides, ...changelog, "/pricing", "/privacy",
    "/blog", ...posts.map(({ slug }) => "/blog/" + slug), ...musicSitemapPaths(),
  ];
  assert.deepEqual(listed.toSorted(), expected.map(path => SITE + path).sort());
  const index = await (await ask("/llms.txt")).text();
  const all = await (await ask("/llms-full.txt")).text();
  for (const path of [...guides, ...changelog]) {
    assert.ok(listed.includes(SITE + path), path);
    assert.ok(index.includes(site.origin + path + ".md"), path);
    assert.ok(all.includes("Source: " + site.origin + path + "\n"), path);
  }
  await each(listed, async (address) => {
    const answer = await ask(new URL(address).pathname);
    assert.equal(answer.status, 200, address);
    if (!answer.headers.get("content-type")!.startsWith("text/html")) return;
    const canonical = elements(parse(await answer.text()), "link").find((node) => attribute(node, "rel") === "canonical");
    assert.equal(attribute(canonical, "href"), address);
    assert.equal(answer.headers.get("x-robots-tag"), null, address);
  });
});

it("says once in every head what a shared link shows, and tells search engines who publishes the site", async () => {
  // Music has frames of its own.
  await each(pages.filter((path) => path === "/" || /^\/(docs|browser|field|trail|pricing|privacy|blog|changelog|coral)/.test(path)), async (path) => {
    const page = parse(await (await ask(path)).text());
    const named = elements(page, "meta").map((node) => attribute(node, "property")).filter((name) => name?.startsWith("og:"));
    assert.deepEqual(named.sort(), ["og:description", "og:image", "og:image:alt", "og:image:height", "og:image:width", "og:site_name", "og:title", "og:type", "og:url"], path);
    if (path !== "/" && !path.startsWith("/blog") && !path.startsWith("/changelog")) return;
    const [facts, ...more] = elements(page, "script").filter((node) => attribute(node, "type") === "application/ld+json");
    assert.equal(more.length, 0, path);
    const { "@graph": graph } = JSON.parse(text(facts!)) as { "@graph": Record<string, unknown>[] };
    assert.equal(graph.find((one) => one["@type"] === "Organization")?.["@id"], `${SITE}/#organization`, path);
  });
});

it("serves the changelog feed and keeps an unknown release out of both editions", async () => {
  const feed = await ask("/changelog/rss.xml");
  assert.equal(feed.status, 200);
  assert.match(feed.headers.get("content-type")!, /^application\/rss\+xml/);
  assert.ok((await feed.text()).includes(site.origin + changelog[1]));
  for (const accept of ["text/html", "text/markdown"]) {
    const response = await ask("/changelog/unknown-release", { headers: { accept } });
    assert.equal(response.status, 404);
  }
});

it("gives a program the Markdown of a page that has it", async () => {
  const articles = pages.filter((path) => /^\/blog\/./.test(path)).map(path => path.replace(/\/$/, ""));
  assert.ok(articles.length);
  await each(["/", "/docs", "/docs/mac-app", ...guides, ...changelog, "/privacy", "/browser", "/blog", ...articles], async path => {
    const copy = path === "/" ? "/index.md" : path + ".md";
    const asked = await ask(path, { headers: { accept: "text/markdown, text/html;q=0.5" } });
    assert.equal(asked.status, 200, path);
    assert.match(asked.headers.get("vary") ?? "", /\bAccept\b/i, path);
    assert.equal(asked.headers.get("link"), "<" + SITE + path + '>; rel="canonical"', path);
    assert.equal(asked.headers.get("content-type"), "text/markdown; charset=utf-8", path);
    assert.equal(await asked.text(), await (await ask(copy)).text(), path);
    const browser = await ask(path, { headers: { accept: "text/html, text/markdown;q=0.5" }, method: "HEAD" });
    assert.match(browser.headers.get("content-type") ?? "", /^text\/html/, path);
    assert.match(browser.headers.get("vary") ?? "", /\bAccept\b/i, path);
    assert.ok(browser.headers.get("link")?.includes("<" + copy + '>; rel="alternate"'), path);
  });
});

it("keeps a file that never changes for a year, and one that changes under its name for minutes", async () => {
  const file = (start: string, end: string) => `/${files.find((name) => name.startsWith(start) && name.endsWith(end))!}`;
  const cache = async (path: string) => {
    const { status, headers } = await both(path);
    assert.equal(status, 200, path);
    return headers.get("cache-control");
  };
  assert.equal(await cache("/site.css"), "public, max-age=300");
  assert.equal(await cache("/ripple/ripple.js"), "public, max-age=300");
  assert.equal(await cache(file("fonts/", ".woff2")), "public, max-age=31536000, immutable");
  assert.equal(await cache(file("assets/", ".js")), "public, max-age=31536000, immutable");
  const missing = await both("/assets/gone-00000000.js");
  assert.deepEqual([missing.status, missing.headers.get("cache-control")], [404, "no-store"]);
});

it("prints every Coral swatch through the versioned engine behind the Worker", async () => {
  const cover = await (await ask("/coral")).text();
  const edition = JSON.parse(readFileSync(new URL(import.meta.resolve("@vaportown/coral/package.json")), "utf8"));
  const base = "/assets/coral-" + edition.version;
  assert.ok(cover.includes('data-root="' + base + '"'));
  assert.doesNotMatch(cover, /(?:src|href)="[^"]*\.(?:bin|wasm)"/);
  const asset = async (name: string) => {
    const response = await ask(base + "/" + name);
    assert.equal(response.status, 200, name);
    assert.equal(response.headers.get("cache-control"), "public, max-age=31536000, immutable");
    if (name.endsWith(".mjs")) assert.match(response.headers.get("content-type") ?? "", /javascript/);
    const bytes = await response.arrayBuffer();
    const source = readFileSync(new URL("../" + name, import.meta.resolve("@vaportown/coral")));
    assert.equal(source.equals(Buffer.from(bytes)), true, name);
    return bytes;
  };
  await Promise.all([
    "studio/controller.mjs", "studio/style.css", "studio/export.mjs", "studio/page.mjs",
    "studio/geometry.mjs", "studio/draft.mjs",
    "studio/sheet.mjs", "studio/variations.mjs", "lib/atlas.mjs", "lib/font.mjs",
    "semantic/search.mjs", "semantic/patterns.bin",
  ].map(asset));
  const engine = createEngine(await asset("lib/coral.wasm"), await asset("lib/coral.bin"));
  const samples = elements(parse(cover), "input").filter(node => attribute(node, "name") === "sample");
  const tokens = new Set(samples.map(node => attribute(node, "value")!));
  assert.equal(tokens.size, 6);
  const markdown = await (await ask("/coral.md")).text();
  const download = base + "/Coral.zip";
  assert.ok(cover.includes('<a download href="' + download + '">'));
  assert.ok(markdown.includes(download));
  const response = await ask(download);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /zip/);
  assert.equal(response.headers.get("cache-control"), "public, max-age=31536000, immutable");
  const archive = unzipSync(new Uint8Array(await response.arrayBuffer()));
  assert.deepEqual(Object.keys(archive), ["Coral.html"]);
  const book = new TextDecoder().decode(archive["Coral.html"]);
  assert.ok(book.includes("Offline edition · " + edition.version));
  assert.ok(book.includes('id="plates"') && book.includes('id="coral-app"'));
  for (const file of ["lib/coral.wasm", "lib/coral.bin", "semantic/patterns.bin"]) {
    const bytes = readFileSync(new URL("../" + file, import.meta.resolve("@vaportown/coral")));
    assert.ok(book.includes(bytes.toString("base64")), file);
  }

  for (const token of tokens) {
    assert.ok(markdown.includes("/coral#coral=" + token), token);
    for (const host of ["npc.ing", "the.rip"]) {
      assert.ok(cover.includes('href="https://' + host + '/#coral=' + token + '"'), host + " " + token);
    }
    const r = decode(token);
    const { color } = paint(surface(engine, r, 64), r, 64);
    assert.ok(new Set(color).size > 8, token);
  }
});

it("serves the MIT notice with the website files", async () => {
  const license = await both("/LICENSE.txt");
  assert.equal(license.status, 200);
  assert.equal(license.body, read("LICENSE"));
});

it("sends the installer, the Mac app, and the health check to the programs that ask for them", async () => {
  const setup = await both("/setup");
  assert.equal(setup.status, 200);
  assert.equal(setup.body, read("apps/site/public/setup"));
  assert.equal((await both("/install.sh")).headers.get("location"), "https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh");
  const disk = await both("/download/mac.dmg");
  assert.equal(disk.status, 302);
  assert.equal(disk.headers.get("location"), macDownload);
  const appcast = await both("/mac/appcast.xml");
  assert.equal(appcast.status, 302);
  const release = appcast.headers.get("location")!;
  assert.equal(release, macAppcast);
  assert.equal(new URL("appcast.xml", macDownload).href, release);
  assert.match(release, /^https:\/\/github\.com\/vaportown\/vapor\/releases\/download\/desktop-v[\d.]+-\d+\/appcast\.xml$/);
  assert.ok((await both("/")).body.includes(release.replace(/appcast\.xml$/, "Vapor-")));
  const health = await (await ask("/api/health")).json() as Record<string, unknown>;
  assert.equal(health["status"], "ok");
  assert.equal(health["contactReady"], true);
});

it("turns a message in the form on /pricing into one email", async () => {
  const page = parse(await (await ask("/pricing")).text());
  const [form] = elements(page, "form");
  const need = elements(form!, "input").find((input) => attribute(input, "type") === "radio");
  const typed = { name: "Ada Example", email: "ada@example.test", company: "Example", need: attribute(need, "value")!, message: "Hello.\nWhich notices should we include in our build?" };
  const send = (origin: string) => ask(attribute(form, "action")!, {
    method: attribute(form, "method")!, headers: { origin }, body: new URLSearchParams({ ...typed, subject: "" }),
  });
  assert.equal((await send("https://elsewhere.example")).status, 403);
  assert.deepEqual(await site.messages(), []);

  const answer = await readAnswer(await send(site.origin));
  assert.equal(answer.status, 200, answer.note);
  assert.equal(answer.typed, null, "the page after a sent message has no form to send it twice");
  const messages = await site.messages(1);
  assert.equal(messages.length, 1);
  assert.match(messages[0]!, /^From: "Vapor contact form" <auth@vapor\.town>\nTo: inbox@example\.test\n/);
  for (const line of [typed.name, typed.email, typed.company, ...typed.message.split("\n")]) assert.ok(messages[0]!.includes(line), line);
});

it("closes paid routes and keeps offline Field transfer available", async () => {
  const answer = await ask("/api/billing/checkout", { method: "POST", headers: { origin: site.origin, "content-type": "application/json" }, body: "{}" });
  assert.equal(answer.status, 410);
  assert.match(await (await ask("/pricing")).text(), /href="\/account"/);
  assert.doesNotMatch(await (await ask("/pricing")).text(), /\/api\/billing\/plans|[?]plan=/);
  const helper = await ask("/field-transfer.py");
  assert.equal(helper.status, 200);
  assert.equal(await helper.text(), readFileSync("apps/site/public/field-transfer.py", "utf8"));
  for (const path of ["/", "/docs", "/docs/mac-app", "/browser", "/account", "/privacy", "/pricing", "/field", "/docs/field"]) {
    // The terminal sample mentions a Git checkout in a test result.
    const html = await (await ask(path)).text();
    const copy = path === "/" ? html.replaceAll("Tests pass on a fresh checkout.", "") : html;
    assert.doesNotMatch(copy, /checkout|Hosted Field|Vapor Pro|\$\d+ ?(\/|a|per) ?(month|year)/i, path);
  }
});
