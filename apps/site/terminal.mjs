// Turns captures of Vapor's screen into HTML. A capture is what the program printed: rows of text with
// color codes, as `cat` shows them. Colors become classes, and the text stays text.
// Renew both themes together with terminal/capture.mjs.
import { escape } from './layout.mjs';
import { cells } from './terminal/capture.mjs';

/** The terminal's own colors, light and dark. The `.screen` rule in styles.css has the same ones. */
const INK = ['#1c1c1e', '#e6e6e6'], PAPER = ['#ffffff', '#141414'];

/** The runs of a capture that share a style, in order. */
function* runs(capture, theme) {
  const hex = (parts) => '#' + parts.map((n) => n.toString(16).padStart(2, '0')).join('');
  let ink = INK[theme], paper = PAPER[theme], swap = false, bold = false;
  for (const [, codes, other, text] of capture.matchAll(/\x1b\[([\d;]*)m|(\x1b)|([^\x1b]+)/g)) {
    if (other) throw new Error('The capture has a code that isn’t a color, such as one that moves the cursor');
    if (text) { yield swap ? { text, ink: paper, paper: ink, bold } : { text, ink, paper, bold }; continue; }
    const n = (codes || '0').split(';').map(Number);
    while (n.length) {
      const code = n.shift();
      if (code === 0) [ink, paper, swap, bold] = [INK[theme], PAPER[theme], false, false];
      else if (code === 1) bold = true;
      else if (code === 7) swap = true;
      else if (code === 38 && n[0] === 2) ink = hex(n.splice(0, 4).slice(1));
      else if (code === 48 && n[0] === 2) paper = hex(n.splice(0, 4).slice(1));
      else throw new Error(`The capture has the color code ${code}. Use 24-bit colors`);
    }
  }
}

// One node per row, with real line breaks for Find and copy. A color run can span
// several lines, so split it before adding markup. Only letters in the captured
// prompt get a typing effect. Its following cell is Vapor’s own cursor.
export function terminals(screens) {
  const names = new Map();
  const html = screens.map(({ captures, focus, prompt }) => {
    const [light, dark] = captures.map((capture, theme) => [...runs(capture, theme)]);
    if (light.length !== dark.length) throw new Error('Different numbers of runs between themes');
    // In the 100-column view, the preview starts after 54 cells and a two-cell gap.
    // Count cells before escaping any characters or inserting the color spans.
    const split = focus.some(([, , pane]) => pane) ? 56 : Infinity;
    const lines = [['', '']];
    let column = 0;
    light.forEach(({ text, ink, paper, bold }, i) => {
      if (text !== dark[i].text || bold !== dark[i].bold) throw new Error('Different text or weight between themes');
      const rules = [];
      if (bold) rules.push('font-weight:700');
      if (text.trim() && ink + dark[i].ink !== INK.join('')) rules.push(`color:light-dark(${ink},${dark[i].ink})`);
      if (paper + dark[i].paper !== PAPER.join('')) {
        // Fill the line box so adjacent rows of a selection meet.
        rules.push(`background:light-dark(${paper},${dark[i].paper})`, 'display:inline-block;vertical-align:top;height:1lh');
      }
      const css = rules.join(';');
      if (css && !names.has(css)) names.set(css, `t${names.size}`);
      // The generated class is always t followed by digits. Omit quotes on these frequent runs.
      const paint = part => css && part ? `<span class=${names.get(css)}>${escape(part)}</span>` : escape(part);
      text.split('\n').forEach((chunk, line) => {
        if (line) {
          lines.push(['', '']);
          column = 0;
        }
        if (!chunk) return;
        const cut = Math.max(0, split - column);
        const letters = cells(chunk);
        lines.at(-1)[0] += paint(letters.slice(0, cut).join(''));
        lines.at(-1)[1] += paint(letters.slice(cut).join(''));
        column += letters.length;
      });
    });
    if (!lines.at(-1).join('')) lines.pop();
    if (prompt) {
      const phrase = escape(prompt);
      if (!lines[1][0].includes(phrase)) throw new Error('Missing prompt on the second row');
      lines[1][0] = lines[1][0].replace(phrase, `<span class="entry">${phrase}</span>`);
    }
    return lines.map(([left, right], i) => {
      function highlight(part, side) {
        const lit = focus.some(([first, last, pane]) => i + 1 >= first && i + 1 <= last && (!pane || pane === side));
        return lit && part ? `<span class="lit">${part}</span>` : part;
      }
      right = right.trimEnd();
      return `<span>${highlight(right ? left : left.trimEnd(), 'left')}${highlight(right, 'right')}</span>`;
    }).join('\n');
  });
  return { html, css: [...names].map(([css, name]) => `.${name}{${css}}`).join('') };
}
