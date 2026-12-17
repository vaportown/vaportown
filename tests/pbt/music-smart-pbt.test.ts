// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
// @ts-expect-error The engine is plain JavaScript.
import * as music from "vapor-music";
const { compactPlan, studentSystem } = music;
import {
  MODEL, MAX_TOKENS, TUNED, appConfigFor, smartOffered, continuePlan, keepsOpening, createSmartComposer, hasWebGPU, isAbort, readReply, scoreSeed,
} from "../../apps/web/music/open/smart.mjs";

const { normalizePlan, planGrammar, continueGrammar, composeFromPlan, check, planSchema } = music;
type Request = { messages: { role: string; content: string }[]; temperature: number; max_tokens: number; response_format: { type: string; grammar: string }; extra_body: { enable_thinking: boolean } };
type Reply = { choices: { message: { content: string }; finish_reason: string }[] };

const sample = {
  title: "Grey Fugue", styles: [{ style: "baroque", weight: 0.7 }, { style: "lofi", weight: 0.3 }],
  mood: { energy: 0.2, valence: -0.5, space: 0.3, density: 0.2, complexity: 0.6, warmth: 0.1 }, tempo: 84, tonic: "D", mode: "minor", meter: "4/4",
  band: [{ role: "lead", instrument: "violin" }, { role: "bass", instrument: "cello" }, { role: "pad", instrument: "strings" }],
  sections: [{ role: "intro", bars: 4, energy: 0.2, play: ["pad"] }, { role: "theme", bars: 8, energy: 0.5, play: ["lead", "bass", "pad"] }],
};
const reply = (content: string, finish_reason = "stop"): Reply => ({ choices: [{ message: { content }, finish_reason }] });

/** A WebLLM-shaped engine that answers from a script and records what it was asked. */
function fakeEngine(answers: Array<(request: Request) => Reply | Promise<Reply>>) {
  const requests: Request[] = [];
  let interrupts = 0, unloaded = 0, release: (() => void) | null = null;
  return {
    requests, get interrupts() { return interrupts; }, get unloaded() { return unloaded; },
    chat: { completions: { create: async (request: Request) => { requests.push(request); const next = answers.shift(); if (!next) throw new Error("no answer scripted"); return next(request); } } },
    // A real engine ends the running request early, with whatever it had written.
    interruptGenerate() { interrupts++; release?.(); },
    hang: () => new Promise<Reply>(resolve => { release = () => resolve(reply("{\"tit", "abort")); }),
    unload: async () => { unloaded++; },
  };
}
async function ready(engine: ReturnType<typeof fakeEngine>, options: Record<string, unknown> = {}) {
  const smart = createSmartComposer({ music: async () => music, load: async () => engine, ...options });
  await smart.load();
  return smart;
}

test("a request is the training format, constrained by the plan grammar", async () => {
  const engine = fakeEngine([() => reply("<think>\n\n</think>\n\n" + JSON.stringify(sample))]);
  const smart = await ready(engine);
  assert.equal(smart.state, "ready");
  const plan = await smart.plan("  a melancholy baroque fugue  ", { temperature: 0.8 });
  const [request] = engine.requests;
  assert.deepEqual(request.messages, [{ role: "system", content: studentSystem }, { role: "user", content: "a melancholy baroque fugue" }]);
  assert.deepEqual(request.response_format, { type: "grammar", grammar: planGrammar() });
  assert.equal(request.max_tokens, MAX_TOKENS);
  assert.equal(request.temperature, 0.8);
  assert.equal(request.extra_body.enable_thinking, false);
  assert.deepEqual(plan, normalizePlan(sample));
});

