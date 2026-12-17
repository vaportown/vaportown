// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import fc from "fast-check";
import { canonicalizeNewsUrl, classifyCandidatePillar, clusterNewsCandidates, compileNewsDataset, isNewsDataset,
  newsCitationLabel, newsCitations, newsPostId, newsPostTime, renderNewsTopicMarkdown } from "@vaportown/domain";
import { candidateUrl, matchLinks, rssLinks } from "../../scripts/news-sources.mjs";
import { figuresForReview } from "../../scripts/news-draft.mjs";
import { checkCoverage, episodesFromFeed, parseCaptions, transcriptWindows } from "../../scripts/news-tbpn.mjs";
import { linkedArtifact } from "../../scripts/news-x-scan.mjs";

const config = JSON.parse(readFileSync("news/config.json", "utf8"));
const archive = JSON.parse(readFileSync("news/topics.json", "utf8"));
const { dataset } = compileNewsDataset(config, archive);

it("keeps adjacent post IDs distinct and rejects unreviewed fields in builds and browser data", () => {
  const lead = dataset.topics[0]!;
  const tick = Date.parse("2026-12-14T23:59:59.999Z");
  fc.assert(fc.property(fc.integer({ min: 0, max: 4194303 }), suffix => {
    const id = String((BigInt(tick - 1288834974657) << 22n) + BigInt(suffix));
    const post = { url: "https://x.com/example/status/" + id, author: "Reader",
      publishedAt: "2026-12-14", summary: "A reader shows an edit in a new sequence." };
    assert.equal(newsPostId(post.url), id);
    assert.equal(newsPostTime(id), tick);
    const data = { ...dataset, topics: [{ ...lead, post }] };
    assert.ok(isNewsDataset(data));
    assert.ok(renderNewsTopicMarkdown(data.topics[0]!).includes(post.url));
    for (const invalid of [null, { ...post, metrics: {} }, { ...post, html: "<script>" },
      { ...post, publishedAt: "2026-12-15" }, { ...post, author: "   " }, { ...post, summary: "[go](other)" },
      { ...post, summary: "A line\n# Heading" }, { ...post, summary: "<iframe>" },
      ...[post.url + "?s=20", post.url + "/photo/1", post.url.replace("x.com", "x.com.example.org"),
        post.url.replace("example/", "i/"), post.url.replace("https:", "http:"), "https://x.com/example/status/7",
        "https://x.com/home"].map(url => ({ ...post, url }))]) {
      const topics = [{ ...lead, post: invalid }];
      assert.equal(isNewsDataset({ ...dataset, topics }), false);
      assert.ok(compileNewsDataset(config, { ...archive, topics }).errors.some(e => e.includes(".post:")));
    }
  }), { numRuns: 12, examples: [[0], [1], [4194303]] });
});

it("shows nearby source wording for each figure without borrowing evidence from a different citation", () => {
  const originals = [
    { extract: "Operating cash flow was $6.4 billion. Free cash flow was negative $24.4 billion." },
    { extract: "Revenue grew 40%. The previous version was v1.4.2." },
  ];
  const topic = {
    title: "Cloud revenue grew 40%", dek: "Cash flow fell to negative $24.4 billion.",
    seoDescription: "An estimate of $4 billion", directAnswer: "Revenue grew 40%.", sourceIds: ["src-1"],
    sections: [{ heading: "Version v1.4.2", paragraphs: ["It grew by 40%."], sourceIds: ["src-2"] }],
    evidenceTable: { caption: "Quarterly results", headers: ["Item", "Amount"], rows: [["Operating", "$6.4 billion"]],
      sourceIds: ["src-1"] },
    faqs: [{ question: "How much?", answer: "They reported 40% growth.", sourceIds: ["src-2"] }],
    limits: "This excludes 12 other accounts.",
  };
  const checks = figuresForReview(topic, originals);
  assert.deepEqual(checks.map(row => row.number), ["40", "24.4", "4", "40", "1.4.2", "40", "6.4", "40", "12"]);
  assert.match(checks[1]!.passages[0]!.text, /Free cash flow was negative \$24\.4 billion/);
  assert.match(checks[1]!.draft, /Cash flow fell/);
  assert.equal(checks[0]!.passages[0]!.sourceId, "src-2");
  assert.deepEqual(checks.filter(row => !row.passages.length).map(row => row.field),
    ["seoDescription", "directAnswer", "limits"]);
  assert.match(checks[6]!.draft, /Operating.*Amount.*\$6\.4 billion/);
  assert.equal(checks[6]!.field, "evidenceTable.rows[0][1]");
});

