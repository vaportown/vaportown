// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// npm run build && node --import tsx tests/integration/spaces-browser.mjs
// Every request goes through the built document or the Worker with a disposable database.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import worker from "../../apps/web/src/worker.ts";
import { origin, session, spacesWorker } from "../support/spaces-worker.ts";

const output = process.env.VLINT_WALK_DIR || ".vlint/walks/spaces";
mkdirSync(output, { recursive: true });
const root = resolve("apps/web/dist/client");
const { db, env, signIn } = spacesWorker();
const browser = await openBrowser();
console.log(JSON.stringify(browser.receipt));
const contexts = [];
const errors = [];
const commands = [];
const url = origin + "/spaces/";
const mime = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".html": "text/html" };
function asset(path) {
  const file = resolve(root, "." + (path.endsWith("/") ? path + "index.html" : path));
  if (!file.startsWith(root + sep) || !mime[extname(file)]) return new Response(null, { status: 404 });
  return new Response(readFileSync(file), { headers: { "content-type": mime[extname(file)] } });
}
const ASSETS = { async fetch(input) { return asset(new URL(input).pathname); } };

async function launch(person, width = 1320, enabled = true) {
  const ctx = await browser.browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
  contexts.push(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  // Do not touch the person's system clipboard during a replay.
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
    value: { async writeText(value) { window.copied = value; } },
  }));
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.type() === "error" && !msg.text().includes("Failed to load resource")) errors.push(msg.text()); });
  if (person) {
    signIn(person);
    await ctx.addCookies([{ url: origin, name: "vt_session", value: session(person), secure: true, httpOnly: true }]);
  }
  let interrupt = false;
  await ctx.route("**/*", async route => {
    const r = route.request();
    const u = new URL(r.url());
    if (u.origin !== origin || u.search || u.hash || !/^\/(spaces\/|api\/spaces|assets\/.*|fonts\/.*|styles\/.*|favicon.ico)$/.test(u.pathname)) {
      errors.push("Unexpected request " + u.pathname);
      return route.abort();
    }
    if (!["/api/spaces", "/spaces/"].includes(u.pathname)) {
      const result = asset(u.pathname);
      return route.fulfill({ status: result.status, headers: Object.fromEntries(result.headers), body: Buffer.from(await result.arrayBuffer()) });
    }
    const request = new Request(r.url(), {
      method: r.method(), headers: await r.allHeaders(), body: r.postDataBuffer() ?? undefined,
    });
    const result = await worker.fetch(request, { ...env, ASSETS, SPACES_ENABLED: enabled ? "1" : "0" });
    const bytes = Buffer.from(await result.arrayBuffer());
    if (r.method() === "POST") {
      commands.push({ person, body: JSON.parse(r.postData()), status: result.status });
      if (interrupt) {
        interrupt = false;
        return route.abort("connectionclosed");
      }
    }
    await route.fulfill({ status: result.status, headers: Object.fromEntries(result.headers), body: bytes });
  });
  await page.goto(url);
  await page.getByRole("button", { name: "Start a collection" }).waitFor();
  return { page, ctx, interrupt() { interrupt = true; } };
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const click = (page, name) => button(page, name).click();
const input = (page, name) => page.getByLabel(name, { exact: true });
const has = (page, text) => page.getByText(text, { exact: true }).first().waitFor();
const done = page => page.getByRole("dialog").waitFor({ state: "hidden" });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const follow = (page, name) => link(page, name).click();
async function capture(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(output, name + ".png"), fullPage: true });
  const overflow = await page.evaluate(() => {
    const el = document.querySelector("dialog[open]") || document.documentElement;
    return el.scrollWidth - el.clientWidth;
  });
  assert.ok(overflow < 2, name + " overflow by " + overflow);
}
async function create(page, name) {
  await click(page, "Start a collection");
  await input(page, "Collection name").fill(name);
  await click(page, "Create collection");
  await has(page, "No posts yet");
}
async function recheckDuringEdit(page) {
  const pending = Promise.withResolvers();
  const hold = route => { pending.resolve(route); };
  await page.route("**/api/spaces", hold, { times: 1 });
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  const request = await Promise.race([pending.promise, new Promise((_, reject) =>
    AbortSignal.timeout(5000).addEventListener("abort", () => reject(new Error("Missing access check"))))]);
  try {
    await page.getByText("Checking access…").waitFor();
    await button(page, "+ New post").waitFor({ state: "visible" });
    assert.equal(await button(page, "My contact code").isVisible(), false);
    await click(page, "+ New post");
    await input(page, "Title").fill("The connection is slow");
  } finally {
    await request.fulfill({ status: 503 });
  }
  await page.getByText(/Connection unavailable/).waitFor({ state: "visible" });
  assert.equal(await input(page, "Title").inputValue(), "The connection is slow");
  await click(page, "Close");
  await click(page, "Try again");
  await button(page, "My contact code").waitFor({ state: "visible" });
}
async function add(page, title, note, shared = false) {
  await click(page, "+ New post");
  await input(page, "Title").fill(title);
  await input(page, "Note").fill(note);
  await input(page, "Tag").fill("Read");
  await input(page, "Date").fill("2027-01-10");
  await click(page, shared ? "Review post" : "Save post");
  if (!shared) { await done(page); await has(page, title); }
}
async function publish(page, label = "Share app") {
  await click(page, label);
  if (label === "Share edits") await input(page, "layout").check();
  await click(page, "Review release");
  await click(page, "Sign release");
  await has(page, "Signed app");
  return download(page, "Download app");
}
async function download(page, name) {
  const [file] = await Promise.all([page.waitForEvent("download"), follow(page, name)]);
  const raw = readFileSync(await file.path(), "utf8");
  await click(page, "Close");
  return raw;
}
async function checkFile(page, file) {
  await click(page, "Open app");
  await input(page, "Signed file").setInputFiles({ name: "incoming.json", mimeType: "application/json", buffer: Buffer.from(file) });
  await click(page, "Verify file");
}
async function install(page, label = "Install app") {
  await page.getByText(/Use this publisher’s app/).click();
  await click(page, label);
  await done(page);
}
async function code(page) {
  await click(page, "My contact code");
  const value = await page.locator("dialog output").innerText();
  await click(page, "Close");
  return value;
}
async function invite(owner, guest, name, spaceName) {
  const recipient = await code(guest);
  await click(owner, "Members");
  await input(owner, "Contact code").fill(recipient);
  await click(owner, "Invite");
  await done(owner);
  await guest.reload();
  await click(guest, "Invitation · " + spaceName);
  await input(guest, "Your name here").fill(name);
  await click(guest, "Join space");
  await done(guest);
  await click(owner, "Refresh");
}