test("edits and continuations send the plan compactly, as the student was trained", async () => {
  const plan = normalizePlan(sample);
  const more = { why: "build to a climax", sections: [{ role: "development", bars: 8, energy: 0.8, play: ["lead", "bass", "kazoo"] }] };
  const engine = fakeEngine([() => reply(JSON.stringify({ ...sample, mood: { ...sample.mood, valence: -0.9 } })), () => reply(JSON.stringify(more))]);
  const smart = await ready(engine);
  const darker = await smart.edit(plan, "make it darker");
  assert.equal(darker.mood.valence, -0.9);
  assert.equal(engine.requests[0].messages[1].content, `PLAN ${JSON.stringify(compactPlan(plan))}\nEDIT make it darker`);
  const next = await smart.continueFrom(plan);
  assert.equal(engine.requests[1].messages[1].content, `PLAN ${JSON.stringify(compactPlan(plan))}\nCONTINUE`);
  assert.deepEqual(engine.requests[1].response_format, { type: "grammar", grammar: continueGrammar() });
  assert.equal(next.why, "build to a climax");
  assert.deepEqual(next.sections[0].play, ["lead", "bass"], "unknown roles are dropped by normalizePlan");
});

test("anything that is not a usable plan throws, so the caller falls back", async () => {
  const bad: Array<[string, Reply]> = [
    ["truncated", reply("{\"title\":\"Gr", "length")],
    ["not JSON", reply("Sure! Here is a plan")],
    ["empty", reply("<think>\n\n</think>\n\n")],
    ["no sections", reply(JSON.stringify({ ...sample, sections: [] }))],
    ["no choices", { choices: [] } as unknown as Reply],
  ];
  for (const [why, answer] of bad) {
    const smart = await ready(fakeEngine([() => answer]));
    await assert.rejects(smart.plan("anything"), Error, why);
  }
  const unloaded = createSmartComposer({ music: async () => music, load: async () => fakeEngine([]) });
  await assert.rejects(unloaded.plan("anything"), /not loaded/);
});

test("the newest request wins: the one before it is interrupted and rejects as an abort", async () => {
  const engine = fakeEngine([]);
  engine.chat.completions.create = async (request: Request) => {
    engine.requests.push(request);
    return engine.requests.length === 1 ? engine.hang() : reply(JSON.stringify({ ...sample, title: "Second" }));
  };
  const smart = await ready(engine);
  const first = smart.plan("first");
  await new Promise(resolve => setImmediate(resolve));
  const second = smart.plan("second");
  await assert.rejects(first, (error: Error) => isAbort(error));
  assert.equal((await second).title, "Second");
  assert.equal(engine.interrupts, 1);
  assert.equal(engine.requests.length, 2, "the second request waited for the first to stop, then ran");
});

test("a request that never finishes times out, and a caller's signal cancels", async () => {
  const engine = fakeEngine([() => engine.hang(), () => engine.hang()]);
  const smart = await ready(engine, { timeout: 15 });
  await assert.rejects(smart.plan("slow"), (error: Error) => error.name === "TimeoutError");
  const patient = await ready(engine, { timeout: 60_000 });
  const stop = new AbortController();
  const pending = patient.plan("cancel me", { signal: stop.signal });
  stop.abort();
  await assert.rejects(pending, (error: Error) => isAbort(error));
});

test("loading fails cleanly, and disposing frees the engine", async () => {
  const broken = createSmartComposer({ music: async () => music, load: async () => { throw new Error("out of GPU memory"); } });
  await assert.rejects(broken.load(), /GPU memory/);
  assert.equal(broken.state, "off", "a failed load can be tried again");
  const old = createSmartComposer({ music: async () => ({ ...music, composeFromPlan: undefined }), load: async () => fakeEngine([]) });
  await assert.rejects(old.load(), /cannot compose from a plan/);
  const progress: number[] = [];
  const engine = fakeEngine([]);
  const smart = createSmartComposer({
    music: async () => music, onProgress: ({ progress: p }) => progress.push(p),
    load: async ({ onProgress }) => { onProgress({ progress: 0.5, text: "Fetching" }); onProgress({ progress: 7, text: "" }); return engine; },
  });
  assert.equal(smart.load(), smart.load(), "one load at a time");
  await smart.load();
  assert.deepEqual(progress, [0.5, 1]);
  await smart.dispose();
  assert.equal(engine.unloaded, 1);
  assert.equal(smart.state, "off");
});

