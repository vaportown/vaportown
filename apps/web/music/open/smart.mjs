// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The smart composer: a small language model, run on this device's GPU by WebLLM, writes a plan
// (styles, mood, key, band and form), and the engine composes every note from it.
// Nothing here loads until the listener opts in. Every failure throws, so the caller can fall back
// to the browser's own model or the word list.

/** The one model the page loads. Swap all four fields together: stop tokens belong to the tokenizer. */
export const MODEL = {
  id: 'Qwen3-1.7B-q4f16_1-MLC',
  weights: 'https://huggingface.co/mlc-ai/Qwen3-1.7B-q4f16_1-MLC',
  // Pinned to a commit, so the library cannot change under the page.
  lib: 'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/146ed9cd4b4062e967b017fd2291f7106b50599f/web-llm-models/v0_2_87/base/Qwen3-1.7B-q4f16_1_cs1k-webgpu.wasm',
  // Qwen3's <|endoftext|> and <|im_end|>, from the model's mlc-chat-config.json (conv template qwen3).
  stopTokens: [151643, 151645],
};

/**
 * Whether the page offers the smart composer. It waits for the fine-tuned model: until then the stock model
 * only answers a page opened with ?smart=1, for testing.
 */
export const TUNED = false;
export function smartOffered(location = globalThis.location) {
  return TUNED || new URLSearchParams(location?.search ?? '').get('smart') === '1';
}

export const TIMEOUT_MS = 30000, MAX_TOKENS = 1200;

// The request format is the training format. The engine holds it (studentSystem, userFor), so the model is asked
// exactly as it learned.

/** WebLLM's app config for one model: a 4K context and the model's own stop tokens. */
export function appConfigFor(model = MODEL) {
  return {
    model_list: [{
      model: model.weights, model_id: model.id, model_lib: model.lib,
      overrides: {context_window_size: 4096, conv_config: {stop_token_ids: model.stopTokens}},
      // The q4f16 weights need half-precision shaders.
      required_features: ['shader-f16'],
    }],
  };
}

/** Whether this browser can run the model: WebGPU, an adapter, and half-precision shaders (checked before any download). */
export async function hasWebGPU(nav = globalThis.navigator) {
  if (!nav?.gpu?.requestAdapter) return false;
  try { const adapter = await nav.gpu.requestAdapter(); return Boolean(adapter?.features?.has?.('shader-f16')); } catch { return false; }
}

/** Whether the model's weights are already in this browser's cache (so loading needs no download). */
export async function modelCached(model = MODEL) {
  try {
    const webllm = await import(new URL('../runtime/webllm.mjs', import.meta.url).href);
    return await webllm.hasModelInCache(model.id, appConfigFor(model));
  } catch { return false; }
}

const failure = (message, name) => {
  const error = typeof DOMException === 'function' ? new DOMException(message, name) : Object.assign(new Error(message), {name});
  return error;
};
export const isAbort = error => error?.name === 'AbortError';

/** The JSON in a reply. Qwen3 may lead with an empty `<think>` block even with thinking off. */
export function readReply(content) {
  const text = String(content ?? '').replace(/^\s*<think>[\s\S]*?<\/think>\s*/, '').trim();
  if (!text) throw new Error('The smart composer wrote nothing');
  return JSON.parse(text);
}

/** Load WebLLM from the asset tree and the model into it. Unloading the engine aborts a download in progress. */
async function loadWebLLM({model, onProgress, signal}) {
  const webllm = await import(new URL('../runtime/webllm.mjs', import.meta.url).href);
  if (signal.aborted) throw failure('Cancelled', 'AbortError');
  // What CreateMLCEngine does, with a handle to unload so cancelling stops the download.
  const engine = new webllm.MLCEngine({appConfig: appConfigFor(model), initProgressCallback: report => onProgress(report)});
  const stop = () => { engine.unload().catch(() => {}); };
  signal.addEventListener('abort', stop, {once: true});
  try { await engine.reload(model.id); } finally { signal.removeEventListener('abort', stop); }
  // A cancel after the downloads (while shaders compile) lets the load finish; free the GPU memory it took.
  if (signal.aborted) { await engine.unload().catch(() => {}); throw failure('Cancelled', 'AbortError'); }
  return engine;
}

