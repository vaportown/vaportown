// Both devices show the same decision from the tour. Only the hardware and Rex chrome are illustrations.
export function devices([compact, wide], time) {
  return `<figure class="pair">
<nav aria-label="Preview Vapor in Rex"><span>Vapor in Rex</span><a href="#iphone">iPhone</a><a href="#mac">Mac</a></nav>
<div class="devices" role="group" aria-label="Vapor in Rex on iPhone and Mac. Codex asks to test a script without making changes." tabindex="0">
<div id="iphone" aria-hidden="true">
<div class="phone"><div class="phone-body"><div class="phone-display">
<div class="status">${time}<i></i><svg viewBox="0 0 54 12" fill="currentColor"><path d="M1 11V8h2v3zm4 0V6h2v5zm4 0V4h2v7zm4 0V1h2v10zm5-7q6-6 12 0l-1.5 1.6q-4.5-4-9 0zm2.4 2.6q3.6-3.6 7.2 0l-1.5 1.6q-2.1-2-4.2 0zm2.4 2.5q1.2-1.2 2.4 0L24 11z"/><rect x="33" y="1.5" width="18" height="9" rx="2.5" stroke="currentColor" fill="none" opacity=".6"/><rect x="34" y="2.5" width="15" height="7" rx="1.5"/><path d="M52 4v4q3-2 0-4"/></svg></div>
<div class="phone-head"><span></span>Vapor<span>•••</span></div>
<pre class="screen" aria-hidden="true">${compact}</pre>
<div class="keys"><span>esc</span><span>tab</span><span>ctrl</span><code>←</code><code>↓</code><code>↑</code><code>→</code></div>
</div></div></div></div>
<div id="mac" aria-hidden="true">
<div class="desktop">
<div class="desktop-head"><i></i><span>Rex</span><b>Vapor</b><span>Claude Code</span><span>Codex</span></div>
<pre class="screen" aria-hidden="true">${wide}</pre>
</div></div>
</div>
<figcaption>Rex keeps your agents running on your Mac or Linux server. <a href="https://www.superlogical.com/rex/docs/linux/remote-access">Open the same Vapor pane</a> on another Mac, iPhone, or iPad to answer Codex.</figcaption>
</figure>`;
}

