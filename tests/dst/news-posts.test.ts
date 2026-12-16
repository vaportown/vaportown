// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { publicPost, searchPosts } from "../../scripts/news-posts.mjs";

const nowMs = Date.parse("2026-12-15T23:45:00Z");
const diversity = JSON.parse(readFileSync("news/config.json", "utf8")).diversity;
const story = { id: "local", originals: [{ title: "Meet River compiler for Linux", publisher: "Studio",
  url: "https://studio.example/release" }] };
const id = (n: number) => String((BigInt(nowMs - 60_000 - 1288834974657) << 22n) + BigInt(n));
const link = (n: number, user = "studio") => "https://x.com/" + user + "/status/" + id(n);

function card(n: number, who: string, words = "River compiler for Linux") {
  return { type: "rich", provider_name: "X", author_url: "https://x.com/" + who, author_name: who,
    url: link(n, who), html: '<blockquote><p lang="en">' + words + '</p> Author <a href="' + link(n, who) +
      '?ref_src=old">December 15, 2026</a></blockquote>' };
}
function home(n: number, words: string, xLikes = 50) {
  return { id: "x:" + id(n), channel: "x-feed", title: "private words about River", summaryText: words,
    discussionUrl: link(n, "privateHandle"), url: link(n, "privateHandle"), authorHandle: "privateHandle",
    publishedAt: new Date(nowMs - 60_000).toISOString(), metrics: { xLikes } };
}

it("ranks in context, checks public words and discloses neither a timeline nor a widget", async () => {
  const feed = [
    home(1, "River private phrase", 8000), home(2, "River compiler private phrase"),
    home(3, "River compiler for Linux"), home(4, "compiler for Linux", 9000000),
    { ...home(5, "River"), author: { protected: true } }, { ...home(6, "River"), isProtected: true },
    { ...home(7, "River"), promoted: true }, { ...home(8, "River"), discussionUrl: link(9) },
    home(10, "River compiler for Linux", 1000), { ...home(11, "River"), id: "x:1", discussionUrl: "https://x.com/x/status/1" },
  ];
  const requests: string[] = [];
  const cards = new Map([
    [id(1), card(1, "commenter", "River")], [id(2), card(2, "builder")],
    [id(3), card(3, "quoted", "An unrelated post")], [id(10), card(10, "second")],
    [id(20), card(20, "studio", "River compiler for Linux pic.twitter.com/fixture")],
    [id(21), card(21, "studio")],
  ]);
  const getText = async (url: string) => {
    requests.push(url);
    const u = new URL(url);
    if (url === story.originals[0]!.url) return { text: '<a href="' + link(20, "wrong") + '?s=20">demo</a>' };
    if (u.hostname === "hn.algolia.com") {
      return { text: JSON.stringify({ hits: [{ url: link(20) }, { url: link(21).replace("x.com", "twitter.com") }] }) };
    }
    const key = u.searchParams.get("url")?.split("/").pop();
    return { text: JSON.stringify(cards.get(key!)) };
  };
  const result = await searchPosts([story], { feed, diversity, feeds: [], nowMs, getText });
  const row = result.items[0];
  assert.equal(row.local, 4);
  assert.equal(row.checked, 6);
  assert.equal(row.unavailable, 0);
  assert.deepEqual(row.posts.map(p => p.url), [link(20), link(10, "second"), link(2, "builder")]);
  assert.equal(requests.length, 8);
  assert.ok(requests.includes(story.originals[0]!.url));
  assert.equal(new URL(requests.find(s => s.includes("algolia"))!).searchParams.get("query"), "River");
  const checks = requests.map(url => new URL(url)).filter(u => u.hostname === "publish.x.com");
  assert.equal(checks.length, 6);
  for (const u of checks) {
    assert.match(u.searchParams.get("url")!, /^https:\/\/x\.com\/i\/status\/\d+$/);
    assert.equal(u.searchParams.get("omit_script"), "true");
    assert.equal(u.searchParams.get("dnt"), "true");
  }
  assert.doesNotMatch(JSON.stringify({ requests, result }), /private|pic\.twitter|blockquote|compiler|metrics|wrong/i);
});

it("an unavailable index or withdrawn post cannot promote a private copy", async () => {
  const getText = async (url: string) => {
    if (url.includes("publish.x.com")) throw Error("404");
    if (url.includes("algolia")) return { text: "not JSON" };
    throw Error("offline");
  };
  const feeds = [{ name: "Examples", terms: ["River"], url: "https://journal.example/news" }];
  const result = await searchPosts([story], { feed: [home(1, "River compiler")], diversity, feeds, nowMs, getText });
  assert.deepEqual(result.unavailableFeeds, ["Examples"]);
  assert.deepEqual(result.items[0], { id: story.id, subject: "River", local: 1, found: 1, checked: 1,
    failed: 2, unavailable: 1, posts: [] });
});

it("requires a matching public origin, permalink, byline and date for the exact post", async () => {
  const ok = card(1, "studio");
  for (const fields of [{ provider_name: "Other" }, { author_name: "" }, { author_url: "https://x.com/other" },
    card(2, "studio"), { html: ok.html.replace("December 15", "December 14") }, { html: card(2, "studio").html },
    { html: "<iframe>Another post</iframe>" }]) {
    assert.equal(await publicPost(id(1), async () => ({ text: JSON.stringify({ ...ok, ...fields }) })), null);
  }
  assert.equal(await publicPost(id(1), async () => ({ finalUrl: "https://untrusted.example", text: JSON.stringify(ok) })), null);
  assert.equal(await publicPost("1", () => assert.fail("Invalid ID reached the provider")), null);
});

it("finds relevant public demos without a home capture and caps the number of checks", async () => {
  const feeds = [{ name: "Journal", terms: ["River"], url: "https://journal.example/news" }];
  let checked = 0;
  const getText = async (url: string) => {
    if (url === feeds[0]!.url) return { text: "<rss><channel><item><title>River compiler</title>" +
      "<link>https://journal.example/report</link><pubDate>Tue, 15 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>" };
    if (url === "https://journal.example/report") return { text: '<a href="' + link(44) + '">Example</a>' };
    if (url === story.originals[0]!.url) return { text: "" };
    if (url.includes("algolia")) return { text: JSON.stringify({ hits: Array.from({ length: 100 }, (_, n) => ({ url: link(n) })) }) };
    checked++;
    const found = new URL(url).searchParams.get("url");
    if (found?.endsWith(id(44))) return { text: JSON.stringify(card(44, "studio")) };
    throw Error("unavailable");
  };
  const result = await searchPosts([story], { feed: [], diversity, feeds, nowMs, getText });
  assert.equal(checked, 12);
  assert.equal(result.items[0].local, 0);
  assert.deepEqual(result.items[0].posts, [{ url: link(44), publishedAt: "2026-12-15", author: "studio" }]);
});