/**
 * The smart composer. `music` loads the engine's plan functions (normalizePlan, planGrammar, continueGrammar,
 * composeFromPlan); `load` loads a WebLLM-shaped engine. Tests pass both.
 */
export function createSmartComposer({
  music = () => import('../index.mjs'), load = loadWebLLM, model = MODEL,
  timeout = TIMEOUT_MS, onProgress = () => {}, setTimer = setTimeout, clearTimer = clearTimeout,
} = {}) {
  let engine = null, lib = null, loading = null, loadStop = null, state = 'off', current = null;
  let tail = Promise.resolve();
  const grammars = {};

  async function start() {
    const stop = loadStop = new AbortController();
    state = 'loading';
    try {
      const found = await music();
      if (!['normalizePlan', 'planGrammar', 'continueGrammar', 'composeFromPlan'].every(name => typeof found?.[name] === 'function')
        || typeof found?.studentSystem !== 'string' || typeof found?.userFor?.compose !== 'function')
        throw new Error('This engine cannot compose from a plan');
      const loaded = await load({model, signal: stop.signal, onProgress: report => {
        if (!stop.signal.aborted) onProgress({progress: Math.max(0, Math.min(1, Number(report?.progress) || 0)), text: String(report?.text ?? '')});
      }});
      if (stop.signal.aborted) { await loaded?.unload?.(); throw failure('Cancelled', 'AbortError'); }
      lib = found; engine = loaded; state = 'ready';
      return api;
    } catch (error) {
      if (loadStop === stop) { state = 'off'; loading = null; loadStop = null; }
      throw error;
    }
  }

  /** One generation at a time; a newer call aborts the one before it. Resolves to the parsed JSON. */
  async function generate(ask, grammarKind, {temperature = 0, signal} = {}) {
    if (state !== 'ready') throw new Error('The smart composer is not loaded');
    // The request is written from the loaded engine's format, so it is only built once the engine is here.
    const user = ask(lib.userFor);
    const own = engine;
    current?.abort(failure('A newer request replaced this one', 'AbortError'));
    const control = current = new AbortController();
    const relay = () => control.abort(signal.reason ?? failure('Cancelled', 'AbortError'));
    if (signal?.aborted) relay(); else signal?.addEventListener('abort', relay, {once: true});
    const timer = setTimer(() => control.abort(failure('The smart composer took too long', 'TimeoutError')), timeout);
    const stopped = new Promise((_, reject) => {
      if (control.signal.aborted) reject(control.signal.reason);
      control.signal.addEventListener('abort', () => { reject(control.signal.reason); own.interruptGenerate?.(); }, {once: true});
    });
    stopped.catch(() => {});
    // The engine runs one request at a time: wait for the previous one to finish (or stop) before starting.
    const turn = tail.then(() => {
      if (control.signal.aborted) return null;
      grammars[grammarKind] ??= grammarKind === 'plan' ? lib.planGrammar() : lib.continueGrammar();
      return own.chat.completions.create({
        messages: [{role: 'system', content: lib.studentSystem}, {role: 'user', content: user}],
        temperature, max_tokens: MAX_TOKENS, stream: false,
        response_format: {type: 'grammar', grammar: grammars[grammarKind]},
        extra_body: {enable_thinking: false},
      });
    });
    tail = turn.then(() => {}, () => {});
    try {
      const reply = await Promise.race([turn, stopped]);
      if (control.signal.aborted) throw control.signal.reason;
      const choice = reply?.choices?.[0];
      if (choice?.finish_reason === 'length') throw new Error('The smart composer ran out of room');
      return readReply(choice?.message?.content);
    } finally {
      clearTimer(timer);
      signal?.removeEventListener('abort', relay);
      if (current === control) current = null;
    }
  }

  /** A normalized plan with at least one section, or a throw. */
  function planned(raw) {
    const plan = lib.normalizePlan(raw);
    if (!plan.sections.length) throw new Error('The plan has no sections');
    return plan;
  }

  const api = {
    get state() { return state; },
    get music() { return lib; },
    /** Load the library and the model (cached by WebLLM after the first time). Safe to call again. */
    load() { return loading ??= start(); },
    /** A plan for the words. */
    async plan(prompt, options = {}) {
      const words = String(prompt ?? '').trim();
      if (!words) throw new Error('Nothing to compose from');
      return planned(await generate(format => format.compose(words), 'plan', options));
    },
    /** The plan, changed as asked: "make it darker". */
    async edit(plan, request, options = {}) {
      const words = String(request ?? '').trim();
      if (!words) throw new Error('Nothing to change');
      return planned(await generate(format => format.edit(plan, words), 'plan', options));
    },
    /** Sections that carry the plan on, and why: {why, sections}. */
    async continueFrom(plan, options = {}) {
      const raw = await generate(format => format.continue(plan), 'continue', options);
      const sections = lib.normalizePlan({...plan, sections: Array.isArray(raw?.sections) ? raw.sections : []}).sections;
      if (!sections.length) throw new Error('The continuation has no sections');
      return {why: typeof raw.why === 'string' ? raw.why.slice(0, 120) : '', sections};
    },
    /** Stop the generation in progress, if any. */
    cancel() { current?.abort(failure('Cancelled', 'AbortError')); },
    /** Stop everything and free the GPU. */
    async dispose() {
      api.cancel();
      loadStop?.abort(failure('Cancelled', 'AbortError'));
      const old = engine;
      engine = null; lib = null; loading = null; loadStop = null; state = 'off';
      await old?.unload?.();
    },
  };
  return api;
}

