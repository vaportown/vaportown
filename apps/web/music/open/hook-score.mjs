// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const registerPitch = {tenor: 50, alto: 62, soprano: 74};
const field = (target, value) => ({target, sub: null, value});

/** One bar. A new attack cuts any hold, and a glide prefix takes no time. */
export function hookClip({steps}) {
  let end = 0;
  return steps.map((hit, i) => {
    if (!hit) return i < end ? '-' : '.';
    end = i + hit.span;
    return (hit.glide ? 'p' : '') + hit.degree;
  }).join('');
}

function nextId(track) {
  // A draft may refer to a part before the writer gives it an instrument.
  const ids = new Set(track.parts.map(part => part.id));
  for (const scene of track.scenes) for (const {target} of scene.fields) ids.add(target);
  let id = 'hook';
  for (let n = 2; ids.has(id); n++) id = 'hook' + n;
  return id;
}

function voice(id, {steps, register, port, bend, drive, flip, space}) {
  const words = steps.filter(Boolean).map(hit => hit.word).join(',');
  if (!words) throw new RangeError('Add a syllable to the hook.');
  const settings = {words, reg: registerPitch[register], human: 0, port, bend, drive, flip, rev: space, dly: Math.round(space / 2)};
  return {id, inst: 'emma', params: Object.entries(settings).map(([name, value]) => ({name, args: [String(value)]}))};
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

// A groove with only named idioms defaults to four bars. A single literal
// bar would shorten it. Keep repeats local so a child can infer its own length.
function writtenClip({section, settings}, pattern) {
  const implicit = (!settings.get('chords') || settings.get('chords') === '.') && !Number(settings.get('bars'));
  const bars = implicit && section.bars <= 4 ? section.bars : 1;
  return Array(bars).fill(hookClip(pattern)).join(',');
}

/** Add a part to every occurrence of one scene in a score returned by check(). */
export function hookTrack(score, sceneName, pattern) {
  const {track} = score, source = context(score, sceneName);
  const part = voice(nextId(track), pattern);
  const scenes = track.scenes.map(scene => {
    if (scene.name === sceneName) {
      const fields = [...scene.fields];
      if (!source.settings.has('chords')) fields.push(field('chords', '.'));
      fields.push(field(part.id, writtenClip(source, pattern)));
      return {...scene, fields};
    }
    // Empty clips stop inheritance. A single rest counts as a bar in the score.
    if (scene.base === sceneName) return {...scene, fields: [...scene.fields, field(part.id, '')]};
    return scene;
  });
  return {...track, parts: [...track.parts, part], scenes};
}

/** Audition the hook alone, with the scene's timing and the track's effect sends. */
export function previewTrack(score, sceneName, pattern) {
  const {track} = score, {section, settings} = context(score, sceneName);
  const part = voice(nextId(track), pattern);
  const fields = [field('bars', '1'), field('chords', settings.get('chords') ?? '.')];
  if (settings.has('energy')) fields.push(field('energy', settings.get('energy')));
  fields.push(field(part.id, hookClip(pattern)));
  return {...track, key: section.key, tempo: section.tempo, auto: [], parts: [part],
    scenes: [{name: sceneName, base: null, fields}], form: [sceneName], formWritten: ''};
}

// Only offer layers that the grid can reproduce exactly, including mutes
// in child scenes. Other notation and automation belong in the score editor.
function readHook(score, part, words) {
  if (score.warnings.length || part?.inst !== 'emma' || !/^hook(?:[2-9]|[1-9]\d+)?$/.test(part.id)) return;
  const refs = new Map();
  for (const scene of score.track.scenes) for (const f of scene.fields) {
    if (f.target !== part.id) continue;
    if (f.sub !== null || refs.has(scene.name)) return;
    refs.set(scene.name, f.value);
  }
  const scene = [...refs].find(([, clip]) => clip)?.[0];
  if (!scene || !score.performance.sections.some(s => s.name === scene)) return;
  for (const s of score.track.scenes) {
    if (s.name !== scene && refs.get(s.name) !== (s.base === scene ? '' : undefined)) return;
  }

  const values = Object.fromEntries(part.params.map(p => [p.name, p.args[0]]));
  const register = Object.keys(registerPitch).find(key => registerPitch[key] === Number(values.reg));
  const syllables = values.words?.split(',');
  // check() rejects unknown syllables. A caller can narrow the vocabulary further.
  if (!register || !syllables?.length || (words && !syllables.every(w => words.includes(w)))) return;
  const tokens = refs.get(scene).split(',', 1)[0].match(/p?[1-8]|[.-]/g);
  if (tokens?.length !== 16) return;
  let hit, i = 0;
  const steps = tokens.map(token => {
    if (token === '.') { hit = null; return null; }
    if (token === '-') { if (hit) hit.span++; return null; }
    hit = {word: syllables[i++], degree: Number(token.at(-1)), span: 1, glide: token.startsWith('p')};
    return hit;
  });
  if (i !== syllables.length) return;
  const pattern = {steps, register, port: +values.port, bend: +values.bend, drive: +values.drive, flip: +values.flip, space: +values.rev};
  const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  if (!inRange(pattern.port, 0, 240) || !inRange(pattern.bend, -12, 12) ||
      ![pattern.drive, pattern.flip, pattern.space].every(n => inRange(n, 0, 100))) return;
  if (JSON.stringify(voice(part.id, pattern)) !== JSON.stringify(part) ||
      writtenClip(context(score, scene), pattern) !== refs.get(scene)) return;
  return {id: part.id, scene, pattern};
}

export function editableHooks(score, words) {
  return score.track.parts.map(part => readHook(score, part, words)).filter(Boolean);
}

/** Replace the part and clip in place. A hook stays in its original scene. */
export function updateHook(score, id, scene, pattern) {
  const {track} = score;
  const saved = readHook(score, track.parts.find(p => p.id === id));
  if (!saved || saved.scene !== scene) throw new RangeError('Edit this part in the score.');
  const part = voice(id, pattern), value = writtenClip(context(score, scene), pattern);
  return {...track, parts: track.parts.map(p => p.id === id ? part : p),
    scenes: track.scenes.map(s => s.name !== scene ? s : {...s,
      fields: s.fields.map(f => f.target === id ? {...f, value} : f)})};
}
