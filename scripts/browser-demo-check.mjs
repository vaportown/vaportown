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
      const click = name => demo.getByRole('button',{name, exact: true}).click({timeout: 3000});
      const status = () => demo.getByRole('status').innerText();
      if (javaScriptEnabled) {
        await click('Return to agent');
        assert.doesNotMatch(await status(), /#184/);
        await click('Try again');
        await click('Continue');
        await check('code');
        await page.keyboard.press('Escape');
        assert.match(await status(), /cancelled/);
        await click('Try again');
        await click('Continue');
        await click('Verify');
        await check('signed-in');
        await click('Return to agent');
        assert.match(await status(), /#184/);
        await check('returned');
        await click('Try again');
        await click('Cancel');
        assert.match(await status(), /cancelled/);
        await page.getByRole('button',{name:'Copy sample request'}).click();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.locator('.vb-prompt p').innerText());
      } else {
        assert.equal(await demo.locator('button:visible').count(), 0);
      }
      assert.match(await page.locator('#install').getAttribute('href'), /-macos\.zip$/);
      await page.close();
    }
  }
} finally { await browser.close(); }
