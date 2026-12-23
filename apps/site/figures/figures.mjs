// The two figures on the home page. The first shows Vapor's screen beside the agents, the second shows the logins.
//
// One rule holds in both: a neutral frame is Rex, the blue around something is Vapor, and white is yours,
// a client or a login. One accent, --go, says what to follow: the pair that waits, and the line that moves.
// Monospace is what stands on a screen. The other font is our words.
import { MARK, escape } from '../layout.mjs';

// The same four in the list, in the panes, and at the logins. A client asks to run something or says something,
// and `did` is what Vapor did about it.
const AGENTS = [
  { title: 'Fix the upload test', client: 'Claude Code', model: 'Opus', state: 'working', runs: 'npm test', did: 'allowed it' },
  { title: 'Rotate the signing keys', client: 'Codex', model: 'Astra', state: 'needs you', runs: 'rotate-keys.sh', did: 'left it to you' },
  { title: 'Speed up the search page', client: 'Claude Code', model: 'Opus', state: 'working', says: 'Two of three queries done.', did: 'told it to finish the rest' },
  { title: 'Write the release notes', client: 'Antigravity', model: 'Neon', state: 'done', says: 'The notes list nine fixes.', did: 'wrote the title and a summary' },
];

// `at` is the middle of the row in the drawing, which is 332 units high.
const LOGINS = [
  { name: 'Claude personal', left: 0, says: 'used up, resets Thu', at: 23 },
  { name: 'Claude work', left: 62, at: 73 },
  { name: 'Codex team', left: 59, says: '59% left, resets first', at: 135, apart: true },
  { name: 'Codex personal', left: 88, at: 185 },
  { name: 'Antigravity', left: 87, at: 247, apart: true },
  { name: 'OpenCode', says: 'no limit, bills per use', at: 309, apart: true },
];
const USES = [1, 2, 1, 4]; // the login of each agent, after the switch

const symbol = `<svg class="unseen" aria-hidden="true"><symbol id="vapor" viewBox="22 16 56 68"><path d="${MARK}"/></symbol></svg>`;
const vapor = '<svg><use href="#vapor"/></svg>';
const head = ({ title, state }, word) => `<div class="title${{ done: ' done', 'needs you': ' you' }[state] ?? ''}"><i></i><span>${title}</span>${word ? `<em>${state}</em>` : ''}</div>`;
const uses = ({ client, model }) => `<div class="uses"><b>${client}</b><span>${model}</span></div>`;
const did = (words) => `<div class="did">${vapor}<span>Vapor ${words}</span></div>`;
const rex = (inside) => `<div class="rex"><div class="bar"><i></i><i></i><i></i>Rex</div>${inside}</div>`;

const row = (agent, i) => `<div class="row a${i}">${head(agent, true)}<div class="with">${agent.client}</div>${agent.state === 'needs you' ? `<div>Run ${agent.runs}</div><div class="answers"><b>Allow once</b><span>Reject</span><span>Later</span><span>Open</span></div>` : ''}</div>`;
const pane = (agent, i) => `<div class="pane a${i}">${head(agent, agent.state === 'needs you')}<div class="client">${uses(agent)}<code class="says"><i>${agent.client === 'Codex' ? '•' : '●'}</i><span>${agent.runs ? `Run <b>${agent.runs}?</b>` : agent.says}</span></code><code class="type">${agent.client === 'Codex' ? '›' : '&gt;'}</code></div>${did(agent.did)}</div>`;

const screens = `<figure class="screens" role="img" aria-label="${escape('Two Rex windows: Vapor’s screen with a prompt and a list of four agents, and beside it a pane for each of the four, where Vapor wraps Claude Code, Codex, or Antigravity. The one that needs you is marked in both.')}">
${rex(`<div class="vapor"><div class="name">${vapor}Vapor</div>
<div class="ask">Describe the work</div>
<div class="list">${AGENTS.map(row).join('\n')}</div>
<div class="usage">Depleted Sat 10pm<em>usage</em></div></div>`)}
${rex(`<div class="panes">${AGENTS.map(pane).join('\n')}</div>`)}
</figure>`;

