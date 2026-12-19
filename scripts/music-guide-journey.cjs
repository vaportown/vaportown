// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const assert = require('node:assert/strict');
const {createServer} = require('node:http');
const {once} = require('node:events');

async function verifyExampleDrafts(page, {pick, sounding, image, verifyScoreFile}) {
  const picker = 'try-example';
  const box = page.locator('#try-text');
  const editor = page.locator('.try .cm-content');
  const original = page.locator('#try-original');
  const play = page.locator('#try-play');
  const link = page.locator('#try-open');
  await editor.waitFor();
  const start = await box.inputValue();
  assert.match(start, /tempo=118/);
  assert.equal(await page.locator('#try-example').inputValue(), 'First Light');
  assert.ok(await original.isHidden());
  const slower = start.replace('tempo=118', 'tempo=90');
  await editor.fill(slower);
  await original.waitFor();
  assert.match(await link.getAttribute('href'), /tempo=90/);
  await page.setViewportSize({width:320,height:780});
  await play.click();
  await sounding(page);
  await original.click();
  await page.waitForFunction(() => document.querySelector('#try-original').textContent === 'Stop original');
  await sounding(page);
  assert.match(await link.getAttribute('href'), /tempo=90/);
  assert.equal(await box.inputValue(), slower);
  await verifyScoreFile(page, page.locator('#try-save'), slower.replace(/;\s*\n\s+/g, ';').replaceAll('\n', '/'));
  assert.equal(await original.textContent(), 'Stop original');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await image(page,'music-guide-draft.png');
  await pick(page,picker,'highwire','High Wire');
  assert.equal(await play.textContent(), 'Play');
  assert.ok(await original.isHidden());
  assert.match(await link.getAttribute('href'), /High-Wire/);
  await editor.fill('');
  await pick(page,picker,'firstlight','First Light');
  assert.equal(await box.inputValue(), slower);
  assert.equal(await play.textContent(), 'Play edit');
  assert.ok(await play.isEnabled());
  await pick(page,picker,'highwire','High Wire');
  assert.equal(await box.inputValue(), '');
  assert.ok(await play.isDisabled());
  assert.ok(await original.isEnabled());
  assert.equal(await link.getAttribute('href'), null);
  await pick(page,picker,'firstlight','First Light');
  await page.reload();
  await editor.waitFor();
  assert.equal(await box.inputValue(), start);
  assert.ok(await original.isHidden());
  await page.setViewportSize({width:1280,height:800});
  await page.evaluate(() => window.scrollTo(0,0));
}

async function verifyRooms(page, {sounding, image, pick}) {
  const room = page.locator('#room-test'), picker = page.locator('#room-voice');
  const booth = room.locator('[data-room=booth]'), chamber = room.locator('[data-room=chamber]');
  const link = room.locator('#room-open');
  const first = await link.getAttribute('href');
  assert.match(first, /space=booth\/line:flute\.rev66/);
  const fixture = await picker.evaluate(el => JSON.parse(el.selectedOptions[0].dataset.pair));
  assert.equal(fixture.booth.score.replace('space=booth','space=chamber'),fixture.chamber.score);
  for (const trace of Object.values(fixture)) {
    assert.equal(trace.levels.length,160);
    assert.ok(trace.levels.every(y=>Number.isInteger(y) && y>=0 && y<=32));
  }
  const tail = x => x.levels.slice(100).reduce((a,b)=>a+b,0);
  assert.ok(tail(fixture.chamber) > tail(fixture.booth));
  const start = async button => {
    await button.click();
    await button.locator('line[visibility=visible][transform]').waitFor({state:'attached',timeout:8000});
    await sounding(page);
    assert.ok(await button.locator('line').evaluate(cursor => {
      const style = getComputedStyle(cursor);
      return style.visibility === 'visible' && style.stroke !== 'none' && Number.parseFloat(style.strokeWidth) > 0;
    }));
    assert.equal(await button.getAttribute('aria-pressed'),'true');
  };
  await page.setViewportSize({width:320,height:780});
  await page.locator('#rooms').evaluate(el=>el.scrollIntoView());
  await start(booth);
  await start(chamber);
  assert.equal(await link.getAttribute('href'),first.replace('space=booth','space=chamber'));
  assert.equal(await booth.getAttribute('aria-pressed'),'false');
  assert.ok(await room.evaluate(el=>el.scrollWidth <= el.clientWidth));
  await image(page,'music-booth-320.png');
  await picker.selectOption('violin');
  assert.match(await link.getAttribute('href'), /space=chamber\/line:violin\.rev66/);
  await chamber.locator('line[visibility=visible][transform]').waitFor({state:'attached',timeout:8000});
  await sounding(page);
  await chamber.click();
  assert.equal(await chamber.getAttribute('aria-pressed'),'false');
  await picker.selectOption('kora');
  assert.equal(await room.locator('button[aria-pressed=true]').count(),0);
  await start(booth);
  assert.match(await link.getAttribute('href'), /space=booth\/line:kora\.rev66/);
  await page.setViewportSize({width:1280,height:800});
  await page.locator('#rooms').evaluate(el=>el.scrollIntoView());
  await image(page,'music-kora-1280.png');
  // Saving a draft reports back beside the editor, even after the room test.
  await page.locator('#try-save').click();
  assert.match(await page.locator('#try-status').textContent(), /Download started/);
  assert.ok(await page.locator('#room-status').isHidden());
  await pick(page, 'try-example', 'highwire', 'High Wire');
  assert.ok(await page.locator('#try-status').isHidden());
  await pick(page, 'try-example', 'firstlight', 'First Light');
  await page.locator('#try-play').click();
  assert.equal(await booth.getAttribute('aria-pressed'),'false');
  await page.locator('#try-play').click();
  assert.ok(await page.locator('#room-status').isHidden());
}

