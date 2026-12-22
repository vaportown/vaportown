// Turns captures of Vapor's screen into HTML. A capture is what the program printed: rows of text with
// color codes, as `cat` shows them. Colors become classes, and the text stays text.
//
// terminal/80.ansi and terminal/40.ansi were made by hand from the approved drawings, with the colors of
// crates/vapor-home/src/theme.rs. When the screen is finished, replace each one with its own output:
//
//   cargo run -q -p vapor-home --example look -- --state busy --width 80 --color > apps/site/terminal/80.ansi
import { escape } from './layout.mjs';

const hex = (parts) => '#' + parts.map((n) => n.toString(16).padStart(2, '0')).join('');
/** Marks and bars mean nothing when they are read aloud. */
const mute = (text) => escape(text).replace(/[\u2500-\u25ff]{2,}/g, '<span aria-hidden="true">$&</span>');

/** The pieces of a capture that share a style, in order. */
function* pieces(capture) {
  let style = {};
  for (const [, codes, other, text] of capture.matchAll(/\x1b\[([\d;]*)m|(\x1b)|([^\x1b]+)/g)) {
    if (other) throw new Error('The capture has a code that isn’t a color, such as one that moves the cursor');
    if (text) { yield { ...style, text }; continue; }
    const n = (codes || '0').split(';').map(Number);
    while (n.length) {
      const code = n.shift();
      if (code === 0) style = {};
      else if (code === 1) style.bold = true;
      else if (code === 2) style.faint = true;
      else if (code === 7) style.swap = true;
      else if ((code === 38 || code === 48) && n[0] === 2) style[code === 38 ? 'ink' : 'paper'] = hex(n.splice(0, 4).slice(1));
      else throw new Error(`The capture has the color code ${code}. Use 24-bit colors`);
    }
  }
}

/**
 * Captures as HTML for inside a `pre`, and one set of classes for all of them. `ink` and `paper` are the
 * terminal's own colors. Text in those colors needs no class.
 */
export function terminals(captures, { ink, paper }) {
  const names = new Map();
  const html = captures.map((capture) => {
    let out = '\n'; // A browser drops the first line break in a `pre`. This one takes that place.
    for (const { text, bold, faint, swap, ...own } of pieces(capture)) {
      const front = own.ink ?? ink, back = own.paper ?? paper;
      const color = swap ? back : front, fill = swap ? front : back;
      const css = [color !== ink && `color:${color}`, fill !== paper && `background:${fill}`, bold && 'font-weight:700', faint && 'opacity:.6'].filter(Boolean).join(';');
      if (!css || (!text.trim() && fill === paper)) { out += mute(text); continue; }
      if (!names.has(css)) names.set(css, `t${names.size}`);
      out += `<span class="${names.get(css)}"${/[\p{L}\p{N}]/u.test(text) ? '' : ' aria-hidden="true"'}>${escape(text)}</span>`;
    }
    return out.replace(/ +$/gm, '');
  });
  return { html, css: [...names].map(([css, name]) => `.${name}{${css}}`).join('') };
}
