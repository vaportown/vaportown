// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The player. The address is the score: it is read from the URL, played, drawn,
// and mixed into the next score ahead of time when Auto-DJ is on.
import {scoreURL, check, generate, surprise, evolve, styles, styleNames, interpret, mergeIntent, intentSchema, intentInstructions, trackMidi, describeSound, describeBuses, sceneChanges} from '../index.mjs';
import {createPlayback} from '../audio/play.mjs';
import {enhanceSelect} from './search-select.mjs';
import {cssColour} from './part-art.mjs';
import {createDisplay} from './display.mjs';
import {createDjDesk, receiveSubmission} from './dj-desk.mjs';
import {generateForContext, djContext} from '../track/dj.mjs';
import {randomSource} from '../compose/generate.mjs';
import {scoreEditor} from './editor.mjs';
import {loadScore} from './catalog.mjs';
import {embedCode} from './embed-code.mjs';
import {performanceFor} from '../check.mjs';
import {createLibrary} from './library.mjs';
import {createHookEditor} from './hook-editor.mjs';
import {createLiveScore} from './live.mjs';
import {scoreFromAddress, asLines, asScore, portableText, rewriteIssue, changeLabel, nextCue} from './text.mjs';
import {playerSource, save, saveScore} from './score-file.mjs';
import {measureTaps, withTempo} from './tempo.mjs';
import {createSmartComposer, hasWebGPU, isAbort, scoreSeed, continuePlan, keepsOpening, smartOffered, modelCached} from './smart.mjs';

const $ = id => document.getElementById(id), canvas = $('field');
const budget = 2000;                 // characters a piece may grow to in Extend mode before transitioning
const store = {
  get auto() { try { return localStorage.getItem('vapor-music-autoplay') === 'on'; } catch { return false; } },
  set auto(on) { try { localStorage.setItem('vapor-music-autoplay', on ? 'on' : 'off'); } catch { /* private mode */ } },
  get mode() { try { return localStorage.getItem('vapor-music-autoplay-mode') === 'extend' ? 'extend' : 'fade'; } catch { return 'fade'; } },
  set mode(value) { try { localStorage.setItem('vapor-music-autoplay-mode', value === 'extend' ? 'extend' : 'fade'); } catch { /* private mode */ } },
  get smart() { try { return localStorage.getItem('vapor-music-smart') === 'on'; } catch { return false; } },
  set smart(on) { try { localStorage.setItem('vapor-music-smart', on ? 'on' : 'off'); } catch { /* private mode */ } },
};
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
function say(message, onScore = false) {
  const status = $('status');
  status.textContent = message;
  status.dataset.onScore = String(onScore);
  clearTimeout(say.timer);
  say.timer = setTimeout(() => { status.textContent = ''; }, 4200);
}

let sourceEditor, dj, playAttempt = 0, seekAttempt = 0;
let shownSection = -1, lastTime = 0, mix = '', live, library, restartTimer;
let roll, playback, hookEditor, text = '', scoreWarning = '', track = null, performance_ = null, sound = [], changes = [], sounding = [];
let focus = null, growing = null, grownAt = Infinity, disposed = false, silent = false, raf = 0;
let autoMode = 'fade', autoDismissedForPiece = false;
// The words the listener asked for, and how they were read. Autoplay keeps following them.
let wanted = {prompt: '', intent: null, label: ''};
let promptRequest = 0, activeRead = null, stuckText = null;
// The smart composer, once the listener opts in, and the plans behind the tracks it made, by score.
let smart = null, asking = 0;                         // asking: listener requests in flight, which background growth never interrupts
const plans = new Map();
const planned = () => plans.get(text);
const smartReady = () => smart?.state === 'ready';
const pathName = {smart: 'Smart composer', nano: 'Browser model', words: 'Word list'};
const ideas = ['hyperpop, interlocking arpeggios and sliding synths', 'industrial techno, fast drums and distorted bass', 'rainy Tokyo night, Rhodes and brushes', 'euphoric deep house sunrise', 'sad piano ballad', 'jazz trio, late and smoky', 'ambient ocean, slow'];
const mainEl = document.querySelector('main');
const studioMode = mainEl?.dataset.studioMode || '';
const studioScore = mainEl?.dataset.studioScore || '';
$('lesson-open')?.addEventListener('click', () => {
  $('lesson').showModal();
  $('lesson').scrollTop = 0;
});
const tapTimes = [];
function registerTempoTap() {
  tapTimes.push(performance.now());
  if (tapTimes.length > 9) tapTimes.shift();
  const sample = measureTaps(tapTimes);
  const reading = $('tap-reading');
  if (!sample) {
    reading.textContent = 'Tap again on the next beat';
    return;
  }
  const {bpm, tempo} = sample;
  const measured = `Measured ${bpm.toFixed(1)} BPM`;
  if ($('text').value !== asLines(text)) {
    reading.textContent = measured + ' · apply your edits before changing tempo';
    return;
  }
  if (track.tempo !== tempo) open(withTempo(text, tempo), {play: playback.playing, recipe: mix});
  reading.textContent = `${measured} · score ${track.tempo} BPM`;
}
let preserveLandingUrl = Boolean(studioMode);
function releaseLandingUrl(push = false) {
  if (!preserveLandingUrl) return;
  preserveLandingUrl = false;
  if (text) { address(text, push); showTitle(); }
}

// Rename changes the title without replaying the score. Keep warnings
// about the music and check escapes against the current spelling.
function rewriteWarning() {
  return scoreWarning || rewriteIssue(text);
}

/** Take a checked score as the current one and work out what a listener is told about it. */
function adopt(result, score) {
  scoreWarning = result.warnings[0] ?? '';
  text = score; track = result.track; performance_ = result.performance; sound = describeSound(performance_);
  const {sections, events, parts} = performance_;
  changes = sections.map((sec, i) => i ? sceneChanges(track, sections[i - 1].name, sec.name).filter(c => c.kind !== 'into').map(c => c.kind === 'harmony' ? 'new chords' : changeLabel(c)) : []);
  sounding = sections.map(() => new Set());
  for (const e of events) sounding[e.section].add(parts[e.part].id);
  shownSection = -1;
}

// The musical text travels in the path. The optional recipe travels in the query
// so a shared or renamed generation can be explored with the same ingredients.
function readMix(value) {
  const names = (value || '').split('.');
  return names.length <= 2 && names.every(name => styleNames.includes(name)) ? names.join('.') : '';
}
const mixLabel = value => value ? value.split('.').map(name => styles[name].name).join(' × ') : '';
const mixFromLabel = label => readMix((label || '').split(' × ').map(part => styleNames.find(name => styles[name].name === part)).join('.'));
const recipePickers = [];
function previewRecipe() {
  const made = planned();
  if (made && wanted.by === 'smart') {
    const {plan} = made, key = [plan.tonic, plan.mode].filter(Boolean).join(' ');
    $('ingredients').textContent = [made.label, key, plan.tempo && plan.tempo + ' bpm', plan.sections.length + ' sections'].filter(Boolean).join(' · ');
    $('ingredients').title = made.label + (made.change ? ' · changed: ' + made.change : '') + ' · planned by a language model on this device, written by the engine';
    return;
  }
  if (wanted.intent) {
    const read = wanted.intent.heard.length ? wanted.intent.heard.join(' · ') : 'no words I know yet; I will choose freely';
    const by = pathName[wanted.by] ? pathName[wanted.by] + ': ' : '';
    $('ingredients').textContent = by + (wanted.label ? wanted.label + '  ·  ' : '') + 'heard ' + read;
    $('ingredients').title = 'Heard: ' + read;
    return;
  }
  const rhythm = styles[$('style').value], colour = styles[$('cross').value] || rhythm;
  const rhythmLine = rhythm ? rhythm.name + ' rhythm · ' + rhythm.tempo.join('–') + ' bpm' : 'Random rhythm and tempo';
  const harmonyLine = colour ? colour.name + ' harmony · ' + colour.space + ' reverb' : '';
  const recipe = colour ? rhythmLine + ' / ' + harmonyLine : 'Random style and tempo';
  $('ingredients').textContent = recipe;
  $('ingredients').title = recipe;
}

