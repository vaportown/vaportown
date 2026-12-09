// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The picture of the music: the score view by default, with the 3D roll a switch away.
// Both take the same calls from the player (show, paint, focus, inset, colours, turn, home),
// so the player does not need to know which one is on screen.
import {createRoll} from './roll.mjs';
import {createScoreView} from './score-view.mjs';

const remembered = 'vapor-music-view';
const labels = {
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

export function createDisplay(canvas, {onSeek} = {}) {
  const main = canvas.parentElement;
  const score = createScoreView(canvas, {onSeek});
  let mode = 'score', roll = null, rollCanvas = null, shown = null, stale = false, focused = null, edges = null;
  try {
    const asked = new URLSearchParams(location.search).get('view');
    mode = asked === '3d' || asked === 'roll' ? 'roll' : asked === 'score' ? 'score' : localStorage.getItem(remembered) === 'roll' ? 'roll' : 'score';
  } catch { /* private mode */ }

  function ensureRoll() {
    if (roll) return roll;
    rollCanvas = Object.assign(document.createElement('canvas'), {className: 'roll-3d'});
    rollCanvas.setAttribute('aria-hidden', 'true');
    canvas.after(rollCanvas);
    roll = createRoll(rollCanvas);
    // The roll turns when dragged, as the field did before the score view.
    let drag = null;
    rollCanvas.onpointerdown = event => { drag = [event.clientX, event.clientY]; rollCanvas.setPointerCapture(event.pointerId); };
    rollCanvas.onpointermove = event => { if (!drag) return; roll.turn((event.clientX - drag[0]) * -.004, (event.clientY - drag[1]) * .006); drag = [event.clientX, event.clientY]; };
    rollCanvas.onpointerup = rollCanvas.onpointercancel = () => { drag = null; };
    rollCanvas.ondblclick = () => roll.home();
    stale = true;
    return roll;
  }

  // A switch between the two pictures, kept with the key to the parts.
  const group = document.createElement('div');
  group.className = 'view-switch'; group.setAttribute('role', 'group'); group.setAttribute('aria-label', 'Picture');
  const buttons = Object.fromEntries([['score', 'Score'], ['roll', '3D roll']].map(([id, text]) => {
    const button = Object.assign(document.createElement('button'), {type: 'button', textContent: text});
    button.dataset.view = id;
    button.onclick = () => set(id);
    group.append(button);
    return [id, button];
  }));
  const legend = document.querySelector('.hud.legend');
  legend?.append(group);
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

  function set(next, remember = true) {
    mode = next === 'roll' ? 'roll' : 'score';
    if (remember) try { localStorage.setItem(remembered, mode); } catch { /* private mode */ }
    if (mode === 'roll') {
      ensureRoll();
      if (stale && shown) { roll.show(...shown); stale = false; }
      roll.focus(focused);
      if (edges) roll.inset(edges);
      roll.resize();
    }
    score.active = mode === 'score';
    if (rollCanvas) rollCanvas.hidden = mode !== 'roll';
    main.dataset.view = mode; canvas.dataset.view = mode;
    canvas.setAttribute('aria-label', labels[mode]);
    for (const [id, button] of Object.entries(buttons)) button.setAttribute('aria-pressed', String(id === mode));
    if (rollKey) rollKey.hidden = mode !== 'roll';
    key.hidden = mode !== 'score';
  }
  set(mode, false);

  return {
    show(performance, options) {
      shown = [performance, options];
      score.show(performance, options);
      if (roll && mode === 'roll') roll.show(performance, options); else stale = true;
    },
    paint(now, clock) { if (mode === 'roll' && roll) roll.paint(now, clock); else score.paint(now, clock); },
    focus(part) { focused = part ?? null; score.focus(part); roll?.focus(part); },
    inset(next) { edges = next; score.inset(next); roll?.inset(next); },
    colours: () => score.colours(),
    turn(dx, dy) { if (mode === 'roll') roll?.turn(dx, dy); },
    home() { if (mode === 'roll') roll?.home(); else score.home(); },
    resize() { score.resize(); roll?.resize(); },
    get view() { return mode; },
    set view(next) { set(next); },
    stats: () => score.stats(),
    dispose() { score.dispose(); roll?.dispose(); rollCanvas?.remove(); group.remove(); key.remove(); },
  };
}
