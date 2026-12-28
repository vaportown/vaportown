import { readFileSync } from 'node:fs';
import { macDownload } from '../mac-release.mjs';
import { products } from '../products.mjs';
import { code } from '../code.mjs';
import { escape, PUBLISHER, WEBSITE } from '../layout.mjs';

import { desktopStageStyles } from '../figures/stage.mjs';
import { devices, deviceStyles } from '../figures/devices.mjs';
import { macControls, macStyles, macWindow } from '../figures/mac.mjs';

import { terminals } from '../terminal.mjs';
import { file, widths, themes, height, overlay } from '../terminal/capture.mjs';

// The clock belongs to the example day. Everything inside the terminal comes from Vapor.
const story = [
  { view: 'prompt', prior: 'models', link: 'Start',
    time: '9:02', title: 'Give Claude the upload test', // [prompt.models] [prompt.start]
    caption: 'Choose the folder, <a href="/docs#choose-the-model-effort-and-folder">model, and effort</a>. Press Enter to start.',
    alt: '“Fix the flaky upload test” is ready to send to Opus 5.6 at max effort.' },
  { view: 'request', link: 'Answer',
    time: '9:05', title: 'Four requests need you', // [queue.first] [queue.answer-once]
    caption: '<a href="/docs#answers">Review the dry run</a> before you allow it.',
    alt: 'Codex requests a dry run of the key rotation script. The choices are Allow once, Reject, Later, and Open.' },
  { view: 'chapters', prior: 'sessions', link: 'Find',
    time: '10:31', title: 'Find the race condition', // [sessions.chapters] [sessions.search]
    caption: 'Search <a href="/docs#sessions">chapters</a> for “upload” to find the early retry. <a href="/field">Share decisions</a> with the next agent in Vapor Field.',
    alt: 'Four chapters trace the upload bug from setting up the branch to fixing the race.' },
  { view: 'usage', link: 'Usage',
    time: '11:20', title: 'Check your weekly limit', // [usage.line] [usage.login]
    caption: 'Claude B may run out Friday, before Monday’s <a href="/docs#usage">reset</a>. <a href="/trail">See past usage</a> in Vapor Trail.',
    alt: 'Claude B has 43% left for the week and 62% left for the five-hour limit.' },
  { view: 'mission', link: 'Missions',
    time: '13:40', title: 'Keep the tests green', // [prompt.names] [missions.list] [missions.recover]
    caption: 'Add <a href="/docs#missions"><code>@mission</code></a> to your prompt. A manager starts agents and checks their work. Pause the mission or <a href="/docs#mission-limit">set a fuel limit</a>. You can also <a href="/docs#mission-checks">require a Vapor Field check</a>.',
    alt: 'The mission to keep the test suite green lists two screen tests. The next check is in 20 minutes.' },

];

const frames = terminals(story.flatMap(({ view }) => widths.map((width) => ({
  captures: themes.map(theme => readFileSync(file(view, width, theme), 'utf8')),
}))));

const screens = story.map((_, index) => frames.html.slice(index * widths.length, (index + 1) * widths.length));
const decision = story.findIndex(item => item.view === 'request');

function step({ view, time, title, caption, alt, prior }, index) {
  const [small, large] = screens[index];
  return `<section class="step" id="${view}">
<div class="caption"${prior ? ` id="${prior}"` : ''}><h3>${title}</h3><p>${caption}</p></div>
<figure class="window" aria-label="${escape(alt)}">
${macWindow(time, small, large, view === 'request')}
</figure>
</section>`;
}

// [limit.switch] [limit.other-client] [limit.wait] Fallback order when a login hits its limit.
const capacity = [
  ['Same client', 'Vapor tries to reopen the conversation on another login. If that fails, it starts a new one with recent context.'],
  ['Another client', 'If you allow another client, a new conversation gets your request, recent messages, and the last screen.'],
  ['No login with room', 'Vapor shows which login resets next and resumes after the reset.'],
];