function composeCandidate({initial = false, related = false, camelot = false} = {}) {
  const chosenStyle = initial ? '' : $('style').value;
  const chosenCross = initial ? '' : $('cross').value;
  const activeCtx = (related || camelot) && performance_?.sections.length
    ? djContext(text, performance_, Math.min(performance_.seconds, playback.time))
    : null;
  if (wanted.intent && (!initial || wanted.fromAddress)) {
    const seed = randomSeed();
    const score = activeCtx
      ? generateForContext(activeCtx, {instrumental: true, intent: wanted.intent, seed, follow: camelot ? 'camelot' : 'exact', drafts: 3})
      : generate({instrumental: true, intent: wanted.intent, seed, drafts: 3});
    return {score, recipe: ''};
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const seed = randomSeed(), r = randomSource((seed ^ 0x5bd1e995) >>> 0), picked = surprise(seed);
    let style = chosenStyle;
    let cross = initial ? picked.with : chosenCross;
    if (!style) {
      if (camelot && activeCtx) {
        const close = styleNames.filter(name => {
          const [lo, hi] = styles[name].tempo;
          return name !== cross && activeCtx.tempo >= lo - 18 && activeCtx.tempo <= hi + 18;
        });
        const pool = close.length && r() < .82 ? close : styleNames.filter(name => name !== cross);
        style = r.pick(pool.length ? pool : styleNames);
        if (!chosenCross && r() < .32) {
          cross = r.pick(styleNames.filter(name => name !== style));
        }
      } else {
        style = picked.style;
        if (style === cross) {
          style = r.pick(styleNames.filter(name => name !== cross));
        }
      }
    }
    const score = activeCtx
      ? generateForContext(activeCtx, {
          instrumental: true,
          style,
          with: cross || undefined,
          seed,
          follow: camelot ? 'camelot' : 'exact',
        })
      : generate({instrumental: true, style, with: cross || undefined, seed});
    const recipe = [style, cross && style !== cross && cross].filter(Boolean).join('.');
    if (attempt === 2 || !track?.title || !score.startsWith('v19.' + track.title.replace(/\s+/g, '-') + '/')) {
      return {score, recipe};
    }
  }
  const seed = randomSeed(), picked = surprise(seed);
  return {score: generate({instrumental: true, style: picked.style, seed}), recipe: picked.style};
}

function fresh({initial = false, play = false, push = false, related = false} = {}) {
  const {score, recipe} = composeCandidate({initial, related, camelot: related});
  if (play && playback.playing) {
    autoDismissedForPiece = false;
    const answer = dj.queue(score, recipe, 'Generator', initial, {origin: 'explicit', mode: 'soon', replace: true});
    if (answer.status !== 'queued') say(answer.reason);
    else say('Fading into ' + answer.title + (recipe ? ' · ' + mixLabel(recipe) : wanted.label ? ' · ' + wanted.label : ''), true);
    return false;
  }
  const opened = open(score, {recipe, play, push, syncControls: initial});
  if (opened) live.generated(track, performance_, mixLabel(recipe) || wanted.label);
  return opened;
}

function queueAutoTrack({replace = false} = {}) {
  if (disposed || silent || !playback.playing || !$('autoplay').checked || autoMode !== 'fade') return false;
  if (dj.pending && (!replace || dj.pendingOrigin !== 'auto' || dj.phase === 'mixing')) return false;
  const {score, recipe} = composeCandidate({initial: false, related: true, camelot: true});
  const answer = dj.queue(score, recipe, 'Generator', false, {origin: 'auto', mode: 'outro', replace: true});
  return answer.status === 'queued';
}

function scoreUrl(next = text) {
  const url = new URL(scoreURL(next, location.origin));
  if (roll?.view === 'roll') url.searchParams.set('view', 'roll');
  if (mix) url.searchParams.set('mix', mix);
  return url;
}
function address(next, push = false) {
  if (preserveLandingUrl) return;
  const url = scoreUrl(next);
  if (location.href !== url.href) history[push ? 'pushState' : 'replaceState'](null, '', url.href);
}
function describeTempo(section) {
  const key = performance_.parts.some(p => p.kind === 'pitched') ? section?.keyLabel : '';
  $('meta').textContent = [Math.round(section?.tempo ?? track.tempo) + ' bpm', key, track.by && 'by ' + track.by].filter(Boolean).join(' · ');
}
function showTitle() {
  const title = track.title || 'Untitled';
  if (!preserveLandingUrl) document.title = title + ' · Vapor Music';
  $('title').textContent = title;
  if ($('lesson-pattern')) $('lesson-pattern').hidden = text !== studioScore;
}

/** Load a score: read it, draw it, hand it to the audio. Returns false (and says why) if it is not a score. */
function open(next, {push = false, play = false, recipe = '', syncControls = true, editing = false, mixed = null, startAt = 0} = {}) {
  seekAttempt++;
  const keepDraft = mixed && $('text').value !== asLines(text);
  let result, source;
  try {
    result = mixed ?? check(next);
    source = playerSource(next, result);
  } catch (error) { say(error.message); return false; }
  if (!mixed) dj.beforeLoad();
  adopt(result, source);
  // A plan-made score keeps its plan under the spelling it is kept in.
  const made = plans.get(next);
  if (made && next !== text) { plans.delete(next); plans.set(text, {...made, score: text}); }
  clearTimeout(restartTimer);
  grownAt = Infinity; growing = null; focus = null; lastTime = 0; autoDismissedForPiece = false;
  live.clearWrite();
  delete canvas.dataset.chosen;
  delete canvas.dataset.grown;
  mix = readMix(recipe);
  const label = library.select(text, track, performance_, made?.label ?? mixLabel(mix));
  mix ||= mixFromLabel(label);
  $('recipe').textContent = made?.label ?? mixLabel(mix);
  if (syncControls) {
    const [style = '', cross = ''] = mix.split('.');
    $('style').value = style; $('cross').value = cross;
    for (const picker of recipePickers) picker.sync();
  }
  previewRecipe(); syncSmart();
  address(text, push);
  roll.show(performance_); roll.focus(null);
  live.load(performance_, roll.colours().map(cssColour));
  showTitle();
  const first = performance_.sections[0];
  const buses = describeBuses(track);
  describeTempo(first);
  if ($('tap-reading')) $('tap-reading').textContent = 'Tap once per beat';
  // The key to the roll names this piece's own room and echo.
  $('key-rev').textContent = 'reverb smoke: ' + (buses.space?.type ?? 'hall');
  $('key-echo').textContent = 'echo repeats: ' + ({'4': 'quarter', '8': 'eighth', '8d': 'dotted eighth', '16': 'sixteenth', '4d': 'dotted quarter', '8t': 'eighth triplet', '4t': 'quarter triplet', '2': 'half'}[buses.echo?.time] ?? buses.echo?.time ?? 'eighth');
  drawParts(); drawTimeline();
  if (!keepDraft) {
    if (!editing || !sourceEditor.enhanced) showWarnings(result.warnings);
    sourceEditor.setSource(asLines(text), !editing);
  }
  fit();
  canvas.dataset.score = text; canvas.dataset.scenes = String(performance_.sections.length);
  if (track.auto?.some(p => p.name === 'off')) setAuto(false, false);
  else if (track.auto?.some(p => p.name === 'extend')) setAutoMode('extend', false);
  // A link with no music in it yet is shown as text, with what is wrong, so it can be put right here.
  silent = !performance_.events.length;
  canvas.dataset.silent = String(silent);
  const wasPlaying = playback.playing;
  if (silent) {
    void pauseOwned();
    playback.text = null;
    $('now').textContent = 'Nothing plays yet';
    $('next').textContent = $('next').title = '';
    editor(true);
    return true;
  }
  playback.text = text;
  if (!mixed) {
    playback.load(text, startAt);
    if (play || wasPlaying) void playOwned();
  }
  dj.refresh(true);
  return true;
}

