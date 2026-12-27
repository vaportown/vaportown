import { macDownload } from '../mac-release.mjs';
import { MAC_MENU_GLYPHS } from './mac-menu-glyphs.mjs';

// The flat Mac tour at cd39623e drew its 26-point menu at 24px. Use the
// same templates and sample day across all steps, including without JS.
const templates = Object.entries(MAC_MENU_GLYPHS).map(([name, path]) =>
  `<path id="mac-${name}" fill-rule="evenodd" d="${path}"/>`
).join('');
const icon = name => `<svg class="${name}" viewBox="0 0 24 24"><use href="#mac-${name}"/></svg>`;
const menus = ['File', 'Edit', 'View', 'Window', 'Help'].map(label => `<span>${label}</span>`).join('');
const tray = ['battery', 'wifi', 'spotlight', 'controlCenter'].map(icon).join('');

// [ui.terminal.responsive] The app moves one screen between two views. Keep that choice
// outside the changing captures, including on a narrow screen and without JS.
export const macControls = `<header class="mac-tools">
<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>${templates}</defs></svg>
<div><h2>Vapor for Mac</h2><a href="${macDownload}">Download for Mac <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 10 10 2M2 2h8v8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></a></div>
<div class="views" role="radiogroup" aria-label="Mac preview">
<label><input type="radio" name="mac-view" value="window" checked>Window</label>
<label><input type="radio" name="mac-view" value="menu" id="menu-view">Menu bar</label>
</div></header>`;

// macos/VaporApp's status item counts blocking requests. The four requests
// in this example belong to the Answers capture.
export function macWindow(time, small, large, waiting) {
  return `<div class="scene vapor-stage" aria-hidden="true">
<div class="system">
<div class="menus">${icon('apple')}<strong>Vapor</strong>${menus}</div>
<b>${icon('vapor')}${waiting ? '4' : ''}</b>
<div class="tray">${tray}<span><span class="date">Dec 15  </span><time>${time}</time></span></div>
</div>
<div class="panel">
<div class="bar"><i></i>Vapor${waiting ? '<span>Needs you · 4</span>' : ''}</div>
<pre class="screen small">${small}</pre>
<pre class="screen">${large}</pre>
</div>
</div>`;
}

