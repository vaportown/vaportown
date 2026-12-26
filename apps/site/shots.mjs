// Takes pictures of built pages, in shots/. Run: node apps/site/shots.mjs / /docs
// Name looks to get only those: node apps/site/shots.mjs / phone-dark large
// Make the picture for shared links and check the page it opens: node apps/site/shots.mjs card
import { chromium } from 'playwright-core';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pinnedChromiumLaunchOptions } from '../../scripts/buildlog-browser.cjs';
import { serve } from './serve.mjs';

const LOOKS = {
  still: { width: 1280, reducedMotion: 'reduce' },
  plain: { width: 1280, javaScriptEnabled: false },
};
for (const [name, width] of Object.entries({ small: 320, narrow: 360, phone: 390, plus: 430, tablet: 768, laptop: 1280, large: 1728 })) {
  LOOKS[name] = { width }; LOOKS[`${name}-dark`] = { width, colorScheme: 'dark' };
}
// Crop the real request to its left pane, ending just below the four answers.
// This keeps the type large enough to read when the card is shared in chat.
const CARD = `
.page { width: 1072px; }
.head { height: 104px; }
.brand { font-size: 28px; gap: 14px; }
.brand svg { height: 34px; }
nav, .tour, .mac-tools, .pair, .open .get, .open .sub, .caption, .step:not(#request), .summary, .foot { display: none; }
.open .two { display: block; }
.open { margin-top: -104px; padding: 110px 0 32px; }
.open h1 { font-size: 68px; margin: 0; }
#request { display: block; }
#request .scene { padding: 0; background: none; }
#request .panel { border: 1px solid var(--line); box-shadow: none; }
.bar { height: 40px; font-size: 18px; padding: 0 32px; border-bottom: 1px solid var(--line); }
#request .screen:not(.small) {
  font-size: 31px; line-height: 34px; width: 54ch; height: 7lh;
  overflow: clip; margin: 12px auto; padding: 0; border: 0; border-radius: 0;
}`;

const cache = join(homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright');
const kept = (await readdir(cache)).filter((n) => n.startsWith('chromium_headless_shell-')).sort().at(-1);
const inside = (await readdir(join(cache, kept))).find((n) => n.startsWith('chrome-headless-shell'));
const browser = await chromium.launch({ ...pinnedChromiumLaunchOptions(), executablePath: join(cache, kept, inside, 'chrome-headless-shell') });
console.log(kept, browser.version());
const site = await serve(); const out = join(import.meta.dirname, 'shots'); await mkdir(out, { recursive: true });

async function shot(path, name, { width, ...look }) {
  const page = await browser.newPage({ viewport: { width, height: 860 }, deviceScaleFactor: width < 500 ? 2 : 1, ...look });
  page.on('pageerror', (e) => console.error(`${path} ${name}: ${e.message}`));
  await page.goto(site.url + path, { waitUntil: 'load' }); await page.waitForTimeout(1500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 0) console.error(`${path} ${name}: ${over} pixels wider than the window`);
  const file = join(out, `${path === '/' ? 'home' : path.slice(1).replaceAll('/', '-')}-${name}.png`);
  await page.screenshot({ path: file, fullPage: true }); console.log(file); await page.close();
}

// A full-page picture shows a sticky window only once. Check the shared
// request in the viewport, and the complete page with and without scripts.
async function storyPreviews() {
  const report = [];
  for (const name of ['small', 'narrow-dark', 'phone', 'plus-dark', 'tablet', 'large-dark', 'plain', 'still']) {
    const { width, ...look } = LOOKS[name];
    const page = await browser.newPage({ viewport: { width, height: 844 }, ...look });
    await page.goto(site.url);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#request').evaluate(step => step.scrollIntoView({ block: 'center' }));
    const pinned = width >= 1180 && !look.reducedMotion && look.javaScriptEnabled !== false;
    if (pinned) {
      await page.waitForFunction(() => {
        const request = document.querySelector('#request .screen:not(.small)');
        return document.querySelector('.stage .screen:not(.small)')?.isEqualNode(request);
      }, null, { timeout: 3000 });
    }
    const result = await page.evaluate(() => {
      const visible = selector => [...document.querySelectorAll(selector)].filter(el => el.clientWidth);
      const screens = visible('.stage .screen, .step .window > div:not([hidden]) .screen');
      const overflow = [document.documentElement, ...screens, ...visible('.get code, .layers code, h1')];
      const targets = visible('.brand, nav a, .get button');
      return {
        width: innerWidth,
        overflow: Math.max(...overflow.map(el => el.scrollWidth - el.clientWidth)),
        font: Math.min(...screens.map(el => parseFloat(getComputedStyle(el).fontSize))),
        target: Math.min(...targets.flatMap(el => [el.offsetWidth, el.offsetHeight])),
        screens: screens.length,
        steps: document.querySelectorAll('.step').length,
        request: screens.some(el => el.textContent.includes('Allow once') &&
          el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().bottom <= innerHeight),
      };
    });
    const expected = pinned ? 1 : result.steps;
    const ok = !result.overflow && result.font >= 12.5 && result.target >= 44 && result.screens === expected && result.request;
    report.push({ name, ok, ...result });
    await page.screenshot({ path: join(out, `story-${name}.png`), fullPage: expected !== 1 });
    await page.close();
  }
  console.table(report);
  await writeFile(join(out, 'story.json'), JSON.stringify(report, null, 2));
  return report.every(row => row.ok);
}

async function card() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  await page.goto(site.url, { waitUntil: 'load' });
  await page.addStyleTag({ content: CARD });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  const frame = await page.locator('#request .window').boundingBox();
  const title = await page.locator('.open h1').boundingBox();
  if (!title || title.y < 0 || !frame || title.y + title.height > frame.y || frame.y + frame.height > 630 ||
      await page.locator('.tour').isVisible()) throw new Error('The share card needs the title and request without navigation');
  const file = join(import.meta.dirname, 'public/og/vapor.jpg');
  await page.screenshot({ path: file, quality: 90 }); console.log(file);
}

const args = process.argv.slice(2);
const paths = args.filter((a) => a.startsWith('/')), looks = args.filter((a) => LOOKS[a]);
if (args.includes('card') || args.includes('story')) {
  if (args.includes('card')) await card();
  if (!await storyPreviews()) {
    console.error('Check the story previews in', out);
    if (args.includes('story')) process.exitCode = 1;
  }
} else {
  for (const path of paths.length ? paths : ['/']) {
    for (const name of looks.length ? looks : ['phone', 'phone-dark', 'laptop', 'laptop-dark']) await shot(path, name, LOOKS[name]);
  }
}
await browser.close(); site.stop();