try {
  const alice = await launch("rowan");
  const bob = await launch("reed", 390);
  const cara = await launch("pine", 320);
  const a = alice.page, b = bob.page, c = cara.page;
  const solo = (await launch(null, 1440, false)).page;
  await capture(solo, "start");
  await capture(c, "narrow");
  // spec[verify app.share.definition]
  // spec[verify shared-space.private.choices]
  await create(solo, "On my shelf");
  await add(solo, "Only my book", "PRIVATE NOTE 438");
  await click(solo, "Favorite");
  await has(solo, "Favorited");
  await click(solo, "Make app");
  await input(solo, "App name").fill("Index cards");
  await click(solo, "Cards");
  await click(solo, "Source");
  const source = solo.getByRole("textbox", { name: "App definition" });
  const original = await source.inputValue();
  await source.fill(original.replace("items.list", "items.write"));
  assert.ok(await button(solo, "Use in this collection").isDisabled());
  await source.fill(original.replace('"Post"', '"Book"'));
  await capture(solo, "source");
  await click(solo, "Use in this collection");
  await done(solo);
  const released = await publish(solo);
  assert.doesNotMatch(released, /PRIVATE|On my shelf|Only my book|favorite|permissions|authorLabel|items\.write/);
  assert.equal(JSON.parse(released).definition.itemLabel, "Book");
  assert.ok(!commands.length);
  writeFileSync(resolve(output, "index-cards.vapor-app.json"), released);
  await click(solo, "Share v1");
  await click(solo, "Copy app link");
  await has(solo, "Copied");
  const linkToApp = await solo.evaluate(() => window.copied);
  assert.equal(linkToApp, url + "#app/" + Buffer.from(released).toString("base64url"));
  await click(solo, "Close");
  await c.goto(url + "#app/" + Buffer.from(released.replace("Index cards", "Tampered")).toString("base64url"));
  await c.getByText(/Could not verify this app link/).waitFor();
  assert.equal(await c.getByText(/Tampered/).count(), 0);
  await c.goto(linkToApp);
  await has(c, "Sample · Book");
  assert.equal(await input(c, "Collection name").inputValue(), "");
  assert.ok(await button(c, "Install app").isDisabled());
  await capture(c, "app-link");
  await c.goto(url);
  await button(c, "Start a collection").waitFor();
  await checkFile(c, released);
  await c.getByText("Sample · Book").waitFor();
  assert.ok(await button(c, "Install app").isDisabled());
  await input(c, "Collection name").fill("Notebook");
  await install(c);
  await has(c, "No posts yet");
  await button(c, "Share v1").waitFor();
  assert.doesNotMatch(await c.locator("main").innerText(), /Only my book|PRIVATE/);
  await capture(solo, "collection");
  await click(solo, "Copy setup");
  await input(solo, "Collection name").fill("Blank");
  await solo.getByText(/Use version 1 in this empty/).click();
  await click(solo, "Create collection");
  await has(solo, "No posts yet");
  assert.doesNotMatch(await solo.locator("main").innerText(), /Only my book|PRIVATE/);
  await solo.getByRole("link", { name: /On my shelf/ }).click();
  await has(solo, "Favorited");

  await create(b, "Other shelf");
  await recheckDuringEdit(b);
  await add(b, "Independent record", "HIDDEN 818");
  await checkFile(b, released.replace("Index cards", "Impostor"));
  await b.getByRole("alert").waitFor();
  await click(b, "Close");
  await checkFile(b, released);
  await capture(b, "accept-narrow");
  await install(b);
  await click(b, "Favorite");
  await has(b, "Favorited");
  await click(b, "Edit app");
  await input(b, "App name").fill("Personal nickname");
  await click(b, "By date");
  await click(b, "Save my edits");
  await click(b, "Share edits");
  await input(b, "layout").check();
  await click(b, "Review proposal");
  await click(b, "Sign proposal");
  const suggestion = await download(b, "Download proposal");
  assert.doesNotMatch(suggestion, /HIDDEN|Other shelf|nickname|Independent record/);
  assert.deepEqual(JSON.parse(suggestion).edits, { layout: "date" });
  // spec[verify app.revision.proposal]
  await checkFile(solo, suggestion);
  await input(solo, "layout").check();
  await click(solo, "Review release");
  await click(solo, "Sign release");
  const v2 = await download(solo, "Download app");
  assert.equal(JSON.parse(v2).definition.version, 2);
  writeFileSync(resolve(output, "date-index.vapor-app.json"), v2);
  // spec[verify app.revision.update]
  await checkFile(b, v2);
  await install(b, "Apply update");
  await b.reload();
  await has(b, "Independent record");
  await has(b, "Favorited");
  assert.match(await b.locator("select option:checked").innerText(), /Personal nickname.*v2/);
  assert.equal(await b.locator(".group-name").innerText(), "2027-01-10");
  await capture(b, "updated");
  await click(c, "Edit app");
  await click(c, "By author");
  await click(c, "Save my edits");
  await done(c);
  await checkFile(c, v2);
  await c.getByText(/Conflicting edits to layout/).waitFor();
  await click(c, "Close");
  await button(c, "Share v1").waitFor();
  await click(c, "History");
  await c.locator("dialog summary").first().click();
  await click(c, "Restore this edition");
  await done(c);
  await checkFile(c, v2);
  await install(c, "Apply update");
  await button(c, "Share v2").waitFor();
  console.log("Private release, proposal, version review, and separate collection passed.");

  // spec[verify shared-space.membership]
  await click(a, "Create shared space");
  await input(a, "Space name").fill("Workshop");
  await input(a, "Your name here").fill("Rowan");
  await click(a, "Create space");
  await has(a, "No posts yet");
  await invite(a, b, "Reed", "Workshop");
  await a.getByText(/Shared · 2 members/).waitFor();
  await add(a, "Remember this", "The first meeting", true);
  await button(a, "Publish post").waitFor();
  await capture(a, "audience");
  alice.interrupt();
  await click(a, "Publish post");
  await click(a, "Retry request");
  await done(a);
  await has(a, "Remember this");
  assert.equal(commands.at(-1).body.requestId, commands.at(-2).body.requestId);
  assert.equal(await a.locator("article").count(), 1);
  await follow(a, "Open Remember this");
  const post = a.url();
  await b.goto(post);
  await has(b, "Remember this");
  await c.goto(post);
  await has(c, "Collection unavailable");
  assert.doesNotMatch(await c.locator("body").innerText(), /Workshop|Remember this|first meeting/);
  await follow(a, "← Workshop");
  await checkFile(a, released);
  await install(a);
  await click(a, "Share v1");
  await click(a, "Offer in this space");
  await click(a, "Offer to members");
  await done(a);
  await follow(b, "← Workshop");
  await click(b, "Refresh");
  await click(b, "Open app · 1 offered");
  await b.getByRole("button", { name: /Index cards.*via Rowan/ }).click();
  await install(b);
  await b.goto(post);
  await has(b, "Remember this");
  await follow(b, "← Workshop");
  await click(b, "Copy setup");
  await input(b, "Space name").fill("Second room");
  await input(b, "Your name here").fill("Reed");
  await b.getByText(/Use version 1 in this empty/).click();
  await click(b, "Create space");
  await has(b, "No posts yet");
  assert.doesNotMatch(await b.locator("main").innerText(), /Remember this|first meeting/);
  await button(b, "Share v1").waitFor();
  await b.getByRole("link", { name: /Other shelf/ }).click();
  await follow(b, "Open Independent record");
  await click(b, "Post to a space");
  await b.getByRole("combobox", { name: "Destination" }).selectOption({ label: "Workshop" });
  await click(b, "Publish copy");
  await done(b);
  await has(b, "Independent record");
  const selected = commands.at(-1).body;
  assert.deepEqual(selected.fields, { title: "Independent record", note: "", url: "", date: "", tag: "" });
  assert.doesNotMatch(JSON.stringify(commands), /HIDDEN|PRIVATE|Other shelf|nickname/);
  await add(b, "Old audience", "Do not post", true);
  await b.getByRole("dialog").getByText(/2 members ·/).waitFor();
  await invite(a, c, "Pine", "Workshop");
  await a.getByText(/Shared · 3 members/).waitFor();
  await click(b, "Publish post");
  await b.getByRole("alert").waitFor();
  assert.equal(commands.at(-1).status, 409);
  const attempts = commands.length;
  await click(b, "Review audience again");
  await b.getByRole("dialog").getByText(/3 members · .*Pine/).waitFor();
  await b.getByRole("alert").waitFor({ state: "hidden" });
  await has(b, "Do not post");
  await capture(b, "review-again");
  await click(b, "Back to edit");
  assert.equal(await b.getByRole("textbox", { name: "Note", exact: true }).inputValue(), "Do not post");
  assert.equal(await input(b, "Title").inputValue(), "Old audience");
  assert.equal(commands.length, attempts);
  await click(b, "Close");
  await c.goto(post);
  await has(c, "Remember this");
  await capture(c, "reader");
  await click(a, "Members");
  await a.locator(".member").filter({ hasText: "Pine" }).getByRole("button", { name: "Remove" }).click();
  await click(a, "Remove member");
  await done(a);
  await c.reload();
  await has(c, "Collection unavailable");
  assert.doesNotMatch(await c.locator("body").innerText(), /Workshop|Remember this|first meeting/);
  await a.reload();
  await has(a, "Independent record");
  assert.doesNotMatch(await a.locator("main").innerText(), /Old audience|Do not post|HIDDEN/);
  await capture(a, "shared");
  assert.deepEqual(errors, []);
  console.log("Three independent sign-ins, links, empty copy, interrupted reply, selected contribution, stale audience, and removal passed.");
} catch (error) {
  console.error("Browser diagnostics", errors, commands.map(({ body, status }) => [body.action, status]));
  for (const [index, ctx] of contexts.entries()) {
    const [page] = ctx.pages();
    if (page) {
      console.error(index, (await page.locator("body").innerText()).slice(-430));
      await page.screenshot({ path: resolve(output, "error-" + index + ".png") });
    }
  }
  throw error;
} finally {
  try { await Promise.all(contexts.map(c => c.close())); }
  finally { await browser.close(); db.close(); }
}
