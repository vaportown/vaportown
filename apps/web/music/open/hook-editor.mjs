// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {check, formatTrack, perform, theory} from '../index.mjs';
import {sceneTime, writtenBar} from '../track/pulse.mjs';
import {editableHooks, hookClip, hookTrack, previewTrack, tones, updateHook} from './hook-score.mjs';

const $ = id => document.getElementById('hook-' + id);
const presets = {
  lift: {register: 'mid', port: 75, bend: 0, drive: 13, warp: 43, fold: 12, ring: 0, lift: 26, space: 23, hits: [
    [0, 'Sine', 1, 2], [2, 'Pluck', 5], [3, 'Saw', 3], [5, 'Pluck', 8, 2, true], [7, 'Saw', 5],
    [8, 'Sine', 8, 3, true], [11, 'Pluck', 3], [12, 'Saw', 5, 2], [14, 'Pluck', 2], [15, 'Sine', 3, 1, true]]},
  chase: {register: 'mid', port: 50, bend: -2, drive: 33, warp: 67, fold: 36, ring: 6, lift: 37, space: 13, hits: [
    [0, 'Pluck', 3, 2], [2, 'Saw', 5], [3, 'Sine', 8], [4, 'Pluck', 3], [5, 'Saw', 7], [6, 'Sine', 5, 1, true],
    [7, 'Saw', 3], [8, 'Pluck', 1], [9, 'Sine', 5], [10, 'Pluck', 3], [11, 'Saw', 8],
    [12, 'Sine', 5], [13, 'Pluck', 7], [14, 'Saw', 3, 1, true], [15, 'Sine', 2]]},
  fall: {register: 'low', port: 128, bend: -4, drive: 39, warp: 73, fold: 54, ring: 12, lift: 35, space: 11, hits: [
    [1, 'Saw', 5, 3], [5, 'Pluck', 8], [6, 'Saw', 3, 3, true], [10, 'Sine', 5, 2], [13, 'Saw', 1, 3, true]]},
  mist: {register: 'high', port: 170, bend: 0, drive: 6, warp: 24, fold: 4, ring: 0, lift: 20, space: 50, hits: [
    [0, 'Sine', 3, 5], [5, 'Pluck', 2], [7, 'Sine', 5, 4, true], [11, 'Pluck', 8], [12, 'Sine', 2, 4, true]]},
};
function preset(name) {
  const {hits, ...settings} = presets[name], steps = Array(16).fill(null);
  for (const [i, tone, degree, span = 1, glide = false] of hits) steps[i] = {tone, degree, span, glide};
  return {...settings, steps};
}

function button(parent, text, onClick) {
  const el = Object.assign(document.createElement('button'), {type: 'button', textContent: text, onclick: onClick});
  parent.append(el);
  return el;
}
function pressed(b, value) { b.setAttribute('aria-pressed', String(value)); }

// The grid can fit one, two, or four beats across. Draw the waveform and
// move the playhead on the same rows the listener can select.
function stepColumns() {
  const columns = Number(getComputedStyle($('steps')).getPropertyValue('--step-columns'));
  return columns === 4 || columns === 8 ? columns : 16;
}
function waveform(canvas, audio, rows, bar) {
  const scale = Math.min(2, devicePixelRatio || 1);
  const w = canvas.width = Math.round(canvas.clientWidth * scale), h = canvas.height = Math.round(canvas.clientHeight * scale);
  if (!w || !h) return;
  const ctx = canvas.getContext('2d');
  const style = getComputedStyle(canvas);
  ctx.fillStyle = style.getPropertyValue('--accent');
  const points = rows * w;
  const step = Math.max(1, Math.round(scale));
  if (!audio) return;
  const {left, right, rate, timing: {scene, track}} = audio;
  // Draw each step over the time it will occupy after swing and rubato.
  const frame = x => Math.min(left.length, Math.floor(rate * sceneTime(
    (bar + Math.min(1, x / points)) * scene.beatsPerBar, scene, track)));
  for (let x = 0; x < points; x += step) {
    let peak = 0;
    const until = frame(x + step);
    for (let i = frame(x); i < until; i++)
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    const y = h * (Math.floor(x / w) + .5) / rows;
    const radius = Math.max(.5 * scale, Math.min(1, Math.sqrt(1.5 * peak)) * (h / rows - 44 * scale) * .5);
    ctx.fillRect(x % w, y - radius, step, radius * 2);
  }
}

