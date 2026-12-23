// The home page: what Vapor is, one picture of it, and four short answers. Owner: the lane `home`.
import { code } from '../layout.mjs';
import { layers, styles as layerStyles } from '../figures/layers.mjs';

const ANSWERS = [
  ['What Vapor approves', 'A fixed rule, or a model on one of your logins, allows routine requests, including pushes and deploys. Money, secrets, and large deletions wait for you. One switch leaves every request to you.'],
  ['When a subscription runs out', 'The agent goes on with your next login, in the same conversation. If another client has to take over, it gets your request and the recent turns. With one subscription, it waits for the reset and then goes on.'],
  ['Missions for long work', 'Add @mission to a prompt. A manager starts agents, checks their work, and tries another way when one fails, until you stop it.'],
  ['You can turn it off', 'Follow-ups, login changes, free resets, and summaries have a switch too. Vapor asks once at setup, and <code>vapor settings</code> changes them later.'],
];

const styles = `
.open { margin-top: -76px; padding: 110px 0 64px; }
.open h1 { font-size: min(52px, 100cqi / 15.3); margin-bottom: 26px; }
.two { display: grid; grid-template-columns: minmax(0, 412fr) minmax(0, 508fr); column-gap: 40px; align-items: center; }
.sub { font-size: 17px; line-height: 1.5; color: var(--soft); text-wrap: pretty; }
#install pre { align-items: center; gap: 10px; min-height: 48px; margin: 8px 0; padding: 4px 4px 4px 15px; } #install:target pre { border-color: var(--ink); }
#install code { user-select: all; } #install code::before { content: '$ '; content: '$ ' / ''; color: var(--mark); }
#install button { margin: 0; min-width: 74px; padding: 8px 10px; font-size: 14px; color: var(--paper); background: var(--ink); } #install button:hover { background: var(--soft); }
.note { font-size: 13px; line-height: 1.5; color: var(--soft); }
.layers { margin: 40px 0 0; }
.answers { display: grid; }
.answers div { padding-top: 16px; border-top: 1px solid var(--line); } .answers h2 { font-size: 16px; line-height: 1.5; letter-spacing: -.02em; }
.answers p { margin-top: 4px; font-size: 15px; line-height: 1.55; color: var(--soft); text-wrap: pretty; } .answers code { white-space: nowrap; }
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
${layerStyles}`;

export default {
  path: '/',
  title: 'Vapor: run Claude Code, Codex, and Antigravity from one screen',
  description: 'Vapor starts each coding agent in its own terminal pane, shows which ones need an answer, and moves the work to your next subscription when one runs out.',
  full: true,
  script: '/ripple/ripple.js',
  styles,
  body: `<section class="open" data-ripple><div class="page">
<h1>Run Claude Code, Codex, and Antigravity from one screen</h1>
<div class="two"><p class="sub">Vapor starts each agent in its own pane of the Rex terminal and shows you which ones need an answer. When a subscription runs out, the work goes on with the next.</p>
<div class="get"><p class="note">First install <a href="https://www.superlogical.com/rex/docs/installation">Rex</a>, the terminal that Vapor runs in. Then:</p>
<div id="install">${code('curl -fsSL https://vapor.town/install.sh | sh')}</div>
<p class="note">For Macs with Apple silicon, and for Linux servers that you open from a Mac.</p></div></div>
${layers}
</div></section>
<section class="page"><div class="answers">
${ANSWERS.map(([name, said]) => `<div><h2>${name}</h2><p>${said}</p></div>`).join('\n')}
</div></section>`,
};
