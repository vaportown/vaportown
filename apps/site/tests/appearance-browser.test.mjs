// Run after building the site, with Playwright's Chromium and WebKit installed.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { chromium, webkit } from 'playwright-core';
import { serve } from '../serve.mjs';
import { checkSelection } from './segments.mjs';

const site = await serve();
after(() => site.stop());

for (const engine of [chromium, webkit]) describe(engine.name(), () => {
  let browser;
  before(async () => { browser = await engine.launch(); });
  after(async () => browser?.close());

  async function open(t, width, options = {}) {
    const phone = width < 600;
    const page = await browser.newPage({
      viewport: { width, height: 940 }, hasTouch: phone, isMobile: phone,
      colorScheme: 'light', reducedMotion: 'reduce', ...options,
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
    return page;
  }

  for (const width of [320, 440, 1280]) {
    it(`paints both Mac preview labels with scripts off at ${width}px`, async t => {
      const page = await open(t, width, { javaScriptEnabled: false, colorScheme: width === 320 ? 'dark' : 'light' });
      await page.goto(site.url + '/#mac-preview');
      assert.ok(await page.locator('.theme').isHidden());
      const preview = page.getByRole('radiogroup', { name: 'Mac preview' });
      for (const name of ['Window', 'Menu bar']) {
        const label = preview.locator('label').filter({ hasText: name });
        assert.ok((await label.boundingBox()).height >= 44);
        await label.click();
        assert.ok(await preview.getByRole('radio', { name }).isChecked());
        await checkSelection(preview);
      }
    });
  }

  it('keeps the longest header on one line at each breakpoint', async t => {
    const page = await open(t, 320);
    await page.goto(site.url + '/browser');
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 471, 511, 661, 761, 1280]) {
      await page.setViewportSize({ width, height: 740 });
      const fits = await page.locator('.head').evaluate(header => {
        const brand = header.querySelector('.brand').getBoundingClientRect();
        return [...header.querySelectorAll('nav > *')].every(item => {
          const box = item.getBoundingClientRect();
          return !box.width || (box.left >= brand.right && box.right <= innerWidth &&
            Math.abs(box.top - brand.top) < 1 && box.height >= 44);
        });
      });
      assert.ok(fits, `The header wraps or overlaps at ${width}px`);
    }
  });

  it('keeps the chosen theme across pages and follows the system again on request', async t => {
    const page = await open(t, 440);
    await page.goto(site.url + '/');
    const trigger = page.locator('.theme summary');
    const picker = page.getByRole('radiogroup', { name: 'Theme' });
    const screen = page.locator('#iphone .screen');
    const overlay = () => screen.evaluate(el => getComputedStyle(el, '::before').backgroundImage);
    const paper = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    const light = await paper();
    await trigger.tap();
    const box = await picker.boundingBox();
    assert.ok(box.y + box.height <= (await page.locator('h1').boundingBox()).y);
    assert.ok(await picker.getByRole('radio', { name: 'System' }).isChecked());
    await checkSelection(picker);
    await picker.getByText('Dark').tap();
    const dark = await paper();
    assert.notEqual(dark, light);
    assert.match(await overlay(), /-dark\.webp/);
    await checkSelection(picker);
    await page.keyboard.press('Escape');
    assert.ok(await picker.isHidden());
    assert.ok(await trigger.evaluate(el => el === document.activeElement));
    await page.goto(site.url + '/docs');
    assert.equal(await paper(), dark);
    await trigger.tap();
    await picker.getByRole('radio', { name: 'Dark' }).press('ArrowLeft');
    assert.equal(await paper(), light);
    await page.emulateMedia({ colorScheme: 'dark' });
    assert.equal(await paper(), light);
    await picker.getByText('System').tap();
    assert.equal(await paper(), dark);
    await page.goto(site.url + '/');
    await page.emulateMedia({ colorScheme: 'light' });
    assert.equal(await paper(), light);
    assert.match(await overlay(), /-light\.webp/);
  });

  it('ignores a malformed preference and works without storage', async t => {
    const page = await open(t, 1280);
    await page.addInitScript(() => {
      localStorage.setItem('vapor-theme', 'invalid');
      Storage.prototype.setItem = () => { throw new Error('Storage disabled'); };
    });
    await page.goto(site.url + '/browser');
    await page.locator('.products summary').click();
    await page.locator('.theme summary').click();
    assert.ok(await page.locator('.products div').isHidden());
    assert.ok(await page.getByRole('radio', { name: 'System' }).isChecked());
    await page.getByRole('radio', { name: 'Dark' }).check();
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark');
    await page.locator('h1').click();
    assert.ok(await page.locator('.theme .segments').isHidden());
  });
});
