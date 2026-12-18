// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Loaded only in the disposable CLI process. Keep the real URL checks,
// parsers, ranking, model command, and private state across restarts.
import { appendFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { mock } from "node:test";
export { publicPage } from "../../scripts/news-http.mjs";

const state = process.env.VAPOR_NEWS_STATE_DIR;
if (!state || state !== process.env.HOME || state !== process.env.PATH) throw new Error("Use an isolated test home.");
mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-06-10T23:45:00Z") });
const time = n => new Date(n * 60_000).toISOString().slice(11, 23);
const title = "River compiler fixes broken Linux builds";
const source = "The River compiler can build Linux modules on a Mac.";

export async function fetchBoundedText(href) {
  const url = new URL(href);
  appendFileSync(join(state, "reads"), url.hostname + "\n");
  let text = "<rss/>";
  switch (url.hostname) {
    case "feeds.transistor.fm":
      text = '<rss><item><title>Developer releases</title><guid>river</guid><pubDate>2026-06-10T22:00:00Z</pubDate>' +
        '<link>https://share.transistor.fm/s/test</link><itunes:duration>8700</itunes:duration>' +
        '<podcast:transcript type="text/vtt" url="https://share.transistor.fm/show.vtt"/></item></rss>';
      break;
    case "share.transistor.fm":
      text = "WEBVTT\n\n" + Array.from({ length: 145 }, (_, i) =>
        time(i) + " --> " + time(i + 1) + "\nRiver released a compiler fix for Linux item " + i).join("\n\n");
      break;
    case "www.youtube.com": text = "<feed/>"; break;
    case "www.bing.com":
      text = "<rss><channel><item><title>" + title + "</title>" +
        "<link>https://river.example/release/compiler-fix</link></item></channel></rss>";
      break;
    case "hn.algolia.com": text = '{"hits":[]}'; break;
    case "river.example": text = "<title>" + title + "</title><article>" + (source + " ").repeat(15) + "</article>";
  }
  return { text, finalUrl: url.href };
}

export function fetchBytes() { throw new Error("No downloads in the offline test."); }
export function querySearchConsoleSnapshot() {
  if (process.env.INTERRUPT) process.exit(73);
  return {};
}
export function buildPrivateSeoBrief() { return { brief: {} }; }
export function checkAhrefsApiHeadroom() { return { available: true }; }

registerHooks({
  resolve(specifier, context, next) {
    if (["./news-http.mjs", "./news-seo.mjs"].includes(specifier)) return { url: import.meta.url, shortCircuit: true };
    return next(specifier, context);
  },
});
