#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseFragment } from "parse5";
import { verifyNews } from "./content-news.mjs";
import { verifyHealth } from "./deploy-health.mjs";
import { builtNews, deploymentNews, fingerprint, SITE } from "./indexnow.mjs";
import { mapLimit } from "./news-state.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");

// Derive every address from the validated receipt and the local build.
// A redirect or a link in the downloaded HTML cannot add a destination.
export function newsRequests(receipt, asset) {
  const { pages } = deploymentNews(receipt);
  assert.match(asset, /^assets\/news\.generated-[\w-]+\.json$/);
  const requests = [];
  function add(path, type, file = path, canonical) {
    requests.push({ path, type, file, canonical });
  }
  add("news.json", "application/json");
  add(asset, "application/json");
  add("news/rss.xml", "application/rss+xml");
  add("news/feed.xml", "application/rss+xml");
  add("sitemap.xml", "application/xml");
  for (const url of Object.keys(pages)) {
    const path = url.slice(SITE.length + 1);
    add(path, "text/html", path + "/index.html");
    add(path + ".md", "text/markdown", path + ".md", url);
    add(path, "text/markdown", path + ".md", url);
    add(path === "news" ? "og/vapor-news.png" : "og/news-" + path.slice(5) + ".png", "image/png");
  }
  return requests;
}

async function download(item, fetchImpl, signal) {
  const { path, type, canonical, file } = item;
  const response = await fetchImpl(SITE + "/" + path, {
    method: "GET", redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    headers: { accept: type, "user-agent": "VaporNewsPublicationCheck/1.0" },
  });
  const header = name => response.headers.get(name) ?? "";
  assert.equal(response.status, 200, "HTTP " + response.status);
  assert.equal(header("content-type").split(";")[0].trim().toLowerCase(), type, "Unexpected content type");
  if (type === "text/html") assert.doesNotMatch(header("x-robots-tag"), /\b(?:noindex|none)\b/i);
  if (canonical) assert.equal(header("link"), "<" + canonical + '>; rel="canonical"', "Wrong Markdown canonical");
  if (file !== path) assert.match(header("vary"), /(?:^|,)\s*accept\s*(?:,|$)/i);
  if (path === "sitemap.xml") assert.match(header("cache-control"), /\bno-cache\b/i);
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    assert.ok(size <= 16 * 1024 * 1024, "Response exceeds 16 MiB");
    parts.push(part);
  }
  return Buffer.concat(parts);
}

// An HTML request can add one Cloudflare analytics tag at the edge.
// Preserve every byte of the page, including its scripts and link destinations.
function matchesPage(data, expected) {
  if (data.equals(expected)) return true;
  const extra = data.length - expected.length;
  const at = expected.lastIndexOf("</body>");
  if (extra <= 0 || extra > 4096 || at < 0 ||
      !data.subarray(0, at).equals(expected.subarray(0, at)) ||
      !data.subarray(at + extra).equals(expected.subarray(at))) return false;
  const added = data.subarray(at, at + extra).toString("utf8").trim();
  if (!added.startsWith("<script ") || !added.endsWith("</script>")) return false;
  let invalid = false;
  const { childNodes } = parseFragment(added, { onParseError: () => { invalid = true; } });
  const [tag] = childNodes;
  if (invalid || childNodes.length !== 1 || tag.tagName !== "script" || tag.childNodes.length) return false;
  const attrs = Object.fromEntries(tag.attrs.map(a => [a.name, a.value]));
  return tag.attrs.length === 5 && attrs.type === "module" && attrs.crossorigin === "anonymous" &&
    /^https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\/[a-zA-Z0-9]+$/.test(attrs.src) &&
    /^sha512-[A-Za-z0-9+/]{86}==$/.test(attrs.integrity) && Boolean(attrs["data-cf-beacon"]);
}

// Only a complete read bracketed by the same healthy revision can succeed.
export async function readDeployment(receipt, { asset, built, read, fetchImpl = fetch }) {
  const news = deploymentNews(receipt);
  assert.deepEqual(built, news, "The built News edition differs from the production receipt");
  const requests = newsRequests(receipt, asset);
  const health = () => verifyHealth(SITE, receipt.sourceSha, { fetchImpl, maxAttempts: 1 });
  await health();
  const live = new Map();
  const stop = new AbortController();
  async function check(item) {
    if (stop.signal.aborted) return;
    const { path, type, file } = item;
    try {
      const data = await download(item, fetchImpl, stop.signal);
      if (file === "news.json") assert.equal(hash(data), news.archiveSha256, "Archive differs from receipt");
      if (type === "text/html") {
        assert.equal(fingerprint(data.toString("utf8")), news.pages[SITE + "/" + path], "Page differs from receipt");
        assert.ok(matchesPage(data, read(file)), "HTML differs from the local build");
      } else {
        assert.ok(data.equals(read(file)), "File differs from the local build");
      }
      // The two Markdown representations must each equal the built copy.
      if (!item.canonical || file === path) live.set(file, data);
      return { path, type, sha256: hash(data) };
    } catch (error) {
      stop.abort(new Error("/" + path + " (" + type + ") " + error.message));
    }
  }
  // Confirm the public archive before requesting any story by name.
  const [archive, ...rest] = requests;
  const first = await check(archive);
  stop.signal.throwIfAborted();
  const records = [first, ...await mapLimit(rest, 4, check)];
  stop.signal.throwIfAborted();
  await health();
  return { live, records };
}

export async function verifyLiveNews(receipt, { root = process.cwd(), fetchImpl = fetch } = {}) {
  const build = join(root, "apps/web/dist/client");
  const asset = verifyNews(root, build);
  const { live, records } = await readDeployment(receipt, {
    asset, built: await builtNews(build), read: name => readFileSync(join(build, name)), fetchImpl,
  });
  verifyNews(root, build, name => live.get(name));
  return { sourceSha: receipt.sourceSha, pages: Object.keys(receipt.news.pages).length, records };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error("Run npm run news:verify-live -- /path/to/deploy.json");
    const receipt = JSON.parse(readFileSync(process.argv[2], "utf8"));
    const result = await verifyLiveNews(receipt);
    console.log(JSON.stringify({ verifiedAt: new Date().toISOString(), ...result }, null, 2));
  } catch (error) {
    console.error("News publication unverified. " + error.message);
    process.exitCode = 1;
  }
}
