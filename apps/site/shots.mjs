// Takes pictures of built pages. Run: node apps/site/shots.mjs / /docs
// Each page at 390 and 1280 pixels wide, light and dark, plus one with reduced motion. Written to shots/.
import { chromium } from 'playwright-core';
import { mkdir, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const cache = join(homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright');
const kept = (await readdir(cache)).filter((n) => n.startsWith('chromium_headless_shell-')).sort().at(-1);
const inside = (await readdir(join(cache, kept))).find((n) => n.startsWith('chrome-headless-shell'));
const browser = await chromium.launch({ executablePath: join(cache, kept, inside, 'chrome-headless-shell') });
const site = await serve(); const out = join(import.meta.dirname, 'shots'); await mkdir(out, { recursive: true });
const looks = { 'wide-light': [1280, 'light'], 'wide-dark': [1280, 'dark'], 'phone-light': [390, 'light'], 'phone-dark': [390, 'dark'], still: [1280, 'light', 'reduce'] };
async function shot(path, name, [width, colorScheme, reducedMotion]) {
  const page = await browser.newPage({ viewport: { width, height: 860 }, colorScheme, reducedMotion, deviceScaleFactor: width < 500 ? 2 : 1 });
  page.on('pageerror', (e) => console.error(`${path} ${name}: ${e.message}`));
  await page.goto(site.url + path, { waitUntil: 'load' }); await page.waitForTimeout(600);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 0) console.error(`${path} ${name}: ${over} pixels wider than the window`);
  const file = join(out, `${path === '/' ? 'home' : path.slice(1).replaceAll('/', '-')}-${name}.png`);
  await page.screenshot({ path: file, fullPage: true }); console.log(file); await page.close();
}
const paths = process.argv.slice(2).length ? process.argv.slice(2) : ['/'];
for (const path of paths) await Promise.all(Object.entries(looks).map(([name, look]) => shot(path, name, look)));
await browser.close(); site.stop();