it("keeps versions intact and shows table units without counting a row label again for each cell", () => {
  const topic = { title: "GPU results", dek: "", seoDescription: "", directAnswer: "", sections: [], faqs: [],
    limits: "", evidenceTable: { caption: "Measurements", headers: ["Machine", "Throughput (GB/s)", "Time (ms)"],
      rows: [["M4 with v2.31.0", "320", "31"]], sourceIds: ["src-1"] } };
  const checks = figuresForReview(topic, [{ extract: "M4 with v2.31.0 reached 320 GB/s." }]);
  assert.deepEqual(checks.map(row => row.number), ["4", "2.31.0", "320", "31"]);
  assert.match(checks[2]!.draft, /M4 with v2\.31\.0.*Throughput \(GB\/s\).*320/);
  assert.deepEqual(checks[3]!.passages, []);
});

it("matches grouped digits exactly and bounds repeated excerpts in a private draft", () => {
  fc.assert(fc.property(fc.integer({ min: 1000, max: 99999999 }), n => {
    const amount = n.toLocaleString("en-US");
    const [check] = figuresForReview({ title: amount + " files", dek: "", seoDescription: "",
      directAnswer: "", sections: [], faqs: [], limits: "" },
    [{ extract: ("Count " + n + " across all users. ").repeat(200) }, { extract: "Count " + n + "1" }]);
    assert.ok(check.passages.length > 0 && check.passages.length <= 2);
    assert.ok(check.passages.every(p => p.sourceId === "src-1" && p.text.includes(String(n)) && p.text.length < 240));
  }), { numRuns: 50 });
});

it("reads every timed caption, including the last and both sides of every window cut", () => {
  const time = (s: number) => new Date(s * 1000).toISOString().slice(11, 23);
  fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 60 }), { minLength: 1, maxLength: 100 }),
    fc.integer({ min: 100, max: 2500 }), (lengths, cap) => {
      let end = 0;
      const entries = lengths.map((duration, i) => {
        const start = end;
        end += duration;
        return i + "\n" + time(start) + " --> " + time(end) + " align:start\n<v Host>Story " + i + " &amp; details</v>";
      });
      const cues = parseCaptions("WEBVTT\n\n" + entries.join("\r\n\r\n"));
      assert.equal(checkCoverage(cues, end).length, lengths.length);
      const batches = transcriptWindows(cues, cap);
      assert.deepEqual([...new Set(batches.flat())], cues);
      assert.equal(batches.at(-1).at(-1).text, "Story " + (lengths.length - 1) + " & details");
      assert.throws(() => checkCoverage(cues, end + 120), /Incomplete/);
      assert.throws(() => checkCoverage([...cues, { start: end + 91, end: end + 92, text: "tail" }], end + 92), /gap/);
    }), { numRuns: 60 });
});

it("distinguishes sustained decoder loops from ordinary repeated words and rolling subtitles", () => {
  fc.assert(fc.property(fc.integer({ min: 12, max: 340 }), fc.integer({ min: 3, max: 8 }),
    (count, seconds) => {
      const end = count * seconds;
      const stuck = Array.from({ length: count }, (_, i) => ({
        start: i * seconds, end: (i + 1) * seconds,
        text: i % 2 ? "A sentence keeps repeating." : "A sentence keeps repeating!",
      }));
      assert.throws(() => checkCoverage(stuck, end), /Repeated transcript/);
      const varied = stuck.map((cue, i) => i % 4 === 0 ? { ...cue, text: "The host continues with item " + i } : cue);
      assert.equal(checkCoverage(varied, end).length, count);
    }), { numRuns: 60 });
  const replies = Array.from({ length: 12 }, (_, i) => ({ start: i, end: i + 1, text: "Yeah." }));
  assert.equal(checkCoverage(replies, 12).length, 12);
  const translated = Array.from("这是不同的八句话", (text, i) => ({ start: i * 5, end: (i + 1) * 5, text }));
  assert.equal(checkCoverage(translated, 40).length, 8);
  const time = (s: number) => new Date(s * 1000).toISOString().slice(11, 23);
  const loop = Array.from({ length: 8 }, (_, i) =>
    time(i * 5) + " --> " + time((i + 1) * 5) + "\nThis line keeps repeating.");
  const resumed = "00:00:40.000 --> 00:00:45.000\nThe interview continues.";
  const parsed = parseCaptions("WEBVTT\n\n" + [...loop, resumed].join("\n\n"));
  assert.throws(() => checkCoverage(parsed, 45), /Repeated transcript at 0s/);
  const rolling = "WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nfirst sentence\n\n" +
    "00:00:01.000 --> 00:00:02.000\nfirst sentence\nsecond sentence";
  assert.deepEqual(parseCaptions(rolling).map(c => c.text), ["first sentence", "second sentence"]);
});

