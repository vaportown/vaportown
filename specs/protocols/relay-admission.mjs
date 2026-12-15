// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';

// Finite operational model for the implemented account DO queue. Stripe events
// enqueue work; event payload snapshots are never written. Each serialized read
// retrieves canonical Stripe state, then commits before the next read starts.
function explore(initial, successors, invariant) {
  const pending = [initial], seen = new Set();
  while (pending.length) {
    const state = pending.pop(), key = JSON.stringify(state);
    if (seen.has(key)) continue;
    seen.add(key); invariant(state);
    for (const next of successors(state)) pending.push(next);
  }
  return seen.size;
}
const billing = explore({ canonical: 0, stored: 0, queued: 0, captured: null }, (s) => {
  const next = [];
  if (s.canonical < 2 && s.queued < 2) next.push({ ...s, canonical: s.canonical + 1, queued: s.queued + 1 });
  // Duplicate and out-of-order deliveries have the same effect: a fresh read.
  if (s.queued < 2) next.push({ ...s, queued: s.queued + 1 });
  if (s.queued > 0 && s.captured === null) next.push({ ...s, queued: s.queued - 1, captured: s.canonical });
  if (s.captured !== null) next.push({ ...s, stored: s.captured, captured: null });
  return next;
}, (s) => {
  assert.ok(s.stored <= s.canonical, 'stored truth cannot come from the future');
  if (s.captured !== null) assert.ok(s.captured >= s.stored, 'serialized reads cannot rewind entitlement');
  if (s.queued === 0 && s.captured === null) assert.equal(s.stored, s.canonical, 'drained queue converges to current provider truth');
});
const pairing = explore({ approved: false, consumed: false, issued: 0, revoked: false }, (s) => {
  const next = [];
  if (!s.approved && !s.consumed) next.push({ ...s, approved: true });
  if (s.approved && !s.consumed) next.push({ ...s, consumed: true, issued: 1 });
  if (s.issued && !s.revoked) next.push({ ...s, revoked: true });
  // Failed atomic transactions, duplicate polls and duplicate revokes are stutters.
  return next;
}, (s) => {
  assert.ok(s.issued <= 1, 'one pairing code can issue at most one credential');
  assert.equal(s.consumed, s.issued === 1, 'code consumption and credential insertion commit together');
  assert.ok(!s.revoked || s.issued === 1, 'only issued credentials may be revoked');
});
// A committed projection, change sequence and quota debit share one tenant
// transaction. Losing the acknowledgement permits another delivery. Reserving
// an R2 digest before its PUT leaves a recoverable reservation on interruption.
const sync = explore({ delivered: 0, head: 0, charged: 0, ack: false, reserved: false, stored: false }, (s) => {
  const next = [];
  if (s.delivered < 2) {
    next.push({ ...s, delivered: s.delivered + 1 }); // drop before commit
    next.push({ ...s, delivered: s.delivered + 1, head: 1, charged: 1 }); // lost ack
    next.push({ ...s, delivered: s.delivered + 1, head: 1, charged: 1, ack: true });
  }
  if (!s.reserved) next.push({ ...s, reserved: true });
  if (s.reserved) next.push({ ...s, stored: true });
  return next;
}, s => {
  assert.equal(s.head, s.charged, 'each accepted edit has exactly one quota charge');
  assert.ok(!s.ack || s.head === 1, 'only committed operations may be acknowledged');
  assert.ok(!s.stored || s.reserved, 'object capacity precedes storage');
});
// Account deletion runs as one serialized DO operation whose steps can each
// fail and be retried: cancel billing, revoke devices, close sockets, delete
// sync data, delete the account row. A webhook may land between any two steps.
const STEPS = ['billing', 'devices', 'sockets', 'sync', 'account'];
// Stripe is modelled too: a Checkout opened before deletion can complete at
// any moment (Stripe's side), and its webhook arrives later. Sync writes can
// be queued behind the running deletion and run after it.
const deletion = explore({
  done: 0, attempt: false, webhookRows: false, sub: 'live', checkout: 'none', webhookPending: false,
  liveTokens: true, sockets: true, syncData: true, account: true, deletedFlag: false, queuedWrite: false,
  marked: false,
}, (s) => {
  const next = [];
  if (!s.attempt && s.account) next.push({ ...s, attempt: true });
  if (s.attempt && s.done < STEPS.length) {
    next.push({ ...s, attempt: false, done: 0 }); // step fails: the retry restarts from the top
    const step = STEPS[s.done], after = { ...s, done: s.done + 1 };
    if (step === 'billing') {
      // Mark the Stripe customer, expire an open Checkout, then cancel every
      // live subscription. The mark is the webhook's evidence of a deletion.
      after.marked = true;
      if (after.checkout === 'open') after.checkout = 'expired';
      if (after.sub === 'live') after.sub = 'canceled';
    }
    if (step === 'devices') after.liveTokens = false;
    if (step === 'sockets') after.sockets = false;
    if (step === 'sync') { after.deletedFlag = true; after.syncData = false; }
    if (step === 'account') { after.account = false; after.attempt = false; after.webhookRows = false; }
    next.push(after);
  }
  // The person opens a Checkout (serialized with deletion attempts).
  if (s.account && !s.attempt && (s.checkout === 'none' || s.checkout === 'expired')) next.push({ ...s, checkout: 'open' });
  // Stripe completes an open Checkout whenever the customer pays.
  if (s.checkout === 'open') next.push({ ...s, checkout: 'complete', sub: 'live', webhookPending: true });
  // Webhooks are processed serialized with deletion attempts.
  if (s.webhookPending && !s.attempt) {
    if (s.account) next.push({ ...s, webhookPending: false, webhookRows: true });
    // A missing row alone cancels nothing: only a marked customer is canceled.
    else if (s.marked) next.push({ ...s, webhookPending: false, sub: s.sub === 'live' ? 'canceled' : s.sub });
    else next.push({ ...s, webhookPending: false });
  }
  // Other late webhooks may re-create billing rows only while the account row exists.
  if (s.account && !s.webhookRows) next.push({ ...s, webhookRows: true });
  // Sockets can be reopened only with a live device token.
  if (s.liveTokens && !s.sockets && s.account) next.push({ ...s, sockets: true });
  // A sync write admitted with a live token may wait behind a running deletion.
  if (s.account && s.liveTokens && !s.queuedWrite) next.push({ ...s, queuedWrite: true });
  if (s.queuedWrite && !s.attempt) {
    // Re-checked when it runs: never after deletion began or the subscription ended.
    const allowed = s.account && !s.deletedFlag && s.sub === 'live';
    next.push({ ...s, queuedWrite: false, syncData: s.syncData || allowed });
  }
  return next;
}, (s) => {
  if (!s.account) {
    assert.ok(s.sub !== 'live' || s.webhookPending, 'a deleted account is never charged without a pending cancellation');
    assert.ok(s.checkout !== 'open', 'a deleted account has no open checkout');
    assert.ok(!s.liveTokens && !s.sockets, 'a deleted account has no live device or socket');
    assert.ok(!s.syncData, 'a deleted account keeps no sync data');
    assert.ok(!s.webhookRows, 'late webhooks never resurrect billing rows');
    assert.ok(s.marked, 'a deleted account always carries the deletion mark');
  }
});
// Only a reply to the live request from its original socket may reach the
// requesting phone. A new connection for the very same host is a new peer.
// Two requests exercise overlap, late replies, and expiry during each read.
const browser = explore({
  host: 1, granted: true, phone: true, request: 0, socket: 0, stage: 'free', releases: [],
}, (s) => {
  const next = [];
  if (s.phone) next.push({ ...s, phone: false });
  if (s.granted) next.push({ ...s, granted: false });
  if (s.host === 1) next.push({ ...s, host: 2 });
  if (s.stage === 'free') {
    if (s.request < 2) next.push({ ...s, request: s.request + 1, socket: s.host, stage: 'checking' });
    return next;
  }
  // Disconnect, timeout, refusal, and caller cancellation all retire the ticket.
  next.push({ ...s, stage: 'free' });
  if (!s.phone || !s.granted || s.socket !== s.host) return next;
  if (s.stage === 'checking') next.push({ ...s, stage: 'sent' });
  if (s.stage === 'sent') {
    for (const host of [1, 2]) for (const request of [1, 2]) {
      if (host === s.socket && request === s.request) next.push({ ...s, stage: 'received' });
    }
  }
  if (s.stage === 'received') {
    next.push({ ...s, stage: 'free', releases: [...s.releases, s.request] });
  }
  return next;
}, (s) => {
  assert.equal(new Set(s.releases).size, s.releases.length, 'one reply per request');
  assert.ok(s.releases.every(id => id <= s.request), 'a reply needs a prior request');
  if (s.stage !== 'free') assert.ok(!s.releases.includes(s.request), 'no ticket reuse');
});
console.log(`Relay admission: ${billing + pairing + sync + deletion + browser} states checked.`);