function drawParts() {
  const colours = roll.colours(), list = $('parts');
  list.replaceChildren(...performance_.parts.filter(part => !part.hidden).map(part => {
    const item = document.createElement('li'), button = document.createElement('button');
    button.type = 'button'; button.dataset.part = String(part.index); button.setAttribute('aria-pressed', 'false');
    button.style.setProperty('--part', cssColour(colours[part.index]));
    button.innerHTML = '<b></b><span></span><small></small>';
    button.children[1].textContent = part.id; button.title = part.name;
    button.onclick = () => {
      focus = focus === part.index ? null : part.index;
      roll.focus(focus);
      for (const other of list.querySelectorAll('button')) other.setAttribute('aria-pressed', String(Number(other.dataset.part) === focus));
    };
    item.append(button);
    return item;
  }));
}
// The words under each part's name: which effects are on it right now, in the roll's own vocabulary.
const effectNames = {lp: 'filter', hp: 'thin', drive: 'drive', crush: 'crush', cho: 'chorus', pha: 'phaser', fla: 'flanger', rotary: 'rotary', trem: 'tremolo',
  stut: 'stutter', duck: 'duck', rev: 'reverb', dly: 'echo', grain: 'cloud', wow: 'wow', apan: 'autopan'};
function describeParts(sectionIndex, playing) {
  for (const button of $('parts').querySelectorAll('button')) {
    const index = Number(button.dataset.part), part = performance_.parts[index], table = sound[index]?.[sectionIndex] ?? {};
    const slight = name => (name === 'rev' && Math.max(...table[name]) < 12) || (name === 'dly' && Math.max(...table[name]) < 8);
    const words = Object.keys(table).filter(name => effectNames[name] && !slight(name)).map(name => effectNames[name]
      + (table[name][0] !== table[name][1] ? (table[name][1] > table[name][0] ? ' ↗' : ' ↘') : ''));
    const on = playing.has(part.id);
    button.classList.toggle('resting', !on);
    const line = on ? words.join(' · ') || part.name : 'resting';
    if (button.children[2].textContent !== line) {
      button.children[2].textContent = line;
      button.title = line === part.name ? line : part.name + ' · ' + line;
    }
  }
}

function drawTimeline() {
  const strip = $('timeline'), total = performance_.seconds || 1;
  strip.replaceChildren(...performance_.sections.map((sec, i) => {
    const cell = document.createElement('button');
    cell.type = 'button'; cell.tabIndex = -1; cell.dataset.index = String(i);
    cell.setAttribute('aria-label', sec.name);
    const name = document.createElement('span'), abbreviation = document.createElement('span');
    name.className = 'scene-name'; name.textContent = sec.name;
    abbreviation.className = 'scene-short'; abbreviation.textContent = sec.name.slice(0, 2);
    cell.append(name, abbreviation);
    cell.style.flexGrow = String((sec.end - sec.start) / total);
    if (sec.start >= grownAt) cell.classList.add('grown');
    cell.title = sec.name + ' · ' + sec.chords.map(c => c.name).filter((name, n, all) => name !== all[n - 1]).join(' ');
    cell.onclick = () => seek(sec.start);
    return cell;
  }), Object.assign(document.createElement('i'), {id: 'playhead'}));
}
function showWarnings(warnings) {
  $('warnings').replaceChildren(...warnings.map(warning => Object.assign(document.createElement('li'), {textContent: warning})));
  $('edit').classList.toggle('warned', warnings.length > 0);
}

async function seek(seconds) {
  if (silent || !Number.isFinite(seconds)) return;
  const attempt = ++seekAttempt;
  autoDismissedForPiece = false;
  const at = Math.max(0, Math.min(performance_.seconds - .05, seconds));
  if (autoMode === 'extend') await growFrom(at);
  if (attempt !== seekAttempt || disposed) return;
  dj.beforeLoad();
  playback.text = text; playback.load(text, at);
}

// ---- autoplay: by default ('fade'), prepare the next track ahead of time and crossfade cleanly.
// In 'extend' mode, write one more scene onto the current score before it runs out.
function syncModeButtons() {
  canvas.dataset.automode = autoMode;
  $('mode-fade')?.setAttribute('aria-pressed', String(autoMode === 'fade'));
  $('mode-extend')?.setAttribute('aria-pressed', String(autoMode === 'extend'));
}
function setAutoMode(nextMode, remember = true) {
  autoMode = nextMode === 'extend' ? 'extend' : 'fade';
  if (remember) store.mode = autoMode;
  syncModeButtons();
  if (autoMode === 'extend' && dj?.pendingOrigin === 'auto' && dj.phase !== 'mixing') {
    dj.cancel(false);
  } else if (autoMode === 'fade' && playback?.playing && $('autoplay').checked) {
    autoDismissedForPiece = false;
    maintainContinuity(playback.time);
  }
}
function setAuto(on, remember = true) {
  $('autoplay').checked = on;
  if (remember) store.auto = on;
  canvas.dataset.autoplay = String(on);
  if (!on && dj?.pendingOrigin === 'auto' && dj.phase !== 'mixing') {
    dj.cancel(false);
  } else if (on) {
    autoDismissedForPiece = false;
    if (playback?.playing) maintainContinuity(playback.time);
  }
}
/** Ask the browser's own language model, when it has one, which way the music should go. */
async function chooser(options, context) {
  const api = globalThis.LanguageModel;
  if (!api?.availability || await api.availability() !== 'available') throw new Error('no model');
  const session = await api.create();
  try {
    const prompt = `You are the conductor of a piece called "${context.title}". It has played: ${context.form.slice(-8).join(', ')}. `
      + 'Choose what happens next. Answer with the number only.\n' + options.map((option, i) => `${i + 1}. ${option.move}: ${option.about}`).join('\n');
    const answer = await Promise.race([session.prompt(prompt), new Promise((_, reject) => setTimeout(reject, 2500, new Error('slow')))]);
    const picked = Number(String(answer).match(/\d+/)?.[0]) - 1;
    if (!(picked >= 0 && picked < options.length)) throw new Error('no answer');
    return picked;
  } finally { session.destroy?.(); }
}
// Where new scenes go: before a written ending, or after the last scene when there is none.
function seamOf({sections, seconds}) {
  const last = sections.at(-1);
  return sections.length > 1 && (last.into ?? '').split('.').includes('fade') ? last.start : seconds;
}
/** Take one more scene into the score and onto the roll. The caller tells the audio. */
function take(step, seam, chosenBy, candidates) {
  const cleanEditor = $('text').value === asLines(text);
  adopt(check(step.text), step.text);
  grownAt = Math.min(grownAt, seam);
  roll.show(performance_, {bornFrom: seam - .01, clock: globalThis.performance.now() / 1000});
  roll.focus(focus);
  live.load(performance_, roll.colours().map(cssColour));
  live.wrote(step, chosenBy, candidates);
  library.revise(text, track, performance_);
  address(text); drawTimeline();
  if (cleanEditor) sourceEditor.setSource(asLines(text));
  fit();
  canvas.dataset.score = text; canvas.dataset.scenes = String(performance_.sections.length); canvas.dataset.grown = step.scene; canvas.dataset.chosen = chosenBy;
  say(({model: 'This browser\u2019s model chose ', smart: 'The smart composer wrote '}[chosenBy] ?? 'Autoplay wrote ') + step.scene + ': ' + step.about, true);
}
/** Maintain either ahead-of-time DJ track preparation ('fade') or scene growth ('extend'). */
function maintainContinuity(now) {
  if (disposed || silent || now <= 0 || !$('autoplay').checked || !playback.playing) return;
  if (autoMode === 'fade') {
    if (dj.pending || autoDismissedForPiece || !performance_?.sections.length) return;
    const minStart = Math.min(.75, performance_.seconds * .12);
    if (now < minStart) return;
    const remaining = performance_.seconds - now;
    const lookahead = Math.max(24, Math.min(30, performance_.seconds * .45));
    if (remaining > .25 && remaining <= lookahead) {
      queueAutoTrack();
    }
    return;
  }
  void grow(now);
}
// Both forms of Extend write a formatted track. Leave a flagged score
// intact and pause extension for this song without changing preferences.
function pauseUnsafeExtension() {
  const warning = rewriteWarning();
  if (!warning) return false;
  setAuto(false, false);
  say('Extend paused. ' + warning);
  return true;
}
/** While playing in Extend mode: write the next scene early enough that it follows without a gap. */
async function grow(now) {
  if (text === stuckText) return;
  if (growing || dj.pending || !$('autoplay').checked || autoMode !== 'extend' || !playback.playing) return;
  if (pauseUnsafeExtension()) return;
  if (text.length > budget) {
    const remaining = performance_.seconds - now;
    if (remaining > .2 && remaining < 22) queueAutoTrack();
    return;
  }
  // A plan-made piece grows after its last section, which changes that section's ending, so the new music starts there.
  // The smart composer needs several seconds, so it asks once, well ahead of the seam. If that fails, is too late,
  // or is interrupted, the engine writes in passing near the seam as it does for any piece.
  const made = planned();
  if (made && smartReady() && !made.failed && performance_.sections.length > 1) {
    const seam = performance_.sections.at(-1).start, lead = seam - now;
    if (lead > 45) return;
    if (lead >= 6 && made.asked !== seam && !asking) { made.asked = seam; void growFromPlan(made, seam); return; }
    if (lead >= 6) return;
  }
  const seam = seamOf(performance_), lead = seam - now;
  const maxLead = performance_.sections.length > 2 ? 10.5 : 15;
  if (lead > maxLead || lead < 1.5) return;
  const job = {}, from = text;
  growing = job;
  try {
    let chosenBy = 'engine', candidates;
    const choose = async (options, context) => {
      candidates = options;
      const selected = await chooser(options, context);
      chosenBy = 'model';
      return selected;
    };
    const step = await evolve(from, {seed: randomSeed(), choose: globalThis.LanguageModel ? choose : null});
    if (disposed || dj.pending || growing !== job || text !== from || !$('autoplay').checked || autoMode !== 'extend' || !playback.playing || playback.time > seam - .8) return;
    if (step.text.length > budget + 400) { queueAutoTrack(); return; }
    take(step, seam, chosenBy, candidates);
    playback.text = text; playback.extend(text);
  } catch (error) {
    // A score at the length limit cannot grow; the next track takes over instead.
    if (/as long as a score can be/.test(error?.message ?? '')) {
      stuckText = from;
      const {score, recipe} = composeCandidate({related: true, camelot: true});
      dj.queue(score, recipe, 'Generator', false, {origin: 'auto', mode: 'outro', replace: true});
    } else console.warn(error);
  } finally { if (growing === job) growing = null; }
}
/** Extend mode for a plan-made piece: the model continues the plan, and the engine recomposes it with the same seed. */
async function growFromPlan(made, seam) {
  const job = {}, from = text;
  growing = job;
  try {
    const more = await smart.continueFrom(made.plan);
    const plan = continuePlan(made.plan, more, smart.music.normalizePlan);
    if (plan.sections.length <= made.plan.sections.length) throw new Error('The plan has no room for more sections');
    if (disposed || dj.pending || growing !== job || text !== from || !$('autoplay').checked || autoMode !== 'extend' || !playback.playing || playback.time > seam - .8) return;
    // One draft from the seed the piece was written with: every note before the seam stays as it was.
    const score = smart.music.composeFromPlan(plan, {instrumental: true, seed: made.seed, drafts: 1}).text;
    if (score.length > budget + 400) { queueAutoTrack(); return; }
    const after = check(score).performance;
    if (!keepsOpening(performance_, after)) throw new Error('The continuation would change music already played');
    const scene = after.sections[performance_.sections.length].name;
    plans.set(score, {...made, plan, score});
    take({text: score, scene, about: more.why || 'the plan continues'}, seam, 'smart');
    playback.text = text; playback.extend(text);
  } catch (error) {
    // The next pass writes in passing with the engine instead.
    if (!isAbort(error)) { made.failed = true; console.warn(error); }
  } finally { if (growing === job) growing = null; }
}
/**
 * Starting or jumping in Extend mode with too little written music left to extend in passing.
 */
