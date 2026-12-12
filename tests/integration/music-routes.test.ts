// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";

it("resolves text scores, signed scores, the guide and history transfer to their own documents", async () => {
  const origin = "https://vapor.town";
  const requested: string[] = [];
  const env: WorkerEnv = {
    ASSETS: {
      async fetch(input) {
        const url = String(input);
        requested.push(url);
        return new Response("document " + url, { headers: { "content-type": "text/html" } });
      },
    },
  };
  for (const [route, asset] of [
    ["/music?seed=2", "/music/"],
    ["/music/", "/music/"],
    // A text score is the whole path, slashes and all, and opens the player.
    ["/music/v19.Glass-Hours/tempo=122/key=D.dor/pad:warm/A=chords:i9,IV9;pad:x", "/music/"],
    ["/music/v19.Hi/keys:piano/A=chords:C;keys:x/", "/music/"],
    ["/music/v20.Later", "/music/"],
    // Signed scores from editions 1 to 18 open the desk they were made on.
    ["/music/v1.payload.digest", "/music/legacy/"],
    ["/music/v15.payload.digest", "/music/legacy/"],
    ["/music/v18.payload.digest", "/music/legacy/"],
    ["/music/invalid", "/music/legacy/"],
    ["/music/legacy", "/music/legacy/"],
    ["/music/docs", "/music/docs/"],
    ["/music/docs/", "/music/docs/"],
    ["/music/piano-roll", "/music/piano-roll/"],
    ["/music/piano-roll/", "/music/piano-roll/"],
    ["/music/piano-roll.md", "/music/piano-roll.md"],
    ["/music/midi-editor", "/music/midi-editor/"],
    ["/music/synth", "/music/synth/"],
    ["/music/chord-generator", "/music/chord-generator/"],
    ["/music/skill.md", "/music/skill.md"],
    ["/music/transfer", "/music/transfer/"],
    ["/music/transfer/", "/music/transfer/"],
  ]) {
    const page = await worker.fetch(new Request(origin + route), env);
    assert.equal(page.status, 200);
    assert.equal(await page.text(), "document " + origin + asset);
    assert.equal(page.headers.get("content-type"), route.endsWith(".md") ? "text/markdown; charset=utf-8" : "text/html");
    if (asset === "/music/transfer/") {
      assert.equal(page.headers.get("cache-control"), "no-cache, no-transform");
      assert.equal(page.headers.get("content-security-policy"), "script-src 'self'; connect-src 'none'; form-action 'none'");
    } else {
      assert.equal(page.headers.get("cache-control"), "no-cache");
    }
    // Only the front door, dedicated studio modes, and guides are indexed.
    const indexed = [
      "/music?seed=2",
      "/music/",
      "/music/docs",
      "/music/docs/",
      "/music/piano-roll",
      "/music/piano-roll/",
      "/music/piano-roll.md",
      "/music/midi-editor",
      "/music/synth",
      "/music/chord-generator",
      "/music/skill.md",
    ].includes(route);
    if (route.endsWith(".md")) {
      // An agent on any site may fetch Markdown music guides and skills.
      assert.equal(page.headers.get("access-control-allow-origin"), "*");
    }
    assert.equal(page.headers.get("x-robots-tag"), indexed ? null : "noindex", route);
  }
  const negotiatedStudio = await worker.fetch(
    new Request(origin + "/music/midi-editor", {
      headers: { accept: "text/markdown, text/html;q=0.5" },
    }),
    env,
  );
  assert.equal(negotiatedStudio.status, 200);
  assert.equal(await negotiatedStudio.text(), "document " + origin + "/music/midi-editor.md");
  assert.match(negotiatedStudio.headers.get("content-type") ?? "", /text\/markdown/);
  assert.equal(negotiatedStudio.headers.get("vary"), "Accept");
  const head = await worker.fetch(new Request(origin + "/music", { method: "HEAD" }), env);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const hits = requested.length;
  assert.equal((await worker.fetch(new Request(origin + "/music/a/b"), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + "/music/v18.payload/extra"), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + "/music/docs/more"), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + "/music", { method: "POST" }), env)).status, 405);
  assert.deepEqual(requested.slice(hits), [origin + "/404/", origin + "/404/", origin + "/404/"]);
});

it("tells agents where the music skill is", async () => {
  const page = await worker.fetch(new Request("https://vapor.town/llms.txt"), {});
  assert.equal(page.status, 200);
  const text = await page.text();
  assert.match(text, /\n## Music\n\n- \[Vapor Music skill\]\(https:\/\/vapor\.town\/music\/skill\.md\)/);
  assert.match(text, /https:\/\/vapor\.town\/music\/docs/);
  assert.match(text, /https:\/\/vapor\.town\/music\/piano-roll\.md/);
  assert.match(text, /https:\/\/vapor\.town\/music\/midi-editor\.md/);
  const map = await (await worker.fetch(new Request("https://vapor.town/sitemap.xml"), {})).text();
  assert.match(map, /<loc>https:\/\/vapor\.town\/music\/docs<\/loc>/);
  assert.match(map, /<loc>https:\/\/vapor\.town\/music\/piano-roll<\/loc>/);
  assert.match(map, /<loc>https:\/\/vapor\.town\/music\/midi-editor<\/loc>/);
  assert.match(map, /<loc>https:\/\/vapor\.town\/music\/synth<\/loc>/);
  assert.match(map, /<loc>https:\/\/vapor\.town\/music\/chord-generator<\/loc>/);
});

it("serves only the packaged guide at its content-addressed music URLs", async () => {
  const root = "/music-assets/2.8.0-0123456789abcdef/";
  const body = "[Listen](https://vapor.town/music/v19.First)";
  const seen: string[] = [];
  const env: WorkerEnv = {
    ASSETS: {
      async fetch(input) {
        seen.push(new URL(String(input)).pathname);
        return new Response(body);
      },
    },
  };
  for (const host of ["vapor.town", "vaportown.co"]) {
    for (const file of ["docs/language", "docs/composing", "docs/vocals", "docs/stems", "docs/reference", "docs/dj", "skill/SKILL", "THIRD_PARTY"]) {
      const path = root + file + ".md";
      for (const method of ["GET", "HEAD"]) {
        const response = await worker.fetch(new Request("https://" + host + path, { method }), env);
        assert.equal(response.status, 200, path);
        assert.equal(seen.at(-1), path);
        assert.match(response.headers.get("content-type") ?? "", /^text\/markdown/);
        assert.match(response.headers.get("cache-control") ?? "", /immutable/);
        assert.equal(await response.text(), method === "GET" ? body : "");
      }
    }
  }
  seen.length = 0;
  for (const path of [root + "private.md", root + "docs/drafts.md", "/music-assets/dev/docs/language.md", "/docs/vocals.md"]) {
    assert.equal((await worker.fetch(new Request("https://vapor.town" + path), env)).status, 404, path);
  }
  assert.deepEqual(seen, []);
});
