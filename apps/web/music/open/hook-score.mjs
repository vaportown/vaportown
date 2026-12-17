// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const registerPitch = {low: 50, mid: 62, high: 74};
const field = (target, value) => ({target, sub: null, value});
const sounds = {
  Pluck: {suffix: 'p', inst: 'pluck', pan: -42, hz: 620, colour: {disp: '44_620'}},
  Sine: {suffix: 'i', inst: 'filament', pan: 0, hz: 183, colour: {uni: 3, det: 9, cho: 22}},
  Saw: {suffix: 's', inst: 'shard', pan: 42, hz: 397, colour: {hp: 180, vol: -3}},
};
export const tones = Object.freeze(Object.keys(sounds));
const group = id => /^(hook(?:[2-9]|[1-9]\d+)?)[pis]?$/.exec(id)?.[1];

/** One bar. An attack on any synth cuts the previous hold. */
export function hookClip({steps}, tone) {
  let end = 0;
  return steps.map((hit, i) => {
    if (!hit) return i < end ? '-' : '.';
    end = i;
    if (tone && hit.tone !== tone) return '.';
    end += hit.span;
    return (hit.glide ? 'p' : '') + hit.degree;
  }).join('');
}

function nextId(track) {
  // Reserve the whole group, including undeclared references in drafts.
  const used = new Set(track.parts.map(part => group(part.id)));
  for (const scene of track.scenes) for (const {target} of scene.fields) used.add(group(target));
  let id = 'hook';
  for (let n = 2; used.has(id); n++) id = 'hook' + n;
  return id;
}

function lines(id, pattern) {
  const {steps, register, port, bend, drive, warp, space, ring, fold, lift} = pattern;
  const active = tones.filter(tone => steps.some(hit => hit?.tone === tone));
  if (!active.length) throw new RangeError('Add a note to the hook.');
  return active.map(tone => {
    const {suffix, inst, pan, hz, colour} = sounds[tone];
    const settings = {frame: 'k', reg: registerPitch[register], human: 0, pan, port, bend, drive, warp,
      ring: ring + '_' + hz, fold, lift, rev: space, dly: Math.round(space / 2), ...colour};
    const params = Object.entries(settings).map(([name, value]) => ({name, args: String(value).split('_')}));
    return {part: {id: id + suffix, inst, params}, clip: hookClip(pattern, tone)};
  });
}

// Use the performed key, tempo, and length. Keep the written harmony and
// dynamics, including a "." reset. Visit each base at most once, even in a cycle.
function context({track, performance}, name) {
  const section = performance.sections.find(s => s.name === name);
  if (!section) throw new RangeError('Choose a scene in the playing order.');
  const scenes = new Map(track.scenes.map(scene => [scene.name, scene]));
  const settings = new Map();
  for (let scene = scenes.get(name); scene; scene = scenes.get(scene.base)) {
    scenes.delete(scene.name);
    for (const {target, sub, value} of scene.fields.toReversed()) {
      if (sub === null && !settings.has(target)) settings.set(target, value);
    }
  }
  return {section, settings};
}

// A literal bar can shorten an implicit four-bar groove. Repeat the clip
// locally so a child scene keeps its own inferred length.
function writtenClip({section, settings}, clip) {
  const implicit = (!settings.get('chords') || settings.get('chords') === '.') && !Number(settings.get('bars'));
  return Array(implicit && section.bars <= 4 ? section.bars : 1).fill(clip).join(',');
}

function write(score, id, sceneName, pattern) {
  const {track} = score, source = context(score, sceneName);
  const layer = lines(id, pattern);
  // Keep the layer in place even when a step adds or removes a synth.
  function replace(items, key, added) {
    const at = items.findIndex(item => group(item[key]) === id);
    if (at < 0) return [...items, ...added];
    return [...items.slice(0, at), ...added, ...items.slice(at).filter(item => group(item[key]) !== id)];
  }
  const scenes = track.scenes.map(scene => {
    if (scene.name !== sceneName && scene.base !== sceneName) return scene;
    // Empty clips stop inheritance. A single rest would count as a bar.
    const fields = layer.map(({part, clip}) => field(part.id, scene.name === sceneName ? writtenClip(source, clip) : ''));
    if (scene.name === sceneName && !source.settings.has('chords')) fields.unshift(field('chords', '.'));
    return {...scene, fields: replace(scene.fields, 'target', fields)};
  });
  return {...track, parts: replace(track.parts, 'id', layer.map(line => line.part)), scenes};
}

