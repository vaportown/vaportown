// The made-up work that both figures show: four sessions, and the logins they run on.

/** A client's hue is on its login and its lines. Its name always stands beside them. */
export const hues = '--claude: light-dark(#a06a10, #bd8630); --codex: light-dark(#3f74b4, #5c94d8); --antigravity: light-dark(#8a3f7a, #b85f98);';

// In the order of Vapor's list. `doing` is a line of the client's own text.
export const sessions = [
  { title: 'Fix the upload test', client: 'Claude Code', model: 'Opus', hue: 'claude', login: 'Claude work', state: 'works', word: 'working' },
  { title: 'Rotate the signing keys', client: 'Codex', model: 'Astra', hue: 'codex', login: 'Codex team', state: 'asks', word: 'needs you', doing: 'Run rotate-keys.sh?' },
  { title: 'Speed up the search page', client: 'Claude Code', model: 'Opus', hue: 'claude', login: 'Claude work', state: 'works', word: 'working', doing: 'Timing each query…' },
  { title: 'Write the release notes', client: 'Antigravity', model: 'Neon', hue: 'antigravity', login: 'Antigravity', state: 'done', word: 'done', doing: 'Nine fixes are in.' },
];

/** The marks of Vapor's screen, drawn: a dot works, a red square on its corner needs you, a ring is done. */
export const mark = (state) => `<i class="mark ${state}"></i>`;
export const marks = `
.mark { flex: none; display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: currentcolor; }
.mark.asks { border-radius: 1.5px; background: var(--asks); transform: rotate(45deg); }
.mark.done { background: none; box-shadow: inset 0 0 0 1.75px currentcolor; }`;
