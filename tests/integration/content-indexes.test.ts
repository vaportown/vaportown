// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import worker, { type AssetsBinding } from "../../apps/web/src/worker.ts";

it("serves the reviewed index bytes at the canonical host and mirror, and rewrites preview links", async () => {
  const canonical = "https://vapor.town";
  const mirror = "https://vaportown.co";
  const preview = "https://preview.example";
  for (const path of ["/llms.txt", "/llms-full.txt"]) {
    const document = `# VAPOR.TOWN\r\n\r\n[Guide · ⌘O](${canonical}/app.md)\r\n[Tools](${canonical}/developers.md)\r\n`;
    for (const origin of [canonical, mirror, preview]) {
      for (const method of ["GET", "HEAD"]) {
        let count = 0;
        const assets: AssetsBinding = {
          async fetch(input, init) {
            count++;
            const req = new Request(input, init);
            assert.equal(req.url, origin + path);
            assert.equal(req.method, method);
            return new Response(method === "HEAD" ? null : document);
          },
        };
        const response = await worker.fetch(new Request(origin + path + "?ref=example", { method }), { ASSETS: assets });
        assert.equal(count, 1);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
        assert.equal(response.headers.get("content-signal"), "search=yes, ai-input=yes, ai-train=yes");
        assert.equal(response.headers.get("cache-control"), "public, max-age=300");
        assert.equal(response.headers.get("access-control-allow-origin"), path === "/llms-full.txt" ? "*" : null);
        assert.equal(response.headers.get("link"), origin === mirror ? `<${canonical}${path}>; rel="canonical"` : null);
        const expected = origin === preview ? document.replaceAll(canonical, preview) : document;
        assert.deepEqual(new Uint8Array(await response.arrayBuffer()), new TextEncoder().encode(method === "HEAD" ? "" : expected));
      }
    }
  }
});

it("limits the navigation fallback to a Worker without an asset binding", async () => {
  for (const method of ["GET", "HEAD"]) {
    const request = new Request("https://vapor.town/llms.txt", { method });
    const fallback = await worker.fetch(request, {});
    assert.equal(fallback.status, 200);
    if (method === "GET") {
      const text = await fallback.text();
      assert.ok(text.includes("https://vapor.town/vocab/skill.md"));
      assert.ok(text.includes("https://vapor.town/cumulus.md"));
      assert.ok(text.includes("https://vapor.town/vapor-spec.md"));
    } else assert.equal(await fallback.text(), "");
    const full = await worker.fetch(new Request("https://vapor.town/llms-full.txt", { method }), {});
    assert.equal(full.status, 503);
    if (method === "HEAD") assert.equal(await full.text(), "");
    for (const status of [404, 503]) {
      const unavailable = await worker.fetch(request, {
        ASSETS: { async fetch() { return new Response(null, { status }); } },
      });
      assert.equal(unavailable.status, status);
      if (method === "HEAD") assert.equal(await unavailable.text(), "");
    }
  }
});
