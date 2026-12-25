// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { marked } from "marked";
import { parse } from "parse5";

const repo = "https://github.com/vaportown/vapor-music";

// The text of each code block that a visitor can read, or of the nodes the caller selects.
function samples(html, select = node => ["pre", "samp"].includes(node.tagName), project = (_, text) => text) {
  const results = [];
  function content(node) {
    if (["script", "style", "svg", "template"].includes(node.tagName)) return "";
    const value = node.value ?? node.childNodes?.map(content).join("") ?? "";
    if (select(node, value)) results.push(project(node, value));
    return value;
  }
  content(parse(html));
  return results;
}

// Read the links a visitor gets with scripting disabled. Paths on disk are
// fixed by the two expected filenames and the validated build directory.
export function musicReferences(html, version) {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  const links = [];
  function visit(node, fallback) {
    if (["template", "svg", "script", "style"].includes(node.tagName)) return "";
    const inside = fallback || node.tagName === "noscript";
    const text = node.value ?? node.childNodes?.map(child => visit(child, inside)).join("") ?? "";
    if (inside && node.tagName === "a") {
      links.push([text.trim(), node.attrs.find(a => a.name === "href")?.value]);
    }
    return text;
  }
  visit(parse(html, { scriptingEnabled: false }), false);
  const folder = links[0]?.[1]?.split("/")[2];
  assert.ok(folder?.startsWith(version + "-") && /^[0-9a-f]{16}$/.test(folder.slice(version.length + 1)),
    "The Music fallback needs the installed version and the asset digest");
  assert.deepEqual(links, [
    ["Read the score language in Markdown", "/music-assets/" + folder + "/docs/language.md"],
    ["look up an instrument or effect", "/music-assets/" + folder + "/docs/reference.md"],
  ]);
  return folder;
}

// The skill and the stem guide link to different sections of the same file.
// Resolve only the fixed release paths below, never paths taken from Markdown.
export function musicSampleRecipe(version, documents) {
  const blob = repo + "/blob/v" + version + "/";
  const links = (path, expected) => {
    const found = [];
    marked.walkTokens(marked.lexer(documents.get(path)), token => {
      if (token.type === "link" && token.href.startsWith(repo + "/blob/")) {
        found.push([token.text, token.href]);
      }
    });
    assert.deepEqual(found, expected.map(([label, file]) => [label, blob + file]), path);
  };
  links("skill/SKILL.md", [
    ["the local singer", "docs/vocals.md#record-a-connected-line"],
    ["sample pack", "docs/samples.md"],
    ["models", "docs/media.md"],
  ]);
  links("docs/stems.md", [
    ["local syllables", "docs/vocals.md#build-a-local-bank"],
    ["play local recordings", "docs/samples.md"],
  ]);
  links("docs/language.md", [["README", "README.md"]]);
  assert.ok(documents.get("README.md").includes("Vapor Music"));
  const vocals = marked.lexer(documents.get("docs/vocals.md"));
  const slug = text => text.toLowerCase().replace(/[^a-z0-9 -]/g, "").replaceAll(" ", "-");
  for (const title of ["Record a connected line", "Build a local bank"]) {
    const matches = [];
    marked.walkTokens(vocals, token => {
      if (token.type === "heading" && slug(token.text) === slug(title)) matches.push(token);
    });
    assert.ok(matches.length === 1 && vocals.includes(matches[0]) && matches[0].raw.trim() === "## " + title,
      "Missing or ambiguous Music heading: " + title);
  }

  const pack = ["pack", "-", "--take", "lead=line.wav", "--chop", "bits=lead"];
  const check = ["check", "-", "--samples", "pack.json"];
  const render = ["render", "-", "--samples", "pack.json", "--stems", "mix"];
  const recipe = [pack, check, render].map(args =>
    "vapor-music " + args.join(" ") + " < song.txt" + (args === pack ? " > pack.json" : "")).join("\n");
  const shell = file => marked.lexer(documents.get(file))
    .filter(t => t.type === "code" && t.lang === "sh").map(t => t.text);
  assert.ok(shell("skill/SKILL.md").includes(recipe), "Expected the complete Music sample recipe");
  const score = "v19.Flash/tempo=120/key=Am/human=0/auto=off/lead:emma.words=light,night.gate95/"
    + "bits:emma.words=night,light,night.dly20/d:k909/A=chords:Am,Am;lead:K.1--3---,.;bits:K.,5.7.5---;d.k:Xxxx";
  assert.ok(shell("docs/samples.md").some(block =>
    block.split("\n").includes("printf '%s\\n' '" + score + "' > song.txt")), "Expected the Music sample score");
  return { pack, check, render, score };
}

