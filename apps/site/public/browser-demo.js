// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The sample has no inputs, credentials, or network requests. A return
// resolves the agent's wait even when the site hasn't finished signing in.
const demo = document.querySelector('.handoff');
const status = demo.querySelector('[role=status]');
const instruction = demo.querySelector('[data-instruction]');
const request = instruction.textContent;
const actions = demo.querySelector('.vb-actions');
const retry = demo.querySelector('[data-next=login]');
const more = demo.querySelector('template');
more.content.querySelectorAll('[data-screen]').forEach(sheet => { sheet.hidden = true; });
more.replaceWith(more.content);
const sheets = [...demo.querySelectorAll('[data-screen]')];
let screen = 'login';

function show(next) {
  const done = next === 'return' || next === 'cancel';
  if (!done) screen = next;
  for (const sheet of sheets) {
    sheet.hidden = sheet.dataset.screen !== screen;
    const button = sheet.querySelector('button');
    if (button) button.hidden = done;
  }
  actions.hidden = done;
  retry.hidden = !done;
  instruction.textContent = done ? (next === 'cancel' ? 'Request cancelled' : 'Returned to agent')
    : screen === 'build' ? 'Thanks. Return this tab so I can check the build.' : request;
  status.textContent = ({
    login: 'Try the demo · Choose Continue to sign in with sample data.',
    verify: 'Demo · Verify the sample code. You don’t need your phone.',
    build: 'Demo · You’re signed in. Choose Return to agent.',
    cancel: 'Demo · You cancelled. The agent didn’t check the build.',
    return: screen === 'build' ? 'Agent · Build #184 is ready on staging.' : 'Agent · I need you to finish signing in before I can check the build.',
  })[next];
  const target = done ? retry : screen === 'build' ? demo.querySelector('[data-next=return]')
    : demo.querySelector('[data-screen]:not([hidden]) button');
  target.focus({ preventScroll: true });
}

retry.hidden = true;
demo.dataset.interactive = '';
status.textContent = 'Try the demo · Choose Continue to sign in with sample data.';
demo.addEventListener('click', event => {
  const action = event.target.closest('[data-next]');
  if (action) show(action.dataset.next);
});
demo.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !actions.hidden) show('cancel');
});
