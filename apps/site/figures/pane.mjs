// Figure 1: one agent in its pane with Vapor around it, three more, and the screen that lists all four.
import { mark, named, sessions } from './work.mjs';

const [first, ...others] = sessions;
const login = (one) => `<span class="on" style="--hue: var(--${one.hue})">${one.login}</span>`;
const ran = (command, got) => `<div class="did"><b>Bash</b>(${command})</div><div class="got">${got}</div>`;

// What Claude Code shows, and what Vapor does at that line.
const steps = [
  ['<div class="ask">&gt; Fix the upload test, then run all tests.</div>'],
  [ran('npm test upload', '1 failed, 41 passed'), 'Allows routine requests'],
  [ran('rm <span class="whole">-r fixtures</span>', '214 files deleted'), 'Asks you about the rest'],
  ['<div class="did">The upload test passes.</div>', '', 'extra'],
  ['<div class="ask"><span class="whole">&gt; Vapor follow-up:</span> <span class="whole">run all tests.</span></div>', 'Continues unfinished work'],
  [ran('npm test', 'Running…')],
];
const does = (words = '', more = '') => `<div class="does ${more}">${words}</div>`;

export const pane = `<figure class="rex" role="img" aria-label="In a window of the Rex terminal, four agents run in panes of their own with Vapor around each, and Vapor’s screen beside them lists the same four and shows that one needs you">
<div class="bar"><i></i><i></i><i></i><span>Rex</span></div>
<div class="panes">
<div class="pane main">
<div class="title">${mark(first.state)}<b>${first.title}</b></div>${named('Vapor', true)}
<div class="sum">The retry started before the lock was released.</div>${does('Writes the title and summary')}
<div class="client first"><b>${first.client}</b> ${first.model}</div>${does()}
${steps.map(([line, words, more = ''], i) => `<div class="client ${i === steps.length - 1 ? 'last' : more}">${line}</div>${does(words, more)}`).join('\n')}
<div class="foot-of">${login(first)}</div>${does('<span class="whole">Switches logins</span> at a limit')}
</div>
${others.map((one) => `<div class="pane more"><div class="title">${mark(one.state)}<b>${one.title}</b></div><div class="client"><b>${one.client}</b> <span>${one.model}</span><div class="doing">${one.doing}</div></div>${login(one)}</div>`).join('\n')}
<div class="pane all">${named('Vapor’s screen')}
<div class="prompt">Add a dark mode</div><div class="enter">Enter <span class="whole">starts an agent</span> <span class="whole">in a new pane</span></div>
<div class="need"><div class="row">${mark('asks')}<b>${others[0].title}</b></div><div class="wants">Run rotate-keys.sh</div><div class="answers"><span>Allow once</span><span>Reject</span><span>Later</span></div></div>
<div class="list">${sessions.map((one) => `<div class="row">${mark(one.state)}<b>${one.title}</b><span>${one.word}</span></div>`).join('')}</div>
<div class="mission"><div class="row"><b>Mission: ship version 2.4</b></div><div class="wants">Its manager started two agents.</div></div>
<div class="pace">Usage lasts until it resets, Thu 3pm</div></div>
</div></figure>`;

