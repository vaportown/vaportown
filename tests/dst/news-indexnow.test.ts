// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { ENDPOINT, fingerprint, INDEXNOW_KEY, KEY_LOCATION, run, SITE } from "../../scripts/indexnow.mjs";
import { parseSeeds } from "../support/dst-seeds.ts";

const hub = SITE + "/news";
const old = hub + "/old";
const fresh = hub + "/fresh";
const archive = JSON.stringify({ topics: [{ slug: "old" }, { slug: "fresh" }] });
const sha = "f".repeat(40);
const receipt = {
  kind: "vaportown-deploy-receipt", appOrigin: SITE, status: "ok", sourceSha: sha,
  health: { url: SITE + "/api/health", status: 200, service: "vaportown", commitSha: sha,
    authMode: "live", emailBindingReady: true },
  news: { archiveSha256: createHash("sha256").update(archive).digest("hex"),
    pages: { [hub]: fingerprint("Hub"), [old]: fingerprint("Corrected"), [fresh]: fingerprint("New") } },
};

async function fixture(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "news-indexnow-"));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const file = join(dir, "deploy.json");
  const state = join(dir, "state.json");
  const previous = JSON.stringify({ [hub]: fingerprint("Hub"), [old]: fingerprint("Before") });
  await writeFile(file, JSON.stringify(receipt));
  await writeFile(state, previous);
  return { file, state, previous, args: ["--deploy-receipt", file, "--state", state] };
}

it("waits for the deployed archive, each correction and a new story before sending one batch", async t => {
  for (const seed of parseSeeds(12)) {
    const { state, previous, args } = await fixture(t);
    const stale = new Map([[hub + ".json", seed % 3], [old, (seed >> 1) % 2], [fresh, 1]]);
    const posted: string[][] = [];
    let pauses = 0;
    const fetcher = async (url: string, init?: RequestInit) => {
      assert.equal(await readFile(state, "utf8"), previous);
      // The sitemap itself may predate the News section.
      if (url === SITE + "/sitemap.xml") return new Response("<url><loc>" + hub + ".md</loc></url>");
      if ((stale.get(url) ?? 0) > 0) {
        stale.set(url, stale.get(url)! - 1);
        if (url === hub + ".json") return Response.json({ topics: [{ slug: "old" }] });
        if (url === old) return new Response("Before");
        if (seed % 2) return new Response("Not found", { status: 404 });
        throw new Error("Connection interrupted");
      }
      if (url === hub + ".json") return new Response(archive);
      if (url === old) return new Response("Corrected");
      if (url === fresh) return new Response("New");
      if (url === hub) return new Response("Hub");
      if (url === KEY_LOCATION) return new Response(INDEXNOW_KEY);
      assert.equal(url, ENDPOINT);
      assert.equal(init?.method, "POST");
      assert.ok([...stale.values()].every(n => !n));
      posted.push(JSON.parse(String(init.body)).urlList);
      return new Response("", { status: 202 });
    };
    const pause = async (ms: number) => {
      assert.ok(ms > 0 && ms <= 30_000);
      assert.ok(++pauses <= 6);
      assert.equal(posted.length, 0);
      assert.equal(await readFile(state, "utf8"), previous);
    };
    assert.equal(await run(args, fetcher, () => {}, pause), 0);
    assert.deepEqual(posted, [[old, fresh]]);
    assert.deepEqual(JSON.parse(await readFile(state, "utf8")), receipt.news.pages);
  }
});

it("preserves the accepted state if the live archive or one story never matches the deployment", async t => {
  for (const stuck of [hub + ".json", old, fresh]) {
    const { args, previous, state } = await fixture(t);
    const attempts = new Map<string, number>();
    let waited = 0;
    const fetcher = async (url: string) => {
      attempts.set(url, (attempts.get(url) ?? 0) + 1);
      if (url === SITE + "/sitemap.xml") return new Response("<url><loc>" + hub + "</loc></url>");
      if (url === stuck) return new Response(url === fresh ? "unavailable" : "stale", { status: url === fresh ? 503 : 200 });
      if (url === hub + ".json") return new Response(archive);
      if (url === hub) return new Response("Hub");
      if (url === old) return new Response("Corrected");
      throw new Error("Unexpected request");
    };
    const pause = async (ms: number) => { waited += ms; assert.ok(waited <= 90_000); };
    await assert.rejects(run(args, fetcher, () => {}, pause), /News/);
    assert.ok(waited > 0 && attempts.get(stuck)! > 1);
    assert.equal(attempts.has(ENDPOINT) || attempts.has(KEY_LOCATION), false);
    assert.equal(await readFile(state, "utf8"), previous);
  }
});

it("rejects a receipt that omits an article, even if its archive hash matches", async t => {
  const { args, file, state, previous } = await fixture(t);
  await writeFile(file, JSON.stringify({ ...receipt, news: { ...receipt.news, pages: { [hub]: fingerprint("Hub") } } }));
  const fetcher = async (url: string) => {
    if (url === SITE + "/sitemap.xml") return new Response("<url><loc>" + hub + "</loc></url>");
    assert.equal(url, hub + ".json");
    return new Response(archive);
  };
  await assert.rejects(run(args, fetcher, () => {}, async () => {}), /News/);
  assert.equal(await readFile(state, "utf8"), previous);
});
