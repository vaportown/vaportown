// The picture on the home page: your screen, your agents, and your logins, one above the other.
//
// Each session has a column, and its line runs from the screen through its pane to the login that it uses. The first
// login is used up, so the first line is the only one that bends. On a phone the layers are three steps, and the lines
// run from left to right. Everything on the pale tint is Vapor. The white boxes are what you know already.

const SESSIONS = [
  { title: 'Fix the upload test', state: 'working', hue: 'claude', client: 'Claude Code', model: 'Opus', lines: ['● Edit(upload.ts)', '● Bash(npm test)'], act: 'kept it going' },
  { title: 'Speed up the search page', state: 'working', hue: 'claude', client: 'Claude Code', model: 'Opus', lines: ['● Edit(search.ts)', '● Bash(npm test)'], act: 'allowed the test' },
  { title: 'Rotate the signing keys', state: 'needs you', hue: 'codex', client: 'Codex', model: 'Astra', lines: ['Run this command?', '$ rotate-keys.sh'], act: 'asks you first' },
  { title: 'Write the release notes', state: 'done', hue: 'antigravity', client: 'Antigravity', model: 'Neon', lines: ['Wrote notes.md:', 'nine fixes.'], act: 'summed it up' },
];
const LOGINS = [
  ['claude', 'Claude personal', 0, 'Used up until Thu'], ['claude', 'Claude work', 62, '62% left'],
  ['codex', 'Codex team', 59, '59% left'], ['codex', 'Codex personal', 88, '88% left'],
  ['antigravity', 'Antigravity', 87, '87% left'], ['opencode', 'OpenCode', 0, 'Billed per use'],
];

const kind = ({ hue, state }) => `${hue} ${state.replace(' ', '-')}`;
const dots = '<div class="dots"><i></i><i></i><i></i><b>Rex</b> terminal</div>';
const tile = (one) => `<div class="tile ${kind(one)}"><i class="mark"></i><b>${one.title}</b><span>${one.state}</span>${one.state === 'needs you' ? '<em>Allow once</em> <em>Reject</em>' : ''}</div>`;
const pane = (one) => `<div class="pane ${kind(one)}"><i class="mark"></i><b class="name">${one.title}</b><code><b>${one.client}</b> <span>${one.model}</span><br>${one.lines.join('<br>')}</code><div class="act"><b>Vapor</b> ${one.act}</div></div>`;
const line = ({ title, hue }, i) => `<div class="who w${i + 1}">${title}</div><div class="line l${i + 1} ${hue}">${i ? '' : '<i class="old"></i><i class="turn"></i><i class="on"></i><span>Same conversation, same model</span>'}</div>`;
const login = ([hue, name, left, said], i) => `<div class="login g${i + 1} ${hue}"><i style="width:${left}%"></i><b>${name}</b><span>${said}</span></div>`;

export const layers = `<figure class="layers">
<figcaption class="unseen">In the Rex terminal, Vapor’s screen lists four sessions, and each is an agent in its own pane with Vapor around it: two of Claude Code, one of Codex that needs an answer, and one of Antigravity. Below are six logins. Claude personal is used up, so its session goes on with Claude work.</figcaption>
<div class="say s1"><h3>You get one screen</h3><p>Start an agent from the prompt, answer the one that waits, and see when your usage runs out.</p></div>
<div class="rex r1" aria-hidden="true">${dots}<div class="home"><div class="ask"><b>Add a dark theme to the docs</b><i></i>\nClaude  Opus  high</div><div class="usage"><b>Vapor</b>\nDepleted Sat 10pm, resets Sun 5am</div><div class="four">${SESSIONS.map(tile).join('')}</div></div></div>
<div class="say s2"><h3>Each agent gets a pane</h3><p>Claude Code stays Claude Code. Vapor allows routine requests, continues unfinished work, and writes titles and summaries. You can turn each off.</p></div>
<div class="rex r2" aria-hidden="true">${dots}<div class="four">${SESSIONS.map(pane).join('')}</div></div>
<div class="say s3"><h3>Your subscriptions work as one</h3><p>When one runs out, its agent goes on with the next. If all your Claude logins are empty, Codex or Antigravity takes over.</p></div>
<div class="pool" aria-hidden="true">${SESSIONS.map(line).join('')}${LOGINS.map(login).join('')}<div class="act"><b>Vapor</b> uses the login that resets first, claims free resets, and moves on at a limit.</div></div>
</figure>`;

