// The home page. Owner: the lane `home`.
import { readFile } from 'node:fs/promises';
import { code } from '../layout.mjs';
import { terminals } from '../terminal.mjs';
import { day, dayMoves, dayScript, daySmaller, dayStyles } from '../figures/day.mjs';
import { pane, paneSmaller, paneStyles } from '../figures/pane.mjs';
import { hues, marks, names } from '../figures/work.mjs';

const capture = (columns, theme) => readFile(new URL(`../terminal/${columns}-${theme}.ansi`, import.meta.url), 'utf8');
const screens = terminals(await Promise.all([40, 80, 150].map((columns) => Promise.all([capture(columns, 'light'), capture(columns, 'dark')]))));

// What the figures don't say.
const REST = [
  '<b>Give long work to a mission.</b> Add @mission to a prompt, and a manager starts agents and checks their work until it is done.',
  '<b>Turn off what you don’t want.</b> Approvals, follow-ups, summaries, switches, and free resets each have a setting.',
];

const styles = `
.open { margin-top: -76px; padding: 136px 0 96px; }
.open h1 { font-size: min(52px, 100cqi / 15.3); margin-bottom: 26px; }
.two { display: grid; grid-template-columns: minmax(0, 412fr) minmax(0, 508fr); column-gap: 40px; align-items: end; align-items: last baseline; }
.sub { font-size: 17px; line-height: 1.5; color: var(--soft); }
#install pre { align-items: center; gap: 10px; min-height: 48px; padding: 4px 4px 4px 15px; } #install:target pre { border-color: var(--ink); }
#install code { user-select: all; } #install code::before { content: '$ '; content: '$ ' / ''; color: var(--mark); }
#install button { margin: 0; min-width: 74px; padding: 8px 10px; font-size: 14px; color: var(--paper); background: var(--ink); } #install button:hover { background: var(--soft); }
.note { margin-top: 8px; font-size: 13px; color: var(--soft); }
figure { margin: 48px 0 0; }
.open .screen { display: none; padding: 14px 36px; border-radius: 12px; overflow: hidden; }
.screen span { padding-bottom: 1px; } /* Rows end between two pixels. Without this, a line shows through a tinted block. */
.open .middle { display: block; font-size: calc((100cqi - 74px) / 48); line-height: 1.5; }
@container (min-width: 1130px) {
  .open h1 { font-size: 64px; }
  .two { grid-template-columns: minmax(0, 1fr) 508px; } .sub { max-width: 560px; }
  .open .middle { display: none; } .open .large { display: block; padding: 16px 24px; font-size: calc((100cqi - 50px) / 90); line-height: 1.25; }
}
.tell { ${hues} --tint: light-dark(#e6e3da, #2a2925); --own: light-dark(#ffffff, #0f0f0e); --asks: light-dark(#d63031, #dc4f50); } .tell figure { margin: 0 0 72px; }
.say { margin-bottom: 28px; align-items: last baseline; } .say h2 { font-size: 30px; line-height: 1.2; letter-spacing: -.035em; } .say p { font-size: 17px; line-height: 1.5; color: var(--soft); text-wrap: balance; }
${marks}${names}${paneStyles}${dayStyles}${dayMoves}${paneSmaller}${daySmaller}
.rest { align-items: start; padding-top: 22px; border-top: 1px solid var(--line); } .rest p { color: var(--soft); text-wrap: balance; } .rest b { color: var(--ink); }
@container (max-width: 1199px) { .tell figure { margin-bottom: 56px; } .say { margin-bottom: 24px; } .say h2 { font-size: 26px; } .say p { font-size: 16px; } }
@container (max-width: 860px) { .open .two { display: block; } #install { max-width: 508px; margin-top: 22px; } }
@container (max-width: 620px) {
  .open h1 { font-size: calc(100cqi / 12.45); line-height: 1.16; margin-bottom: 18px; }
  .two { display: block; } .say { margin-bottom: 18px; } .say h2 { font-size: 24px; } .say p { margin-top: 8px; }
  .rest { padding-top: 18px; } .rest p { font-size: 15px; line-height: 22px; } .rest p + p { margin-top: 10px; }
  figure { margin-top: 36px; }
  .open .middle { display: none; } .open .small { display: block; padding: 14px 8px; font-size: min(16px, (100cqi - 18px) / 24); line-height: 1.45; }
}
/* The command takes two lines on a phone: the longer one has 34 characters of .6em. */
@container (max-width: 480px) {
  #install pre { font-size: min(14px, (100cqi - 94px) / 20.4); } #install code { white-space: normal; } #install button { min-width: 62px; padding: 8px; }
}
@container (max-width: 338px) {
  #install pre { flex-wrap: wrap; padding: 10px 12px 12px; font-size: min(14px, (100cqi - 27px) / 20.4); } #install code { flex-basis: 100%; } #install button { flex: 1; }
}
@media (max-width: 1180px) { .open { padding-bottom: 80px; } }
@media (max-width: 760px) { .open { padding: 108px 0 68px; } }
${screens.css}`;

export default {
  path: '/',
  title: 'Vapor: run Claude Code, Codex, and Antigravity from one prompt',
  description: 'One screen for all your coding agents. Type a prompt to start one in its own terminal pane, answer the ones that wait, and see when your usage runs out.',
  full: true,
  script: '/ripple/ripple.js',
  styles,
  body: `<section class="open" data-ripple><div class="page">
<h1>Run Claude Code, Codex, and Antigravity from one prompt</h1>
<div class="two"><p class="sub">Vapor is one screen for all your coding agents. You see which ones wait for you, and answer from there. When one subscription runs out, the work goes on with the next.</p>
<div id="install">${code('curl -fsSL https://vapor.town/install.sh | sh')}
<p class="note">Free, source-available. Needs the <a href="https://www.superlogical.com/rex/">Rex</a> terminal on Apple silicon or Linux.</p></div></div>
<figure role="img" aria-label="Vapor’s screen in Rex with made-up work: the prompt, a request and its answers, and how much of each subscription is left">
${['small', 'middle', 'large'].map((size, i) => `<pre class="screen ${size}">${screens.html[i]}</pre>`).join('\n')}
</figure>
</div></section>
<section class="page tell"><div class="two say"><h2>Vapor wraps the agents you already use</h2><p>Claude Code stays Claude Code, in a pane of the Rex terminal. One screen lists all your agents.</p></div>
${pane}</section>
<section class="page tell"><div class="two say"><h2>All your subscriptions work as one</h2><p>When one runs out, its agents go on with the next, or with another client if none is left.</p></div>
${day}
${dayScript}</section>
<div class="page"><div class="two rest">
${REST.map((text) => `<p>${text}</p>`).join('\n')}
</div></div>`,
};
