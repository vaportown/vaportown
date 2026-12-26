// Keep the page in place when someone picks a device. Swiping moves the same strip.
const strip = document.querySelector('.devices');
const links = document.querySelectorAll('.pair nav a');
function selectedDevice() {
  const onPhone = strip.scrollLeft < strip.firstElementChild.offsetWidth / 2;
  for (const link of links) {
    if ((link.hash === '#iphone') === onPhone) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
for (const link of links) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    strip.scrollTo({ left: document.querySelector(link.hash).offsetLeft });
  });
}
strip.addEventListener('scroll', selectedDevice);
selectedDevice();

// The static figures own the text and layout. Only the visible copy changes.
const story = document.querySelector('.story');
const steps = [...story.querySelectorAll('.step')];
const chapters = document.querySelectorAll('.tour a');
const originals = steps.map(step => step.querySelector('.window > div'));
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
let stage, observer, active, repaint, animations = [];
let typed = false;

function typePrompt(root) {
  if (typed || !Element.prototype.animate) return;
  typed = true;
  for (const entry of root.querySelectorAll('.entry')) {
    const count = entry.textContent.length;
    const timing = { duration: 900, easing: `steps(${count})` };
    animations.push(
      entry.animate({ clipPath: ['inset(0 100% 0 0)', 'inset(0)'] }, timing),
      entry.nextElementSibling.animate({ transform: [`translateX(-${count}ch)`, 'none'] }, timing),
    );
  }
}

function finishTyping() {
  for (const animation of animations) animation.cancel();
  animations = [];
}

// Compare against what is on screen, even halfway through a previous redraw.
// Replace just the changed rows, in reading order or in reverse on the way up.
function show(index) {
  if (index === active) return;
  finishTyping();
  cancelAnimationFrame(repaint);
  const source = originals[index];
  const target = stage.querySelector('.screen:not(.small)');
  stage.querySelector('.small').replaceWith(source.querySelector('.small').cloneNode(true));
  const rows = source.querySelector('.screen:not(.small)').children;
  const changes = [...rows].map((row, i) => [target.children[i], row])
    .filter(([old, next]) => !old.isEqualNode(next));
  if (index < active) changes.reverse();

  const start = performance.now();
  let done = 0;
  function draw(now) {
    const count = Math.min(changes.length, Math.ceil((now - start) * changes.length / 200));
    while (done < count) {
      const [old, next] = changes[done++];
      old.replaceWith(next.cloneNode(true));
    }
    if (done < changes.length) repaint = requestAnimationFrame(draw);
  }
  draw(active === undefined ? start + 200 : start);
  stage.querySelector('.system').replaceWith(source.querySelector('.system').cloneNode(true));
  stage.querySelector('.bar').replaceWith(source.querySelector('.bar').cloneNode(true));
  // Browser Find can reveal any other capture. Don't index the visible one twice.
  if (active !== undefined) {
    originals[active].setAttribute('hidden', 'until-found');
    chapters[active].removeAttribute('aria-current');
  }
  chapters[index].setAttribute('aria-current', 'location');
  source.setAttribute('hidden', '');
  active = index;
}

function pin() {
  stage = document.createElement('div');
  stage.className = 'stage';
  stage.setAttribute('aria-hidden', 'true');
  const frame = document.createElement('div');
  frame.className = 'window';
  frame.append(originals[0].cloneNode(true));
  stage.append(frame);
  story.append(stage);
  for (const original of originals) original.setAttribute('hidden', 'until-found');
}

function restore() {
  observer?.disconnect();
  cancelAnimationFrame(repaint);
  finishTyping();
  stage?.remove();
  if (active !== undefined) chapters[active].removeAttribute('aria-current');
  stage = observer = active = undefined;
  for (const original of originals) original.removeAttribute('hidden');
  story.classList.remove('guided');
}

function layout() {
  if (!motion.matches || !matchMedia('screen').matches) return restore();
  const wide = getComputedStyle(story).getPropertyValue('--pin');
  if (!wide && stage) restore();
  story.classList.add('guided');
  if (!wide) return typePrompt(originals[0]);
  if (!stage) pin();
  observer?.disconnect();
  // Observe a thin strip at mid-height. At a boundary both steps can touch it,
  // then only the departing step reports a change. Remember the other one.
  const inset = Math.floor(innerHeight / 2) - 1;
  const middle = new Set();
  observer = new IntersectionObserver((entries, current) => {
    if (current !== observer) return;
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) middle.add(target);
      else middle.delete(target);
    }
    const [hit] = middle;
    // Home, End, or a deep link can skip the entire story.
    if (hit) show(steps.indexOf(hit));
    else show(entries[0].boundingClientRect.top > inset ? 0 : steps.length - 1);
    if (active === 0) typePrompt(stage);
  }, { rootMargin: `-${inset}px 0px` });
  steps.forEach(step => observer.observe(step));
}

if ('IntersectionObserver' in window) {
  layout();
  motion.addEventListener('change', layout);
  window.addEventListener('resize', layout);
  window.addEventListener('beforeprint', restore);
  window.addEventListener('afterprint', layout);
  story.addEventListener('beforematch', () => {
    // Keep every match in its original place while the reader searches.
    window.removeEventListener('resize', layout);
    window.removeEventListener('afterprint', layout);
    motion.removeEventListener('change', layout);
    restore();
  }, { once: true });
}