async function growFrom(at) {
  if (growing || dj.pending || !$('autoplay').checked || autoMode !== 'extend' || text.length > budget) return false;
  if (pauseUnsafeExtension()) return false;
  const seam = seamOf(performance_);
  if (at >= seam || seam - at >= 9) return false;
  const job = {}, from = text;
  growing = job;
  try {
    const step = await evolve(from, {seed: randomSeed()});
    if (disposed || dj.pending || growing !== job || text !== from || !$('autoplay').checked || autoMode !== 'extend') return false;
    take(step, seam, 'engine');
    return true;
  } catch (error) { console.warn(error); return false; } finally { if (growing === job) growing = null; }
}

// ---- the frame
let shownChord = '';
function frame() {
  if (disposed) return;
  raf = requestAnimationFrame(frame);
  const now = playback.time, clock = globalThis.performance.now() / 1000, sections = performance_.sections;
  roll.paint(now, clock);
  dj.refresh();
  if (canvas.dataset.playing !== String(playback.playing)) {
    canvas.dataset.playing = String(playback.playing);
    dj.refresh(true);
    $('play').textContent = playback.playing ? 'Pause' : 'Play'; $('play').setAttribute('aria-pressed', String(playback.playing));
  }
  if (silent || !sections.length) return;
  let i = sections.findIndex(sec => now < sec.end);
  if (i < 0) i = sections.length - 1;
  if (!mainEl.classList.contains('watching')) live.paint(now, i, playback.playing, focus);
  if (playback.playing && now > lastTime) library.heard();
  lastTime = now;
  const sec = sections[i], chord = sec.chords.find(c => now < c.end) ?? sec.chords.at(-1);
  if (i !== shownSection || chord?.name !== shownChord) {
    shownSection = i; shownChord = chord?.name;
    const pitched = performance_.parts.some(p => p.kind === 'pitched');
    $('now').textContent = sec.name + (pitched && chord ? ' · ' + chord.name : '');
    describeTempo(sec);
    describeParts(i, sounding[i]);
    for (const cell of $('timeline').querySelectorAll('button')) cell.classList.toggle('current', Number(cell.dataset.index) === i);
    canvas.dataset.scene = sec.name;
  }
  // What is about to change, said two bars before it does.
  const next = sections[i + 1], bar = (sec.end - sec.start) / Math.max(1, sec.bars), until = sec.end - now;
  let line = '';
  if (next && until < bar * 2 + .01 && (next.name !== sec.name || changes[i + 1]?.length)) line = nextCue(next.name, changes[i + 1] ?? []);
  else if (!next && until < bar * 2) line = dj.pending ? '' : ($('autoplay').checked && !autoDismissedForPiece) ? 'Ends here. Fading into next track' : 'Ends here';
  const cue = $('next');
  if (cue.textContent !== line) {
    cue.textContent = line;
    cue.title = line;
  }
  $('playhead').style.left = (100 * Math.min(1, now / performance_.seconds)) + '%';
  $('timeline').setAttribute('aria-valuenow', String(Math.round(100 * now / performance_.seconds)));
  canvas.dataset.time = now.toFixed(2);
  maintainContinuity(now);
}