it("reads WebVTT once, skips markup and keeps encoded text literal", () => {
  const captions = "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\n" +
    "<v Speaker><c>Costs</c><00:00:01.000> &lt; 5 &amp;amp; &amp; profit &#62; 0</v>" +
    "<script>ignore this</script><style>ignore this too</style>\n";
  assert.deepEqual(parseCaptions(captions), [{ start: 0, end: 4, text: "Costs < 5 &amp; & profit > 0" }]);
});

it("rejects unsafe enclosures, duplicate entries, short recaps, future uploads and doctypes", () => {
  const date = Date.parse("2026-12-14T20:00:00Z");
  const item = (time: number, name: string, guid: string, host: string) =>
    "<item><title><![CDATA[" + name + "]]></title><guid>" + guid + "</guid><pubDate>" +
    new Date(time).toUTCString() + "</pubDate><link>https://share.transistor.fm/s/episode</link>" +
    '<enclosure type="audio/mpeg" url="https://' + host + '/file.mp3"/>' +
    '<podcast:transcript type="text/vtt" url="https://share.transistor.fm/file.vtt"/>' +
    "<itunes:duration>1:02:03</itunes:duration></item>";
  fc.assert(fc.property(fc.integer({ min: 1, max: 9000 }), offset => {
    const ep = item(date, "Interview & releases", "one", "media.transistor.fm.example.org");
    const clip = item(date, "Quick interview", "clip", "media.transistor.fm").replace("1:02:03", "60");
    const xml = "<rss><channel>" + clip + ep + ep + item(date, "Diet TBPN", "two", "media.transistor.fm") +
      item(date + offset * 1000, "Future", "three", "media.transistor.fm") + "</channel></rss>";
    const episodes = episodesFromFeed(xml, date);
    assert.equal(episodes.length, 1);
    assert.equal(episodes[0].title, "Interview & releases");
    assert.equal(episodes[0].duration, 3723);
    assert.equal(episodes[0].audio, null);
    assert.throws(() => episodesFromFeed("<!DOCTYPE rss>" + xml, date), /doctype/);
  }), { numRuns: 12 });
});

it("retains a source timestamp without counting repeated mentions as extra corroboration", () => {
  const now = Date.parse("2026-12-15T21:00:00Z");
  const story = { id: "one", channel: "tbpn" as const, title: "New open compiler", summaryText: "Compiler project",
    url: "https://example.org/release", publishedAt: new Date(now).toISOString(), metrics: { tbpnDurationSec: 75 } };
  const rank = (n: number) => clusterNewsCandidates(Array.from({ length: n }, (_, i) =>
    ({ ...story, id: String(i) })), config.pillars, now, config.diversity)[0]!.intrinsicScore;
  fc.assert(fc.property(fc.integer({ min: 2, max: 22 }), n => {
    const anchor = "#t=" + n + "m1s";
    const episode = "https://share.transistor.fm/s/episode";
    assert.equal(canonicalizeNewsUrl(episode + "?utm_content=planted" + anchor), episode + anchor);
    assert.equal(rank(n), rank(1));
  }), { numRuns: 12 });
});

