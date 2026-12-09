// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Web Locks assigns the one audio output. Messages carry requests to its owner;
// an unresponsive or interrupted background holder can be superseded by a
// deliberate foreground Play, with an eviction fence so thawed tabs stay silent.
const lockName = 'vapor-music-audio-v1';
const channelName = 'vapor-music-dj-v1';
const idPattern = /^[A-Za-z0-9._-]{1,128}$/;

function connect(browser, receive) {
  try {
    const channel = new browser.BroadcastChannel(channelName);
    channel.onmessage = event => receive(event.data);
    return {send: message => channel.postMessage(message), close: () => channel.close()};
  } catch { /* Some browsers expose BroadcastChannel but disallow it here. */ }
  try {
    const storage = browser.localStorage;
    if (!storage) return null;
    const listen = event => {
      if (event.key !== channelName || !event.newValue || event.storageArea !== storage) return;
      try { receive(JSON.parse(event.newValue)); } catch { /* Invalid or outdated message. */ }
    };
    browser.addEventListener('storage', listen);
    return {
      send(message) {
        // A storage event carries its own newValue, even after the sender removes the key.
        storage.setItem(channelName, JSON.stringify(message));
        storage.removeItem(channelName);
      },
      close: () => browser.removeEventListener('storage', listen),
    };
  } catch { return null; }
}

function unavailable(reason) { return {status: 'unavailable', reason}; }
function delayed() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
}

