// One job moves from the queue to the available Mac.
import { code } from '../code.mjs';

const command = 'vapor grid run -- cargo test';
const choices = [['This Mac', 'Busy'], ['Second Mac', 'Running tests']];
export const grid = {
  label: 'Example queue', title: 'cargo test',
  sample: {
    html: `<div class="power-map">
<div class="power-label">Vapor Grid</div>
<svg viewBox="0 0 400 124" width="400" height="124" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
<defs>
<g id="machine">
<rect x="-56" y="-41" width="112" height="76" rx="6"/>
<path d="M-65 35H65l-6 6H-59z" fill="currentColor"/>
<path d="M-55-22H55"/>
<path d="M-45-32h2m4 0h2m4 0h2" stroke-linecap="round"/>
</g>
</defs>
<g transform="translate(94 63)">
<use href="#machine"/>
<path d="M-42-8h46m6 0h20M-42 5h23m6 0h51M-42 18h33m6 0h22" stroke-width="5"/>
</g>
<g class="energized" transform="translate(306 63)">
<use href="#machine"/>
<path d="m-36-7 12 12-12 12m20 0H5" stroke-width="4"/>
<path d="M-143 0h74" stroke-dasharray="4 4" />
<path d="m-82-9 11 9-11 9" stroke-width="3"/>
<circle cx="34" cy="5" r="5" fill="currentColor"/>
</g></svg>
<div class="loads">${choices.map(([host, state]) => `<div>${host}<strong>${state}</strong></div>`).join('')}</div></div>
${code(command)}`,
    text: `${choices.map(([host, state]) => '- **' + host + '** ' + state).join('\n')}\n\n\x60\x60\x60sh\n${command}\n\x60\x60\x60`,
  },
  styles: `.power-map { padding: 22px 12px; text-align: center; background: #201e1c; color: #d0c9ba; --ink: #fbfaf7; --copper: #ff966e; }
.power-label { color: var(--ink); font: 16px/1.6 var(--mono); }
.power-map svg { display: block; width: 100%; height: auto; margin: 6px 0 10px; }
.energized, .loads div:last-child strong { color: var(--copper); }
.loads { display: grid; grid-template-columns: 1fr 1fr; font-size: 15px; }
.loads strong { display: block; font: 16px/1.6 var(--mono); color: var(--ink); }
.power-map + pre { background: transparent; border-top: 1px solid var(--line); border-radius: 0 0 16px 16px; align-items: center; }
.power-map + pre code { white-space: pre-wrap; }
.power-map + pre button { min-height: 44px; margin-block: -10px; }
@media (max-width: 460px) { .loads strong, .power-map + pre, .chapters pre:has(.language-sh) { font-size: 13px; } }`,
};
