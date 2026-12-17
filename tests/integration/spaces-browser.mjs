// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run npm run build && npm run test:spaces. All requests and browser data are synthetic.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { isFoundationStylesheet } from "../support/stylesheet-request.mjs";
import worker from "../../apps/web/src/worker.ts";

const output = process.env.VLINT_WALK_DIR || ".vlint/walks/spaces";
mkdirSync(output, { recursive: true });
const root = resolve("apps/web/dist/client");
const { release } = JSON.parse(readFileSync("tests/fixtures/portable-app-v1.json", "utf8"));
const signed = JSON.stringify(release);
const origin = "https://spaces.test";
const url = origin + "/spaces/";
const fragment = text => "#app/" + Buffer.from(text).toString("base64url");
const mime = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".html": "text/html" };
function asset(path) {
  const file = resolve(root, "." + (path.endsWith("/") ? path + "index.html" : path));
  if (!file.startsWith(root + sep) || !mime[extname(file)]) return new Response(null, { status: 404 });
  return new Response(readFileSync(file), { headers: { "content-type": mime[extname(file)] } });
}
const ASSETS = { async fetch(input) { return asset(new URL(input).pathname); } };
const browser = await openBrowser();
console.log(JSON.stringify(browser.receipt));
const errors = [];
let context;
async function capture(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(output, name + ".png"), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
}
async function download(page, filename) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator('a[download="' + filename + '"]').click()]);
  assert.equal(file.suggestedFilename(), filename);
  return readFileSync(await file.path(), "utf8");
}

try {
  context = await browser.browser.newContext({ viewport: { width: 320, height: 800 }, serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.addInitScript(() => {
    window.storage = [];
    for (const method of ["open", "deleteDatabase", "databases"]) {
      const original = indexedDB[method].bind(indexedDB);
      indexedDB[method] = (...args) => {
        window.storage.push([method, ...args]);
        return original(...args);
      };
    }
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function(stores, mode, ...args) {
      window.storage.push([this.name, mode]);
      return transaction.call(this, stores, mode, ...args);
    };
  });
  await context.route("**/*", async route => {
    const request = route.request();
    const u = new URL(request.url());
    if (request.method() !== "GET" || u.origin !== origin || u.hash ||
      (u.search && !isFoundationStylesheet(request, origin)) ||
      !/^\/(spaces\/|assets\/.*|fonts\/.*|styles\/.*)$/.test(u.pathname)) {
      errors.push("Unexpected request " + u.pathname);
      return route.abort();
    }
    const result = u.pathname === "/spaces/" ? await worker.fetch(new Request(request.url()), { ASSETS }) : asset(u.pathname);
    await route.fulfill({ status: result.status, headers: Object.fromEntries(result.headers), body: Buffer.from(await result.arrayBuffer()) });
  });

  // spec[verify app.revision.signed+3]
  await page.goto(url + fragment(signed));
  const filename = release.definition.id + "-v" + release.definition.version + ".vapor-app.json";
  assert.equal(await download(page, filename), signed);
  assert.equal(await page.locator("button:visible, input, textarea, form, a:not([download])").count(), 0);
  assert.equal(await page.locator("script").count(), 1);
  assert.equal(await page.locator('script[type="module"][src^="/assets/spaces-"]').count(), 1);
  assert.ok((await page.getByRole("status").innerText()).includes(release.publisher));
  await capture(page, "app-file");
  // A fragment stays in history even though it never appears in the Worker request.
  await page.goto(url + "#app/");
  await page.getByText(/no verifiable app/).waitFor();
  await page.goBack();
  assert.equal(page.url(), url + fragment(signed));
  assert.equal(await download(page, filename), signed);
  for (const invalid of [fragment(signed.replace(release.definition.name, "Tampered")), "#app/" + "A".repeat(12000)]) {
    await page.goto(url + invalid);
    await page.getByText(/no verifiable app/).waitFor();
    assert.equal(await page.locator("a").count(), 0);
    assert.doesNotMatch(await page.locator("body").innerText(), /Tampered/);
  }
  await page.goto(url);
  const find = page.getByRole("button", { name: "Find saved items" });
  await find.waitFor();
  assert.deepEqual(await page.evaluate(() => window.storage), []);
  await find.click();
  await page.getByText(/No saved items/).waitFor();
  assert.deepEqual(await page.evaluate(() => indexedDB.databases()), []);
  await capture(page, "empty");
  // A browser without enumeration must abort creation of a missing database.
  await page.evaluate(() => { indexedDB.databases = undefined; });
  await find.click();
  await page.getByText(/No saved items/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.storage.at(-1)), ["open", "vapor-spaces"]);
  await page.reload();
  assert.deepEqual(await page.evaluate(() => indexedDB.databases()), []);

  // spec[verify shared-space.private.choices]
  // Seed the original schema, including an unrelated sign-in and an invalid saved file.
  const book = {
    profile: "local", id: "78b57dad-e8fe-4be0-aa3f-2a9e06f580d7", generation: 5, name: "Notebook",
    items: [{ id: "p", title: "Private post", note: "Private note" }], favorites: ["p"], aliases: {},
    apps: [{ view: { ...release.definition, name: "Private edit" }, release, previous: [] }], active: null,
  };
  const damaged = { ...release, definition: { ...release.definition, name: "Damaged" } };
  // A separate publisher database must stay unopened during recovery.
  await page.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("vapor-app-publishers", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("keys").add("publisher fixture", "local");
      req.result.createObjectStore("releases");
    };
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => reject(req.error);
  }));
  await page.evaluate(({ book, release, damaged }) => new Promise((resolve, reject) => {
    const req = indexedDB.open("vapor-spaces", 1);
    req.onupgradeneeded = () => {
      const books = req.result.createObjectStore("books", { keyPath: ["profile", "id"] });
      books.createIndex("profile", "profile");
      const files = req.result.createObjectStore("releases");
      files.createIndex("profile", "profile");
      books.add(book);
      books.add({ ...book, profile: "person:other", name: "Other person" });
      files.add({ profile: "local", file: release }, ["local", "a"]);
      files.add({ profile: "local", file: damaged }, ["local", "b"]);
      files.add({ profile: "person:other", file: release }, ["person:other", "c"]);
    };
    req.onsuccess = () => { req.result.close(); window.storage = []; resolve(); };
    req.onerror = () => reject(req.error);
  }), { book, release, damaged });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url + "#local/" + book.id);
  await find.waitFor();
  assert.deepEqual(await page.evaluate(() => window.storage), []);
  await find.click();
  const backup = await download(page, "vapor-items.private.json");
  assert.deepEqual(JSON.parse(backup), { books: [book], releases: [release, damaged] });
  assert.doesNotMatch(backup, /publisher fixture|Other person/);
  assert.equal(await download(page, filename), signed);
  assert.equal(await page.locator("a").count(), 2);
  assert.doesNotMatch(await page.locator("body").innerText(), /Private note|Other person|Damaged/);
  assert.deepEqual(await page.evaluate(() => window.storage), [["databases"], ["open", "vapor-spaces"], ["vapor-spaces", "readonly"]]);
  assert.equal(await find.isVisible(), false);
  await capture(page, "private-backup");
  await page.goto(url + fragment(signed));
  assert.equal(await download(page, filename), signed);
  assert.equal(await page.locator("a").count(), 1);
  await page.goto(url);
  await find.click();
  assert.equal(await download(page, "vapor-items.private.json"), backup);
  assert.deepEqual(errors, []);
  console.log("Verified signed files, isolated recovery, empty storage, and read-only browser backups.");
} finally {
  try { await context?.close(); }
  finally { await browser.close(); }
}
