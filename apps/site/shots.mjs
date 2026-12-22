// Takes pictures of built pages, in shots/. Run: node apps/site/shots.mjs / /docs
// Name a look to get only that one: node apps/site/shots.mjs / phone still
// Make the picture for shared links, public/og/vapor.jpg: node apps/site/shots.mjs card
import { chromium } from 'playwright-core';
import { mkdir, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const LOOKS = {
  wide: { width: 1280 }, dark: { width: 1280, colorScheme: 'dark' },
  phone: { width: 390 }, 'phone-dark': { width: 390, colorScheme: 'dark' }, small: { width: 320 },
  still: { width: 1280, reducedMotion: 'reduce' }, plain: { width: 1280, javaScriptEnabled: false },
};
// The card is the top of the home page, without the parts that are too small to read in a chat.
const CARD = `.page { width: 1072px; } .head { height: 104px; } .brand { font-size: 28px; gap: 14px; } .brand svg { height: 34px; } nav, .two { display: none !important; }
.open { margin-top: -104px; padding: 142px 0 0; } .open h1 { font-size: 68px; } .open .screen { margin-top: 44px; }`;

const cache = join(homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright');
const kept = (await readdir(cache)).filter((n) => n.startsWith('chromium_headless_shell-')).sort().at(-1);
const inside = (await readdir(join(cache, kept))).find((n) => n.startsWith('chrome-headless-shell'));
const browser = await chromium.launch({ executablePath: join(cache, kept, inside, 'chrome-headless-shell') });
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

async function card() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  await page.goto(site.url, { waitUntil: 'load' }); await page.addStyleTag({ content: CARD }); await page.waitForTimeout(1500);
  const file = join(import.meta.dirname, 'public/og/vapor.jpg');
  await page.screenshot({ path: file, quality: 90 }); console.log(file);
}

const args = process.argv.slice(2);
const paths = args.filter((a) => a.startsWith('/')), looks = args.filter((a) => LOOKS[a]);
if (args.includes('card')) await card();
else for (const path of paths.length ? paths : ['/']) await Promise.all((looks.length ? looks : Object.keys(LOOKS).slice(0, 5)).map((name) => shot(path, name, LOOKS[name])));
await browser.close(); site.stop();
