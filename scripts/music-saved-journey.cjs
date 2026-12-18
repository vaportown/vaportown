// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// spec[verify app.music.project]
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {dirname, join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchMusicBrowser, observe, ready, sounding, image, synthOnly} = require('./music-journey.cjs');

const pkg = dirname(require.resolve('vapor-music/package.json'));
const cli = join(pkg, 'bin/vapor-music.mjs');
const origin = new URL(process.env.VAPOR_URL || 'http://127.0.0.1:5173').origin;

async function saveTakes() {
  const {openProject, revise} = await import(pathToFileURL(join(pkg, 'studio/project.mjs')));
  const folder = await fs.mkdtemp(join(await fs.realpath(tmpdir()), 'music-handoff-'));
  const panel = {id: 'private-session', host_id: 'private-host', kind: 'session', revision: 7,
    tabs: [{id: 'project', title: 'Status', app: 'forum', pinned: true}]};
  const env = {HOME: folder, PATH: folder, TMPDIR: folder, VAPOR_SESSION_ID: panel.id};
  const read = file => fs.readFile(join(folder, file), 'utf8');
  const inspect = async () => JSON.parse(await read('panel.json'));
  function run(args, input, interrupt = false) {
    const child = spawnSync(process.execPath, [cli, ...args], {
      cwd: folder, env: interrupt ? {...env, INTERRUPT_PIN: '1'} : env,
      input, encoding: 'utf8', timeout: 30000, killSignal: 'SIGKILL'
    });
    if (child.error) throw child.error;
    assert.equal(child.status, interrupt ? 1 : 0, child.stderr);
    return (interrupt ? child.stderr : child.stdout).trim();
  }
  try {
    await fs.symlink(process.execPath, join(folder, 'node'));
    await fs.copyFile(join(__dirname, 'fixtures/music-session.cjs'), join(folder, 'vapor'));
    await fs.chmod(join(folder, 'vapor'), 0o700);
    await fs.writeFile(join(folder, 'panel.json'), JSON.stringify(panel));
    const song = {version: 1, score: 'v19.Spring/tempo=96/keys:epiano/A=chords:Am;keys:1-3-5-3-',
      credits: [{section: 0, part: 'keys', model: 'Private Composer', source: 'self-reported'}]};
    const input = JSON.stringify({...song, draft: 'private-draft', alternatives: ['private-idea']});
    const interrupted = run(['keep', '-'], input, true);
    assert.deepEqual(await inspect(), panel);
    const first = JSON.parse(run(['keep', '-'], input));
    assert.ok(interrupted.includes(first.project) && interrupted.includes(first.wav));
    run(['project', first.project, '--out', 'first.vmusic']);
    const exported = openProject(await read('first.vmusic'));
    assert.deepEqual(exported, song);
    const edit = revise(exported, {score: song.score.replace('1-3-5-3-', '1-5-3-5-')}, {section: 0, part: 'keys'});
    assert.deepEqual(edit.credits, []);
    const second = JSON.parse(run(['keep', '-'], JSON.stringify(edit)));
    assert.notEqual(first.project, second.project);
    assert.notEqual(first.wav, second.wav);
    for (const [take, project] of [[first, song], [second, edit]]) {
      assert.deepEqual(JSON.parse(run(['keep', '-'], JSON.stringify(project))), take);
    }
    const before = await inspect();
    assert.equal(before.tabs.length, 3);
    assert.deepEqual(before.tabs[0], panel.tabs[0]);
    assert.equal(before.focus, before.tabs[2].id);
    const links = [];
    for (const [index, take, project] of [[1, first, song], [2, second, edit]]) {
      const tab = before.tabs[index];
      assert.equal(tab.target, take.project + ':' + take.wav);
      assert.equal(tab.app, 'music');
      assert.equal(tab.pinned, true);
      assert.deepEqual(openProject(await read(take.project)), project);
      const link = run(['link', take.project]);
      assert.equal(link, 'https://vapor.town/music/' + project.score);
      links.push({link, score: project.score});
    }
    assert.deepEqual(await inspect(), before);
    assert.deepEqual(openProject(await read('first.vmusic')), song);
    const example = run(['demo', 'gospel', 'a']);
    assert.ok(example.startsWith('https://vapor.town/music/play/#/v19.') && new URL(example).hash.length > 6144);
    const score = new URL(example).hash.slice(2);
    const text = JSON.stringify({version: 1, score, credits: []});
    const key = 'f_' + createHash('sha256').update(text).digest('hex').slice(0, 26);
    await fs.writeFile(join(folder, key), text, {flag: 'wx'});
    const long = {link: run(['link', key]), score};
    assert.equal(long.link, example);
    assert.deepEqual(await inspect(), before);
    return {links, long};
  } finally {
    // The player must work even after the entire private session is gone.
    await fs.rm(folder, {recursive: true, force: true});
  }
}

// spec[verify app.music.project]
async function play(browser, take, name, touch, recover = false) {
  const {formatTrack, parseTrack} = await import('vapor-music');
  const formatted = formatTrack(parseTrack(take.score));
  const url = new URL(take.link);
  const address = origin + url.pathname + url.hash;
  const context = await browser.newContext(touch
    ? {viewport: {width: 320, height: 780}, hasTouch: true, isMobile: true}
    : {viewport: {width: 1120, height: 740}});
  try {
    const foreign = [], errors = [], documents = [];
    await observe(context);
    await synthOnly(context, foreign);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (request.isNavigationRequest()) documents.push(request.url());
    });
    if (recover) await page.route('**/open/app.mjs', route => route.abort(), {times: 1});
    await page.goto(address);
    if (recover) {
      const retry = page.getByRole('button', {name: 'Reload score'});
      await retry.waitFor();
      assert.equal(page.url(), address);
      await image(page, 'take-reload.png');
      await retry.tap();
    }
    await ready(page);
    assert.equal(await page.locator('#field').getAttribute('data-score'), formatted);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const play = page.locator('#play');
    if (touch) await play.tap();
    else await play.press('Space');
    const peak = await sounding(page);
    await page.waitForFunction(() => Number(document.querySelector('#field').dataset.time) > .15);
    await image(page, 'take-' + name + '.png');
    if (touch) await play.tap();
    else await play.press('Space');
    assert.deepEqual(foreign, []);
    assert.deepEqual(errors, []);
    assert.ok(documents.length >= (recover ? 2 : 1));
    for (const request of documents) assert.equal(request, origin + url.pathname);
    console.log(name, touch ? 'touch' : 'keyboard', 'peak', peak);
  } finally {
    await context.close();
  }
}

async function run() {
  const {links: [original, edit], long} = await saveTakes();
  const browser = await launchMusicBrowser();
  try {
    await play(browser, original, 'original', false);
    await play(browser, edit, 'edit', true, true);
    await play(browser, original, 'original-phone', true);
    await play(browser, edit, 'edit-desktop', false);
    await play(browser, long, 'long', true);
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
