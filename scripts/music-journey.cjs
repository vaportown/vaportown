// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The Vapor Music journey: a link is a piece of music. Open one, hear it, watch it
// grow, edit it, and recover from a link with nothing in it.
//
//   VAPOR_URL=http://127.0.0.1:PORT node scripts/music-journey.cjs
//
// Runs the project's pinned Playwright Chromium with real WebGL and real audio
// synthesis (output muted). Checkpoint pictures go to VLINT_WALK_DIR.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const pw = require(process.env.VAPOR_PLAYWRIGHT || 'playwright-core');
const {resolvePinnedBrowserPath, pinnedChromiumLaunchOptions} = require('./buildlog-browser.cjs');

const base = (process.env.VAPOR_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const output = process.env.VLINT_WALK_DIR;
const software = process.platform === 'linux' || process.env.VAPOR_SOFTWARE_WEBGL === '1';
// Twelve seconds: long enough to hear, short enough that autoplay has to act at once.
const short = '/music/v19.Short-Walk/tempo=120/keys:epiano/bass:sub/A=chords:C,Am,F,G;keys:x---;bass:1---/B=A;chords:F,G;keys:x-x-';
const signed = '/music/v1.ATEAAAAEAAAEJMhyzgAgfgx0AiDeaJkB.yoWSDc52dZLK_QUbVQRQQWyUMT8a7WnWC7CzYXX2Tkk';

// Count what a page gives back when it is left, and tap the master output so sound can be measured while muted.
async function observe(context) {
  await context.addInitScript(() => {
    const count = key => sessionStorage.setItem(key, Number(sessionStorage.getItem(key)) + 1);
    const audioClose = AudioContext.prototype.close;
    AudioContext.prototype.close = function () { count('closedAudio'); return audioClose.call(this); };
    const terminate = Worker.prototype.terminate;
    Worker.prototype.terminate = function () { count('closedWorkers'); return terminate.call(this); };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...args) {
      // The guide's previews and its live score use separate audio contexts.
      // A suspended context can return its last block indefinitely.
      if (destination === this.context.destination && window.musicAnalyser?.context !== this.context) {
        window.musicAnalyser = this.context.createAnalyser();
        connect.call(this, window.musicAnalyser);
      }
      return connect.call(this, destination, ...args);
    };
    const getExtension = WebGL2RenderingContext.prototype.getExtension;
    const seen = new WeakSet();
    WebGL2RenderingContext.prototype.getExtension = function (name) {
      const extension = getExtension.call(this, name);
      if (name === 'WEBGL_lose_context' && extension && !seen.has(extension)) {
        seen.add(extension);
        const lose = extension.loseContext.bind(extension);
        extension.loseContext = () => { count('closedGraphics'); return lose(); };
      }
      return extension;
    };
  });
}

const field = (page, name) => page.locator('#field').getAttribute('data-' + name);
const scoreIn = url => decodeURI(url.pathname === '/music/play/' && url.hash.startsWith('#/') ? url.hash.slice(2) : url.pathname.slice('/music/'.length));
const score = async page => scoreIn(new URL(page.url()));
const sharedPath = score => ('/music/' + score).length > 6144 ? '/music/play/#/' + score : '/music/' + score;
async function ready(page) {
  try { await page.waitForSelector('#field[data-graphics="ready"]', {timeout: 30000}); }
  catch (error) {
    const state = await page.evaluate(() => [location.href, document.title, {...document.querySelector('#field')?.dataset}, document.getElementById('unavailable')?.textContent]);
    throw new Error('The player did not open: ' + JSON.stringify(state), {cause: error});
  }
}
async function tap(page, id) {
  const control = page.locator('#' + id), box = await control.boundingBox();
  assert.ok(box?.width && box?.height, 'Missing control ' + id);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
}
async function handPickers(page, touch = false) {
  const hand = page.locator('#by-hand');
  if (!await hand.evaluate(el => el.open)) { const summary = hand.locator('summary'); if (touch) await summary.tap(); else await summary.click(); }
}
async function pick(page, id, query, label, touch = false) {
  if (id === 'style' || id === 'cross') await handPickers(page, touch);
  const trigger = page.locator('[data-select-for="' + id + '"]');
  if (touch) await trigger.tap(); else await trigger.click();
  const popup = page.locator('#' + await trigger.getAttribute('aria-controls'));
  const input = popup.getByRole('combobox');
  await input.fill(query);
  const option = popup.getByRole('option', {name: label, exact: true});
  await option.waitFor();
  if (touch) await option.tap(); else await input.press('Enter');
  await input.waitFor({state: 'hidden'});
}
async function editorAtTitle(page) {
  await page.waitForFunction(() => {
    const scroller = document.querySelector('.cm-scroller'), first = document.querySelector('.cm-line');
    if (!first || !scroller) return false;
    const box = first.getBoundingClientRect(), frame = scroller.getBoundingClientRect();
    return scroller.scrollTop === 0 && scroller.scrollLeft === 0 && first.textContent.startsWith('v19.') &&
      box.y >= frame.y && box.y < frame.y + 24 && scroller.scrollWidth <= scroller.clientWidth + 1;
  });
}
async function image(page, name) {
  if (!output) return;
  await fs.mkdir(output, {recursive: true});
  await page.screenshot({path: path.join(output, name)});
}
/** The loudest sample at the master output right now, once there is one. */
async function sounding(page) {
  const peak = await page.waitForFunction(() => {
    if (window.musicAnalyser?.context.state !== 'running') return false;
    const pcm = new Float32Array(window.musicAnalyser.fftSize);
    window.musicAnalyser.getFloatTimeDomainData(pcm);
    const peak = Math.max(...pcm.map(Math.abs));
    return peak > .001 && peak;
  }, undefined, {timeout: 20000, polling: 50});
  return peak.jsonValue();
}
const time = page => field(page, 'time').then(Number);
const until = (page, seconds, timeout = 40000) => page.waitForFunction(t => Number(document.getElementById('field').dataset.time) >= t, seconds, {timeout});
/** The roll has drawn something other than its background. */
async function drawn(page, selector = '#field') {
  const shot = await page.locator(selector).screenshot(), {width, height, colours} = await page.evaluate(async bytes => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], {type: 'image/png'}));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const {data} = context.getImageData(0, 0, bitmap.width, bitmap.height), colours = new Set();
    for (let i = 0; i < data.length; i += 4 * 97) colours.add((data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | data[i + 2] >> 4);
    return {width: bitmap.width, height: bitmap.height, colours: colours.size};
  }, [...shot]);
  assert.ok(width > 200 && height > 200 && colours > 12, `The roll looks empty (${colours} colours)`);
  return colours;
}

/** How much of the road ahead (the upper part of the roll) has notes on it, as a fraction of its pixels. */
async function ahead(page) {
  const shot = await page.locator('#field').screenshot();
  return page.evaluate(async bytes => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], {type: 'image/png'}));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const top = Math.round(bitmap.height * .15), rows = Math.round(bitmap.height * .4), {data} = context.getImageData(0, top, bitmap.width, rows);
    let lit = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) > 110) lit++;
    return lit / (data.length / 4);
  }, [...shot]);
}

async function launchMusicBrowser() {
  const manifest = JSON.parse(await fs.readFile(path.join(path.dirname(require.resolve('playwright-core/package.json')), 'browsers.json'), 'utf8'));
  const chromium = manifest.browsers.find(entry => entry.name === 'chromium');
  const executablePath = await resolvePinnedBrowserPath(pw.chromium.executablePath(), [chromium.revision, ...Object.values(chromium.revisionOverrides || {})]);
  const launch = pinnedChromiumLaunchOptions();
  const browser = await pw.chromium.launch({
    ...launch, executablePath,
    args: [...launch.args, '--autoplay-policy=no-user-gesture-required',
      ...(software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--use-angle=metal'])],
  });
  console.log(JSON.stringify({browser: browser.version(), executablePath, software}));
  return browser;
}

async function synthOnly(context, foreign) {
  await context.addInitScript(() => {
    BaseAudioContext.prototype.decodeAudioData = () => { throw Error('Unexpected audio decoding'); };
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (/^https?:$/.test(url.protocol) && (url.origin !== new URL(base).origin ||
        /\/(?:voice\/|emma-bank\.)|\.(?:wav|mp3|ogg|flac|m4a|aac|pcm)$/i.test(url.pathname))) {
      foreign.push(url.href);
      return route.abort();
    }
    return route.continue();
  });
}

// Each synth name has to fit both its picker and its step. Keep the keyboard,
// waveform, and playhead on the same row when a bar wraps on a phone.
async function verifyHookGrid(page, width) {
  await page.locator('#hook-tones button').filter({hasText: /^Pluck$/}).click();
  await page.locator('#hook-editor[data-ready=true]').waitFor();
  const pads = page.locator('#hook-steps button');
  const {clipped, across, rows, painted} = await page.evaluate(async () => {
    await document.fonts.ready;
    const clipped = [], steps = [...document.querySelectorAll('#hook-steps button')];
    for (const button of [steps[0], ...document.querySelectorAll('#hook-tones button')]) {
      const range = document.createRange();
      range.selectNodeContents(button.querySelector('strong') ?? button);
      const text = range.getBoundingClientRect(), pad = button.getBoundingClientRect();
      if (text.left < pad.left || text.right > pad.right) clipped.push(button.textContent);
    }
    const across = steps.filter(b => b.offsetTop === steps[0].offsetTop).length;
    const canvas = document.querySelector('#hook-wave'), {width, height} = canvas;
    const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const rows = 16 / across;
    const painted = Array.from({length: rows}, (_, i) => {
      const middle = Math.floor(height * (i + .5) / rows);
      return pixels.subarray(middle * width * 4, (middle + 1) * width * 4).some(n => n > 0);
    });
    return {clipped, across, rows, painted};
  });
  assert.deepEqual(clipped, [], 'Clipped synth names at ' + width);
  assert.ok(painted.every(Boolean), 'Each pad row has a waveform at ' + width);
  assert.equal(across, width === 1280 ? 16 : width === 800 ? 8 : 4);
  if (rows > 1) {
    await pads.first().press('ArrowDown');
    assert.equal(await pads.nth(across).getAttribute('aria-pressed'), 'true');
    await pads.nth(across).press('ArrowUp');
    assert.equal(await pads.first().getAttribute('aria-pressed'), 'true');
  }
  await image(page, 'synth-grid-' + width + '.png');
  await page.locator('#hook-undo').click();
}

async function checkPhoneScore(page) {
  await page.waitForFunction(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const box = window.vaporMusic.roll.stats().box;
    return rect('#live-body').height > 0 && rect('#live-score').bottom <= rect('#field').top + box.ribbon.y &&
      box.lanesBottom > box.lanesTop && rect('#score-seek').bottom <= rect('#parts').top;
  });
}

async function checkLandscapeScore(page) {
  await page.waitForFunction(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const score = rect('#live-score'), seek = rect('#score-seek'), controls = rect('.transport-caption');
    const phrase = document.querySelector('.live-phrase'), box = window.vaporMusic.roll.stats().box;
    return rect('#live-body').height >= 20 && score.right <= controls.left && score.right <= seek.left &&
      rect('.actions').bottom <= score.top && rect('.view-switch').top >= score.bottom &&
      phrase.clientWidth > 0 && phrase.scrollWidth <= phrase.clientWidth + 1 && box.lanesBottom > box.lanesTop &&
      document.elementFromPoint(seek.left + 8, seek.bottom - 12)?.closest('#score-seek');
  });
}

