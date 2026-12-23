// Figure 2: a day along the logins. A lane is a login, its band is what is left, and a line is an agent that uses it.
import { mark, named, sessions } from './work.mjs';

const START = 8, NOW = 17;
const at = (hour) => Math.round((hour - START) / (NOW - START) * 1e4) / 100;
const [upload, keys, search, notes] = sessions;
const OUT = 13, RESET = 12.25; // when Claude personal is used up, and when Vapor claims a reset for Codex team

// `left` is made up: the share that was left at an hour of the day. It falls while an agent runs.
const logins = [
  { name: 'Claude personal', says: ['Used up', ', resets Thu'], left: [[8, 56], [8.5, 56], [OUT, 0]], hue: 'claude', about: 'Resets first, so used first',
    lines: [{ ...upload, from: 8.5, to: OUT, lead: true, gone: true }] },
  { name: 'Claude work', says: ['62%', ' left'], left: [[8, 94], [9.5, 94], [OUT, 82], [NOW, 62]], hue: 'claude',
    lines: [{ state: 'works', from: OUT, to: NOW, lane: -1, lead: true, on: true }, { ...search, from: 9.5, to: NOW, lane: 1 }] },
  { name: 'Codex team', says: ['59%', ' left'], left: [[8, 36], [9, 36], [RESET, 0], [RESET, 100], [14.5, 59], [NOW, 59]], hue: 'codex',
    lines: [{ ...keys, from: 9, to: 14.5 }], reset: RESET },
  { name: 'Codex personal', says: ['88%', ' left'], left: [[8, 88], [NOW, 88]], hue: 'codex', lines: [] },
  { name: 'Antigravity', says: ['87%', ' left'], left: [[8, 100], [12, 100], [15.4, 87], [NOW, 87]], hue: 'antigravity',
    lines: [{ ...notes, from: 12, to: 15.4 }] },
  { name: 'OpenCode', says: ['', 'Bills per use, no limit'], lines: [] },
];

const band = (left) => {
  const edge = (side) => left.map(([hour, share]) => `${at(hour) * 10} ${50 + side * share / 2}`);
  return `<svg class="band" viewBox="0 0 1000 100" preserveAspectRatio="none"><path d="M${edge(-1).join('L')}L${edge(1).reverse().join('L')}Z"/></svg>`;
};
const until = (hour) => hour < NOW ? `${at(hour)}%` : 'calc(100% - 10px)'; // who still works keeps its dot inside the lane
const line = ({ title, state, word, from, to, lane = 0, lead, gone, on }) => `<i class="line${lead ? ' lead' : ''}${on ? ' on-it' : ''}" style="--x: ${at(from)}%; --to: ${until(to)}; --lane: ${lane}"></i>
${title ? `<span class="tag${lead ? ' lead' : ''}${from < 10 ? ' early' : ''}" style="--x: ${at(from)}%">${title}</span>` : ''}
${gone ? `<i class="hop" style="--x: ${at(to)}%"></i><span class="same" style="--x: ${at(to)}%">Same conversation<b>, model, and level</b></span>` : `<span class="end" style="--x: ${until(to)}; --lane: ${lane}">${mark(state)}${to < NOW ? word : ''}</span>`}`;

export const day = `<figure class="day" role="img" aria-label="Over a day, four agents share six logins: when Claude personal is used up, its agent goes on with Claude work in the same conversation, with the same model and level, Codex team gets a free reset, and each login shows what is left">
<div class="hours">${named('Vapor')}<div class="clock"><span>8am</span><span style="--x: ${at(12)}%">noon</span><span style="--x: 100%">5pm</span></div></div>
${logins.map((one) => `<div class="login${one.lines.length ? '' : ' idle'}"${one.hue ? ` style="--hue: var(--${one.hue})"` : ''}><div class="called">${one.name}${one.about ? `<span>${one.about}</span>` : ''}</div>
<div class="track">${one.left ? `<div class="run">${band(one.left)}
${one.lines.map(line).join('\n')}${one.reset ? `<span class="tag deed" style="--x: ${at(one.reset)}%">Free reset claimed</span>` : ''}</div>` : ''}</div>
<div class="says"><b>${one.says[0]}</b>${one.says[1]}</div></div>`).join('\n')}
</figure>`;

