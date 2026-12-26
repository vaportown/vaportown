import { readFileSync } from 'node:fs';
import { code, escape, PUBLISHER, WEBSITE } from '../layout.mjs';
import { layers, styles as layerStyles } from '../figures/layers.mjs';
import { terminals } from '../terminal.mjs';
import { file, height, examplePrompt, widths, themes } from '../terminal/capture.mjs';

// The clock belongs to the example day. Everything inside the terminal comes from Vapor.
// Focus ranges count rows from one, first for the phone and then for the wide
// terminal. On wide screens the preview can show a different part of the work.
const story = [
  { view: 'prompt', link: 'Prompt', focus: [[[1, 2]], [[1, 2, 'left']]],
    time: '9:02', title: 'Say what you want', // [prompt.models]
    caption: 'Describe the work. Press Tab to see the <a href="/docs#prompt">models</a> and what each login has left.',
    alt: '“Fix the flaky upload test” is ready to send to Opus 5.6 at max effort.' },
  { view: 'models', link: 'Models', focus: [[[3, 19]], [[3, 11, 'left']]],
    time: '9:03', title: 'Pick a model', // [prompt.choice] [prompt.start]
    caption: 'Choose <a href="/docs#choose-the-model-effort-and-folder">high effort</a> and press Enter to start Claude Code in its own pane.',
    alt: 'The model list is open with Claude selected and effort set to max.' },
  { view: 'request', link: 'Answers', focus: [[[3, 8]], [[3, 7, 'left'], [5, 10, 'right']]],
    time: '9:05', title: 'Answer an agent', // [queue.first] [queue.answer-once]
    caption: '<a href="/docs#answers">Approve a dry run</a> for Codex without switching panes.',
    alt: 'Codex requests a dry run of the key rotation script. The choices are Allow once, Reject, Later, and Open.' },
  { view: 'sessions', link: 'Sessions', focus: [[[3, 7], [16, 17]], [[3, 7, 'left'], [16, 17, 'left'], [5, 7, 'right']]],
    time: '9:14', title: 'See who’s working', // [sessions.count] [sessions.live] [sessions.search]
    caption: 'Claude Code is editing the upload test. Press Ctrl+F to <a href="/docs#sessions">find a session</a>.',
    alt: 'Nine sessions are working and three are done. Search covers titles and chapters.' },
  { view: 'chapters', link: 'Chapters', focus: [[[4, 10], [26, 26]], [[4, 8, 'left'], [9, 15, 'right'], [26, 26]]],
    time: '10:31', title: 'Read the chapters', // [sessions.chapters]
    caption: 'Press Right for a <a href="/docs#sessions">summary</a>. The upload retries before the lock clears. <a href="/field">Share the fix in Vapor Field</a> so the next agent knows why it waits.',
    alt: 'Four chapters trace the upload bug from setting up the branch to fixing the race.' },
  { view: 'usage', link: 'Usage', focus: [[[10, 13], [21, 24]], [[1, 11, 'right'], [12, 19, 'left']]],
    time: '11:20', title: 'Check the forecast', // [usage.line] [usage.login]
    caption: 'At this pace, Claude B will run out on Friday. Its <a href="/docs#usage">weekly limit</a> resets on Monday. To price past work, <a href="/trail#fuel">read fuel in Vapor Trail</a>.',
    alt: 'Claude B has 43% left for the week and 62% left for the five-hour limit.' },
  { view: 'mission', link: 'Missions', focus: [[[3, 10], [16, 20]], [[10, 12, 'left'], [7, 13, 'right'], [20, 20, 'right']]],
    time: '13:40', title: 'Start a mission', // [prompt.names] [missions.list] [missions.recover]
    caption: 'Add <a href="/docs#missions"><code>@mission</code></a> to your prompt. A manager starts agents and checks their work until you stop it.',
    alt: 'The mission to keep the test suite green lists two screen tests. The next check is in 20 minutes.' },
  { view: 'defaults', link: 'Defaults', focus: [[[5, 22]], [[8, 15]]],
    time: '15:20', title: 'Set the defaults', // [settings.first-run] [settings.now]
    caption: 'Choose what Vapor does on its own. You can <a href="/docs#automatic">change these settings</a> while agents work.',
    alt: 'Vapor defaults include switches for routine approvals, login changes, and session summaries.' },
];

const frames = terminals(story.flatMap(({ view, focus }) => widths.map((width, i) => ({
  captures: themes.map(theme => readFileSync(file(view, width, theme), 'utf8')),
  focus: focus[i],
  prompt: view === 'prompt' && examplePrompt,
}))));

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
  ['Why Rex', '<a href="https://www.superlogical.com/rex">Rex</a> keeps agents running when you disconnect. You can reconnect from another device.'],
  ['When a login runs out', 'With switching on, Vapor looks for another login with room. A <a href="/docs#limits">different client</a> starts a new conversation with recent messages and screen output. If no login is ready, Vapor waits. OpenCode stays on its own model.'], // [limit.switch] [limit.other-client] [limit.wait]
  ['What Vapor approves', 'Vapor approves <a href="/docs#reviews">routine requests</a>, including pushes and deploys. You decide about money, secrets, and large deletions.'], // [approvals.judge] [approvals.person]
  ['When a mission stalls', 'If an agent stops responding, the manager retries or takes another approach.'], // [missions.recover]
];

