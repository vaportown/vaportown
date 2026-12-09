// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import {createDjSession} from '../../apps/web/music/open/dj-session.mjs';

const tick = () => new Promise<void>(done => setImmediate(done));
type Packet = {type: string; [key: string]: unknown};

function profile(seed: number, useStorage = false) {
  let state = seed >>> 0;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0);
  const peers = new Map<Channel, string>();
  const documents = new Map<string, ReturnType<typeof tab>>();
  const frozenTabs = new Set<string>();
  const deferredOnWake = new Map<string, Array<() => void>>();
  const stored = new Map<string, string>();
  let holder = '', breakHeldLock: (() => void) | null = null, serial = 0, dropReplies = false;
  let now = 0, nextTimer = 0;
  const timers = new Map<number, {at: number; run: () => void}>();
  function advance(ms: number) {
    now += ms;
    for (const [id, timer] of [...timers]) {
      if (timer.at <= now) { timers.delete(id); timer.run(); }
    }
  }
  function scheduleForTab(targetTab: string, fn: () => void) {
    if (frozenTabs.has(targetTab)) {
      const queue = deferredOnWake.get(targetTab) ?? [];
      queue.push(fn);
      deferredOnWake.set(targetTab, queue);
      return;
    }
    queueMicrotask(fn);
  }
  function setFrozen(name: string, frozen: boolean) {
    if (frozen) {
      frozenTabs.add(name);
      return;
    }
    frozenTabs.delete(name);
    const pending = deferredOnWake.get(name) ?? [];
    deferredOnWake.delete(name);
    for (const fn of pending) fn();
  }

  function makeChannelClass(ownerTab: string) {
    return class Channel {
      onmessage?: (event: {data: Packet}) => void;
      constructor() { peers.set(this, ownerTab); }
      postMessage(message: Packet) {
        if (frozenTabs.has(ownerTab)) return;
        if (dropReplies && message.type === 'reply') return;
        for (const [peer, peerTab] of peers) {
          if (peer === this) continue;
          const copies = 1 + random() % 3;
          for (let copy = 0; copy < copies; copy++) {
            const payload = structuredClone(message);
            scheduleForTab(peerTab, () => { if (peers.has(peer)) peer.onmessage?.({data: payload}); });
          }
        }
      }
      close() { peers.delete(this); }
    };
  }

  function tab(name: string) {
    const events = new EventTarget();
    const TabChannel = makeChannelClass(name);
    const sendStorage = (key: string, newValue: string | null) => {
      for (const [otherName, other] of documents) {
        if (other === doc) continue;
        scheduleForTab(otherName, () => other.dispatchEvent(Object.assign(new Event('storage'), {
          key, newValue, storageArea: other.localStorage,
        })));
      }
    };
    const doc = Object.assign(events, {
      BroadcastChannel: useStorage ? undefined : TabChannel,
      crypto: {randomUUID: () => 'uuid-' + ++serial},
      setTimeout(run: () => void, delay: number) {
        const id = ++nextTimer;
        timers.set(id, {at: now + delay, run});
        return id;
      },
      clearTimeout(id: number) { timers.delete(id); },
      localStorage: {
        setItem(key: string, value: string) { stored.set(key, value); sendStorage(key, value); },
        removeItem(key: string) { stored.delete(key); sendStorage(key, null); },
      },
      navigator: {locks: {
        async request(lock: string, options: {ifAvailable?: boolean; steal?: boolean}, receive: (lock: object | null) => unknown) {
          assert.equal(lock, 'vapor-music-audio-v1');
          assert.ok(options.ifAvailable === true || options.steal === true);
          await Promise.resolve();
          if (holder && !options.steal) return receive(null);
          if (holder && options.steal) {
            breakHeldLock?.();
          }
          const myToken = {};
          let releaseBroken!: () => void;
          const broken = new Promise<void>(resolve => { releaseBroken = resolve; });
          holder = name;
          breakHeldLock = () => {
            if (holder === name) holder = '';
            scheduleForTab(name, releaseBroken);
          };
          (doc as {currentLockToken?: object}).currentLockToken = myToken;
          try {
            return await Promise.race([
              Promise.resolve(receive({name: lock})),
              broken,
            ]);
          } finally {
            if ((doc as {currentLockToken?: object}).currentLockToken === myToken && holder === name) {
              holder = '';
              breakHeldLock = null;
            }
          }
        },
        async query() { return {held: holder ? [{name: 'vapor-music-audio-v1'}] : []}; },
      }},
    });
    documents.set(name, doc);
    return doc;
  }
  return {
    tab, stored, random, advance, setFrozen,
    get holder() { return holder; },
    dropReplies(on: boolean) { dropReplies = on; },
  };
}

