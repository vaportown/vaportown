// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

// Sample the paused timeline so a slow test runner cannot miss a click.
async function checkClicks(demo) {
  const tracks = demo.getAnimations({subtree:true});
  await Promise.all(tracks.map(track => track.ready));
  const arrow = demo.querySelector('.vb-pointer svg');
  const ring = demo.querySelector('.vb-pulse');
  const seek = time => {
    for (const track of tracks) track.currentTime = time;
    return new DOMPoint(2, 2).matrixTransform(arrow.getScreenCTM());
  };
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (const [time, selector] of [[2200, '.gs-choice'], [5100, '.vb-return']]) {
    const target = demo.querySelector(selector);
    const start = seek(time - 1100);
    let last = start;
    for (let t = time - 1060; t <= time - 180; t += 40) {
      const tip = seek(t);
      if (distance(last, tip) > 28) throw new Error('Pointer jumped before ' + selector);
      last = tip;
    }
    const width = target.getBoundingClientRect().width;
    const arrowWidth = arrow.getBoundingClientRect().width;
    const tip = seek(time);
    const box = target.getBoundingClientRect();
    const pulse = ring.getBoundingClientRect();
    if (distance(start, tip) < 120 || distance(last, tip) > 1 ||
        tip.x < box.left || tip.x > box.right || tip.y < box.top || tip.y > box.bottom ||
        box.width >= width || arrow.getBoundingClientRect().width >= arrowWidth) {
      throw new Error('Missed press on ' + selector);
    }
    const center = {x: pulse.x + pulse.width / 2, y: pulse.y + pulse.height / 2};
    if (Number(getComputedStyle(ring).opacity) < .99 || distance(tip, center) > 1) {
      throw new Error('Missing or misplaced click ring on ' + selector);
    }
    const release = seek(time + 100);
    if (distance(tip, release) > 1 || ring.getBoundingClientRect().width <= pulse.width) {
      throw new Error('Expected the ring to expand around a fixed tip on ' + selector);
    }
  }
}

const root = process.env.VAPOR_URL;
const dir = process.env.VLINT_WALK_DIR;
if (dir) await mkdir(dir, {recursive: true});
const browser = await chromium.launch();
try {
  for (const width of [1440, 1024, 768, 390, 320]) {
    for (const javaScriptEnabled of [true, false]) {
      const page = await browser.newPage({viewport: {width, height: 900}, javaScriptEnabled,
        colorScheme: [320, 1440].includes(width) ? 'dark' : 'light', permissions: ['clipboard-read','clipboard-write']});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', req => { if (new URL(req.url()).origin !== new URL(root).origin) errors.push(req.url()); });
      await page.goto(new URL('/browser', root).href);
      await page.evaluate(() => document.fonts.ready);
      const check = async (state) => {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        assert.deepEqual(errors, []);
        if (dir) await page.screenshot({path: dir + '/' + width + '-' + state + '.png', fullPage: true});
      };
      await check(javaScriptEnabled ? 'start' : 'static');
      const demo = page.locator('#example');
      // spec[verify ui.design.site-and-app]
      assert.match(await demo.locator('.vb-url').innerText(), /^https:\/\/docs\.google\.com\//);
      assert.equal(await demo.locator('.vb-message small').innerText(), 'Work');
      const favicon = demo.locator('.vb-tabs span > svg');
      assert.equal(await favicon.innerHTML(), await demo.locator('.gs-title > svg').innerHTML());
      const hues = await demo.locator('.vb-sidebar > span:not(.vb-system) > svg').evaluateAll(
        icons => icons.map(icon => getComputedStyle(icon).color));
      assert.equal(new Set(hues).size, 4);
      const toggle = name => demo.getByRole('button',{name, exact: true}).click();
      const opacity = selector => demo.locator(selector).first().evaluate(el => Number(getComputedStyle(el).opacity));
      // Measure in document coordinates so scrolling to the prompt has no effect.
      const geometry = () => page.evaluate(() =>
        ['#example', '.vb-window', '.gs-cells', 'figcaption', '.vb-guide', '.vb-prompt', '.vb-prompt p', '.vb-prompt button'].map(selector => {
          const {x,y,width,height} = document.querySelector(selector).getBoundingClientRect();
          return [x, y + scrollY, width, height];
        }));
      const before = await geometry();
      assert.equal(await demo.locator('input,form,iframe,.vb-window button').count(), 0);
      if (javaScriptEnabled) {
        await toggle('Pause demo');
        await demo.evaluate(checkClicks);
        for (const [fraction, message] of [[.1,'ask'], [.4,'ready'], [.8,'answer'], [1.1,'ask']]) {
          await demo.evaluate(async (el, t) => {
            const tracks = el.getAnimations({subtree:true});
            if (!tracks.length) throw new Error('Missing loop');
            await Promise.all(tracks.map(a => a.ready));
            for (const a of tracks) {
              if (a.playState !== 'paused') throw new Error('Pause failed');
              a.currentTime = a.effect.getTiming().duration * t;
            }
          }, fraction);
          assert.equal(await opacity('.vb-' + message), 1);
          assert.equal(await opacity('.gs-chooser'), Number(message === 'ask'));
          assert.equal(await opacity('.gs-after'), Number(message === 'answer'));
          assert.equal(await opacity('.vb-actions'), Number(message !== 'answer'));
          assert.equal(await opacity('.vb-tabs .vb-signal'), Number(message !== 'answer'));
          assert.equal(await opacity('.vb-request .vb-signal'), Number(message !== 'answer'));
          assert.equal(await opacity('.vb-result'), Number(message === 'answer'));
          assert.equal(await favicon.isVisible(), true);
          assert.deepEqual(await geometry(), before);
          await check(message);
        }
        await toggle('Play demo');
        assert.ok(await demo.evaluate(el => el.getAnimations({subtree:true}).every(a => a.playState === 'running')));
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await demo.getByRole('button', {name:'Play demo'}).waitFor();
        assert.equal(await opacity('.vb-answer'), 1);
        assert.equal(await opacity('.vb-signal'), 0);
        assert.equal(await opacity('.vb-finished'), 1);
        assert.equal(await opacity('.vb-pointer'), 0);
        assert.deepEqual(await geometry(), before);
        const copy = page.getByRole('button',{name:'Copy sample request'});
        const prompt = await page.locator('.vb-prompt p').innerText();
        await copy.click();
        await copy.getByText('Copied', {exact:true}).waitFor();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), prompt);
        assert.deepEqual(await geometry(), before);
        await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {value: {
          writeText: async () => { throw new Error('Denied'); },
        }}));
        await copy.click();
        await copy.getByText('Selected', {exact:true}).waitFor();
        assert.equal(await page.evaluate(() => getSelection().toString()), prompt);
        assert.deepEqual(await geometry(), before);
        if (width === 390) {
          await copy.getByText('Copy', {exact:true}).waitFor();
          assert.deepEqual(await geometry(), before);
        }
      } else {
        assert.equal(await demo.locator('button:visible').count(), 0);
        assert.equal(await opacity('.vb-answer'), 1);
        assert.equal(await opacity('.vb-signal'), 0);
        assert.equal(await opacity('.vb-finished'), 1);
        assert.equal(await opacity('.vb-pointer'), 0);
        assert.equal(await opacity('.gs-chooser'), 0);
      }
      assert.match(await page.locator('#install').getAttribute('href'), /-macos\.zip$/);
      await page.close();
    }
  }
} finally { await browser.close(); }