async function verifyHooks(browser) {
  for (const width of [1280, 390, 320]) {
    const touch = width < 720, errors = [], foreign = [];
    const context = await browser.newContext({viewport: {width, height: touch ? 844 : 840}, hasTouch: touch, isMobile: touch});
    await observe(context);
    await synthOnly(context, foreign);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.addInitScript(() => {
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (this.loop) {
            window.loopPeak = this.buffer.getChannelData(0).reduce((p, sample) => Math.max(p, Math.abs(sample)), 0);
            window.loopClock = this.context;
            window.loopCount = (window.loopCount ?? 0) + 1;
            window.loopStarted = args[0];
            window.loopOffset = args[1];
            window.loopDuration = this.buffer.duration;
          }
          return start.apply(this, args);
        };
      });
      if (!touch) {
        // Hook editing and Extend both format a parsed track. An escaped
        // slash in one setting must never introduce another setting.
        const escaped = 'v19.Pulse/auto=extend.tmp%2Ftempo=160/p:piano/A=chords:C;p:C4E4G4';
        await page.goto(base + '/music/' + escaped + '?auto=extend');
        await ready(page);
        await tap(page, 'play');
        await sounding(page);
        assert.equal(await field(page, 'score'), escaped);
        assert.equal(await page.locator('#autoplay').isChecked(), false);
        await tap(page, 'play');
        await page.keyboard.press('h');
        assert.ok(await page.locator('#hook-editor').isHidden());
        assert.ok(await page.locator('#editor').isVisible());
        assert.match(await page.locator('#status').textContent(), /Remove %/);
        assert.equal(await field(page, 'score'), escaped);
        // Fixing the only escaped part of the score re-enables rewriting.
        const body = '/tempo=120/p:piano/A=chords:C;p:C4E4;bars:8';
        await page.goto(base + '/music/v19.Music%2Ftwo' + body + '?auto=off');
        await ready(page);
        await tap(page, 'rename');
        await page.locator('#piece-name').fill('Fixed');
        await tap(page, 'save-name');
        assert.equal(await field(page, 'score'), 'v19.Fixed' + body);
        await tap(page, 'edit');
        await tap(page, 'embed-score');
        assert.equal(await page.locator('#embed-status').textContent(), '');
        assert.ok((await page.locator('#embed-snippet').inputValue()).includes('v19.Fixed'));
        await page.keyboard.press('Escape');
        await tap(page, 'close');
        await page.keyboard.press('h');
        assert.ok(await page.locator('#hook-editor').isVisible());
      }
      const first = short + '/C=A;chords:E;bars:1/auto=off';
      await page.goto(base + first);
      await ready(page);
      await tap(page, 'more-tools');
      if (width === 320) {
        await page.setViewportSize({width, height: 568});
        await page.locator('.live-toggle').tap();
        await checkPhoneScore(page);
        await page.setViewportSize({width: 568, height: 320});
        await checkLandscapeScore(page);
        await page.locator('.live-toggle').tap();
        await page.setViewportSize({width, height: 844});
      }
      const original = await score(page);
      const activate = async locator => touch ? locator.tap() : locator.click();
      const editor = page.locator('#hook-editor');
      if (touch) await tap(page, 'hook-open');
      else await page.keyboard.press('h');
      await page.locator('#hook-editor[open][data-ready=true]').waitFor();
      assert.equal(await page.locator('#hook-steps button').count(), 16);
      assert.equal(await page.locator('#hook-tones button').count(), 3);
      assert.ok(await editor.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'The synth editor fits ' + width);
      await image(page, 'synth-' + width + '.png');
      await verifyHookGrid(page, width);
      if (!touch) {
        await page.setViewportSize({width: 800, height: 840});
        await verifyHookGrid(page, 800);
        await page.setViewportSize({width, height: 840});
      }
      await page.locator('#hook-scene').selectOption('B');
      await page.locator('#hook-preset').selectOption('chase');
      await activate(page.locator('#hook-register [data-register=high]'));
      await activate(page.locator('#hook-steps button').first());
      if (!touch) await page.keyboard.press('ArrowRight');
      else await activate(page.locator('#hook-steps button').nth(1));
      await activate(page.locator('#hook-tones button').filter({hasText: /^Pluck$/}));
      await activate(page.locator('#hook-degrees button').nth(4));
      await activate(page.locator('#hook-glide'));
      await activate(page.locator('#hook-clear'));
      assert.ok(await page.locator('#hook-add').isDisabled());
      await activate(page.locator('#hook-undo'));
      await activate(page.locator('#hook-preview'));
      await page.waitForFunction(() => window.loopPeak > .001 && document.querySelector('#hook-editor').dataset.playing === 'true');
      await page.waitForFunction(() => window.loopClock.currentTime > window.loopStarted + .065);
      const before = await page.evaluate(() => ({started: window.loopStarted, count: window.loopCount, peak: window.loopPeak}));
      await page.locator('#hook-warp').press('ArrowRight');
      await page.waitForFunction(n => window.loopCount > n, before.count);
      const drift = await page.evaluate(t => Math.abs(window.loopOffset - (window.loopStarted - t) % window.loopDuration), before.started);
      assert.ok(drift < .001, 'Editing preserves the position in the bar');
      if (!touch) {
        // B repeats. C lasts a single bar. Both have four beats at 120 BPM.
        for (const [scene, seconds] of [['C', 2], ['B', 4]]) {
          const last = await page.evaluate(() => ({count: window.loopCount, zero: window.loopStarted - window.loopOffset}));
          await page.locator('#hook-scene').selectOption(scene);
          await page.waitForFunction(n => window.loopCount > n, last.count);
          const loop = await page.evaluate(zero => ({
            duration: window.loopDuration,
            offset: window.loopOffset,
            expected: (window.loopStarted - zero) % 2,
          }), last.zero);
          assert.ok(Math.abs(loop.duration - seconds) < .001);
          assert.ok(Math.abs(loop.offset - loop.expected) < .001, 'Switching to ' + scene + ' preserves the beat');
        }
      }
      const beatHeight = await page.locator('#hook-beat').evaluate(el => el.getBoundingClientRect().height);
      assert.ok(Math.abs(beatHeight - (await page.locator('#hook-steps button').first().boundingBox()).height) < 1);
      await image(page, 'synth-loop-' + width + '.png');
      assert.equal(await score(page), original, 'Auditioning leaves the score intact');
      await activate(page.locator('#hook-add'));
      await editor.waitFor({state: 'hidden'});
      await page.waitForFunction(() => document.querySelector('#field').dataset.scene === 'B');
      const written = await score(page);
      assert.ok(written.includes('/hookp:pluck.frame=k.reg74.human0'), written);
      assert.match(written, /;hookp:3p5\.\./);
      assert.match(written, /\/hooki:filament\./);
      assert.match(written, /\/hooks:shard\./);
      assert.doesNotMatch(written, /:emma|\.words=/);
      assert.match(written, /\.warp68\./);
      await sounding(page);
      await page.locator('#parts [aria-pressed]').filter({hasText: 'hook'}).first().waitFor();
      await image(page, 'synth-score-' + width + '.png');
      await tap(page, 'hook-open');
      await editor.waitFor();
      assert.equal(await page.locator('#hook-add').textContent(), 'Update and play');
      await activate(page.locator('#hook-register [data-register=low]'));
      await activate(page.locator('#hook-add'));
      assert.match(await score(page), /\.reg50\./);
      assert.doesNotMatch(await score(page), /hook2/);
      const low = await score(page);
      if (!touch) {
        await page.reload();
        await ready(page);
        await tap(page, 'more-tools');
        await tap(page, 'hook-open');
        await editor.waitFor();
        await page.locator('#hook-layer').selectOption('hook');
        assert.equal(await page.locator('#hook-scene').inputValue(), 'B');
        assert.ok(await page.locator('#hook-scene').isDisabled());
        assert.match(await page.locator('#hook-register [aria-pressed=true]').textContent(), /Low/);
        await page.locator('#hook-layer').selectOption('');
        await activate(page.locator('#hook-register [data-register=high]'));
        await activate(page.locator('#hook-add'));
        await page.waitForFunction(() => document.querySelector('#field').dataset.score.includes('/hook2p:pluck'));
        const layered = await score(page);
        assert.ok(layered.includes('.reg50.') && layered.includes('.reg74.'));
        await image(page, 'synth-layers.png');
        await page.goBack();
        await page.waitForFunction(text => document.querySelector('#field').dataset.score === text, low);
      }
      await page.goBack();
      await page.waitForFunction(text => document.querySelector('#field').dataset.score === text, written);
      await page.goBack();
      await page.waitForFunction(text => document.querySelector('#field').dataset.score === text, original);
      await tap(page, 'hook-open');
      await editor.waitFor();
      await page.keyboard.press('Escape');
      await editor.waitFor({state: 'hidden'});
      assert.equal(await score(page), original);
      if (!touch) {
        await verifyExport(page);
        assert.equal(await score(page), original, 'Exporting a draft leaves the address untouched');
        await page.reload();
        await ready(page);
        await tap(page, 'more-tools');
        await verifyHookTakesOver(page);
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(foreign, []);
      console.log(JSON.stringify({synthHooks: width, previewPeak: before.peak}));
    } catch (error) {
      await image(page, 'synth-failure-' + width + '.png').catch(() => {});
      console.error({width, errors, foreign, preview: await page.evaluate(() => ({
        count: window.loopCount, time: window.loopClock?.currentTime, state: window.loopClock?.state,
        warp: document.querySelector('#hook-warp')?.value, ready: document.querySelector('#hook-editor')?.dataset.ready,
      })).catch(() => null), status: await page.locator('#hook-status').textContent({timeout: 1000}).catch(() => null)});
      throw error;
    } finally {
      await context.close();
    }
  }
}

// A superseded prompt can resolve after the dialog opens or after Add and play.
// This stand-in ignores cancellation, as a slow provider can do.
async function verifyHookTakesOver(page) {
  const original = await score(page);
  await page.evaluate(() => {
    window.LanguageModel = {
      availability: async () => 'available',
      create: async () => ({
        prompt: (words, {signal}) => new Promise(resolve => {
          window.pendingPrompt = {words, signal, answer: () => resolve('{}')};
        }),
        destroy() {},
      }),
    };
  });
  const words = 'warm piano, industrial techno';
  for (const apply of [false, true]) {
    await page.locator('#prompt').fill(words);
    await tap(page, 'newscore');
    await page.waitForFunction(() => window.pendingPrompt, undefined, {timeout: 5000});
    assert.ok(await page.locator('#newscore').isDisabled());
    await tap(page, 'hook-open');
    await page.locator('#hook-editor[open]').waitFor();
    if (apply) await tap(page, 'hook-add');
    const aborted = await page.evaluate(() => {
      const late = window.pendingPrompt;
      delete window.pendingPrompt;
      late.answer();
      return late.signal.aborted;
    });
    const current = await score(page);
    if (apply) assert.match(current, /\/hookp:pluck/);
    else {
      assert.equal(current, original, 'An earlier prompt must not replace the score under the synth editor');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#prompt').inputValue(), words);
    }
    assert.ok(aborted, 'Opening the synth editor cancels a pending prompt');
    assert.equal(await page.locator('#newscore:disabled, #ideas button:disabled').count(), 0);
  }
}