export function hookTrack(score, scene, pattern) {
  return write(score, nextId(score.track), scene, pattern);
}

// Perform the hook across its scene before taking the listening excerpt.
// A glide at the start of the next bar can lengthen the last held note.
export function previewTrack(score, sceneName, pattern) {
  const {track} = score, {section, settings} = context(score, sceneName);
  const layer = lines(nextId(track), pattern);
  const fields = [field('bars', String(section.bars)), field('chords', settings.get('chords') ?? '.')];
  if (section.rubato) fields.push({target: 'tempo', sub: 'rubato',
    value: section.rubato.map(row => row.slice(1).join('_')).join(',')});
  if (settings.has('energy')) fields.push(field('energy', settings.get('energy')));
  for (const {part, clip} of layer) fields.push(field(part.id, clip));
  return {...track, key: section.key, meter: section.meter, tempo: section.tempo, auto: [], parts: layer.map(line => line.part),
    scenes: [{name: sceneName, base: null, fields}], form: [sceneName], formWritten: ''};
}

// Merge only groups the grid can write back exactly. A hand-edited pan,
// overlapping holds, or a reference in another scene stays in the text editor.
function readHook(score, id) {
  if (!id || score.warnings.length) return;
  const {parts, scenes} = score.track;
  const groupParts = parts.filter(p => group(p.id) === id);
  if (!groupParts.length || groupParts.length > tones.length) return;
  const values = Object.fromEntries(groupParts[0].params.map(p => [p.name, p.args[0]]));
  const register = Object.keys(registerPitch).find(key => registerPitch[key] === Number(values.reg));
  const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  if (!register || !inRange(+values.port, 0, 240) || !inRange(+values.bend, -12, 12) ||
      ![values.drive, values.warp, values.ring, values.fold, values.lift, values.rev].every(n => inRange(+n, 0, 100))) return;
  const steps = Array(16).fill(null);
  let scene;
  for (const s of scenes) for (const f of s.fields) {
    if (group(f.target) !== id || !f.value) continue;
    const tone = tones.find(t => id + sounds[t].suffix === f.target);
    if (!tone || f.sub !== null || (scene && scene !== s.name)) return;
    scene = s.name;
    const tokens = f.value.split(',', 1)[0].match(/p?[1-8]|[.-]/g);
    if (tokens?.length !== 16) return;
    let hit;
    for (const [i, token] of tokens.entries()) {
      if (token === '.') { hit = null; continue; }
      if (token === '-') { if (!hit) return; hit.span++; continue; }
      if (steps[i]) return;
      hit = {tone, degree: Number(token.at(-1)), span: 1, glide: token.startsWith('p')};
      steps[i] = hit;
    }
  }
  if (!scene || !steps.some(Boolean) || !score.performance.sections.some(s => s.name === scene)) return;
  const pattern = {steps, register, port: +values.port, bend: +values.bend, drive: +values.drive, warp: +values.warp,
    ring: +values.ring, fold: +values.fold, lift: +values.lift, space: +values.rev};
  const rebuilt = write(score, id, scene, pattern);
  if (JSON.stringify(rebuilt.parts) !== JSON.stringify(parts)) return;
  for (const [i, s] of scenes.entries()) {
    if (rebuilt.scenes[i] === s) {
      if (s.fields.some(f => group(f.target) === id)) return;
    } else if (JSON.stringify(rebuilt.scenes[i].fields) !== JSON.stringify(s.fields)) return;
  }
  return {id, scene, pattern};
}

export function editableHooks(score) {
  const ids = new Set(score.track.parts.map(p => group(p.id)));
  return [...ids].map(id => readHook(score, id)).filter(Boolean);
}

export function updateHook(score, id, scene, pattern) {
  if (readHook(score, id)?.scene !== scene) throw new RangeError('Edit this part in the score.');
  return write(score, id, scene, pattern);
}