const from = (i) => 332 * (2 * i + 1) / 8;
const line = (y1, y2) => `M0 ${y1}C50 ${y1} 50 ${y2} 100 ${y2}`;
const logins = `<figure class="logins" role="img" aria-label="${escape('The four agents, each joined to one of six subscriptions with what is left of it: Claude personal is used up, so “Fix the upload test” goes on with Claude work.')}">
<div class="agents">${AGENTS.map((agent) => `<div class="pane"><div class="title">${agent.title}</div><div class="client">${uses(agent)}</div></div>`).join('\n')}</div>
<svg class="lines" viewBox="0 0 100 332" preserveAspectRatio="none">${USES.map((to, i) => i ? `<path d="${line(from(i), LOGINS[to].at)}"/>` : '').join('')}<path class="was" d="${line(from(0), LOGINS[0].at)}"/><path class="goes" d="${line(from(0), LOGINS[USES[0]].at)}"/></svg>
<div class="pool"><div class="all">${LOGINS.map(({ name, left, says, apart }) => `<div class="login${left === 0 ? ' empty' : ''}${apart ? ' apart' : ''}"><b>${name}</b>${left === undefined ? '' : `<span class="left"><i style="width:${left}%"></i></span>`}<span class="says">${says ?? `${left}% left`}</span></div>`).join('\n')}</div>
${did('uses the login that resets first, claims free resets, and switches at a limit.')}</div>
</figure>`;

