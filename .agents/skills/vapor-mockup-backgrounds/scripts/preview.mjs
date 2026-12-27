// Run from the site checkout so an installed copy uses the project's browser and fonts.
import { mkdir, mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const require = createRequire(resolve('package.json'));
const { chromium } = require('playwright-core');
const sharp = require('sharp');
const { pinnedChromiumLaunchOptions } = require('./scripts/buildlog-browser.cjs');
const { serve } = await import(require.resolve('./apps/site/serve.mjs'));
const scale = 2;

// Compare the window fill and its surroundings, including cast shadows. Skip the
// rounded corners and sample inside the phone display, beyond the metal bezel.
async function contrast(png, outer, inner) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const linear = Array.from({ length: 256 }, (_, i) => {
    const c = i / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  function luminance(x, y) {
    const col = Math.floor(x * scale), row = Math.floor(y * scale);
    if (col < 0 || col >= info.width || row < 0 || row >= info.height) {
      throw new Error('The preview needs 6 CSS pixels of artwork outside each window.');
    }
    const i = (row * info.width + col) * info.channels;
    return .2126 * linear[data[i]] + .7152 * linear[data[i + 1]] + .0722 * linear[data[i + 2]];
  }
  const median = sample => {
    const values = Array.from({ length: 81 }, (_, i) => {
      const [a, b] = sample(.1 + i / 100);
      return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    });
    return values.sort((a, b) => a - b)[40].toFixed(2);
  };
  const across = f => inner.left + f * inner.width;
  const down = f => inner.top + f * inner.height;
  return {
    top: median(f => [luminance(across(f), outer.top - 6), luminance(across(f), inner.top + 4)]),
    right: median(f => [luminance(outer.right + 6, down(f)), luminance(inner.right - 4, down(f))]),
    bottom: median(f => [luminance(across(f), outer.bottom + 6), luminance(across(f), inner.bottom - 4)]),
    left: median(f => [luminance(outer.left - 6, down(f)), luminance(inner.left + 4, down(f))]),
  };
}

async function capture(page, selector, label, ...frames) {
  const stage = page.locator(selector);
  const boxes = await stage.evaluate(async (el, frames) => {
    const image = new Image();
    const url = getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
    if (!url) throw new Error('The preview has no background image.');
    image.src = url;
    await image.decode();
    await document.fonts.ready;
    const bounds = el.getBoundingClientRect();
    const box = child => {
      const { x, y, width, height } = child.getBoundingClientRect();
      return new DOMRect(x - bounds.x, y - bounds.y, width, height).toJSON();
    };
    return frames.map(frame => {
      const panel = el.querySelector(frame);
      return [box(panel), box(panel.querySelector('.phone-display') ?? panel)];
    });
  }, frames);
  const png = await stage.screenshot({ path: join(out, label + '.png'), animations: 'disabled' });
  for (const [i, [outer, inner]] of boxes.entries()) {
    rows.push({ label, frame: frames[i], ...await contrast(png, outer, inner) });
  }
}

await mkdir('apps/site/shots', { recursive: true });
const out = await mkdtemp('apps/site/shots/prints-');
const rows = [];
const site = await serve();
try {
  const browser = await chromium.launch(pinnedChromiumLaunchOptions());
  try {
    for (const width of [390, 1440]) for (const colorScheme of ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width, height: 940 }, deviceScaleFactor: scale, colorScheme, reducedMotion: 'reduce',
      });
      const key = `${width}-${colorScheme}-`;
      await page.goto(site.url + '/#request');
      const visible = width === 390 ? ['.phone'] : ['.phone', '.desktop'];
      await capture(page, '.devices', key + 'rex', ...visible);
      await capture(page, '#request .scene', key + 'window', '.panel');
      await page.locator('#menu-view').check();
      await capture(page, '#request .scene', key + 'menu', '.panel');
      await page.goto(site.url + '/browser');
      await capture(page, '.handoff .vapor-stage', key + 'browser', '.vb-window');
      await page.goto(site.url + '/blog');
      await capture(page, '.cover', key + 'blog', '.pane');
      await page.close();
    }
    console.table(rows);
    console.log(out);
  } finally {
    await browser.close();
  }
} finally {
  site.stop();
}
