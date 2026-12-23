// node pictures/pics.mjs <prefix> <path or url>... [--w=390,768] [--theme=light,dark] [--full] [--js=no] [--css=a.css,b.css] [--scale=n] [--motion=reduce] [--wait=ms] [--clip=height]
import { chromium } from 'playwright-core';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { readdirSync, readFileSync } from 'node:fs';
const args = process.argv.slice(2);
const flag = (n, d) => (args.find((a) => a.startsWith(`--${n}=`)) ?? `--${n}=${d}`).split('=').slice(1).join('=');
const [prefix, ...paths] = args.filter((a) => !a.startsWith('--'));
const widths = flag('w', '390,768,1280,1728').split(',').map(Number), themes = flag('theme', 'light,dark').split(',');
const cache = join(homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright');
const kept = readdirSync(cache).filter((n) => n.startsWith('chromium_headless_shell-')).sort().at(-1);
const inside = readdirSync(join(cache, kept)).find((n) => n.startsWith('chrome-headless-shell'));
const off = ['AvoidUnnecessaryBeforeUnloadCheckSync','DestroyProfileOnBrowserClose','HttpsUpgrades','HttpsFirstBalancedModeAutoEnable','LensOverlay','MediaRouter','PaintHolding','ThirdPartyStoragePartitioning','AvoidCorsURLLoaderRestartOnRedirect','TcpPortRandomizationWin','OptimizationHints','NetworkTimeServiceQuerying','AimEnabled','PreconnectToSearch','msForceBrowserSignIn','msEdgeUpdateLaunchServicesPreferredVersion'];
const browser = await chromium.launch({ executablePath: join(cache, kept, inside, 'chrome-headless-shell'), ignoreDefaultArgs: [`--disable-features=${off.join(',')}`], args: ['--mute-audio', `--disable-features=${[...off, 'MacAppCodeSignClone'].join(',')}`] });
console.log(kept, browser.version());
const { serve } = await import('../apps/site/serve.mjs');
const site = await serve();
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
try {
  for (const path of paths) for (const w of widths) for (const theme of themes) {
    const height = w < 500 ? 844 : w < 1000 ? 1024 : w < 1500 ? 800 : 1080;
    const page = await browser.newPage({ viewport: { width: w, height }, deviceScaleFactor: Number(flag('scale', w < 1000 ? 2 : 1)), colorScheme: theme, reducedMotion: flag('motion', 'reduce'), javaScriptEnabled: flag('js', 'yes') === 'yes' });
    page.on('pageerror', (e) => console.log(`PAGE ERROR ${path} ${w}: ${e.message}`));
    await page.goto(path.startsWith('/') ? site.url + path : path, { waitUntil: 'load', timeout: 60000 }); await page.waitForTimeout(Number(flag('wait', 900)));
    const name = path === '/' ? 'home' : path.startsWith('/') ? path.slice(1).replaceAll('/', '-') : new URL(path).hostname.replaceAll('.', '-') + new URL(path).pathname.replaceAll('/', '-').replace(/-$/, '');
    const shot = async (file) => {
      const over = await wide(page); if (over > 0) console.log(`TOO WIDE ${file}: ${over} pixels`);
      const tall = await page.evaluate(() => document.documentElement.scrollHeight);
      const clip = Number(flag('clip', 0));
      await page.screenshot({ path: `out/${file}.png`, fullPage: args.includes('--full') || clip > 0, ...(clip ? { clip: { x: 0, y: 0, width: w, height: Math.min(clip, tall) } } : {}) });
      console.log(`${file} ${w}x${tall}`);
    };
    if (!args.includes('--only-css')) await shot(`${prefix}${name}-${w}-${theme}`);
    for (const css of flag('css', '').split(',').filter(Boolean)) {
      const tag = await page.addStyleTag({ content: readFileSync(new URL(`css/${css}.css`, import.meta.url), 'utf8') }); await page.waitForTimeout(250);
      await shot(`${prefix}${name}-${w}-${theme}-${css}`); await tag.evaluate((e) => e.remove());
    }
    await page.close();
  }
} finally { await browser.close(); site.stop(); }