const limitHeading = 'When a login reaches its limit';
const fallback = 'With switching on, Claude Code and Codex sessions stay in the same pane. Vapor takes the first available option.';
// [prompt.default]
const modelDefaults = 'choose a default model for each client';
const modelExample = 'Save Sol for Codex and Sonnet for Claude Code in either order.';
const handoff = 'An upload timed out. Before another agent sends it again, see who’s checking the receipt and what’s left to do.';
const handoffLink = 'Follow a request through a handoff';
const missionLink = 'Start a mission';
const missionExample = 'After you close the original conversation, a mission can keep checking a beta review or';
const missionWait = 'wait for a GitHub Actions rerun';
const missionDesign = 'When should an agent wake up?';
const monitorBefore = 'Use ';
const monitorLabel = 'session monitors';
const monitorAfter = ' for reminders and GitHub results in this conversation. A monitor survives a login switch and ends when you close the session.';
const limits = `<section class="limits" aria-labelledby="limit-heading">
<h2 id="limit-heading">${limitHeading}</h2>
<p>${fallback} <a href="/docs#limits">How switching works</a></p>
<div class="outcomes">${capacity.map(([heading, text], i) => `<div class="outcome"><h3><span>${i + 1}.</span> ${heading}</h3><p>${text}</p></div>`).join('')}</div>
<p>${monitorBefore}<a href="/docs#monitors">${monitorLabel}</a>${monitorAfter}</p>
</section>`;

// [shepherd.disk]
const shepherd = 'can find uncommitted changes after you close a Rex pane. Run one sweep or schedule checks.';

// Diagrams of the four tools share a scale and a highlight for the action.
const sketches = {
  '/browser': `<rect x="8" y="8" width="72" height="42" rx="5"/><path d="M8 19h72M15 13h3m4 0h3M16 27h25m-25 7h17"/>
    <path class="accent" d="m52 27 17 11-8 2 5 10-5 2-5-10-6 5z"/>`,
  '/field': `<path d="M9 32h15q6 0 11-9l2-4q4-8 10-8h29M24 32h52M31 30l10 13q4 6 10 6h25"/>
    <circle cx="10" cy="32" r="4"/><circle cx="77" cy="11" r="4"/><circle cx="77" cy="49" r="4"/>
    <path class="accent" d="M50 26h27v12H50z"/>`,
  '/trail': `<path d="M6 49h78M11 44V30h8v14m6 0V14h8v30m6 0V21h8v23m20 0V27h8v17"/>
    <path class="accent" d="M53 44V7h8v37z"/>`,
  '/grid': `<path d="M15 28h58M15 33V23m58 10V23M44 28v-7M34 8h20v13H34zm-19 41v3m29-3v3m29-3v3"/>
    <rect x="4" y="33" width="22" height="16" rx="2"/><rect x="33" y="33" width="22" height="16" rx="2"/><rect x="62" y="33" width="22" height="16" rx="2"/>
    <path class="accent" d="M38 37h12v8H38z"/>`,
};

function tool({ name, purpose, path }) {
  return `<a href="${path}"><svg viewBox="0 0 88 56" width="88" height="56" aria-hidden="true" fill="var(--paper)" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${sketches[path]}</svg><span>${name}</span>${purpose}</a>`;
}

// [usage.actions] [sessions.by-hand]
const access = 'Use a subscription or, in the source build,';
const connectionLink = 'an API key or cloud account';
const setup = ['curl', '-fsS', 'https://vapor.town/setup', '|', 'sh'];
const install = code(setup);

// Use the reviewed monochrome path with the button's text color in both appearances.
const apple = readFileSync(new URL('../../web/public/marks/apple.svg', import.meta.url), 'utf8').match(/<path d="([Mm][^"]+)"/)[1];
const download = `<div class="mac-install">
<a class="mac-download" href="${macDownload}">
<svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="${apple}"/></svg>Download for Mac</a>
<span>Apple silicon · macOS 15 or later</span>
</div>`;

