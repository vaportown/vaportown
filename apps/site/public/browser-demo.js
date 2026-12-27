// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A local illustration. The sheet never accepts input or contacts Google.
// The completed sheet is also the static, script-free version.
const demo = document.querySelector('.handoff');
const main = demo.querySelector('.vb-main');
const toggle = demo.querySelector('button');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const duration = 10_000;
const work = 2200;
const handBack = 5100;
const restart = 9700;
const tracks = [];
const at = (ms, frame) => ({ offset: ms / duration, ...frame });

function animate(element, frames) {
  const track = element.animate(frames, { duration, iterations: Infinity });
  track.pause();
  tracks.push(track);
  return track;
}

// Fade each message out before the next text appears in the same space.
function show(selector, from, until) {
  const appear = time => [at(time + 120, {opacity: 0}), at(time + 260, {opacity: 1})];
  const initial = from ? 0 : 1;
  const frames = [at(0, {opacity: initial})];
  if (from) frames.push(...appear(from));
  frames.push(at(until, {opacity: 1}), at(until + 120, {opacity: 0}));
  if (!from) frames.push(...appear(restart));
  frames.push(at(duration, {opacity: initial}));
  for (const element of demo.querySelectorAll(selector)) animate(element, frames);
}
show('.gs-chooser, .gs-personal, .vb-ask', 0, work);
show('.vb-ready', work, handBack);
show('.gs-before, .vb-actions, .vb-signal, .vb-sample', 0, handBack);
show('.gs-cells tbody span:not(.gs-after)', work, restart);
show('.gs-after, .vb-answer, .vb-finished, .vb-result', handBack, restart);
// The tab and profile keep their icons as the request comes and goes.
for (const selector of ['.vb-chosen', '.vb-tabs span', '.vb-request']) {
  const element = demo.querySelector(selector);
  const style = getComputedStyle(element);
  const idle = {backgroundColor: style.backgroundColor, borderTopColor: style.borderTopColor};
  const waiting = selector === '.vb-request'
    ? {backgroundColor: '#2d2922', borderTopColor: '#d49b27'}
    : {backgroundColor: '#4a4030', borderTopColor: style.borderTopColor};
  animate(element, [at(0, waiting), at(handBack, waiting), at(handBack + 200, idle),
    at(restart, idle), at(duration, waiting)]);
}
animate(main.querySelector('.vb-time'), [
  { transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1 },
]);

// Let the browser interpolate the arc between samples. The pointer only
// needs new keyframes when the layout changes, even if it's paused.
function glide(from, to, start, end, bendX, bendY) {
  return Array.from({length: 25}, (_, i) => {
    const t = i / 24;
    const p = t * t * (3 - 2 * t); // Accelerate and come to rest at the target.
    const arc = 4 * p * (1 - p);
    const x = from.x + (to.x - from.x) * p + bendX * arc;
    const y = from.y + (to.y - from.y) * p + bendY * arc;
    return at(start + t * (end - start), {transform: `translate3d(${x}px, ${y}px, 0)`});
  });
}

const pointer = main.querySelector('.vb-pointer');
const choice = main.querySelector('.gs-choice');
const back = main.querySelector('.vb-return');
function path() {
  const origin = main.getBoundingClientRect();
  // Measure from the center, which stays put as the control presses in.
  const target = (element, dx, dy) => {
    const box = element.getBoundingClientRect();
    return {
      x: box.left + box.width / 2 - origin.left + dx,
      y: box.top + box.height / 2 - origin.top + dy,
    };
  };
  const profile = target(choice, 78, -2);
  const button = target(back, 14, 7);
  const entry = { x: profile.x - Math.min(origin.width * .48, 184), y: profile.y + 72 };
  const frames = [
    ...glide(entry, profile, work - 960, work - 240, -4, -17),
    ...glide(profile, button, handBack - 1060, handBack - 220, 22, 0),
  ];
  // Hold the endpoints while fading. Otherwise the browser interpolates
  // back to the untransformed corner during the second click.
  return [{...frames[0], offset: 0}, ...frames, {...frames.at(-1), offset: 1}];
}
const travel = animate(pointer, path());
const resize = new ResizeObserver(() => travel.effect.setKeyframes(path()));
for (const element of [main, choice, back]) resize.observe(element);
animate(pointer, [
  at(0, {opacity: 0}), at(work - 1000, {opacity: 0}), at(work - 810, {opacity: 1}),
  at(handBack + 120, {opacity: 1}), at(handBack + 340, {opacity: 0}), at(duration, {opacity: 0}),
]);

// Land, press, then release into the next step. Keep the ring centered on
// the tip as the arrow springs back to its resting size.
const clicks = [work, handBack];
const scale = size => `scale(${size})`;
animate(pointer.querySelector('svg'), clicks.flatMap(time => [
  at(time - 110, {transform: scale(1), easing: 'ease-in'}),
  at(time - 25, {transform: scale(.87), easing: 'ease-out'}),
  at(time + 100, {transform: scale(1.04), easing: 'ease-in-out'}),
  at(time + 200, {transform: scale(1)}),
]));
animate(pointer.querySelector('.vb-pulse'), clicks.flatMap(time => [
  at(time - 65, {opacity: 0, transform: scale(.18)}),
  at(time, {opacity: 1, transform: scale(.48), easing: 'ease-out'}),
  at(time + 340, {opacity: 0, transform: scale(1)}),
]));
for (const [element, time] of [[choice, work], [back, handBack]]) {
  const rest = {backgroundColor: getComputedStyle(element).backgroundColor, transform: scale(1)};
  animate(element, [
    at(time - 310, rest),
    at(time - 110, {backgroundColor: '#e3efff', transform: scale(1), easing: 'ease-in'}),
    at(time - 25, {backgroundColor: '#bfd9ff', transform: scale(.97), easing: 'ease-out'}),
    at(time + 115, rest),
  ]);
}

function play(playing, reset = false) {
  for (const track of tracks) {
    if (reset) track.currentTime = playing ? 0 : duration * .8;
    if (playing) track.play();
    else track.pause();
  }
  toggle.setAttribute('aria-label', playing ? 'Pause demo' : 'Play demo');
}
const start = () => play(!motion.matches, true);
start();
motion.addEventListener('change', start);
toggle.addEventListener('click', () => play(toggle.getAttribute('aria-label') === 'Play demo'));
toggle.hidden = false;