export const macStyles = `
.mac-tools, .mac-tools > div, .views label { display: flex; align-items: center; }
.mac-tools {
  justify-content: space-between;
  background: var(--paper); padding: 12px 0; font-size: 14px;
}
.mac-tools > div:first-of-type { gap: 18px; }
.mac-tools h2 { font: 400 22px/1.3 var(--mono); letter-spacing: -.04em; }
.mac-tools a { color: var(--soft); padding: 11px 0; }
.views { background: var(--field); box-shadow: inset 0 0 0 1px var(--line); border-radius: 28px; padding-inline: 4px; }
.views label { position: relative; justify-content: center; height: 44px; width: 114px; cursor: pointer; color: var(--soft); }
.views input { appearance: none; position: absolute; inset: 4px 0; width: 100%; margin: 0; cursor: pointer; border-radius: 24px; }
.views label:has(:checked) { color: var(--paper); isolation: isolate; }
.views input:checked { background: var(--ink); z-index: -1; }
.views input:focus-visible { outline-offset: 1px; }
.views label::before { content: ''; width: 15px; height: 11px; border: 1.5px solid; border-radius: 3px; margin-right: 8px; box-shadow: inset 0 3px; }
.views label:last-child::before { border: 0; border-top: 2px solid; padding-top: 2px; border-radius: 0; box-shadow: none; background: currentColor; background-clip: content-box; }
.tour { margin-bottom: 28px; }

.window {
  --edge: clamp(6px, (71cqi - 788px) / 4, 42px);
  font: min(15px, (71cqi - 2 * var(--edge) - 34px) / 60.4)/1.32 var(--mono);
  line-height: round(1.32em, 1px); margin: 0; min-width: 0;
}
.scene {
  --title-bar: light-dark(#efeff1,#28282a);
  position: relative; padding: 42px var(--edge) 38px; border-radius: 18px;
}
.panel {
  position: relative; border-radius: 15px; background: light-dark(white,#141414); color: light-dark(#1c1c1e,#e6e6e6);
  box-shadow: 0 0 0 1px #15152359, 0 18px 36px -10px #0a0b2466, 0 4px 12px #0a0b2422;
}
.bar {
  display: flex; align-items: center; font: 600 13px/1 system-ui, sans-serif;
  position: relative; height: 36px; padding: 0 14px; border-radius: 15px 15px 0 0; justify-content: center;
  background: var(--title-bar); box-shadow: inset 0 1px 1px #ffffff42;
}
.bar i { position: absolute; left: 14px; width: 12px; height: 12px; border-radius: 50%; background: #ff6058; box-shadow: 20px 0 #ffbd44, 40px 0 #28c840; }
.bar span, .system { display: none; }
.window .screen { display: block; padding: 14px 16px; border: 0; border-radius: 0 0 15px 15px; font: inherit; }
.window .small { display: none; }

/* The first track ends at the selected item. The clock and system icons
   set the last track's width, including when the preview shrinks. */
.mac-tour:has(#menu-view:checked) .scene {
  --pt: calc(24px / 26);
  --item: 24px;
  --inset: 10px;
  --gap: 16px;
  container: desktop / inline-size;
  display: grid; grid-template-columns: minmax(0, 1fr) var(--item) max-content;
  padding: 0 0 38px; row-gap: var(--gap);
}
.mac-tour:has(#menu-view:checked) .scene:has(.bar span) { --item: 35px; }
.mac-tour:has(#menu-view:checked) .system {
  display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center;
  height: 24px; position: relative; z-index: 1;
  color: #fbfbfd; fill: currentColor; white-space: nowrap;
  font: 400 11.5px/24px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
}
.system::before {
  content: ''; position: absolute; inset: 0; z-index: -1;
  /* The status count sits on a white highlight. Keep 4.5:1 even over white ink. */
  background: rgb(20 24 34 / 80%); clip-path: inset(0 round 18px 18px 0 0);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
  backdrop-filter: blur(18px) saturate(1.3);
}
.system svg { width: calc(16 * var(--pt)); aspect-ratio: 1; }
.menus, .tray, .system b { display: flex; align-items: center; }
/* Wrap whole menu names onto a hidden second row as the tray grows. */
.menus {
  flex-wrap: wrap; height: 24px; overflow: hidden;
  padding-inline: min(10 * var(--pt), 5cqi - 8 * var(--pt)) calc(6 * var(--pt));
}
.menus .apple { margin-right: calc(9 * var(--pt)); translate: 0 -.4px; }
.menus strong { font-size: 12px; font-weight: 650; }
.menus strong, .menus span { margin-right: calc(17 * var(--pt)); }
.tray { gap: calc(12 * var(--pt)); padding-right: calc(12 * var(--pt)); margin-left: calc(5 * var(--pt)); }
.tray .battery { width: calc(24 * var(--pt)); margin-right: calc(-1 * var(--pt)); }
.tray .wifi { width: calc(17.5 * var(--pt)); }
.tray .spotlight { width: calc(14.5 * var(--pt)); }
.tray .controlCenter { width: calc(15.5 * var(--pt)); }
.tray .date { white-space: pre; }
@container desktop (width < 536px) { .tray .date { display: none; } }
@container desktop (width < 453px) { .tray .spotlight { display: none; } }
@container desktop (width < 397px) { .tray .battery { display: none; } .tray { margin-left: calc(8 * var(--pt)); } }
@container desktop (width < 333px) { .tray .wifi { display: none; } .tray { margin-left: calc(9 * var(--pt)); } }
.system b {
  position: relative; justify-content: center; gap: 3px; height: calc(22 * var(--pt));
  background: rgb(255 255 255 / 24%); border-radius: calc(5 * var(--pt)); font-weight: 500;
}
.system b::after {
  content: ''; position: absolute; top: calc(50% + 12px + var(--gap) - 8px); width: 16px; height: 16px;
  background: var(--title-bar); rotate: 45deg; border-radius: 3px;
}
/* Center the panel below the item until it reaches the desktop edge.
   The pointer belongs to the item, so it stays put at the edge. */
.mac-tour:has(#menu-view:checked) .panel {
  --width: min(100cqi - 2 * var(--inset), 24.4em + 32px);
  grid-column: 1; width: var(--width);
  left: clamp(var(--inset), 100% + (var(--item) - var(--width)) / 2, 100cqi - var(--width) - var(--inset));
}
.mac-tour:has(#menu-view:checked) .bar { justify-content: start; gap: 8px; }
.mac-tour:has(#menu-view:checked) .bar i { position: static; width: 8px; height: 8px; background: #34c759; box-shadow: none; }
.mac-tour:has(#menu-view:checked) .bar:has(span) i { background: #e85d2a; }
.mac-tour:has(#menu-view:checked) .bar span { display: inline; font-weight: 400; }
.mac-tour:has(#menu-view:checked) .screen:not(.small) { display: none; }
.mac-tour:has(#menu-view:checked) .small { display: block; }
@container (max-width: 1129px) {
  .window { --edge: clamp(4px, (100cqi - 788px) / 4, 42px); font-size: min(15px, (100cqi - 2 * var(--edge) - 34px) / 60.4); }
}
@container (max-width: 799px) {
  .window { --edge: 10px; font-size: min(15px, (100cqi - 42px) / 24.3); }
  .scene { padding-block: 24px; }
  .mac-tour:has(#menu-view:checked) .scene { padding-bottom: 8px; }
  .window .screen { display: none; padding-inline: 10px; }
  .window .small { display: block; }
  .mac-tools > div:first-of-type { display: block; }
  .mac-tools h2 { font-size: 17px; }
  .mac-tools a { font-size: 13px; }
  .views label { width: 85px; }
  .views label::before { display: none; }
}
@container (max-width: 349px) {
  .window { margin-inline: -16px; font-size: 12.5px; --edge: 3px; }
  .mac-tour:has(#menu-view:checked) .scene { --inset: 3px; }
  .window .screen { padding-inline: 2px; }
  .views label { width: 75px; font-size: 13px; }
  .mac-tools a { font-size: 12px; }
  .mac-tools h2 { font-size: 15px; }
}
@media print { .mac-tools { position: static; } .views { display: none; } }
`;