async function simulate(seed: number, storage: boolean) {
  const world = profile(seed, storage);
  const browsers = [world.tab('a'), world.tab('b'), world.tab('c')];
  const accepted = new Set<string>();
  const desks = browsers.map((browser, index) => createDjSession({
    browser, timeout: 40, getContext: () => ({score: 'source-' + index}),
    async accept(request: {sessionId: string; requestId: string}) {
      await tick();
      const key = request.sessionId + '/' + request.requestId;
      assert.ok(!accepted.has(key), 'A request reaches the deck once, even when messages are duplicated.');
      accepted.add(key);
      return {status: 'queued', queuePosition: accepted.size};
    },
  }));
  const trace: string[] = [];
  try {
    assert.equal((await desks[0].context()).status, 'idle');
    for (let turn = 0; turn < 8; turn++) {
      const first = world.random() % 3;
      const order = [first, (first + 1) % 3, (first + 2) % 3];
      const claims = await Promise.all(order.map(index => desks[index].claim()));
      assert.deepEqual(claims.map(value => value.status), ['owner', 'busy', 'busy']);
      const owner = desks[first], guest = desks[order[1]];
      assert.equal(desks.filter(desk => desk.sessionId).length, 1);
      const id = owner.sessionId;
      browsers[first].dispatchEvent(new Event('blur'));
      const discovery = await guest.context();
      assert.deepEqual(discovery.context, {score: 'source-' + first, sessionId: id});
      const request = {version: 1, sessionId: id, requestId: 'agent-1', score: 'v19.Next/tempo=120'};
      const [one, duplicate] = await Promise.all([guest.submit(request), desks[order[2]].submit(request)]);
      assert.equal(one.status, 'queued');
      assert.deepEqual(duplicate, one);
      assert.equal((await guest.submit({...request, score: 'another'})).reason, 'request-id-conflict');
      assert.equal(accepted.size, turn + 1);
      if (turn % 2) {
        browsers[first].dispatchEvent(new Event('pagehide'));
        assert.equal((await owner.claim()).status, 'unavailable');
        browsers[first].dispatchEvent(new Event('pageshow'));
        assert.equal(owner.sessionId, null);
      } else owner.release();
      await tick();
      assert.equal((await guest.submit(request)).status, 'stale');
      assert.equal(world.stored.size, 0, 'The storage fallback leaves no score or context on disk.');
      trace.push(first + '/' + id + '/' + one.queuePosition);
    }
  } finally { for (const desk of desks) desk.close(); }
  return trace;
}

test('contended players survive duplication, focus loss, freeze and stale submissions', async () => {
  const seed = Number(process.env.DST_SEED ?? 175);
  for (const storage of [false, true]) {
    assert.deepEqual(await simulate(seed, storage), await simulate(seed, storage));
  }
});

test('unconfirmed submissions use the same receipt after retry, and idle pending claims cannot revive', async () => {
  const world = profile(77);
  const owner = createDjSession({browser: world.tab('a'), accept: () => ({status: 'queued', count: ++calls})});
  const remote = createDjSession({browser: world.tab('b'), timeout: 20});
  let calls = 0;
  try {
    const cancelled = owner.claim();
    owner.release();
    const claimed = owner.claim();
    assert.equal((await cancelled).reason, 'claim-cancelled');
    const {sessionId} = await claimed;
    const request = {version: 1, sessionId, requestId: 'request', score: 'v19.Test'};
    assert.equal((await remote.submit({...request, version: undefined})).reason, 'invalid-request');
    assert.equal((await remote.submit({...request, version: 2})).reason, 'invalid-request');
    world.dropReplies(true);
    const lostReceipt = remote.submit(request);
    await tick();
    world.advance(21);
    assert.equal((await lostReceipt).reason, 'receipt-timeout');
    world.dropReplies(false);
    assert.equal((await remote.submit(request)).count, 1);
    assert.equal(calls, 1);
    assert.equal((await remote.submit({...request, sessionId: 'retired'})).status, 'stale');
    assert.equal((await remote.submit({...request, sessionId: ''})).status, 'rejected');
    owner.release();
    assert.equal((await owner.claim()).status, 'owner');
    assert.notEqual(owner.sessionId, sessionId);
  } finally { owner.close(); remote.close(); }
});