export function createHookEditor({playback, session, apply}) {
  const dialog = $('editor'), select = $('scene'), canvas = $('wave'), toggle = $('preview');
  const tell = message => { $('status').textContent = message; };
  const settings = [
    ['bend', 'Bend', -12, 12, ' st', 'Bend the tail of each note'],
    ['port', 'Glide', 0, 240, ' ms', 'Slide between notes on the same synth'],
    ['warp', 'Warp', 0, 100, '%', 'Add phase modulation to the attack'],
    ['drive', 'Drive', 0, 100, '%', 'Saturate the synth'],
    ['fold', 'Fold', 0, 100, '%', 'Fold loud peaks for a hollow buzz'],
    ['ring', 'Ring', 0, 100, '%', 'Mix in metallic sidebands'],
    ['lift', 'Lift', 0, 100, '%', 'Bring out quiet detail in three frequency bands'],
    ['space', 'Space', 0, 100, '%', 'Send the hook to the room and echo'],
  ];
  const undo = [];
  const layer = $('layer');
  let pattern = preset('lift'), name = 'lift', step = 0, score, original, layers, volume;
  let worker, revision = 0, timer, take, source, started = 0, anim, running = false, token = 0, context;
  const current = () => pattern.steps[step];
  const section = () => score.performance.sections.find(s => s.name === select.value);
  const message = () => {
    if (!pattern.steps.some(Boolean)) return 'Choose a synth to start a phrase.';
    const repeats = score.performance.sections.filter(s => s.name === select.value).length;
    return 'Loops in ' + select.value + (repeats > 1 ? ' · ' + repeats + ' appearances' : '') + '. Back restores the score.';
  };
  let rows = 1, displayedBar = 0, timing;
  function redraw(audio, bar = 0) {
    displayedBar = bar;
    rows = 16 / stepColumns();
    waveform(canvas, audio, rows, bar);
  }
  const resize = new ResizeObserver(() => redraw(take, displayedBar));

  function position(now) {
    const elapsed = Math.max(0, now - started) % source.buffer.duration;
    return writtenBar(elapsed, timing.scene, timing.track);
  }

  function paint() {
    if (!source || !running) return;
    const {bar, phase} = position(context.currentTime);
    if (take && bar !== displayedBar) redraw(take, bar);
    const progress = phase * rows;
    $('beat').style.left = progress % 1 * 100 + '%';
    $('beat').style.top = Math.floor(progress) * 100 / rows + '%';
    anim = requestAnimationFrame(paint);
  }

  function stopSource(fade = 0) {
    cancelAnimationFrame(anim);
    if (source) {
      const old = source, level = volume, now = context.currentTime;
      if (fade) {
        level.gain.setValueAtTime(level.gain.value, now);
        level.gain.linearRampToValueAtTime(0, now + fade);
      }
      old.onended = () => { old.disconnect(); level.disconnect(); };
      old.stop(now + fade);
      source = null;
    }
    dialog.dataset.playing = 'false';
  }
  function stop() {
    stopSource();
    token++;
    if (running && !playback.playing) session.release();
    running = false; context = null;
    toggle.textContent = 'Preview loop'; pressed(toggle, false);
  }
  function playLoop() {
    if (!running || !context || !take || !dialog.open) return;
    const buffer = context.createBuffer(2, take.left.length, take.rate);
    buffer.copyToChannel(take.left, 0);
    buffer.copyToChannel(take.right, 1);
    // A one-bar scene can replace a two-bar loop with different swing.
    // Keep the playhead at the same written position within the bar.
    // A short crossfade avoids a discontinuity when a slider moves mid-note.
    const now = context.currentTime, fade = .008;
    let offset = 0;
    if (source) {
      const {bar, phase} = position(now);
      const {scene, track} = take.timing;
      const pass = bar % Math.min(2, scene.bars);
      offset = sceneTime((pass + phase) * scene.beatsPerBar, scene, track);
    }
    stopSource(fade);
    source = context.createBufferSource();
    source.buffer = buffer; source.loop = true;
    timing = take.timing;
    volume = context.createGain();
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(1, now + fade);
    source.connect(volume).connect(context.destination);
    started = now - offset;
    source.start(now, offset);
    dialog.dataset.playing = 'true';
    paint();
  }
  toggle.onclick = async () => {
    if (running) { stop(); return; }
    const request = ++token;
    running = true;
    try {
      const [claim] = await Promise.all([session.claim(), playback.unlock()]);
      if (request !== token || !dialog.open) return;
      if (claim.status !== 'owner') throw new Error('Pause music in the other tab to preview here.');
      context = playback.context;
      toggle.textContent = 'Stop loop'; pressed(toggle, true);
      tell(message());
      playLoop();
    } catch (error) {
      if (request === token) { stop(); tell(error.message); }
    }
  };

  function render() {
    const id = ++revision;
    clearTimeout(timer);
    take = null;
    delete dialog.dataset.ready;
    if (!pattern.steps.some(Boolean)) { stop(); redraw(null); return; }
    timer = setTimeout(() => {
      const text = formatTrack(previewTrack(score, select.value, pattern));
      worker.postMessage({revision: id, text});
    }, 55);
  }
  function fail(reason) {
    stop(); redraw(null);
    tell('Preview unavailable. ' + reason);
  }
  function previewWorker() {
    const instance = new Worker(new URL('./hook-worker.mjs', import.meta.url), {type: 'module'});
    instance.onmessage = ({data}) => {
      if (data.revision !== revision || !dialog.open) return;
      if (data.error) { fail(data.error); return; }
      take = data;
      redraw(data);
      dialog.dataset.ready = 'true';
      playLoop();
    };
    instance.onerror = () => { if (worker === instance) fail('Try reloading the player.'); };
    return instance;
  }

  function change(update, nextName = 'custom', remember = true) {
    if (remember) {
      undo.push({pattern: structuredClone(pattern), step, name});
      if (undo.length > 64) undo.shift();
    }
    update();
    name = nextName;
    refresh(); render();
  }
  function edit(key, value) {
    change(() => {
      pattern.steps[step] = {...(current() ?? {tone: 'Pluck', degree: 1, span: 1, glide: false}), [key]: value};
    });
  }
  function selectStep(i, focus = false) {
    step = i;
    refresh();
    if (focus) pads[step].focus();
  }
  const pads = Array.from({length: 16}, (_, i) => {
    const b = button($('steps'), '', () => selectStep(i));
    b.append(document.createElement('small'), document.createElement('strong'));
    b.onkeydown = event => {
      const stride = Math.min(8, stepColumns());
      const offset = {ArrowLeft: -1, ArrowRight: 1, ArrowDown: stride, ArrowUp: -stride}[event.key];
      if (offset) { event.preventDefault(); selectStep((step + offset + 16) % 16, true); }
      if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); $('remove').click(); }
    };
    return b;
  });
  const pickers = tones.map(tone => {
    const b = button($('tones'), tone, () => edit('tone', tone));
    b.dataset.tone = tone;
    return b;
  });
  const pitches = Array.from({length: 8}, (_, i) => button($('degrees'), '', () => edit('degree', i + 1)));
  const registers = Array.from($('register').children);
  for (const b of registers) b.onclick = () => change(() => { pattern.register = b.dataset.register; });
  for (let n = 1; n <= 16; n++) $('length').add(new Option(String(n), String(n)));
  $('length').onchange = event => edit('span', Number(event.target.value));
  $('glide').onchange = event => edit('glide', event.target.checked);
  $('remove').onclick = () => change(() => { pattern.steps[step] = null; });
  $('clear').onclick = () => change(() => { pattern.steps.fill(null); step = 0; });
  $('undo').onclick = () => {
    if (!undo.length) return;
    ({pattern, step, name} = undo.pop());
    refresh(); render();
  };
  $('preset').onchange = ({target}) => change(() => {
    pattern = preset(target.value);
    step = pattern.steps.findIndex(Boolean);
  }, target.value);
  select.onchange = () => { refresh(); render(); };
  function chooseLayer() {
    const current = layers.find(item => item.id === layer.value);
    select.disabled = Boolean(current);
    if (current) {
      pattern = structuredClone(current.pattern);
      select.value = current.scene;
      step = pattern.steps.findIndex(Boolean);
      name = 'custom';
    }
    // A new layer starts from the phrase on screen so it can double the lead.
    $('add').textContent = current ? 'Update and play' : 'Add and play';
    undo.length = 0;
    refresh(); render();
  }
  layer.onchange = chooseLayer;
  const controls = settings.map(([key, title, min, max, unit, hint]) => {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), {type: 'range', min, max, id: 'hook-' + key});
    const output = document.createElement('output');
    input.setAttribute('aria-label', title);
    label.title = hint;
    input.setAttribute('aria-description', hint);
    let dragging = false;
    input.oninput = () => {
      change(() => { pattern[key] = input.valueAsNumber; }, 'custom', !dragging);
      dragging = true;
    };
    input.onchange = input.onblur = () => { dragging = false; };
    label.append(title, input, output);
    $(key === 'bend' || key === 'port' ? 'slides' : 'controls').append(label);
    return () => {
      input.value = String(pattern[key]);
      output.textContent = pattern[key] + unit;
      input.setAttribute('aria-valuetext', output.textContent);
    };
  });

  function refresh() {
    const active = current(), hits = pattern.steps.some(Boolean);
    const example = {...pattern, steps: Array.from({length: 16}, (_, i) => i < 8
      ? {degree: i + 1, tone: 'Pluck', span: 1, glide: false} : null)};
    const notes = perform(previewTrack(score, select.value, example)).events.slice(0, 8).map(e =>
      theory.displayPitchClass(e.pitch) + (Math.floor(e.pitch / 12) - 1));
    const scene = section();
    $('key').textContent = scene.keyLabel + ' · ' + scene.tempo + ' bpm';
    $('preset').value = name;
    $('selection').textContent = 'Step ' + (step + 1) + (active ? ' · ' + active.tone + ' ' + notes[active.degree - 1] : ' · rest');
    let end = 0;
    pads.forEach((b, i) => {
      const hit = pattern.steps[i];
      const held = i < end;
      if (hit) end = i + hit.span;
      b.tabIndex = step === i ? 0 : -1;
      b.dataset.hit = String(Boolean(hit));
      b.dataset.tone = hit?.tone ?? '';
      pressed(b, step === i);
      b.children[0].textContent = hit ? notes[hit.degree - 1] : String(i + 1);
      b.children[1].textContent = hit ? hit.tone : held ? '–' : '·';
      b.setAttribute('aria-label', 'Step ' + (i + 1) + ', ' +
        (hit ? hit.tone + ' ' + notes[hit.degree - 1] : held ? 'hold' : 'rest'));
    });
    pickers.forEach(b => pressed(b, active?.tone === b.textContent));
    pitches.forEach((b, i) => {
      b.textContent = notes[i]; pressed(b, active?.degree === i + 1);
      b.setAttribute('aria-label', 'Degree ' + (i + 1) + ', ' + notes[i]);
    });
    for (const b of registers) pressed(b, b.dataset.register === pattern.register);
    for (const sync of controls) sync();
    const next = pattern.steps.findIndex((note, i) => i > step && note);
    const available = (next < 0 ? 16 : next) - step;
    for (const option of $('length').options) option.disabled = Number(option.value) > available;
    $('length').value = String(Math.min(active?.span ?? 1, available));
    $('glide').checked = Boolean(active?.glide);
    $('notes').textContent = hookClip(pattern);
    $('remove').disabled = !active;
    $('undo').disabled = !undo.length;
    $('clear').disabled = toggle.disabled = $('add').disabled = !hits;
    tell(message());
  }

  function cleanup() {
    revision++;
    clearTimeout(timer); resize.disconnect(); stop();
    worker?.terminate(); worker = null; take = null;
  }
  function close() {
    cleanup();
    dialog.close();
  }
  $('close').onclick = close;
  dialog.oncancel = cleanup;
  $('add').onclick = () => {
    const track = layer.value ? updateHook(score, layer.value, select.value, pattern)
      : hookTrack(score, select.value, pattern);
    const result = check(formatTrack(track));
    if (result.warnings.length) { tell(result.warnings[0]); return; }
    const next = formatTrack(result.track);
    const at = section().start;
    stop();
    if (!apply(original, next, at)) { tell('The score changed. Close this window and reopen it.'); return; }
    close();
  };

  return {
    show(text, sceneIndex) {
      original = text;
      score = check(text);
      const sections = score.performance.sections;
      if (!sections.length || score.warnings.length) return false;
      const options = [...new Set(sections.map(s => s.name))].map(s => new Option(s, s));
      select.replaceChildren(...options);
      select.value = (sections[sceneIndex] ?? sections[0]).name;
      layers = editableHooks(score);
      layer.replaceChildren(new Option('New layer', ''), ...layers.map(item =>
        new Option(item.id + ' · ' + item.pattern.register, item.id)));
      $('layer-label').hidden = !layers.length;
      layer.value = layers.findLast(item => item.scene === select.value)?.id ?? '';
      dialog.showModal();
      dialog.scrollTop = 0;
      worker = previewWorker();
      resize.observe(canvas);
      chooseLayer();
      return true;
    },
    stop, close,
  };
}