export const paneStyles = `
.rex { margin: 0; border: 1px solid var(--line); border-radius: 14px; font-size: 14px; line-height: 21px; text-wrap: balance; }
.bar { display: flex; align-items: center; gap: 7px; height: 40px; padding: 0 18px; font-size: 13px; color: var(--soft); }
.bar i { width: 10px; height: 10px; border-radius: 50%; background: var(--line); } .bar span { margin-left: 8px; }
.panes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) 380px; gap: 10px; padding: 0 10px 10px; }
.pane { padding: 14px 16px; border-radius: 8px; background: var(--tint); }
.main { grid-column: span 3; display: grid; grid-template-columns: minmax(0, 1fr) 232px; padding: 18px 20px; } .all { grid-column: 4; grid-row: 1 / span 2; display: flex; flex-direction: column; padding: 18px 20px 14px; } .all > * { margin-top: auto; } .all > .name-of { margin: 0; }
.title { display: flex; align-items: baseline; gap: 9px; font: 700 14px/21px var(--mono); letter-spacing: -.02em; } .title b { font-weight: inherit; } .main .title { font-size: 18px; line-height: 27px; }
.main .name-of { align-self: start; padding-left: 20px; } .whole { white-space: nowrap; }
.sum { margin: 0 0 14px 18px; color: var(--soft); } .does { margin-bottom: -20px; padding: 5px 0 5px 20px; } .sum + .does { padding: 0 0 0 20px; }
.client { padding: 5px 18px; font: 14px/21px var(--mono); letter-spacing: -.01em; color: light-dark(#1c1c1e, #e6e6e6); background: var(--own); } .client.first { padding-top: 12px; border-radius: 6px 6px 0 0; } .client.last { padding-bottom: 14px; border-radius: 0 0 6px 6px; }
.ask { margin: 0 -8px; padding: 3px 8px; border-radius: 4px; background: light-dark(#f0f0ef, #232323); }
.did { position: relative; padding-left: 17px; } .did::before { content: ''; position: absolute; left: 0; top: 7px; width: 7px; height: 7px; border-radius: 50%; background: currentcolor; }
.got { position: relative; padding-left: 34px; color: var(--soft); } .got::before { content: ''; position: absolute; left: 20px; top: 1px; width: 7px; height: 10px; border: solid currentcolor; border-width: 0 0 1px 1px; opacity: .7; }
.on { display: flex; align-items: center; gap: 8px; color: var(--soft); } .on::before { content: ''; width: 10px; height: 3px; border-radius: 2px; background: var(--hue); }
.foot-of { padding-top: 14px; } .foot-of + .does { margin: 0; padding: 14px 0 0 20px; } .foot-of .on { color: var(--ink); }
.more { display: flex; flex-direction: column; } .more .client { margin: 10px 0; padding: 8px 8px 8px 18px; border-radius: 5px; font-size: 13px; line-height: 20px; } .doing { color: var(--soft); } .more .on { margin-top: auto; font-size: 13px; }
.all > .prompt { position: relative; margin: 35px 0 0; padding: 9px 12px 9px 18px; border-radius: 5px; font: 14px/21px var(--mono); letter-spacing: -.01em; background: var(--own); } .prompt::before { content: ''; position: absolute; left: 8px; top: 11px; width: 3px; height: 17px; background: var(--mark); } .all > .enter { margin: 6px 0 0 18px; font-size: 13px; line-height: 18px; color: var(--soft); }
.row { display: flex; align-items: center; gap: 9px; font: 14px/21px var(--mono); letter-spacing: -.02em; } .row b { font-weight: 400; } .row span { margin-left: auto; white-space: nowrap; font: 13px/21px var(--sans); letter-spacing: 0; color: var(--soft); }
.need .row b { font-weight: 700; } .wants { margin-left: 18px; color: var(--soft); } .need .wants { font: 13px/21px var(--mono); letter-spacing: -.02em; }
.answers { display: flex; gap: 6px; margin: 8px 0 0 18px; font: 13px/20px var(--mono); } .answers span { padding: 2px 9px; border-radius: 5px; white-space: nowrap; } .answers span:first-child { color: var(--paper); background: var(--ink); }
.list { display: grid; gap: 7px; } .mission .row, .pace { padding-left: 18px; } .pace { color: var(--soft); }`;