test('without a wire local locked playback works, and an unavailable lock never grants output', async () => {
  const browser = profile(1).tab('solo');
  Object.assign(browser, {BroadcastChannel: undefined, localStorage: undefined});
  const local = createDjSession({browser, getContext: () => ({score: 'solo'})});
  try {
    const {sessionId} = await local.claim();
    assert.ok(sessionId);
    assert.equal((await local.context()).context.score, 'solo');
    assert.equal((await local.submit({version: 1, sessionId, requestId: 'r', score: 'x'})).reason, 'no-transition-deck');
  } finally { local.close(); }
  Object.assign(browser, {navigator: {}});
  const unavailable = createDjSession({browser});
  try {
    assert.equal((await unavailable.claim()).status, 'unavailable');
    assert.equal((await unavailable.context()).status, 'unavailable');
  } finally { unavailable.close(); }
});

function writeDjTrace(name: string, observations: Array<{action?: string; state: Record<string, unknown>}>) {
  const dir = process.env.VAPOR_DJ_TRACE_DIR;
  if (!dir) return;
  mkdirSync(dir, {recursive: true});
  writeFileSync(join(dir, `${name}.json`), JSON.stringify(observations, null, 2) + '\n');
}

function createClusterRig(seed: number) {
  const world = profile(seed);
  const browserA = world.tab('A'), browserB = world.tab('B'), browserC = world.tab('C');
  let tabA: 'playing' | 'frozen' | 'interrupted' | 'paused' = 'playing';
  let tabB: 'idle' | 'playing' = 'idle';
  let deckSlotA: 'none' | 'auto' | 'explicit' = 'none';
  let playOutcomeB: 'idle' | 'playingLocally' | 'queuedOnOwner' | 'rejectedDeckFull' | 'failedSilent' = 'idle';
  let courierOutcome: 'idle' | 'queued' | 'rejectedBusy' | 'conflict' | 'stale' | 'unconfirmed' = 'idle';
  let rejectedDeckWas: 'none' | 'auto' | 'explicit' = 'none';
  let receiptStored: 'none' | 'score1' | 'score2' = 'none';
  let sessionEpoch = 0;
  let initialSessionA = '';

  const sessionA = createDjSession({
    browser: browserA,
    timeout: 40,
    getContext: () => (tabA === 'playing' ? {score: 'v19.Out/tempo=120'} : null),
    onEvict: () => {
      tabA = 'paused';
      deckSlotA = 'none';
    },
    accept: request => {
      if (deckSlotA === 'explicit') {
        rejectedDeckWas = deckSlotA;
        return {status: 'rejected', reason: 'A track is already on deck.'};
      }
      deckSlotA = 'explicit';
      if (request.requestId === 'agent-take-1') {
        receiptStored = request.score.includes('Score2') ? 'score2' : 'score1';
      }
      return {status: 'queued', title: 'Next'};
    },
  });

  const sessionB = createDjSession({
    browser: browserB,
    timeout: 40,
    getContext: () => (tabB === 'playing' ? {score: 'v19.TabB/tempo=124'} : null),
    onEvict: () => { tabB = 'idle'; },
  });

  const courier = createDjSession({browser: browserC, timeout: 40});
  const observations: Array<{action?: string; state: Record<string, unknown>}> = [];

  const snapshot = () => ({
    lockHolder: world.holder === 'A' ? 'A' : world.holder === 'B' ? 'B' : 'none',
    sessionEpoch,
    ownerEpochA: sessionA.sessionId === initialSessionA && initialSessionA !== '' ? 1 : 0,
    tabA,
    tabB,
    deckSlotA,
    playOutcomeB,
    courierOutcome,
    rejectedDeckWas,
    receiptStored,
  });

  const record = (action?: string) => {
    observations.push(action ? {action, state: snapshot()} : {state: snapshot()});
  };

  return {
    world, sessionA, sessionB, courier, observations, snapshot,
    async boot() {
      const claim = await sessionA.claim();
      assert.equal(claim.status, 'owner');
      initialSessionA = claim.sessionId;
      sessionEpoch = 1;
      record();
    },
    autoQueueOnA() {
      assert.equal(tabA, 'playing');
      deckSlotA = 'auto';
      record('AutoQueueOnA');
    },
    freezeTabA() {
      tabA = 'frozen';
      world.setFrozen('A', true);
      record('FreezeTabAInBackground');
    },
    async interruptTabA() {
      tabA = 'interrupted';
      deckSlotA = 'none';
      sessionA.release();
      await tick();
      record('InterruptTabAAudio');
    },
    async deliberatePlayOnB() {
      const first = await sessionB.claim();
      let owner = first;
      if (owner.status === 'busy') {
        const probePromise = sessionB.context(undefined, {timeout: 25});
        await tick();
        world.advance(30);
        const active = await probePromise;
        if (active.status === 'active') {
          const ack = await sessionB.submit({
            version: 1,
            sessionId: active.sessionId,
            requestId: 'tab-b-play',
            score: 'v19.Score1/tempo=120',
          }, {timeout: 25});
          if (ack.status === 'queued') {
            playOutcomeB = 'queuedOnOwner';
            record('DeliberatePlayOnB');
            return;
          }
          if (ack.status === 'rejected') {
            playOutcomeB = 'rejectedDeckFull';
            record('DeliberatePlayOnB');
            return;
          }
        }
        owner = await sessionB.claim({steal: true});
      }
      assert.equal(owner.status, 'owner');
      sessionEpoch++;
      tabB = 'playing';
      playOutcomeB = 'playingLocally';
      record('DeliberatePlayOnB');
    },
    async wakeTabA() {
      world.setFrozen('A', false);
      await tick();
      await tick();
      record('WakeFrozenTabA');
    },
    async courierSubmit(score: 'v19.Score1/tempo=120' | 'v19.Score2/tempo=120') {
      const action = score.includes('Score2') ? 'CourierSubmitConflict' : 'CourierSubmitScore1';
      const pending = courier.submit({
        version: 1,
        sessionId: initialSessionA,
        requestId: 'agent-take-1',
        score,
      }, {timeout: 25});
      await tick();
      world.advance(30);
      const ack = await pending;
      courierOutcome = ack.status === 'queued' ? 'queued'
        : ack.status === 'stale' ? 'stale'
        : ack.reason === 'request-id-conflict' ? 'conflict'
        : ack.status === 'rejected' ? 'rejectedBusy'
        : 'unconfirmed';
      record(action);
      return ack;
    },
    close() {
      sessionA.close();
      sessionB.close();
      courier.close();
    },
  };
}

