// The picture on the home page: your screen, your agents, and your logins, one above the other.
//
// Each agent has a column: its row on the screen, its pane, and the login that it uses. Gray lines join them in the gaps.
// The first login is used up, so one line bends and joins the line to the next login, and only that line has a color. On a
// phone the layers are three steps, and the lines run from left to right. Everything on the pale tint is Vapor, and Vapor is the only bold
// word. The white boxes are what you know.

const AGENTS = [
  { title: 'Fix the upload test', state: 'working', hue: 'claude', client: 'Claude Code', model: 'Opus', lines: ['Two of three pass', '› Fix the third'], act: 'kept it going' },
  { title: 'Speed up the search page', state: 'working', hue: 'claude', client: 'Claude Code', model: 'Opus', lines: ['● Edit(search.ts)', '● Bash(npm test)'], act: 'allowed the test' },
  { title: 'Rotate the signing keys', state: 'needs you', hue: 'codex', client: 'Codex', model: 'Astra', lines: ['Run this command?', '$ rotate-keys.sh'], act: 'leaves secrets to you' },
  { title: 'Write the release notes', state: 'done', hue: 'antigravity', client: 'Antigravity', model: 'Neon', lines: ['Wrote notes.md:', 'nine fixes.'], act: 'wrote the summary' },
];
const LOGINS = [
  ['claude', 'Claude personal', 0, 'Used up until Thu'], ['claude', 'Claude work', 62, '62% left'],
  ['codex', 'Codex team', 59, '59% left'], ['codex', 'Codex personal', 88, '88% left'],
  ['antigravity', 'Antigravity', 87, '87% left'], ['opencode', 'OpenCode', 0, 'Billed per use'],
];

const kind = ({ hue, state }) => `${hue} ${state.replace(' ', '-')}`;
const dots = '<div class="dots"><i></i><i></i><i></i><b>Rex</b> terminal</div>';
const tile = (one) => `<div class="tile ${kind(one)}"><i class="mark"></i><b>${one.title}</b><span>${one.state}</span>${one.state === 'needs you' ? '<em><u>Allow once</u>Reject</em>' : ''}</div>`;
const pane = (one) => `<div class="pane ${kind(one)}"><i class="mark"></i><b class="name">${one.title}</b><code><b>${one.client}</b> <span>${one.model}</span><br>${one.lines.join('<br>')}</code><div class="act"><strong>Vapor</strong> ${one.act}</div></div>`;
const line = ({ title, hue }, i) => `<div class="who w${i + 1}">${title}</div><div class="line l${i + 1} ${hue}">${i ? '' : '<i class="old"></i><i class="turn"></i><i class="on"></i><span>Same conversation, <br>same model</span>'}</div>`;
const login = ([hue, name, left, said], i) => `<div class="login g${i + 1} ${hue}"><i style="--left:${left}%"></i><b>${name}</b><span>${said}</span></div>`;

export const layers = `<figure class="layers">
<figcaption class="unseen">In the Rex terminal, Vapor’s screen lists four agents and says when your logins run out: “Depleted Sat 10pm, resets Mon 1pm”. Each agent works in its own pane with Vapor around it, and uses one of six logins: Claude personal is used up, so its agent goes on with Claude work.</figcaption>
<div class="say s1"><h2>You get one screen</h2><p>Start agents, answer the one that waits, and see how long your usage lasts.</p></div>
<div class="rex r1" aria-hidden="true">${dots}<div class="home"><strong>Vapor</strong><span class="usage">Depleted Sat 10pm<i>, resets Mon 1pm</i></span><div class="ask"><b>Add a dark theme to the docs<i></i></b><span>Claude  Opus  max</span></div><div class="four">${AGENTS.map(tile).join('')}</div></div></div>
<div class="say s2"><h2>Each agent gets a pane</h2><p>Claude Code stays Claude Code. Open its pane whenever you want to work with it yourself.</p></div>
<div class="rex r2" aria-hidden="true">${dots}<div class="four">${AGENTS.map(pane).join('')}</div></div>
<div class="say s3"><h2>Your logins work as one</h2><p>Claude personal is used up, so its agent goes on with Claude work.</p></div>
<div class="pool" aria-hidden="true">${AGENTS.map(line).join('')}${LOGINS.map(login).join('')}<div class="act"><strong>Vapor</strong> uses the login that resets first, and claims a free reset when your plan offers one.</div></div>
</figure>
<script>
if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const pool = document.querySelector('.pool');
  pool.classList.add('before');
  new IntersectionObserver(([foot], watch) => {
    if (foot.isIntersecting) { watch.disconnect(); pool.classList.remove('before'); }
  }, { rootMargin: '0px 0px -40px' }).observe(pool.lastElementChild);
}
</script>`;