const install = code('(setup=$(curl -fsSL https://vapor.town/install.sh) && sh -c "${setup:?}" sh)');

const styles = `
.brand, nav a { min-height: 44px; }
nav a { display: grid; place-items: center; min-width: 44px; }
.head nav { column-gap: 20px; }
.open { margin-top: -76px; padding: 124px 0 42px; }
.open h1 { font-size: clamp(30px, 4.2cqi, 54px); margin-bottom: 20px; max-width: 21ch; }
.two { display: grid; grid-template-columns: minmax(0, 1fr) 508px; gap: 40px; align-items: center; }
.sub { font-size: 17px; line-height: 1.5; color: var(--soft); max-width: 62ch; text-wrap: pretty; }
.paths { margin-top: 8px; gap: 0 22px; font-size: 15px; color: var(--ink); }
.paths a { text-decoration: underline; text-decoration-color: var(--line); }
.paths a:hover { text-decoration-color: currentColor; }
@container (max-width: 420px) { .paths { column-gap: 16px; font-size: 14px; } }
@container (max-width: 360px) { .paths { justify-content: space-between; column-gap: 6px; font-size: 13px; } }
.get { max-width: 508px; }
.get pre { align-items: center; gap: 10px; margin: 8px 0; padding: 4px 4px 4px 15px; }
#install:target pre { border-color: var(--ink); }
.get code { user-select: all; white-space: normal; overflow-wrap: anywhere; }
.get code::before { content: '$ '; content: '$ ' / ''; color: var(--mark); }
.get button { margin: 0; min-width: 74px; min-height: 44px; padding: 8px 10px; font-size: 14px; color: var(--paper); background: var(--ink); }
.get button:hover { background: var(--soft); }
.note { font-size: 13px; line-height: 1.5; color: var(--soft); text-wrap: balance; }
.note a { position: relative; }
.note a::after { content: ''; position: absolute; inset: 50% auto auto 50%; translate: -50% -50%; width: 44px; height: 44px; }

.tour { display: flex; gap: 0 26px; align-items: center; border-block: 1px solid var(--line); margin-bottom: 36px; font: 14px/1.35 var(--mono); }
.tour a:hover, .tour a:focus-visible { text-decoration: underline; }
.step { scroll-margin-top: max(0px, 22vh - 24px); }
.story { position: relative; display: grid; gap: 80px; --size: min(15px, (71cqi - 36px) / 60); }
.step { display: grid; grid-template-columns: minmax(0, 1fr) 71%; align-items: center; gap: 4%; }
.caption h2, .summary h2, .again h2 { font-size: clamp(23px, 2.25cqi, 31px); line-height: 1.2; letter-spacing: -.035em; }
.caption p { max-width: 36ch; margin-top: 12px; color: var(--soft); text-wrap: pretty; }
.window { margin: 0; border: 1px solid var(--line); border-radius: 12px; background: var(--field); }
.bar { display: flex; align-items: center; height: 34px; padding: 0 16px; color: var(--soft); font: 13px/1 var(--mono); }
.bar span { padding-right: 12px; margin-right: 12px; border-right: 1px solid var(--line); color: var(--ink); }
.bar time { margin-left: auto; }
/* Round each line to a whole pixel so selection edges line up with the rows. */
.window, .window .screen { line-height: 1.4; line-height: round(1.4em, 1px); }
.window .screen { display: block; padding: 14px 16px; border-width: 1px 0 0; border-radius: 0 0 11px 11px; font-size: var(--size); }
.window .small { display: none; }
.screen .entry { display: inline-block; vertical-align: top; height: 1lh; }
@media screen and (prefers-reduced-motion: no-preference) {
  /* Only soften the primary ink. The terminal's secondary colors already sit near 4.5:1. */
  .guided .screen { color: light-dark(#626264, #969696); }
  .guided .screen .lit { color: var(--ink); }
}
@container (min-width: 1130px) {
  .story { gap: 0; }
  @media (min-height: 660px) { .story { --pin: 1; } }
  .step:not(:first-child) { padding-top: 40px; }
  .step:not(:last-of-type) { padding-bottom: 40px; }
  #prompt .caption { align-self: start; padding-top: 50px; }
  /* The title bar, borders, and padding take 65px. */
  .window { font-size: var(--size); height: calc(${height}lh + 65px); }
  .stage { position: absolute; inset: 0 0 0 auto; width: 71%; }
  .stage .window { position: sticky; top: calc(50vh - ${height / 2}lh - 32.5px); }
  /* Only the shared window frees the captions from the height of a screen.
     Keep the active caption near the middle, with the next one in reach. */
  .story:has(.stage) .step { min-height: clamp(370px, 55vh, 640px); }
  .story:has(.stage) .step .window { height: auto; background: none; border: 0; }
  .step:has([hidden="until-found"]) .caption :is(h2, p) { color: light-dark(#6b6862, #a29f97); }
  .step .window > [hidden="until-found"] { display: block !important; content-visibility: hidden; }
}
.summary { margin-top: 72px; }
.layers { margin: 36px 0 44px; }
.answers { display: grid; grid-template-columns: var(--say) repeat(3, minmax(0, 1fr)); }
.answers div { padding-top: 16px; border-top: 1px solid var(--line); }
.answers p { margin-top: 4px; font-size: 15px; line-height: 1.55; color: var(--soft); }
.again { margin-top: 72px; padding-top: 32px; border-top: 1px solid var(--line); }
.again p { color: var(--soft); margin-top: 8px; }

@container (max-width: 1129px) {
  .step { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .caption p { max-width: 60ch; }
  .window .screen { font-size: min(15px, (100cqi - 36px) / 60); }
  .answers { grid-template-columns: 1fr 1fr; gap: 32px 40px; }
}
@container (max-width: 860px) {
  .two { display: block; }
  .get { margin-top: 22px; }
  .open h1 { max-width: 26ch; }
  .tour { gap: 0 18px; }
}
@container (max-width: 799px) {
  .story { gap: 56px; }
  .step { width: min(100%, 410px); margin: auto; }
  .caption p { margin-top: 8px; }
  .window .screen { display: none; }
  .window .small { display: block; padding: 12px; font-size: min(16px, (100cqi - 28px) / 24); }
  .bar { padding: 0 12px; }
  .summary, .again { margin-top: 64px; }
}
@container (min-width: 660px) and (max-width: 799px) {
  .step { width: 100%; grid-template-columns: minmax(0, 1fr) 410px; gap: 32px; }
}
@container (max-width: 620px) {
  .open h1 { font-size: clamp(24px, 100cqi / 11.5, 36px); line-height: 1.16; margin-bottom: 16px; }
  .tour { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0 6px; font-size: clamp(12px, 100cqi / 24, 14px); }
  .tour a { justify-content: start; }
  .step { scroll-margin-top: 0; }
  .answers { grid-template-columns: 1fr; row-gap: 24px; }
}
@container (max-width: 501px) {
  .get pre { font-size: clamp(12px, (100cqi - 94px) / 20.4, 14px); }
  .get code { white-space: normal; text-wrap: pretty; }
  .get button { width: 62px; min-width: 0; padding: 8px 2px; font-size: 13px; }
}
@container (max-width: 349px) {
  .get pre { gap: 4px; padding-left: 8px; margin-inline: max(-12px, (100cqi - 350px) / 2); }
}
@container (max-width: 329px) {
  .window { margin-inline: calc((100cqi - 330px) / 2); }
  .window .small { font-size: 12.5px; }
}
@media (max-width: 760px) { .open { padding: 100px 0 40px; } }
@media (max-width: 339px) {
  .head nav, .foot nav { column-gap: 12px; }
  .window { margin-inline: -18px; }
  .window .small { padding-inline: 6px; }
}
${layerStyles}
${frames.css}`;

