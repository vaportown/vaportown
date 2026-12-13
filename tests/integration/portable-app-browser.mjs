// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run with node tests/integration/portable-app-browser.mjs. All pages and data are synthetic.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openBrowser } from "@vaportown/vlint";
import { build } from "esbuild";

const { release } = JSON.parse(readFileSync(new URL("../fixtures/portable-app-v1.json", import.meta.url), "utf8"));
const { outputFiles } = await build({
  entryPoints: ["apps/web/src/lib/portable-app.ts"], platform: "browser", write: false,
  bundle: true, format: "iife", globalName: "app",
});
const owned = await openBrowser();
let context;
try {
  console.log(JSON.stringify(owned.receipt));
  context = await owned.browser.newContext({ serviceWorkers: "block" });
  const url = "https://app.test/";
  await context.route("**/*", route => route.request().url() === url
    ? route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Portable app signing</title>" })
    : route.abort());
  async function tab() {
    const page = await context.newPage();
    await page.goto(url);
    await page.addScriptTag({ content: outputFiles[0].text });
    return page;
  }
  const [a, b] = await Promise.all([tab(), tab()]);
  const publisher = page => page.evaluate(() => app.appPublisher());
  const [first, second] = await Promise.all([publisher(a), publisher(b)]);
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(second, first);
  const member = await b.evaluate(() => app.appPublisher("member-1"));
  assert.notEqual(member, first);
  assert.notEqual(member, await a.evaluate(() => app.appPublisher("member-2")));
  assert.equal(member, await a.evaluate(() => app.appPublisher("member-1")));
  await assert.rejects(a.evaluate(() => app.appPublisher("")), /signing profile/);
  assert.equal(await a.evaluate(() => new Promise((resolve, reject) => {
    const opening = indexedDB.open("vapor-app-publishers");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const read = db.transaction("keys").objectStore("keys").getAll();
      read.onerror = () => reject(read.error);
      read.onsuccess = () => resolve(read.result.length === 3 && read.result.every(
        pair => pair.privateKey.type === "private" && pair.privateKey.extractable === false));
      db.close();
    };
  })), true);

  // spec[verify app.revision.signed]
  const base = release.definition;
  assert.deepEqual(await a.evaluate(raw => app.verifyAppRelease(raw), JSON.stringify(release)), release);
  const link = await a.evaluate(file => app.appFragment(file), release);
  assert.deepEqual(await b.evaluate(hash => app.verifyLinkedApp(hash), link), release);
  for (const broken of ["#app/", "#app/.", "#app/" + "A".repeat(12000), link + "=", link.slice(0, -3)]) {
    await assert.rejects(b.evaluate(hash => app.verifyLinkedApp(hash), broken));
  }
  const publish = (page, definition, digest) => page.evaluate(
    ({ definition, digest }) => app.signAppRelease(definition, true, "local", digest), { definition, digest });
  await assert.rejects(publish(a, { ...base, version: 5 }, release.digest), /Review/);
  const race = await Promise.allSettled([publish(a, base), publish(b, { ...base, name: "Other" })]);
  assert.equal(race.filter(result => result.status === "fulfilled").length, 1);
  assert.match(String(race.find(result => result.status === "rejected").reason), /newer version/);
  const winner = race.find(result => result.status === "fulfilled").value;
  assert.equal(winner.publisher, first);
  assert.deepEqual(await publish(b, winner.definition, winner.digest), winner);
  await assert.rejects(b.evaluate(def => app.signAppRelease(def, false), winner.definition), /newer version/);

  // spec[verify app.revision.proposal]
  const edits = { layout: "tag" };
  const proposed = await b.evaluate(({ winner, edits }) => app.signAppProposal(winner, edits, "member-1"), { winner, edits });
  assert.equal(proposed.contributor, member);
  assert.equal(proposed.base.digest, winner.digest);
  assert.deepEqual(proposed.edits, edits);
  assert.deepEqual(await a.evaluate(raw => app.verifyAppProposal(raw), JSON.stringify(proposed)), proposed);
  await assert.rejects(a.evaluate(file => app.signAppProposal(file, { layout: "date" }, "member-1", file.digest), winner), /Review/);
  await assert.rejects(a.evaluate(file => app.signAppProposal(file, { name: file.definition.name }), winner), /change/);
  await a.close();
  await b.close();
  const reopened = await tab();
  assert.equal(await publisher(reopened), first);
  const next = await publish(reopened, { ...winner.definition, ...edits, version: 2 });
  assert.equal(next.publisher, first);
  await assert.rejects(publish(reopened, winner.definition), /newer version/);
  console.log("Portable app signing, publisher isolation, reload, and two-tab release checks passed.");
} finally {
  try {
    await context?.close();
  } finally {
    await owned.close();
  }
}
