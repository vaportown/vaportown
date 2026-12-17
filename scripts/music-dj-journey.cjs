// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The unmuted signal is measured before the pinned browser mutes its physical output.
const assert = require('node:assert/strict');
const {mkdtemp, writeFile, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {launchMusicBrowser, observe, ready, sounding, image} = require('./music-journey.cjs');

const base = process.env.VAPOR_URL || 'http://127.0.0.1:5173';
const first = 'v19.Night-Bus/tempo=120/key=C/human=0/pad:warm/A=bars:16;chords:C;pad:x';
const cli = path.join(path.dirname(require.resolve('vapor-music/package.json')), 'bin/vapor-music.mjs');
const command = (args, input) => execFileSync(process.execPath, [cli, ...args], {input, encoding:'utf8'}).trim();

// Make the audio clock cross the cue before its JS marker. The real mixer
// publishes state synchronously on admission, keeps it on refusal, and marks
// pauses, seeks, device interruptions, and superseded cues as replaced.
async function checkLateCue(page) {
  const result = await page.evaluate(async score => {
    const entry = new URL(document.querySelector('script[data-player]').dataset.player, location.href);
    const {createDjDesk} = await import(new URL('dj-desk.mjs', entry));
    const {check} = await import(new URL('../check.mjs', entry));
    const incoming = score.replace('Night-Bus', 'Sunrise');
    const alternate = score.replace('Night-Bus', 'Midday');
    const {createDjSession} = await import(new URL('dj-session.mjs', entry));
    const other = createDjSession();
    const switched = [];
    let didEvict, timer;
    const evicted = new Promise(resolve => { didEvict = resolve; });
    let late = false, finish;
    const playback = {
      playing:true, time:0, transitionState:null, transitionProgress:null,
      transition(text, plan) {
        if (late) return Promise.resolve({status:'failed'});
        if (this.transitionState) retire('cancelled');
        this.transitionProgress = {phase:'scheduled', startsIn:5, progress:0};
        this.transitionState = {phase:'scheduled', text, plan};
        desk.changed(this.transitionState);
        return new Promise(resolve => { finish = resolve; });
      },
    };
    const desk = createDjDesk({
      playback, current:()=>({score, performance:check(score).performance}),
      switchTo:next=>switched.push(next.title), announce() {},
      onEvict() { retire('complete'); didEvict(); },
    });
    function retire(phase) {
      const state = {...playback.transitionState, phase, replaced:phase === 'cancelled'};
      playback.transitionState = playback.transitionProgress = null;
      desk.changed(state);
      finish({...state, status:phase});
    }
    const queue = score => desk.queue(score, '', 'Generator', true, {origin:'auto', replace:true}).status;
    try {
      const {status} = await desk.session.claim();
      const initial = queue(incoming);
      // Replacement of an earlier cue, including a replay of the same score.
      const replacement = queue(incoming);
      await Promise.resolve();
      late = true;
      const refused = queue(alternate);
      await Promise.resolve();
      playback.transitionProgress = {phase:'mixing', startsIn:0, progress:.2};
      desk.refresh();
      const mixing = desk.phase;
      const brief = await desk.session.context();
      const during = queue(alternate);
      const disabled = document.getElementById('newscore').disabled;
      retire('complete');
      late = false;
      queue(incoming);
      desk.changed({phase:'mixing', text:incoming});
      retire('cancelled');
      // A seek or Apply can synchronously flush a previous handoff inside
      // load(). Its own choice wins. Pausing on eviction follows the audio.
      queue(incoming);
      desk.beforeLoad();
      retire('complete');
      await Promise.resolve();
      queue(alternate);
      const takeover = await other.claim({steal:true});
      await Promise.race([evicted, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('The old deck kept the audio lock')), 5000);
      })]);
      return {status, initial, replacement, refused, mixing, next:brief.context?.upNext?.title,
        takeover:takeover.status,
        phase:brief.context?.upNext?.phase, during, disabled, switched, idle:desk.phase,
        pending:desk.pending, enabled:!document.getElementById('newscore').disabled};
    } finally { clearTimeout(timer); other.close(); desk.session.close(); }
  }, first);
  assert.deepEqual(result, {status:'owner', initial:'queued', replacement:'queued', refused:'rejected',
    mixing:'mixing', next:'Sunrise', phase:'mixing', during:'rejected', disabled:true,
    takeover:'owner', switched:['Sunrise','Midday'], idle:'idle', pending:false, enabled:true});
}

