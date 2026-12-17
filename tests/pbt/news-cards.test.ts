// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import sharp from "sharp";
import { newsCardHeadline, writeNewsCards } from "../../apps/web/blog/news-cards.mjs";
import { NEWS_HUB_CARD_ALT, newsCardAlt } from "../../apps/web/src/data/news-card-alt.ts";
import archive from "../../apps/web/src/data/news.generated.json" with { type: "json" };

it("fits headlines up to the News title limit without losing identifiers, punctuation, or figures", () => {
  const check = (title: string) => {
    const { lines, size } = newsCardHeadline(title);
    assert.ok(lines.length >= 1 && lines.length <= 4);
    assert.ok(size >= 43 && size <= 70);
    assert.equal(lines.join("").replaceAll(" ", ""), title.replace(/[\s`]/g, ""));
    for (const line of lines) assert.ok(Array.from(line).length * size * 38 / 64 <= 666);
  };
  for (const length of [12, 67, 68]) check("W".repeat(length));
  check("A project’s `cli` handles 3.5× more input");
  fc.assert(fc.property(fc.stringMatching(/^[a-zA-Z0-9 .,%-]{12,68}$/), (title) => {
    fc.pre(title.trim().length > 0);
    check(title);
  }));
  assert.throws(() => newsCardHeadline("W".repeat(69)), /headline/);
  assert.throws(() => newsCardHeadline("  "), /headline/);
});

it("describes every News diagram and keeps future names within the social card limit", () => {
  const descriptions = new Set([NEWS_HUB_CARD_ALT]);
  for (const topic of archive.topics) {
    const value = newsCardAlt(topic);
    assert.notEqual(value, topic.title);
    assert.ok(value.length > 0 && value.length <= 125);
    descriptions.add(value);
  }
  assert.ok(NEWS_HUB_CARD_ALT.length <= 125);
  assert.ok(descriptions.size > 1);
  fc.assert(fc.property(fc.string({ maxLength: 220 }), primaryEntity => {
    const value = newsCardAlt({ slug: "future-article", primaryEntity });
    assert.ok(value.length > 0 && value.length <= 125);
  }));
});

it("draws distinct 1200 × 630 PNGs with space between the type and each diagram", async t => {
  const root = await mkdtemp(join(tmpdir(), "news-cards-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeNewsCards(root, archive.topics);
  const dir = join(root, "og");
  const names = ["vapor-news.png", ...archive.topics.map(topic => `news-${topic.slug}.png`)];
  assert.deepEqual((await readdir(dir)).sort(), names.sort());
  const cards = new Set<string>();
  for (const name of names) {
    const png = await readFile(join(dir, name));
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 1200);
    assert.equal(info.height, 630);
    const hasInk = (start: number, end: number) => {
      for (let y = 125; y < 510; y++) {
        if (data.subarray(y * 1200 + start, y * 1200 + end).some(value => value < 200)) return true;
      }
      return false;
    };
    assert.ok(hasInk(58, 723), name);
    assert.ok(hasInk(782, 1142), name);
    assert.ok(!hasInk(733, 774), name);
    cards.add(createHash("sha256").update(png).digest("hex"));
  }
  assert.equal(cards.size, names.length);
});

it("rebuilds an interrupted card and rejects paths and duplicates before writing", async t => {
  const root = await mkdtemp(join(tmpdir(), "news-cards-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const story = { ...archive.topics[0], title: "W".repeat(68), slug: "constructor" };
  for (const slug of ["../outside", "nested/path", "", "a".repeat(77), story.slug]) {
    await assert.rejects(writeNewsCards(root, [story, { ...story, slug }]), /slug/);
  }
  assert.deepEqual(await readdir(root), []);
  await writeNewsCards(root, []);
  const hub = join(root, "og/vapor-news.png");
  const empty = await readFile(hub);
  await writeNewsCards(root, [story]);
  assert.notDeepEqual(await readFile(hub), empty);
  const path = join(root, "og/news-constructor.png");
  const complete = await readFile(path);
  const late = { ...story, publishedAt: "2026-12-16", publishedTime: "2026-12-17T02:30:00Z" };
  await writeNewsCards(root, [late]);
  const edition = await readFile(path);
  await writeNewsCards(root, [{ ...late, publishedTime: "2026-12-16T23:57:00Z" }]);
  assert.deepEqual(await readFile(path), edition);
  await writeNewsCards(root, [{ ...late, publishedAt: "2026-12-17" }]);
  assert.notDeepEqual(await readFile(path), edition);
  await writeFile(path, complete.subarray(0, 6));
  await writeNewsCards(root, [story]);
  assert.deepEqual(await readFile(path), complete);
  await writeNewsCards(root, [{ ...story, title: "One more version of the same service" }]);
  assert.notDeepEqual(await readFile(path), complete);
});

it("limits the source diagram to originals and treats international headlines as text", async t => {
  const root = await mkdtemp(join(tmpdir(), "news-cards-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const story = {
    slug: "new-release", title: "Québec’s Δ tool accepts <tag> & ID", primaryEntity: "Δ tool",
    publishedAt: "2026-12-16", sources: [{ channel: "primary" }],
  };
  const render = async (sources: typeof story.sources) => {
    await writeNewsCards(root, [{ ...story, sources }]);
    return readFile(join(root, "og/news-new-release.png"));
  };
  const first = await render(story.sources);
  assert.deepEqual(await render([...story.sources, { channel: "hacker-news" }]), first);
  assert.notDeepEqual(await render([...story.sources, { channel: "primary" }]), first);
});