export const deviceStyles = `
.pair { margin: 0 0 32px; }
.pair nav { display: none; }
.pair figcaption { margin: 14px auto 0; color: var(--soft); text-align: center; text-wrap: balance; font-size: 15px; }
.devices { display: flex; gap: 8px; position: relative; font: min(1.02cqi, 14px)/1.35 var(--mono); }
.devices > div {
  display: grid; place-items: center; padding: 2.75em 0; border-radius: 18px; scroll-margin-top: 48px;
  background:
    radial-gradient(ellipse at var(--sun) 106%, #ffca82 0%, #fc8559 19%, transparent 53%),
    radial-gradient(ellipse at 90% 25%, #4f6a91, transparent 70%),
    linear-gradient(160deg, #172f4a, #597ea0 39%, #d9948e 78%, #faaa69);
}
#iphone { --sun: 0%; font-size: .86em; flex: 1; }
#mac { --sun: 92%; order: -1; flex: 0 0 70%; }
.devices .screen {
  display: block; padding: 0; font: inherit; line-height: round(1.35em, 1px);
  background: transparent; border: none; color: var(--ink);
}
.desktop, .phone-display {
  background: light-dark(#fff, #141414); color: light-dark(#1c1c1e, #e6e6e6); overflow: hidden;
}
.desktop {
  border-radius: 1.15em; border: 1px solid #ffffff35; outline: 1px solid #16142055;
  box-shadow: 0 1.8em 3em -1em #1a0f2a66, 0 .4em 1em #20133133;
}
.desktop .screen { margin: 1em 1.3em; }
.desktop-head, .phone-head, .status, .keys { display: flex; align-items: center; font-family: system-ui, sans-serif; }
.desktop-head { gap: 1.6em; padding: .55em 1.1em; font-size: .94em; background: light-dark(#efeff1, #252525); }
.desktop-head i { width: .85em; height: .85em; border-radius: 50%; margin-right: 2em; background: #ff6058; box-shadow: 1.45em 0 #ffbd44, 2.9em 0 #28c840; }
.desktop-head b { padding: .32em 2em; border-radius: .55em; background: light-dark(#fff, #444); }
/* Phonemock frame and simulator display from the iPhone tour before #597.
   Size the hardware from the frame width, independently of the terminal rows. */
.phone { position: relative; isolation: isolate; container-type: inline-size; width: 26.5em; }
.phone-body {
  padding: 3.47cqi; border-radius: 17.82cqi;
  background: linear-gradient(148deg, #e4e7ec, #737b8a 32%, #c2c8d2 55%, #495364);
  box-shadow: inset 0 0 0 1px #e4e7ec80, inset 0 0 0 2.55cqi #080a10, 0 20px 34px -12px #0009;
}
.phone::before, .phone::after {
  content: ''; position: absolute; z-index: -1; width: 1.65%; border-radius: 2px;
  background: linear-gradient(90deg, #697181, #d3d9e2);
}
.phone::before { top: 22%; left: -.8%; height: 6.4%; box-shadow: 0 16.4cqi #838c9b, 0 -11cqi 0 -.3cqi #9ba5b4; }
.phone::after { top: 26%; right: -.8%; height: 10%; }
.phone-display {
  position: relative; aspect-ratio: 393 / 852; border-radius: 14.35cqi; font-size: 3.63cqi;
  display: grid; grid-template-rows: 7% 6% 1fr 9.5%;
}
.status { justify-content: space-between; padding: 0 1.8em 0 3em; font-size: 1.1em; font-weight: 600; }
.status i {
  position: absolute; top: 1.3%; left: 50%; translate: -50%; width: 31%; height: 4.3%; border-radius: 2em;
  background: radial-gradient(circle at 85% 50%, #122541 0, #040912 4%, #000 7%);
}
.status svg { width: 4.1em; }
.phone-head { justify-content: space-between; margin-inline: .8em; font-size: 1.25em; font-weight: 600; }
.phone-head span { display: grid; place-items: center; width: 2em; height: 2em; background: light-dark(#eee, #282828); border-radius: 50%; }
.phone-head span:first-child::before { content: ''; width: .5em; height: .5em; border: solid currentColor; border-width: 0 0 2px 2px; rotate: 45deg; margin-left: .2em; }
.phone-head span:last-child { font-size: .8em; width: 2.5em; height: 2.5em; }
.phone .screen { place-self: center; line-height: 1.57; }
.keys { justify-content: space-evenly; padding-bottom: 1.7em; font-size: 1.1em; border-top: 1px solid var(--line); }
.phone-display::after { content: ''; position: absolute; bottom: 1%; left: 32%; width: 36%; height: .32em; border-radius: 1em; background: currentColor; }
@container (max-width: 945px) {
  .devices { overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; font-size: clamp(11px, 100cqi / 28, 13px); }
  .devices > div { flex-shrink: 0; scroll-snap-align: start; padding-block: 2.2em; }
  #iphone { flex: 0 0 min(92%, 30em); font-size: min(100cqi / 31, 12.5px); }
  #mac { flex-basis: 68em; order: 0; }
  .pair nav { display: flex; align-items: center; gap: 2px; margin-bottom: 6px; font: 14px var(--mono); }
  .pair nav span { margin-right: auto; }
  .pair nav a { padding: 0 12px; text-decoration: underline; }
  .pair nav:has([aria-current]) a { text-decoration: none; }
  .pair nav a[aria-current] { color: var(--ink); background: var(--field); border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line); }
  .pair figcaption { text-align: left; text-wrap: pretty; }
}
@container (max-width: 460px) {
  .devices { margin-inline: -12px; }
  #iphone { font-size: calc((100cqi + 24px) / 32); }
}
@media (prefers-reduced-motion: no-preference) {
  .devices { scroll-behavior: smooth; }
}`;
