// [ui.terminal.responsive] The source build moves one screen between two views. Keep that choice
// outside the changing captures, including on a narrow screen and without JS.
export const macControls = `<header class="mac-tools">
<svg width="0" height="0" aria-hidden="true" style="position:absolute">
<symbol id="tray" viewBox="0 0 88 18" stroke="currentColor" fill="none">
<rect x="1" y="4" width="21" height="10" rx="3"/><path d="M24 7v4M4 9h14" stroke-width="2"/>
<path d="M36 6q8-8 16 0M39 9q5-5 10 0M42 12q2-2 4 0" stroke-width="2.4"/>
<rect x="68" y="2" width="16" height="5.5" rx="3"/><circle cx="71" cy="4.75" r="1" fill="currentColor"/>
<rect x="68" y="10.5" width="16" height="5.5" rx="3"/><circle cx="81" cy="13.25" r="1" fill="currentColor"/>
</symbol></svg>
<div><h2>Vapor for Mac</h2><a href="https://github.com/vaportown/vapor/blob/main/docs/mac-app.md#build-and-install">Build from source <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 10 10 2M2 2h8v8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></a></div>
<div class="views" role="radiogroup" aria-label="Mac preview">
<label><input type="radio" name="mac-view" value="window" checked>Window</label>
<label><input type="radio" name="mac-view" value="menu" id="menu-view">Menu bar</label>
</div></header>`;

// macos/VaporApp's status item counts blocking requests. The four requests
// in this example belong to the Answers capture.
export function macWindow(time, small, large, waiting) {
  return `<div class="scene" aria-hidden="true">
<div class="system"><b><svg viewBox="22 16 56 68" fill="currentColor"><use href="#wisps"/></svg>${waiting ? '4' : ''}</b><svg class="tray" viewBox="0 0 88 18"><use href="#tray"/></svg><time>${time}</time></div>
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
  position: sticky; top: 0; z-index: 1; justify-content: space-between;
  background: var(--paper); padding: 12px 0; font-size: 14px;
}
.mac-tools > div:first-of-type { gap: 18px; }
.mac-tools h2 { font: 700 22px/1.3 var(--sans); letter-spacing: -.04em; }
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
.tour a[aria-current] { text-decoration: underline; text-underline-offset: 6px; text-decoration-color: var(--mark); }
.window {
  --edge: clamp(6px, (71cqi - 788px) / 4, 42px);
  font: min(15px, (71cqi - 2 * var(--edge) - 34px) / 60.4)/1.32 var(--mono);
  line-height: round(1.32em, 1px); margin: 0; min-width: 0;
}
.scene {
  position: relative; padding: 42px var(--edge) 38px; border-radius: 18px;
  background:
    radial-gradient(ellipse 98% 82% at 16% 119%, #ffc385 17%, #e3735d 48%, #b06382 60%, transparent 61%),
    radial-gradient(ellipse 89% 114% at 107% 113%, #e1a399 6%, #786eac 59%, #444c85 74%, transparent 75%),
    linear-gradient(143deg, #182b4b, #4d80b4 35%, #9bbddd 56%, #edb19a 83%);
}
.panel {
  position: relative; border-radius: 15px; background: light-dark(white,#141414); color: light-dark(#1c1c1e,#e6e6e6);
  box-shadow: 0 0 0 1px #15152359, 0 18px 36px -10px #0a0b2466, 0 4px 12px #0a0b2422;
}
.bar, .system { display: flex; align-items: center; font: 600 13px/1 system-ui, sans-serif; }
.bar {
  position: relative; height: 36px; padding: 0 14px; border-radius: 15px 15px 0 0; justify-content: center;
  background: light-dark(#efeff1,#28282a); box-shadow: inset 0 1px 1px #ffffff42;
}
.bar i { position: absolute; left: 14px; width: 12px; height: 12px; border-radius: 50%; background: #ff6058; box-shadow: 20px 0 #ffbd44, 40px 0 #28c840; }
.bar span, .system { display: none; }
.window .screen { display: block; padding: 14px 16px; border: 0; border-radius: 0 0 15px 15px; font: inherit; }
.window .small { display: none; }
.system {
  position: absolute; inset: 0 0 auto; height: 28px; border-radius: 18px 18px 0 0; color: white;
  background: #11182f91; padding-inline: 18px; justify-content: end;
}
.system b { display: flex; align-items: center; gap: 4px; position: absolute; left: calc(50% + min(10cqi, 104px)); translate: -50%; padding: 4px 9px; background: #ffffff30; border-radius: 6px; }
.system svg { width: 15px; height: 17px; }
.system .tray { width: 88px; margin-right: 15px; }
.mac-tour:has(#menu-view:checked) .system { display: flex; }
.mac-tour:has(#menu-view:checked) .panel { width: min(100%, 24.4em + 32px); margin-inline: auto; }
.mac-tour:has(#menu-view:checked) .bar { justify-content: start; gap: 8px; }
.mac-tour:has(#menu-view:checked) .bar::before { content: ''; position: absolute; top: -7px; left: calc(50% + min(10cqi, 104px)); translate: -50%; width: 16px; height: 16px; background: inherit; rotate: 45deg; border-radius: 3px; }
.mac-tour:has(#menu-view:checked) .bar i { position: static; width: 8px; height: 8px; background: #34c759; box-shadow: none; }
.mac-tour:has(#menu-view:checked) .bar:has(span) i { background: #e85d2a; }
.mac-tour:has(#menu-view:checked) .bar span { display: inline; font-weight: 400; }
.mac-tour:has(#menu-view:checked) .screen:not(.small) { display: none; }
.mac-tour:has(#menu-view:checked) .small { display: block; }
@container (max-width: 1129px) {
  .window { --edge: clamp(4px, (100cqi - 788px) / 4, 42px); font-size: min(15px, (100cqi - 2 * var(--edge) - 34px) / 60.4); }
}
@container (max-width: 799px) {
  .system .tray { display: none; }
  .window { --edge: 10px; font-size: min(15px, (100cqi - 42px) / 24.3); }
  .scene { padding-block: 24px; }
  .mac-tour:has(#menu-view:checked) .scene { padding-block: 40px 8px; }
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
  .window .screen { padding-inline: 2px; }
  .views label { width: 75px; font-size: 13px; }
  .mac-tools a { font-size: 12px; }
}
@media print { .mac-tools { position: static; } .views { display: none; } }
`;
