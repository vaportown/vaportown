// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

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
          assert.deepEqual(await geometry(), before);
          await check(message);
        }
        await toggle('Play demo');
        assert.ok(await demo.evaluate(el => el.getAnimations({subtree:true}).every(a => a.playState === 'running')));
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await demo.getByRole('button', {name:'Play demo'}).waitFor();
        assert.equal(await opacity('.vb-answer'), 1);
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
        assert.equal(await opacity('.gs-chooser'), 0);
      }
      assert.match(await page.locator('#install').getAttribute('href'), /-macos\.zip$/);
      await page.close();
    }
  }
} finally { await browser.close(); }