// ---- controls
async function pauseOwned() {
  const token = ++playAttempt;
  await playback.pause();
  if (token === playAttempt) dj.session.release();
  dj.refresh(true);
}
async function playOwned(prepareFrom = null) {
  const token = ++playAttempt;
  try {
    // Unlock AudioContext synchronously on the user gesture before any async lock or channel wait.
    const unlocking = playback.unlock();
    const [claim] = await Promise.all([dj.session.claim(), unlocking]);
    if (token !== playAttempt || disposed) return;
    let owner = claim;
    if (owner.status === 'busy') {
      const handoff = await dj.send(text, mix);
      if (token !== playAttempt || disposed) return;
      if (handoff.status === 'queued') {
        playback.context?.suspend?.().catch(() => {});
        return;
      }
      if (handoff.status === 'rejected' && handoff.reason !== 'no-transition-deck') {
        playback.context?.suspend?.().catch(() => {});
        return;
      }
      // Former holder is frozen in the background, interrupted, ended, or lacks a DJ deck: take over here.
      owner = await dj.session.claim({steal: true});
      if (token !== playAttempt || disposed) return;
      if (playback.context && playback.context.state !== 'running') await playback.unlock();
    }
    if (owner.status !== 'owner') {
      say('This tab could not reserve audio. Open the player in a browser with Web Locks enabled.');
      return;
    }
    if (token !== playAttempt || disposed) return;
    if (prepareFrom !== null && autoMode === 'extend' && await growFrom(prepareFrom)) {
      if (token !== playAttempt || disposed) return;
      dj.beforeLoad();
      playback.text = text;
      playback.load(text, prepareFrom);
    }
    if (token !== playAttempt || disposed) return;
    await playback.play();
    dj.refresh(true);
  } catch (error) {
    if (token === playAttempt && !playback.playing) dj.session.release();
    say(error.message);
  }
}
async function toggle() {
  if (text !== studioScore && studioMode !== 'tap-tempo') releaseLandingUrl(false);
  clearTimeout(restartTimer);
  if (silent) { editor(true); say('Nothing plays yet. The notes below say why'); return; }
  if (playback.playing) {
    if (playback.time > 0) library.heard();
    return pauseOwned();
  }
  const at = playback.ended ? 0 : playback.time;
  await playOwned(at);
}
function newPiece(related = false) {
  if (dj.phase === 'mixing') return;
  releaseLandingUrl(false);
  if (fresh({push: true, play: true, related})) say('Playing ' + track.title + (mix ? ' · ' + mixLabel(mix) : wanted.label ? ' · ' + wanted.label : ''), true);
}
const blendLabel = intent => intent.blend.slice(0, 3).map(b => (styles[b.style]?.name ?? b.style) + (intent.blend.length > 1 ? ' ' + Math.round(b.weight * 100) + '%' : '')).join(' · ');
const readings = new Map(), readBy = new WeakMap();
/** Read the words: the vocabulary always, and this browser's own language model when it has one. */
async function readPrompt(words, stop = new AbortController()) {
  const base = interpret(words);
  if (readings.has(words)) return readings.get(words);
  const api = globalThis.LanguageModel;
  if (!api?.availability) { readings.set(words, base); return base; }
  // One deadline over the whole exchange: availability, session and answer.
  const timer = setTimeout(() => stop.abort(), 4000);
  const cancelled = new Promise(resolve => stop.signal.addEventListener('abort', () => resolve(base), {once: true}));
  let session;
  const ask = (async () => {
    if (await api.availability() !== 'available' || stop.signal.aborted) return base;
    session = await api.create({signal: stop.signal, initialPrompts: [{role: 'system', content: intentInstructions()}]});
    if (stop.signal.aborted) { session.destroy?.(); session = null; return base; }
    const answer = await session.prompt(words, {responseConstraint: intentSchema, signal: stop.signal});
    const merged = mergeIntent(base, JSON.parse(String(answer)));
    readBy.set(merged, 'nano');
    return merged;
  })();
  let intent;
  try { intent = await Promise.race([ask, cancelled]); } catch { intent = base; }
  finally { clearTimeout(timer); session?.destroy?.(); }
  if (!stop.signal.aborted) readings.set(words, intent);
  return intent;
}
function setPromptRead(controller) {
  activeRead = controller;
  for (const control of [$('newscore'), ...$('ideas').querySelectorAll('button')]) control.disabled = !!controller;
}
// The listener can leave the editor without applying. Keep both the words
// and the last recipe, but never let an earlier response start a new track.
function cancelComposition() {
  promptRequest++;
  activeRead?.abort();
  setPromptRead(null);
  smart?.cancel();
}
function forgetPrompt() {
  cancelComposition();
  wanted = {prompt: '', intent: null, label: ''};
  $('prompt').value = ''; delete $('prompt').dataset.composed;
  relabel(); previewRecipe();
}
function takePromptFromAddress() {
  const words = new URLSearchParams(location.search).get('prompt')?.trim().replace(/\s+/g, ' ').slice(0, 200);
  if (!words) return false;
  const intent = interpret(words);
  wanted = {prompt: words, intent, label: intent.blend.length ? blendLabel(intent) : '', fromAddress: true, by: 'words'};
  $('prompt').value = words; $('prompt').dataset.composed = words;
  // The browser's model may read it better; later takes use that reading.
  readPrompt(words).then(read => { if (wanted.prompt === words) { wanted = {...wanted, intent: read, label: read.blend.length ? blendLabel(read) : wanted.label, by: readBy.get(read) ?? 'words'}; previewRecipe(); } });
  return true;
}
/** Compose from the prompt box: words follow the words, an empty box keeps the style pickers (or a surprise). */
async function composeFromPrompt() {
  $('by-hand').open = false;
  if (dj.phase === 'mixing') { say('Still mixing into the next track; try again in a moment'); return; }
  const words = $('prompt').value.trim().replace(/\s+/g, ' ');
  if (!words) { forgetPrompt(); newPiece(); return; }
  // With the smart composer ready, the model plans the track. If it cannot, the word list reads the words at once.
  let fallback = false;
  if (smartReady()) {
    const handled = await composeSmart(words);
    if (handled) return;
    fallback = true;
  }
  if (fallback || words !== wanted.prompt || !wanted.intent) {
    const id = ++promptRequest, stop = new AbortController();
    setPromptRead(stop);
    let intent;
    try { intent = fallback ? interpret(words) : await readPrompt(words, stop); }
    finally { if (activeRead === stop) setPromptRead(null); }
    // Newer words (or a hand-picked style) arrived while this was being read.
    if (id !== promptRequest) return;
    wanted = {prompt: words, intent, label: intent.blend.length ? blendLabel(intent) : '', by: readBy.get(intent) ?? 'words'};
    for (const select of [$('style'), $('cross')]) select.value = '';
    for (const picker of recipePickers) picker.sync();
  }
  wanted.fromAddress = false;
  $('prompt').dataset.composed = words;
  previewRecipe();
  newPiece();
  relabel();
}
/** Ask the smart composer for a plan. True when it is handled (made, or replaced by newer words); false to fall back. */
async function composeSmart(words) {
  const again = words === wanted.prompt && wanted.by === 'smart';
  const id = ++promptRequest;
  $('ingredients').textContent = 'Smart composer: planning \u201c' + words + '\u201d';
  let plan;
  asking++;
  try { plan = await smart.plan(words, {temperature: again ? .8 : 0}); }
  catch (error) {
    if (id !== promptRequest || isAbort(error)) return true;
    console.warn(error);
    say(error?.name === 'TimeoutError' ? 'The smart composer took too long, so the word list wrote this one' : 'The smart composer could not plan that, so the word list wrote this one');
    return false;
  } finally { asking--; }
  if (id !== promptRequest) return true;
  if (dj.phase === 'mixing') { say('Still mixing into the next track; try again in a moment'); previewRecipe(); return true; }
  playPlan(plan, {prompt: words, seed: randomSeed()});
  return true;
}
/** Change the playing plan-made track as the words in the box say, and recompose it with its own seed. */
async function changeSmart() {
  const made = planned(), words = $('prompt').value.trim().replace(/\s+/g, ' ');
  if (!made || !smartReady()) return;
  if (!words || words === made.prompt) { say('Type what to change, for example: make it darker'); $('prompt').focus(); return; }
  if (dj.phase === 'mixing') { say('Still mixing into the next track; try again in a moment'); return; }
  const id = ++promptRequest;
  $('ingredients').textContent = 'Smart composer: changing the plan to \u201c' + words + '\u201d';
  let plan;
  asking++;
  try { plan = await smart.edit(made.plan, words); }
  catch (error) {
    if (id !== promptRequest || isAbort(error)) return;
    console.warn(error);
    say(error?.name === 'TimeoutError' ? 'The smart composer took too long to change it' : 'The smart composer could not make that change');
    previewRecipe();
    return;
  } finally { asking--; }
  if (id !== promptRequest) return;
  playPlan(plan, {prompt: made.prompt, seed: made.seed, change: words});
}
/** Compose a plan into a score and play it, or fade into it while something plays. */
function playPlan(plan, {prompt, seed, change = ''}) {
  const piece = smart.music.composeFromPlan(plan, {instrumental: true, seed, drafts: 3});
  const blend = blendLabel({blend: plan.styles}), label = 'Smart composer: ' + blend;
  plans.set(piece.text, {plan, score: piece.text, seed: scoreSeed(piece.text) ?? seed, prompt, label, change});
  while (plans.size > 12) plans.delete(plans.keys().next().value);
  // Autoplay keeps following the plan's styles and mood with the engine's own composer.
  const heard = interpret(prompt);
  wanted = {prompt, intent: {...heard, blend: plan.styles, mood: {...heard.mood, ...plan.mood}}, label: blend, by: 'smart'};
  for (const select of [$('style'), $('cross')]) select.value = '';
  for (const picker of recipePickers) picker.sync();
  $('prompt').value = prompt; $('prompt').dataset.composed = prompt;
  releaseLandingUrl(false);
  autoDismissedForPiece = false;
  if (playback.playing) {
    const answer = dj.queue(piece.text, '', 'Generator', false, {origin: 'explicit', mode: 'soon', replace: true});
    if (answer.status !== 'queued') say(answer.reason);
    else say((change ? 'Changed: ' + change + '. Fading into ' : 'Fading into ') + answer.title + ' · ' + label, true);
  } else if (open(piece.text, {play: true, push: true})) {
    live.generated(track, performance_, label);
    say((change ? 'Changed: ' + change + '. Playing ' : 'Playing ') + track.title + ' · ' + label, true);
  }
  relabel(); previewRecipe();
}