test("WebGPU detection needs an adapter with half-precision shaders, and the app config carries the model's stop tokens", async () => {
  assert.equal(await hasWebGPU(undefined), false);
  assert.equal(await hasWebGPU({ gpu: { requestAdapter: async () => null } }), false);
  assert.equal(await hasWebGPU({ gpu: { requestAdapter: async () => { throw new Error("blocked"); } } }), false);
  assert.equal(await hasWebGPU({ gpu: { requestAdapter: async () => ({ features: new Set()}) } }), false);
  assert.equal(await hasWebGPU({ gpu: { requestAdapter: async () => ({ features: new Set(["shader-f16"]) }) } }), true);
  const [record] = appConfigFor(MODEL).model_list;
  assert.deepEqual(record, {
    model: MODEL.weights, model_id: MODEL.id, model_lib: MODEL.lib,
    overrides: { context_window_size: 4096, conv_config: { stop_token_ids: [151643, 151645] } },
    required_features: ["shader-f16"],
  });
});

// Plans built from the schema's own vocabulary.
const props = planSchema.properties;
const sectionProps = props.sections.items.properties;
const roles: string[] = props.band.items.properties.role.enum;
const arbitraryPlan = fc.record({
  title: fc.stringMatching(/^[A-Za-z][A-Za-z ]{0,20}$/),
  styles: fc.array(fc.record({ style: fc.constantFrom(...(props.styles.items.properties.style.enum as string[])), weight: fc.double({ min: 0.05, max: 1, noNaN: true }) }), { minLength: 1, maxLength: 3 }),
  mood: fc.record(Object.fromEntries(["energy", "valence", "space", "density", "complexity", "warmth"].map(axis => [axis, fc.double({ min: -1, max: 1, noNaN: true })]))),
  tempo: fc.integer({ min: 50, max: 180 }), tonic: fc.constantFrom(...(props.tonic.enum as string[])), mode: fc.constantFrom(...(props.mode.enum as string[])),
  meter: fc.constantFrom("4/4", "3/4", "6/8"),
  band: fc.uniqueArray(fc.record({ role: fc.constantFrom(...roles), instrument: fc.constantFrom(...(props.band.items.properties.instrument.enum as string[])) }), { minLength: 2, maxLength: 5, selector: seat => seat.role }),
  sections: fc.array(fc.record({ role: fc.constantFrom(...(sectionProps.role.enum as string[])), bars: fc.integer({ min: 2, max: 8 }), energy: fc.double({ min: 0, max: 1, noNaN: true }), play: fc.uniqueArray(fc.constantFrom(...roles), { minLength: 1, maxLength: 4 }) }), { minLength: 2, maxLength: 4 }),
});

test("the reply's JSON survives a leading think block, and a compact plan has no empty fields", () => {
  fc.assert(fc.property(arbitraryPlan, fc.constantFrom("", "<think>\n\n</think>\n\n", "  <think>\nhmm\n</think>"), (raw, lead) => {
    const plan = normalizePlan(raw);
    const text = JSON.stringify(compactPlan(plan));
    assert.equal(JSON.stringify(readReply(lead + text)), text);
    // A title can contain the letters “null”. Inspect the parsed values.
    const decoded = JSON.parse(text, (key, value: unknown) => {
      assert.notEqual(value, null, text);
      if (Array.isArray(value)) assert.notEqual(value.length, 0, text);
      if (key === "title") assert.notEqual(value, "", text);
      return value;
    });
    assert.deepEqual(normalizePlan(decoded).sections.map((s: { role: string }) => s.role), plan.sections.map((s: { role: string }) => s.role));
  }), {
    numRuns: 80,
    examples: [[{ ...sample, title: "anull" }, ""]],
  });
});

test("a matching section name and start cannot hide a shortened bar, a changed note, or a moved player", () => {
  const score = (intro: string, parts = "p:piano") => check("v19.Take/tempo=120/" + parts +
    "/A=chords:C;" + intro + "/B=chords:G;p:x/C=chords:F;p:x/form=A.B.C").performance;
  const intro = "p:K1234;bars:2";
  const before = check("v19.Take/tempo=120/p:piano/A=chords:C;" + intro + "/B=chords:G;p:x;into:fade/form=A.B").performance;
  assert.ok(keepsOpening(before, score(intro)));
  assert.equal(keepsOpening(before, before), false);
  assert.equal(keepsOpening(before, score("p:K1234;bars:1")), false);
  assert.equal(keepsOpening(before, score("p:K1235;bars:2")), false);
  assert.equal(keepsOpening(before, score(intro, "pad:epiano/p:piano")), false);
  assert.equal(keepsOpening(before, score("p:K1234;bars:2;q:K1", "p:piano/q:flute")), false);
});

