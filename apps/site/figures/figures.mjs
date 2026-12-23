// The two figures on the home page. The first shows Vapor's screen beside the agents, the second shows the logins.
//
// One rule holds in both: a neutral frame is Rex, the blue around something is Vapor, and white is yours,
// a client or a login. Monospace is what stands on a screen. The other font is our words.
import { MARK, escape } from '../layout.mjs';

// The same four in the list, in the panes, and at the logins. `did` is what Vapor did there.
const AGENTS = [
  { title: 'Fix the upload test', client: 'Claude Code', model: 'Opus', state: 'working', says: 'Found the race. Testing the fix.', did: 'allowed <code>npm test</code>' },
  { title: 'Rotate the signing keys', client: 'Codex', model: 'Astra', state: 'needs you', asks: './rotate-keys.sh --env staging', did: 'leaves this one to you' },
  { title: 'Speed up the search page', client: 'Claude Code', model: 'Opus', state: 'working', says: 'Search takes 90 ms, down from 400.', did: 'told it to finish the rest' },
  { title: 'Write the release notes', client: 'Antigravity', model: 'Neon', state: 'done', says: 'The notes list nine fixes.', did: 'wrote the title and a summary' },
];

// `at` is the middle of the row in the drawing, which is 332 units high.
const LOGINS = [
  { name: 'Claude personal', of: 'claude', left: 0, says: 'used up, resets Thu', at: 23 },
  { name: 'Claude work', of: 'claude', left: 62, at: 73 },
  { name: 'Codex team', of: 'codex', left: 59, says: '59% left, resets first', at: 135 },
  { name: 'Codex personal', of: 'codex', left: 88, at: 185 },
  { name: 'Antigravity', of: 'agy', left: 87, at: 247 },
  { name: 'OpenCode', of: 'opencode', says: 'no limit, bills per use', at: 309 },
];
const USES = [1, 2, 1, 4]; // the login of each agent, after the switch

const symbol = `<svg class="unseen" aria-hidden="true"><symbol id="vapor" viewBox="22 16 56 68"><path d="${MARK}"/></symbol></svg>`;
const vapor = '<svg><use href="#vapor"/></svg>';
const head = ({ title, state }, word = state === 'needs you') => `<div class="title${state === 'working' ? '' : state === 'done' ? ' done' : ' you'}"><i></i><span>${title}</span>${word ? `<em>${state}</em>` : ''}</div>`;
const runs = ({ client, model }) => `<div class="runs">${client} <span>${model}</span></div>`;
const did = (words) => `<div class="did">${vapor}<span>Vapor ${words}</span></div>`;
const rex = (inside) => `<div class="rex"><div class="bar"><i></i><i></i><i></i>Rex</div>${inside}</div>`;

const row = (agent, i) => `<div class="row a${i}">${head(agent, true)}${runs(agent)}${agent.asks ? `<div class="asks">${agent.asks}</div><div class="answers"><b>Allow once</b><span>Reject</span><span>Later</span><span>Open</span></div>` : ''}</div>`;
const pane = (agent, i) => `<div class="pane a${i}">${head(agent)}<div class="client">${runs(agent)}<code class="says"><i>${agent.client === 'Codex' ? '•' : '●'}</i>${agent.asks ? `Run ${agent.asks}?` : agent.says}</code><code class="type">${agent.client === 'Codex' ? '›' : '&gt;'}</code></div>${did(agent.did)}</div>`;

const screens = `<figure class="screens" role="img" aria-label="${escape('Two Rex windows: Vapor’s screen with a prompt and a list of four agents, and beside it a pane for each of the four, where Vapor wraps Claude Code, Codex, or Antigravity. The one that needs you is marked in both.')}">
${rex(`<div class="vapor"><div class="name">${vapor}Vapor</div>
<div class="ask"><div>Describe the work</div><div><span>Claude</span><span>Opus</span><span>high</span><span>/src/api</span></div></div>
<div class="list">${AGENTS.map(row).join('\n')}</div>
<div class="usage">Depleted Sat 10pm<em>usage</em></div></div>`)}
${rex(`<div class="panes">${AGENTS.map(pane).join('\n')}</div>`)}
</figure>`;