export default {
  path: '/',
  title: 'Vapor: Claude Code, Codex, Antigravity, and OpenCode',
  description: 'Run Claude Code, Codex, Antigravity, and OpenCode from one Rex screen. Answer agents, track subscriptions, and keep work going across limits.',
  full: true,
  script: '/ripple/ripple.js',
  facts: [PUBLISHER, WEBSITE],
  styles,
  body: `<section class="open" data-ripple><div class="page">
<div class="two"><div><h1>Run coding agents from one prompt</h1>
<p class="sub">Start Claude Code, Codex, Antigravity, or OpenCode in Rex. Answer requests, return to a working pane, and see when your usage resets.</p>
<nav class="paths" aria-label="Working with agents"><a href="/field">Share decisions</a><a href="/trail">See past usage</a><a href="/docs#missions">Run a mission</a></nav></div>
<div class="get"><p class="note">Install <a href="https://www.superlogical.com/rex/docs/installation">Rex</a> and a coding client on an Apple silicon Mac or a Linux server. <a href="/docs/mac-app">Coming from 0.7?</a></p>
<div id="install">${install}</div>
<p class="note">In your project, run the installer’s last command to <a href="/docs#install">start a session</a>. For <a href="/docs#opencode">OpenCode</a>, add <samp>opencode</samp> at the end.</p>
</div></div>
</div></section>
<div class="page">
<nav class="tour" aria-label="Vapor screen tour">${story.map(({ view, link }) => `<a href="#${view}">${link}</a>`).join('\n')}</nav>
<div class="story">${story.map(step).join('\n')}</div>
<script type="module" src="/story.js"></script>
<section class="summary"><h2>How it fits together</h2>
${layers}
<div class="answers">
${answers.map(([name, said]) => `<div><h3>${name}</h3><p>${said}</p></div>`).join('\n')}
</div></section>
<section class="two again"><div><h2>Install Vapor</h2><p>Read the <a href="/docs/mac-app">0.7 migration steps</a> or <a href="/docs#install">start your first session</a>.</p></div>
<div class="get">${install}</div></section>
</div>`,
};