async function run() {
  const browser = await launchMusicBrowser(), dir = await mkdtemp(path.join(tmpdir(), 'vapor-dj-'));
  const context = await browser.newContext({viewport:{width:1100,height:780}});
  const errors = [];
  try {
    await observe(context);
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(base).origin});
    const owner = await context.newPage();
    await owner.goto(base + '/music/' + first); await ready(owner);
    if (await owner.locator('#autoplay').isChecked()) await owner.locator('.switch').click();
    await owner.locator('#play').click(); await sounding(owner);
    await owner.locator('#more-tools').click();
    await owner.locator('#dj-open').click();
    await owner.locator('#dj-copy').click();
    await owner.getByText('Agent brief copied.', {exact:true}).first().waitFor();
    const brief = await owner.evaluate(async () => JSON.parse(await navigator.clipboard.readText()));
    assert.equal(brief.title, 'Night Bus'); assert.equal(brief.tempo, 120); assert.ok(brief.sessionId);
    // The last score plays without warnings, but preserving its escape
    // would leave a backslash in the address after a successful mix.
    const unsafe = [first + '/..', first + '/%2e%2e', 'v19.Test\\Title/p:piano/A=chords:C;p:%434;bars:8'];
    for (const [i, score] of unsafe.entries()) {
      const refused = await owner.evaluate(request => vaporMusic.submit(request), {
        version:1, sessionId:brief.sessionId, requestId:'unsafe-path-' + i, score,
      });
      assert.equal(refused.status,'rejected');
      assert.equal(await owner.evaluate(async () => (await vaporMusic.context()).context.upNext), null);
    }
    // The guide's editable example must not play over the active set.
    const guide = await context.newPage();
    await guide.goto(base + '/music/docs#change-bar-example');
    const example = guide.locator('vapor-score');
    const audition = example.getByRole('button', {name:'Play'});
    await audition.click();
    await guide.locator('#edit-result').filter({hasText:'other tab'}).waitFor();
    assert.equal(await example.evaluate(el => el.state), 'idle');
    assert.equal(await owner.evaluate(() => vaporMusic.playback.playing), true);
    const file = path.join(dir, 'brief.json'); await writeFile(file, JSON.stringify(brief));
    const generated = command(['new','--context',file,'--style','ambient','--seed','59']);
    const written = JSON.parse(command(['dj-context', generated]));
    assert.equal(written.tempo, brief.tempo); assert.equal(written.key, brief.key);
    // An agent-written compatible, sustained arrangement makes silence during a handoff measurable.
    const next = 'v19.Last-Train/tempo=' + brief.tempo + '/key=' + brief.key + '/human=0/pad:warm/bass:sub/B=bars:16;chords:C;pad:x;bass:1';
    const link = new URL(command(['submit','-','--context',file,'--id','train-1'], next));
    const target = base + link.pathname + link.search + link.hash;
    await owner.evaluate(() => {
      const analyser = window.musicAnalyser, samples = new Float32Array(analyser.fftSize);
      window.djPeaks = [];
      window.djMeter = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let peak = 0;
        for (const s of samples) peak = Math.max(peak, Math.abs(s));
        window.djPeaks.push(peak);
      }, 40);
    });
    const courier = await context.newPage();
    await courier.goto(target); await courier.locator('#dj-response[data-status=queued]').waitFor();
    assert.equal(await courier.evaluate(() => !!globalThis.vaporMusic || !!window.musicAnalyser), false);
    await owner.locator('#dj-up-next').filter({hasText:'Last Train'}).waitFor();
    await image(owner, '01-on-deck.png');
    const ack = await owner.evaluate(request => vaporMusic.submit(request), {
      version:1, sessionId:brief.sessionId, requestId:'train-1', score:next,
    });
    assert.equal(ack.status,'queued'); assert.equal(ack.plan.strategy,'blend'); assert.ok(ack.plan.duration >= 2);
    await courier.reload(); await courier.locator('#dj-response[data-status=queued]').waitFor();
    await image(courier,'02-receipt.png');
    await owner.waitForURL(url => url.pathname.startsWith('/music/v19.Last-Train/'), {timeout:35000});
    await owner.waitForFunction(() => Number(document.querySelector('#field').dataset.time) >= 1);
    assert.equal(await owner.locator('#field').getAttribute('data-playing'),'true');
    const meter = await owner.evaluate(() => {
      clearInterval(window.djMeter);
      return {count: djPeaks.length, minimum: Math.min(...djPeaks), maximum: Math.max(...djPeaks)};
    });
    assert.ok(meter.count > 8 && meter.minimum > .0001 && meter.maximum < 1.01, 'Sustained audio across the cue: ' + JSON.stringify(meter));
    await sounding(owner);
    await owner.locator('#dj-current').filter({hasText:'Last Train'}).waitFor();
    await image(owner,'03-mixed.png');

    const preview = await context.newPage();
    const generatedURL = new URL(generated);
    await preview.goto(base + generatedURL.pathname + generatedURL.hash); await ready(preview);
    assert.equal(await preview.locator('#field').getAttribute('data-playing'),'false');
    assert.equal((await preview.evaluate(() => vaporMusic.context())).sessionId,brief.sessionId);
    await preview.locator('#play').click();
    await owner.getByRole('button',{name:'Cancel mix'}).waitFor();
    assert.equal(await preview.evaluate(() => vaporMusic.playback.playing),false);
    await owner.getByRole('button',{name:'Cancel mix'}).click();
    await owner.locator('#dj-up-next').filter({hasText:'No track queued'}).waitFor();
    // Move a long library score through the CLI, courier, and playing tab.
    const {demoCatalog} = await import('../apps/web/music/demos.mjs');
    const long = (await demoCatalog()).find(row => !row.archived && row.score.length > 16384);
    const route = new URL(command(['submit','-','--context',file,'--id','album-2'], long.score));
    assert.equal(route.pathname, '/music/play/');
    assert.equal(route.hash, '#/' + long.score);
    await courier.goto(base + route.pathname + route.search + route.hash);
    await courier.locator('#dj-response[data-status=queued]').waitFor();
    assert.equal(await courier.locator('#dj-preview').evaluate(a => a.hash), route.hash);
    await owner.locator('#dj-up-next').filter({hasText:long.track.title}).waitFor();
    await owner.getByRole('button',{name:'Cancel mix'}).click();
    await owner.locator('#dj-up-next').filter({hasText:'No track queued'}).waitFor();
    await owner.locator('#dj-close').click(); await owner.locator('#play').click();
    await owner.waitForSelector('#field[data-playing=false]');
    await courier.reload(); await courier.locator('#dj-response[data-status=stale]').waitFor();
    await image(courier,'04-ended-session.png');
    await audition.click();
    await sounding(guide);
    await guide.locator('#change-bar').click();
    assert.equal(await example.evaluate(el => el.pending),true);
    // A full player can take over the guide. Eviction cancels the edit.
    await preview.locator('#play').click(); await sounding(preview);
    await guide.waitForFunction(() => document.querySelector('vapor-score').state === 'paused');
    assert.equal(await example.evaluate(el => el.pending),false);
    assert.equal(await example.evaluate(el => el.revision),1);
    await guide.close();
    const newBrief = await preview.evaluate(() => vaporMusic.context());
    assert.equal(newBrief.status,'active'); assert.notEqual(newBrief.sessionId,brief.sessionId);
    const blocked = await context.newPage();
    await blocked.addInitScript(() => Object.defineProperty(navigator, 'locks', {value:undefined}));
    await blocked.goto(base + '/music/' + first);
    await ready(blocked);
    await blocked.locator('#play').click();
    await blocked.locator('#status').filter({hasText:'reserve audio'}).waitFor();
    assert.equal(await blocked.evaluate(() => vaporMusic.playback.playing),false);
    await preview.close();
    await owner.locator('#play').click();
    await owner.waitForSelector('#field[data-playing=true]');
    const preFreezeSession = (await owner.evaluate(() => vaporMusic.context())).sessionId;
    assert.notEqual(preFreezeSession, newBrief.sessionId);

    // 5. Frozen background tab recovery (Chrome/Safari iOS): owner holds Web Lock while its channel stops replying;
    // pressing Play in a foreground phone tab steals audio cleanly and fences the frozen tab when it wakes.
    await owner.addInitScript(() => {});
    await owner.evaluate(() => {
      // Simulate iOS WebKit freezing background tab BroadcastChannel delivery while keeping Web Locks held.
      const origPost = BroadcastChannel.prototype.postMessage;
      window.__restoreChannel = () => { BroadcastChannel.prototype.postMessage = origPost; };
      BroadcastChannel.prototype.postMessage = function () {};
    });
    const mobileTab = await context.newPage();
    await mobileTab.setViewportSize({width: 390, height: 844});
    await mobileTab.goto(base + '/music/' + first);
    await ready(mobileTab);
    await mobileTab.locator('#play').click();
    await mobileTab.waitForSelector('#field[data-playing=true]', {timeout: 8000});
    const takeoverPeak = await sounding(mobileTab);
    assert.ok(takeoverPeak > 0.002, 'Foreground phone tab plays audibly after taking over from frozen holder');
    const statusText = await mobileTab.locator('#status').textContent();
    assert.doesNotMatch(statusText, /could not receive a track/i);
    const stolenBrief = await mobileTab.evaluate(() => vaporMusic.context());
    assert.equal(stolenBrief.status, 'active');
    assert.notEqual(stolenBrief.sessionId, preFreezeSession);
    await owner.evaluate(() => window.__restoreChannel?.());
    await owner.waitForFunction(() => !vaporMusic.playback.playing, undefined, {timeout: 5000});
    await image(mobileTab, '05-frozen-takeover.png');
    await mobileTab.close();
    await checkLateCue(owner);

    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({strategy:ack.plan.strategy, overlap:ack.plan.duration, meter, takeoverPeak, errors}));
  } finally {
    await context.close(); await browser.close(); await rm(dir,{recursive:true,force:true});
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