async function verifyScoreFile(page, control, expected) {
  const [download] = await Promise.all([page.waitForEvent('download', {timeout: 8000}), control.click()]);
  try {
    assert.match(download.suggestedFilename(), /^[a-z0-9-]+\.v19$/i);
    assert.equal(await fs.readFile(await download.path(), 'utf8'), expected);
  } finally {
    await download.delete();
  }
}

async function verifyExport(page) {
  // The export belongs to the draft at the moment the listener clicks.
  // Check a real browser download, including its embedded text and MIDI.
  await tap(page, 'edit');
  await editorAtTitle(page);
  const source = page.getByRole('textbox', {name: 'Score text, one line per part or scene'});
  // Old links with lyric labels must also export offline with their synthesized lead.
  const draft = 'v19.Draft/tempo=178/v:emma.words=go,night/d:kimpact/A=chords:Am;v:1-5-;d.k:x.xx';
  const playing = await score(page);
  const escaped = 'v19.Pulse/auto=off%2Fform=A.A/p:piano/A=chords:C;p:C4E4G4';
  await source.fill(escaped);
  const before = await page.locator('#text').inputValue();
  assert.equal(before.trim(), escaped);
  await tap(page, 'save-score');
  assert.match(await page.locator('#export-status').textContent(), /Remove %/);
  assert.equal(await page.locator('#text').inputValue(), before);
  await source.fill(draft);
  await verifyScoreFile(page, page.locator('#save-score'), draft);
  assert.equal(await score(page), playing);
  const duringRender = page.waitForEvent('download', {timeout: 8000});
  const cancelled = await page.evaluate(() => {
    const button = document.querySelector('#stems');
    button.click();
    document.querySelector('#save-score').click();
    const busy = document.querySelector('#wav').disabled && button.textContent === 'Cancel export';
    button.click();
    return busy && !document.querySelector('#wav').disabled && document.querySelector('#export-status').textContent;
  });
  assert.match(cancelled, /cancelled/);
  const saved = await duringRender;
  try {
    assert.equal(saved.suggestedFilename(), 'draft.v19');
    assert.equal(await fs.readFile(await saved.path(), 'utf8'), draft);
  } finally {
    await saved.delete();
  }
  const receive = async id => {
    const pending = page.waitForEvent('download', {timeout: 60000});
    await tap(page, id);
    const download = await pending;
    const bytes = await fs.readFile(await download.path());
    assert.equal(download.suggestedFilename(), id === 'wav' ? 'draft.wav' : 'draft-stems.zip');
    return bytes;
  };
  const zip = await receive('stems');
  const entries = new Map();
  let pos = 0;
  while (zip.readUInt32LE(pos) === 0x04034b50) {
    const size = zip.readUInt32LE(pos + 18), end = pos + 30 + zip.readUInt16LE(pos + 26);
    const name = zip.toString('ascii', pos + 30, end);
    const start = end + zip.readUInt16LE(pos + 28);
    entries.set(name, zip.subarray(start, start + size));
    pos = start + size;
  }
  assert.equal(zip.readUInt32LE(pos), 0x02014b50);
  assert.equal(entries.get('score.v19').toString(), draft);
  assert.equal(entries.get('score.mid').toString('ascii', 0, 4), 'MThd');
  for (const name of ['00-returns.wav', '01-v.wav', '02-d.wav']) {
    const wav = entries.get(name);
    assert.ok(wav, `Missing ${name} in ${[...entries.keys()]}`);
    assert.equal(wav.readUInt16LE(20), 3);
    if (name === '01-v.wav') {
      assert.ok(wav.subarray(58).some(byte => byte !== 0), 'The guide voice must produce audio without a local take');
    }
    assert.equal(wav.readUInt32LE(46), (entries.get('mix.wav').length - 44) / 4);
  }
  assert.ok((await receive('wav')).equals(entries.get('mix.wav')));
  await image(page, 'stems.png');
  console.log(JSON.stringify({exportFiles: [...entries.keys()], zipBytes: zip.length}));
  await tap(page, 'close');
}

// Measure the first bar in one frame, while the two scene names share the controls.
async function checkLessonCues(page, current, upcoming) {
  const layout = await page.waitForFunction(([current, upcoming]) => {
    const now = document.querySelector('#now'), next = document.querySelector('#next');
    if (!now.textContent.includes(current) || !next.textContent.includes(upcoming)) return false;
    const prompt = document.querySelector('#prompt'), style = getComputedStyle(prompt);
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = style.font;
    const needed = pen.measureText(prompt.placeholder).width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const clipped = [now, next, document.querySelector('#ingredients')]
      .filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map(el => el.id);
    if (needed > prompt.clientWidth + 1) clipped.push('prompt');
    const parts = document.querySelector('.hud.legend').getBoundingClientRect();
    const caption = document.querySelector('.transport-caption').getBoundingClientRect();
    return {clipped, overlap: parts.bottom > caption.top};
  }, [current, upcoming]);
  assert.deepEqual(await layout.jsonValue(), {clipped: [], overlap: false});
}

// The notation follows the clock without taking space from the notes or the scrubber.
async function checkLiveSidebar(page) {
  const layout = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const parts = rect('#parts'), score = rect('#live-score'), seek = rect('#score-seek');
    const body = document.querySelector('#live-body');
    return {
      belowParts: score.top >= parts.bottom && score.left >= parts.left - 1 && score.right <= parts.right + 1,
      besideNotes: !seek.width || score.right < seek.left,
      aboveTransport: score.bottom <= rect('.transport-caption').top,
      readable: body.clientHeight >= 40 && body.scrollWidth <= body.clientWidth + 1,
      clippedSteps: [...body.querySelectorAll('.live-phrase mark:not(:empty)')].filter(mark => {
        const bounds = mark.getBoundingClientRect(), phrase = mark.parentElement.getBoundingClientRect();
        return !bounds.width || bounds.left < phrase.left - 1 || bounds.right > phrase.right + 1 ||
          mark.scrollWidth > mark.clientWidth + 1;
      }).map(mark => mark.textContent),
      compact: [...document.querySelectorAll('#parts button')].every(button => button.offsetHeight >= 24 && button.offsetHeight <= 32),
    };
  });
  assert.deepEqual(layout, {belowParts: true, besideNotes: true, aboveTransport: true, readable: true, clippedSteps: [], compact: true});
}

async function checkDesktopLinks(page) {
  // The desktop app has its own release tag, independent of the browser synth.
  const repo = 'https://github.com/vaportown/vapor-music';
  const release = await page.locator('header a[href*="/releases/tag/"]').getAttribute('href');
  const tag = release.split('/').at(-1);
  assert.match(tag, /^desktop-v\d+\.\d+\.\d+$/);
  assert.equal(release, repo + '/releases/tag/' + tag);
  const feed = await page.request.get(new URL('/music-updates.json', page.url()).href);
  assert.ok(feed.ok());
  const {currentRelease, releases, linux} = await feed.json();
  assert.equal('desktop-v' + currentRelease, tag);
  assert.equal(releases.length, 1);
  assert.equal(releases[0].version, currentRelease);
  for (const [asset, suffix] of [[releases[0].updateTo, 'darwin-arm64.zip'], [linux, 'linux-x64.tar.gz']]) {
    assert.equal(asset.url, repo + '/releases/download/' + tag + '/Vapor-Music-' + suffix);
    assert.match(asset.sha256, /^[0-9a-f]{64}$/);
    assert.ok(asset.size > 0);
  }
  assert.deepEqual(await page.locator('.platform-icon').allTextContents(), ['\uf179', '\uf31a']);
  const download = repo + '/releases/download/' + tag + '/Vapor-Music-';
  const guide = repo + '/blob/' + tag + '/desktop/README.md';
  for (const [suffix, url] of [
    ['.dmg', download + 'darwin-arm64.dmg'], ['.tar.gz', download + 'linux-x64.tar.gz'],
    ['#desktop', '/music/docs#desktop'], ['#agents', '/music/docs#agents'],
  ]) {
    const link = page.locator('header a[href$="' + suffix + '"]');
    assert.equal(await link.getAttribute('href'), url);
    assert.ok(await link.isVisible());
  }
  const docs = await page.request.get(new URL('/music/docs', page.url()).href);
  assert.ok(docs.ok());
  const html = await docs.text();
  assert.ok(!html.includes('__DESKTOP_'));
  for (const [section, anchor] of [['desktop', 'install'], ['agents', 'ask-for-a-take']]) {
    assert.ok(html.includes('id="' + section + '"'));
    assert.ok(html.includes('href="' + guide + '#' + anchor + '"'));
  }
}

