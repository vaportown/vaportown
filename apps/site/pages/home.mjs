// The home page. Owner: the lane `home`.
import { readFile } from 'node:fs/promises';
import { code } from '../layout.mjs';
import { terminals } from '../terminal.mjs';

const capture = (columns, theme) => readFile(new URL(`../terminal/${columns}-${theme}.ansi`, import.meta.url), 'utf8');
const screens = terminals(await Promise.all([40, 80, 150].map((columns) => Promise.all([capture(columns, 'light'), capture(columns, 'dark')]))));

// In the order of the screen, from top to bottom.
const PARTS = [
  ['Start an agent from the prompt', 'Pick a Claude, Codex, Antigravity, or OpenCode model and press Enter. The agent gets its own pane, and you stay at the prompt.'],
  ['Answer the agent that needs you', 'Questions and permission requests line up under your prompt. Answer one, and the next takes its place.'],
  ['Find work by what happened in it', 'Search your agents’ work by title or summary. Enter goes to the pane, or opens it again if you closed it.'],
  ['Hand long work to a mission', 'Add @mission to a prompt, and a manager takes over. It picks models, starts agents, and checks their work until you stop it.'],
  ['See when your usage runs out', 'One line says when your subscriptions will be empty, or how much would expire unused. New agents start on the one that resets first.'],
  ['Choose what Vapor does by itself', 'It claims free resets, allows routine requests, continues unfinished work, switches logins at a limit, and summarizes sessions. You can turn each off.'],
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
.parts section { align-items: start; padding: 22px 0 24px; border-top: 1px solid var(--line); } .parts h2 { font-size: 17px; line-height: 1.5; letter-spacing: -.02em; } .parts p { color: var(--soft); }
@container (max-width: 860px) {
  .open .two { display: block; } #install { max-width: 508px; margin-top: 22px; }
}
@container (max-width: 620px) {
  .open h1 { font-size: calc(100cqi / 12.45); line-height: 1.16; margin-bottom: 18px; }
  .two { display: block; } .parts p { margin-top: 4px; }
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
@media (max-width: 760px) { .open { padding: 108px 0 68px; } .parts section { padding: 18px 0 20px; } }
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
<div class="page parts">
${PARTS.map(([title, text]) => `<section class="two"><h2>${title}</h2><p>${text}</p></section>`).join('\n')}
</div>`,
};