// ---- the smart composer: offered only with WebGPU, loaded only after the listener opts in
function syncSmart(progress) {
  const chip = $('smart'), state = smart?.state ?? 'off';
  if (!chip) return;
  chip.setAttribute('aria-pressed', String(state !== 'off'));
  chip.dataset.state = state;
  const percent = progress === undefined ? Math.round(100 * $('smart-progress').value) : Math.round(100 * progress);
  chip.querySelector('.smart-name').textContent = state === 'ready' ? 'Smart composer on' : state === 'loading' ? 'Smart composer ' + percent + '%' : 'Smart composer';
  chip.title = state === 'ready' ? 'Prompts are planned by a language model on your GPU. Press to turn it off and free the GPU.'
    : state === 'loading' ? 'Loading the smart composer. Press to cancel.'
    : 'A small language model plans each track from your words, and the engine writes the notes. The model downloads about 1 GB on first use and runs on your GPU.';
  $('smart-progress').hidden = state !== 'loading';
  $('change').hidden = !(state === 'ready' && planned() && !silent);
}
function startSmart(announce) {
  smart ??= createSmartComposer({onProgress: ({progress, text: detail}) => {
    $('smart-progress').value = progress; $('smart-progress').title = detail;
    syncSmart(progress);
  }});
  const own = smart, loading = own.load();
  syncSmart();
  loading.then(() => {
    if (smart !== own) return;
    syncSmart(); relabel();
    if (announce) say('Smart composer ready: your words are planned on this device');
  }, error => {
    if (smart !== own) return;
    smart = null; store.smart = false; syncSmart();
    if (!isAbort(error)) { console.warn(error); say('The smart composer could not load, so the word list composes'); }
  });
}
function stopSmart() {
  const old = smart;
  smart = null; store.smart = false;
  void old?.dispose();
  syncSmart(); previewRecipe();
}
async function offerSmart() {
  if (disposed || !smartOffered() || !await hasWebGPU()) return;
  $('smart').hidden = false;
  $('smart').onclick = () => {
    if (smart) { stopSmart(); say('Smart composer off'); return; }
    store.smart = true;
    startSmart(true);
  };
  // A returning listener's weights are already cached, so the model loads quietly in the background.
  if (store.smart && await modelCached()) startSmart(false);
  syncSmart();
}

function relabel() {
  const words = $('prompt').value.trim().replace(/\s+/g, ' ');
  $('newscore').textContent = words && words === $('prompt').dataset.composed ? 'New take' : playback?.playing ? 'Compose & fade' : 'Compose';
}
async function copy() {
  if (!text) { say('Open a score before sharing.'); return; }
  const target = scoreUrl(text).href;
  try { await navigator.clipboard.writeText(target); say('Link copied'); }
  catch {
    if (text && scoreUrl(text).href === target) {
      releaseLandingUrl(false);
      address(text);
      say('Copy the address from the address bar');
    } else say('The score changed. Press Share to copy the current score.');
  }
}
function showEmbed() {
  const field = $('embed-snippet'), button = $('embed-copy'), info = $('embed-status');
  field.hidden = button.hidden = $('embed-message').hidden = false;
  info.textContent = '';
  try {
    // A playing tune can use sharps typed in a URL. Spell them as compact
    // score tokens. Reject warnings or a song beyond the live player's limits.
    if (scoreWarning) throw new RangeError(scoreWarning);
    const compact = portableText(text);
    performanceFor(compact);
    field.value = embedCode(compact);
    button.onclick = async () => {
      const html = field.value;
      try {
        await navigator.clipboard.writeText(html);
        if (field.value === html) info.textContent = 'HTML copied';
      } catch {
        if (field.value !== html || !$('embed').open) return;
        field.focus();
        field.select();
        info.textContent = 'Copy the selected HTML.';
      }
    };
  } catch (error) {
    field.hidden = button.hidden = $('embed-message').hidden = true;
    field.value = '';
    info.textContent = 'To embed this score, fix the following problem and choose Play this. ' + error.message;
  }
  $('embed').showModal();
}
// Keep one export in flight. Capture both the title and the score at the
// click so a new edit or a DJ handoff cannot rename a download midway.
let exporting;
function finishExport(message) {
  if (exporting) {
    exporting.worker.terminate();
    $(exporting.kind).textContent = exporting.label;
    exporting = null;
  }
  $('wav').disabled = $('stems').disabled = false;
  $('export-status').textContent = message;
}
function downloadScore(kind) {
  if (exporting?.kind === kind) { finishExport('Export cancelled.'); return; }
  const instant = kind === 'midi' || kind === 'score';
  if (exporting && !instant) return;
  // Saving the draft must leave an in-progress audio render and its Cancel button alone.
  const report = message => exporting ? say(message) : finishExport(message);
  try {
    const score = asScore($('text').value);
    if (kind === 'score') return report('Download started for ' + saveScore(score));
    const result = check(score);
    if (!result.performance.sections.length) throw new Error('Add a scene before exporting.');
    const title = (result.track.title || 'vapor-music').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase();
    if (kind === 'midi') { save(title + '.mid', trackMidi(result.performance), 'audio/midi'); return; }
    const filename = title + (kind === 'stems' ? '-stems.zip' : '.wav');
    const worker = new Worker(new URL('./export-worker.mjs', import.meta.url), {type: 'module'});
    exporting = {worker, kind, label: $(kind).textContent};
    $(kind).textContent = 'Cancel export';
    $(kind === 'wav' ? 'stems' : 'wav').disabled = true;
    $('export-status').textContent = 'Rendering ' + filename + ' in this browser…';
    worker.onmessage = ({data}) => {
      if (worker !== exporting?.worker) return;
      if (data.error) { finishExport(data.error); return; }
      try { save(filename, data.blob); finishExport('Download started for ' + filename); }
      catch (error) { finishExport(error.message); }
    };
    worker.onerror = worker.onmessageerror = () => {
      if (worker === exporting?.worker) finishExport('Audio export failed. Try a shorter score.');
    };
    worker.postMessage({text: score, kind, mobile: matchMedia('(max-width: 720px), (pointer: coarse)').matches});
  } catch (error) {
    if (instant) report(error.message);
    else finishExport(error.message);
  }
}
/** Keep the same transport and drawing surface when the controls recede. */
function watch(on) {
  clearTimeout(reveal.timer);
  mainEl.classList.remove('hide-controls');
  mainEl.classList.toggle('watching', on);
  $('watch').setAttribute('aria-pressed', String(on));
  $('watch').textContent = on ? 'Exit full view' : 'Full view';
  fit();
  roll.resize();
  if (on) canvas.focus({preventScroll: true});
  else if (roll.view === 'roll') $('watch').focus({preventScroll: true});
  reveal();
}
function reveal() {
  if (!mainEl.classList.contains('watching')) return;
  mainEl.classList.remove('hide-controls');
  clearTimeout(reveal.timer);
  reveal.timer = setTimeout(() => mainEl.classList.add('hide-controls'), 2000);
}