async function verifyLessons(browser, watch) {
  const mobile = {viewport: {width: 320, height: 700}, hasTouch: true};
  const context = await browser.newContext(mobile);
  await watch(context);
  try {
    const page = await context.newPage();
    await page.goto(base + '/music/docs#lessons');
    const exercises = page.locator('#lessons a[href^="/music/"]');
    assert.equal(new Set(await exercises.evaluateAll(links => links.map(a => a.pathname))).size, 18);
    const part = await page.locator('#piano-roll + p + p code').innerText();
    assert.equal(part, 'keys:C4+E4+G4+C5...');
    await page.locator('#lessons a[href="/music/piano-roll"]').click();
    await ready(page);
    const roll = await field(page, 'score');
    assert.ok(roll.endsWith('keys:C4+E4+G4+C5'));
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#play').tap();
    await checkLessonCues(page, 'Steps', 'Together');
    await sounding(page);
    await until(page, 60 * 4 / 84);
    await page.locator('#play').tap();
    await page.locator('#edit').tap();
    await page.locator('.cm-content .score-title').waitFor();
    await editorAtTitle(page);
    const editor = page.getByRole('textbox', {name: 'Score text, one line per part or scene'});
    const before = await page.locator('#text').inputValue();
    await editor.fill(before.replace('keys:C4+E4+G4+C5', part));
    await page.waitForFunction(text => document.getElementById('text').value.includes(text), part);
    await page.locator('#apply').tap();
    await page.locator('#close').tap();
    await page.waitForSelector('#editor', {state: 'hidden'});
    await sounding(page);
    assert.equal(await field(page, 'score'), roll + '...');
    assert.equal(await field(page, 'view'), 'roll');
    await page.locator('.roll-3d').waitFor();
    await until(page, 1);
    await drawn(page, '.roll-3d');
    await image(page, 'piano-roll-320.png');
    // The second scene grows as it approaches the keyboard.
    await until(page, 60 * 4 / 84);
    const scene = page.locator('.words .scene').filter({hasText: 'Together'});
    const box = await scene.boundingBox();
    assert.ok(box && box.width > 0 && box.x >= 0 && box.x + box.width <= mobile.viewport.width, `Clipped piano roll scene: ${JSON.stringify(box)}`);
    await page.goto(base + '/music/docs#lessons');
    await page.locator('#lessons a[href="/music/dorian-scale"]').click();
    await ready(page);
    const initial = await field(page, 'score');
    assert.match(initial, /Bb4.*\/Dorian=.*B4/);
    assert.equal(await page.locator('#autoplay').isChecked(), false);
    await page.evaluate(() => document.fonts.ready);
    await tap(page, 'play');
    await checkLessonCues(page, 'Minor', 'Dorian');
    await sounding(page);
    await tap(page, 'play');
    assert.equal(page.url(), base + '/music/dorian-scale');
    await tap(page, 'lesson-open');
    const dialog = page.getByRole('dialog', {name: /Dorian/});
    await dialog.waitFor();
    assert.deepEqual(await dialog.locator('figcaption').allTextContents(), ['D F G A B♭', 'D F G A B']);
    await image(page, 'dorian-lesson-320.png');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'lesson-open');
    assert.equal(await field(page, 'score'), initial);

    // Follow the scale across a rotation with Live score open.
    await page.goto(base + '/music/piano-scales');
    await ready(page);
    await page.evaluate(() => document.fonts.ready);
    await tap(page, 'play');
    await checkLessonCues(page, 'Major', 'Natural');
    await tap(page, 'play');
    await page.locator('.live-toggle').tap();
    await checkPhoneScore(page);
    const overview = page.locator('#score-seek');
    await scrub(page, overview, .5);
    assert.ok(Math.abs(await progress(overview) - .5) < .02);
    await page.setViewportSize({width: 568, height: 320});
    await checkLandscapeScore(page);
    const cue = page.locator('#next');
    assert.ok(await cue.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'The full lesson cue fits');
    await image(page, 'piano-scales-568.png');
    await page.locator('.live-toggle').tap();
    assert.equal(await page.locator('#live-body').isVisible(), false);
    // The piano roll opens with its live notation visible. Its key is available on demand.
    await page.setViewportSize({width: 1280, height: 720});
    await page.goto(base + '/music/piano-roll');
    await ready(page);
    await page.locator('.live-toggle').click({trial: true});
    await tap(page, 'key');
    await page.locator('#keybox').waitFor();
    await tap(page, 'key');
    await page.locator('#keybox').waitFor({state: 'hidden'});
    // At the narrowest sidebar, leave room for a whole chord between a long part name and its sounding pitches.
    await page.setViewportSize({width: 721, height: 680});
    await page.goto(base + '/music/v19.Held-Chord/tempo=90/percussion:k80s/violoncelli:epiano/A=chords:C,Am,F,G;percussion.h:xxxxxxxxxxxxxxxx;violoncelli:KC3+E3+G3+C4');
    await ready(page);
    await page.evaluate(() => document.fonts.ready);
    await tap(page, 'play');
    await page.locator('.live-sounding mark').filter({hasText: 'C3+E3+G3+C4'}).waitFor();
    await checkLiveSidebar(page);
    await page.locator('.live-toggle').press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'live-body');
    await page.setViewportSize(mobile.viewport);

    await page.goto(base + '/music/circle-of-fifths');
    await ready(page);
    await tap(page, 'lesson-open');
    const links = page.locator('#lesson .fifths a');
    assert.equal(await links.count(), 12);
    for (const link of await links.all()) await link.click({trial: true});
    await image(page, 'fifths-320.png');
    const [neighbor] = await Promise.all([context.waitForEvent('page'), links.nth(1).click()]);
    await ready(neighbor);
    assert.match(await field(neighbor, 'score'), /First=key:G;.+=key:D;/);
    await neighbor.close();

    await page.goto(base + '/music/tap-tempo');
    await ready(page);
    // Exercise both the button and the T shortcut. Control only the timestamps,
    // with a pause between readings, so a slow renderer cannot change the beat.
    const tempos = await page.evaluate(() => {
      const results = [];
      for (const t of [0, 600, 4000, 4500, 8000, 8500, 9000, 9600, 13000, 13250]) {
        Object.defineProperty(performance, 'now', {value: () => t, configurable: true});
        try {
          if (t >= 8000 && t < 13000) {
            document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
          } else document.querySelector('#tap-bpm-btn').click();
        }
        finally { delete performance.now; }
        results.push(Number(window.vaporMusic.text.match(/\/tempo=(\d+)/)?.[1] ?? 100));
      }
      return results;
    });
    assert.deepEqual(tempos, [100, 100, 100, 120, 120, 120, 120, 113, 113, 200]);
    assert.equal(await page.locator('#tap-reading').textContent(), 'Measured 240.0 BPM · score 200 BPM');
    assert.doesNotMatch(await page.locator('#meta').textContent(), /C major/);
    await image(page, 'tapped-tempo-320.png');

    await page.goto(base + '/music/dorian-scale?prompt=slow%20jazz');
    await ready(page);
    assert.equal(await page.locator('#prompt').inputValue(), 'slow jazz');
    assert.notEqual(await field(page, 'score'), initial);
    assert.equal(await page.locator('#lesson-pattern').isVisible(), false);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async () => { throw Error('denied'); }}});
    });
    await tap(page, 'share');
    await page.locator('#status').filter({hasText: 'Copy the address'}).waitFor();
    assert.equal(new URL(page.url()).searchParams.has('prompt'), false);
    assert.equal(await score(page), await field(page, 'score'));
  } finally {
    await context.close();
  }
  const withoutScripts = await browser.newContext({...mobile, javaScriptEnabled: false});
  try {
    const page = await withoutScripts.newPage();
    await page.goto(base + '/music/midi-editor');
    await page.locator('noscript article h1').waitFor();
    assert.equal(await page.locator('#play').isVisible(), false);
    assert.equal(await page.locator('#lesson-open').isVisible(), false);
    assert.match(await page.locator('noscript article').innerText(), /import a \.mid file/);
    await image(page, 'midi-instructions-320.png');
  } finally {
    await withoutScripts.close();
  }
}

async function scrub(page, slider, fraction, cancel = false) {
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  assert.ok(box.height >= 44, 'A fingertip fits on the score');
  const x = box.x + box.width * fraction, y = box.y + box.height * .7;
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) {
    await page.touchscreen.tap(x, y);
  } else {
    await page.mouse.move(box.x + 3, y);
    await page.mouse.down();
    await page.mouse.move(x, y, {steps: 5});
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
  }
}

const progress = async slider => Number(await slider.getAttribute('aria-valuenow')) / Number(await slider.getAttribute('aria-valuemax'));

async function verifyComparison(page, query, featured) {
  await query.fill('kora');
  const kora = page.locator('li[data-genre="mande"]');
  assert.ok(await kora.isVisible());
  await query.fill('balafon kora');
  assert.ok(await kora.isVisible());
  await query.fill('shoegaze');
  const demo = featured.find(row => row.genre === 'shoegaze');
  const row = page.locator('li[data-genre="shoegaze"]');
  const compare = row.locator('.compare'), study = row.locator('.study');
  const link = row.locator('.open-score'), picture = row.locator('.roll img');
  const original = '/music/s/' + demo.sha256;
  const start = demo.passage.start;
  assert.notEqual(start, demo.start, 'Exercise an edit away from its listening cue');
  await compare.click();
  assert.equal(await compare.getAttribute('aria-expanded'), 'true');
  assert.equal(await study.locator('.production').textContent(), demo.production);
  assert.equal(await study.locator('.request').textContent(), demo.request);
  assert.equal(Number(await study.getAttribute('data-start')), start);
  assert.equal(await row.locator('.roll').getAttribute('aria-describedby'), await row.locator('.passage').getAttribute('id'));
  const span = await row.locator('.roll').evaluate(el => {
    const score = el.getBoundingClientRect(), region = el.querySelector('.edit-range').getBoundingClientRect();
    return [(region.left - score.left) / score.width, (region.right - score.left) / score.width];
  });
  assert.ok(Math.abs(span[0] - start / demo.performance.seconds) < .001);
  assert.ok(Math.abs(span[1] - demo.passage.end / demo.performance.seconds) < .001);
  const files = study.locator('.score-files a[download]');
  assert.deepEqual(await files.allTextContents(), ['Save A', 'Save B']);
  await verifyScoreFile(page, files.first(), demo.score);
  await verifyScoreFile(page, files.last(), demo.alternate);
  assert.equal(await link.getAttribute('href'), original);
  const alternate = '**/takes/' + await study.getAttribute('data-alternate') + '.txt';
  await page.route(alternate, route => route.fulfill({body: 'v19.Broken'}), {times: 1});
  await compare.press('2');
  await page.locator('#status').filter({hasText: 'retry'}).waitFor();
  assert.equal(await link.getAttribute('href'), original);
  assert.equal(await page.locator('.listen[aria-pressed=true]').count(), 0);
  await compare.press('2');
  await page.waitForFunction(at => {
    const el = document.querySelector('li[data-genre="shoegaze"][data-take="B"] .roll');
    return Number(el?.getAttribute('aria-valuenow')) > at + .1;
  }, start);
  await sounding(page);
  assert.equal(await picture.getAttribute('src'), await picture.getAttribute('data-alternate'));
  assert.equal(await link.getAttribute('href'), sharedPath(demo.alternate));
  await row.locator('.stamp').click();
  const saved = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(saved.includes(' · B · ') && saved.endsWith(sharedPath(demo.alternate)));
  await page.locator('#status').filter({hasText: 'Copied'}).waitFor({state: 'hidden'});
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({width, height: 900});
    await row.evaluate(el => el.scrollIntoView({block: 'start'}));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    const overlap = await row.evaluate(el => {
      const box = selector => el.querySelector(selector).getBoundingClientRect();
      return box('.compare').right > box('.stamp').left;
    });
    assert.ok(!overlap, 'The compare and time buttons need separate hit targets at ' + width);
    await image(page, 'music-comparison-' + width + '.png');
  }
  await study.locator('.brief').click();
  const brief = await page.evaluate(() => navigator.clipboard.readText());
  for (const text of [original, demo.request, demo.production, 'vapor-music demo shoegaze b'])
    assert.ok(brief.includes(text), text);
  await study.locator('summary').click();
  assert.deepEqual(await study.locator('.guide p').allTextContents(), [demo.study.writing, demo.study.sound, demo.study.tryIt]);
  assert.deepEqual(await study.locator('.sources a').evaluateAll(links => links.map(link => link.getAttribute('href'))),
    demo.study.sources.map(source => source.url));
  await study.locator('.exercise').click();
  const exercise = await page.evaluate(() => navigator.clipboard.readText());
  for (const text of [original, demo.study.writing, demo.study.sound, demo.study.tryIt, new URL(demo.study.sources[0].url).href])
    assert.ok(exercise.includes(text), text);
  await study.locator('summary').evaluate(el => el.scrollIntoView({block: 'start'}));
  await image(page, 'music-study.png');
  await study.locator('summary').click();
  await compare.press('1');
  await row.locator('[data-take="A"][aria-pressed="true"]').waitFor();
  assert.equal(await link.getAttribute('href'), original);
  assert.equal(await picture.getAttribute('src'), await picture.getAttribute('data-src'));
  // Switching back while B is in flight must not swap the URL or the thumbnail.
  const held = Promise.withResolvers();
  const requested = page.waitForRequest(alternate);
  await page.route(alternate, async route => {
    await held.promise;
    await route.fulfill({body: demo.alternate});
  }, {times: 1});
  try {
    await compare.press('2');
    await requested;
    await compare.press('1');
  } finally { held.resolve(); }
  await row.locator('.listen[aria-pressed=true]:not([aria-busy])').waitFor();
  await sounding(page);
  assert.equal(await link.getAttribute('href'), original);
  assert.equal(await picture.getAttribute('src'), await picture.getAttribute('data-src'));
  await page.locator('#pause').click();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {configurable: true, value: null}));
  await study.locator('.brief').click();
  assert.equal(await page.locator('#copy-text').inputValue(), brief);
  await page.keyboard.press('Escape');
  await page.locator('#clipboard').waitFor({state: 'hidden'});
  await page.evaluate(() => { delete navigator.clipboard; });
  await compare.click();
  assert.equal(await compare.getAttribute('aria-expanded'), 'false');
  await query.fill('');
}

