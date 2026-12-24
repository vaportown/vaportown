import { readFileSync } from 'node:fs';
import { code, escape, PUBLISHER, WEBSITE } from '../layout.mjs';
import { layers, styles as layerStyles } from '../figures/layers.mjs';
import { terminals } from '../terminal.mjs';
import { file, widths, themes } from '../terminal/capture.mjs';

// The clock belongs to the example day. Everything inside the terminal comes from Vapor.
const story = [
  { view: 'prompt', time: '9:02', title: 'Say what you want', // [prompt.choice] [prompt.start]
    caption: 'Press Enter to start Claude Code in its own pane. Your prompt is ready for the next job.',
    alt: '“Fix the flaky upload test” is ready to send to Opus 5.6 at max effort.' },
  { view: 'models', time: '9:03', title: 'Pick a model', // [prompt.models]
    caption: 'Tab opens the list. Pick a model for this job or press Ctrl+S to make it your default.',
    alt: 'The model list is open with Claude selected and effort set to max.' },
  { view: 'request', time: '9:05', title: 'Answer an agent', // [queue.first] [queue.answer-once]
    caption: 'Codex wants to test a key change. You can approve the dry run without switching panes.',
    alt: 'Codex requests a dry run of the key rotation script. The choices are Allow once, Reject, Later, and Open.' },
  { view: 'sessions', time: '9:14', title: 'See who’s still working', // [sessions.count] [sessions.live] [sessions.search]
    caption: 'The release notes are done. Claude Code is still editing the upload test. Press Ctrl+F to find a session.',
    alt: 'Nine sessions are working and three are done. Search covers titles and chapters.' },
  { view: 'chapters', time: '10:31', title: 'Catch up on a session', // [sessions.chapters]
    caption: 'Press Right to read the chapter summaries. Here, the upload retries before the lock clears.',
    alt: 'Four chapters trace the upload bug from setting up the branch to fixing the race.' },
  { view: 'usage', time: '11:20', title: 'See how long a login will last', // [usage.line] [usage.login]
    caption: 'At this pace, Claude B will run out on Friday. Its weekly limit resets on Monday.',
    alt: 'Claude B has 43% left for the week and 62% left for the five-hour limit.' },
  { view: 'mission', time: '13:40', title: 'Give ongoing work to a mission', // [prompt.names] [missions.list] [missions.recover]
    caption: 'Add <code>@mission</code> to your prompt. A manager starts agents and checks their work until you stop it.',
    alt: 'The mission to keep the test suite green has two agents fixing screen tests. It checks again in 20 minutes.' },
  { view: 'defaults', time: '15:20', title: 'Choose what runs by itself', // [settings.first-run] [settings.now]
    caption: 'Vapor asks at setup. You can change <a href="/docs#automatic">these settings</a> later, even while agents work.',
    alt: 'Vapor defaults include switches for routine approvals, login changes, and session summaries.' },
];

const frames = terminals(story.flatMap(({ view }) => widths.map(width =>
  themes.map(theme => readFileSync(file(view, width, theme), 'utf8')))));

function step({ view, time, title, caption, alt }, index) {
  const [small, large] = frames.html.slice(index * widths.length, (index + 1) * widths.length);
  return `<section class="step" id="${view}">
<div class="caption"><h2>${title}</h2><p>${caption}</p></div>
<figure class="window" aria-label="${escape(alt)}">
<div aria-hidden="true">
<div class="bar"><span>Rex</span>Vapor<time>${time}</time></div>
<pre class="screen small">${small}</pre>
<pre class="screen">${large}</pre>
</div>
</figure>
</section>`;
}

const answers = [
  ['Why Rex', '<a href="https://www.superlogical.com/rex">Rex</a> keeps the panes running when you disconnect. You can open them on another device.'],
  ['When a login runs out', 'Claude Code and Codex keep the conversation on your next login. A <a href="/docs#limits">different client</a> gets your request and recent messages.'], // [limit.switch] [limit.other-client]
  ['What Vapor approves', 'Vapor allows <a href="/docs#reviews">routine requests</a>, including pushes and deploys. You decide about money, secrets, and large deletions.'], // [approvals.judge] [approvals.person]
  ['When a mission stalls', 'If an agent fails or goes quiet, the manager tries again or takes another approach.'], // [missions.recover]
];

const install = code('curl -fsSL https://vapor.town/install.sh | sh');

