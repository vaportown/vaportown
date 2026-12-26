// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A local illustration. The sheet never accepts input or contacts Google.
// The completed sheet is also the static, script-free version.
const demo = document.querySelector('.handoff');
const main = demo.querySelector('.vb-main');
const toggle = demo.querySelector('button');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const duration = 12000;
const tracks = [];
function animate(selector, frames) {
  for (const element of main.querySelectorAll(selector)) {
    const track = element.animate(frames, { duration, iterations: Infinity });
    track.pause();
    tracks.push(track);
  }
}

// Keep all three messages in one grid cell, including during a crossfade.
const work = .25;
const handBack = .56;
const restart = .96;
function show(selector, from, until) {
  const frames = [{ offset: 0, opacity: from === 0 ? 1 : 0 }];
  if (from) frames.push({ offset: from, opacity: 0 }, { offset: from + .025, opacity: 1 });
  frames.push({ offset: until, opacity: 1 }, { offset: until + .025, opacity: 0 });
  if (!from) frames.push({ offset: restart, opacity: 0 }, { offset: restart + .025, opacity: 1 });
  frames.push({ offset: 1, opacity: from === 0 ? 1 : 0 });
  animate(selector, frames);
}
show('.gs-chooser, .gs-personal, .vb-ask', 0, work);
show('.vb-ready', work, handBack);
show('.gs-before, .vb-actions', 0, handBack);
show('.gs-cells tbody span:not(.gs-after)', work, restart);
show('.gs-after, .vb-answer, .vb-finished', handBack, restart);
animate('.vb-time', [{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1 }]);

// Anchor the simulated clicks to the rendered controls, including when
// Return to agent moves below the message on a narrow screen.
const choice = main.querySelector('.gs-choice');
const back = main.querySelector('.vb-return');
function locate() {
  const origin = main.getBoundingClientRect();
  for (const [id, el] of [['work', choice], ['back', back]]) {
    const box = el.getBoundingClientRect();
    main.style.setProperty('--' + id + '-x', box.left + box.width * .76 - origin.left + 'px');
    main.style.setProperty('--' + id + '-y', box.top + box.height * .65 - origin.top + 'px');
  }
}
locate();
const resize = new ResizeObserver(locate);
for (const element of [main, choice, back]) resize.observe(element);
const atWork = 'translate(var(--work-x), var(--work-y))';
const atBack = 'translate(var(--back-x), var(--back-y))';
const ease = 'ease-in-out';
animate('.vb-pointer', [
  { offset: 0, transform: atWork + ' translate(-105px, 65px)', opacity: 0 },
  { offset: .07, transform: atWork + ' translate(-105px, 65px)', opacity: 1, easing: ease },
  { offset: .215, transform: atWork, opacity: 1 },
  { offset: work, transform: atWork + ' scale(.74)', opacity: 1 },
  { offset: .28, transform: atWork, opacity: 1 },
  { offset: .36, transform: atWork, opacity: 1, easing: ease },
  { offset: .525, transform: atBack, opacity: 1 },
  { offset: handBack, transform: atBack + ' scale(.74)', opacity: 1 },
  { offset: .59, transform: atBack, opacity: 1 },
  { offset: .65, transform: atBack + ' translate(8px, 5px)', opacity: 0 },
  { offset: 1, transform: atBack, opacity: 0 },
]);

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
