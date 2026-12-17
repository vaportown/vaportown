// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import fc from 'fast-check';
import {scoreLimit} from 'vapor-music/dj';
import {createDjSession} from '../../apps/web/music/open/dj-session.mjs';

test('only scoped, identified text submissions reach transport discovery', async () => {
  const local = () => Object.assign(new EventTarget(), {navigator: {}, crypto: {}});
  const desk = createDjSession({browser: local(), styleNames: ['ambient', 'lofi']});
  const unit = fc.oneof(fc.string(), fc.constantFrom('a', 'ambient', 'lofi.ambient', 'a'.repeat(129)), fc.integer(), fc.constant(null), fc.constant(undefined));
  const requests = fc.record({sessionId: unit, requestId: unit, score: unit, mix: unit,
    version: fc.oneof(fc.integer(), fc.constant(1), fc.constant(undefined))});
  try {
    for (const [field, limit] of [['score', scoreLimit], ['requestId', 128], ['sessionId', 128]] as const) {
      const request = {version: 1, sessionId: 'session', requestId: 'agent', score: 'v19.Next', [field]: 'a'.repeat(limit)};
      assert.equal((await desk.submit(request)).status, 'unavailable');
      assert.equal((await desk.submit({...request, [field]: request[field] + 'a'})).status, 'rejected');
    }
    await fc.assert(fc.asyncProperty(requests, async request => {
      const scoped = [request.sessionId, request.requestId].every(field => typeof field === 'string' && /^[A-Za-z0-9._-]{1,128}$/.test(field)) &&
        typeof request.score === 'string' && request.score.length > 0 && request.score.length <= scoreLimit &&
        (request.mix === undefined || request.mix === '' || typeof request.mix === 'string' &&
          request.mix.split('.').length <= 2 && request.mix.split('.').every(style => ['lofi', 'ambient'].includes(style))) && request.version === 1;
      const receipt = await desk.submit(request);
      assert.equal(receipt.status, scoped ? 'unavailable' : 'rejected');
      if (scoped) {
        assert.equal(receipt.sessionId, request.sessionId);
        assert.equal(receipt.requestId, request.requestId);
      }
    }));
  } finally { desk.close(); }
});