const styles = `
.open { margin-top: -76px; padding: 110px 0 50px; }
.open h1 { font-size: min(52px, 100cqi / 15.3); margin-bottom: 26px; }
.two { display: grid; grid-template-columns: minmax(0, 1fr) 508px; gap: 40px; align-items: center; }
.sub { font-size: 17px; line-height: 1.5; color: var(--soft); max-width: 62ch; }
.get { max-width: 508px; }
.get pre { align-items: center; gap: 10px; margin: 8px 0; padding: 4px 4px 4px 15px; }
#install:target pre { border-color: var(--ink); }
.get code { user-select: all; }
.get code::before { content: '$ '; content: '$ ' / ''; color: var(--mark); }
.get button { margin: 0; min-width: 74px; min-height: 44px; padding: 8px 10px; font-size: 14px; color: var(--paper); background: var(--ink); }
.get button:hover { background: var(--soft); }
.note { font-size: 13px; line-height: 1.5; color: var(--soft); text-wrap: balance; }

.story { display: grid; gap: 80px; }
.step { display: grid; grid-template-columns: minmax(0, 1fr) 71%; align-items: center; gap: 4%; }
.caption h2, .summary h2, .again h2 { font-size: clamp(23px, 2.25cqi, 31px); line-height: 1.2; letter-spacing: -.035em; }
.caption p { max-width: 36ch; margin-top: 12px; color: var(--soft); }
.window { margin: 0; border: 1px solid var(--line); border-radius: 12px; background: var(--field); }
.bar { display: flex; align-items: center; height: 34px; padding: 0 16px; color: var(--soft); font: 13px/1 var(--mono); }
.bar span { padding-right: 12px; margin-right: 12px; border-right: 1px solid var(--line); color: var(--ink); }
.bar time { margin-left: auto; }
.window .screen { display: block; padding: 14px 16px; border-width: 1px 0 0; border-radius: 0 0 11px 11px; font-size: min(15px, (71cqi - 36px) / 60); line-height: 1.4; }
.window .small { display: none; }
.window .screen span { padding-bottom: 1px; }
.summary { margin-top: 96px; }
.layers { margin: 36px 0 44px; }
.answers { display: grid; grid-template-columns: var(--say) repeat(3, minmax(0, 1fr)); }
.answers div { padding-top: 16px; border-top: 1px solid var(--line); }
.answers p { margin-top: 4px; font-size: 15px; line-height: 1.55; color: var(--soft); }
.again { margin-top: 72px; padding-top: 32px; border-top: 1px solid var(--line); }
.again p { color: var(--soft); margin-top: 8px; }

@container (min-width: 1130px) {
  .open h1 { font-size: calc(100cqi / 30.8); margin-bottom: 18px; white-space: nowrap; text-rendering: geometricPrecision; }
}
@container (max-width: 1129px) {
  .step { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .caption p { max-width: 60ch; }
  .window .screen { font-size: min(15px, (100cqi - 36px) / 60); }
  .answers { grid-template-columns: 1fr 1fr; gap: 32px 40px; }
}
@container (max-width: 860px) {
  .two { display: block; }
  .get { margin-top: 22px; }
}
@container (max-width: 799px) {
  .story { gap: 64px; }
  .step { width: min(100%, 410px); margin: auto; }
  .caption p { margin-top: 8px; }
  .window .screen { display: none; }
  .window .small { display: block; padding: 12px; font-size: min(16px, (100cqi - 28px) / 24); }
  .bar { padding: 0 12px; }
  .summary, .again { margin-top: 64px; }
}
@container (max-width: 620px) {
  .open h1 { font-size: calc(100cqi / 12.45); line-height: 1.16; margin-bottom: 18px; }
  .answers { grid-template-columns: 1fr; row-gap: 24px; }
}
@container (max-width: 480px) {
  .get pre { font-size: clamp(12.5px, (100cqi - 94px) / 20.4, 14px); }
  .get code { white-space: normal; }
  .get button { min-width: 62px; padding: 8px; }
}
@container (max-width: 329px) {
  .window { margin-inline: calc((100cqi - 330px) / 2); }
  .window .small { font-size: 12.5px; }
  .get pre { gap: 4px; padding-left: 8px; margin-inline: -10px; }
}
@media (max-width: 760px) { .open { padding: 108px 0 44px; } }
@media (max-width: 339px) {
  .window { margin-inline: -18px; }
  .window .small { padding-inline: 6px; }
}
${layerStyles}
${frames.css}`;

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
<div class="get"><p class="note">First install <a href="https://www.superlogical.com/rex/docs/installation">Rex</a>. Then run this on a Mac with Apple silicon or a Linux server.</p>
<div id="install">${install}</div>
<p class="note">Setup finds Claude Code, Codex, and Antigravity, or helps you install one.</p></div></div>
</div></section>
<div class="page">
<div class="story">${story.map(step).join('\n')}</div>
<section class="summary"><h2>How it fits together</h2>
${layers}
<div class="answers">
${answers.map(([name, said]) => `<div><h3>${name}</h3><p>${said}</p></div>`).join('\n')}
</div></section>
<section class="two again"><div><h2>Install Vapor</h2><p>Start with Rex, then <a href="/docs#install">set up Vapor</a>.</p></div>
<div class="get">${install}</div></section>
</div>`,
};