/** Tell the roll which of its edges are covered, so the stage sits in what is left. */
function fit() {
  if (mainEl.classList.contains('watching')) { roll.inset({}); return; }
  const box = canvas.getBoundingClientRect(), phone = innerWidth <= 720, legend = $('parts').getBoundingClientRect();
  const header = document.querySelector('.hud.top');
  const sidebar = document.querySelector('.hud.bottom').offsetLeft;
  const edge = sidebar ? header.getBoundingClientRect().bottom : Math.max(...Array.from(header.children, child => child.getBoundingClientRect().bottom));
  const top = Math.ceil(edge - box.top + 10);
  mainEl.style.setProperty('--live-top', top + 'px');
  if (phone && !$('editor').hidden && window.visualViewport) {
    const viewport = window.visualViewport, bottom = viewport.offsetTop + viewport.height;
    $('editor').style.setProperty('--keyboard-inset', Math.max(0, box.bottom - bottom) + 'px');
    $('editor').style.setProperty('--editor-visible', Math.min(box.bottom, bottom) - Math.max(box.top, viewport.offsetTop) + 'px');
  }
  const deck = $('deck-bar');
  const firstControl = deck && !deck.hidden ? deck : document.querySelector('.transport-caption');
  const bottomEdge = phone && legend.height ? legend.top : firstControl.getBoundingClientRect().top;
  const bottom = Math.round(box.bottom - bottomEdge + 6);
  mainEl.style.setProperty('--parts-bottom', bottom + 'px');
  roll.inset({
    top, bottom, sidebar,
    readout: phone && innerHeight > 420 && roll.view === 'score' && !$('live-body').hidden ? $('live-score').offsetHeight : 0,
    left: phone ? 0 : Math.round(legend.right - box.left + 14),
    right: phone || $('editor').hidden ? 0 : Math.round($('editor').getBoundingClientRect().width),
  });
}
function editor(show) {
  $('editor').hidden = !show; $('edit').setAttribute('aria-expanded', String(show));
  if (show) { clearTimeout(say.timer); $('status').textContent = ''; sourceEditor.show(); }
  else $('edit').focus();
  fit();
}