export const styles = `
.layers { --vapor: light-dark(#dde7e8, #22302f); --box: light-dark(#ffffff, #141414); --red: light-dark(#bd292b, #e98384); --ask: light-dark(#fae7e4, #382324);
  --claude: light-dark(#b8732c, #d9a266); --codex: light-dark(#4767b8, #8ea9ec); --antigravity: light-dark(#7f5ab5, #b99be4);
  --in: 13px; --gap: 12px; --over: 28px; display: grid; font-size: 13px; line-height: 20px; }
.claude { --hue: var(--claude); } .codex { --hue: var(--codex); } .antigravity { --hue: var(--antigravity); }
.layers b, .layers i, .layers em { font-weight: 400; font-style: normal; }
.say p { margin-top: 5px; font-size: 15px; line-height: 1.55; color: var(--soft); }
.rex { min-width: 0; padding: 0 var(--in) var(--in); border: 1px solid var(--line); border-radius: 12px; background: var(--field); }
.dots { display: flex; align-items: center; height: 36px; color: var(--soft); } .dots i { width: 9px; height: 9px; margin-right: 6px; border-radius: 9px; background: var(--line); } .dots b { margin: 0 .3em 0 5px; color: var(--ink); }
.home, .pane, .pool::before { background: var(--vapor); border-radius: 8px; }
.home, .name, .layers code { font-family: var(--mono); }
.home { display: flex; flex-wrap: wrap; justify-content: space-between; } .ask, .usage { margin: 14px 16px 8px; color: var(--soft); white-space: pre; }
.ask { padding-left: 15px; box-shadow: inset 3px 0 var(--mark); } .ask b { color: var(--ink); } .ask i { display: inline-block; width: .6em; height: 1.3em; margin: -2px 0 -3px 1px; vertical-align: top; background: var(--ink); } .usage { text-align: right; } .usage b, .act b { font: 700 1em var(--sans); color: var(--ink); }
.four { flex: 1 0 100%; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--gap); }
.tile, .pane { position: relative; } .tile { padding: 9px 12px 12px 34px; border-radius: 8px; } .tile b, .tile span { display: block; } .tile span { color: var(--soft); } .tile em + em { margin-left: 1.2em; }
.mark { position: absolute; z-index: 1; left: 16px; top: 15px; width: 8px; height: 8px; border-radius: 8px; background: var(--ink); } .done .mark { background: var(--vapor); border: 1.5px solid var(--ink); } .needs-you .mark { border-radius: 1px; background: var(--red); transform: rotate(45deg); }
.tile.needs-you, .needs-you code { background: var(--ask) !important; } .tile.needs-you span { color: var(--red); }
.tile::after, .pane::before, .line::before { content: ''; position: absolute; left: 19px; width: 2px; background: var(--hue); }
.tile::after { top: 19px; bottom: 0; } .pane::before { top: calc(-1 * var(--over)); height: calc(var(--over) + 19px); }
.pane { padding: 9px 6px 8px; } .name { display: block; padding-left: 28px; }
.layers code { position: relative; display: block; margin: 9px 0 8px; padding: 9px 0 12px 10px; border-radius: 4px; background: var(--box); font-size: inherit; line-height: 22px; } .layers code b { color: color-mix(in srgb, var(--hue) 68%, var(--ink)); } .layers code span { color: var(--soft); }
.act { padding-left: 10px; color: var(--soft); }
.login { position: relative; z-index: 0; padding: 7px 0 7px 16px; line-height: 19px; border-radius: 4px; background: var(--box); overflow: hidden; } .login b, .login span { display: block; } .login span { color: var(--soft); }
.login i { position: absolute; z-index: -1; inset: 0 auto 0 0; background: color-mix(in srgb, var(--hue) 26%, transparent); }
.line { position: relative; z-index: 1; } .line i { position: absolute; border: 0 solid var(--hue); } .line span { position: absolute; color: var(--soft); }

/* Columns: the screen and the panes share one window, and the lines run down. */
@container (min-width: 620px) {
  .r1 { padding-bottom: 0; border-bottom: 0; border-radius: 12px 12px 0 0; } .r2 { padding-top: var(--over); border-top: 0; border-radius: 0 0 12px 12px; } .r2 .dots, .who { display: none; }
  .pool { position: relative; display: grid; grid-template: calc(var(--in) + 82px) auto auto / repeat(4, minmax(0, 1fr)); gap: 8px var(--gap); margin-top: calc(-1 * var(--in)); padding: 0 calc(var(--in) + 1px) var(--in); }
  .pool::before { content: ''; position: absolute; inset: calc(var(--in) + 69px) 0 0; border-radius: 12px; }
  .line { grid-row: 1; margin-bottom: -8px; } .l2 { grid-column: 2; } .l3 { grid-column: 3; } .l4 { grid-column: 4; }
  .line::before { top: 0; bottom: 0; } .l1::before { bottom: auto; height: 34px; }
  .line .old { left: 19px; top: 42px; bottom: 0; border-left: 2px dashed; opacity: .5; }
  .line .turn { left: 19px; top: 20px; width: 50%; height: 24px; border-width: 0 0 2px 2px; border-radius: 0 0 0 9px; }
  .line .on { left: calc(19px + 50%); right: calc(-1 * var(--gap) - 11px); top: 42px; bottom: 0; border-width: 2px 2px 0 0; border-radius: 0 9px 0 0; }
  .line span { left: 34px; top: 47px; }
  .login { grid-row: 2; } .g2 { grid-column: 2; } .g3, .g4 { grid-column: 3; } .g5, .g6 { grid-column: 4; } .g4, .g6 { grid-row: 3; }
  .pool .act { position: relative; grid-row: 3; grid-column: 1 / 3; align-self: center; padding: 0 16px; text-wrap: balance; }
}
@container (min-width: 620px) and (max-width: 939px) {
  .layers { grid-template-columns: repeat(3, 1fr); column-gap: 28px; } .rex, .pool { grid-column: 1 / -1; } .say { grid-row: 4; margin-top: 26px; }
}
@container (min-width: 940px) {
  .layers { grid-template-columns: 220px minmax(0, 1fr); column-gap: 32px; } .say { grid-column: 1; } .rex, .pool { grid-column: 2; } .s1, .r1 { grid-row: 1; } .s2, .r2 { grid-row: 2; } .s3, .pool { grid-row: 3; }
  .s1 { padding-top: 48px; } .s2 { padding-top: calc(var(--over) + 7px); } .s3 { padding-top: 90px; }
}
@container (min-width: 1130px) { .layers { grid-template-columns: 290px minmax(0, 1fr); column-gap: 46px; } }
@container (max-width: 1129px) { .layers { font-size: 12px; } }

/* A phone: three steps. In the last one the lines run from the session on the left to its login on the right. */
@container (max-width: 619px) {
  .say { margin: 36px 0 14px; } .s1 { margin-top: 0; }
  .ask { margin-bottom: 6px; } .usage { order: 1; margin: 8px 16px 13px; text-align: left; } .usage b { display: none; }
  .r1 .four { grid-template-columns: 1fr; gap: 0; } .r2 .four { grid-template-columns: 1fr 1fr; gap: 10px; } .tile::after, .pane::before { display: none; }
  .tile { display: flex; flex-wrap: wrap; gap: 0 12px; padding: 5px 16px 5px 34px; border-radius: 0; } .tile span { margin-left: auto; } .tile .mark { top: 11px; }
  .pool { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 40px minmax(0, 1.32fr); grid-auto-rows: 44px; gap: 6px 0; padding: 10px 10px 10px 0; }
  .pool::before { content: ''; position: absolute; inset: 0 0 0 calc((100% - 50px) / 2.32 + 30px); }
  .who { grid-column: 1; align-self: center; padding-right: 6px; font-family: var(--mono); line-height: 17px; } .line { grid-column: 2; } .login { grid-column: 3; padding: 5px 0 0 12px; line-height: 17px; }
  .w1, .l1, .g1 { grid-row: 1; } .w2, .l2, .g2 { grid-row: 2; } .w3, .l3, .g3 { grid-row: 3; } .g4 { grid-row: 4; } .w4, .l4, .g5 { grid-row: 5; } .g6 { grid-row: 6; }
  .line::before { left: 0; right: 0; top: 21px; width: auto; height: 2px; } .l1::before { right: auto; width: 10px; } .line span { display: none; }
  .line .old { left: 18px; right: 0; top: 21px; border-top: 2px dashed; opacity: .5; }
  .line .turn { left: 0; width: 18px; top: 21px; height: 26px; border-width: 2px 2px 0 0; border-radius: 0 8px 0 0; }
  .line .on { left: 16px; right: 0; top: 47px; height: 14px; border-width: 0 0 2px 2px; border-radius: 0 0 0 8px; }
  .pool .act { position: relative; grid-column: 3; grid-row: 7 / 9; align-self: start; padding: 5px 0 0 12px; line-height: 18px; }
}
`;
