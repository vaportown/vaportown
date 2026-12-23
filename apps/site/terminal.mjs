// Turns captures of Vapor's screen into HTML. A capture is what the program printed: rows of text with
// color codes, as `cat` shows them. Colors become classes, and the text stays text.
//
// terminal/ has a light and a dark capture for each width. Vapor's own picture tool made them, from
// invented work. To renew them, run this in vaportown/vapor, then copy site-<width>.ansi to
// <width>-dark.ansi and site-<width>-light.ansi to <width>-light.ansi:
//
//   cargo run -p vapor-home --example look -- --all <folder>
import { escape } from './layout.mjs';

/** The terminal's own colors, light and dark. The `.screen` rule in styles.css has the same ones. */
const INK = ['#1c1c1e', '#e6e6e6'], PAPER = ['#ffffff', '#141414'];

/** The runs of a capture that share a style, in order. */
function* runs(capture, theme) {
  const hex = (parts) => '#' + parts.map((n) => n.toString(16).padStart(2, '0')).join('');
  let ink = INK[theme], paper = PAPER[theme], swap = false;
  for (const [, codes, other, text] of capture.matchAll(/\x1b\[([\d;]*)m|(\x1b)|([^\x1b]+)/g)) {
    if (other) throw new Error('The capture has a code that isn’t a color, such as one that moves the cursor');
    if (text) { yield swap ? { text, ink: paper, paper: ink } : { text, ink, paper }; continue; }
    const n = (codes || '0').split(';').map(Number);
    while (n.length) {
      const code = n.shift();
      if (code === 0) [ink, paper, swap] = [INK[theme], PAPER[theme], false];
      else if (code === 7) swap = true;
      else if (code === 38 && n[0] === 2) ink = hex(n.splice(0, 4).slice(1));
      else if (code === 48 && n[0] === 2) paper = hex(n.splice(0, 4).slice(1));
      else throw new Error(`The capture has the color code ${code}. Use 24-bit colors`);
    }
  }
}

/**
 * Screens as HTML for inside a `pre`, and one set of classes for all of them. Each screen is a light and a
 * dark capture of the same text. The empty rows at its ends are left out, because the `pre` has a margin.
 */
export function terminals(screens) {
  const names = new Map();
  const html = screens.map((captures) => {
    const [light, dark] = captures.map((capture, theme) => [...runs(capture, theme)]);
    if (light.map((run) => run.text).join('\x1b') !== dark.map((run) => run.text).join('\x1b')) throw new Error('The light and the dark capture don’t show the same screen');
    const rows = light.map(({ text, ink, paper }, i) => {
      const rules = [];
      if (text.trim() && ink + dark[i].ink !== INK.join('')) rules.push(`color:light-dark(${ink},${dark[i].ink})`);
      if (paper + dark[i].paper !== PAPER.join('')) rules.push(`background:light-dark(${paper},${dark[i].paper})`);
      if (!rules.length) return escape(text);
      const css = rules.join(';');
      if (!names.has(css)) names.set(css, `t${names.size}`);
      return `<span class="${names.get(css)}">${escape(text)}</span>`;
    });
    // A browser drops the first line break in a `pre`. This one takes that place.
    return '\n' + rows.join('').replace(/ +$/gm, '').replace(/^\n+|\n+$/g, '');
  });
  return { html, css: [...names].map(([css, name]) => `.${name}{${css}}`).join('') };
}
