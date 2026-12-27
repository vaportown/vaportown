// The water in a browser: how readable text stays over it, when it draws, and what is left when something fails.
// Run: node --test apps/site/tests/ripple-browser.test.mjs
// MOMENTS=1000 before the command looks at more moments of the water.
// COST=60 also measures the processor time of one minute on the home page. That needs a quiet computer.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { homedir, loadavg } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { layout } from '../layout.mjs';
import home from '../pages/home.mjs';

const MOMENTS = Number(process.env.MOMENTS ?? 24), COST = Number(process.env.COST ?? 0);
const WIDTHS = [320, 390, 908, 1008, 1280, 1920]; // at 908 and 1008 the text ends where the water is strongest
const site = join(import.meta.dirname, '..');

function shell() {
  const cache = join(homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright');
  try {
    const kept = readdirSync(cache).filter((name) => name.startsWith('chromium_headless_shell-')).sort().at(-1);
    const inside = readdirSync(join(cache, kept)).find((name) => name.startsWith('chrome-headless-shell'));
    return join(cache, kept, inside, 'chrome-headless-shell');
  } catch { return null; }
}

const HOME = layout({ ...home, script: '/ripple/ripple.js' });

/** A small page with the water, and the same page without it. The home page can change without breaking what they test. */
const small = (script) => layout({
  path: '/', title: 'Water', description: 'A page for tests', full: true, script,
  body: '<section data-ripple style="min-height:930px"><div class="page prose"><h1>Water</h1><p>Text</p></div></section><div style="height:3000px"></div>',
});
const PAGE = small('/ripple/ripple.js'), PLAIN = small();

/** Runs in the page before anything else. It notes what the module does, and can take things away from it. */
function watch({ chip, webgl, saveData, slow, quiet }) {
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
  if (slow) import('/ripple/ripple.js').then(({ Pace, STILL }) => {
    const { frame } = Pace.prototype;
    Pace.prototype.frame = function (...rest) { frame.apply(this, rest); seen.gaveUp = this.step === STILL; };
  });
  if (saveData) Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
  if (!quiet) globalThis.requestIdleCallback = (run, { timeout } = {}) => timeout && setTimeout(run, timeout);
  new MutationObserver((changes) => {
    for (const { addedNodes } of changes) for (const node of addedNodes) {
      if (node.nodeName === 'CANVAS') seen.drawnBeforeShown.push(seen.draws.length);
    }
  }).observe(document, { childList: true, subtree: true });
}

/** Runs in the page. It finds every line of text with the water right behind it, and its least contrast in many moments. */
async function scan({ look, moments }) {
  const { Water } = await import('/ripple/ripple.js');
  const linear = Array.from({ length: 256 }, (_, v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const light = (r, g, b) => 0.05 + 0.2126 * linear[Math.round(r)] + 0.7152 * linear[Math.round(g)] + 0.0722 * linear[Math.round(b)];
  const parts = (colour) => colour.match(/[\d.]+/g).slice(0, 3).map(Number);
  const host = document.querySelector('[data-ripple]'), { bottom } = host.getBoundingClientRect();
  const paper = parts(getComputedStyle(document.documentElement).backgroundColor), lines = [];
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
  while (texts.nextNode()) {
    const text = texts.currentNode, style = getComputedStyle(text.parentElement);
    let behind = text.parentElement;
    while (behind !== host && behind !== document.body && getComputedStyle(behind).backgroundColor === 'rgba(0, 0, 0, 0)') behind = behind.parentElement;
    if (behind !== host && behind !== document.body) continue; // it has a background of its own, such as the terminal
    range.selectNodeContents(text);
    for (const { x, y, width, height, right } of text.data.trim() ? range.getClientRects() : []) {
      if (width > 2 && right > 0 && y < bottom) lines.push({ text: text.data.trim().slice(0, 30), size: parseFloat(style.fontSize), own: light(...parts(style.color)), x, y, width, height, least: 99 });
    }
  }
  /** The least contrast in some pixels, which may let the paper through. */
  seen.least = (pixels, own) => {
    let least = 99;
    for (let at = 0; at < pixels.length; at += 4) {
      const paperShows = 1 - pixels[at + 3] / 255;
      const back = light(pixels[at] + paper[0] * paperShows, pixels[at + 1] + paper[1] * paperShows, pixels[at + 2] + paper[2] * paperShows);
      least = Math.min(least, back > own ? back / own : own / back);
    }
    return least;
  };

  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { antialias: false }), water = new Water(gl);
  await new Promise((done) => water.ready(done));
  water.look(look);
  water.resize(host.clientWidth, host.clientHeight);
  const across = canvas.width / host.clientWidth, down = canvas.height / host.clientHeight;
  for (let i = 0; i < moments; i++) {
    const time = 11 + i * 41.3, waves = [];
    // In every second moment, eight waves of the pointer sit on the text at full strength. No hand can do that.
    for (let k = 0; i % 2 && k < 8; k++) {
      const { x, y, width, height } = lines[(i * 3 + k) % lines.length];
      waves.push(x + width * ((i * 0.37 + k * 0.13) % 1), y + height / 2, 12 + (i * 17 + k * 29) % 60, 1);
    }
    water.draw(time, waves.length / 4, Float32Array.from(waves));
    for (const line of lines) {
      const left = Math.max(0, Math.floor(line.x * across) - 1), end = Math.min(canvas.width, Math.ceil((line.x + line.width) * across) + 1);
      const top = Math.max(0, Math.floor(line.y * down) - 1), low = Math.min(canvas.height, Math.ceil((line.y + line.height) * down) + 1);
      const pixels = new Uint8Array((end - left) * (low - top) * 4);
      gl.readPixels(left, canvas.height - low, end - left, low - top, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const least = seen.least(pixels, line.own);
      if (least < line.least) Object.assign(line, { least, time, waves });
    }
  }
  return lines;
}

/** Runs in the page. It reads the same lines from a picture that the browser took of itself. */
async function reread({ lines, picture }) {
  const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob());
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
  context.drawImage(bitmap, 0, 0);
  return lines.map(({ x, y, width, height, own }) => seen.least(context.getImageData(x, y, width, height).data, own));
}

const path = shell();
describe('the water in a browser', { skip: !path && 'no headless browser. Run: npx playwright-core install chromium-headless-shell' }, () => {
  let browser;
  before(async () => { browser = await chromium.launch({ executablePath: path }); });
  after(() => browser?.close());

  /** Opens the page. Every request is answered from this folder, so nothing leaves the computer. */
  async function open(t, options = {}, { chip = true, webgl = true, saveData = false, slow = 0, quiet = true, html = PAGE, steady = true, within = browser } = {}) {
    const context = await within.newContext({ viewport: { width: 1280, height: 860 }, ...options });
    t.after(() => context.close());
    const asked = [], problems = [];
    await context.route('**/*', (route) => {
      const { pathname } = new URL(route.request().url());
      asked.push(pathname);
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
      const file = join(site, pathname === '/site.css' ? 'styles.css' : pathname.startsWith('/ripple/') ? pathname : join('public', pathname));
      return route.fulfill(existsSync(file) ? { path: file } : { status: 404 });
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(error.message));
    await page.addInitScript(watch, { chip, webgl, saveData, slow, quiet });
    await page.goto('http://water.test/');
    // A busy computer delays frames, and the module would slow down for that. Only one test is about it.
    if (steady && options.javaScriptEnabled !== false) {
      await page.evaluate(() => import('/ripple/ripple.js').then(({ Pace }) => { Pace.prototype.frame = () => {}; }));
    }
    return Object.assign(page, {
      asked, problems,
      draws: () => page.evaluate(() => seen.draws.length),
      moves: async () => { const from = await page.draws(); await page.waitForFunction((n) => seen.draws.length > n + 2, from); },
      rests: async () => {
        await page.waitForFunction(() => performance.now() - seen.draws.at(-1) > 700);
        const from = await page.draws();
        await sleep(400);
        assert.equal(await page.draws(), from);
      },
      shown: () => page.waitForSelector('[data-ripple] > canvas', { state: 'attached' }),
      canvases: () => page.locator('canvas').count(),
    });
  }

  /** A picture of the small page without the water, to compare with. */
  async function plain(t, options) {
    const page = await open(t, options, { html: PLAIN, steady: false });
    await page.evaluate(() => document.fonts.ready);
    return page.screenshot();
  }

  for (const look of ['light', 'dark']) {
    it(`keeps every line of the home page readable over the moving water in ${look}`, async (t) => {
      const need = ({ size }) => (size >= 16 ? 7 : 4.5), all = [];
      for (const width of WIDTHS) {
        const page = await open(t, { colorScheme: look, reducedMotion: 'reduce', viewport: { width, height: 860 } }, { html: HOME });
        await page.shown();
        await page.evaluate(() => document.fonts.ready);
        const lines = await page.evaluate(scan, { look, moments: MOMENTS });
        assert.ok(lines.length >= 9, `${lines.length} lines of text at ${width}`);

        // The worst of these moments on the page itself, as the browser shows it, with the letters taken away.
        const worst = lines.reduce((a, b) => (b.least / need(b) < a.least / need(a) ? b : a));
        await page.evaluate(async ({ time, waves }) => {
          const { Water } = await import('/ripple/ripple.js'), { draw } = Water.prototype;
          Water.prototype.draw = function () { draw.call(this, time, waves.length / 4, Float32Array.from(waves)); seen.held = true; };
        }, worst);
        await page.addStyleTag({ content: '* { -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; }' });
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.waitForFunction(() => seen.held);
        const picture = (await page.screenshot({ fullPage: true })).toString('base64');
        const shown = await page.evaluate(reread, { lines, picture });
        for (const [i, line] of lines.entries()) {
          // The scan also reads the pixels around a line, so it is up to 0.17 stricter. A page without water is off by 0.59 or more.
          if (line === worst) assert.ok(Math.abs(shown[i] - line.least) < 0.3, `${shown[i]} on the page, ${line.least} in the scan`);
          all.push({ ...line, width, least: Math.min(line.least, shown[i]) });
        }
        assert.deepEqual(page.problems, []);
        await page.context().close();
      }
      for (const [kind, some] of [['body text', all.filter((line) => need(line) === 7)], ['small text', all.filter((line) => need(line) < 7)]]) {
        const { least, text, width } = some.reduce((a, b) => (b.least < a.least ? b : a));
        t.diagnostic(`${kind} in ${look}: ${least.toFixed(2)} to 1 at worst, in "${text}" at ${width} pixels`);
      }
      for (const line of all) assert.ok(line.least >= need(line), `${line.least.toFixed(2)} to 1, not ${need(line)}, in "${line.text}" at ${line.width} pixels`);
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
    assert.deepEqual(page.asked.filter((name) => !/^\/(fonts\/.*|site\.css|favicon.*)?$/.test(name)).sort(), ['/header.js', '/ripple/ripple.js']);
    assert.deepEqual(page.problems, []);
  });

  it('starts without a quiet moment as well', async (t) => {
    const page = await open(t, {}, { quiet: false });
    await page.shown();
  });

  it('draws at most 30 frames a second, also behind a moving pointer', async (t) => {
    const page = await open(t);
    await page.shown();
    const rate = async (act) => {
      const from = await page.draws(), end = performance.now() + 30_000;
      while (await page.draws() < from + 50 && performance.now() < end) { await act(); await sleep(10); }
      const times = (await page.evaluate(() => seen.draws)).slice(from);
      assert.ok(times.length >= 50, `${times.length} frames in half a minute`);
      // On a busy computer the first of these frames can come late, and the rest follow on time.
      const late = 100;
      return (times.length - 1) * 1_000 / (times.at(-1) - times[0] + late);
    };
    const rest = await rate(() => {});
    let x = 0;
    const moving = await rate(() => page.mouse.move(200 + (x += 12) % 800, 300));
    t.diagnostic(`${rest.toFixed(1)} frames a second at rest, ${moving.toFixed(1)} behind the pointer`);
    assert.ok(rest <= 12 && moving <= 30);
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

  it('uses the selected theme for the water when it differs from the system', async (t) => {
    const page = await open(t, { reducedMotion: 'reduce', colorScheme: 'light' });
    await page.shown();
    const dark = () => page.evaluate(() => {
      const { gl } = seen;
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      return gl.getUniform(program, gl.getUniformLocation(program, 'dark'));
    });
    assert.equal(await dark(), 0);
    await page.locator('.theme summary').click();
    await page.getByRole('radio', { name: 'Dark' }).check();
    assert.equal(await dark(), 1);
    await page.getByRole('radio', { name: 'System' }).check();
    assert.equal(await dark(), 0);
  });

  it('slows down and then stands still when frames take long', async (t) => {
    const page = await open(t, {}, { slow: 12, steady: false });
    await page.shown();
    await page.waitForFunction(() => seen.gaveUp, null, { timeout: 60_000 });
    const from = await page.draws();
    await page.mouse.move(300, 300);
    await page.rests();
    assert.equal(await page.draws(), from);
    assert.ok(from >= 4 && from <= 40, `${from} frames`);
    assert.equal(await page.canvases(), 1, 'the last picture stays');
  });

  it('leaves the plain page without WebGL, without JavaScript, and for more contrast', async (t) => {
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
      assert.ok((await page.screenshot()).equals(await plain(t, options)), `${name}: the page looks different`);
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

  it('takes under 1% of a core while no one touches the page', { skip: !COST && 'needs a quiet computer. Run it with COST=60' }, async (t) => {
    const full = await chromium.launch({ channel: 'chromium' }); // the headless one has no graphics chip
    t.after(() => full.close());
    const system = await full.newBrowserCDPSession(), runs = { without: [], with: [] };
    for (let run = 0; run < 3; run++) for (const name of ['without', 'with']) {
      const page = await open(t, {}, { html: name === 'with' ? HOME : layout({ ...home, script: null }), steady: false, within: full });
      const session = await page.context().newCDPSession(page);
      await session.send('Performance.enable', { timeDomain: 'threadTicks' }); // time on a processor, without the waiting
      const read = async () => {
        const { metrics } = await session.send('Performance.getMetrics'), { processInfo } = await system.send('SystemInfo.getProcessInfo');
        const spent = (type) => processInfo.filter((one) => one.type === type).reduce((sum, one) => sum + one.cpuTime, 0);
        return [metrics.find((one) => one.name === 'TaskDuration').value, spent('renderer'), spent('GPU'), await page.draws() / 1_000, performance.now() / 1_000];
      };
      await sleep(4_000); // the page has loaded, and the water has faded in
      const from = await read();
      await sleep(COST * 1_000);
      const to = await read(), seconds = to[4] - from[4];
      runs[name].push(to.slice(0, 4).map((value, i) => (value - from[i]) * 1_000 / seconds));
      await page.context().close();
    }
    const middle = (name) => [0, 1, 2, 3].map((i) => runs[name].map((run) => run[i]).sort((a, b) => a - b)[1]);
    t.diagnostic(`the middle of three runs of ${COST} seconds, in milliseconds of processor time for each second, at a load of ${loadavg()[0].toFixed(0)}`);
    for (const name of ['without', 'with']) {
      const [main, whole, graphics, frames] = middle(name).map((value) => value.toFixed(1));
      t.diagnostic(`${name} the water: main thread ${main}, page process ${whole}, graphics process ${graphics}, ${frames} frames a second`);
    }
    const [main, , , frames] = middle('with');
    assert.ok(frames > 5, 'it moves, so there is a graphics chip');
    assert.ok(main < 10, `${main.toFixed(1)} ms in each second`);
  });
});
