// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export function formatTime(seconds) {
  const length = Math.round(seconds);
  return Math.floor(length / 60) + ':' + String(length % 60).padStart(2, '0');
}

export function barStarts(sections) {
  return sections.flatMap(({start, end, bars}) =>
    Array.from({length: bars}, (_, i) => start + i * (end - start) / bars));
}

const barIndex = (bars, at) => Math.max(0, bars.findLastIndex(start => start <= at + .001));

export function barTarget(bars, at, key, shift) {
  if (!bars.length) return;
  if (key === 'Home') return bars[0];
  if (key === 'End') return bars.at(-1);
  if (!['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(key)) return;
  const bar = barIndex(bars, at);
  const step = (key === 'ArrowRight' || key === 'ArrowUp' ? 1 : -1) * (shift ? 4 : 1);
  return bars[Math.max(0, Math.min(bars.length - 1, bar + step))];
}

// Display the proposed position while dragging. Rendering audio waits for a single commit on release.
export function createScrubber(element, {seek, preview, toggle, elapsed}) {
  let seconds = 0, bars = [], position = 0, pointer = null, drawn = null;
  function draw(time) {
    if (time === drawn) return;
    drawn = time;
    const label = formatTime(time);
    element.style.setProperty('--position', Math.min(100, time / seconds * 100) + '%');
    element.setAttribute('aria-valuenow', time.toFixed(2));
    if (elapsed.textContent !== label || !element.hasAttribute('aria-valuetext')) {
      elapsed.textContent = label;
      element.setAttribute('aria-valuetext', label + ' of ' + formatTime(seconds));
    }
  }
  function update(at) {
    if (!(seconds > 0) || !Number.isFinite(at)) return;
    position = Math.max(0, Math.min(seconds, at));
    if (pointer === null) draw(position);
  }
  function cancel() {
    if (pointer === null) return;
    pointer = null;
    preview?.(null);
    draw(position);
  }
  function target(event) {
    const {left, width} = element.getBoundingClientRect();
    return Math.max(0, Math.min(seconds - .05, (event.clientX - left) / Math.max(1, width) * seconds));
  }
  function commit(at) {
    pointer = null;
    preview?.(null);
    update(at);
    seek(position);
  }
  element.onpointerdown = event => {
    if (pointer !== null || !event.isPrimary || event.button !== 0 || !(seconds > 0)) return;
    element.focus({preventScroll: true});
    element.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    element.onpointermove(event);
  };
  element.onpointermove = event => {
    if (event.pointerId !== pointer) return;
    const time = target(event);
    draw(time);
    preview?.(time);
  };
  element.onpointerup = event => {
    if (event.pointerId === pointer) commit(target(event));
  };
  element.onpointercancel = element.onlostpointercapture = event => {
    if (event.pointerId === pointer) cancel();
  };
  element.onblur = cancel;
  element.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') { cancel(); return; }
    if (pointer !== null) return;
    if (toggle && event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) toggle();
      return;
    }
    const at = barTarget(bars, position, event.key, event.shiftKey);
    if (at === undefined) return;
    event.preventDefault();
    commit(at);
  };
  return {
    cancel, update,
    get time() { return position; },
    get bar() { return barIndex(bars, position) + 1; },
    reset(duration, starts) {
      cancel();
      seconds = duration;
      drawn = null;
      bars = starts;
      element.tabIndex = 0;
      element.setAttribute('aria-valuemin', '0');
      element.setAttribute('aria-valuemax', seconds.toFixed(2));
      element.removeAttribute('aria-valuetext');
      update(0);
    },
  };
}
