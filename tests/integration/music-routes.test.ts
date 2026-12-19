// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "node:test";
import { demoCatalog } from "../../apps/web/music/demos.mjs";
import { featuredCompositions } from "../../apps/web/music/featured.mjs";
import issued from "../../apps/web/src/data/music-demos.json";
import { MUSIC_STUDIO_SLUGS } from "../../apps/web/src/music-route.ts";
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
    ["/music", "/music/"],
    ["/music?utm_source=studio", "/music/"],
    ["/music/play", "/music/play/"],
    ["/music/play/", "/music/play/"],
    ["/music/embed", "/music/embed/"],
    ["/music/embed/", "/music/embed/"],
    ["/music?seed=2", "/music/play/"],
    ["/music/?prompt=slow%20jazz", "/music/play/"],
    ["/music?view=3d", "/music/play/"],
    ["/music?mix=electro", "/music/play/"],
    ["/music?auto=extend", "/music/play/"],
    ["/music?smart=1", "/music/play/"],
    ["/music/", "/music/"],
    // A text score is the whole path, slashes and all, and opens the player.
    ["/music/v19.Glass-Hours/tempo=122/key=D.dor/pad:warm/A=chords:i9,IV9;pad:x", "/music/play/"],
    ["/music/v19.Hi/keys:piano/A=chords:C;keys:x/", "/music/play/"],
    ["/music/v20.Later", "/music/play/"],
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
    if (asset === "/music/embed/") {
      assert.equal(page.headers.get("cache-control"), "no-cache, no-transform");
      assert.equal(page.headers.get("referrer-policy"), "no-referrer");
      const policy = page.headers.get("content-security-policy");
      assert.match(policy ?? "", /default-src 'none'; script-src 'self';/);
      assert.match(policy ?? "", /worker-src 'self';/);
      assert.doesNotMatch(policy ?? "", /connect-src|unsafe-eval/);
    } else if (asset === "/music/transfer/") {
      assert.equal(page.headers.get("cache-control"), "no-cache, no-transform");
      assert.equal(page.headers.get("content-security-policy"), "script-src 'self'; connect-src 'none'; form-action 'none'");
    } else if (asset === "/music/play/" || asset === "/music/legacy/") {
      // Short scores live in the path, long scores in the fragment, and prompts in the query.
      assert.equal(page.headers.get("cache-control"), "no-cache, no-transform", route);
      assert.equal(page.headers.get("referrer-policy"), "no-referrer", route);
      const head = await worker.fetch(new Request(origin + route, { method: "HEAD" }), env);
      assert.equal(head.status, 200, route);
      assert.equal(head.body, null, route);
      assert.equal(head.headers.get("cache-control"), page.headers.get("cache-control"), route);
      assert.equal(head.headers.get("referrer-policy"), page.headers.get("referrer-policy"), route);
    } else {
      assert.equal(page.headers.get("cache-control"), "no-cache");
    }
    // Only the front door, dedicated studio modes, and guides are indexed.
    const indexed = [
      "/music",
      "/music?utm_source=studio",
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

it("serves each lesson as HTML and Markdown without treating a score or an embed as a lesson", async () => {
  const origin = "https://vapor.town";
  const env: WorkerEnv = {
    ASSETS: { async fetch(url) { return new Response(new URL(String(url)).pathname); } },
  };
  const open = (path: string, accept = "text/markdown") =>
    worker.fetch(new Request(origin + path, { headers: { accept } }), env);
  for (const slug of MUSIC_STUDIO_SLUGS) {
    const path = "/music/" + slug;
    const html = await open(path, "text/html");
    assert.equal(await html.text(), path + "/");
    assert.equal(html.headers.get("vary"), "Accept");
    const negotiated = await open(path);
    const file = await open(path + ".md", "text/html");
    for (const page of [negotiated, file]) {
      assert.equal(await page.text(), path + ".md");
      assert.equal(page.headers.get("access-control-allow-origin"), "*");
      assert.equal(page.headers.get("x-robots-tag"), null);
    }
    assert.equal(negotiated.headers.get("vary"), "Accept");
  }
  for (const path of ["/music/embed", "/music/play", "/music/v19.private"]) {
    const page = await open(path);
    assert.equal(page.headers.get("x-robots-tag"), "noindex");
    assert.equal(page.headers.get("vary"), null);
  }
});

// spec[verify app.music.project]
it("resolves only published SHA-256 addresses to the corresponding playable score", async () => {
  const demos = await demoCatalog();
  const archived = demos.filter(row => row.archived).map(row => row.sha256);
  assert.equal(archived.length, 77);
  assert.deepEqual(archived.sort(), [...issued].sort());
  assert.equal(demos.length, 129);
  const compositions = await featuredCompositions();
  assert.equal(compositions.length, 3);
  const published = [...demos, ...compositions];
  const origin = "https://vapor.town";
  const env: WorkerEnv = {
    ASSETS: { async fetch(input) {
      const path = new URL(String(input)).pathname;
      const demo = published.find(d => path === "/music-assets/scores/" + d.sha256 + ".txt");
      if (path.startsWith("/music-assets/scores/") && !demo) return new Response(null, { status: 404 });
      return new Response(demo?.score ?? String(input));
    } },
  };
  for (const payload of ["v19.Other", "<html>fallback</html>", "https://invalid.test/"]) {
    const broken = { ASSETS: { async fetch() { return new Response(payload); } } };
    const invalid = await worker.fetch(new Request(origin + "/music/s/" + demos[0]!.sha256), broken);
    assert.equal(invalid.status, 404);
    assert.equal(invalid.headers.has("location"), false);
  }
  const hash = (score: string) => createHash("sha256").update(score, "utf8").digest("hex");
  assert.ok(demos.some(demo => demo.archived));
  assert.ok(demos.some(demo => !demo.archived));
  assert.equal(new Set(published.map(demo => demo.sha256)).size, published.length);
  for (const { sha256, score } of published) {
    assert.equal(hash(score), sha256);
    const path = origin + "/music/s/" + sha256;
    const destination = origin + (score.length + "/music/".length > 6144 ? "/music/play/?published=" + sha256 : "/music/" + score);
    for (const method of ["GET", "HEAD"]) {
      const response = await worker.fetch(new Request(path + "?prompt=private", { method }), env);
      assert.equal(response.status, 308);
      assert.equal(response.headers.get("location"), destination);
      assert.ok(destination.length < 6200);
    }
    const page = await worker.fetch(new Request(destination), env);
    assert.equal(await page.text(), origin + "/music/play/");
    const edited = hash(score.replace(/^v19\./, "v19.Edited-"));
    assert.notEqual(edited, sha256);
    for (const unknown of [edited, sha256.slice(1), sha256 + "/more"]) {
      assert.equal((await worker.fetch(new Request(origin + "/music/s/" + unknown), env)).status, 404);
    }
    assert.equal((await worker.fetch(new Request(path, { method: "POST" }), env)).status, 405);
  }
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
    for (const file of ["docs/language", "docs/composing", "docs/vocals", "docs/stems", "docs/reference", "docs/dj", "docs/media", "skill/SKILL", "THIRD_PARTY"]) {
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
