// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import fc from "fast-check";
import { check } from "vapor-music";
import { checkStudy, demoCatalog } from "../../apps/web/music/demos.mjs";
import { findTracks } from "../../apps/web/music/open/catalog.mjs";

const demos = await demoCatalog();
const tracks = demos.filter(d => !d.archived).map(({ genre, style, family, score }, index) => ({
  genre, style, family, number: String(index + 1).padStart(2, "0"),
  title: score.split("/")[0]!.slice(4).replaceAll("-", " "),
}));

test("the website and Studio play each published highlight from the same bar", async () => {
  const installed = createRequire(new URL("../../apps/web/package.json", import.meta.url));
  const root = dirname(installed.resolve("vapor-music/package.json"));
  const { listeningSet, highlightFor } = await import(pathToFileURL(join(root, "examples/listening.mjs")).href);
  const { studies } = await import(pathToFileURL(join(root, "examples/studies.mjs")).href);
  const { replaceClip } = await import(pathToFileURL(join(root, "studio/core.mjs")).href);
  const active = new Map(demos.filter(d => !d.archived).map(d => [d.sha256, d]));
  assert.equal(active.size, listeningSet.length + 1);
  const rooms = demos.find(row => row.genre === 'chamber-ambient')!;
  assert.equal(rooms.track.title, 'Open Rooms');
  assert.equal(rooms.bar, 17);
  assert.equal(rooms.performance.sections[3].start, rooms.start);
  assert.equal(rooms.passage.name, 'Bloom');
  assert.equal(findTracks(tracks, 'chamber ambient')[0]?.title, 'Open Rooms');
  assert.deepEqual(check(rooms.alternate).warnings, []);
  assert.notEqual(rooms.score, rooms.alternate);
  for (const song of listeningSet) {
    const row = active.get(song.published);
    assert.ok(row, song.title);
    assert.equal(row.genre, song.source.style);
    assert.equal(row.cue, song.cue);
    assert.deepEqual(row.study, studies[row.genre]);
    assert.equal(row.production, song.production);
    assert.equal(row.request, song.request);
    assert.equal(row.score, song.a);
    assert.equal(row.alternate, replaceClip(song.a, song));
    const { performance } = check(row.score);
    const { bar, seconds } = highlightFor(song, performance);
    assert.equal(row.bar, bar);
    assert.ok(Math.abs(row.start! - seconds) < 1e-6, song.title);
    assert.equal(row.passage.start, performance.sections[song.section].start);
    assert.equal(row.passage.startBar, performance.sections[song.section].startBar);
    assert.equal(row.passage.bars, performance.sections[song.section].bars);
  }
});

test("a listening guide needs an exercise and titled HTTPS references", () => {
  const example = { writing: "Phrase", sound: "Balance", tryIt: "Listen", sources: [] };
  assert.throws(() => checkStudy(example));
  fc.assert(fc.property(fc.domain(), fc.string(), (host, path) => {
    const link = (prefix: string) => ({
      ...example, sources: [{ title: "Further listening", url: prefix + host + "/" + encodeURIComponent(path) }],
    });
    const valid = link("https://");
    assert.deepEqual(checkStudy(valid), valid);
    assert.throws(() => checkStudy({ ...valid, tryIt: " " }));
    for (const prefix of ["http://", "javascript:", "data:", "//", "https://reader@"]) {
      assert.throws(() => checkStudy(link(prefix)));
    }
  }));
});

test("raw style IDs find the right piece despite case, spacing, and punctuation", () => {
  for (const track of tracks) {
    const key = track.genre!;
    assert.equal(findTracks(tracks, key)[0], track);
    assert.equal(findTracks(tracks, "#" + track.number)[0], track);
  }
  assert.equal(findTracks(tracks, "d&b")[0].genre, "dnb");
  assert.equal(findTracks(tracks, "lo-fi hip-hop")[0].genre, "hiphop");
  assert.deepEqual(findTracks(tracks, "lofi").map(row => row.genre), ["lofi", "hiphop"]);
  fc.assert(fc.property(fc.constantFrom(...tracks), fc.constantFrom(" ", "-", "–", "_", "."), (track, separator) => {
    assert.equal(findTracks(tracks, track.genre!.toUpperCase().split("").join(separator))[0], track);
  }));
});

test("the style menu can isolate every style, even Deep house (club) within the Club family", () => {
  for (const track of tracks) {
    assert.deepEqual(findTracks(tracks, "", track.genre), [track]);
    assert.deepEqual(findTracks(tracks, track.title, track.genre), [track]);
    assert.deepEqual(findTracks(tracks, "no such title", track.genre), []);
  }
});

test("a family narrows any query without renumbering or losing tracks on reset", () => {
  const order = [...tracks];
  fc.assert(fc.property(fc.constantFrom(...tracks), fc.string(), (track, query) => {
    const results = findTracks(tracks, query, track.family);
    assert.deepEqual(results, findTracks(tracks, query).filter(item => item.family === track.family));
    assert.equal(new Set(results).size, results.length);
    assert.deepEqual(findTracks(tracks, ""), order);
  }));
});

test("instruments and production notes narrow the results without hiding a style match", () => {
  const entries = [
    { ...tracks[0], keywords: "Jazz guitar · 120 BPM · Tap the spring tank" },
    { ...tracks[1], keywords: "Nylon guitar · 121 BPM · Thumb pulse" },
    { ...tracks.find(track => track.genre === "jazz"), keywords: "Upright bass" },
  ];
  assert.deepEqual(findTracks(entries, "jazz"), [entries[2], entries[0], entries[1]]);
  assert.deepEqual(findTracks(entries, "nylon bossa"), [entries[1]]);
  assert.deepEqual(findTracks(entries, "thumb pulse"), [entries[1]]);
  assert.deepEqual(findTracks(entries, "guitar 120 BPM"), [entries[0]]);
  assert.deepEqual(findTracks(entries, "spring", entries[1].genre), []);
  assert.deepEqual(findTracks(entries, "guitar"), entries.slice(0, 2));
  assert.deepEqual(findTracks(entries, "#20"), [entries[2]]);
  assert.deepEqual(findTracks(entries, "#020", "bossa"), []);
});