/** claim before making sound, release after stopping it. Paused pages can still submit or inspect. */
export function createDjSession({getContext, accept, onEvict, styleNames = [], browser = globalThis, timeout = 2500} = {}) {
  const uuid = () => browser.crypto.randomUUID();
  let locks;
  try { locks = browser.navigator.locks; } catch { /* A sandboxed or opaque origin cannot own audio. */ }
  let sessionId = null, unlock, claiming, suspended = false, closed = false;
  let lastLock = Promise.resolve();
  const waiting = new Map();
  const receipts = new Map();
  let wire = connect(browser, receive);

  function evictCurrent() {
    if (!sessionId && !claiming) return;
    release();
    try { onEvict?.(); } catch { /* Eviction handler errors never block lock cleanup. */ }
  }

  function claim({steal = false} = {}) {
    if (sessionId) return Promise.resolve({status: 'owner', sessionId});
    if (closed || suspended || !locks?.request || !browser.crypto?.randomUUID) {
      return Promise.resolve(unavailable('exclusive-playback-unavailable'));
    }
    if (claiming && !steal) return claiming.promise;
    if (claiming && steal) {
      claiming.resolve(unavailable('claim-superseded'));
      claiming = null;
    }
    const attempt = delayed();
    claiming = attempt;
    const options = steal ? {steal: true} : {ifAvailable: true};
    // A tab may pause and press Play again before its previous lock callback settles.
    const run = async () => {
      if (claiming !== attempt) return;
      let grantedId = null;
      try {
        await locks.request(lockName, options, lock => {
          if (claiming !== attempt) return;
          if (!lock) { attempt.resolve({status: 'busy'}); return; }
          const held = delayed();
          const id = uuid();
          grantedId = id;
          unlock = held.resolve;
          sessionId = id;
          if (steal) {
            try { wire?.send({v: 1, type: 'evict', id: uuid(), sessionId: id}); } catch { /* Best-effort notice; lock break also fences. */ }
          }
          attempt.resolve({status: 'owner', sessionId: id});
          return held.promise;
        });
      } finally {
        // If another tab stole the Web Lock while this tab was frozen, fence on wake.
        if (grantedId && sessionId === grantedId) evictCurrent();
      }
    };
    lastLock = (steal ? Promise.resolve().then(run) : lastLock.then(run))
      .catch(() => attempt.resolve(unavailable('exclusive-playback-unavailable')));
    attempt.promise.then(() => { if (claiming === attempt) claiming = null; });
    return attempt.promise;
  }

  function release() {
    sessionId = null;
    claiming?.resolve(unavailable('claim-cancelled'));
    claiming = null;
    receipts.clear();
    unlock?.();
    unlock = undefined;
  }

  async function handle(command, request) {
    const current = sessionId;
    if (!current || (request.sessionId && request.sessionId !== current)) return {status: 'stale'};
    if (command === 'context') {
      try {
        const context = getContext?.();
        return context ? {status: 'active', sessionId: current, context: {...context, sessionId: current}}
          : {status: 'busy', sessionId: current};
      } catch { return unavailable('context-unavailable'); }
    }
    const {requestId, score, mix = ''} = request;
    const prior = receipts.get(requestId);
    if (prior) return prior.score === score && prior.mix === mix ? prior.result
      : {status: 'rejected', reason: 'request-id-conflict'};
    const result = Promise.resolve().then(async () => {
      if (sessionId !== current) return {status: 'stale'};
      if (!accept) return {status: 'rejected', reason: 'no-transition-deck'};
      try {
        const reply = await accept({version: 1, sessionId: current, requestId, score, mix});
        if (sessionId !== current) return {status: 'stale'};
        return reply?.status === 'queued' || reply?.status === 'rejected' ? reply
          : {status: 'rejected', reason: 'invalid-receipt'};
      } catch { return {status: 'rejected', reason: 'transition-failed'}; }
    });
    // Record before awaiting the scheduler so simultaneous retries share one action and one receipt.
    receipts.set(requestId, {score, mix, result});
    return result;
  }

  function validSubmission(request) {
    if (!request) return false;
    const {mix} = request;
    if (mix !== undefined && mix !== '') {
      if (typeof mix !== 'string') return false;
      const pair = mix.split('.', 3);
      if (pair.length > 2 || !pair.every(style => styleNames.includes(style))) return false;
    }
    return request.version === 1 &&
      typeof request.sessionId === 'string' && idPattern.test(request.sessionId) &&
      typeof request.requestId === 'string' && idPattern.test(request.requestId) &&
      typeof request.score === 'string' && request.score.length > 0 && request.score.length <= 16384;
  }

  function receive(message) {
    if (!message || message.v !== 1 || typeof message.id !== 'string') return;
    if (message.type === 'evict') {
      if (sessionId && message.sessionId && message.sessionId !== sessionId) evictCurrent();
      return;
    }
    if (message.type === 'reply') {
      if (typeof message.result?.status === 'string') waiting.get(message.id)?.(message.result);
      return;
    }
    if (!sessionId || (message.type !== 'context' && message.type !== 'submit')) return;
    if (!message.request) return;
    const response = message.type === 'submit' && !validSubmission(message.request)
      ? Promise.resolve({status: 'rejected', reason: 'invalid-request'}) : handle(message.type, message.request);
    void response.then(result => {
      try { wire?.send({v: 1, type: 'reply', id: message.id, result}); } catch { /* The sender can retry its request ID. */ }
    });
  }

  async function ask(command, request, customTimeout = timeout) {
    if (closed || suspended) return unavailable('page-inactive');
    if (sessionId) return handle(command, request);
    if (!locks?.request || !browser.crypto?.randomUUID) return unavailable('exclusive-playback-unavailable');
    // Query only to distinguish an empty desk from a sleeping owner. Never take its lock for discovery.
    if (locks.query) {
      try {
        const {held} = await locks.query();
        if (!held.some(lock => lock.name === lockName)) return {status: request.sessionId ? 'stale' : 'idle'};
      } catch { /* Continue with discovery when lock inspection is unavailable. */ }
    }
    if (closed || suspended || !wire) return unavailable('channel-unavailable');
    const id = uuid();
    return new Promise(resolve => {
      const finish = result => {
        browser.clearTimeout(timer);
        waiting.delete(id);
        resolve(result);
      };
      const timer = browser.setTimeout(() => finish(unavailable('receipt-timeout')), customTimeout);
      waiting.set(id, finish);
      try { wire.send({v: 1, type: command, id, request}); }
      catch { finish(unavailable('channel-unavailable')); }
    });
  }

  function sleep() {
    suspended = true;
    release();
    wire?.close();
    wire = null;
    for (const finish of waiting.values()) finish(unavailable('page-inactive'));
  }
  function wake() {
    if (closed || !suspended) return;
    suspended = false;
    wire = connect(browser, receive);
  }
  browser.addEventListener('pagehide', sleep);
  browser.addEventListener('pageshow', wake);
  return {
    claim, release, get sessionId() { return sessionId; },
    context(targetSessionId, options) {
      if (targetSessionId && typeof targetSessionId === 'object') {
        options = targetSessionId;
        targetSessionId = undefined;
      }
      return ask('context', {sessionId: targetSessionId}, options?.timeout ?? timeout);
    },
    async submit(request, options) {
      if (!validSubmission(request)) return {status: 'rejected', reason: 'invalid-request'};
      const {sessionId: targetSessionId, requestId, score, mix} = request;
      const reply = await ask('submit', {version: 1, sessionId: targetSessionId, requestId, score, mix}, options?.timeout ?? timeout);
      return {...reply, sessionId: targetSessionId, requestId};
    },
    close() {
      closed = true;
      sleep();
      browser.removeEventListener('pagehide', sleep);
      browser.removeEventListener('pageshow', wake);
    },
  };
}