test('multi-tab session command sequences uphold single-owner, takeover, and auto-deck superseding invariants', async () => {
  type Op =
    | {kind: 'play'; tab: 0 | 1 | 2}
    | {kind: 'pause'; tab: 0 | 1 | 2}
    | {kind: 'freeze'; tab: 0 | 1 | 2}
    | {kind: 'wake'; tab: 0 | 1 | 2}
    | {kind: 'interrupt'; tab: 0 | 1 | 2}
    | {kind: 'autoQueue'; tab: 0 | 1 | 2}
    | {kind: 'courier'; reqId: 'r1' | 'r2'; score: 'v19.One' | 'v19.Two'};

  const opArb: fc.Arbitrary<Op> = fc.oneof(
    fc.record({kind: fc.constant('play' as const), tab: fc.constantFrom(0 as const, 1 as const, 2 as const)}),
    fc.record({kind: fc.constant('pause' as const), tab: fc.constantFrom(0 as const, 1 as const, 2 as const)}),
    fc.record({kind: fc.constant('freeze' as const), tab: fc.constantFrom(0 as const, 1 as const, 2 as const)}),
    fc.record({kind: fc.constant('wake' as const), tab: fc.constantFrom(0 as const, 1 as const, 2 as const)}),
    fc.record({kind: fc.constant('interrupt' as const), tab: fc.constantFrom(0 as const, 1 as const, 2 as const)}),
    fc.record({kind: fc.constant('autoQueue' as const), tab: fc.constantFrom(0 as const, 1 as const, 2 as const)}),
    fc.record({
      kind: fc.constant('courier' as const),
      reqId: fc.constantFrom('r1' as const, 'r2' as const),
      score: fc.constantFrom('v19.One' as const, 'v19.Two' as const),
    }),
  );

  await fc.assert(fc.asyncProperty(fc.array(opArb, {minLength: 4, maxLength: 18}), async ops => {
    let now = 0, nextTimer = 0, serial = 0, holder = '';
    let breakHeld: (() => void) | null = null;
    const timers = new Map<number, {at: number; run: () => void}>();
    const frozen = new Set<number>();
    const deferred = new Map<number, Array<() => void>>();
    const channels = new Map<{onmessage?: (e: {data: unknown}) => void}, number>();

    const flush = () => new Promise<void>(resolve => setImmediate(resolve));
    const advance = (ms: number) => {
      now += ms;
      for (const [id, timer] of [...timers]) {
        if (timer.at <= now) { timers.delete(id); timer.run(); }
      }
    };
    const schedule = (idx: number, fn: () => void) => {
      if (frozen.has(idx)) {
        const list = deferred.get(idx) ?? [];
        list.push(fn);
        deferred.set(idx, list);
      } else queueMicrotask(fn);
    };
    const makeBrowser = (idx: number) => {
      const target = new EventTarget();
      class Channel {
        onmessage?: (e: {data: unknown}) => void;
        constructor() { channels.set(this, idx); }
        postMessage(msg: unknown) {
          if (frozen.has(idx)) return;
          for (const [peer, peerIdx] of channels) {
            if (peer === this) continue;
            const copy = structuredClone(msg);
            schedule(peerIdx, () => { if (channels.has(peer)) peer.onmessage?.({data: copy}); });
          }
        }
        close() { channels.delete(this); }
      }
      return Object.assign(target, {
        BroadcastChannel: Channel,
        crypto: {randomUUID: () => 'id-' + ++serial},
        setTimeout(run: () => void, ms: number) { const id = ++nextTimer; timers.set(id, {at: now + ms, run}); return id; },
        clearTimeout(id: number) { timers.delete(id); },
        navigator: {locks: {
          async request(name: string, options: {ifAvailable?: boolean; steal?: boolean}, cb: (l: object | null) => unknown) {
            await Promise.resolve();
            if (holder && !options.steal) return cb(null);
            if (holder && options.steal) breakHeld?.();
            const token = {};
            let releaseBroken!: () => void;
            const broken = new Promise<void>(r => { releaseBroken = r; });
            holder = String(idx);
            breakHeld = () => {
              if (holder === String(idx)) holder = '';
              schedule(idx, releaseBroken);
            };
            (target as {tok?: object}).tok = token;
            try { return await Promise.race([Promise.resolve(cb({name})), broken]); }
            finally {
              if ((target as {tok?: object}).tok === token && holder === String(idx)) {
                holder = '';
                breakHeld = null;
              }
            }
          },
          async query() { return {held: holder ? [{name: 'vapor-music-audio-v1'}] : []}; },
        }},
      });
    };

    const states: Array<'idle' | 'playing' | 'frozen' | 'interrupted'> = ['idle', 'idle', 'idle'];
    const decks: Array<'none' | 'auto' | 'explicit'> = ['none', 'none', 'none'];
    let lastKnownSession = 'id-0';

    const sessions = [0, 1, 2].map(idx => createDjSession({
      browser: makeBrowser(idx),
      timeout: 20,
      styleNames: ['ambient', 'lofi'],
      getContext: () => (states[idx] === 'playing' ? {score: 'v19.Active'} : null),
      onEvict: () => {
        if (states[idx] === 'playing' || states[idx] === 'frozen') states[idx] = 'idle';
        decks[idx] = 'none';
      },
      accept: () => {
        if (decks[idx] === 'explicit') return {status: 'rejected', reason: 'deck-full'};
        decks[idx] = 'explicit';
        return {status: 'queued'};
      },
    }));
    const courier = createDjSession({browser: makeBrowser(99), timeout: 20, styleNames: ['ambient', 'lofi']});

    try {
      for (const op of ops) {
        if (op.kind === 'play') {
          if (frozen.has(op.tab)) {
            frozen.delete(op.tab);
            for (const fn of deferred.get(op.tab) ?? []) fn();
            deferred.delete(op.tab);
            await flush();
          }
          if (states[op.tab] !== 'playing') {
            let claim = await sessions[op.tab].claim();
            if (claim.status === 'busy') {
              const p = sessions[op.tab].context(undefined, {timeout: 15});
              await flush(); advance(20);
              const ctx = await p;
              if (ctx.status === 'active') {
                const sub = sessions[op.tab].submit({version: 1, sessionId: ctx.sessionId, requestId: 'play-' + ++serial, score: 'v19.Next'}, {timeout: 15});
                await flush(); advance(20);
                const ack = await sub;
                if (ack.status === 'queued' || ack.status === 'rejected') {
                  // Live owner handled or declined because an explicit track was already on deck; never strand on auto!
                  if (ack.status === 'rejected') {
                    const ownerIdx = Number(holder);
                    assert.notEqual(decks[ownerIdx], 'auto', 'Auto deck must never reject an explicit Play');
                  }
                  continue;
                }
              }
              claim = await sessions[op.tab].claim({steal: true});
            }
            assert.equal(claim.status, 'owner', 'Deliberate Play must own or queue');
            lastKnownSession = claim.sessionId;
            states[op.tab] = 'playing';
          }
        } else if (op.kind === 'pause') {
          if (!frozen.has(op.tab) && states[op.tab] === 'playing') {
            states[op.tab] = 'idle';
            decks[op.tab] = 'none';
            sessions[op.tab].release();
            await flush();
          }
        } else if (op.kind === 'freeze') {
          if (states[op.tab] === 'playing') {
            states[op.tab] = 'frozen';
            frozen.add(op.tab);
          }
        } else if (op.kind === 'wake') {
          if (frozen.has(op.tab)) {
            frozen.delete(op.tab);
            const wasStolen = holder !== String(op.tab);
            for (const fn of deferred.get(op.tab) ?? []) fn();
            deferred.delete(op.tab);
            await flush();
            if (!wasStolen && sessions[op.tab].sessionId) states[op.tab] = 'playing';
            else states[op.tab] = 'idle';
          }
        } else if (op.kind === 'interrupt') {
          if (!frozen.has(op.tab) && states[op.tab] === 'playing') {
            states[op.tab] = 'interrupted';
            decks[op.tab] = 'none';
            sessions[op.tab].release();
            await flush();
          }
        } else if (op.kind === 'autoQueue') {
          if (states[op.tab] === 'playing' && decks[op.tab] === 'none') {
            decks[op.tab] = 'auto';
          }
        } else if (op.kind === 'courier') {
          const p = courier.submit({version: 1, sessionId: lastKnownSession, requestId: op.reqId, score: op.score}, {timeout: 15});
          await flush(); advance(20);
          await p;
        }

        // Global safety invariants after every operation:
        const audible = states.filter(s => s === 'playing').length;
        assert.ok(audible <= 1, `AtMostOneAudibleOwner violated: ${JSON.stringify(states)}`);
        for (let i = 0; i < 3; i++) {
          if (states[i] === 'interrupted') {
            assert.notEqual(holder, String(i), 'NoInterruptedLockRetention');
          }
        }
      }
    } finally {
      for (const s of sessions) s.close();
      courier.close();
    }
  }), {numRuns: 80});
});