const from = (i) => 332 * (2 * i + 1) / 8;
const line = (y1, y2) => `M0 ${y1}C50 ${y1} 50 ${y2} 100 ${y2}`;
const logins = `<figure class="logins" role="img" aria-label="${escape('The four agents, each joined to one of six subscriptions with what is left of it: Claude personal is used up, so “Fix the upload test” goes on with Claude work.')}">
<div class="agents">${AGENTS.map((agent) => `<div class="pane">${head(agent, false)}<div class="client">${runs(agent)}</div></div>`).join('\n')}</div>
<svg class="lines" viewBox="0 0 100 332" preserveAspectRatio="none"><path class="claude was" d="${line(from(0), 23)}"/>${USES.map((to, i) => `<path class="${LOGINS[to].of}${i ? '' : ' goes'}" d="${line(from(i), LOGINS[to].at)}"/>`).join('')}</svg>
<div class="pool"><div class="all">${LOGINS.map(({ name, of, left, says }) => `<div class="login ${of}${left === 0 ? ' empty' : ''}"><b>${name}</b>${left === undefined ? '' : `<span class="left"><i style="width:${left}%"></i></span>`}<span class="says">${says ?? `${left}% left`}</span></div>`).join('\n')}</div>
${did('uses the one that resets first, claims free resets, and switches at a limit.')}</div>
</figure>`;