export const styles = `
.fig { --rex: light-dark(#fbfaf7, #1d1d1b); --blue: light-dark(#d5e6ef, #12303f); --go: light-dark(#1f7aa3, #64b6da); --mid: light-dark(#77736a, #8f8b82); --mine: light-dark(#ffffff, #141414); --red: light-dark(#c02a2b, #ec7576); padding-top: 88px; font-variant-ligatures: none; }
.fig h2 { font-size: 28px; line-height: 1.25; letter-spacing: -.035em; } .fig h2 + p { max-width: 720px; margin-top: 10px; color: var(--soft); text-wrap: pretty; } .fig p span { display: inline-block; }
.fig figure { margin-top: 28px; }
.fig figure div { min-width: 0; } .fig i, .fig em { font-style: normal; } .fig b { font-weight: 400; }
.fig figure, .fig code { font: 13px/20px var(--mono); }
.title { display: flex; align-items: baseline; text-wrap: balance; } .title i { flex: none; width: 8px; height: 8px; margin-right: 10px; border-radius: 9px; background: var(--ink); } .title em { margin-left: auto; padding-left: 1ch; white-space: nowrap; font-family: var(--sans); line-height: 1; color: var(--soft); }
.done i { background: none; box-shadow: inset 0 0 0 1.5px var(--ink); } .you i { border-radius: 1px; background: var(--red); rotate: 45deg; } .title.you em { color: var(--red); }
.uses, .with { color: var(--soft); } .uses b { color: var(--ink); } .uses span { margin-left: 2ch; }
.did { display: flex; gap: 7px; min-height: 36px; padding: 9px 4px 7px; font-family: var(--sans); line-height: 18px; color: var(--soft); } .did svg, .name svg { flex: none; width: 12px; height: 14px; fill: currentcolor; } .did svg { margin-top: 2px; } .did span { text-wrap: balance; }
.pane { display: flex; flex-direction: column; padding: 0 8px; background: var(--blue); border-radius: 8px; } .pane .title { min-height: 36px; padding: 8px 4px; }
.client { background: var(--mine); border-radius: 5px; }

.screens { display: grid; grid-template-columns: 2fr 3fr; gap: 24px; }
.rex { display: flex; flex-direction: column; background: var(--rex); border: 1px solid var(--line); border-radius: 14px; }
.bar { display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px; font-family: var(--sans); } .bar i { width: 9px; height: 9px; border-radius: 9px; background: light-dark(#cfccc4, #45433e); } .bar i:last-of-type { margin-right: 6px; }
.vapor { flex: 1; display: flex; flex-direction: column; margin: 0 8px 8px; padding: 8px 8px 12px; background: var(--blue); border-radius: 8px; }
.name { display: flex; align-items: center; gap: 7px; padding: 0 4px; }
.ask { margin-top: 8px; padding: 10px 12px; color: var(--soft); background: var(--mine); border-radius: 5px; } .ask::before { content: ''; float: left; width: 3px; height: 20px; margin-right: 8px; background: var(--mark); }
.list { flex: 1; display: flex; flex-direction: column; justify-content: space-evenly; padding: 6px 0; }
.row { position: relative; padding: 6px 12px; border-radius: 5px; } .row > * + * { padding-left: 18px; }
.answers { display: flex; justify-content: space-between; gap: 1ch; max-width: calc(32ch + 18px); margin-top: 4px; white-space: nowrap; color: var(--soft); } .answers b { margin-left: -1ch; padding: 0 1ch; color: var(--mine); background: var(--ink); border-radius: 3px; }
.usage { display: flex; justify-content: space-between; padding: 0 12px; } .usage em { font-family: var(--sans); color: var(--soft); }
.panes { flex: 1; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: 1fr; gap: 8px; padding: 0 8px 8px; }
.panes .client { flex: 1; display: flex; flex-direction: column; padding: 10px 12px; } .panes .uses b { font-weight: 700; } .panes .says { display: flex; margin: 4px 0 10px; text-wrap: balance; } .panes .says i { flex: none; width: 2ch; } .says b { white-space: nowrap; }
.type { margin: auto -12px -10px; padding: 6px 12px; border-top: 1px solid var(--line); color: var(--soft); }
/* A row and its pane light up together: the pair that waits, or the one under the pointer. */
.a1, ${[0, 2, 3].map((i) => `.screens:has(.a${i}:hover) .a${i}`).join(', ')} { box-shadow: 0 0 0 2px var(--go); }
.screens:has(:is(.a0, .a2, .a3):hover) .a1 { box-shadow: none; } .row, .panes .pane { transition: box-shadow .15s; }

.logins { --u: 1px; display: grid; grid-template-columns: min(300px, 25cqi) 1fr min(660px, 58cqi); }
.agents { display: grid; grid-auto-rows: 1fr; align-items: center; height: calc(332 * var(--u)); margin-top: 8px; } .agents .title { min-height: 0; padding: 6px 10px 5px; } .agents .client { margin-bottom: 6px; padding: 3px 10px; }
.lines { z-index: 1; width: calc(100% + 8px); height: calc(332 * var(--u)); margin-top: 8px; overflow: visible; } .lines path { fill: none; stroke: var(--mid); stroke-width: 1.5; vector-effect: non-scaling-stroke; } .lines .goes, .lines .was { stroke: var(--go); stroke-width: 2.5; } .lines .was { stroke-width: 2; stroke-dasharray: 2 5; }
.pool { padding: 8px 8px 0; background: var(--blue); border-radius: 12px; } .all { height: calc(332 * var(--u)); }
.login { display: grid; grid-template-columns: 16ch 1fr 142px; column-gap: 12px; align-items: center; height: calc(46 * var(--u)); padding: 0 14px; background: var(--mine); border-radius: 5px; transition: background .4s; } .login .says { grid-column: 3; text-align: right; font-family: var(--sans); color: var(--soft); }
.login + .login { margin-top: calc(4 * var(--u)); } .login + .apart { margin-top: calc(16 * var(--u)); } .empty { background: color-mix(in srgb, var(--mine) 45%, transparent); } .empty .says { color: var(--ink); } .before .empty { background: var(--mine); }
.left { height: 8px; border-radius: 2px; background: var(--line); } .left i { display: block; height: 100%; border-radius: 2px; background: var(--mid); }
.before .was { display: none; }

@container (min-width: 1200px) {
  .fig figure, .fig code { font-size: 14px; line-height: 21px; } .login { grid-template-columns: 16ch 1fr 152px; }
  .row .with { position: absolute; top: 6px; left: calc(12px + 26ch); }
}
@container (max-width: 1000px) { .fig { padding-top: 64px; } .panes .title em { display: none; } }
@container (max-width: 860px) {
  .screens { grid-template-columns: 5fr 6fr; gap: 12px; } .row, .ask, .usage { padding-inline: 10px; } .panes .title span { max-width: 14ch; }
  .logins { grid-template-columns: 30cqi 1fr 56cqi; }
}
/* On a phone, one Rex window holds all five, and the drawing of the logins gets two lines a row. */
@container (max-width: 680px) {
  .fig { padding-top: 46px; } .fig h2 { font-size: 22px; } .fig h2 + p { margin-top: 6px; } .fig figure { margin-top: 18px; }
  .screens { display: block; background: var(--rex); border: 1px solid var(--line); border-radius: 14px; } .rex { background: none; border: 0; } .rex + .rex .bar, .row .with, .type { display: none; } .bar { height: 34px; }
  .list { padding: 6px 0 2px; } .row { padding-block: 5px; }
  .panes .pane, .agents .pane { padding: 0 6px; } .pane .title { padding: 7px 3px; } .panes .title i { margin-right: 8px; } .panes .client { padding: 7px 8px; } .panes .says { margin: 0; } .panes .did { min-height: 32px; padding: 7px 4px; } .panes { grid-auto-rows: auto; }
  .logins { grid-template-columns: 37.5cqi 1fr 52cqi; row-gap: 8px; } .pool { display: contents; } .all { box-sizing: content-box; padding: 8px; background: var(--blue); border-radius: 12px; } .pool .did { grid-column: 1 / -1; padding: 8px 12px; background: var(--blue); border-radius: 12px; }
  .agents .title { padding: 5px 6px; line-height: 17px; } .agents .client { margin-bottom: 6px; padding: 2px 6px; }
  .login { grid-template-columns: 1fr; align-content: center; padding: 0 10px 3px; line-height: 17px; overflow: hidden; position: relative; } .login .says { grid-column: 1; text-align: left; font-size: 12px; } .left { position: absolute; inset: auto 0 0; height: 4px; border-radius: 0; } .left i { border-radius: 0; }
}
@container (max-width: 480px) { .uses span { display: none; } }
@container (max-width: 340px) { .fig .logins, .panes, .panes code { font-size: 12px; } .fig p span { display: inline; } .panes .client { padding-inline: 6px; } }
@container (max-width: 318px) {
  .fig { padding-top: 38px; } .vapor { font-size: 12px; } .panes { grid-template-columns: 1fr; } .panes .title { min-height: 0; padding: 5px 3px; } .panes .title span { max-width: none; } .panes .did { min-height: 0; padding: 5px 4px; }
  .logins { grid-template-columns: 38cqi 1fr 50cqi; } .agents .pane { padding: 0 4px; } .agents .title { padding-inline: 2px; } .agents .client { padding-inline: 4px; } .all { padding: 8px 5px; } .login { padding-inline: 8px; } .lines { width: calc(100% + 5px); }
}
`;

