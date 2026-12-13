// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// All pictures follow the player's transport, part focus, and visible area.
import {createStage} from './stage.mjs';
import {createRoll} from './roll.mjs';
import {createScoreView} from './score-view.mjs';

const remembered = 'vapor-music-view';
const labels = {
  score: 'Score view. Read from left to right. The playhead stays in place as the score moves past it. Chords, scenes, and parts have separate lanes. Each part’s effects appear above it.',
  roll: 'Piano roll. In the starting view, pitch rises to the right. Notes move toward you and sound as they cross the bright line. Each part has its own color. Effects appear on the notes.',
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
  if (Object.hasOwn(labels, asked)) return asked;
  if (studio === 'piano-roll') return 'roll';
  try {
    const saved = localStorage.getItem(remembered);
    return Object.hasOwn(labels, saved) ? saved : 'score';
  } catch { return 'score'; }
}

export function createDisplay(canvas, {onSeek, onView, onError} = {}) {
  const main = canvas.parentElement;
  const score = createScoreView(canvas, {onSeek});
  const views = {score};
  let stage, surface, observer;
  let mode = 'score', current = score, shown = null, focused = null, edges = {};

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

  function select(id, remember = true) {
    if (!Object.hasOwn(labels, id)) id = 'score';
    try {
      if (id === 'roll') {
        ensureStage();
        views.roll ??= createRoll(surface, stage);
        if (shown && current !== views.roll) views.roll.show(...shown);
      }
    } catch (error) {
      console.warn(error);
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
    current.focus(focused);
    current.inset(edges);
    current.resize();
    if (remember) onView?.(mode);
  }

  const group = document.createElement('div');
  group.className = 'view-switch'; group.setAttribute('role', 'group'); group.setAttribute('aria-label', 'Picture');
  const buttons = Object.fromEntries([['score', 'Score'], ['roll', '3D roll']].map(([id, text]) => {
    const button = Object.assign(document.createElement('button'), {type: 'button', textContent: text});
    button.dataset.view = id;
    button.onclick = () => select(id);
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
  select(initialView(main.dataset.studioMode), false);

  return {
    show(performance, options) {
      shown = [performance, options];
      score.show(...shown);
      if (current !== score) current.show(...shown);
    },
    paint(now, clock) { current.paint(now, clock); },
    focus(part) { focused = part ?? null; current.focus(focused); },
    inset(next) { edges = next; current.inset(next); },
    colours: () => score.colours(),
    turn(dx, dy) { current.turn(dx, dy); },
    home() { current.home(); },
    resize() { current.resize(); },
    get view() { return mode; },
    set view(next) { select(next); },
    stats: () => score.stats(),
    dispose() {
      observer?.disconnect();
      for (const view of Object.values(views)) view.dispose();
      stage?.dispose(); surface?.remove();
      group.remove(); key.remove();
    },
  };
}