/** The same picture with less room: the notes take two lines, and on a phone Vapor's screen keeps its list only. */
export const paneSmaller = `
@container (max-width: 1179px) {
  .bar { height: 36px; } .panes { grid-template-columns: repeat(3, minmax(0, 1fr)) 290px; } .main { grid-template-columns: minmax(0, 1fr) 204px; padding: 14px 10px 14px 20px; } .sum { margin-bottom: 11px; } .does { padding-block: 4px; }
  .client { padding-block: 4px; } .client.first { padding-top: 10px; } .client.last { padding-bottom: 12px; } .extra { display: none; } .foot-of, .foot-of + .does { padding-top: 12px; }
  .more { padding: 12px 13px; } .more .client { margin: 8px 0; padding-block: 6px; }
  .all { padding: 14px 16px 12px; } .all > .prompt { margin-top: 32px; } .list .row { font-size: 13px; letter-spacing: -.03em; }
}
@container (max-width: 860px) {
  .panes { grid-template-columns: repeat(3, minmax(0, 1fr)) 244px; } .main { grid-template-columns: minmax(0, 1fr) 128px; padding: 12px 14px; } .main .name-of, .does, .sum + .does, .foot-of + .does { padding-left: 14px; } .main .title, .name-of { font-size: 16px; line-height: 25px; } .logo { height: 17px; }
  .sum { margin-bottom: 11px; } .does { font-size: 13px; line-height: 18px; } .client { padding: 4px 11px; font-size: 13px; line-height: 20px; letter-spacing: -.03em; } .client.first { padding-top: 9px; } .client.last { padding-bottom: 11px; } .ask { margin: 0 -5px; padding: 3px 5px; }
  .foot-of, .foot-of + .does { padding-top: 11px; } .more { padding: 11px 13px; } .more .title { flex-direction: column; gap: 6px; font-size: 13px; line-height: 18px; letter-spacing: -.03em; } .more .client { margin: 9px -3px; padding: 5px 7px; font-size: 12.5px; line-height: 18px; } .doing { display: none; }
  .all { padding: 12px 15px 11px; } .all > .prompt { padding-block: 7px; } .mission .wants, .pace { font-size: 13px; line-height: 19px; } .prompt::before { top: 9px; } .prompt, .row { font-size: 13px; } .row { letter-spacing: -.03em; } .list { gap: 5px; } .list .row span { display: none; } .answers { gap: 0; margin-left: 9px; font-size: 12.5px; letter-spacing: -.03em; }
}
@container (max-width: 760px) { .more .client span { display: none; } .more .title { letter-spacing: -.05em; } }
@container (max-width: 620px) {
  .bar { height: 32px; padding: 0 12px; } .bar i { width: 8px; height: 8px; } .bar span { margin-left: 4px; }
  .panes { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; padding: 0 7px 7px; } .pane { border-radius: 7px; }
  .main { grid-template-columns: minmax(0, 1fr) 112px; padding: 10px 10px 11px; } .main .title, .name-of { font-size: 15px; line-height: 22px; letter-spacing: -.04em; gap: 7px; } .main .name-of, .does, .sum + .does, .foot-of + .does { padding-left: 11px; } .logo { height: 15px; }
  .sum { margin: 0 0 9px; font-size: 13px; line-height: 17px; } .does { padding-top: 4px; font-size: 12.5px; line-height: 16px; }
  .client { padding: 4px 9px; font-size: 12.5px; line-height: 19px; letter-spacing: -.045em; } .client.first { padding-top: 7px; } .client.last { padding-bottom: 8px; } .did { padding-left: 13px; } .did::before { width: 6px; height: 6px; } .got { padding-left: 27px; } .got::before { left: 15px; }
  .foot-of, .foot-of + .does { padding-top: 9px; }
  .more { padding: 9px 8px; } .more .title { font-size: 12.5px; line-height: 17px; letter-spacing: -.05em; margin-bottom: 8px; } .more .client { margin: auto -2px 0; padding: 4px 6px; font-size: 12px; letter-spacing: -.05em; } .more .on { display: none; }
  .all { grid-column: 1 / -1; grid-row: auto; padding: 10px 12px 12px; } .all > .list { gap: 3px; margin-top: 6px; } .row { font-size: 13.5px; } .list .row span { display: block; } .all > :not(.name-of, .list) { display: none; }
}
@container (max-width: 339px) {
  .main { grid-template-columns: minmax(0, 1fr) 103px; } .main .name-of, .does, .sum + .does, .foot-of + .does { padding-left: 10px; } .does, .client, .more .title { font-size: 12px; } .client { letter-spacing: -.05em; } .more { padding-inline: 6px; } .more .title { letter-spacing: -.065em; }
}
@container (max-width: 310px) {
  .more .title { text-wrap: wrap; } .more .client { margin-inline: -4px; padding: 4px 1px; text-align: center; letter-spacing: -.08em; } .list .row { gap: 7px; font-size: 12.5px; letter-spacing: -.05em; } .row span { font-size: 12px; }
}`;