test('frozen iOS background lock holder is stolen cleanly on Play and fenced on wake', async () => {
  const rig = createClusterRig(401);
  try {
    await rig.boot();
    rig.freezeTabA();
    await rig.deliberatePlayOnB();
    assert.equal(rig.snapshot().playOutcomeB, 'playingLocally');
    assert.equal(rig.snapshot().lockHolder, 'B');
    await rig.wakeTabA();
    assert.equal(rig.snapshot().tabA, 'paused');
    assert.equal(rig.sessionA.sessionId, null);
    writeDjTrace('frozen-owner-takeover', rig.observations);
  } finally { rig.close(); }
});

test('interrupted AudioContext releases session lock immediately so another tab claims without delay', async () => {
  const rig = createClusterRig(402);
  try {
    await rig.boot();
    await rig.interruptTabA();
    assert.equal(rig.snapshot().lockHolder, 'none');
    await rig.deliberatePlayOnB();
    assert.equal(rig.snapshot().playOutcomeB, 'playingLocally');
    writeDjTrace('interrupted-owner-takeover', rig.observations);
  } finally { rig.close(); }
});

test('speculative auto-DJ deck slot is superseded by explicit listener submission from another tab', async () => {
  const rig = createClusterRig(403);
  try {
    await rig.boot();
    rig.autoQueueOnA();
    await rig.deliberatePlayOnB();
    assert.equal(rig.snapshot().playOutcomeB, 'queuedOnOwner');
    assert.equal(rig.snapshot().deckSlotA, 'explicit');
    assert.equal(rig.snapshot().rejectedDeckWas, 'none');
    writeDjTrace('auto-deck-superseded', rig.observations);
  } finally { rig.close(); }
});

test('courier submissions preserve idempotent receipts and reject conflicting payload reuse', async () => {
  const rig = createClusterRig(404);
  try {
    await rig.boot();
    assert.equal((await rig.courierSubmit('v19.Score1/tempo=120')).status, 'queued');
    assert.equal((await rig.courierSubmit('v19.Score1/tempo=120')).status, 'queued');
    const conflict = await rig.courierSubmit('v19.Score2/tempo=120');
    assert.equal(conflict.status, 'rejected');
    assert.equal(conflict.reason, 'request-id-conflict');
    writeDjTrace('idempotent-courier-and-conflict', rig.observations);
  } finally { rig.close(); }
});

test('courier link targeting a superseded session receives stale status instead of queuing on new owner', async () => {
  const rig = createClusterRig(405);
  try {
    await rig.boot();
    rig.freezeTabA();
    await rig.deliberatePlayOnB();
    await rig.wakeTabA();
    const stale = await rig.courierSubmit('v19.Score1/tempo=120');
    assert.equal(stale.status, 'stale');
    writeDjTrace('stale-courier-after-takeover', rig.observations);
  } finally { rig.close(); }
});