/** The score text's seed, which `composeFromPlan` writes as `seed=N`; drafts may move it off the one asked for. */
export const scoreSeed = text => {
  const found = /(?:^|\/)seed=(\d+)(?:\/|$)/.exec(String(text));
  return found ? Number(found[1]) : null;
};

/** A long plan is normally scaled as a whole. Spend the remaining
 * space on the new material without shortening a bar already heard. */
export function continuePlan(plan, continuation, normalize) {
  const sections = plan.sections.slice();
  for (const section of continuation.sections) {
    const fits = bars => {
      const trial = [...sections, {...section, bars}];
      const scored = normalize({...plan, sections:trial}).sections;
      return scored.length === trial.length && scored.every((s, i) => s.bars === trial[i].bars);
    };
    if (fits(section.bars)) { sections.push(section); continue; }
    // At the limit keep the longest playable prefix of this section.
    let lo = 1, hi = section.bars;
    while (hi - lo > 1) {
      const mid = Math.floor((hi + lo) / 2);
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    if (lo > 1) sections.push({...section, bars:lo});
    break;
  }
  return {...plan, sections};
}

/** Stop at the old final section, where a continuation can change the ending.
 * A pickup may start a little early, so compare by section, not clock time. */
export function keepsOpening(before, after) {
  const last = before.sections.length - 1;
  if (last < 0 || after.sections.length <= before.sections.length) return false;
  for (let i = 0; i < last; i++) {
    const a = before.sections[i], b = after.sections[i];
    if (a.name !== b.name || a.into !== b.into || Math.abs(a.start - b.start) > 1e-6 || Math.abs(a.end - b.end) > 1e-6) return false;
  }
  let j = 0;
  for (const a of before.events) {
    if (a.section >= last) continue;
    while (after.events[j]?.section >= last) j++;
    const b = after.events[j++];
    if (!b || a.section !== b.section || a.t !== b.t || a.d !== b.d || a.pitch !== b.pitch ||
        a.vel !== b.vel || a.lane !== b.lane || a.ring !== b.ring) return false;
    const p = before.parts[a.part], q = after.parts[b.part];
    if (p.id !== q.id || p.inst !== q.inst || (!p.hidden && a.part !== b.part)) return false;
  }
  for (; j < after.events.length; j++) if (after.events[j].section < last) return false;
  return true;
}