// Runs once, when the drawing comes into view: the first login empties, and its line moves to the next one.
// The page holds the state after it, for everybody without scripts or with reduced motion.
const move = `<script type="module">
const figure = document.querySelector('.logins'), row = figure.querySelector('.empty'), says = row.querySelector('.says'), bar = row.querySelector('i'), line = figure.querySelector('.goes');
if (figure.getBoundingClientRect().top > innerHeight && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const end = says.textContent, y1 = ${from(0)}, ease = (t) => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  const draw = (left, y) => { bar.style.width = left + '%'; says.textContent = left ? left + '% left' : end; line.setAttribute('d', \`M0 \${y1}C50 \${y1} 50 \${y} 100 \${y}\`); };
  figure.classList.add('before');
  draw(14, 23);
  const seen = new IntersectionObserver(([{ isIntersecting }]) => {
    if (!isIntersecting) return;
    seen.disconnect();
    let began;
    const step = (now) => {
      const t = now - (began ??= now);
      figure.classList.toggle('before', t < 1900);
      draw(Math.round(14 * (1 - ease((t - 600) / 1000))), 23 + 50 * ease((t - 1900) / 700));
      if (t < 2600) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, { threshold: .8 });
  seen.observe(figure);
}
</script>`;

export const figures = `${symbol}
<section class="fig fig1">
<h2>One screen for you, a Rex pane for each agent</h2>
<p>Vapor runs in Rex, a terminal, around each agent. Claude Code stays Claude Code.</p>
${screens}
</section>
<section class="fig fig2">
<h2>All your subscriptions work as one</h2>
<p>At a limit, work goes on with the next login: same conversation, same model, same effort. <span>If none has room, another client takes over.</span></p>
${logins}
</section>
${move}`;
