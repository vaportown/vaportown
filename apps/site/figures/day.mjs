// Figure 2: a day along the logins. A band is what is left of a login. A line is an agent that uses it.
import { mark, sessions } from './work.mjs';

const START = 8, NOW = 17;
const at = (hour) => Math.round((hour - START) / (NOW - START) * 1e4) / 100;
const [upload, keys, search, notes] = sessions;
const OUT = 13.5, RESET = 12.75; // when Claude personal is used up, and when Vapor claims a reset for Codex team

// `left` is made up: the share of the login that was left at an hour of the day.
const logins = [
  { name: 'Claude personal', says: ['Used up', ', resets Thu'], left: [[8, 56], [OUT, 0]], hue: 'claude', about: 'Resets first, so used first',
    lines: [{ ...upload, from: 8.5, to: OUT, lead: true, gone: true }] },
  { name: 'Claude work', says: ['62%', ' left'], left: [[8, 94], [9.5, 92], [OUT, 80], [17, 62]], hue: 'claude',
    lines: [{ title: 'Same conversation, model, and level', state: 'works', from: OUT, to: NOW, lane: -1, lead: true, on: true }, { ...search, from: 9.5, to: NOW, lane: 1 }] },
  { name: 'Codex team', says: ['59%', ' left'], left: [[8, 36], [RESET, 0], [RESET, 100], [14.5, 59], [NOW, 59]], hue: 'codex',
    lines: [{ ...keys, from: 9, to: 14.5 }], reset: RESET },
  { name: 'Codex personal', says: ['88%', ' left'], left: [[8, 88], [17, 88]], hue: 'codex', lines: [] },
  { name: 'Antigravity', says: ['87%', ' left'], left: [[8, 100], [12, 100], [15.4, 87], [17, 87]], hue: 'antigravity',
    lines: [{ ...notes, from: 12, to: 15.4 }] },
  { name: 'OpenCode', says: ['', 'Bills per use, no limit'], lines: [] },
];

const band = (left) => {
  const edge = (side) => left.map(([hour, share]) => `${at(hour) * 10} ${50 + side * share / 2}`);
  return `<svg class="band" viewBox="0 0 1000 100" preserveAspectRatio="none"><path d="M${edge(-1).join('L')}L${edge(1).reverse().join('L')}Z"/></svg>`;
};
const line = ({ title, state, word, from, to, lane = 0, lead, gone, on }) => `<i class="line${lead ? ' lead' : ''}${on ? ' on-it' : ''}" style="--x: ${at(from)}%; --to: ${at(to)}%; --lane: ${lane}"></i>
<span class="tag${on ? ' on-it says-so' : lead ? ' lead' : ''}${from < 10 ? ' early' : ''}" style="--x: ${at(from)}%">${title}</span>
${gone ? `<i class="hop" style="--x: ${at(to)}%"></i>` : `<span class="end" style="--x: ${at(to)}%; --lane: ${lane}">${mark(state)}${to < NOW ? word : ''}</span>`}`;

export const day = `<figure class="day" role="img" aria-label="Over a day, four agents use six logins: Claude personal is used up in the afternoon, and its agent goes on with Claude work, which has 62% left at the end, in the same conversation, with the same model and level">
<div class="hours"><span>8am</span><span style="--x: ${at(12)}%">noon</span><span style="--x: 100%">5pm</span></div>
${logins.map((one) => `<div class="login${one.lines.length ? '' : ' idle'}"${one.hue ? ` style="--hue: var(--${one.hue})"` : ''}><div class="called">${one.name}${one.about ? `<span>${one.about}</span>` : ''}</div>
<div class="track">${one.left ? band(one.left) : ''}${one.left?.at(-1)[1] ? '' : `<i class="none" style="--x: ${one.left ? at(one.left.at(-1)[0]) : 0}%"></i>`}
${one.lines.map(line).join('\n')}${one.reset ? `<span class="tag says-so reset" style="--x: ${at(one.reset)}%">Free reset claimed</span>` : ''}</div>
<div class="says"><b>${one.says[0]}</b>${one.says[1]}</div></div>`).join('\n')}
</figure>`;

