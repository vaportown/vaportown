// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import fc from "fast-check";
import { check } from "vapor-music";
import { findTracks } from "../../apps/web/music/open/catalog.mjs";
import demos from "../../apps/web/src/data/music-demos.json";

const tracks = demos.filter(d => !d.archived).map(({ genre, style, family, score }, index) => ({
  genre, style, family, number: String(index + 1).padStart(2, "0"),
  title: score.split("/")[0]!.slice(4).replaceAll("-", " "),
}));

test("the website and Studio play each published highlight from the same bar", async () => {
  const installed = createRequire(new URL("../../apps/web/package.json", import.meta.url));
  const root = dirname(installed.resolve("vapor-music/package.json"));
  const { listeningSet, highlightFor } = await import(pathToFileURL(join(root, "examples/listening.mjs")).href);
  const active = new Map(demos.filter(d => !d.archived).map(d => [d.sha256, d]));
  assert.equal(active.size, listeningSet.length);
  for (const song of listeningSet) {
    const row = active.get(song.published);
    assert.ok(row, song.title);
    assert.equal(row.genre, song.source.style);
    assert.equal(row.cue, song.cue);
    const { seconds } = highlightFor(song, check(row.score).performance);
    assert.ok(Math.abs(row.start! - seconds) < 1e-6, song.title);
  }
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
