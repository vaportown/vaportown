// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// All pictures follow the player's transport, part focus, and visible area.
import {createStage} from './stage.mjs';
import {createRoll} from './roll.mjs';
import {createScoreView} from './score-view.mjs';

const remembered = 'vapor-music-view';
const labels = {
  avatars: 'Instrument avatars. Beams connect players to keys and drum pads. The arcs above the players show their notes. Pick a part to bring its player forward.',
  score: 'Score view. Time runs left to right through a fixed playhead. Chords, scenes and each part are drawn in their own lanes, with the effects on each part above it.',
  roll: 'Piano roll. Pitch runs across, time runs toward you, and a note sounds as it crosses the bright line. Each part has a colour; its effects are drawn on its notes.',
};

// The key to the score view, in the vocabulary it draws.
const scoreKey = [
  ['Chords', [['s fn0', 'tonic'], ['s fn1', 'predominant'], ['s fn2', 'dominant'], ['s fn3', 'borrowed'], ['s fn4', 'chromatic']]],
  ['Notes', [['s note', 'chord tone'], ['s note dot', 'colour tone: 7, 9, 11, 13'], ['s note hollow', 'passing or neighbour'], ['s note hatch', 'outside the key'],
    ['s note accent', 'accent'], ['s ring', 'left to ring'], ['s glide', 'glide'], ['s echo', 'echo repeats']]],
  ['Drums', [['s hit', 'hit, sized by velocity'], ['s hit ghost', 'ghost note'], ['s hit accent', 'accent'], ['s roll', 'roll']]],
  ['Lanes', [['s motif', 'a melodic idea; A′ returns transposed'], ['s rows', 'lighter rows are in the key, tinted rows in the chord'], ['s curve', 'filter and level sweeps']]],
];

function initialView(studio) {
  const asked = new URLSearchParams(location.search).get('view');
  if (asked === '3d') return 'roll';
  if (asked === 'visualizer') return 'avatars';
  if (Object.hasOwn(labels, asked)) return asked;
  if (studio === 'piano-roll') return 'roll';
  try { return localStorage.getItem(remembered); } catch { return 'score'; }
}