export const styles = `
.layers { --vapor: light-dark(#dde7e8, #22302f); --box: light-dark(#ffffff, #141414); --red: light-dark(#bd292b, #e98384); --ask: light-dark(#fae7e4, #382324);
  --claude: light-dark(#b8732c, #d9a266); --codex: light-dark(#4767b8, #8ea9ec); --antigravity: light-dark(#7f5ab5, #b99be4);
  --in: 13px; --gap: 12px; --over: 24px; --turn: 90px; --edge: 16px; --side: 6px; display: grid; font-size: 12px; line-height: 20px; }
.claude { --hue: var(--claude); } .codex { --hue: var(--codex); } .antigravity { --hue: var(--antigravity); }
.layers b, .layers i, .layers em { font-weight: 400; font-style: normal; } .layers strong { font-family: var(--sans); color: var(--ink); }
.layers span, .dots, .ask, .act { color: var(--soft); }
.say h2 { font-size: 16px; line-height: 1.5; letter-spacing: -.02em; } .say p { margin-top: 4px; font-size: 15px; line-height: 1.55; color: var(--soft); }
.rex { min-width: 0; padding: 0 var(--in) var(--in); border: 1px solid var(--line); border-radius: 12px; background: var(--field); }
.dots { display: flex; align-items: center; height: 32px; } .dots i { width: 9px; height: 9px; margin-right: 6px; border-radius: 9px; background: var(--line); } .dots b { margin: 0 .3em 0 5px; color: var(--ink); }
.home, .pane, .pool::before { background: var(--vapor); border-radius: 8px; } .home, .name, .who, .layers code { font-family: var(--mono); }
.home { display: grid; grid-template-columns: 1fr auto; padding-top: 10px; } .home > strong, .usage { padding: 0 var(--edge); }
.ask { grid-column: 1 / -1; display: flex; flex-wrap: wrap; column-gap: 20px; margin: 7px var(--edge); padding-left: 15px; box-shadow: inset 3px 0 var(--mark); white-space: pre; } .ask b { color: var(--ink); }
.ask i { display: inline-block; width: .6em; height: 1.25em; margin-left: 1px; vertical-align: -.28em; background: var(--ink); }
.four { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); column-gap: var(--gap); }
.tile, .pane { position: relative; display: grid; grid-template: subgrid / minmax(0, 1fr); grid-row: span 3; } .tile b, .name, .who { text-wrap: balance; }
.tile { padding: 8px 6px 11px calc(var(--edge) + 18px); border-radius: 8px; } .tile em { display: flex; flex-wrap: wrap; gap: 0 8px; margin: 2px -12px 2px 0; color: var(--soft); } .tile u { padding: 0 7px; border-radius: 4px; text-decoration: none; color: var(--field); background: var(--ink); } .tile.needs-you { background: var(--ask); } .tile.needs-you span { color: var(--red); }
.mark { position: absolute; left: var(--edge); top: 14px; width: 8px; height: 8px; border-radius: 8px; background: var(--ink); } .done .mark { background: var(--vapor); border: 1.5px solid var(--ink); } .needs-you .mark { border-radius: 1px; background: var(--red); transform: rotate(45deg); }
.pane::before, .line::before { content: ''; position: absolute; left: calc(var(--edge) + 3px); width: 2px; background: var(--line); }
.pane::before { top: calc(-1 * var(--over)); height: var(--over); }
.pane { padding: 8px var(--side); } .name { padding-left: calc(var(--edge) + 18px - var(--side)); } .act { padding-left: calc(var(--edge) - var(--side)); text-wrap: balance; }
.layers code { display: block; margin: 8px 0; padding: 8px 0 11px calc(var(--edge) - var(--side)); border-radius: 4px; overflow: hidden; background: var(--box); font-size: inherit; line-height: 21px; white-space: nowrap; }
.layers .needs-you code { background: var(--ask); } .layers code b { color: color-mix(in srgb, var(--hue) 68%, var(--ink)); }
.pool { position: relative; display: grid; align-self: start; } .pool::before { content: ''; position: absolute; } .pool .act { position: relative; }
.login { position: relative; z-index: 0; padding: 7px 0 7px var(--edge); border-radius: 4px; overflow: hidden; background: var(--box); line-height: 19px; } .login b, .login span { display: block; }
.login i { position: absolute; z-index: -1; inset: 0 auto 0 0; width: var(--left); background: color-mix(in srgb, var(--hue) 26%, transparent); }
.line { position: relative; } .line i { position: absolute; border: 0 solid var(--hue); } .line span { position: absolute; line-height: 17px; }
.l1 { z-index: 1; } .l1::before, .l1::after { background: var(--hue); } .l1::after { content: ''; position: absolute; } .turn, .on, .l1::after { clip-path: inset(-3px); }

/* Columns: the screen and the panes share one window, and the lines run down. */
@container (min-width: 700px) {
  .r1 { padding-bottom: 0; border-bottom: 0; border-radius: 12px 12px 0 0; } .r2 { padding-top: var(--over); border-top: 0; border-radius: 0 0 12px 12px; } .r2 .dots, .who { display: none; }
  .pool { grid-template: calc(var(--in) + var(--turn)) auto auto / repeat(4, minmax(0, 1fr)); gap: 8px var(--gap); margin-top: calc(-1 * var(--in)); padding: 0 calc(var(--in) + 1px) var(--in); }
  .pool::before { inset: var(--turn) 0 0; border-radius: 12px; }
  .line { grid-row: 1; margin-bottom: -8px; } .l2 { grid-column: 2; } .l3 { grid-column: 3; } .l4 { grid-column: 4; }
  .line::before { top: 0; bottom: 0; } .l1::before { width: 3px; clip-path: inset(-3px -3px calc(100% - 30px)); }
  .line .old { left: calc(var(--edge) + 3px); top: 42px; bottom: 0; border-left: 2px dashed var(--soft); opacity: .5; }
  .line .turn { left: calc(var(--edge) + 3px); top: 18px; width: 50%; height: 24px; border-width: 0 0 3px 3px; border-radius: 0 0 0 10px; }
  .line .on { left: calc(var(--edge) + 50%); right: calc(-6px - var(--gap) - var(--edge)); top: 39px; height: 14px; border-width: 3px 3px 0 0; border-radius: 0 10px 0 0; }
  .l1::after { right: calc(-6px - var(--gap) - var(--edge)); top: 52px; bottom: 0; width: 3px; }
  .line span { left: calc(var(--edge) + 18px); top: 49px; }
  .login { grid-row: 2; } .g2 { grid-column: 2; } .g3, .g4 { grid-column: 3; } .g5, .g6 { grid-column: 4; } .g4, .g6 { grid-row: 3; }
  .pool .act { grid-row: 3; grid-column: 1 / 3; align-self: center; padding: 0 var(--edge); }
}
@container (min-width: 700px) and (max-width: 939px) {
  .layers { grid-template-columns: repeat(3, 1fr); column-gap: 28px; } .rex, .pool { grid-column: 1 / -1; } .say { grid-row: 4; margin-top: 26px; }
}
@container (min-width: 940px) {
  .layers, .answers { --say: 220px; column-gap: 32px; } .layers { grid-template-columns: var(--say) minmax(0, 1fr); } .say { grid-column: 1; } .rex, .pool { grid-column: 2; } .s1, .r1 { grid-row: 1; } .s2, .r2 { grid-row: 2; } .s3, .pool { grid-row: 3; }
  .s1 { padding-top: 45px; } .s2 { padding-top: calc(var(--over) + 5px); } .s3 { padding-top: calc(var(--turn) + 11px); }
}
@container (min-width: 1216px) { .layers, .answers { --say: 260px; column-gap: 40px; } .layers { --turn: 70px; } .line br { display: none; } }
@container (min-width: 1310px) { .layers, .answers { --say: 290px; column-gap: 46px; } .layers { font-size: 13px; } }

/* A phone: three steps. In the last one the lines run from the agent on the left to its login on the right. */
@container (max-width: 699px) {
  .layers { --in: 9px; --edge: 13px; --side: 4px; }
  .say { margin: 36px 0 14px; } .s1 { margin-top: 0; }
  .home { grid-template-columns: minmax(0, 1fr); } .usage { order: 1; padding: 7px var(--edge) 11px; white-space: pre-wrap; text-wrap: balance; } .ask span { order: -1; }
  .r1 .four { grid-template-columns: 1fr; } .r2 .four { grid-template-columns: 1fr 1fr; column-gap: 8px; } .pane:nth-child(-n+2) { margin-bottom: 8px; } .pane::before { display: none; }
  .tile { grid-row: auto; display: flex; flex-wrap: wrap; justify-content: space-between; padding: 5px var(--edge) 5px calc(var(--edge) + 18px); border-radius: 0; } .tile em { flex: 1 0 100%; } .r1 .tile b { max-width: none; } .tile .mark { top: 11px; }
  .pool { grid-template: repeat(6, 44px) auto / minmax(0, 1fr) 40px minmax(0, 1.32fr); row-gap: 6px; padding: 10px 10px 11px 0; }
  .pool::before { inset: 0 0 0 calc((100% - 50px) / 2.32 + 30px); border-radius: 12px; }
  .who { grid-column: 1; align-self: center; line-height: 17px; } .line { grid-column: 2; } .login { grid-column: 3; padding: 5px 0 0 12px; line-height: 17px; }
  .w1, .l1, .g1 { grid-row: 1; } .w2, .l2, .g2 { grid-row: 2; } .w3, .l3, .g3 { grid-row: 3; } .g4 { grid-row: 4; } .w4, .l4, .g5 { grid-row: 5; } .g6 { grid-row: 6; }
  .line::before { left: 0; right: 0; top: 21px; width: auto; height: 2px; } .l1::before { height: 3px; clip-path: inset(-3px calc(100% - 10px) -3px -3px); } .l1::after, .line span { display: none; }
  .line .old { left: 20px; right: 0; top: 21px; border-top: 2px dashed var(--soft); opacity: .5; }
  .line .turn { left: 0; width: 18px; top: 21px; height: 27px; border-width: 3px 3px 0 0; border-radius: 0 9px 0 0; }
  .line .on { left: 15px; right: 0; top: 46px; height: 28px; border-width: 0 0 3px 3px; border-radius: 0 0 0 9px; }
  .pool .act { grid-column: 3; grid-row: 7; padding: 4px 0 0 12px; line-height: 18px; }
}
/* Below 330 pixels, the reset has no room beside the forecast. */
@container (max-width: 289px) { .usage i { display: none; } }
@container (min-width: 700px) and (max-width: 1215px) { .tile { padding-right: 12px; } }
@container (max-width: 1215px) { .tile b, .who { max-width: 16ch; } .name { max-width: calc(16ch + 28px); } }
@container (max-width: 313px) { .r2 .four { grid-template-columns: 1fr; } .pane:nth-child(3) { margin-bottom: 8px; } .tile span { flex: 1 0 100%; } }

/* The one movement. It starts a moment earlier: the first login has a little left, and its line runs straight down. */
@media screen and (prefers-reduced-motion: no-preference) {
  .g1 *, .l1 *, .l1::before, .l1::after { transition: width .9s .3s ease-in, opacity .3s ease-out, clip-path .3s linear; }
  .g1 span, .old, .l1::before { transition-delay: 1.1s; } .turn { transition-delay: 1.4s; } .on { transition-delay: 1.7s; } .l1::after { transition-delay: 2s; } .l1 span { transition-delay: 2.2s; }
  .before .g1 i { width: 24%; } .before .g1 span, .before .l1 * { opacity: 0; } .before .l1::before { clip-path: inset(-3px); }
  .before .turn, .before .on { clip-path: inset(-3px 100% -3px 0); } .before .l1::after { clip-path: inset(0 -3px 100%); }
}
`;
