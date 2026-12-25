// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { openBrowser } from "@vaportown/vlint";
import { assertNoOverflow, openInteractivePage } from "./navigation-assertions.mjs";

const { origin, hostname } = new URL(process.env.VAPOR_URL);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(hostname), "Serve the build on loopback.");
const output = process.env.VLINT_WALK_DIR;
const data = JSON.parse(await readFile(new URL("../apps/web/public/news.json", import.meta.url), "utf8"));
const lead = data.topics[0];
const example = data.topics.find(item => item.channels.includes("tbpn") && item.sources.some(s => s.channel === "tbpn"));
const table = data.topics.find(item => item.evidenceTable);
const withPost = data.topics.find(item => item.post);
const errors = [];
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));

async function checkpoint(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await assertNoOverflow(page, name);
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: join(output, name + ".png") });
}

async function open(phone, recover = false, path = "/news", { javaScriptEnabled = true, readingFont } = {}) {
  const context = await owned.browser.newContext({
    viewport: phone ? { width: 320, height: 700 } : { width: 1440, height: 900 },
    javaScriptEnabled, hasTouch: phone, isMobile: phone, reducedMotion: "reduce", colorScheme: phone ? "dark" : "light",
  });
  let requests = 0;
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (/(^|\.)(?:x\.com|twitter\.com|twimg\.com|t\.co)$/.test(url.hostname)) {
      errors.push("Requested a social widget while reading the story");
    }
    if (url.origin !== origin) return route.abort();
    if (readingFont && url.pathname.startsWith("/fonts/sans-")) await readingFont;
    if (recover && /\/news\.generated-.*\.json$/.test(url.pathname)) {
      if (!requests++) return route.fulfill({ json: { ...data, topics: [{ ...lead, post: { url: "invalid" } }] } });
      return route.fulfill({ json: data });
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  if (javaScriptEnabled) await openInteractivePage(page, origin + path);
  else await page.goto(origin + path, { waitUntil: "domcontentloaded" });
  return page;
}

async function staticBookmark(page, id) {
  // A document with scripts disabled cannot run a timer poll. Observe the
  // browser's first fragment scroll from Node without scrolling the page.
  const deadline = performance.now() + 8000;
  do {
    const position = await page.evaluate(id => {
      const target = document.querySelector(":target");
      if (target?.id !== id) return;
      const { top } = target.getBoundingClientRect();
      if (top < innerHeight) return {
        top,
        atEnd: scrollY + innerHeight >= document.documentElement.scrollHeight - 1,
        // `fonts.check` says yes to a family that Linux knows by the same name.
        fontReady: [...document.fonts].some(font => font.family === "Sans" && font.weight === "400" && font.status === "loaded"),
      };
    }, id);
    if (position) return position;
    await delay(16);
  } while (performance.now() < deadline);
  assert.fail("The browser did not reach #" + id);
}

async function checkBookmark(page, section) {
  // No clicks or scrollIntoView here. Check the position a reader gets
  // after pasting a URL, including when the archive arrived on retry.
  await page.evaluate(() => document.fonts.ready);
  const heading = page.getByRole("heading", { name: section.heading.replaceAll("`", ""), exact: true });
  await heading.waitFor();
  const { y, height } = await heading.boundingBox();
  assert.ok(y >= 0 && y + height <= page.viewportSize().height, "Bookmark should reveal " + section.heading);
  assert.ok(await heading.evaluate(h => {
    const r = h.getBoundingClientRect();
    return h.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }), "A fixed header obscured the bookmarked section");
}

async function verifyEdition(page) {
  const top = page.locator(".vn-lead h3 a");
  await top.waitFor();
  assert.equal(await top.getAttribute("href"), "/news/" + lead.slug);
  const { y, height } = await top.boundingBox();
  assert.ok(y + height < page.viewportSize().height, "Show the full lead headline on the first screen");
  assert.equal(await page.locator(".vn-story").count(), data.topics.length);
  assert.equal(await page.locator(".vn-lead-links a:last-child").getAttribute("href"),
    lead.sources.find(s => s.channel === "primary" && (!lead.sourceIds || lead.sourceIds.includes(s.id))).url);
  return Math.round(y);
}

async function checkSources(page, topic) {
  await page.locator(".vn-headline").waitFor();
  const read = selector => page.locator(selector).evaluateAll(links => links.map(link => link.getAttribute("href")));
  const originals = topic.sources.filter(s => s.channel === "primary");
  const expected = originals.filter(s => !topic.sourceIds || topic.sourceIds.includes(s.id)).map(s => s.url);
  assert.deepEqual(await read(".vn-headline .vn-citations a"), expected);
  assert.deepEqual(await read("#sources a"), originals.map(s => s.url));
  assert.deepEqual(await read("#discussion a"), topic.sources.filter(s => s.channel !== "primary").map(s => s.url));
  assert.equal(await page.locator(".vn-back a:last-child").getAttribute("href"), "/news/" + topic.slug + ".md");
  const image = "https://vapor.town/og/news-" + topic.slug + ".png";
  await page.locator(`meta[property="og:image"][content="${image}"]`).waitFor({ state: "attached" });
  assert.equal(await page.locator('meta[name="twitter:image"]').getAttribute("content"), image);
  assert.equal(await page.locator('meta[property="og:video"]').count(), 0);
  const times = await page.locator(".vn-headline .vn-eyebrow time").evaluateAll(els => els.map(el => el.dateTime));
  assert.equal(await page.locator('meta[property="article:published_time"]').getAttribute("content"), times[0]);
  assert.equal(await page.locator('meta[property="article:modified_time"]').getAttribute("content"), times.at(-1));
  assert.deepEqual(await read("#related a"), topic.relatedLinks.map(link => link.href));
  return Math.round((await page.locator(".vn-headline .vn-citations a").first().boundingBox()).y);
}

async function checkPost(page, name) {
  // The archive may have no public examples after a withdrawal.
  if (!withPost) return;
  await openInteractivePage(page, origin + "/news/" + withPost.slug);
  await checkSources(page, withPost);
  const { url, author, publishedAt, summary } = withPost.post;
  const example = page.getByRole("complementary", { name: "Public post" });
  const link = example.getByRole("link", { name: author + " on X", exact: true });
  assert.equal(await link.getAttribute("href"), url);
  assert.equal(await link.getAttribute("rel"), "noreferrer");
  assert.equal(await example.locator("time").getAttribute("datetime"), publishedAt);
  assert.equal(await example.locator("p").textContent(), summary);
  const last = page.locator(".vn-headline .vn-citations a").last();
  const source = await last.boundingBox();
  assert.ok(source.y + source.height <= (await link.boundingBox()).y);
  await last.focus();
  await page.keyboard.press("Tab");
  assert.ok(await link.evaluate(a => a === document.activeElement));
  await example.evaluate(el => el.scrollIntoView({ block: "center" }));
  await checkpoint(page, name);
}

try {
  const wide = await open(false);
  const desktop = await verifyEdition(wide);
  await checkpoint(wide, "01-edition");
  const search = wide.getByRole("searchbox", { name: "Search stories" });
  await search.fill("nothing should match 733571");
  await wide.getByText("0 stories", { exact: true }).waitFor();
  await checkpoint(wide, "02-no-results");
  await wide.getByRole("button", { name: "Clear filters" }).click();
  await verifyEdition(wide);
  await wide.getByRole("combobox", { name: "Discovery feed" }).selectOption("tbpn");
  await wide.getByRole("combobox", { name: "Topic", exact: true }).selectOption(example.pillar);
  await search.fill(example.primaryEntity);
  const filtered = wide.locator('.vn-story h3 a[href="/news/' + example.slug + '"]');
  await filtered.waitFor();
  await wide.waitForURL(url => url.searchParams.get("feed") === "tbpn" && url.searchParams.has("q") &&
    url.searchParams.get("topic") === example.pillar);
  const saved = wide.url();
  await checkpoint(wide, "03-filtered");
  await filtered.press("Enter");
  const sourceDesktop = await checkSources(wide, example);
  await checkpoint(wide, "04-report");
  await wide.locator('.vn-toc a[href="#discussion"]').click();
  await wide.locator("#discussion").scrollIntoViewIfNeeded();
  await checkpoint(wide, "05-sources");
  await openInteractivePage(wide, saved);
  await filtered.waitFor();
  assert.equal(await search.inputValue(), example.primaryEntity);
  await filtered.click();
  await wide.locator(".vn-headline").waitFor();
  await wide.goBack();
  await filtered.waitFor();
  assert.equal(wide.url(), saved);
  await checkPost(wide, "05a-public-post");
  await wide.context().close();

  const phone = await open(true, true);
  await phone.getByRole("alert").filter({ hasText: "Markdown" }).waitFor();
  await checkpoint(phone, "06-retry");
  await phone.getByRole("button", { name: "Try again" }).tap();
  const mobile = await verifyEdition(phone);
  await checkpoint(phone, "07-phone");
  await phone.locator(".vn-lead h3 a").tap();
  const sourcePhone = await checkSources(phone, lead);
  await checkpoint(phone, "08-phone-report");
  await checkPost(phone, "08a-public-post");
  await openInteractivePage(phone, origin + "/news/" + table.slug);
  await phone.locator(".vn-table").scrollIntoViewIfNeeded();
  await checkpoint(phone, "09-phone-table");
  assert.ok(await phone.locator(".vn-table").evaluate(el => el.scrollWidth <= el.clientWidth));
  await phone.context().close();
  const section = example.sections.at(-1);
  const path = "/news/" + example.slug + "#" + section.id;
  const bookmarked = await open(true, true, path);
  await bookmarked.getByRole("alert").waitFor();
  await bookmarked.getByRole("button", { name: "Try again" }).tap();
  await bookmarked.locator(".vn-copy").waitFor();
  await checkBookmark(bookmarked, section);
  await checkpoint(bookmarked, "10-retry-bookmark");
  await bookmarked.reload();
  await bookmarked.locator(".vn-copy").waitFor();
  await checkBookmark(bookmarked, section);
  await openInteractivePage(bookmarked, origin + "/news/" + example.slug + "#primary-sources");
  await bookmarked.locator(".vn-copy").waitFor();
  await checkBookmark(bookmarked, { heading: "Primary sources" });
  await bookmarked.context().close();

  const font = Promise.withResolvers();
  const plain = await open(true, false, path, { javaScriptEnabled: false, readingFont: font.promise });
  const before = await staticBookmark(plain, section.id).finally(font.resolve);
  await checkBookmark(plain, section);
  const after = await staticBookmark(plain, section.id);
  assert.deepEqual([before.fontReady, after.fontReady], [false, true], "Load the reading font after the fragment scroll");
  // Near the end of a short page the browser cannot always align the heading.
  if (!before.atEnd && !after.atEnd) {
    assert.ok(Math.abs(after.top - before.top) < 2, `Late font moved #${section.id} from ${before.top} to ${after.top}`);
  }
  await checkpoint(plain, "11-static-bookmark");
  await plain.locator('a[rel="author"]').click();
  await plain.waitForURL(origin + "/news#reporting");
  await staticBookmark(plain, "reporting");
  await checkBookmark(plain, { heading: "Reporting" });
  await plain.context().close();

  // A byline can arrive before the feed loads. Check the destination after retry.
  const reporting = await open(true, true, "/news#reporting");
  await reporting.getByRole("button", { name: "Try again" }).tap();
  await reporting.locator("#reporting h2").waitFor();
  await checkBookmark(reporting, { heading: "How we report" });
  const contact = reporting.getByRole("link", { name: "Request a correction on GitHub" });
  assert.equal(await contact.getAttribute("href"), "https://github.com/vaportown/vaportown/issues/new?title=News%20correction");
  await reporting.locator(".vn-lead h3 a").tap();
  await reporting.locator('.vn-headline a[rel="author"]').tap();
  await reporting.waitForURL(origin + "/news#reporting");
  await reporting.locator("#reporting h2").waitFor();
  await checkBookmark(reporting, { heading: "How we report" });
  assert.equal(await reporting.locator('meta[property^="article:"]').count(), 0);
  await reporting.context().close();
  assert.deepEqual(errors, []);
  console.log({ firstHeadlineY: { desktop, mobile }, firstSourceY: { desktop: sourceDesktop, mobile: sourcePhone } });
} finally {
  await owned.close();
}