const styles = `
.open { margin-top: -76px; padding: 104px 0 30px; }
.open h1 { font-size: clamp(30px, 4.6cqi, 60px); line-height: 1.06; margin-bottom: 14px; max-width: 21ch; }
.open h1::after { content: ''; display: inline-block; margin-left: .18em; width: .46em; height: .8em; vertical-align: -.08em; background: var(--mark); }
.two { display: grid; grid-template-columns: minmax(0, 1fr) 508px; gap: 40px; align-items: center; }
.sub { font-size: 17px; line-height: 1.5; color: var(--soft); max-width: 62ch; text-wrap: pretty; }
.sub + .sub { margin-top: 8px; }
.get { max-width: 508px; container-type: inline-size; }
.mac-install { display: flex; align-items: center; gap: 16px; margin-bottom: 14px; color: var(--ink); font-size: 14px; }
.mac-download { display: inline-flex; justify-content: center; align-items: center; gap: 10px; border-radius: 10px; padding: 0 22px; min-height: 52px; color: var(--paper); background: var(--ink); text-decoration: none; font: 16px var(--mono); }
.mac-download svg { margin-top: -3px; }
.mac-download:hover { background: var(--soft); }
@container (max-width: 463px) {
  .mac-install { flex-direction: column; gap: 6px; margin-bottom: 16px; text-align: center; }
  .mac-download { width: 100%; }
}
.get pre { align-items: center; gap: 8px; margin: 0; padding: 5px 5px 5px 16px; font-size: 15px; }
#install:target pre { border-color: var(--ink); }
.get code { user-select: all; white-space: normal; }
.get code::before { content: '$ ' / ''; color: var(--soft); }
.get code span { white-space: nowrap; }
.get code span:first-child, .get code span:last-child { color: var(--mark); font-weight: 700; }
.get code span:nth-child(2) { color: light-dark(#75529b, #c4abeb); }
.get code span:nth-child(3) { color: light-dark(#126559, #8ad1c3); }
.get button { margin: 0; min-width: 80px; min-height: 44px; padding: 8px; font: 14px var(--mono); color: var(--paper); background: var(--ink); }
.get button:hover { background: var(--soft); }
.note { margin-top: 10px; color: var(--soft); font-size: 14px; line-height: 1.5; }
.note a { padding-block: 10px; }

/* The default example and every linked example work without a script. */
.tour { border-bottom: 1px solid var(--line); gap: 0 clamp(12px, 3cqi, 44px); font: 15px var(--mono); }
.tour a { position: relative; }
.tour a::after { content: ''; position: absolute; bottom: -1px; inset-inline: 0; height: 2px; }
.tour a:hover::after { background: var(--soft); }
${story.map(({ view }) => `.mac-tour:has(#${view}:target, #${view} :target) a[href="#${view}"]`).join(',')},
.mac-tour:not(:has(.story :target)) .tour a:first-child { color: var(--ink); box-shadow: inset 0 -2px var(--mark); }
.step { display: none; grid-template-columns: minmax(0, 1fr) 71%; align-items: center; gap: 4%; scroll-margin-top: 144px; }
.step:target, .step:has(:target), .story:not(:has(:target)) .step:first-child { display: grid; }
.caption h3, .limits h2, .again h2 { font: 400 clamp(23px, 2.25cqi, 31px)/1.2 var(--mono); letter-spacing: -.035em; text-wrap: balance; }
.caption p, .limits p, .context p { margin-top: 10px; color: var(--soft); }
.caption p { max-width: 36ch; }
.page :is(.caption, .context, .limits) a { color: var(--ink); }
/* The pictures and selectable text share the same cell coordinates, including in the menu. */
.screen { position: relative; }
.screen::before { content: ''; position: absolute; pointer-events: none; width: 100ch; height: ${height}lh; background-size: 100% 100%; }
.screen.small::before, #iphone .screen::before { width: 40ch; }
.screen::before { background-image: var(--light); }
:root[data-theme=dark] .screen::before { background-image: var(--dark); }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme=light]) .screen::before { background-image: var(--dark); }
}
${story.flatMap(({ view }) => widths.map((width, i) => {
  const device = view === 'request' ? `,#${i ? 'mac' : 'iphone'} .screen::before` : '';
  const selector = `#${view} .screen${i ? ':not(.small)' : '.small'}::before` + device;
  return `${selector}{${themes.map(theme => `--${theme}:url(${overlay(view, width, theme)})`).join(';')}}`;
})).join('\n')}
.screen i { font-style: normal; }
.context { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px 24px; padding-block: 16px; border-block: 1px solid var(--line); margin-bottom: 22px; }
.context p { margin: 0; }
.context summary { cursor: pointer; font: 15px/1.6 var(--mono); }
.context details p { margin: 8px 0; max-width: 58ch; }
.limits { padding-top: 40px; margin-top: 48px; border-top: 1px solid var(--line); }
@media (forced-colors: active) {
  .tour a[aria-current] { text-decoration: underline; }
}
.outcomes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: 28px; gap: 4%; }
.outcome { position: relative; padding-top: 20px; border-top: 1px solid var(--line); }
.outcome::before { content: ''; position: absolute; top: -5px; width: 9px; height: 9px; border-radius: 50%; background: var(--mark); }
.outcome h3 { font: 400 18px/1.35 var(--mono); letter-spacing: -.03em; }
.outcome h3 span { color: var(--mark); }
.outcome p { margin-top: 6px; max-width: 44ch; }
@media (prefers-reduced-motion: no-preference) {
  .step:target { animation: reveal .18s ease-out; }
  @keyframes reveal { from { opacity: .65; transform: translateY(3px); } }
}
.again { margin-top: 56px; padding-top: 32px; border-top: 1px solid var(--line); }
.again p { color: var(--soft); margin-top: 8px; }
#session-rows { display: none; }
#session-rows:target { display: block; margin: 32px 0; }
@container (max-width: 1129px) {
  .step { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .caption p { max-width: 64ch; }
}
@container (860px < width < 1000px) {
  .open h1 { font-size: calc((100cqi - 548px) / 9.8); }
}
@container (max-width: 860px) {
  .two { display: block; }
  .get { margin-top: 22px; }
  .open h1 { max-width: 26ch; }
}
@container (max-width: 799px) {
  .step { width: min(100%, 410px); margin: auto; }
  .caption p { margin-top: 8px; }
  .limits { padding-top: 24px; margin-top: 32px; }
  .outcomes { display: block; margin-top: 20px; }
  .outcome { padding: 0 0 20px 22px; border: none; border-left: 1px solid var(--line); margin-left: 5px; }
  .outcome:last-child { padding-bottom: 0; border-color: transparent; }
  .outcome::before { top: 7px; left: -5px; }
  .outcome p { max-width: 60ch; }
}
@container (min-width: 660px) and (max-width: 799px) {
  .step { width: 100%; grid-template-columns: minmax(0, 1fr) 410px; gap: 32px; }
}
@container (max-width: 620px) {
  .open h1 { font-size: clamp(24px, 100cqi / 11.5, 36px); line-height: 1.16; margin-bottom: 16px; }
  .tour { gap: 0; justify-content: space-between; font-size: clamp(13px, 100cqi / 23, 15px); }
}

@media print {
  .tour { display: none; }
  .story .step { display: grid; break-inside: avoid; }
}
@container (max-width: 485px) {
  .get pre { font-size: clamp(13px, (100cqi - 96px) / 25, 15px); padding-left: 11px; }
  .get button { min-width: 70px; padding-inline: 3px; font-size: 13px; }
}
@container (max-width: 420px) {
  .get pre { margin-inline: -12px; gap: 4px; padding: 4px 4px 4px 8px; font-size: clamp(12px, (100cqi - 65px) / 23, 14px); }
  .get button { min-width: 66px; padding-inline: 1px; }
  .get code { letter-spacing: -.025em; text-wrap: balance; }
  .get code::before { content: none; }
}
@media (max-width: 760px) { .open { padding: 86px 0 12px; } }
.tool-list { margin-top: 44px; padding-top: 32px; border-top: 1px solid var(--line); }
.tool-list div { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; margin-top: 24px; }
.tool-list div a { color: var(--soft); text-decoration: none; line-height: 1.45; }
.tool-list span { display: block; margin-block: 10px 4px; font: 17px/1.4 var(--mono); color: var(--ink); }
.tool-list svg { display: block; color: var(--ink); }
.tool-list .accent { fill: var(--mark); stroke: var(--mark); }
.tool-list a:is(:hover,:focus-visible) span { text-decoration: underline; text-underline-offset: 4px; text-decoration-color: var(--mark); }
@container (width < 850px) {
  .tool-list div { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (width < 450px) {
  .tool-list div { grid-template-columns: 1fr; gap: 20px; }
  .tool-list div a { display: block; font-size: 15px; }
  .tool-list svg { float: left; width: 64px; margin-right: 16px; }
  .tool-list span { margin-top: 0; }
}
${desktopStageStyles}
${deviceStyles}
${macStyles}
${frames.css}`;

// [approvals.judge] [approvals.person] Permission controls accompany the Rex request.
export default {
  path: '/',
  title: 'Vapor: Claude Code, Codex, Antigravity, and OpenCode',
  description: 'Run Claude Code, Codex, Antigravity, and OpenCode from one Rex screen. Answer agents, track subscriptions, and keep work going across limits.',
  full: true,
  script: '/ripple/ripple.js',
  facts: [PUBLISHER, WEBSITE],
  markdown: `# Run coding agents from one prompt

Start Claude Code, Codex, Antigravity, or OpenCode in [Rex](https://www.superlogical.com/rex). Vapor shows which sessions need an answer and how much usage is left.

${access} [${connectionLink}](/docs#connections).

## Install Vapor

[Download for Mac](${macDownload}) on Apple silicon with macOS 15 or later.

For a terminal on Mac or Linux, [check the prerequisites](/docs#install) and run the setup command in your project.

\x60\x60\x60sh
${setup.join(' ')}
\x60\x60\x60

## ${limitHeading}

${fallback}

${capacity.map(([name, text], i) => `${i + 1}. **${name}**. ${text}`).join('\n')}

${monitorBefore}[${monitorLabel}](/docs#monitors)${monitorAfter}

[How switching works](/docs#limits)

## Tools for coding agents

In the source build, [${modelDefaults}](/docs#model-defaults). ${modelExample}

[${handoffLink}](/docs#work). ${handoff}

[${missionLink}](/docs#mission-wake). ${missionExample} [${missionWait}](/docs#mission-watches). [${missionDesign}](/blog/long-running-coding-agents)

[Vapor Shepherd](/docs#shepherd) ${shepherd}

${products.map(({ name, purpose, path, guide }) => `- [${name}](${path}) · ${purpose} · [Guide](${guide})`).join('\n')}`,
  styles,
  body: `<section class="open" data-ripple><div class="page">
<div class="two"><div><h1>Run coding agents from one prompt</h1>
<p class="sub">Start Claude Code, Codex, Antigravity, or <a href="/docs#opencode">OpenCode</a> in <a href="https://www.superlogical.com/rex">Rex</a>. Answer requests on Mac or iPhone and track usage.</p>
<p class="sub">${access} <a href="/docs#connections">${connectionLink}</a>.</p></div>
<div class="get" id="install" role="group" aria-label="Install and open Vapor">
${download}
${install}
<p class="note">Terminal for Mac or Linux · <a href="/docs#install">Setup guide</a></p>
</div></div>
</div></section>
<div class="page">
${devices(screens[decision], story[decision].time)}
<div class="context">
<p><a href="/docs#remote">Connect to the same pane</a> on your Mac or Linux server.</p>
<details id="defaults"><summary>Which requests can Vapor approve?</summary><p>Vapor can approve pushes and deployments. It asks about payments and secrets it recognizes. Your client can approve requests first. <a href="/docs#reviews">Review requests yourself</a>.</p></details>
</div>
<div class="mac-tour" id="mac-preview" role="region" aria-label="Vapor for Mac">
${macControls}
<nav class="tour" aria-label="Vapor screen tour">${story.map(({ view, link }) => `<a href="#${view}">${link}</a>`).join('\n')}</nav>
<div class="story">${story.map(step).join('\n')}</div>
</div>
<script type="module" src="/story.js"></script>
<a id="session-rows" href="/docs/session-layout#width">Compare GitHub checks and model names in the layout guide</a>
${limits}
<section class="tool-list"><h2>Tools for coding agents</h2>
<p>In the source build, <a href="/docs#model-defaults">${modelDefaults}</a>. ${modelExample}</p>
<p><a href="/docs#work">${handoffLink}</a>. ${handoff}</p>
<p><a href="/docs#mission-wake">${missionLink}</a>. ${missionExample} <a href="/docs#mission-watches">${missionWait}</a>. <a href="/blog/long-running-coding-agents">${missionDesign}</a></p>
<p><a href="/docs#shepherd">Vapor Shepherd</a> ${shepherd}</p>
<div>${products.slice(1).map(tool).join('')}</div></section>
<section class="two again"><div><h2>Install Vapor</h2><p><a href="/docs#install">Start your first session</a></p></div>
<div class="get">${download}${install}</div></section>
</div>`,
};