export const dayStyles = `
.day { --full: 46px; --row: 76px; --lanes: 6px; margin: 0; font-size: 14px; line-height: 20px; }
.hours, .login { display: grid; grid-template-columns: 186px minmax(0, 1fr) 176px; }
.hours { position: relative; display: block; height: 20px; margin: 0 176px 0 186px; font-size: 13px; color: var(--soft); } .hours span { position: absolute; left: var(--x, 0); transform: translateX(-50%); } .hours span:first-child { transform: none; } .hours span:last-child { transform: translateX(-100%); }
.login { height: var(--row); align-items: end; } .login.idle { --row: 58px; }
.called, .says { align-content: center; height: var(--full); font-size: 15px; } .called span { display: block; font-size: 13px; color: var(--soft); } .says { padding-left: 20px; color: var(--soft); white-space: nowrap; } .says b { color: var(--ink); }
.track { position: relative; height: var(--full); } .track:has(.hop) { z-index: 1; } .band { position: absolute; inset: 0; width: 100%; height: 100%; fill: color-mix(in srgb, var(--hue) 22%, transparent); }
.none { position: absolute; left: var(--x); right: 0; top: 50%; border-top: 1px solid var(--line); }
.line { position: absolute; left: var(--x); right: calc(100% - var(--to)); top: calc(50% - 1px + var(--lane) * var(--lanes)); height: 2px; border-radius: 2px; background: var(--hue); } .line.lead { top: calc(50% - 2px + var(--lane) * var(--lanes)); height: 4px; } .line.on-it { left: calc(var(--x) + 24px); }
.tag { position: absolute; left: var(--x); bottom: calc(100% + 2px); font: 13px/20px var(--mono); letter-spacing: -.02em; white-space: nowrap; } .tag.lead { font-weight: 700; } .tag.on-it { left: calc(var(--x) + 27px); } .tag.says-so { font: 14px/20px var(--sans); letter-spacing: 0; }
.end { position: absolute; left: var(--x); top: calc(50% - 10px + var(--lane) * var(--lanes)); display: flex; align-items: center; gap: 9px; height: 20px; margin-left: -4.5px; font-size: 14px; white-space: nowrap; } .end .works, .end .done { color: var(--hue); } .end .done { background: var(--paper); }
.hop { position: absolute; left: var(--x); top: calc(50% - 2px); width: 28px; height: calc(var(--row) - var(--lanes) + 4px); }
.hop::before, .hop::after { content: ''; position: absolute; box-sizing: border-box; height: calc(50% + .5px); width: 16px; border: solid var(--hue); } .hop::before { left: -3px; width: 19px; top: 0; border-width: 4px 4px 0 0; border-top-right-radius: 12px; } .hop::after { right: 0; bottom: 0; border-width: 0 0 4px 4px; border-bottom-left-radius: 12px; }`;

export const daySmaller = `
@container (max-width: 1129px) {
  .hours, .login { grid-template-columns: 140px minmax(0, 1fr) 162px; } .hours { margin: 0 162px 0 140px; } .called span { max-width: 100px; line-height: 17px; }
}
@container (max-width: 860px) {
  .day { --full: 42px; --row: 69px; } .login.idle { --row: 48px; } .hours, .login { grid-template-columns: 124px minmax(0, 1fr) 112px; } .hours { margin: 0 112px 0 124px; } .says { padding-left: 14px; white-space: normal; line-height: 18px; }
}
@container (max-width: 620px) {
  .day { --full: 32px; --row: 82px; --lanes: 5px; } .hours { height: 16px; margin: 0; font-size: 12px; line-height: 16px; }
  .login { grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: 20px var(--full); row-gap: 20px; align-content: end; } .login.idle { --row: 58px; row-gap: 1px; }
  .called, .says { height: 20px; padding: 0; font-size: 14px; line-height: 20px; white-space: nowrap; } .says { grid-column: 2; grid-row: 1; } .track { grid-column: 1 / -1; grid-row: 2; } .called span { display: none; }
  .tag { left: min(var(--x), 100% - 168px); font-size: 12.5px; } .tag.early { left: 0; } .tag.says-so { font-size: 12.5px; } .tag.reset { left: max(var(--x), 178px); }
  .tag.on-it { left: min(var(--x) + 8px, 100% - 112px); right: 0; bottom: calc(50% + var(--row) + 5px); line-height: 16px; white-space: normal; }
  .end { gap: 7px; font-size: 13px; }
}`;

/** The day passes once, when the figure comes into view. Until somebody scrolls, and without scripts, it is over. */
export const dayMoves = `
.waits .track { clip-path: inset(-130px 100% -130px -6px); } .waits .says { opacity: 0; }
.plays .track { animation: passes 2.4s ease-in-out both; } .plays .says { animation: tells .4s 2.1s both; }
@keyframes passes { from { clip-path: inset(-130px 100% -130px -6px); } to { clip-path: inset(-130px -8px -130px -6px); } }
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
