// spec[ref ui.design.site-and-app]
// Render the same OpenMono glyphs on build hosts with different system fonts.
import { join } from 'node:path';
import sharp from 'sharp';
import faces from '../../web/music/musicbox/type.json' with { type: 'json' };
import { MARK } from '../layout.mjs';

const [regular, bold] = faces;
const background = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<defs>
  <linearGradient id="sky" x2="0.34" y2="1"><stop stop-color="#183551"/><stop offset=".5" stop-color="#6683a9"/><stop offset="1" stop-color="#c6999f"/></linearGradient>
  <radialGradient id="sun" cx="0.13" cy="1.14" r="0.85"><stop stop-color="#ffdc97"/><stop offset=".48" stop-color="#fb8054"/><stop offset="1" stop-color="#fc8054" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1200" height="630" fill="#f3f2ee"/>
<rect x="779" y="38" width="383" height="554" rx="32" fill="url(#sky)"/>
<rect x="779" y="38" width="383" height="554" rx="32" fill="url(#sun)"/>
<path transform="translate(796 140) scale(3.5)" fill="#fff" d="${MARK}"/>
<path d="M62 530h48" stroke="#f65c23" stroke-width="5"/>
</svg>`);

// Try whole words at each break. Prefer a large title and avoid a short last line.
function wrap(title) {
  let best;
  function fit(rest, lines) {
    if (!rest.length) {
      const lengths = lines.map(line => line.length);
      const longest = Math.max(...lengths);
      const size = Math.min(68, Math.floor(660 * bold.size / (longest * bold.glyphs.A[6])));
      const score = size - (longest - Math.min(...lengths)) * 1.5 - lines.length;
      if (!best || score > best.score) best = { lines, size, score };
      return;
    }
    if (lines.length === 4) return;
    for (let i = 1; i <= rest.length; i++) {
      const line = rest.slice(0, i).join(' ');
      if (line.length > 25) break;
      fit(rest.slice(i), [...lines, line]);
    }
  }
  fit(title.split(' '), []);
  if (!best) throw new Error('Title too long for the sharing image: ' + title);
  return best;
}

export async function cards(out, pages) {
  const atlas = await sharp(join(import.meta.dirname, '../../web/music/musicbox/type.png'))
    .linear([0, 0, 0, 1], [23, 22, 20, 0]).raw().toBuffer({ resolveWithObject: true });
  async function row(value, left, y, size, face = regular) {
    const advance = face.glyphs.A[6];
    const width = value.length * advance + 4;
    const height = Math.ceil(face.size * 1.3);
    const pixels = Buffer.alloc(width * height * 4);
    for (const [index, char] of Array.from(value).entries()) {
      const glyph = face.glyphs[char];
      if (!glyph) throw new Error('Missing blog image glyph: ' + char);
      const [x, y, w, h, offset, ascent] = glyph;
      for (let i = 0; i < h; i++) {
        const start = ((y + i) * atlas.info.width + x) * 4;
        const dest = (face.size - ascent + i) * width + index * advance + 2 - offset;
        atlas.data.copy(pixels, dest * 4, start, start + w * 4);
      }
    }
    const input = await sharp(pixels, { raw: { width, height, channels: 4 } })
      .resize(Math.round(width * size / face.size)).png().toBuffer();
    return { input, left, top: y - size };
  }
  for (const page of pages) {
    const brand = await row(page.brand ?? 'Vapor Blog', 60, 110, 38, bold);
    const { lines, size } = wrap(page.title === 'Blog' ? 'Engineering essays from Vapor' : page.title);
    const first = 316 + size * .3 - (lines.length - 1) * size * .58;
    const title = await Promise.all(lines.map((line, i) => row(line, 58, Math.round(first + i * size * 1.16), size, bold)));
    const label = await row(page.topic || 'vapor.town/blog', 132, 540, 30);
    await sharp(background).composite([brand, ...title, label]).jpeg({ quality: 91 }).toFile(join(out, page.image));
  }
}