test("near ten minutes the continuation shortens its own last section and leaves the playing bars intact", () => {
  const section = (role: string, bars: number) => ({ role, bars, play: ["lead"], energy: .6 });
  const plan = normalizePlan({ ...sample, tempo: 40, meter: "12/8", sections: [section("intro", 32), section("verse", 32)] });
  const more = { sections: [section("chorus", 4), section("outro", 16)] };
  const result = continuePlan(plan, more, normalizePlan);
  assert.deepEqual(result.sections.map((s: { bars: number }) => s.bars), [32, 32, 2]);
  assert.deepEqual(result.sections.slice(0, 2), plan.sections);
  assert.equal(more.sections[0].bars, 4, "the proposal remains available for another draft");
  assert.deepEqual(continuePlan(result, more, normalizePlan).sections, result.sections);
  const score = composeFromPlan(result, { seed: 22 });
  assert.equal(check(score.text).performance.seconds, 594);
});

test("a continuation keeps every note before the plan's last section, so Extend can append it while playing", () => {
  const sax = {
    title: "A", styles: [{ style: "jazz", weight: 1 }], tempo: 50, tonic: "C", mode: "major", meter: "4/4",
    mood: { energy: 0, valence: 0, space: 0, density: 0, complexity: 0, warmth: 0 },
    band: [{ role: "bass", instrument: "barisax" }, { role: "lead", instrument: "piano" }],
    sections: [{ role: "pre", bars: 2, energy: 0, play: ["bass"] }, { role: "intro", bars: 2, energy: 0, play: ["lead"] }],
  };
  const more = { ...sax, sections: [sax.sections[1], { ...sax.sections[1], play: ["bass", "lead"] }] };
  fc.assert(fc.property(arbitraryPlan, arbitraryPlan, fc.nat(1e6), (raw, other, asked) => {
    const plan = normalizePlan(raw);
    const piece = composeFromPlan(plan, { seed: asked, drafts: 3 });
    const seed = scoreSeed(piece.text);
    assert.equal(composeFromPlan(plan, { seed, drafts: 1 }).text, piece.text, "the score's seed reproduces the chosen draft");
    const longer = composeFromPlan(continuePlan(plan, normalizePlan({ ...plan, sections: other.sections }), normalizePlan), { seed, drafts: 1 }).text;
    const before = check(piece.text).performance, after = check(longer).performance;
    const seam = before.sections.at(-1).start;
    // The player's stream switches scores at the first scene whose name or timing differs, so those must agree before the seam.
    type Scene = { name: string; start: number; end: number };
    const scenes = (performance: { sections: Scene[] }) => performance.sections.filter(s => s.end <= seam + 1e-6).map(s => [s.name, s.start.toFixed(4), s.end.toFixed(4)].join(":"));
    assert.deepEqual(scenes(after), scenes(before));
    // And every note before it is the same note on the same part (parts are matched by id: a longer piece may declare more).
    // Notes are picked by section, as the player keeps them: humanising may start a later section's note a hair early.
    type Note = { t: number; d: number; pitch: number; vel: number; part: number; section: number };
    type Performance = { events: Note[]; parts: { id: string }[] };
    const last = before.sections.length - 1;
    const notes = (performance: Performance) => performance.events.filter(e => e.section < last)
      .map(e => [performance.parts[e.part].id, e.t.toFixed(4), e.pitch, e.d.toFixed(4), e.vel].join(":")).sort();
    assert.deepEqual(notes(after), notes(before));
    assert.ok(after.sections.length > before.sections.length);
    assert.ok(keepsOpening(before, after));
  }), { numRuns: 40, examples: [[sax, more, 622915]] });
});

test("the smart composer is offered only once tuned, or on a page opened with ?smart=1", () => {
  assert.equal(smartOffered({ search: "?smart=1" }), true);
  assert.equal(smartOffered({ search: "" }), TUNED);
  assert.equal(smartOffered({ search: "?smart=0&mix=lofi" }), TUNED);
});