// Verify the two printed patterns against the rendered score. The two
// Strudel voices each fill one cycle per bar. Never evaluate pasted code.
export function verifyMusicComparison(guide, check) {
  const by = tag => samples(guide, node => node.tagName === tag, (node, text) => ({
    attrs: Object.fromEntries(node.attrs.map(a => [a.name, a.value])), text,
  }));
  const frames = by("vapor-score");
  assert.equal(frames.length, 1);
  const code = by("code");
  const block = id => {
    const found = code.filter(row => row.attrs.id === id);
    assert.equal(found.length, 1, id);
    return found[0].text;
  };
  const pattern = block("strudel-code");
  const repl = by("a").filter(row => row.attrs.href?.startsWith("https://strudel.cc/#"));
  assert.equal(repl.length, 1);
  assert.equal(Buffer.from(decodeURIComponent(new URL(repl[0].attrs.href).hash.slice(1)), "base64").toString(), pattern);
  const score = frames[0].attrs.score;
  assert.ok(block("element-code").includes('score="' + score + '"'));
  const before = "c5 b4 a4 g4", after = "e5 d5 c5 b4";
  const names = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];
  for (const notes of [before, after]) assert.ok(code.some(row => row.text === notes));
  const clip = notes => notes.replaceAll(" ", "").toUpperCase();
  assert.ok(block("live-code").includes(`score.replace('${clip(before)}', '${clip(after)}')`));
  assert.ok(block("live-code").includes("bar: 3, expectedRevision: revision"));
  for (const phrase of [before, after]) {
    const { performance, warnings } = check(score.replace(clip(before), clip(phrase)));
    assert.deepEqual(warnings, []);
    assert.equal(performance.seconds, 8);
    assert.equal(performance.events.length, 20);
    function sequence(part, count) {
      const events = performance.events.filter(event => event.part === part);
      assert.equal(events.length, count);
      return events.map(({ t, pitch }, i) => {
        assert.equal(t, i * 8 / count);
        return names[pitch % 12] + (Math.floor(pitch / 12) - 1);
      });
    }
    const bass = sequence(0, 4), lead = sequence(1, 16);
    const bars = bass.map((_, i) => "[" + lead.slice(i * 4, i * 4 + 4).join(" ") + "]");
    assert.equal(bars[2], "[" + phrase + "]");
    const example = pattern.replace(before, phrase);
    assert.ok(example.startsWith("setcps(0.5)\nstack(\n"));
    assert.ok(example.includes('note("<' + bass.join(" ") + '>")'));
    assert.ok(example.includes('note("<' + bars.join(" ") + '>")'));
  }
}