async function verifyPublished(page, catalog, watch) {
  // Check the actual static files behind the Worker, including the oldest B
  // links. A successful request to the player shell alone proves no redirect.
  for (const {sha256, score} of catalog) {
    const reply = await page.request.get(base + '/music/s/' + sha256, {maxRedirects: 0});
    assert.equal(reply.status(), 308, sha256);
    const destination = sharedPath(score).includes('#') ? '/music/play/?published=' + sha256 : sharedPath(score);
    assert.equal(reply.headers().location, base + destination);
    await reply.dispose();
  }
  const phone = await page.context().browser().newContext({viewport: {width: 320, height: 800}, hasTouch: true, isMobile: true});
  try {
    await watch(phone);
    const direct = await phone.newPage();
    const errors = [];
    direct.on('pageerror', error => errors.push(error.message));
    const longest = catalog.reduce((a, b) => a.score.length > b.score.length ? a : b);
    const {formatTrack, parseTrack} = await import('vapor-music');
    const formatted = formatTrack(parseTrack(longest.score));
    assert.ok(formatted.length > 16384);
    await direct.route('**/music-assets/scores/' + longest.sha256 + '.txt', route => route.fulfill({body: 'v19.Wrong'}), {times: 1});
    await direct.goto(base + '/music/s/' + longest.sha256);
    await direct.locator('#unavailable').waitFor();
    assert.equal(await field(direct, 'score'), null);
    await direct.reload();
    await ready(direct);
    assert.equal(await field(direct, 'score'), formatted);
    assert.equal(direct.url(), base + sharedPath(formatted));
    await direct.reload();
    await ready(direct);
    assert.equal(await score(direct), formatted);
    await direct.locator('#play').tap();
    await sounding(direct);
    await direct.locator('#play').tap();
    await direct.goto(base + '/music#style-footwork');
    const row = direct.locator('#style-footwork');
    await row.locator('.guide[open]').waitFor();
    assert.equal(await direct.locator('.listen[aria-pressed=true]').count(), 0);
    assert.equal(await direct.evaluate(() => document.documentElement.scrollWidth), 320);
    const splitNumbers = await direct.locator('.listen .number').evaluateAll(numbers => numbers.filter(number => {
      const digits = document.createRange();
      digits.selectNodeContents(number);
      return digits.getClientRects().length !== 1;
    }).map(number => number.textContent));
    assert.deepEqual(splitNumbers, [], 'Keep both digits of every track number together');
    await row.locator('.roll img[src]').evaluate(img => img.decode());
    await image(direct, 'music-last-320.png');
    await row.locator('[data-take="B"]').tap();
    await row.locator('[data-take="B"][aria-pressed=true]').waitFor();
    await sounding(direct);
    await direct.locator('#pause').tap();
    await row.locator('.sources').scrollIntoViewIfNeeded();
    await image(direct, 'music-sources-320.png');
    // All five guides are available before the editor loads, even if its script fails.
    await direct.route('**/open/docs.mjs', route => route.abort(), {times: 1});
    await direct.goto(base + '/music/docs#%zz');
    await direct.locator('#media').waitFor();
    assert.equal(await direct.locator('.style-index dt').count(), 52);
    assert.equal(await direct.locator('html').getAttribute('data-docs'), null);
    assert.ok(await direct.locator('#content-button').isHidden());
    for (const selector of ['.guide-index', '#contents'])
      assert.equal(await direct.locator(selector).evaluate(el => getComputedStyle(el).position), 'static');
    assert.match(await direct.locator('#reference').textContent(), /Vapor Music reference/);
    await direct.reload();
    await direct.locator('html[data-docs="ready"] #media').waitFor();
    assert.match(await direct.locator('#media').textContent(), /MIDI/);
    assert.equal(await direct.evaluate(() => document.documentElement.scrollWidth), 320);
    await direct.locator('#media').evaluate(el => el.scrollIntoView({behavior: 'instant'}));
    await image(direct, 'music-recording-320.png');
    assert.deepEqual(errors, []);
  } finally { await phone.close(); }
}

// The full journey plays every A from its opening. Also exercise every B
// from the actual changed bar in the focused library run.
async function verifyEveryEdit(page, featured) {
  for (const demo of featured) {
    const row = page.locator('#style-' + demo.genre);
    await row.locator('.compare').click();
    await row.locator('[data-take="B"]').click();
    await page.waitForFunction(({id, start}) => {
      const row = document.getElementById(id);
      return row.dataset.take === 'B' && row.querySelector('.listen[aria-pressed=true]') &&
        Number(row.querySelector('.roll').getAttribute('aria-valuenow')) > start + .2;
    }, {id: 'style-' + demo.genre, start: demo.passage.start});
    await sounding(page);
    assert.equal(await row.locator('.open-score').getAttribute('href'), sharedPath(demo.alternate));
    const score = await page.request.get(base + sharedPath(demo.alternate));
    assert.equal(score.status(), 200, demo.genre);
    assert.match(await score.text(), /id="field"/);
    await score.dispose();
    assert.equal(await page.locator('.listen[aria-pressed=true]').count(), 1);
    await row.locator('.compare').click();
  }
  await page.locator('#pause').click();
  console.log(JSON.stringify({audibleAlternates: featured.length}));
}

