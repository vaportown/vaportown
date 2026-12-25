// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import worker from "../../apps/web/src/worker.ts";

const origin = "https://spaces.test";

// spec[verify shared-space.separate+2]
it("does not expose a Spaces API, even with a stale activation setting or session", async () => {
  const headers = { origin, cookie: "vt_session=sample", "content-type": "application/json" };
  for (const site of [origin, "http://127.0.0.1:3131"]) {
    const env = { AUTH_MODE: site === origin ? "live" : "dev", APP_ORIGIN: site, SPACES_ENABLED: "1" };
    for (const method of ["GET", "POST"]) {
      const response = await worker.fetch(new Request(site + "/api/spaces", {
        method, headers, ...(method === "POST" && { body: "{}" }),
      }), env);
      assert.equal(response.status, 404);
      assert.equal(response.headers.get("set-cookie"), null);
    }
  }
});

// spec[verify shared-space.separate+2]
it("serves an isolated no-referrer document and prevents uploads from the recovery page", async () => {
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
  assert.match(page.headers.get("content-security-policy")!, /connect-src 'none'/);
  assert.equal(page.headers.get("referrer-policy"), "no-referrer");
  assert.equal(page.headers.get("cache-control"), "no-store, no-transform");
});