export const styles = `
.fig { --rex: light-dark(#fbfaf7, #1d1d1b); --blue: light-dark(#d5e6ef, #12303f); --lit: light-dark(#4f93b3, #5aa6c7); --mine: light-dark(#ffffff, #141414); --red: light-dark(#c02a2b, #ec7576); --claude: light-dark(#b5613c, #dc9271); --codex: light-dark(#3d5fb0, #87a5ee); --agy: light-dark(#8450a6, #bd93d8); padding-top: 88px; font-variant-ligatures: none; }
.fig h2 { font-size: 28px; line-height: 1.25; letter-spacing: -.035em; } .fig h2 + p { max-width: 660px; margin-top: 10px; color: var(--soft); }
.fig figure { margin-top: 28px; }
.fig figure div { min-width: 0; } .fig i, .fig em { font-style: normal; }
.fig figure, .fig code { font: 13px/20px var(--mono); }
.title { display: flex; align-items: baseline; text-wrap: balance; } .title i { flex: none; width: 8px; height: 8px; margin-right: 10px; border-radius: 9px; background: var(--ink); } .title em { margin-left: auto; font-family: var(--sans); color: var(--soft); }
.done i { background: none; box-shadow: inset 0 0 0 1.5px var(--ink); } .you i { border-radius: 1px; background: var(--red); rotate: 45deg; } .you em { color: var(--red); }
.runs span { margin-left: 1ch; color: var(--soft); }
.did { display: flex; align-items: center; gap: 7px; min-height: 36px; padding: 6px 4px; font-family: var(--sans); line-height: 18px; color: var(--soft); } .did svg, .name svg { flex: none; width: 12px; height: 14px; fill: currentcolor; } .fig .did code { line-height: inherit; color: var(--ink); }
.pane { display: flex; flex-direction: column; padding: 0 8px; background: var(--blue); border-radius: 8px; } .pane .title { min-height: 36px; padding: 8px 4px; }
.client { background: var(--mine); border-radius: 5px; }

.screens { display: grid; grid-template-columns: 5fr 8fr; gap: 24px; }
.rex { display: flex; flex-direction: column; background: var(--rex); border: 1px solid var(--line); border-radius: 14px; }
.bar { display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px; font-family: var(--sans); } .bar i { width: 9px; height: 9px; border-radius: 9px; background: light-dark(#cfccc4, #45433e); } .bar i:last-of-type { margin-right: 6px; }
.vapor { flex: 1; display: flex; flex-direction: column; margin: 0 8px 8px; padding: 10px 12px 12px; background: var(--blue); border-radius: 8px; }
.name { display: flex; align-items: center; gap: 7px; }
.ask { margin-top: 8px; padding: 10px 12px; background: var(--mine); border-radius: 5px; } .ask div { display: flex; gap: 2ch; } .ask div + div { margin-top: 4px; padding-left: 11px; } .ask div:first-child { gap: 8px; color: var(--soft); } .ask div:first-child::before { content: ''; width: 3px; background: var(--mark); } .ask span:last-child { margin-left: auto; color: var(--soft); }
.list { flex: 1; display: flex; flex-direction: column; justify-content: space-evenly; padding: 6px 0; }
.row { padding: 6px 12px; border-radius: 5px; } .row > * + * { padding-left: 18px; }
.answers { display: flex; gap: 2ch; margin-top: 4px; color: var(--soft); } .answers b { margin-left: -1ch; padding: 0 1ch; font-weight: 400; color: var(--mine); background: var(--ink); border-radius: 3px; }
.usage { display: flex; justify-content: space-between; padding: 0 12px; } .usage em { font-family: var(--sans); color: var(--soft); }
.panes { flex: 1; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: 1fr; gap: 8px; padding: 0 8px 8px; }
.panes .client { flex: 1; display: flex; flex-direction: column; padding: 10px 12px; } .panes .runs { font-weight: 700; } .panes .runs span { font-weight: 400; } .panes .says { display: flex; margin: 6px 0; } .panes .says i { flex: none; width: 2ch; }
.type { margin: auto -12px -10px; padding: 6px 12px; border-top: 1px solid var(--line); color: var(--soft); }
.row, .panes .pane { transition: box-shadow .15s; }
${[0, 1, 2, 3].map((i) => `.screens:has(.a${i}:hover) .a${i}`).join(', ')} { box-shadow: 0 0 0 2px var(--lit); }

.logins { --u: 1px; display: grid; grid-template-columns: min(300px, 25cqi) 1fr min(660px, 58cqi); }
.agents { display: grid; grid-auto-rows: 1fr; align-items: center; height: calc(332 * var(--u)); margin-top: 8px; } .agents .title { min-height: 0; padding: 6px 4px 5px; } .agents .client { margin-bottom: 6px; padding: 3px 10px; }
.lines { z-index: 1; width: calc(100% + 8px); height: calc(332 * var(--u)); margin-top: 8px; overflow: visible; } .lines path { fill: none; stroke: var(--soft); stroke-width: 2; vector-effect: non-scaling-stroke; } .lines .claude { stroke: var(--claude); } .lines .codex { stroke: var(--codex); } .lines .agy { stroke: var(--agy); } .lines .was { stroke-dasharray: 2 5; opacity: .7; }
.pool { padding: 8px 8px 0; background: var(--blue); border-radius: 12px; } .all { height: calc(332 * var(--u)); }
.login { display: grid; grid-template-columns: 16ch 1fr 142px; column-gap: 12px; align-items: center; height: calc(46 * var(--u)); padding: 0 14px; background: var(--mine); border-radius: 5px; } .login b { font-weight: 400; } .login .says { grid-column: 3; text-align: right; font-family: var(--sans); color: var(--soft); }
.login + .login { margin-top: calc(16 * var(--u)); } .claude + .claude, .codex + .codex { margin-top: calc(4 * var(--u)); }
.left { height: 8px; border-radius: 2px; background: var(--line); } .left i { display: block; height: 100%; border-radius: 2px; background: var(--soft); } .claude .left i { background: var(--claude); } .codex .left i { background: var(--codex); } .agy .left i { background: var(--agy); }
.before .was { display: none; }

@container (min-width: 1130px) { .fig figure, .fig code { font-size: 14px; line-height: 21px; } .login { grid-template-columns: 16ch 1fr 152px; } }
@container (max-width: 860px) {
  .screens { grid-template-columns: 3fr 4fr; gap: 16px; }
  .logins { grid-template-columns: 30cqi 1fr 56cqi; }
}
@container (max-width: 680px) {
  .fig { padding-top: 56px; } .fig h2 { font-size: 22px; } .fig h2 + p { margin-top: 8px; } .fig figure { margin-top: 20px; }
  .screens { grid-template-columns: 1fr; gap: 12px; } .bar { height: 34px; }
  .ask div + div, .row .runs, .type { display: none; } .list { padding: 8px 0 4px; }
  .panes .pane, .agents .pane { padding: 0 6px; } .panes .title em { display: none; } .panes .client { padding: 8px 10px; } .panes .says { margin: 2px 0 0; }
  .logins { --u: 1.05px; grid-template-columns: 37.5cqi 1fr 52cqi; }
  .agents .title { padding: 5px 3px; line-height: 17px; } .agents .title i { margin-right: 7px; } .agents .client { margin-bottom: 5px; padding: 2px 8px; }
  .login { grid-template-columns: 1fr; align-content: center; row-gap: 0; padding: 0 10px; line-height: 17px; overflow: hidden; position: relative; } .login .says { grid-column: 1; text-align: left; font-size: 12px; } .left { position: absolute; inset: auto 0 0; height: 4px; border-radius: 0; } .left i { border-radius: 0; }
}
@container (max-width: 480px) { .runs span { display: none; } }
@container (max-width: 340px) { .logins, .panes { font-size: 12px; } }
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
<h2>One screen, and a Rex pane for each agent</h2>
<p>Vapor runs in Rex, a terminal. You work in its one screen, and it wraps each agent in a pane of its own. Claude Code stays Claude Code.</p>
${screens}
</section>
<section class="fig fig2">
<h2>All your subscriptions work as one</h2>
<p>When one Claude subscription is used up, its work goes on with the next: same conversation, same model, same effort. If none has room, another client takes over.</p>
${logins}
</section>
${move}`;
