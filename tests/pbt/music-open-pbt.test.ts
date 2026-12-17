// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
// @ts-expect-error The engine's text-score entry is plain JavaScript.
import { check, generate, styleNames, evolve, scoreURL } from "vapor-music";
import { embedCode, embeddedScore } from "../../apps/web/music/open/embed-code.mjs";
import { asLines, asScore, portableText, scoreFromAddress } from "../../apps/web/music/open/text.mjs";
import { MUSIC_STUDIO_ROUTES, musicDocument } from "../../apps/web/src/music-route.ts";

const styles = styleNames as string[];
// A score the composer wrote: any style, optionally crossed with another, any seed.
const written = fc
  .record({ style: fc.constantFrom(...styles), cross: fc.option(fc.constantFrom(...styles), { nil: undefined }), seed: fc.nat(1e6) })
  .map(({ style, cross, seed }) => generate({ style, with: cross === style ? undefined : cross, seed }) as string);
// Text shaped like a score, whether or not it means anything.
// A line that is only dots is a path instruction to a URL parser and means nothing in a score, so no score has one.
const word = fc.stringMatching(/^[A-Za-z0-9.:;=~,_+-]{1,24}$/).filter(text => !/^\.+$/.test(text));
const scene = fc.tuple(fc.stringMatching(/^[A-Z][A-Za-z0-9]{0,6}$/), word).map(([name, body]) => name + "=" + body);
const shaped = fc.array(fc.oneof(word, scene), { minLength: 1, maxLength: 8 }).map(lines => "v19." + lines.join("/"));

test("a written score is its own address: the URL parser leaves it as it is and the page reads it back", () => {
  fc.assert(
    fc.property(written, score => {
      const url = new URL("https://vapor.town/music/" + score);
      assert.equal(url.pathname, "/music/" + score);
      assert.equal(url.hash + url.search, "");
      assert.equal(scoreFromAddress(url.pathname, url.hash), score);
      assert.equal(musicDocument(url.pathname), "/music/play/");
    }),
    { numRuns: 60 },
  );
});

test("the editor and player read shared links on both sides of the path limit", () => {
  fc.assert(fc.property(shaped, fc.integer({ min: 5890, max: 8200 }), fc.boolean(), (head, length, sharp) => {
    const harmony = sharp ? "/key=F#m/A=chords:F#m,C#7;" : "/key=Fm/A=chords:Fm,C7;";
    const text = head + harmony + "p:1---,".repeat(Math.floor(length / 7));
    const url = new URL(scoreURL(text));
    url.searchParams.set("mix", "ambient");
    assert.equal(url.pathname === "/music/play/", ("/music/" + text.replaceAll("#", "%23")).length > 6144);
    assert.equal(musicDocument(url.pathname), "/music/play/");
    const decoded = (score: string | null) => score?.replace(/%23/g, "#");
    assert.equal(decoded(scoreFromAddress(url.pathname, url.hash)), text);
    assert.equal(decoded(asScore(url.href)), text);
    assert.equal(decoded(asScore(url.pathname + url.search + url.hash)), text);
    assert.equal(decoded(asScore(asLines(text))), text);
  }));
  assert.equal(scoreFromAddress("/music/play", "#/v19.Test///"), "v19.Test");
  for (const hash of ["#v19.Test", "#/v18.Test", "#/bad/v19.Test", ""]) {
    assert.equal(scoreFromAddress("/music/play/", hash), null);
  }
  assert.equal(scoreFromAddress("/music/docs/", "#/v19.Test"), null);
});

test("an encoded path separator stays inside one score setting across reloads", () => {
  fc.assert(fc.property(fc.integer({min:0, max:8}), fc.constantFrom("form=A.A", "tempo=160"), (depth, setting) => {
    const score = "v19.Pulse/auto=off%" + "25".repeat(depth) + "2F" + setting + "/p:piano/A=chords:C;p:C4E4G4";
    assert.throws(() => portableText(score), /Remove %/);
    const url = new URL(scoreURL(score));
    const read = scoreFromAddress(url.pathname, url.hash);
    assert.equal(read, score);
    assert.equal(asScore(asLines(read)), score);
  }));
});

test("an escaped backslash stays in its segment on player and fragment reload", () => {
  for (const mark of ["%5C", "%5c"]) {
    for (const score of [
      "v19.Two" + mark + "parts%2Fone/p:piano/A=chords:C;p:C4E4",
      "v19.Foo/p:piano.rev20" + mark + "bar/A=chords:C;p:C4E4",
    ]) {
      for (const path of ["/music/" + score, "/music/play/#/" + score]) {
        const url = new URL(path, "https://vapor.town");
        const read = scoreFromAddress(url.pathname, url.hash);
        assert.equal(read, score);
        assert.equal(asScore(asLines(read)), score);
        assert.equal(scoreURL(read), scoreURL(score));
      }
    }
  }
});

test("escaped whitespace cannot turn a new part into a continuation in the editor", () => {
  for (const mark of ["%09", "%20", "%0D", "%0a", "%E3%80%80"]) {
    const source = "v19.Pulse/auto=off/" + mark + "p:piano/A=chords:C;p:C4E4G4";
    const read = scoreFromAddress("/music/" + source);
    assert.equal(asScore(asLines(read)), source);
  }
});