// The landing page, guide, score element, and hosted frame all use the
// released worker. Measure the output while the browser is muted.
async function verifyGuide({base, browser, watch, ready, image, sounding, pick, verifyScoreFile}) {
  const context = await browser.newContext({viewport:{width:1280,height:850}});
  const errors = [];
  try {
    await watch(context);
    await context.grantPermissions(['clipboard-read','clipboard-write'], {origin:new URL(base).origin});
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/music');
    await page.locator('#appearance-button').click();
    await page.locator('#appearance select[name=mode]').selectOption('dark');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');

    const audition = page.locator('.audition');
    await audition.getByRole('button', {name:'A · Original'}).click();
    await sounding(page);
    await audition.getByRole('button', {name:'B · Edit'}).click();
    await page.waitForFunction(() => {
      const card = document.querySelector('.audition');
      return card.querySelector('[data-phrase=B][aria-pressed=true]:not([aria-busy])') &&
        parseFloat(card.style.getPropertyValue('--position')) > .5;
    });
    await sounding(page);
    await image(page, 'music-audition.png');
    await audition.getByRole('button', {name:'B · Edit'}).click();
    assert.equal(await page.locator('#pause').isVisible(), false);

    const compositions = page.locator('.composition');
    assert.equal(await compositions.count(), 3);
    const opening = page.getByRole('button', {name:'Play Velvet Weather preview'});
    const piano = page.getByRole('button', {name:'Play Open Window preview'});
    const pad = page.getByRole('button', {name:'Play Open Rooms preview'});
    const openingPath = '/music-assets/scores/' + await opening.getAttribute('data-score') + '.txt';
    const intercept = '**' + openingPath;
    await page.route(intercept, route => route.fulfill({status: 200, body: 'v19.Wrong-Score'}), {times: 1});
    await opening.click();
    await page.locator('#composition-status').filter({hasText:'Audio did not start'}).waitFor();
    assert.equal(await opening.getAttribute('aria-pressed'), 'false');
    await opening.click();
    await sounding(page);
    await piano.click();
    assert.equal(await opening.getAttribute('aria-pressed'), 'false');
    await sounding(page);
    await image(page, 'music-featured-1280.png');
    await page.setViewportSize({width:320,height:850});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    const padHash = await pad.getAttribute('data-score');
    const padPath = '/music-assets/scores/' + padHash + '.txt';
    let releasePad;
    const waiting = new Promise(resolve => { releasePad = resolve; });
    await page.route('**' + padPath, async route => {
      await waiting;
      await route.fulfill({status: 200, body:'v19.Canceled'}).catch(() => {});
    }, {times:1});
    const request = page.waitForRequest(req => req.url().endsWith(padPath));
    await pad.click();
    await request;
    await piano.click();
    releasePad();
    assert.equal(await pad.getAttribute('aria-pressed'), 'false');
    assert.equal(await pad.getAttribute('aria-busy'), null);
    await pad.click();
    await sounding(page);
    await image(page, 'music-featured-320.png');
    await page.getByRole('button', {name:'Pause Open Rooms preview'}).first().click();
    const compositionLink = await page.getByRole('link', {name:'Open score for Open Rooms'}).getAttribute('href');
    assert.equal(compositionLink, '/music/s/' + padHash);
    const scorePage = await context.newPage();
    await scorePage.goto(base + compositionLink);
    await ready(scorePage);
    assert.match(await scorePage.evaluate(() => globalThis.vaporMusic.text), /^v19\.Open-Rooms\//);
    await scorePage.close();
    await page.setViewportSize({width:1280,height:850});

    await page.locator('#copy-brief').click();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /demo highlife b/);
    // A second tap on the same study keeps the hash. It must undo a
    // filter that hid the study in the meantime.
    const follow = audition.locator('a[href^="#style-"]');
    const study = page.locator(await follow.getAttribute('href'));
    await follow.click();
    await study.locator('.compare[aria-expanded=true]').waitFor();
    await page.locator('#query').fill('absent-from-this-set');
    assert.ok(await study.isHidden());
    await follow.click();
    await study.locator('.compare[aria-expanded=true]').waitFor();
    assert.equal(await page.locator('#query').inputValue(),'');
    await page.locator('#destinations a[href="/music/docs"]').click();
    await page.locator('html[data-docs=ready] .cm-content').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    const badLinks = await page.locator('main a[href^="#"]').evaluateAll(links =>
      links.map(a => a.hash).filter(hash => !document.getElementById(hash.slice(1))));
    assert.deepEqual(badLinks, []);
    await page.locator('#appearance-button').click();
    await page.locator('#appearance select[name=mode]').selectOption('light');
    await page.keyboard.press('Escape');
    await verifyExampleDrafts(page, {pick, sounding, image, verifyScoreFile});
    await verifyRooms(page, {sounding, image, pick});
    const score = await page.locator('vapor-score').getAttribute('score');
    const strudel = await page.locator('#strudel a[href^="https://strudel.cc/#"]').getAttribute('href');
    const repl = Buffer.from(decodeURIComponent(new URL(strudel).hash.slice(1)), 'base64').toString();
    assert.equal(repl, await page.locator('#strudel-code').textContent());

    for (const width of [1280,920,780,393,320]) {
      await page.setViewportSize({width,height:800});
      const names = await page.locator('.style-index dt').evaluateAll(rows => rows.map(dt => ({
        id: dt.querySelector('code').textContent,
        time: dt.querySelector('span').textContent,
        pieces: [...dt.children].map(c => {
          const range = document.createRange();
          range.selectNodeContents(c);
          return range.getClientRects().length;
        }),
        href: dt.nextElementSibling.querySelector('a').hash,
      })));
      assert.equal(new Set(names.map(row=>row.id)).size,52);
      for (const {id,time,pieces,href} of names) {
        assert.deepEqual(pieces,[1,1],id + ' at ' + width);
        assert.equal(href,'#style-' + id);
        assert.match(time,/^\d+–\d+ BPM$/);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      const overflow = await page.locator('.table, pre').evaluateAll(tables =>
        tables.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.innerText.slice(0,72)));
      assert.deepEqual(overflow, [], 'Tables and examples at ' + width + ': ' + overflow.join(', '));
      const segments = await page.locator('#split-layers').evaluate(code => {
        // Count lines for each path component, even with soft break points.
        const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
        const counts = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const match of node.data.matchAll(/vapor-music[^/\s]*/g)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            counts.push(range.getClientRects().length);
          }
        }
        return counts;
      });
      assert.deepEqual(segments,[1,1],'Package URL at ' + width);
      const menu = page.locator('#menu-button');
      if (await menu.isVisible()) {
        await menu.press('Enter');
        await page.keyboard.press('Tab');
        assert.ok(await page.evaluate(() => !!document.activeElement.closest('#destinations')));
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'menu-button');
      }
    }
    await page.locator('#content-button').click();
    await page.locator('a[href="#reference-styles-the-composer-knows"]').first().click();
    assert.ok(await page.locator('#contents').isHidden());
    await page.waitForFunction(() => document.getElementById('where').textContent === 'Style reference');
    const heading = page.locator('#reference-styles-the-composer-knows');
    const position = () => heading.evaluate(el => el.getBoundingClientRect().top);
    const y = await position();
    await page.locator('#content-button').click();
    assert.equal(await position(), y, 'Opening the index keeps the heading in place');
    assert.ok(await page.locator('#contents [aria-current]').evaluate(link => {
      const box = link.getBoundingClientRect(), list = link.closest('nav').getBoundingClientRect();
      const name = document.getElementById('where');
      return link.hash === location.hash && box.top >= list.top && box.bottom <= list.bottom
        && name.scrollWidth <= name.clientWidth;
    }));
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'content-button');
    await page.locator('.style-index dt').filter({hasText:'impressionist'}).evaluate(dt => dt.scrollIntoView({block:'center'}));
    await image(page,'music-styles-320.png');
    for (const [id, command] of [['split-layers','media stems mix.wav --out layers'],['find-notes','media notes line.wav --out take']]) {
      const line = await page.locator('#' + id).textContent();
      assert.ok(line.endsWith(command) && !line.includes('\n'));
      await page.locator('[data-copy="' + id + '"]').click();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), line);
    }
    // An error page served with a success status must leave the last
    // command on the clipboard, too.
    const prior = await page.evaluate(() => navigator.clipboard.readText());
    const skill = page.locator('#copy-skill');
    for (const status of [404,200]) {
      await page.route('**/music/skill.md', route => route.fulfill({
        status, body:'<html>Unavailable</html>', contentType:'text/html',
      }), {times:1});
      const fetched = page.waitForResponse(response =>
        response.url().endsWith('/music/skill.md') && response.status() === status);
      await skill.click();
      await fetched;
      await page.waitForFunction(() => {
        const button = document.getElementById('copy-skill');
        return !button.disabled && button.textContent === 'Use the download link';
      });
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), prior);
    }
    await skill.click();
    await page.waitForFunction(() => document.getElementById('copy-skill').textContent === 'Copied');
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^---\nname: vapor-music\n/);
    await page.locator('#menu-button').click();
    await page.locator('#destinations a[href="/music/docs#embed"]').click();
    const player = page.locator('vapor-score');
    const edit = page.locator('#change-bar');
    await player.evaluate(el => el.scrollIntoView({block:'center'}));
    const preview = await page.evaluateHandle(() => window.musicAnalyser.context);
    await player.getByRole('button', {name:'Play'}).click();
    await sounding(page);
    assert.ok(await page.evaluate(ctx => ctx !== window.musicAnalyser.context && ctx.state === 'suspended', preview));
    await preview.dispose();
    assert.equal(await player.evaluate(el => el.revision), 1);
    const failed = await player.evaluate(async el => {
      for (const [text, revision] of [['bad',1],[el.score,0]]) {
        const failure = await el.edit(text,{expectedRevision:revision}).then(()=>false,()=>true);
        if (!failure || el.revision !== 1 || el.state !== 'playing') return false;
      }
      return true;
    });
    assert.ok(failed);
    await edit.click();
    await page.waitForFunction(() => document.querySelector('vapor-score').pending);
    const saveBar = page.locator('#save-bar');
    assert.ok(await saveBar.isDisabled());
    await page.waitForFunction(() => document.querySelector('vapor-score').revision === 2);
    assert.equal(await player.evaluate(el => el.bar),3);
    assert.equal(await player.getAttribute('score'), score.replace('C5B4A4G4','E5D5C5B4'));
    await sounding(page);
    await verifyScoreFile(page, saveBar, score.replace('C5B4A4G4','E5D5C5B4'));
    await image(page,'music-bar-edit.png');
    await edit.click();
    await player.getByRole('button', {name:'Pause'}).click();
    assert.equal(await player.evaluate(el => el.pending), false);
    await player.getByRole('button', {name:'Stop'}).click();
    // A late agent reply for the first score must not overwrite a different
    // song, even though the host reuses its element and starts playback again.
    const other = score.replace('Courtyard','Next').replace('C3,G2,A2,F2','D3,G2,A2,F2');
    await player.evaluate((el, next) => { el.score = next; }, other);
    await player.getByRole('button', {name:'Play'}).click();
    await page.waitForFunction(() => document.querySelector('vapor-score').state === 'playing');
    assert.equal(await player.evaluate(async (el, original) => {
      try { await el.edit(original,{bar:3,expectedRevision:1}); }
      catch (error) { return /revision/.test(error.message) && el.state === 'playing' && el.revision > 2; }
      return false;
    },score),true);
    assert.equal(await player.getAttribute('score'),other);
    await player.getByRole('button', {name:'Stop'}).click();
    await page.locator('[data-copy="embed-code"]').click();
    const snippet = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(snippet,/src="https:\/\/vapor\.town\/music\/embed\/#\/v19\.Courtyard/);

    // Use the copied snippet on a separate host with a different origin.
    const host = await context.newPage();
    host.on('pageerror', e => errors.push(e.message));
    await host.setViewportSize({width:320,height:650});
    const lesson = createServer((req, res) => {
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
      res.end('<!doctype html><title>Music lesson</title>' + snippet.replace('https://vapor.town/', base + '/'));
    });
    try {
      lesson.listen(0,'127.0.0.1');
      await once(lesson,'listening');
      const address = 'http://127.0.0.1:' + lesson.address().port + '/lesson';
      await host.route(address, route => route.continue());
      await host.goto(address);
      assert.notEqual(new URL(host.url()).origin, new URL(base).origin);
    } finally { await new Promise(done => lesson.close(done)); }
    const frame = host.frameLocator('iframe');
    await frame.getByRole('button',{name:'Play'}).click();
    const first = host.frames().find(f => f !== host.mainFrame());
    await sounding(first);
    assert.equal(await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      document.documentElement.scrollHeight <= innerHeight), true);
    const link = frame.getByRole('link',{name:/Edit a copy/});
    assert.equal(await link.getAttribute('href'),base + '/music/' + score);
    await frame.getByRole('button',{name:'Pause'}).click();
    await frame.getByRole('button',{name:'Stop'}).click();
    await first.evaluate(() => { location.hash = '#/v19.%00%'; });
    await frame.getByText(/needs a Vapor Music score/).waitFor();
    assert.ok(await link.isHidden());
    await host.close();

    await page.setViewportSize({width:1280,height:850});
    await page.goto(base + '/music/' + score);
    await ready(page);
    await page.locator('#edit').click();
    await page.locator('#editor .cm-content').fill('v19.Unapplied');
    const draft = await page.locator('#text').inputValue();
    assert.equal(draft.trim(),'v19.Unapplied');
    await page.locator('#embed-score').click();
    assert.equal(await page.locator('#embed-snippet').inputValue(),snippet);
    await page.locator('#embed-copy').click();
    await page.getByText('HTML copied',{exact:true}).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), snippet);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#text').inputValue(),draft);
    // Compact spelling for the snippet must not erase a skipped directive,
    // even when the score contains an escape that needs normalization.
    for (const typo of ['typo', 'typo%20here']) {
      await page.goto(base + '/music/' + score + '/' + typo);
      await ready(page);
      await page.locator('#edit').click();
      await page.locator('#embed-score').click();
      await page.locator('#embed-status').filter({hasText:'Skipped'}).waitFor();
      assert.ok(await page.locator('#embed-snippet').isHidden());
      assert.ok(await page.locator('#embed-copy').isHidden());
      await page.keyboard.press('Escape');
    }
    assert.deepEqual(errors, []);
  } finally { await context.close(); }

  const plain = await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:720}});
  try {
    const page = await plain.newPage();
    await page.goto(base + '/music/docs#reference-styles-the-composer-knows');
    assert.equal(await page.locator('.style-index a').count(),52);
    assert.ok(await page.locator('#media').isVisible());
    assert.ok(await page.locator('#try-play').isHidden());
    assert.ok(await page.locator('#content-button').isHidden());
    for (const selector of ['.guide-index', '#contents'])
      assert.equal(await page.locator(selector).evaluate(el => getComputedStyle(el).position), 'static');
  } finally { await plain.close(); }
  console.log('Music guide, style names, replay, revision, and embedding passed.');
}
module.exports = {verifyGuide};