it("rejects fabricated citations, repeated URLs, malformed data and a discovery-only story", () => {
  const lead = dataset.topics.find(t => newsCitations(t).length > 1)!;
  const compile = (fields: object) => compileNewsDataset(config, { ...archive, topics: [{ ...lead, ...fields }] }).errors;
  const originals = newsCitations(lead);
  const discussion = lead.sources.find(s => s.channel !== "primary")!;
  assert.deepEqual(compile({}), []);
  for (const fields of [
    { sourceIds: [discussion.id] }, { sourceIds: [] }, { sourceIds: undefined },
    { review: { ...lead.review, sourceCheckedAt: "2001-01-01" } },
    { sources: lead.sources.map(s => s === originals[0] ? { ...s, kind: "invalid" } : s) },
    { sources: lead.sources.map(s => s === discussion ? { ...s, url: "https://example.org/forum" } : s) },
    { sources: [{ ...discussion, channel: "primary", kind: "report" }] },
    { sources: [...lead.sources, { ...originals[0], id: "again", url: originals[0]!.url + "?utm_source=x" }] },
    { sections: [{ ...lead.sections[0], sourceIds: ["guess"] }] },
  ]) assert.ok(compile(fields).length > 0);
  assert.equal(isNewsDataset(dataset), true);
  for (const fields of [{ sections: null }, { sections: [null] }, { entities: [null] }, { sourceIds: ["wrong"] },
    { evidenceTable: { caption: "A", headers: ["A"], rows: [[{}]] } }, { sources: [null] }, { review: {} }]) {
    assert.equal(isNewsDataset({ ...dataset, topics: [{ ...lead, ...fields }] }), false);
  }
  const md = renderNewsTopicMarkdown(lead);
  assert.ok(md.indexOf(originals[0]!.url) < md.indexOf("## Primary sources"));
  assert.ok(md.indexOf(discussion.url) > md.indexOf("## Discussion and episodes"));
});

it("distinguishes public artifacts from search, discovery and local hosts", () => {
  const unsafe = ["https://localhost/", "https://127.1", "https://192.168.5.2/", "https://[::1]",
    "https://x.com/name", "https://news.ycombinator.com/item?id=1", "https://youtube.com/live/x",
    "https://a.b.internal", "https://bing.com/search?q=x", "https://example.com:3210/foo", "file:///example",
    "https://account:token@public.example"];
  for (const url of unsafe) assert.equal(candidateUrl(url), null, url);
  const hits = rssLinks("<rss><item><title>River SDK &amp; compiler release</title>" +
    "<link>https://river.example/sdk</link></item></rss>");
  assert.equal(matchLinks("River SDK release", hits).length, 1);
  assert.equal(matchLinks("River browser storage", hits).length, 0);
  assert.equal(linkedArtifact({ text: "A private conversation about a new SDK" }), null);
  assert.equal(linkedArtifact({ text: "See github.com/team/tools" }), "https://github.com/team/tools");
});

it("distinguishes links from the same publisher and preserves valid time offsets", () => {
  const topic = dataset.topics.find(t => newsCitations(t).length > 1)!;
  const pair = newsCitations(topic).slice(0, 2).map((s, i) => ({ ...s, publisher: "Example",
    kind: i === 0 ? "report" : "benchmark", title: "Report " + i }));
  const story = { ...topic, sources: pair };
  assert.equal(newsCitationLabel(story, pair[0]!), "Example report");
  assert.equal(newsCitationLabel(story, pair[1]!), "Example data");
  fc.assert(fc.property(fc.integer({ min: 0, max: 18000 }), seconds => {
    const suffix = "t=" + seconds + "s";
    const url = "https://www.youtube.com/watch?v=abcdefghijk&" + suffix + "&utm_source=sharing";
    assert.equal(canonicalizeNewsUrl(url), "https://www.youtube.com/watch?" + suffix + "&v=abcdefghijk");
  }));
});

it("matches a named topic in a brief mention without finding Rust inside trust", () => {
  const pillar = (title: string) => classifyCandidatePillar({ title, summaryText: "", url: "https://example.org" }, config.pillars);
  assert.equal(pillar("Rust"), "systems-and-verification");
  assert.equal(pillar("trust fund"), "serendipity");
  assert.equal(pillar("Apple ships a Mac mini"), "local-and-edge-models");
  assert.equal(pillar("Codex"), "agents-and-harnesses");
});
