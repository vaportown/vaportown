// The two branches of a single-line diagram show one placement decision.
import { code } from '../code.mjs';

const command = 'vapor-grid run -- cargo test';
const choices = [['This Mac', 'Busy'], ['Second Mac', 'Running tests']];
export const grid = {
  label: 'Example queue', title: 'cargo test',
  sample: {
    html: `<div class="power-map">
<div class="power-label">Vapor Grid</div>
<svg viewBox="0 0 400 124" width="400" height="124" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
<path d="M200 0v32H100v25m0 32v34" stroke-dasharray="4 5"/>
<path d="M100 89 80 64" stroke-linecap="round"/>
<circle cx="100" cy="57" r="4"/><circle cx="100" cy="89" r="4"/>
<g class="energized"><path d="M200 0v32h100v91" stroke-width="3"/>
<circle cx="200" cy="32" r="4" fill="currentColor"/>
<circle cx="300" cy="57" r="4"/><circle cx="300" cy="89" r="4"/>
<path d="m293 114 7 7 7-7" stroke-linecap="round"/></g></svg>
<div class="loads">${choices.map(([host, state]) => `<div>${host}<strong>${state}</strong></div>`).join('')}</div></div>
${code(command)}`,
    text: `${choices.map(([host, state]) => '- **' + host + '** ' + state).join('\n')}\n\n\x60\x60\x60sh\n${command}\n\x60\x60\x60`,
  },
  styles: `.power-map { --copper: light-dark(#a7380c, #ff976a); padding: 26px 12px; text-align: center; color: var(--soft); }
.power-label { color: var(--ink); font: 16px/1.6 var(--mono); }
.power-map svg { display: block; width: 100%; height: auto; margin: 6px 0 10px; }
.energized, .loads div:last-child strong { color: var(--copper); }
.loads { display: grid; grid-template-columns: 1fr 1fr; font-size: 15px; }
.loads strong { display: block; font: 16px/1.6 var(--mono); color: var(--ink); }
.power-map + pre { background: transparent; border-top: 1px solid var(--line); border-radius: 0; align-items: center; }
.power-map + pre code { white-space: pre-wrap; }
.power-map + pre button { min-height: 44px; margin-block: -10px; }
@media (max-width: 460px) { .loads strong, .power-map + pre { font-size: 13px; } }`,
};
