// The home page: what Vapor is, one picture of it, and four short answers. Owner: the lane `home`.
import { existsSync, readFileSync } from 'node:fs';
import { code, PUBLISHER, WEBSITE } from '../layout.mjs';
import { layers, styles as layerStyles } from '../figures/layers.mjs';
import { terminals } from '../terminal.mjs';

// The place for one capture of Vapor's screen, 54 columns and at most 32 rows. It is beside the answers as soon as
// terminal/ has 54-light.ansi and 54-dark.ansi. Without them, the page has no trace of it.
const files = ['light', 'dark'].map((theme) => new URL(`../terminal/54-${theme}.ansi`, import.meta.url));
const capture = files.every((file) => existsSync(file)) && terminals([files.map((file) => readFileSync(file, 'utf8'))]);

const ANSWERS = [
  ['Why Rex', '<a href="https://www.superlogical.com/rex">Rex</a> is a terminal for Mac, iPhone, and iPad. Vapor needs it to open a pane for each agent and bring it forward. Agents keep running when you disconnect, and open on another device.'],
  ['When a subscription runs out', 'Claude Code and Codex go on with the same conversation on your next login. When another client takes over, it gets your request and recent turns. With one login, work resumes after the reset.'],
  ['What Vapor approves', 'Vapor allows <a href="/docs#reviews">routine requests</a> by itself, including pushes and deploys. Money, secrets, and large deletions wait for you.'],
  ['Missions for long work', 'Add @mission to a prompt. A manager starts agents, checks their work, and tries another way when one fails, until you stop it.'],
];

const styles = `
.open { margin-top: -76px; padding: 110px 0 64px; }
.open h1 { font-size: min(52px, 100cqi / 15.3); margin-bottom: 26px; }
.two { display: grid; grid-template-columns: minmax(0, 412fr) minmax(0, 508fr); column-gap: 40px; align-items: center; }
.sub { font-size: 17px; line-height: 1.5; color: var(--soft); text-wrap: pretty; }
#install pre { align-items: center; gap: 10px; min-height: 48px; margin: 8px 0; padding: 4px 4px 4px 15px; } #install:target pre { border-color: var(--ink); }
#install code { user-select: all; } #install code::before { content: '$ '; content: '$ ' / ''; color: var(--mark); }
#install button { margin: 0; min-width: 74px; padding: 8px 10px; font-size: 14px; color: var(--paper); background: var(--ink); } #install button:hover { background: var(--soft); }
.note { font-size: 13px; line-height: 1.5; color: var(--soft); } .get .note { text-wrap: balance; }
.layers { margin: 40px 0 0; }
.answers { display: grid; }
.answers div { padding-top: 16px; border-top: 1px solid var(--line); } .answers h2 { font-size: 16px; line-height: 1.5; letter-spacing: -.02em; }
.answers p { margin-top: 4px; font-size: 15px; line-height: 1.55; color: var(--soft); text-wrap: pretty; } .switches { margin-top: 28px; }
@container (min-width: 1130px) {
  .open h1 { font-size: calc(100cqi / 30.8); margin-bottom: 18px; white-space: nowrap; text-rendering: geometricPrecision; }
  .two { grid-template-columns: minmax(0, 1fr) 508px; } .sub { max-width: 700px; } .layers { margin-top: 36px; }
}
@container (min-width: 940px) { .answers { grid-template-columns: var(--say) repeat(3, minmax(0, 1fr)); } }
@container (max-width: 939px) { .answers { grid-template-columns: 1fr 1fr; gap: 32px 40px; } }
@container (max-width: 860px) {
  .two { display: block; } .get { max-width: 508px; margin-top: 22px; }
}
@container (max-width: 620px) {
  .open h1 { font-size: calc(100cqi / 12.45); line-height: 1.16; margin-bottom: 18px; }
  .layers { margin-top: 40px; } .answers { grid-template-columns: 1fr; row-gap: 24px; }
}
/* The command takes two lines on a phone: the longer one has 34 characters of .6em. */
@container (max-width: 480px) {
  #install pre { font-size: min(14px, (100cqi - 94px) / 20.4); } #install code { white-space: normal; } #install button { min-width: 62px; padding: 8px; }
}
@container (max-width: 338px) {
  #install pre { flex-wrap: wrap; padding: 10px 12px 12px; font-size: min(14px, (100cqi - 27px) / 20.4); } #install code { flex-basis: 100%; } #install button { flex: 1; }
}
@media (max-width: 760px) { .open { padding: 108px 0 56px; } }
${layerStyles}${capture ? `
.capture { margin: 0; } .capture .screen { display: block; padding: 14px 20px; border-radius: 12px; line-height: 20px; overflow: hidden; }
.screen span { padding-bottom: 1px; } /* Rows end between two pixels. Without this, a line shows through a tinted block. */
@container (min-width: 940px) { .shown { grid-template-columns: minmax(0, 1fr) auto; } .capture { grid-area: 1 / 2 / 5; } }
@container (min-width: 940px) and (max-width: 1215px) { .capture .screen { font-size: 13px; } }
@container (min-width: 1216px) { .shown div { display: grid; grid-template-columns: var(--say) minmax(0, 1fr); align-content: start; column-gap: inherit; } .shown p { margin: 0; } }
@container (max-width: 939px) { .capture { grid-column: 1 / -1; justify-self: start; } }
@container (max-width: 620px) { .capture .screen { padding: 12px; font-size: calc((100cqi - 26px) / 32.4); line-height: 1.45; } }
${capture.css}` : ''}`;

export default {
  path: '/',
  title: 'Vapor: run Claude Code, Codex, and Antigravity from one screen',
  description: 'Vapor starts each coding agent in its own terminal pane, shows which ones need an answer, and moves the work to your next subscription when one runs out.',
  full: true,
  script: '/ripple/ripple.js',
  facts: [PUBLISHER, WEBSITE],
  styles,
  body: `<section class="open" data-ripple><div class="page">
<h1>Run Claude Code, Codex, and Antigravity from one screen</h1>
<div class="two"><p class="sub">Vapor starts each agent in its own pane of the Rex terminal and shows you which ones need an answer. When a subscription runs out, the work goes on with the next.</p>
<div class="get"><p class="note">First install <a href="https://www.superlogical.com/rex/docs/installation">Rex</a>, the terminal from the makers of Ghostty. Then, on a Mac with Apple silicon or a Linux server:</p>
<div id="install">${code('curl -fsSL https://vapor.town/install.sh | sh')}</div>
<p class="note">Setup finds Claude Code, Codex, and Antigravity, or helps you install one.</p></div></div>
${layers}
</div></section>
<section class="page"><div class="answers${capture ? ' shown' : ''}">
${ANSWERS.map(([name, said]) => `<div><h2>${name}</h2><p>${said}</p></div>`).join('\n')}${capture ? `
<figure class="capture" role="img" aria-label="Vapor’s screen in Rex, with made-up work"><pre class="screen">${capture.html[0]}</pre></figure>` : ''}
</div>
<p class="note switches">Approvals, follow-ups, login changes, free resets, and summaries each have <a href="/docs#automatic">a switch</a>. Vapor asks once at setup.</p></section>`,
};