// Use the same installed package as the web build. Compare the signed source
// before running the local CLI. Never execute code scraped from a document.
export function verifyMusicExamples(build, source) {
  const read = (root, file) => readFileSync(join(root, file), "utf8");
  const installed = createRequire(new URL("../apps/web/package.json", import.meta.url));
  const pkg = dirname(installed.resolve("vapor-music/package.json"));
  const { version, bin } = JSON.parse(read(pkg, "package.json"));
  const tool = "bin/vapor-music.mjs";
  assert.equal(bin["vapor-music"], "./" + tool);
  const published = ["docs/language.md", "docs/reference.md", "docs/composing.md", "docs/dj.md", "docs/stems.md", "docs/media.md"];
  // These three destinations are GitHub files, outside the site's asset tree.
  const documents = ["skill/SKILL.md", ...published, "docs/vocals.md", "docs/samples.md", "README.md"];
  // The executable examples use the installed package. A version number
  // alone cannot bind their results to the files selected by Cumulus.
  for (const file of ["package.json", ...documents, tool, "bin/pack.mjs", "bin/stems.mjs", "check.mjs",
    "bin/media.mjs", "bin/media-io.mjs", "bin/media.py", "audio/media-dsp.mjs", "audio/media-notes.mjs",
    "audio/media-snare.mjs",
    "audio/recording.mjs", "track/pulse.mjs", "audio/element.mjs", "audio/live.mjs", "examples/studies.mjs",
    "bin/set.mjs", "compose/set.mjs", "compose/production.mjs", "examples/listening.mjs", "studio/core.mjs",
    "audio/analyze.mjs", "track/catalog.mjs", "track/theory.mjs", "track/midi.mjs",
    "track/index.mjs", "track/source.mjs", "track/parse.mjs", "track/perform.mjs",
    "samples/index.mjs", "samples/files.mjs", "samples/wav.mjs", "audio/index.mjs", "audio/sources.mjs",
    "audio/engines/guide.mjs", "audio/patches.mjs", "audio/wav.mjs", "audio/describe.mjs", "audio/fx.mjs",
    "audio/mixer.mjs"]) {
    assert.ok(readFileSync(join(pkg, file)).equals(readFileSync(join(source, file))),
      "Music package differs from its pinned source in " + file);
  }
  const download = readFileSync(join(build, "music/skill.md"));
  assert.ok(download.equals(readFileSync(join(pkg, "skill/SKILL.md"))),
    "The Music download differs from the installed skill");
  const skill = download.toString("utf8");
  const prefix = "npx -y " + repo + "/releases/download/v" + version + "/vapor-music-" + version + ".tgz ";
  const guide = read(build, "music/docs/index.html");
  const folder = musicReferences(guide, version);
  for (const file of ["recording.mjs", "media-dsp.mjs", "media-notes.mjs", "media-snare.mjs"]) {
    assert.ok(!existsSync(join(build, "music-assets", folder, "audio", file)),
      "Desktop recording code in browser assets: " + file);
  }
  assert.ok(download.equals(readFileSync(join(build, "music-assets", folder, "skill/SKILL.md"))),
    "The versioned Music skill differs from the download");
  for (const page of published) {
    assert.ok(readFileSync(join(build, "music-assets", folder, page)).equals(readFileSync(join(pkg, page))),
      "The versioned Music download differs from the installed " + page);
  }
  const recipe = musicSampleRecipe(version, new Map(documents.map(file => [file, read(pkg, file)])));
  verifyMusicComparison(guide, installed(join(pkg, "check.mjs")).check);
  const blocks = samples(guide);
  assert.ok(skill.includes("vapor-music new --context brief.json --style lofi --seed 29"));
  assert.ok(skill.includes('vapor-music submit "<score or URL>" --context brief.json --id take-29'));
  const check = prefix + 'check "<link>"';
  assert.ok(skill.includes(check));
  assert.ok(blocks.includes(check));
  assert.ok(blocks.includes(prefix + "inspect - < piece.txt"));
  assert.ok(blocks.includes(prefix + "media stems mix.wav --out layers"));
  assert.ok(blocks.includes(prefix + "media notes line.wav --out take"));
  assert.ok(blocks.includes(prefix + "set --from club --arc lift --count 4"));
  assert.ok(blocks.includes(prefix + "set --deck deck.json --count 3"));
  assert.ok(blocks.includes(prefix + "demo shoegaze notes"));
  assert.ok(blocks.includes(prefix + "new --context brief.json --style club --seed 7 > next.txt\n"
    + prefix + "submit - --context brief.json --id take-7 < next.txt"));
  const sample = skill.match(/^https:\/\/vapor\.town\/music\/v19\.\S+$/m)?.[0];
  assert.ok(sample && sample.length <= 16384, "Expected a sample score in the Music skill");
  const dir = mkdtempSync(join(tmpdir(), "music-site-"));
  const cli = (args, input = "", timeout = 20_000) => execFileSync(process.execPath, [join(pkg, tool), ...args], {
    cwd: dir, input, encoding: "utf8", stdio: "pipe", timeout,
    env: { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, LC_ALL: "C" },
  }).trim();
  try {
    // The left-only take should be audible in both the lead and the chopped
    // reply. A fallback to the browser's sine guide would fill both channels.
    const { encodeWav } = installed(join(pkg, "audio/wav.mjs"));
    const rate = 24_000;
    const tone = Float32Array.from({ length: 2 * rate }, (_, i) => 0.15 * Math.sin(2 * Math.PI * 220 * i / rate));
    const take = Buffer.from(encodeWav(tone, new Float32Array(tone.length), rate));
    writeFileSync(join(dir, "line.wav"), take);
    const packed = cli(recipe.pack, recipe.score);
    const { parts, sha256 } = JSON.parse(packed);
    assert.equal(sha256["line.wav"], installed("node:crypto").createHash("sha256").update(take).digest("hex"));
    assert.equal(parts.lead.take, "line.wav");
    assert.deepEqual(Object.keys(parts.bits.slices).sort(), ["light", "night"]);
    writeFileSync(join(dir, "pack.json"), packed);
    assert.match(cli(recipe.check, recipe.score), /parts: lead=emma bits=emma d=k909/);
    assert.match(cli(recipe.render, recipe.score), /Wrote mix\/mix\.wav and 3 parts plus shared returns in mix/);
    // Flash has two 4/4 bars at 120 bpm. The renderer adds a four-second tail.
    const frames = (4 + 4) * 44_100;
    for (const name of ["01-lead.wav", "02-bits.wav", "03-d.wav", "00-returns.wav", "mix.wav"]) {
      const wav = readFileSync(join(dir, "mix", name));
      const master = name === "mix.wav";
      assert.equal(wav.toString("ascii", 0, 4), "RIFF");
      assert.equal(wav.readUInt16LE(20), master ? 1 : 3);
      assert.equal(wav.readUInt16LE(22), 2);
      assert.equal(wav.readUInt32LE(24), 44_100);
      assert.equal(wav.readUInt16LE(34), master ? 16 : 32);
      assert.equal(wav.length, (master ? 44 : 58) + frames * (master ? 4 : 8));
      if (name === "01-lead.wav" || name === "02-bits.wav") {
        let left = 0, right = 0;
        for (let at = 58; at < wav.length; at += 8) {
          left = Math.max(left, Math.abs(wav.readFloatLE(at)));
          right = Math.max(right, Math.abs(wav.readFloatLE(at + 4)));
        }
        assert.ok(left > 0.01 && right < left / 100, name + " must use the supplied recording");
      }
    }
    assert.throws(() => cli(recipe.render, recipe.score), { status: 1, stderr: /already exists/ });
    assert.ok(take.equals(readFileSync(join(dir, "line.wav"))));
    // Exercise the recording guide on the generated mix and its isolated A3.
    // The built-in methods need neither model weights nor outside services.
    writeFileSync(join(dir, "mix.wav"), readFileSync(join(dir, "mix", "mix.wav")));
    const layers = JSON.parse(cli(["media", "stems", "mix.wav", "--out", "layers"]));
    assert.equal(layers.engine, "hpss");
    assert.deepEqual(layers.stems.map(stem => stem.file).sort(), ["harmonic.wav", "percussive.wav"]);
    for (const name of ["harmonic.wav", "percussive.wav"]) {
      const wav = readFileSync(join(dir, "layers", name));
      assert.equal(wav.toString("ascii", 0, 4), "RIFF");
      assert.equal(wav.length, 58 + frames * 8);
    }
    const notes = JSON.parse(cli(["media", "notes", "line.wav", "--out", "take"]));
    assert.equal(notes.engine, "yin");
    assert.equal(notes.preview[0]?.pitch, 57);
    assert.equal(readFileSync(join(dir, "take", "notes.mid")).toString("ascii", 0, 4), "MThd");
    const queue = JSON.parse(cli(["set", "--from", "club", "--arc", "lift", "--count", "4"]));
    assert.equal(queue.setId, "manual");
    assert.equal(queue.tracks.length, 4);
    const styles = new Set(JSON.parse(cli(["demo"])).map(song => song.source.style));
    assert.ok(queue.tracks.every(track => styles.has(track.style)));
    assert.equal(styles.size, 52);
    const deck = { setId: "show", revision: 8, playing: "disco", pinned: ["garage"], skipped: ["techno"],
      queue: ["garage", "club"], arc: "keep", clock: { tempo: 118, key: "Am", meter: [4, 4] } };
    writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
    const reply = JSON.parse(cli(["set", "--deck", "deck.json", "--count", "3"]));
    assert.equal(reply.setId, deck.setId);
    assert.equal(reply.revision, deck.revision + 1);
    assert.equal(reply.tracks.length, 3);
    const reserved = [deck.playing, ...deck.pinned, ...deck.skipped];
    assert.ok(reply.tracks.every(track => styles.has(track.style) && !reserved.includes(track.style)));
    const demo = JSON.parse(cli(["demo", "shoegaze", "notes"]));
    assert.equal(demo.title, "Gold Window");
    assert.ok(demo.passage.start < demo.highlight.bar);
    take[44] ^= 1;
    writeFileSync(join(dir, "line.wav"), take);
    assert.throws(() => cli(recipe.check, recipe.score), { status: 1, stderr: /SHA-256 mismatch for line\.wav/ });

    // Checking Glass Hours synthesizes the entire arrangement and effect tail.
    // Keep the shorter deadline for parser and submission commands.
    cli(["check", sample], "", 120_000);
    const inspection = JSON.parse(cli(["inspect", "-"], sample));
    assert.ok(inspection.tokens.length);
    assert.deepEqual(inspection.diagnostics, []);
    const brief = JSON.parse(cli(["dj-context", "-", "--at", "0"], sample));
    brief.sessionId = "cumulus-demo";
    writeFileSync(join(dir, "brief.json"), JSON.stringify(brief));
    for (const [style, seed] of [["club", "7"], ["lofi", "29"]]) {
      const id = "take-" + seed;
      const next = cli(["new", "--context", "brief.json", "--style", style, "--seed", seed]);
      // The published score exercised the full audio renderer above.
      // Inspect the complete generated score without rendering a second mix.
      const analysis = JSON.parse(cli(["inspect", "-"], next));
      assert.ok(analysis.tokens.length);
      assert.deepEqual(analysis.diagnostics, []);
      const input = seed === "7" ? "-" : next;
      const submit = () => cli(["submit", input, "--context", "brief.json", "--id", id], input === "-" ? next : "");
      const url = new URL(submit());
      assert.equal(url.origin, "https://vapor.town");
      assert.match(url.pathname, /^\/music\/v19\./);
      assert.equal(url.pathname, new URL(next).pathname);
      assert.equal(url.searchParams.get("submit"), "1");
      assert.equal(url.searchParams.get("session"), brief.sessionId);
      assert.equal(url.searchParams.get("id"), id);
      assert.equal(submit(), url.href);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