export const dayStyles = `
.day { --full: 46px; --row: 74px; --lanes: 6px; margin: 0; padding: 16px 20px 14px; border-radius: 14px; background: var(--tint); font-size: 14px; line-height: 20px; }
.hours, .login { display: grid; grid-template-columns: 170px minmax(0, 1fr) 160px; } .hours { align-items: baseline; }
.clock { position: relative; height: 20px; font-size: 13px; color: var(--soft); } .clock span { position: absolute; left: var(--x, 0); transform: translateX(-50%); } .clock span:first-child { transform: none; } .clock span:last-child { transform: translateX(-100%); }
.login { height: var(--row); align-items: end; } .login.idle { --row: 56px; }
.called, .says { align-content: center; height: var(--full); font-size: 15px; } .called span { display: block; font-size: 13px; color: var(--soft); } .says { padding-left: 18px; color: var(--soft); white-space: nowrap; } .says b { color: var(--ink); }
.track { position: relative; height: var(--full); border-radius: 5px; background: var(--own); } .track:has(.hop) { z-index: 1; } .track:empty { background: linear-gradient(var(--soft), var(--soft)) center / 100% 1px no-repeat; opacity: .4; } .run { position: absolute; inset: 0; }
.band { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 5px; overflow: hidden; fill: color-mix(in srgb, var(--hue) 28%, transparent); }
.line { position: absolute; left: var(--x); right: calc(100% - var(--to)); top: calc(50% - 1px + var(--lane) * var(--lanes)); height: 2px; border-radius: 2px; background: var(--hue); } .line.lead { top: calc(50% - 2px + var(--lane) * var(--lanes)); height: 4px; } .line.on-it { left: calc(var(--x) + 24px); }
.tag { position: absolute; left: var(--x); bottom: calc(100% + 2px); font: 13px/20px var(--mono); letter-spacing: -.02em; white-space: nowrap; } .tag.lead { font-weight: 700; } .tag.deed { font: 14px/20px var(--sans); letter-spacing: 0; }
.same { position: absolute; left: calc(var(--x) + 28px); right: 6px; top: 0; height: 100%; align-content: center; text-wrap: balance; } .same b { font-weight: inherit; }
.end { position: absolute; left: var(--x); top: calc(50% - 10px + var(--lane) * var(--lanes)); display: flex; align-items: center; gap: 9px; height: 20px; margin-left: -4.5px; font-size: 14px; white-space: nowrap; } .end .works, .end .done { color: var(--hue); } .end .done { background: var(--own); }
.hop { position: absolute; left: var(--x); top: calc(50% - 2px); width: 28px; height: calc(var(--row) - var(--lanes) + 4px); }
.hop::before, .hop::after { content: ''; position: absolute; box-sizing: border-box; height: calc(50% + .5px); width: 16px; border: solid var(--hue); } .hop::before { left: -3px; width: 19px; top: 0; border-width: 4px 4px 0 0; border-top-right-radius: 12px; } .hop::after { right: 0; bottom: 0; border-width: 0 0 4px 4px; border-bottom-left-radius: 12px; }`;

export const daySmaller = `
@container (max-width: 1179px) {
  .day { --full: 42px; --row: 66px; padding: 14px 16px 10px; } .login.idle { --row: 46px; } .hours, .login { grid-template-columns: 128px minmax(0, 1fr) 154px; } .called span { max-width: 100px; line-height: 17px; } .says { padding-left: 14px; }
}
@container (max-width: 860px) {
  .day { padding: 12px 14px 8px; } .tag.deed { left: max(var(--x), 11.1% + 184px); } .hours, .login { grid-template-columns: 120px minmax(0, 1fr) 100px; } .says { padding-left: 12px; white-space: normal; line-height: 18px; } .same { font-size: 13px; line-height: 17px; }
}
@container (max-width: 620px) {
  .day { --full: 32px; --row: 82px; --lanes: 5px; padding: 10px 10px 6px; border-radius: 10px; } .hours { display: block; position: relative; } .clock { position: absolute; inset: 2px 0 0; font-size: 12px; } .clock span:first-child { display: none; }
  .login { grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: 20px var(--full); row-gap: 20px; align-content: end; } .login.idle { --row: 58px; row-gap: 1px; } .login:last-child { --row: 32px; grid-template-rows: 20px; } .login:last-child .track { display: none; }
  .called, .says { height: 20px; padding: 0; font-size: 14px; line-height: 20px; white-space: nowrap; } .says { grid-column: 2; grid-row: 1; } .track { grid-column: 1 / -1; grid-row: 2; } .called span { display: none; }
  .tag, .tag.deed { left: min(var(--x), 100% - 168px); font-size: 12.5px; } .tag.early { left: 0; } .tag.deed { left: max(var(--x), 176px); } .same { left: calc(var(--x) + 23px); right: 3px; font-size: 12px; line-height: 14px; } .end { gap: 7px; font-size: 13px; }
}
@container (max-width: 310px) { .day { padding-inline: 8px; } .same b { display: none; } .tag { font-size: 12px; letter-spacing: -.06em; } .tag.deed { left: 158px; letter-spacing: -.02em; } }`;

/** The day passes once, when the figure comes into view. Until somebody scrolls, and without scripts, it is over. */
export const dayMoves = `
@media screen { .waits .run { clip-path: inset(-60px 100% -90px -6px); } .waits .says { opacity: 0; } }
.plays .run { animation: passes 2.4s ease-in-out both; } .plays .says { animation: tells .4s 2.1s both; }
@keyframes passes { from { clip-path: inset(-60px 100% -90px -6px); } to { clip-path: inset(-60px -8px -90px -6px); } }
@keyframes tells { from { opacity: 0; } }`;
export const dayScript = `<script type="module">
const day = document.querySelector('.day');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) addEventListener('scroll', () => {
  if (day.getBoundingClientRect().top < innerHeight) return;
  day.classList.add('waits');
  new IntersectionObserver(([row], watch) => {
    if (row.isIntersecting) { watch.disconnect(); day.classList.replace('waits', 'plays'); }
  }).observe(day.children[4]);
}, { once: true, passive: true });
</script>`;