export function createDisplay(canvas, {onSeek, onView, onError} = {}) {
  const main = canvas.parentElement;
  const score = createScoreView(canvas, {onSeek});
  const views = {score};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let stage, surface, observer, visualizer, disposed = false;
  let mode = 'score', current = score, shown = null, focused = null, edges = {};
  let request = 0;

  function ensureStage() {
    if (stage) return;
    surface = Object.assign(document.createElement('canvas'), {className: 'roll-3d'});
    surface.setAttribute('aria-hidden', 'true');
    stage = createStage(surface);
    canvas.after(surface);
    const resize = () => { if (!surface.hidden) current.resize(); };
    observer = new ResizeObserver(resize);
    observer.observe(surface);
    surface.addEventListener('webglcontextrestored', resize);
    let drag = null;
    surface.onpointerdown = event => { drag = [event.clientX, event.clientY]; surface.setPointerCapture(event.pointerId); };
    surface.onpointermove = event => {
      if (!drag) return;
      current.turn((event.clientX - drag[0]) * -.004, (event.clientY - drag[1]) * .006);
      drag = [event.clientX, event.clientY];
    };
    surface.onpointerup = surface.onpointercancel = surface.onlostpointercapture = () => { drag = null; };
    surface.ondblclick = () => current.home();
  }

  // Only load the film shaders when a listener chooses Avatars. A second
  // click or navigation can supersede the request before its import resolves.
  async function select(id, remember = true) {
    const token = ++request;
    group.removeAttribute('aria-busy');
    if (!Object.hasOwn(labels, id)) id = 'score';
    try {
      if (id === 'avatars' && !visualizer) {
        group.setAttribute('aria-busy', 'true');
        visualizer = await import('./visualizer.mjs');
        if (disposed || token !== request) return;
        group.removeAttribute('aria-busy');
      }
      if (id !== 'score') {
        ensureStage();
        if (id === 'roll') views.roll ??= createRoll(surface, stage);
        else views.avatars ??= visualizer.createVisualizer(surface, {stage, reducedMotion: reduced.matches});
        if (shown && current !== views[id]) views[id].show(...shown);
      }
    } catch (error) {
      if (disposed || token !== request) return;
      console.warn(error);
      group.removeAttribute('aria-busy');
      onError?.('The 3D view could not load. Reload the player to try again.');
      id = 'score';
    }
    mode = id;
    current = views[id];
    if (remember) try { localStorage.setItem(remembered, mode); } catch { /* private mode */ }
    score.active = mode === 'score';
    if (surface) surface.hidden = score.active;
    main.dataset.view = canvas.dataset.view = mode;
    canvas.setAttribute('aria-label', labels[mode]);
    for (const [name, button] of Object.entries(buttons)) button.setAttribute('aria-pressed', String(name === mode));
    if (rollKey) rollKey.hidden = mode !== 'roll';
    key.hidden = mode !== 'score';
    avatarKey.hidden = mode !== 'avatars';
    current.focus(focused);
    current.inset(edges);
    current.resize();
    if (remember || visualizer) onView?.(mode);
  }

  const group = document.createElement('div');
  group.className = 'view-switch'; group.setAttribute('role', 'group'); group.setAttribute('aria-label', 'Picture');
  const buttons = Object.fromEntries([['score', 'Score'], ['roll', '3D roll'], ['avatars', 'Avatars']].map(([id, text]) => {
    const button = Object.assign(document.createElement('button'), {type: 'button', textContent: text});
    button.dataset.view = id;
    button.onclick = () => void select(id);
    group.append(button);
    return [id, button];
  }));
  const legend = document.querySelector('.hud.legend');
  legend?.prepend(group);
  // The key: the score view's own list sits beside the roll's.
  const keybox = document.getElementById('keybox'), rollKey = keybox?.querySelector('ul');
  const key = document.createElement('div');
  key.className = 'score-key';
  for (const [heading, rows] of scoreKey) {
    const list = document.createElement('ul');
    list.setAttribute('aria-label', heading);
    list.append(Object.assign(document.createElement('li'), {className: 'head', textContent: heading}));
    for (const [glyph, text] of rows) {
      const item = document.createElement('li');
      item.append(Object.assign(document.createElement('i'), {className: glyph}), text);
      list.append(item);
    }
    key.append(list);
  }
  keybox?.append(key);

  const avatarKey = document.createElement('dl');
  avatarKey.className = 'avatar-key';
  for (const [name, action] of [
    ['Stage', 'Pick a part to bring its player and notes forward. Pick it again to see the group.'],
    ['Notes', 'Pitch rises from left to right across the keys. A beam joins each player to its key or drum pad.'],
    ['Arcs', 'Read from left to right. Notes sound at the centre. Higher notes sit above lower ones.'],
    ['Instruments', 'Kicks send out rings. Plucks shake strings. Leads draw their wave, and bass moves the speakers.'],
    ['Effects', 'Echo draws outlines on pitched notes. Drive heats the edges. Tremolo ripples, stutter cuts gaps, and reverb leaves a glow.'],
    ['Edits', 'Chops split the picture. A tape brake stretches the lights. Turn on reduced motion on your device to hold the picture in place.'],
    ['Camera', 'Drag to turn the view. Double-click or press Home to reset it.'],
  ]) {
    avatarKey.append(Object.assign(document.createElement('dt'), {textContent: name}),
      Object.assign(document.createElement('dd'), {textContent: action}));
  }
  keybox?.append(avatarKey);
  const motion = () => views.avatars?.motion(reduced.matches);
  reduced.addEventListener('change', motion);
  void select(initialView(main.dataset.studioMode), false);

  return {
    show(performance, options) {
      shown = [performance, options];
      score.show(...shown);
      if (current !== score) current.show(...shown);
    },
    paint(now, clock) {
      if (mode === 'avatars') current.paint(now);
      else current.paint(now, clock);
    },
    focus(part) { focused = part ?? null; current.focus(focused); },
    inset(next) { edges = next; current.inset(next); },
    colours: () => score.colours(),
    turn(dx, dy) { current.turn(dx, dy); },
    home() { current.home(); },
    resize() { current.resize(); },
    get view() { return mode; },
    set view(next) { void select(next); },
    stats: () => score.stats(),
    dispose() {
      disposed = true;
      observer?.disconnect();
      reduced.removeEventListener('change', motion);
      for (const view of Object.values(views)) view.dispose();
      stage?.dispose(); surface?.remove();
      group.remove(); key.remove(); avatarKey.remove();
    },
  };
}
