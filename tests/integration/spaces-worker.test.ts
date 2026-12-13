// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";
import { origin, session, spacesWorker } from "../support/spaces-worker.ts";

// spec[verify shared-space.access]
// spec[verify shared-space.membership]
it("requires a browser session, activation, and exact origin before touching shared records", async t => {
  const { db, env, signIn } = spacesWorker();
  t.after(() => db.close());
  signIn("river");
  const cookie = "vt_session=" + session("river");
  const call = (init: RequestInit = {}, change: Partial<WorkerEnv> = {}, site = origin) =>
    worker.fetch(new Request(site + "/api/spaces", init), { ...env, ...change });
  const get = { headers: { cookie } };
  const { SPACES_ENABLED: _, ...off } = env;
  const disabled = await worker.fetch(new Request(origin + "/api/spaces", get), off);
  assert.equal(disabled.status, 404);
  assert.equal((await call(get, { AUTH_MODE: "dev" })).status, 404);
  assert.equal((await call(get, {}, "https://other.test")).status, 404);
  assert.equal((await call()).status, 401);
  assert.equal((await call({ headers: { cookie, authorization: "Bearer example" } })).status, 403);
  const index = await call(get);
  assert.equal(index.status, 200);
  assert.match(index.headers.get("cache-control")!, /no-store/);
  const { code } = await index.json() as { code: string };
  const headers = { origin, cookie, "content-type": "application/json" };
  const post = { method: "POST", body: JSON.stringify({ code, requestId: crypto.randomUUID(), action: "create", name: "Workshop", label: "R" }) };
  for (const h of [
    { ...headers, origin: "https://other.test" }, { ...headers, origin: "null" }, { ...headers, authorization: "Bearer example" },
    { ...headers, "content-type": "text/plain" }, { cookie }, { ...headers, origin: "" },
  ]) assert.equal((await call({ ...post, headers: h })).status, 403);
  assert.equal((await call({ ...post, headers })).status, 200);
  assert.equal((await call({ ...post, headers }, { AUTH_MODE: "dev" }, "http://127.0.0.1:3131")).status, 403);
  const client = { headers: { "cf-connecting-ip": "2001:db8::1" } };
  for (let i = 0; i < 180; i++) assert.equal((await call(client)).status, 401);
  assert.equal((await call({ headers: { "cf-connecting-ip": "2001:db8::2" } })).status, 429);
  db.exec("UPDATE sessions SET revoked_at_ms = 1");
  assert.equal((await call(get)).status, 401);
});

// spec[verify shared-space.access]
// spec[verify shared-space.post.preview]
it("rechecks sign-in and preview time after the final request byte arrives", async t => {
  const { db, env, signIn } = spacesWorker();
  t.after(() => db.close());
  signIn("brook");
  const cookie = "vt_session=" + session("brook");
  let now = env.__clock!.nowMs();
  const call = (init: RequestInit) => worker.fetch(new Request(origin + "/api/spaces", init),
    { ...env, __clock: { nowMs: () => now } });
  const headers = { cookie, origin, "content-type": "application/json" };
  const { code } = await (await call({ headers })).json() as { code: string };
  const body = (fields: object) => JSON.stringify({ code, requestId: crypto.randomUUID(), ...fields });
  const created = await call({ method: "POST", headers, body: body({ action: "create", name: "Notes", label: "B" }) });
  const { spaceId } = await created.json() as { spaceId: string };
  const page = await call({ headers: { cookie, "X-Vapor-Space": spaceId, "X-Vapor-Space-Reader": code } });
  const { generation, audience } = await page.json() as { generation: string; audience: number };
  function postDuring(change: () => void) {
    const raw = body({ action: "add", spaceId, generation, audience, reviewedAtMs: now,
      fields: { title: "Draft", note: "", url: "", date: "", tag: "" } });
    const stream = new ReadableStream({
      pull(controller) {
        change();
        controller.enqueue(new TextEncoder().encode(raw));
        controller.close();
      },
    }, { highWaterMark: 0 });
    const init = { headers, method: "POST", body: stream, duplex: "half" };
    return call(init);
  }
  assert.equal((await postDuring(() => { now += 11 * 60_000; })).status, 409);
  assert.equal((await postDuring(() => db.exec("UPDATE sessions SET revoked_at_ms = 1"))).status, 401);
  assert.equal(db.prepare("SELECT count(*) AS n FROM space_items").get()!.n, 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM space_requests").get()!.n, 1);
});

// spec[verify shared-space.separate]
it("serves an isolated no-referrer document and never sends record addresses to analytics", async () => {
  for (const path of ["/spaces", "/spaces/index.html"]) {
    const res = await worker.fetch(new Request(origin + path), {});
    assert.equal(res.headers.get("location"), origin + "/spaces/");
  }
  const page = await worker.fetch(new Request(origin + "/spaces/"), {
    ASSETS: { async fetch(url) {
      assert.equal(String(url), origin + "/spaces/");
      return new Response("Spaces");
    } },
  });
  assert.equal(await page.text(), "Spaces");
  assert.match(page.headers.get("content-security-policy")!, /frame-ancestors 'none'/);
  assert.equal(page.headers.get("referrer-policy"), "no-referrer");
  assert.equal(page.headers.get("cache-control"), "no-store");
});
