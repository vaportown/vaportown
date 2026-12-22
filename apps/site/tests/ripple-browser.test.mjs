// The water in a browser: how readable text stays over it, when it draws, and what is left when something fails.
// Run: node --test apps/site/tests/ripple-browser.test.mjs
// MOMENTS=1000 before the command looks at more moments of the water. COST=1 also measures the processor time.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { header, layout } from '../layout.mjs';

const MOMENTS = Number(process.env.MOMENTS ?? 30);
const SIZES = [[320, 1000], [390, 922], [1280, 933], [1920, 1000]];
const site = join(import.meta.dirname, '..');

function shell() {
  const cache = join(homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright');
  try {
    const kept = readdirSync(cache).filter((name) => name.startsWith('chromium_headless_shell-')).sort().at(-1);
    const inside = readdirSync(join(cache, kept)).find((name) => name.startsWith('chrome-headless-shell'));
    return join(cache, kept, inside, 'chrome-headless-shell');
  } catch { return null; }
}

/** A page with the water, and the same page without it. */
const PAGE = layout({
  path: '/', title: 'Water', description: 'A page for tests', full: true, script: '/ripple/ripple.js',
  body: `<div data-ripple style="min-height:930px">${header('/')}<div class="column prose"><h1>One prompt for every agent</h1>
<p>Body text runs across the whole column, so the water passes behind each line of it, and behind the end of each line too.</p>
<p style="font-size:13px">Small text sits under it, with <a href="/docs">a link</a>.</p></div></div><div style="height:3000px"></div>`,
});
const PLAIN = PAGE.replace(/<script.*<\/script>/, '');

/** Runs in the page before anything else. It notes what the module does, and can take things away from it. */
function watch({ chip, webgl, saveData, slow }) {
  const seen = (globalThis.seen = { draws: [], drawnBeforeShown: [] });
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    seen.began ??= performance.now();
    // This browser draws in software and doesn't say so. The full one refuses the strict request without a graphics chip.
    if (!webgl || (!chip && options.failIfMajorPerformanceCaveat)) return null;
    return (seen.gl = getContext.call(this, type, { ...options, failIfMajorPerformanceCaveat: false }));
  };
  const drawArrays = WebGL2RenderingContext.prototype.drawArrays;
  WebGL2RenderingContext.prototype.drawArrays = function (...rest) {
    seen.draws.push(performance.now());
    drawArrays.apply(this, rest);
    for (const end = performance.now() + slow; performance.now() < end;);
  };
  if (saveData) Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
  new MutationObserver((changes) => {
    for (const { addedNodes } of changes) for (const node of addedNodes) {
      if (node.nodeName === 'CANVAS') seen.drawnBeforeShown.push(seen.draws.length);
    }
  }).observe(document, { childList: true, subtree: true });

  const linear = Array.from({ length: 256 }, (_, v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const light = (r, g, b) => 0.2126 * linear[Math.round(r)] + 0.7152 * linear[Math.round(g)] + 0.0722 * linear[Math.round(b)];
  globalThis.parts = (colour) => colour.match(/[\d.]+/g).slice(0, 3).map(Number);
  globalThis.against = (text) => {
    const own = light(...text) + 0.05;
    return (r, g, b) => { const back = light(r, g, b) + 0.05; return back > own ? back / own : own / back; };
  };
}

const path = shell();
describe('the water in a browser', { skip: !path && 'no headless browser. Run: npx playwright-core install chromium-headless-shell' }, () => {
  let browser;
  before(async () => { browser = await chromium.launch({ executablePath: path }); });
  after(() => browser?.close());

  /** Opens the page. Every request is answered from this folder, so nothing leaves the computer. */
  async function open(t, options = {}, { chip = true, webgl = true, saveData = false, slow = 0, html = PAGE, steady = true, within = browser } = {}) {
    const context = await within.newContext({ viewport: { width: 1280, height: 860 }, ...options });
    t.after(() => context.close());
    const asked = [], problems = [];
    await context.route('**/*', (route) => {
      const { pathname } = new URL(route.request().url());
      asked.push(pathname);
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
      const file = pathname === '/site.css' ? 'styles.css' : pathname.startsWith('/ripple/') ? pathname : join('public', pathname);
      return route.fulfill({ path: join(site, file) });
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(error.message));
    await page.addInitScript(watch, { chip, webgl, saveData, slow });
    await page.goto('http://water.test/');
    // A busy computer delays frames, and the module would slow down for that. Only one test is about it.
    if (steady && options.javaScriptEnabled !== false) {
      await page.evaluate(() => import('/ripple/ripple.js').then(({ Pace }) => { Pace.prototype.frame = () => {}; }));
    }
    return Object.assign(page, {
      asked, problems,
      draws: () => page.evaluate(() => seen.draws.length),
      moves: async () => { const from = await page.draws(); await page.waitForFunction((n) => seen.draws.length > n + 2, from); },
      rests: async () => { await sleep(300); const from = await page.draws(); await sleep(700); assert.equal(await page.draws(), from); },
      shown: () => page.waitForSelector('[data-ripple] > canvas', { state: 'attached' }),
      canvases: () => page.locator('canvas').count(),
    });
  }

  /** A picture of the page without the water, to compare with. */
  async function plain(t, options) {
    const page = await open(t, options, { html: PLAIN, steady: false });
    await page.evaluate(() => document.fonts.ready);
    return page.screenshot();
  }

  for (const look of ['light', 'dark']) {
    it(`keeps text readable in the worst spot of the worst frame in ${look}`, async (t) => {
      const page = await open(t, { colorScheme: look });
      await page.shown();
      const worst = await page.evaluate(async ({ look, SIZES, MOMENTS }) => {
        const { Water, LOOKS } = await import('/ripple/ripple.js');
        const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { antialias: false }), water = new Water(gl);
        await new Promise((done) => water.ready(done));
        water.look(look);
        const paper = parts(getComputedStyle(document.documentElement).backgroundColor);
        const ratio = against(parts(getComputedStyle(document.querySelector('p')).color));
        const found = { text: { ratio: 99 }, beside: { ratio: 99 }, cover: 0 };
        for (const [width, height] of SIZES) {
          water.resize(width, height);
          const pixels = new Uint8Array(canvas.width * canvas.height * 4);
          // Eight waves of the pointer at full strength, side by side on the text. No one can move a mouse like that.
          const crests = Float32Array.from({ length: 32 }, (_, i) => [width * (i >> 2) / 7, 120 + 40 * (i >> 2), 30 + 15 * (i >> 2), 1][i % 4]);
          for (let i = 0; i < MOMENTS; i++) {
            const time = 11 + i * 41.3;
            water.draw(time, i % 2 && 8, crests);
            gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            for (let at = 0; at < pixels.length; at += 4) {
              const rest = 1 - pixels[at + 3] / 255;
              const now = ratio(pixels[at] + paper[0] * rest, pixels[at + 1] + paper[1] * rest, pixels[at + 2] + paper[2] * rest);
              const x = (((at / 4) % canvas.width) + 0.5) * width / canvas.width - width / 2;
              const place = Math.abs(x) <= 364 ? found.text : found.beside; // half the text column and its margins
              if (now < place.ratio) Object.assign(place, { ratio: now, time, width, waves: i % 2 });
              found.cover = Math.max(found.cover, pixels[at + 3] / 255);
            }
          }
        }
        return { ...found, strength: LOOKS[look].strength };
      }, { look, SIZES, MOMENTS });
      t.diagnostic(`${look}: ${worst.text.ratio.toFixed(2)} to 1 behind the column, ${worst.beside.ratio.toFixed(2)} to 1 beside it`);
      assert.ok(worst.text.ratio >= 7, JSON.stringify(worst.text));
      assert.ok(worst.beside.ratio >= 4.5, JSON.stringify(worst.beside));
      assert.ok(worst.cover <= worst.strength + 1 / 255, 'no pixel covers more than the promised strength');

      // The same frame on the page itself, as the browser shows it, behind each piece of text in its own colour.
      await page.evaluate(async (time) => {
        const { Water } = await import('/ripple/ripple.js'), { draw } = Water.prototype;
        Water.prototype.draw = function (_, ...waves) { seen.held = true; draw.call(this, time, ...waves); };
      }, worst.text.time);
      await page.addStyleTag({ content: '* { -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; }' });
      for (const [width, height] of [[1280, 860], [390, 860], [320, 860]]) {
        await page.setViewportSize({ width, height });
        for (let x = 40; x < 300; x += 20) { await page.mouse.move(x, 160 + x / 2); await sleep(20); }
        await page.waitForFunction(() => seen.held && document.querySelector('canvas').getAnimations().every((a) => a.playState === 'finished'));
        const picture = (await page.screenshot()).toString('base64');
        const texts = await page.evaluate(async (picture) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob());
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
          context.drawImage(bitmap, 0, 0);
          return [...document.querySelectorAll('[data-ripple] :is(h1, p, a)')].map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect(), ratio = against(parts(getComputedStyle(element).color));
            const { data } = context.getImageData(x, y, width, height);
            let least = 99;
            for (let at = 0; at < data.length; at += 4) least = Math.min(least, ratio(data[at], data[at + 1], data[at + 2]));
            return { text: element.textContent.slice(0, 20), body: element.nodeName !== 'A', least };
          });
        }, picture);
        assert.equal(texts.length, 8);
        for (const { text, body, least } of texts) assert.ok(least >= (body ? 7 : 4.5), `${text} at ${width}: ${least.toFixed(2)} to 1`);
      }
      assert.deepEqual(page.problems, []);
    });
  }

  it('waits for the first paint, and then adds one canvas behind the text without moving anything', async (t) => {
    const page = await open(t, { deviceScaleFactor: 2 });
    await page.shown();
    await page.moves();
    const facts = await page.evaluate(async () => {
      const shifts = await new Promise((done) => {
        new PerformanceObserver((list) => done(list.getEntries().length)).observe({ type: 'layout-shift', buffered: true });
        setTimeout(done, 300, 0);
      });
      const canvas = document.querySelector('canvas'), host = canvas.parentElement, box = canvas.getBoundingClientRect(), around = host.getBoundingClientRect();
      return {
        shifts, began: seen.began, painted: performance.getEntriesByName('first-contentful-paint')[0].startTime, drawnBeforeShown: seen.drawnBeforeShown,
        hidden: canvas.getAttribute('aria-hidden'), fits: box.width === around.width && box.height === around.height,
        across: canvas.width / host.clientWidth, down: canvas.height / host.clientHeight,
        under: document.elementFromPoint(200, 700) === host, last: host.lastElementChild === canvas,
      };
    });
    assert.ok(facts.began > facts.painted, `began at ${facts.began}, painted at ${facts.painted}`);
    assert.deepEqual(facts.drawnBeforeShown, [1], 'the first picture is ready before the canvas is on the page');
    assert.equal(facts.shifts, 0);
    assert.equal(facts.hidden, 'true');
    assert.ok(facts.fits && facts.under && facts.last);
    assert.ok(facts.across <= 0.5 && facts.down <= 0.5, `${facts.across} by ${facts.down} of the page's own pixels`);
    assert.equal(await page.canvases(), 1);
    assert.deepEqual(page.asked.filter((name) => !/^\/(fonts\/.*|site\.css|favicon.*)?$/.test(name)), ['/ripple/ripple.js']);
    assert.deepEqual(page.problems, []);
  });

  it('draws at most 30 frames a second, also behind a moving pointer', async (t) => {
    const page = await open(t);
    await page.shown();
    const rate = async (act) => {
      const from = await page.draws();
      for (const end = performance.now() + 2_000; performance.now() < end;) { await act(); await sleep(10); }
      const times = (await page.evaluate(() => seen.draws)).slice(from);
      assert.ok(times.length > 4, 'it moves');
      return (times.length - 1) * 1_000 / (times.at(-1) - times[0]);
    };
    const rest = await rate(() => {});
    let x = 0;
    const moving = await rate(() => page.mouse.move(200 + (x += 12) % 800, 300));
    t.diagnostic(`${rest.toFixed(1)} frames a second at rest, ${moving.toFixed(1)} behind the pointer`);
    assert.ok(rest <= 13 && moving <= 31);
  });

  it('stops while it is out of view or the tab is hidden, and goes on afterwards', async (t) => {
    const page = await open(t);
    await page.shown();
    await page.moves();
    await page.evaluate(() => scrollTo(0, 2_500));
    await page.rests();
    await page.evaluate(() => scrollTo(0, 0));
    await page.moves();
    const hide = (hidden) => page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await hide(true);
    await page.rests();
    await hide(false);
    await page.moves();
  });

  it('draws one still picture for less motion, for less data, and without a graphics chip', async (t) => {
    for (const [name, options, given] of [
      ['less motion', { reducedMotion: 'reduce' }, {}],
      ['less data', {}, { saveData: true }],
      ['no graphics chip', {}, { chip: false }],
    ]) {
      const page = await open(t, options, given);
      await page.shown();
      await page.mouse.move(300, 300);
      await page.mouse.move(500, 400);
      await sleep(900);
      assert.equal(await page.draws(), 1, name);
      assert.equal(await page.evaluate(() => document.getAnimations().length), 0, `${name}: nothing fades in`);
      assert.deepEqual(page.problems, []);
    }
  });

  it('starts and stops when the wish for less motion changes', async (t) => {
    const page = await open(t, { reducedMotion: 'reduce' });
    await page.shown();
    await page.rests();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.moves();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.rests();
  });

  it('follows light and dark, and a new size, also when it stands still', async (t) => {
    const page = await open(t, { reducedMotion: 'reduce', colorScheme: 'light' });
    await page.shown();
    await page.evaluate(() => document.fonts.ready);
    const light = await page.screenshot();
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(() => seen.draws.length === 2);
    const fresh = await open(t, { reducedMotion: 'reduce', colorScheme: 'dark' });
    await fresh.shown();
    await fresh.evaluate(() => document.fonts.ready);
    assert.ok((await page.screenshot()).equals(await fresh.screenshot()), 'the same as a page that opens in dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction(() => seen.draws.length === 3);
    assert.ok((await page.screenshot()).equals(light));
    await page.setViewportSize({ width: 700, height: 860 });
    await page.waitForFunction(() => seen.draws.length === 4 && document.querySelector('canvas').width === 350);
    await page.rests();
  });

  it('slows down and then stands still when frames take long', async (t) => {
    const page = await open(t, {}, { slow: 12, steady: false });
    await page.shown();
    await page.waitForFunction(() => performance.now() - seen.draws.at(-1) > 1_000, null, { timeout: 25_000 });
    const from = await page.draws();
    await page.mouse.move(300, 300);
    await page.rests();
    assert.equal(await page.draws(), from);
    assert.ok(from >= 4 && from <= 40, `${from} frames`);
    assert.equal(await page.canvases(), 1, 'the last picture stays');
  });

  it('leaves the plain page without WebGL, without JavaScript, and for more contrast', async (t) => {
    const expected = await plain(t);
    for (const [name, options, given] of [
      ['no WebGL', {}, { webgl: false }],
      ['no JavaScript', { javaScriptEnabled: false }, {}],
      ['more contrast', { contrast: 'more' }, {}],
      ['forced colours', { forcedColors: 'active' }, {}],
    ]) {
      const page = await open(t, options, given);
      await sleep(600);
      assert.equal(await page.canvases(), 0, name);
      assert.deepEqual(page.problems, [], name);
      const same = (await page.screenshot()).equals(name === 'forced colours' ? await plain(t, options) : expected);
      assert.ok(same, `${name}: the page looks different`);
    }
  });

  it('leaves the plain page when the graphics context is lost, and comes back twice at most', async (t) => {
    const expected = await plain(t), page = await open(t);
    await page.shown();
    const lose = () => page.evaluate(() => (seen.loss = seen.gl.getExtension('WEBGL_lose_context')).loseContext());
    for (let i = 0; i < 3; i++) {
      await page.moves();
      await lose();
      await page.waitForFunction(() => !document.querySelector('canvas'));
      await page.rests();
      assert.ok((await page.screenshot()).equals(expected), 'the page looks different');
      await page.evaluate(() => seen.loss.restoreContext());
      if (i < 2) await page.shown();
    }
    await sleep(500);
    assert.equal(await page.canvases(), 0, 'after the third loss it stays away');
    assert.deepEqual(page.problems, []);
  });

  it('takes under 1% of a core while no one touches the page', { skip: !process.env.COST && 'needs a quiet computer. Run it with COST=1' }, async (t) => {
    const full = await chromium.launch({ channel: 'chromium' }); // the headless one has no graphics chip
    t.after(() => full.close());
    const system = await full.newBrowserCDPSession(), runs = { without: [], with: [] };
    for (let run = 0; run < 5; run++) for (const [name, html] of [['without', PLAIN], ['with', PAGE]]) {
      const page = await open(t, {}, { html, steady: false, within: full });
      const session = await page.context().newCDPSession(page);
      await session.send('Performance.enable', { timeDomain: 'threadTicks' }); // time on a processor, without the waiting
      const read = async () => {
        const { metrics } = await session.send('Performance.getMetrics'), { processInfo } = await system.send('SystemInfo.getProcessInfo');
        const spent = (type) => processInfo.filter((one) => one.type === type).reduce((sum, one) => sum + one.cpuTime, 0);
        return [metrics.find((one) => one.name === 'TaskDuration').value, spent('renderer'), spent('GPU'), await page.draws() / 1_000, performance.now() / 1_000];
      };
      await sleep(3_000); // the water has faded in
      const from = await read();
      await sleep(3_000);
      const to = await read(), seconds = to[4] - from[4];
      runs[name].push(to.slice(0, 4).map((value, i) => (value - from[i]) * 1_000 / seconds));
      await page.context().close();
    }
    const middle = (name) => [0, 1, 2, 3].map((i) => runs[name].map((run) => run[i]).sort((a, b) => a - b)[2]);
    for (const name of ['without', 'with']) {
      const [main, whole, graphics, frames] = middle(name).map((value) => value.toFixed(1));
      t.diagnostic(`${name} the water: main thread ${main} ms a second, page process ${whole}, graphics process ${graphics}, ${frames} frames`);
    }
    const [main, , , frames] = middle('with');
    assert.ok(frames > 5, 'it moves, so there is a graphics chip');
    assert.ok(main < 10, `${main.toFixed(1)} ms in each second`);
  });
});