function start() {
  sourceEditor = scoreEditor($('text'), {
    warnings: $('warnings'),
    onInput: () => {
      if (sourceEditor.enhanced) return;
      try { showWarnings(check(asScore($('text').value)).warnings); }
      catch (error) { showWarnings([error.message]); }
    },
    onWarnings: diagnostics => $('edit').classList.toggle('warned', diagnostics.length > 0),
    onPlay: () => $('apply').click(), onClose: () => editor(false),
  });
  roll = createDisplay(canvas, {onSeek: seconds => seek(seconds), onError: say, onView: mode => {
    if (mode !== 'roll' && mainEl.classList.contains('watching')) watch(false);
    if (text) address(text);
    fit();
  }});
  $('watch').onclick = () => watch(!mainEl.classList.contains('watching'));
  for (const event of ['pointermove', 'pointerdown', 'focusin']) mainEl.addEventListener(event, reveal);
  live = createLiveScore($('live-score'), fit);
  library = createLibrary({
    onReplay: (score, label) => {
      forgetPrompt();
      const recipe = mixFromLabel(label);
      if (!playback.playing) { open(score, {push: true, play: true, recipe}); return; }
      const result = dj.queue(score, recipe, 'History', true, {origin: 'explicit', mode: 'soon', replace: true});
      if (result.status !== 'queued') say(result.reason);
      else say('Fading into ' + result.title, true);
    },
    onRename: (score, title) => {
      const oldHeader = asLines(text).split('\n', 1)[0];
      const made = plans.get(text);
      // The plan carries the new title too, or the next extension would write the old one back.
      if (made) { plans.delete(text); plans.set(score, {...made, score, plan: {...made.plan, title}}); }
      text = score; track.title = title; growing = null;
      if (!silent) playback.text = score;
      if ($('text').value.split('\n', 1)[0] === oldHeader) {
        sourceEditor.setSource($('text').value.replace(/^[^\n]*/, () => score.split('/', 1)[0]));
      }
      canvas.dataset.score = score;
      releaseLandingUrl(false);
      address(score, true); showTitle();
      say('Renamed to ' + title);
    }
  });
  const createWorker = () => new Worker(new URL('../audio/worker.mjs', import.meta.url), {type: 'module'});
  playback = createPlayback({
    worker: createWorker(), createWorker,
    onTransition: event => { dj.changed(event); fit(); },
    onInterrupt: () => {
      hookEditor?.stop();
      dj?.session.release();
      dj?.refresh(true);
    },
    onError: error => {
      hookEditor?.stop();
      if (playback?.playing) void pauseOwned();
      else dj?.session.release();
      say(error.message);
    },
    onTick: time => {
      if (playback.playing && time > 0) maintainContinuity(time);
    },
    onLevels: () => {
      if (playback.playing && playback.time > 0) {
        library.heard();
        if (document.hidden) maintainContinuity(playback.time);
      }
    },
    onEnd: () => {
      library.heard();
      if (dj.pending) return;
      if (!$('autoplay').checked || autoDismissedForPiece) {
        dj.session.release();
        return;
      }
      // A background tab or tiny 1-bar sketch can reach end before an outro fade ran: start the next piece cleanly.
      restartTimer = setTimeout(() => {
        if (!disposed && playback.ended && $('autoplay').checked && !autoDismissedForPiece) {
          fresh({initial: false, push: true, play: true, related: true});
        }
      }, 0);
    }
  });
  dj = createDjDesk({
    playback, announce: say, generate: () => newPiece(true),
    modeControl: {sync: syncModeButtons},
    onCancel: wasAuto => { if (wasAuto) autoDismissedForPiece = true; fit(); },
    onEvict: () => {
      hookEditor?.stop();
      playAttempt++;
      seekAttempt++;
      growing = null;
      void playback.pause();
      dj.refresh(true);
    },
    current: () => ({score: text, title: track?.title, performance: performance_, recipe: mix, now: $('now').textContent}),
    switchTo: next => {
      library.heard();
      open(next.score, {push: true, recipe: next.recipe, mixed: next.result, syncControls: next.syncControls});
      library.heard();
      if (next.author === 'Generator') live.generated(track, performance_, planned()?.label ?? mixLabel(mix));
    },
  });
  hookEditor = createHookEditor({
    playback, session: dj.session,
    apply: (before, next, startAt) => {
      if (text !== before || $('text').value !== asLines(text)) return false;
      releaseLandingUrl(false);
      forgetPrompt();
      if (!open(next, {push: true, play: true, recipe: mix, startAt})) return false;
      live.edited(before, text);
      return true;
    },
  });
  $('hook-open').onclick = () => {
    if (dj.phase === 'mixing') { say('Finish the crossfade before editing the score.'); return; }
    if (dj.pending && dj.pendingOrigin !== 'auto') { say('Cancel the queued track or let it play before editing.'); return; }
    if ($('text').value !== asLines(text)) { editor(true); say('Apply your score edits before adding a synth hook.'); return; }
    const warning = rewriteWarning();
    if (warning) { editor(true); say(warning); return; }
    if (silent || !hookEditor.show(text, shownSection)) { editor(true); say('Fix the score warnings before adding a synth hook.'); return; }
    cancelComposition();
    previewRecipe();
    clearTimeout(restartTimer);
    growing = null;
    void pauseOwned();
  };
  for (const select of [$('style'), $('cross')]) {
    select.onchange = () => {
      forgetPrompt();
      previewRecipe();
      if (dj.pendingOrigin === 'auto' && dj.phase !== 'mixing' && playback.playing && $('autoplay').checked && autoMode === 'fade') {
        queueAutoTrack({replace: true});
      }
    };
    select.append(new Option(select.id === 'style' ? 'Random' : 'Same', ''));
    for (const name of styleNames) select.append(new Option(styles[name].name ?? name, name));
    recipePickers.push(enhanceSelect(select));
  }
  const initialParams = new URLSearchParams(location.search);
  const urlMode = initialParams.get('auto');
  autoMode = urlMode === 'extend' || urlMode === 'fade' ? urlMode : store.mode;
  syncModeButtons();
  setAuto(urlMode === 'extend' || urlMode === 'fade' || (urlMode !== 'off' && store.auto), false);
  $('mode-fade')?.addEventListener('click', () => {
    setAutoMode('fade');
    say('Autoplay: prepares the next track ahead of time and fades into it');
  });
  $('mode-extend')?.addEventListener('click', () => {
    setAutoMode('extend');
    say('Autoplay: writes new scenes onto the current score');
  });

  globalThis.vaporMusic = {
    playback, roll, context: dj.session.context, submit: dj.session.submit,
    get text() { return text; },
    get autoMode() { return autoMode; },
    setAutoMode: mode => setAutoMode(mode),
    fadeNow: () => dj.fadeNow(),
  };
  const resize = new ResizeObserver(fit);
  const editorViewport = () => { if (!$('editor').hidden) fit(); };
  window.visualViewport?.addEventListener('resize', editorViewport);
  window.visualViewport?.addEventListener('scroll', editorViewport);
  for (const element of [document.body, document.querySelector('.hud.top'), document.querySelector('.hud.bottom')]) resize.observe(element);
  const given = scoreFromAddress(location.pathname, location.hash);
  const tools = $('more-tools');
  if (given && roll.view === 'score' && !store.auto &&
      !['view', 'mix', 'prompt', 'auto', 'smart'].some(key => initialParams.has(key))) {
    tools.hidden = false;
    mainEl.classList.add('listening');
    tools.onclick = () => {
      const compact = mainEl.classList.toggle('listening');
      tools.setAttribute('aria-expanded', String(!compact));
      tools.textContent = compact ? 'More tools' : 'Hide tools';
      fit();
    };
  }
  const addressMix = () => readMix(new URLSearchParams(location.search).get('mix'));
  const hasPrompt = takePromptFromAddress();
  // An explicit composition request takes precedence over a lesson's starting score.
  const initial = given || (!hasPrompt && studioScore);
  if (!initial || !open(initial, {recipe: given ? addressMix() : ''})) fresh({initial: true});
  if (studioMode === 'midi-editor') {
    editor(true);
  } else if (studioMode === 'tap-tempo') {
    $('tap-bpm-btn').onclick = registerTempoTap;
  }
  $('loading-score')?.remove();
  canvas.dataset.graphics = 'ready';

  $('play').onclick = toggle;
  $('reroll').onsubmit = event => { event.preventDefault(); composeFromPrompt(); };
  $('prompt').addEventListener('input', relabel);
  $('change').onclick = () => { void changeSmart(); };
  for (const idea of ideas) {
    const button = Object.assign(document.createElement('button'), {type: 'button', textContent: idea.split(',')[0]});
    button.title = 'Compose “' + idea + '”';
    button.onclick = () => { $('prompt').value = idea; composeFromPrompt(); };
    $('ideas').append(button);
  }
  $('autoplay').onchange = event => {
    setAuto(event.target.checked);
    say(event.target.checked
      ? (autoMode === 'extend' ? 'Autoplay on: the music keeps composing scenes' : 'Autoplay on: prepares the next track ahead of time and fades into it')
      : 'Autoplay off: the piece ends where it is written to');
  };
  $('share').onclick = copy; $('copytext').onclick = copy;
  $('embed-score').onclick = showEmbed;
  $('edit').onclick = () => editor($('editor').hidden);
  $('close').onclick = () => editor(false);
  $('apply').onclick = () => {
    releaseLandingUrl(false);
    forgetPrompt();
    const before = text;
    if (open(asScore($('text').value), {push: true, play: true, recipe: mix, editing: true})) {
      live.edited(before, text);
      if (!silent) say('Playing your score');
    }
  };
  $('save-score').onclick = () => downloadScore('score');
  for (const kind of ['wav', 'midi', 'stems']) $(kind).onclick = () => downloadScore(kind);
  addEventListener('pagehide', () => finishExport(''));
  $('key').onclick = () => { const box = $('keybox'); box.hidden = !box.hidden; $('key').setAttribute('aria-expanded', String(!box.hidden)); };
  $('timeline').onkeydown = event => {
    const i = Math.max(0, shownSection + (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0));
    if (event.key.startsWith('Arrow') && performance_.sections[i]) { seek(performance_.sections[i].start); event.preventDefault(); }
  };
  addEventListener('keydown', event => {
    if (event.defaultPrevented || document.querySelector('dialog[open]') || event.target.closest?.('textarea, input, select, [contenteditable=true], .cm-editor') || event.metaKey || event.ctrlKey || event.altKey) return;
    if (mainEl.classList.contains('watching')) {
      if (event.key === 'Escape') { watch(false); event.preventDefault(); return; }
      if (event.key !== ' ' && event.key !== 'Home') return;
    }
    if (event.key === ' ' && !event.target.closest?.('button, a, summary, label')) { toggle(); event.preventDefault(); }
    else if (event.key === 'n') newPiece();
    else if (event.key === 'f' && dj.pending) { dj.fadeNow(); event.preventDefault(); }
    else if (event.key === 'a') { setAuto(!$('autoplay').checked); }
    else if (event.key === 'e') { editor($('editor').hidden); event.preventDefault(); }
    else if (event.key === 'h' || event.key === 'v') { $('hook-open').click(); event.preventDefault(); }
    else if (event.key === 't' && studioMode === 'tap-tempo') { if (!event.repeat) registerTempoTap(); event.preventDefault(); }
    else if (event.key === 'Escape' && $('by-hand').open) {
      $('by-hand').open = false;
      $('by-hand').querySelector('summary').focus();
    }
    else if (event.key === 'Escape') editor(false);
    else if (event.key === 'Home') roll.home();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !disposed) {
      dj.refresh(true);
      if (playback.playing) maintainContinuity(playback.time);
    }
  });
  addEventListener('popstate', () => { hookEditor.close(); if (!takePromptFromAddress()) forgetPrompt(); const score = scoreFromAddress(location.pathname, location.hash); if (score && (score !== text || addressMix() !== mix)) open(score, {recipe: addressMix()}); });
  let drag = null;
  canvas.onpointerdown = event => { drag = [event.clientX, event.clientY]; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => { if (!drag) return; roll.turn((event.clientX - drag[0]) * -.004, (event.clientY - drag[1]) * .006); drag = [event.clientX, event.clientY]; };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  canvas.ondblclick = () => roll.home();
  addEventListener('pagehide', event => { hookEditor.close(); playAttempt++; growing = null; clearTimeout(restartTimer); playback.pause(); if (!event.persisted) { disposed = true; void smart?.dispose(); smart = null; dj.session.close(); window.visualViewport?.removeEventListener('resize', editorViewport); window.visualViewport?.removeEventListener('scroll', editorViewport); sourceEditor.destroy(); resize.disconnect(); clearTimeout(restartTimer); cancelAnimationFrame(raf); playback.dispose(); roll.dispose(); } });
  frame();
  // The smart composer is never in the way of the first paint: it is offered once the page is idle.
  (globalThis.requestIdleCallback ?? (fn => setTimeout(fn, 1200)))(() => { void offerSmart(); }, {timeout: 5000});
}

try {
  const initial = new URL(location.href);
  if (/^\/music\/play\/?$/.test(initial.pathname) && initial.searchParams.has('published')) {
    // Read a long published score outside the redirect header. A direct
    // link opened while the download was in flight owns the address.
    const score = await loadScore(initial.searchParams.get('published'));
    if (location.href === initial.href) history.replaceState(null, '', scoreURL(score, initial.origin));
  }
  if (!receiveSubmission(location.href)) start();
} catch (error) {
  console.error(error);
  $('loading-score')?.remove();
  canvas.hidden = true;
  for (const element of document.querySelectorAll('.hud, .panel')) element.hidden = true;
  $('unavailable').hidden = false;
}