async function run() {
  const browser = await launchMusicBrowser();
  const exceptions = [], foreign = [];
  const watch = async context => {
    await observe(context);
    await synthOnly(context, foreign);
  };
  try {
    const libraryOnly = process.argv.includes('--library');
    if (!libraryOnly && !process.argv.includes('--hooks')) {
      if (!process.argv.includes('--lessons')) {
        const {verifyGuide} = require('./music-guide-journey.cjs');
        await verifyGuide({base, browser, watch, ready, image, sounding, pick, verifyScoreFile});
        assert.deepEqual(foreign, []);
        if (process.argv.includes('--guide')) return;
      }
      await verifyLessons(browser, watch);
    }
    if (process.argv.includes('--lessons')) return;
    if (!libraryOnly) await verifyHooks(browser);
    if (process.argv.includes('--hooks')) return;
    const context = await browser.newContext({viewport: {width: 1280, height: 800}, acceptDownloads: true});
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(base).origin});
    await watch(context);
    const page = await context.newPage();
    page.on('pageerror', error => { exceptions.push(error.message); console.error(error.message); });

    // 1. Open Music from Getting started. The new piece has a link in the address bar.
    await page.goto(base + '/docs/getting-started#related-tools');
    const musicLink = page.locator('a[href="/music"]').filter({hasText: 'Open Vapor Music'}).first();
    try { await musicLink.click({timeout: 15000}); }
    catch (error) {
      throw new Error('Music link in Getting started unavailable: ' + (await page.locator('body').innerText()).slice(0, 500), {cause: error});
    }
    await page.getByRole('heading', {name: 'Style library'}).waitFor();
    assert.equal(await page.locator('canvas').count(), 0);
    await checkDesktopLinks(page);
    const icon = await page.locator('link[rel=icon]').getAttribute('href');
    assert.equal(icon, '/brand/vapor-music.svg');
    const tile = page.locator('h1 img');
    assert.equal(await tile.getAttribute('src'), icon);
    await tile.evaluate(image => image.decode());
    const {demoCatalog} = await import('../apps/web/music/demos.mjs');
    const catalog = await demoCatalog();
    const featured = catalog.filter(demo => !demo.archived);
    assert.equal(featured.length, 53);
    assert.deepEqual(await page.locator('li').evaluateAll(rows => rows.map(row => row.dataset.genre)),
      featured.map(demo => demo.genre));
    assert.equal(await page.locator('[data-score], .roll svg').count(), 0);
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(entry => entry.name.endsWith('.txt'))), false);
    await page.locator('.roll img[src]').first().waitFor();
    assert.ok(await page.locator('.roll img[src]').count() < featured.length);
    assert.deepEqual(await page.locator('li .open-score').evaluateAll(links => links.map(link => link.getAttribute('href'))),
      featured.map(demo => '/music/s/' + demo.sha256));
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({width, height: 900});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      // Wait for Chromium to repaint the viewport after changing its width.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await image(page, 'music-start-' + width + '.png');
    }
    assert.deepEqual(await page.locator('.cue').allTextContents(), featured.map(demo => demo.cue));
    const query = page.locator('#query');
    await verifyComparison(page, query, featured);
    await verifyPublished(page, catalog, watch);
    if (libraryOnly) {
      await verifyEveryEdit(page, featured);
      assert.deepEqual(exceptions, []);
      assert.deepEqual(foreign, []);
      return;
    }
    const styles = page.locator('[data-select-for="family"]');
    await styles.focus();
    await styles.press('ArrowDown');
    const search = page.getByRole('combobox', {name: 'Style'});
    await search.fill('no such style');
    assert.equal(await page.getByRole('option').count(), 0);
    await search.press('/');
    assert.equal(await search.inputValue(), 'no such style/');
    await search.press('Escape');
    assert.ok(await styles.evaluate(button => document.activeElement === button));
    await page.keyboard.press('/');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'query');
    assert.equal(await search.count(), 0);
    assert.equal(await page.locator('li:visible').count(), featured.length);
    await pick(page, 'family', 'shgz', 'Shoegaze');
    assert.equal(await page.locator('li:visible').count(), 1);
    assert.equal(await page.locator('li:visible').getAttribute('data-genre'), 'shoegaze');
    await query.fill('hip hop');
    await page.locator('#empty button').click();
    assert.equal(await styles.innerText(), 'All styles');
    assert.equal(await page.locator('li:visible').count(), featured.length);
    await page.keyboard.press('/');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'query');
    await query.fill('lo-fi');
    assert.equal(await page.locator('li:visible').first().getAttribute('data-genre'), 'lofi');
    await query.fill('hip hop');
    assert.equal(await page.locator('li:visible').first().getAttribute('data-genre'), 'hiphop');
    const hiphop = featured.find(demo => demo.genre === 'hiphop');
    const asset = '**/music-assets/scores/' + hiphop.sha256 + '.txt';
    await page.route(asset, route => route.fulfill({body: 'v19.Wrong-score'}), {times: 1});
    await query.press('Enter');
    await page.locator('#status').filter({hasText: 'retry'}).waitFor();
    assert.equal(await page.locator('.listen[aria-pressed=true]').count(), 0);
    await query.press('Enter');
    await page.waitForFunction(at => Number(document.querySelector('li[data-genre=hiphop] .roll').getAttribute('aria-valuenow')) > at + .1, hiphop.start);
    await sounding(page);
    await query.fill('no such style');
    await page.locator('#pause').click();
    await page.locator('#empty button').click();
    assert.equal(await page.locator('li:visible').count(), featured.length);
    const firstRow = page.locator('li').first(), preview = firstRow.locator('.roll');
    await scrub(page, preview, .35);
    await scrub(page, preview, .78, true);
    assert.ok(Math.abs(await progress(preview) - .35) < .01, 'Escape discards the second drag');
    assert.equal(await page.locator('.listen[aria-pressed=true]').count(), 0);
    await firstRow.locator('.stamp').click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(copied.startsWith('#01 ' + await firstRow.locator('strong').textContent()));
    assert.match(copied, / · \d+:[0-5]\d · Bar \d+ /);
    assert.ok(copied.endsWith('/music/s/' + featured[0].sha256));
    await preview.press('Space');
    await sounding(page);
    await scrub(page, preview, .72);
    await scrub(page, preview, .16);
    await page.waitForFunction(() => {
      const el = document.querySelector('.roll');
      const ratio = Number(el.getAttribute('aria-valuenow')) / Number(el.getAttribute('aria-valuemax'));
      return ratio > .162 && ratio < .25;
    });
    await sounding(page);
    for (const row of (await page.locator('li').all()).slice(1)) {
      await row.locator('.listen').click();
      await page.waitForFunction(() => Number(document.querySelector('li:has(.listen[aria-pressed=true]) .roll')?.getAttribute('aria-valuenow')) > .15);
      await sounding(page);
      assert.equal(await page.locator('.listen[aria-pressed=true]').count(), 1);
    }
    await page.locator('.listen[aria-pressed=true]').click();
    assert.equal(await page.locator('.listen[aria-pressed=true]').count(), 0);
    const demoTitle = await page.locator('li strong').first().textContent();
    const demoBars = JSON.parse(await preview.getAttribute('data-bars'));
    await page.locator('li .open-score').first().click();
    await ready(page);
    assert.equal(await page.locator('#title').textContent(), demoTitle);
    assert.equal(await page.locator('#dj-open:visible, #reroll:visible, .view-switch:visible').count(), 0);
    await checkLiveSidebar(page);
    await image(page, 'music-shared.png');
    const overview = page.locator('#score-seek');
    await scrub(page, overview, .67);
    await page.waitForFunction(() => Number(document.querySelector('#field').dataset.time) > 1);
    assert.ok(Math.abs(await progress(overview) - .67) < .01);
    assert.equal(await field(page, 'playing'), 'false', 'A paused seek stays paused');
    const cueAt = Number(await overview.getAttribute('aria-valuenow'));
    const nextBar = demoBars.find(at => at > cueAt + .01) ?? demoBars.at(-1);
    await overview.press('ArrowRight');
    await page.waitForFunction(target => Math.abs(Number(document.querySelector('#field').dataset.time) - target) < .02, nextBar);
    await overview.press('End');
    assert.ok(await progress(overview) > .67);
    await overview.press('Home');
    await overview.press('Shift+ArrowRight');
    assert.ok(await progress(overview) > 0);
    await overview.press('Home');
    assert.equal(await progress(overview), 0);
    await tap(page, 'more-tools');
    assert.equal(await page.locator('#dj-open:visible, #reroll:visible, .view-switch:visible').count(), 3);
    await checkLiveSidebar(page);
    await page.locator('.live-toggle').press('Enter');
    assert.equal(await page.locator('#live-body').isVisible(), false);
    await page.locator('.live-toggle').press('Space');
    await checkLiveSidebar(page);
    await tap(page, 'more-tools');
    assert.equal(await page.locator('#reroll').isVisible(), false);
    await page.goBack();
    await page.setViewportSize({width: 1280, height: 800});
    await page.getByRole('link', {name: /Play in browser/}).click();
    await ready(page);
    assert.equal(await page.locator('link[rel=icon]').getAttribute('href'), icon);
    assert.equal(await field(page, 'autoplay'), 'false', 'A new listener gets only the written piece');
    await page.waitForURL(url => scoreIn(url).startsWith('v19.'));
    await tap(page, 'history');
    assert.equal(await page.locator('#heard-tracks li').count(), 0, 'Simply opening a piece is not a listen');
    await tap(page, 'close-history');
    const first = await score(page);
    assert.equal(await field(page, 'score'), first, 'The address is the score');
    assert.ok(Number(await field(page, 'notes')) > 20);
    const parts = await page.locator('#parts button').count();
    assert.ok(parts >= 1, 'Every part is named in the legend');
    assert.ok((await page.locator('#title').textContent()).trim().length > 1);
    await tap(page, 'play');
    await page.waitForSelector('#field[data-playing="true"]');
    const peak = await sounding(page);
    await until(page, 2.5);
    await page.locator('#live-score[data-playing="true"] .live-line').first().waitFor();
    const meter = await page.locator('.live-meter').innerText();
    await page.waitForFunction(before => document.querySelector('.live-meter').textContent !== before, meter);
    await page.locator('.live-sounding .live-heard').first().waitFor();
    assert.ok(await page.locator('.live-code mark').count() > 0);
    for (const centers of await page.locator('.live-line').evaluateAll(rows => rows.map(row =>
      [...row.children].map(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; })))) {
      assert.ok(Math.max(...centers) - Math.min(...centers) < 1, 'Pattern, part and sounding note share a center');
    }
    await checkLiveSidebar(page);
    const colours = await drawn(page);
    // Every part that is sounding says so, and names the effects on it.
    assert.ok(await page.locator('#parts button:not(.resting)').count() >= 1);
    // The score view draws scenes and chords on the canvas; the 3D roll, one switch away, names them in words on its floor.
    assert.equal(await field(page, 'view'), 'score', 'The score view is the default picture');
    await scrub(page, overview, .4);
    await page.waitForFunction(() => Number(document.getElementById('field').dataset.time) >
      Number(document.getElementById('score-seek').getAttribute('aria-valuemax')) * .4 + .1);
    assert.equal(await field(page, 'playing'), 'true');
    await sounding(page);
    await page.locator('.view-switch [data-view=roll]').click();
    await page.waitForSelector('main[data-view=roll]');
    assert.equal(new URL(page.url()).searchParams.get('view'), 'roll');
    await page.locator('.words .scene').first().waitFor();
    // A scene can hold its opening chord for several bars without drums.
    const labels = page.locator('.words .scene > i, .words .chord, .words .pad').filter({visible: true, hasText: /\S/});
    assert.ok(await labels.count() >= 1, 'The roll names a chord or drum pad');
    await page.locator('#parts button').first().click();
    await checkLiveSidebar(page);
    await image(page, '01-roll.png');
    await tap(page, 'watch');
    assert.equal(await page.locator('.hud.bottom').isVisible(), false);
    assert.equal(await page.locator('#live-score').isVisible(), false);
    assert.ok(await drawn(page, '.roll-3d') > 30, 'The 3D roll fills the stage');
    await image(page, '01-full-view.png');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#watch').getAttribute('aria-pressed'), 'false');
    assert.equal(await field(page, 'playing'), 'true');
    await page.locator('#parts button').first().click();
    await page.locator('.view-switch [data-view=score]').click();
    await page.waitForSelector('main[data-view=score]');
    await image(page, '01-playing.png');
    // Selecting a part dims the others; selecting it again brings them back.
    await page.locator('#parts button').first().click();
    assert.equal(await page.locator('#parts button[aria-pressed="true"]').count(), 1);
    await page.locator('#parts button').first().click();
    assert.equal(await page.locator('#parts button[aria-pressed="true"]').count(), 0);
    await tap(page, 'play');
    await page.waitForSelector('#field[data-playing="false"]');
    const paused = await time(page), pausedMeter = await page.locator('.live-meter').innerText();
    await page.waitForTimeout(400);
    assert.equal(await time(page), paused, 'Pause holds the clock');
    assert.equal(await page.locator('.live-meter').innerText(), pausedMeter, 'The notation holds with the music');

    // Change the recipe on the desk, audition a generation and keep it under a new name.
    await handPickers(page);
    const rhythm = page.locator('[data-select-for="style"]');
    await rhythm.focus();
    await rhythm.press('Enter');
    const filter = page.getByRole('combobox', {name:'Rhythm & tempo'});
    await filter.fill('zzzzzz');
    await page.getByText('No matching options', {exact:true}).waitFor();
    await filter.press('Escape');
    assert.equal(await rhythm.evaluate(el => el === document.activeElement), true);
    await pick(page, 'style', 'lfi', 'Lo-fi piano');
    await pick(page, 'cross', 'ctyp', 'City pop');
    assert.equal(await score(page), first, 'Choosing the next recipe leaves the current score in place');
    await tap(page, 'newscore');
    await page.waitForSelector('#field[data-playing="true"]');
    await until(page, 1);
    const mix = await score(page);
    assert.equal(await page.locator('#by-hand').evaluate(el => el.open), false, 'Compose dismisses the style controls');
    assert.match(await page.locator('.live-write summary').innerText(), /Engine wrote Lo-fi piano × City pop/);
    assert.notEqual(mix, first);
    assert.match(mix, /drums:brushes\.lag21/);
    assert.match(mix, /lead:(glide|sax|saw|filament)/);
    assert.equal(await page.locator('#recipe').textContent(), 'Lo-fi piano × City pop');
    assert.equal(new URL(page.url()).searchParams.get('mix'), 'lofi.citypop');
    await tap(page, 'rename');
    await page.locator('#piece-name').fill('Midnight cassette');
    const clockBeforeRename = await time(page);
    await tap(page, 'save-name');
    await page.waitForURL(url => scoreIn(url).startsWith('v19.Midnight-cassette/'));
    assert.ok(await time(page) >= clockBeforeRename, 'Naming a piece preserves the playhead');
    const named = page.url();
    assert.equal((await score(page)).split('/').slice(1).join('/'), mix.split('/').slice(1).join('/'));
    await tap(page, 'share');
    await page.waitForFunction(() => document.getElementById('status').textContent === 'Link copied');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), named);
    await page.reload();
    await ready(page);
    assert.equal(await page.locator('#cross').inputValue(), 'citypop');
    await tap(page, 'history');
    assert.equal(await page.locator('#heard-tracks li').count(), 2);
    assert.match(await page.locator('#heard-tracks li').first().innerText(), /Midnight cassette[\s\S]*Lo-fi piano × City pop/);
    await image(page, '09-history.png');
    await page.locator('#heard-tracks li button').last().click();
    await page.waitForURL(url => scoreIn(url) === first);
    await page.waitForSelector('#field[data-playing="true"]');
    // Words guide the composition without travelling in either address.
    await page.locator('#prompt').fill('rainy night, rhodes and brushes');
    assert.equal(await page.locator('#newscore').textContent(), 'Compose & fade');
    await tap(page, 'newscore');
    await page.waitForURL(url => scoreIn(url) !== first, {timeout: 25000});
    await page.waitForFunction(() => /drums:brushes/.test(location.pathname + location.hash) && /epiano/.test(location.pathname + location.hash), null, {timeout: 25000});
    assert.match(await page.locator('#ingredients').textContent(), /heard rainy → lofi/);
    await tap(page, 'share');
    await page.waitForFunction(() => document.getElementById('status').textContent === 'Link copied');
    const shared = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    assert.ok(!shared.searchParams.has('prompt'));
    assert.ok(!new URL(page.url()).searchParams.has('prompt'));
    assert.equal(scoreIn(shared), await score(page));
    assert.equal(await page.locator('#newscore').textContent(), 'New take');
    assert.equal(await page.locator('#style').inputValue(), '', 'Words clear the hand-picked styles');
    // Random rhythm still honors an explicit harmony source.
    await pick(page, 'style', 'rnd', 'Random');
    await pick(page, 'cross', 'ctyp', 'City pop');
    await tap(page, 'newscore');
    await page.waitForURL(url => url.searchParams.get('mix')?.endsWith('.citypop') && scoreIn(url) !== first);
    assert.equal(await page.locator('#style').inputValue(), '');

    // 2. Opting into Autoplay ('fade') prepares the next track on deck. Use a sustained
    // opening under the arpeggios so a written rest cannot masquerade as a dropout.
    await page.goto(base + short + '?mix=hyperpop');
    await ready(page);
    assert.equal(await score(page), short.slice('/music/'.length));
    assert.equal(await field(page, 'autoplay'), 'false');
    await page.locator('.switch').first().click();
    await page.reload();
    await ready(page);
    assert.equal(await field(page, 'autoplay'), 'true', 'Returning listeners keep their preference');
    assert.equal(await field(page, 'automode'), 'fade');
    assert.equal(await field(page, 'scenes'), '2');
    await tap(page, 'play');
    await sounding(page);
    await page.waitForSelector('#deck-bar:not([hidden])', {timeout: 12000});
    assert.equal(await page.locator('#deck-badge').textContent(), 'Auto-DJ');
    const queuedNextTitle = (await page.locator('#deck-title').textContent()).trim();
    assert.ok(queuedNextTitle.length > 0, 'Ahead-of-time Auto-DJ names the incoming track');
    await image(page, '02a-auto-dj-deck.png');
    await page.evaluate(() => {
      const analyser = window.musicAnalyser, samples = new Float32Array(analyser.fftSize);
      window.autoFadePeaks = [];
      window.autoFadeMeter = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let peak = 0;
        for (const s of samples) peak = Math.max(peak, Math.abs(s));
        window.autoFadePeaks.push(peak);
      }, 45);
    });
    await page.waitForURL(url => scoreIn(url).startsWith('v19.') && !scoreIn(url).includes('Short-Walk'), {timeout: 25000});
    await until(page, 0.8);
    const fadeMeter = await page.evaluate(() => {
      clearInterval(window.autoFadeMeter);
      return {count: window.autoFadePeaks.length, minimum: Math.min(...window.autoFadePeaks), maximum: Math.max(...window.autoFadePeaks)};
    });
    assert.ok(fadeMeter.count >= 6 && fadeMeter.minimum > 0.00005 && fadeMeter.maximum < 1.05, 'Continuous master output across Auto-DJ crossfade: ' + JSON.stringify(fadeMeter));
    assert.equal(await field(page, 'playing'), 'true');
    assert.equal((await page.locator('#title').textContent()).trim(), queuedNextTitle);
    assert.equal(new URL(page.url()).searchParams.get('mix'), 'hyperpop');
    assert.doesNotMatch(await score(page), /:emma|\.words=/);
    assert.match(await score(page), /;arp:~(?:relay|coil)/);

    // 2b. Extend score mode in DJ set: the piece writes new scenes onto the current score before it runs out.
    await tap(page, 'dj-open');
    await page.locator('#mode-extend').click();
    await tap(page, 'dj-close');
    assert.equal(await field(page, 'automode'), 'extend');
    await page.goto(base + short);
    await ready(page);
    assert.equal(await field(page, 'automode'), 'extend', 'Extend mode choice persists across navigation');
    await tap(page, 'play');
    await page.waitForSelector('#field[data-grown]', {timeout: 15000});
    const grown = await score(page), written = await field(page, 'grown');
    assert.ok(grown.startsWith('v19.Short-Walk/') && grown.length > short.length - 7 && grown.includes('/' + written + '='), 'The new scene is in the link: ' + grown);
    assert.ok(Number(await field(page, 'scenes')) > 2);
    assert.ok(await page.locator('#timeline button.grown').count() >= 1, 'The timeline marks what autoplay wrote');
    await until(page, 12.6);
    assert.equal(await field(page, 'playing'), 'true', 'The music carries on past where the link used to end');
    assert.equal(await field(page, 'scene'), written);
    const grownPeak = await sounding(page);
    // What autoplay wrote is drawn on the road ahead, not only heard.
    const road = await ahead(page);
    assert.ok(road > .004, 'The new scene is on the roll: ' + road);
    assert.match(await page.locator('.live-write summary').innerText(), /Engine wrote/);
    await page.locator('.live-write summary').click();
    const edit = await page.evaluate(() => ({
      scene: document.querySelector('#field').dataset.grown,
      source: document.querySelector('.live-diff').textContent,
    }));
    assert.ok(edit.source.includes(edit.scene + '='), 'The latest edit contains the latest committed scene');
    await image(page, '02-autoplay.png');
    await page.locator('.live-write summary').click();

    // 3. Autoplay off: the same link plays to its written end and stops there.
    await page.locator('label[for="autoplay"], .switch').first().click();
    await page.waitForSelector('#field[data-autoplay="false"]');
    await page.goto(base + short);
    await ready(page);
    assert.equal(await field(page, 'autoplay'), 'false', 'The choice is remembered');
    await tap(page, 'play');
    await page.waitForSelector('#field[data-playing="true"]');
    await page.locator('#timeline button').last().click();      // jump to the last scene
    await until(page, 8.2);
    await page.waitForFunction(() => document.getElementById('next').textContent === 'Ends here', undefined, {timeout: 15000});
    await image(page, '03-ends.png');
    await page.waitForSelector('#field[data-playing="false"]', {timeout: 20000});
    assert.equal(await score(page), short.slice('/music/'.length), 'Nothing was added');
    assert.equal(await field(page, 'scenes'), '2');

    // Autoplay switched on with five seconds left: too late to join in passing, so the player takes back what it
    // had rendered past the end and the new scene still starts on its downbeat.
    await page.goto(base + short);
    await ready(page);
    await tap(page, 'play');
    await until(page, 7);
    await tap(page, 'more-tools');
    await page.locator('.switch').first().click();
    await page.waitForSelector('#field[data-autoplay="true"][data-grown]', {timeout: 8000});
    const late = await field(page, 'grown');
    assert.ok(await time(page) < 11.5, 'The scene was written before the old ending');
    await until(page, 13);
    assert.equal(await field(page, 'playing'), 'true', 'The music carries on');
    assert.equal(await field(page, 'scene'), late);
    assert.ok(await sounding(page) > .01, 'The scene written late is heard');
    assert.ok(await time(page) < 16, 'The clock did not jump');
    await page.locator('.switch').first().click();
    await page.waitForSelector('#field[data-autoplay="false"]');
    await tap(page, 'play');
    await page.waitForSelector('#field[data-playing="false"]');
    await page.goto(base + short);                       // back to the link as it was written, autoplay off
    await ready(page);

    // A browser with its own language model is asked which way the piece goes; its answer is what gets written.
    const modelled = await browser.newContext({viewport: {width: 1280, height: 800}});
    await watch(modelled);
    await modelled.addInitScript(() => {
      window.musicPrompts = [];
      window.LanguageModel = {
        availability: async () => 'available',
        create: async () => ({prompt: async text => { window.musicPrompts.push(text); return 'I would take number 2.'; }, destroy() {}})
      };
    });
    const guided = await modelled.newPage();
    guided.on('pageerror', error => { exceptions.push(error.message); console.error(error.message); });
    await guided.goto(base + short + '?auto=extend');
    await ready(guided);
    await tap(guided, 'play');
    await guided.waitForSelector('#field[data-grown]', {timeout: 15000});
    const asked = await guided.evaluate(() => window.musicPrompts);
    assert.equal(asked.length, 1);
    assert.match(asked[0], /"Short Walk"[\s\S]*\n1\. \w+: [\s\S]*\n2\. (\w+): /);
    const second = /\n2\. (\w+): /.exec(asked[0])[1];
    assert.equal(await field(guided, 'chosen'), 'model');
    assert.match(await guided.locator('.live-write summary').innerText(), /Browser model chose/);
    assert.ok((await field(guided, 'grown')).startsWith(second), 'The model\u2019s choice was written: ' + await field(guided, 'grown') + ' for ' + second);
    assert.match(await guided.locator('#status').textContent(), /model chose/);
    await modelled.close();
    assert.equal(await field(page, 'grown'), null);
    await page.evaluate(() => globalThis.vaporMusic.setAutoMode('fade'));

    // 4. The score is text. A slip is named as it is typed; a correction plays at once and becomes the link.
    await tap(page, 'edit');
    await page.waitForSelector('#editor:not([hidden])');
    const text = page.locator('#text'), original = await text.inputValue();
    assert.match(original, /^v19\.Short-Walk\ntempo=120\n/);
    assert.match(original, /\nA=chords:C,Am,F,G;\n {2}keys:x---;\n/, 'A scene is spread over lines, one part to a line');
    const source = page.getByRole('textbox', {name: 'Score text, one line per part or scene'});
    await page.locator('.cm-content .score-title').waitFor();
    await editorAtTitle(page);
    await source.fill('v19.Short-Walk\nkeys:epia');
    await source.press('Control+Space');
    await page.getByRole('option', {name: /epiano/}).first().waitFor();
    await source.press('Enter');
    assert.match(await text.inputValue(), /keys:epiano$/);
    await source.fill(original.replace('keys:epiano', 'keys:epianoo'));
    await page.waitForFunction(() => /epianoo/.test(document.getElementById('warnings').textContent));
    await page.getByRole('button', {name: /Line 3 .*epianoo/}).click();
    assert.equal(await page.evaluate(() => getSelection().toString()), 'epianoo');
    await image(page, '04-editor.png');
    const draft = await text.inputValue();
    await tap(page, 'close');
    await tap(page, 'edit');
    await editorAtTitle(page);
    assert.equal(await text.inputValue(), draft, 'Reopening retains unapplied edits');
    const pasted = base + short.replace('keys:epiano', 'keys:epianoo') + '?mix=lofi.citypop';
    await source.fill(pasted);
    await source.press('ControlOrMeta+Enter');
    await page.waitForURL(url => url.pathname === short.replace('keys:epiano', 'keys:epianoo'));
    await page.getByRole('button', {name: /Line 3 .*epianoo/}).waitFor();
    await source.fill(original.replace('tempo=120', 'tempo=96').replace('keys:epiano', 'keys:vibes'));
    await page.waitForFunction(() => !document.getElementById('warnings').children.length);
    await source.press('ControlOrMeta+Enter');
    await page.waitForURL(url => url.pathname.includes('/tempo=96/') && url.pathname.includes('/keys:vibes/'));
    await page.waitForSelector('#field[data-playing="true"]');
    assert.match(await page.locator('#meta').textContent(), /96 bpm/);
    assert.match(await page.locator('.live-write').textContent(), /Your edit[\s\S]*tempo=96/);
    // A link opens the active score. The file uses the editor draft.
    const applied = await text.inputValue();
    assert.match(applied, /^v19\.Short-Walk/);
    await source.fill(applied.replace('Short-Walk', 'Unplayed-Take'));
    await page.waitForFunction(() => document.getElementById('text').value.includes('Unplayed-Take'));
    const download = page.waitForEvent('download');
    await tap(page, 'midi');
    const file = await download;
    assert.equal(file.suggestedFilename(), 'unplayed-take.mid');
    const midi = await fs.readFile(await file.path());
    assert.equal(midi.toString('ascii', 0, 4), 'MThd');
    assert.ok(new URL(page.url()).pathname.startsWith('/music/v19.Short-Walk/'));
    await tap(page, 'copytext');
    await page.waitForFunction(() => document.getElementById('status').textContent === 'Link copied');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.evaluate(() => location.href));
    await tap(page, 'close');
    // Back returns to the link as it was before the edit.
    await page.goBack();
    await page.waitForURL(url => url.pathname === short.replace('keys:epiano', 'keys:epianoo'));
    await page.goBack();
    await page.waitForFunction(expected => decodeURI(location.pathname) === expected, short);
    await page.waitForFunction(() => /120 bpm/.test(document.getElementById('meta').textContent));

    // 5. The guide: the language, a score to try, and the skill for an agent.
    await page.getByRole('link', {name: 'Docs', exact: true}).click();
    await page.waitForURL(base + '/music/docs');
    const released = await page.evaluate(() => ['closedAudio', 'closedWorkers', 'closedGraphics'].map(key => Number(sessionStorage.getItem(key))));
    assert.ok(released.every(n => n >= 1), 'Leaving the player releases audio, workers and graphics: ' + released);
    await page.waitForSelector('html[data-docs="ready"]', {timeout: 20000});
    for (const heading of ['The score language', 'Composing', 'Instruments']) assert.ok(await page.getByRole('heading', {name: new RegExp('^' + heading)}).count(), heading);
    await page.evaluate(() => { window.musicAnalyser = null; });
    await page.locator('#try-play').click();
    const docsPeak = await sounding(page);
    await page.locator('#try-play').click();
    assert.match(await page.locator('#try-open').getAttribute('href'), /^\/music\/v19\.First-Light\//);
    const request = require('../apps/web/src/data/tool-guides.json').music.prompt;
    assert.equal(await page.locator('#setup-prompt').textContent(), request);
    await page.locator('#copy-prompt').press('Enter');
    await page.getByRole('button', {name: 'Copied', exact: true}).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), request);
    await page.locator('#copy-skill').click();
    await page.waitForFunction(() => document.getElementById('copy-skill').textContent === 'Copied');
    const skill = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(skill, /^---\nname: vapor-music\n/);
    assert.match(skill, /v19\./);
    assert.match(skill, /vapor-music demo/);
    assert.match(skill, /demo [a-z]+ notes/);
    await page.locator('#media').waitFor();
    assert.match(await page.locator('#export').innerText(), /media stems mix.wav --out layers/);
    assert.match(await page.locator('#export').innerText(), /media notes line.wav --out take/);
    const pack = page.getByRole('link', {name: 'sample pack example', exact: true});
    assert.equal(await pack.getAttribute('href'), '/music/skill.md');
    const guide = await page.request.get(base + '/music/skill.md');
    assert.equal(guide.status(), 200);
    assert.equal(skill, await guide.text());
    assert.match(skill, /vapor-music pack - --take lead=line[.]wav --chop bits=lead/);
    await page.locator('.cm-content').fill(pasted);
    assert.equal(await page.locator('#try-open').getAttribute('href'), short.replace('keys:epiano', 'keys:epianoo'));
    await page.locator('#try-warnings button').filter({hasText: 'epianoo'}).waitFor();
    await page.locator('#try-play').click();
    await page.waitForFunction(() => document.querySelector('#try-play').textContent === 'Stop');
    await page.locator('#try-play').click();
    await pick(page, 'try-example', 'highwire', 'High Wire');
    assert.match(await page.locator('#try-open').getAttribute('href'), /High-Wire/);
    await page.locator('.cm-content').filter({hasText: '~relay'}).waitFor();
    assert.equal(await page.locator('#hooks, #stems').count(), 2);
    for (const name of ['High Wire', 'Cold Press']) {
      if (name === 'Cold Press') await pick(page, 'try-example', 'coldpress', name);
      await page.locator('.cm-content').filter({hasText: '~relay'}).waitFor();
      assert.equal(await page.locator('#try-warnings li').count(), 0);
      await page.locator('#try-play').click();
      await page.waitForFunction(() => document.querySelector('#try-play').textContent === 'Stop');
      await page.locator('#try-play').click();
    }
    await pick(page, 'try-example', 'glss', 'Glass Hours');
    assert.match(await page.locator('#try-open').getAttribute('href'), /Glass-Hours/);
    await page.locator('.cm-content .score-title').filter({hasText:'Glass-Hours'}).waitFor();
    await image(page, '05-docs.png');
    await page.locator('#try-open').click();
    await ready(page);
    assert.match(await score(page), /^v19\.Glass-Hours\//);

    // 6. Recovery, on a phone: a link with no music in it is shown as text with what is wrong, and New still works.
    const phone = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 2});
    await watch(phone);
    const mobile = await phone.newPage();
    mobile.on('pageerror', error => { exceptions.push(error.message); console.error(error.message); });
    await mobile.goto(base + '/music');
    const family = featured.at(-1).family;
    await pick(mobile, 'family', family, family, true);
    assert.equal(await mobile.locator('li:visible').count(), featured.filter(row => row.family === family).length);
    await mobile.locator('li:visible .highlight').last().tap();
    await sounding(mobile);
    await pick(mobile, 'family', 'bossa', 'Bossa nova', true);
    assert.equal(await mobile.locator('li:visible').count(), 1);
    assert.equal(await mobile.locator('li:visible').getAttribute('data-genre'), 'bossa');
    await mobile.locator('#pause').tap();
    await pick(mobile, 'family', 'all', 'All styles', true);
    const mini = mobile.locator('.roll').first();
    await scrub(mobile, mini, .6);
    assert.ok(Math.abs(await progress(mini) - .6) < .02);
    await mobile.locator('li a').first().click();
    await ready(mobile);
    await scrub(mobile, mobile.locator('#score-seek'), .4);
    assert.ok(Math.abs(await progress(mobile.locator('#score-seek')) - .4) < .02);
    const lost = '/music/v19.Lost-Song/tempo=100/keys:piano';
    await mobile.goto(base + lost);
    await ready(mobile);
    await mobile.waitForSelector('#editor:not([hidden])');
    assert.equal(await field(mobile, 'silent'), 'true');
    assert.equal(decodeURI(new URL(mobile.url()).pathname), lost, 'A damaged link is left as it was written');
    assert.match(await mobile.locator('#warnings').textContent(), /no scenes/);
    assert.match(await mobile.locator('#text').inputValue(), /keys:piano/);
    await image(mobile, '06-recovery.png');
    await mobile.locator('.cm-content').fill('v19.Lost-Song\ntempo=100\nkeys:piano\nA=chords:C,F;\n  keys:x---');
    await tap(mobile, 'apply');
    await mobile.waitForSelector('#field[data-silent="false"][data-playing="true"]');
    await sounding(mobile);
    await tap(mobile, 'close');
    assert.equal(await mobile.locator('#live-body').isVisible(), false, 'Live score starts collapsed on a phone');
    await tap(mobile, 'more-tools');
    await pick(mobile, 'style', 'ambnt', 'Ambient', true);
    await pick(mobile, 'cross', 'sam', 'Same', true);
    await tap(mobile, 'newscore');
    await mobile.waitForSelector('#deck-bar:not([hidden])', {timeout: 8000});
    const deckFitsPhone = await mobile.locator('#deck-bar').evaluate(bar => {
      const box = bar.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth;
    });
    assert.ok(deckFitsPhone, 'On-deck bar fits cleanly within a 390px phone viewport');
    await mobile.waitForURL(url => scoreIn(url).startsWith('v19.') && !scoreIn(url).includes('Lost-Song'), {timeout: 25000});
    await mobile.waitForSelector('#field[data-playing="true"]');
    await until(mobile, 1.5);
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390, 'Nothing spills off a phone');
    await drawn(mobile);
    assert.equal(await mobile.locator('#recipe').textContent(), 'Ambient');
    await image(mobile, '07-phone.png');
    await mobile.locator('.view-switch [data-view=roll]').tap();
    await mobile.waitForSelector('main[data-view=roll]');
    await image(mobile, '07-roll.png');
    await mobile.setViewportSize({width: 320, height: 640});
    await mobile.waitForFunction(() => document.querySelector('.roll-3d')?.width === 640);
    await image(mobile, '07-roll-narrow.png');
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 320);
    await tap(mobile, 'watch');
    await mobile.waitForSelector('main.watching');
    await tap(mobile, 'watch');
    await mobile.locator('.view-switch [data-view=score]').tap();
    const fit = await mobile.locator('#reroll').evaluate(form => Array.from(form.elements).every(control => {
      const box = control.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
    }));
    assert.ok(fit, 'Both style controls and reroll fit a 320px phone');
    await tap(mobile, 'history');
    assert.ok(await mobile.locator('#heard-tracks li').count() >= 2);
    await tap(mobile, 'close-history');
    await image(mobile, '10-narrow.png');
    await tap(mobile, 'edit');
    const mobileSource = mobile.locator('.cm-content');
    await mobileSource.waitFor();
    const stretched = 'v19.Long-Patterns\n' + 'A=chords:C;keys:' + 'x---'.repeat(64) + ';\n  keys:x---'.repeat(25);
    await mobileSource.fill(stretched);
    await tap(mobile, 'close');
    await tap(mobile, 'edit');
    await editorAtTitle(mobile);
    assert.equal(await mobile.locator('#text').inputValue(), stretched);
    await image(mobile, '11-editor-narrow.png');
    const portrait = mobile.viewportSize();
    await mobile.setViewportSize({width: 568, height: 320});
    await mobile.waitForFunction(() => window.innerHeight === 320);
    assert.ok(await mobile.locator('#editor .score-source').evaluate(el => {
      const line = parseFloat(getComputedStyle(el.querySelector('.cm-content')).lineHeight);
      return el.clientHeight >= 3 * line;
    }), 'Keep three lines editable above the export buttons in landscape');
    for (const name of ['apply', 'save-score', 'stems', 'close']) {
      const box = await mobile.locator('#' + name).boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= 320, name);
    }
    await mobile.setViewportSize(portrait);
    await tap(mobile, 'close');
    // An unavailable editing bundle still leaves an editable, playable score.
    if (await mobile.locator('#autoplay').isChecked()) await mobile.locator('.switch').first().click();
    await phone.route('**/open/editor-view.mjs', route => route.abort());
    await mobile.reload();
    await ready(mobile);
    await tap(mobile, 'edit');
    await mobile.locator('#text').fill(short.slice('/music/'.length));
    await tap(mobile, 'apply');
    await mobile.waitForURL(url => decodeURI(url.pathname) === short);
    await phone.unroute('**/open/editor-view.mjs');
    // The player itself fails to arrive: say so and offer to reload the same link.
    const kept = new URL(mobile.url()).pathname;
    await phone.route('**/open/app.mjs', route => route.abort());
    await mobile.reload();
    await mobile.getByRole('button', {name: 'Reload score'}).waitFor();
    await phone.unroute('**/open/app.mjs');
    await mobile.getByRole('button', {name: 'Reload score'}).click();
    await ready(mobile);
    assert.equal(new URL(mobile.url()).pathname, kept);
    // An unknown or retired view parameter falls back to Score and stays playable.
    await mobile.goto(base + short + '?view=avatars');
    await ready(mobile);
    assert.equal(await field(mobile, 'view'), 'score');
    await tap(mobile, 'play');
    await sounding(mobile);

    // 7. A signed link from an earlier edition still opens the desk it was made on.
    await page.goto(base + signed);
    await page.waitForSelector('#field[data-graphics="ready"][data-model]', {timeout: 30000});
    assert.equal(new URL(page.url()).pathname, signed);
    assert.match(await page.locator('script[data-player]').getAttribute('data-player'), /\/runtime\/musicbox\/app\.mjs$/);
    await image(page, '08-signed.png');

    assert.deepEqual(exceptions, []);
    assert.deepEqual(foreign, [], 'The player asks nothing of any other site');
    console.log(JSON.stringify({peak, grownPeak, docsPeak, colours, road, parts, written, midiBytes: midi.length, released, phone: '390x844'}));
    await phone.close(); await context.close();
  } finally {
    try { await Promise.all(browser.contexts().map(context => context.close())); }
    finally { await browser.close(); }
  }
}
module.exports = {launchMusicBrowser, observe, ready, tap, sounding, image, synthOnly};
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