test("the file and embed keep accidentals, and reject text that would change in UTF-8", () => {
  const expected = "v19.Glass/tempo=99/key=Fsm/auto=off/p:piano/A=chords:Fsm;p:Fs4A4Cs5";
  for (const title of ["Blue Sky", "Blue%20Sky"]) {
    assert.equal(portableText(expected.replace("Glass", title)), expected.replace("Glass", "Blue-Sky"));
  }
  const sharp = fc.constantFrom("s", "#", "%23");
  fc.assert(fc.property(sharp, sharp, sharp, sharp, (a, b, c, d) => {
    const score = "v19.Glass/tempo=99/key=F" + a + "m/auto=off/p:piano/A=chords:F" + b + "m;p:F" + c + "4A4C" + d + "5";
    assert.equal(portableText(score), expected);
    assert.deepEqual(check(portableText(score)).performance.events, check(score).performance.events);
  }));
  for (const invalid of ["\ud800", "\udfff"]) {
    assert.throws(() => portableText(expected.replace("Glass", "Glass" + invalid)), /character/);
  }
});

test("editing lines and link text are the same score", () => {
  fc.assert(fc.property(shaped, score => assert.deepEqual([asScore(asLines(score)), asScore('https://vapor.town/music/' + score + '?mix=lofi.citypop')], [score, score])));
  fc.assert(
    fc.property(written, fc.boolean(), (score, windows) => {
      const lines = asLines(score);
      assert.equal(asScore(windows ? lines.replace(/\n/g, "\r\n") : lines), score);
      // A long section's lane holds a bar per comma, so a line can be long; each bar on it stays readable.
      assert.ok(lines.split("\n").every(line => line.split(",").every(bar => bar.length < 120)), "no bar of a scene line is unreadably long");
      // Blank lines and trailing spaces are the editor's business, not the score's.
      assert.equal(asScore(lines.replace(/\n(?! )/g, " \n\n")), score);
      assert.deepEqual(check(asScore(lines)).warnings, []);
    }),
    { numRuns: 40 },
  );
});

test("a sharp typed as # is still part of the score", () => {
  fc.assert(
    fc.property(word, word, (before, after) => {
      const typed = "/music/v19.T/" + before + "#" + after;
      const url = new URL("https://vapor.town" + typed);
      assert.equal(scoreFromAddress(url.pathname, url.hash), ("v19.T/" + before + "#" + after).replace(/\/+$/, ""));
    }),
  );
});

test("an embedded score has exactly one HTML address and keeps every note in its fragment", () => {
  fc.assert(fc.property(shaped, fc.string({ maxLength: 64 }), (score, extra) => {
    const input = score + extra.toWellFormed();
    const html = embedCode(input);
    const match = /src="([^"<>&]+)"><\/iframe>$/.exec(html);
    assert.ok(match);
    const url = new URL(match[1]!);
    assert.equal(url.origin, "https://vapor.town");
    assert.equal(url.pathname + url.search, "/music/embed/");
    assert.equal(decodeURIComponent(url.hash.slice(2)), input);
    assert.equal(embeddedScore(url.hash), /[%?#\s\\]/.test(input) ? null : input);
  }));
  for (const bad of ["", "#/v1.legacy", "#/v19.%", "#/v19.%0a", "#/v19." + "a".repeat(65533)]) {
    assert.equal(embeddedScore(bad), null);
  }
});

test("every music path has at most one document, and the same one with or without a closing slash", () => {
  const segment = fc.stringMatching(/^[A-Za-z0-9.~_=:;,+-]{1,20}$/);
  fc.assert(
    fc.property(fc.array(segment, { maxLength: 5 }), fc.boolean(), (segments, slash) => {
      const path = "/music" + segments.map(part => "/" + part).join("");
      const document = musicDocument(path + (slash ? "/" : ""));
      const studioFiles = new Set(["skill.md", ...MUSIC_STUDIO_ROUTES.map((s) => `${s.slug}.md`)]);
      const studioSlugs = new Set<string>(MUSIC_STUDIO_ROUTES.map((s) => s.slug));
      if (!studioFiles.has(segments.at(-1) ?? "")) assert.equal(document, musicDocument(path));   // a file has no closing slash
      const edition = /^v(\d{1,4})(?:\.|$)/.exec(segments[0] ?? "");
      if (!segments.length) assert.equal(document, "/music/");
      else if (edition && Number(edition[1]) >= 19) assert.equal(document, "/music/play/");
      else if (segments.length > 1) assert.equal(document, null);
      else if (segments[0] === "play") assert.equal(document, "/music/play/");
      else if (segments[0] === "embed") assert.equal(document, "/music/embed/");
      else if (segments[0] === "docs") assert.equal(document, "/music/docs/");
      else if (segments[0] === "transfer") assert.equal(document, "/music/transfer/");
      else if (studioSlugs.has(segments[0]!)) assert.equal(document, `/music/${segments[0]}/`);
      else if (studioFiles.has(segments[0]!)) assert.equal(document, slash ? "/music/legacy/" : `/music/${segments[0]}`);
      else assert.equal(document, "/music/legacy/");
    }),
  );
  fc.assert(fc.property(fc.string(), path => assert.equal(musicDocument(path) === null || path === "/music" || path.startsWith("/music/"), true)));
});

test("a score autoplay has extended is still a clean address", () => {
  fc.assert(
    fc.asyncProperty(written, fc.nat(1e6), fc.integer({ min: 1, max: 3 }), async (score, seed, steps) => {
      let text = score;
      for (let i = 0; i < steps; i++) text = (await evolve(text, { seed: seed + i })).text;
      assert.equal(new URL("https://vapor.town/music/" + text).pathname, "/music/" + text);
      assert.equal(asScore(asLines(text)), text);
      assert.deepEqual(check(text).warnings, []);
    }),
    { numRuns: 25 },
  );
});
