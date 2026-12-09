#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Derives the shared merge fixture `tests/fixtures/sync-merge-v1.json` from today's
 * `mergeEntityEnvelope` (packages/domain/src/sync-engine.ts).
 *
 * The fixture is data: a stored row, an incoming change, and the result the cloud function
 * returns for them. The vapor repository keeps a byte-identical copy at
 * `crates/vapor-proto/fixtures/sync-merge-v1.json`, and its client merge function must
 * return the same result for every case.
 *
 * Cases come from a systematic grid (every stored shape against every operation, fence
 * relation, row stamp, and payload shape) plus named cases for the shapes the grid does not
 * reach: equal stamps with different canonical values, text above U+FFFF, number
 * formatting, malformed field clocks, and append-only tables. A case that also carries
 * `releasedClient` is one where the released Rust client merges differently today; the
 * text names what that client does.
 *
 * Usage (from the repository root):
 *   node --import tsx scripts/sync-merge-fixture.mjs           # check: exit 1 if stale
 *   node --import tsx scripts/sync-merge-fixture.mjs --write   # regenerate
 * Both modes also measure V8 block coverage of `mergeEntityEnvelope` and `winsLww` while
 * the cases run and fail if any block of either function was never entered.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
export const FIXTURE_PATH = resolve(ROOT, 'tests/fixtures/sync-merge-v1.json');
export const ENGINE_PATH = resolve(ROOT, 'packages/domain/src/sync-engine.ts');

const DEV_A = '000000000000000a';
const DEV_B = '000000000000000b';

/** A canonical HLC stamp at `ms` milliseconds (plus a fixed epoch), counter `c`, device `d`. */
export function h(ms, c = 0, d = DEV_A) {
  return `${String(1_765_000_000_000 + ms).padStart(13, '0')}${String(c).padStart(4, '0')}-${d}`;
}

function op(fields) {
  return { localSeq: 1, namespace: 'core', pk: 'row-1', table: 'tasks', changedCols: {}, envelope: {}, ...fields };
}

/** Input as written to the fixture: what `mergeEntityEnvelope` reads, plus the namespace. */
function changeOf(o) {
  const out = { namespace: o.namespace, table: o.table, op: o.op, hlc: o.hlc };
  if (o.fence !== undefined) out.fence = o.fence;
  out.changedCols = o.changedCols;
  out.envelope = o.envelope;
  return out;
}

/** Plain JSON copy, so the fixture never shares objects with the function's own state. */
function plain(value) {
  return value === null || value === undefined ? null : JSON.parse(JSON.stringify(value));
}

/**
 * Stored rows, each reached by merging seed changes from an empty row, so every stored shape
 * is one the cloud can hold.
 */
function storedShapes(merge) {
  const run = (...ops) => ops.reduce((state, o) => merge(state, op(o)).state, null);
  return {
    empty: null,
    live: run({ op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 't10', status: 'open' }, envelope: { title: 't10', status: 'open' } }),
    'live-untracked': run({ op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 't10' }, envelope: { title: 't10', note: 'n10' } }),
    tombstone: run(
      { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 't10', status: 'open' }, envelope: { title: 't10', status: 'open' } },
      { op: 'delete', hlc: h(20), fence: 1 },
    ),
    // A fence-advanced write whose field clocks sit below the delete clock: the row stays a
    // tombstone but keeps the field clocks, with no value for them.
    'tombstone-residual': run(
      { op: 'delete', hlc: h(20), fence: 1 },
      { op: 'upsert', hlc: h(25), fence: 2, changedCols: {}, envelope: { title: 't15', _col_hlcs: { title: h(15) } } },
    ),
    'live-after-delete': run(
      { op: 'delete', hlc: h(5), fence: 1 },
      { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 't10', status: 'open' }, envelope: { title: 't10', status: 'open' } },
    ),
  };
}

function payloads(stamp) {
  const older = h(8);
  return {
    changed: { changedCols: { title: 't99' }, envelope: { title: 't99' } },
    'changed-embedded': { changedCols: { title: 't99' }, envelope: { title: 't99', _col_hlcs: { title: older } } },
    'envelope-embedded': { changedCols: {}, envelope: { title: 't99', status: 'done', _col_hlcs: { title: stamp, status: older } } },
    'envelope-untracked': { changedCols: {}, envelope: { note: 'n99', title: 't99' } },
    mixed: { changedCols: { title: 't99' }, envelope: { title: 't99', note: 'n99', status: 'done', _col_hlcs: { status: stamp } } },
  };
}

function gridCases(merge) {
  const cases = [];
  const shapes = storedShapes(merge);
  for (const [shapeName, stored] of Object.entries(shapes)) {
    for (const fence of [undefined, 1, 2, 3]) {
      for (const ms of [5, 10, 15, 20, 30]) {
        const stamp = h(ms);
        const fenceName = fence === undefined ? 'absent' : String(fence);
        for (const [payloadName, payload] of Object.entries(payloads(stamp))) {
          cases.push({
            name: `grid/${shapeName}/upsert/fence-${fenceName}/at-${ms}/${payloadName}`,
            stored,
            change: op({ op: 'upsert', hlc: stamp, fence, ...payload }),
          });
        }
        cases.push({
          name: `grid/${shapeName}/delete/fence-${fenceName}/at-${ms}`,
          stored,
          change: op({ op: 'delete', hlc: stamp, fence }),
        });
      }
    }
  }
  return cases;
}

const RELEASED = {
  fenceAdvance:
    'Released client: a higher fence wins only for account_id, session_id, state, and host_id; every other field still needs a strictly later stamp, so the stored title t10 is kept.',
  staleFence:
    'Released client: the change is not refused; fields other than account_id, session_id, state, and host_id are applied when their stamp is strictly later, so title becomes t99.',
  equalStamp:
    'Released client: on equal stamps it keeps its own value (a field wins only with a strictly later stamp), whatever the canonical values.',
  deleteAdvanced:
    'Released client: a delete at a higher fence marks the whole row deleted and sets the row stamp to the delete stamp, even when that stamp is older than the row.',
  deleteOlderSameFence:
    'Released client: a delete at the same fence with a stamp older than the row stamp is skipped whole; no field is cleared.',
  reviveFields:
    'Released client: an upsert on a deleted row whose row stamp is later than the delete replaces the whole record with the incoming one, including fields whose own stamps are at or below the delete.',
  untracked:
    'Released client: it keeps no untracked (~u:) clocks; a field without its own clock takes the row stamp and wins only when strictly later.',
  underscore:
    'Released client: fields whose names start with _ are skipped (core_tasks); the table merges them like any other field.',
  forumFence:
    'Released client (Forum tasks): only fence, assignee, and status follow the fence; the change is not refused, title b with its later stamp is applied and status open is kept.',
  forumTie:
    'Released client (Forum rows): on equal stamps the incoming value wins unless the local serde_json text is larger in UTF-8 byte order, so status becomes the U+1F600 text.',
  nullValue:
    'Released client: a field the change lists with a null value is removed from the record instead of being stored as null.',
  utf16:
    'Released client (Forum rows): equal stamps keep the local value only when its serde_json text is larger in UTF-8 byte order; the cloud compares canonical JSON in UTF-16 code units, which orders text above U+FFFF before U+E000..U+FFFF.',
};

function run3(merge) {
  const first = merge(null, op({ op: 'delete', hlc: h(3), fence: 0 })).state;
  return merge(first, op({ op: 'upsert', hlc: h(5), fence: 2, changedCols: { a: 'a3', b: 'b5' }, envelope: { a: 'a3', b: 'b5', _col_hlcs: { a: h(3), b: h(5) } } })).state;
}

function namedCases(merge) {
  const shapes = storedShapes(merge);
  const live = shapes.live;
  const at = (title, ms, extra = {}) =>
    merge(null, op({ op: 'upsert', hlc: h(ms), fence: 1, changedCols: { title }, envelope: { title }, ...extra })).state;
  const cases = [];
  const add = (name, stored, change, releasedClient, extra = {}) =>
    cases.push({ name, stored, change: op(change), ...(releasedClient ? { releasedClient } : {}), ...extra });

  // Fences.
  add('fence-advance/upsert-older-stamp-wins', live, { op: 'upsert', hlc: h(5), fence: 2, changedCols: { title: 't05' }, envelope: { title: 't05' } }, RELEASED.fenceAdvance);
  add('fence-advance/fields-not-carried-keep-stamps', live, { op: 'upsert', hlc: h(30), fence: 2, changedCols: { status: 'done' }, envelope: { status: 'done' } });
  add('fence-stale/upsert-refused-whole', live, { op: 'upsert', hlc: h(30), fence: 0, changedCols: { title: 't99' }, envelope: { title: 't99' } }, RELEASED.staleFence);
  add('fence-stale/fence-absent-counts-as-zero', live, { op: 'upsert', hlc: h(30), changedCols: { title: 't99' }, envelope: { title: 't99' } }, RELEASED.staleFence);
  add('fence-stale/delete-refused-whole', live, { op: 'delete', hlc: h(30), fence: 0 });
  add('fence-advance/delete-older-stamp-clears-every-field', live, { op: 'delete', hlc: h(5), fence: 2 }, RELEASED.deleteAdvanced);
  add('fence-advance/upsert-on-tombstone-at-delete-clock-revives', shapes.tombstone, { op: 'upsert', hlc: h(20), fence: 2, changedCols: { title: 't20' }, envelope: { title: 't20' } });
  add('fence-advance/upsert-on-tombstone-above-delete-clock-revives', shapes.tombstone, { op: 'upsert', hlc: h(30), fence: 2, changedCols: { title: 't30' }, envelope: { title: 't30' } });

  // Delete clock.
  add('delete-clock/upsert-below-ignored', shapes.tombstone, { op: 'upsert', hlc: h(15), fence: 1, changedCols: { title: 't15' }, envelope: { title: 't15' } });
  add('delete-clock/upsert-at-ignored', shapes.tombstone, { op: 'upsert', hlc: h(20), fence: 1, changedCols: { title: 't20' }, envelope: { title: 't20' } });
  add('delete-clock/upsert-above-revives-carried-fields', shapes.tombstone, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: 't30' }, envelope: { title: 't30' } });
  add('delete-clock/row-stamp-above-field-stamp-below', shapes.tombstone, { op: 'upsert', hlc: h(30), fence: 1, changedCols: {}, envelope: { title: 't30', status: 's15', _col_hlcs: { title: h(30), status: h(15) } } }, RELEASED.reviveFields);
  add('delete-clock/older-delete-same-fence-clears-older-fields-only', at('t10', 10, { changedCols: { title: 't10' }, envelope: { title: 't10', status: 's25', _col_hlcs: { title: h(10), status: h(25) } }, hlc: h(25) }), { op: 'delete', hlc: h(15), fence: 1 }, RELEASED.deleteOlderSameFence);
  add('delete-clock/older-delete-than-delete-clock-keeps-clock', shapes.tombstone, { op: 'delete', hlc: h(15), fence: 1 });
  // A higher fence can write a field at or below the delete clock and leave the row live; a
  // later delete at that fence then clears the field even when the delete is older than it.
  add('delete-clock/older-delete-clears-field-written-below-the-clock', run3(merge), { op: 'delete', hlc: h(1), fence: 2 });
  add('delete-clock/residual-clock-value-missing', shapes['tombstone-residual'], { op: 'upsert', hlc: h(15), fence: 2, changedCols: { title: 'a' }, envelope: { title: 'a' } });

  // Equal stamps: the larger canonical JSON wins, compared in UTF-16 code units.
  add('equal-stamp/larger-incoming-wins', live, { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 'u10' }, envelope: { title: 'u10' } }, RELEASED.equalStamp);
  add('equal-stamp/smaller-incoming-loses', live, { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 's10' }, envelope: { title: 's10' } });
  add('equal-stamp/same-value-no-change', live, { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 't10' }, envelope: { title: 't10' } });
  add('equal-stamp/string-beats-number', at(5, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: '5' }, envelope: { title: '5' } });
  add('equal-stamp/number-loses-to-string', at('5', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 5 }, envelope: { title: 5 } });
  add('equal-stamp/object-beats-array', at([1], 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: { a: 1 } }, envelope: { title: { a: 1 } } });
  add('equal-stamp/null-versus-false', at(null, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: false }, envelope: { title: false } });
  add('equal-stamp/true-versus-false', at(true, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: false }, envelope: { title: false } });
  add('equal-stamp/key-order-does-not-matter', at({ b: 1, a: 2 }, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: { a: 2, b: 1 } }, envelope: { title: { a: 2, b: 1 } } });
  add('equal-stamp/keys-sort-by-utf16', at({ '\u{1F600}': 1 }, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: { '｡': 1 } }, envelope: { title: { '｡': 1 } } });
  add('equal-stamp/text-above-ffff-sorts-below-ff61', at('｡', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: '\u{1F600}' }, envelope: { title: '\u{1F600}' } }, RELEASED.utf16);
  add('equal-stamp/ff61-beats-text-above-ffff', at('\u{1F600}', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: '｡' }, envelope: { title: '｡' } }, RELEASED.utf16);
  add('equal-stamp/escapes-compare-as-written', at('a"b', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 'a\u0001b' }, envelope: { title: 'a\u0001b' } });
  add('equal-stamp/backslash-versus-newline', at('a\\', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 'a\n' }, envelope: { title: 'a\n' } });
  add('equal-stamp/control-and-separator-text', at(' \u001f\u007f', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: ' \u0000\b\f\t\r' }, envelope: { title: ' \u0000\b\f\t\r' } });
  add('equal-stamp/nested-values', at({ list: [1, 'two', null, { z: true, y: [false] }] }, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: { list: [1, 'two', null, { y: [true], z: true }] } }, envelope: { title: { list: [1, 'two', null, { y: [true], z: true }] } } });

  // Number formatting as JavaScript writes numbers.
  const numbers = [
    [1e21, 999999999999999900000],
    [0.1 + 0.2, 0.3],
    [1e-7, 0.000001],
    [-0, 0],
    [5e-324, 0],
    [1.5, 15e-1],
    [2 ** 53 + 2, 2 ** 53],
    [123456789012345680000, 1.2345678901234568e21],
    [-1e-7, -1.5],
    [100, 1e2],
    [1.7976931348623157e308, 1e308],
    [1.2345678901234567e-300, 1.2345678901234568e-300],
    [7.038531e-26, 7.03853e-26],
    [2.4703282292062328e-324, 1e-323],
    [123456789012345680000, 123456789012345670000],
  ];
  for (const [stored, incoming] of numbers) {
    add(`numbers/${String(incoming)}-against-${String(stored)}`, at(stored, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: incoming }, envelope: { title: incoming } });
  }

  // Field clocks and untracked columns.
  add('field-clock/invalid-embedded-falls-back-to-row-stamp', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: 't30' }, envelope: { title: 't30', _col_hlcs: { title: 'not-a-stamp' } } });
  add('field-clock/invalid-embedded-envelope-field-is-untracked', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: {}, envelope: { note: 'n30', _col_hlcs: { note: 5 } } });
  add('field-clock/array-is-ignored', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: 't30' }, envelope: { title: 't30', _col_hlcs: [h(5)] } });
  add('field-clock/null-is-ignored', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: 't30' }, envelope: { title: 't30', _col_hlcs: null } });
  add('field-clock/embedded-older-loses', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: 't30' }, envelope: { title: 't30', _col_hlcs: { title: h(5) } } });
  add('field-clock/other-device-same-ms-sorts-later', live, { op: 'upsert', hlc: h(10, 0, DEV_B), fence: 1, changedCols: { title: 'b10' }, envelope: { title: 'b10' } });
  add('field-clock/counter-orders-within-ms', at('t10', 10, { hlc: h(10, 3) }), { op: 'upsert', hlc: h(10, 2), fence: 1, changedCols: { title: 'z' }, envelope: { title: 'z' } });
  add('reserved/deleted-and-untracked-keys-ignored', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { __deleted: true, '~u:title': 'x', _col_hlcs: {} }, envelope: { __deleted: true, '~u:note': 'x' } });
  add('untracked/tracked-column-not-retracked', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: {}, envelope: { title: 't30' } }, RELEASED.untracked);
  add('untracked/later-row-stamp-wins', shapes['live-untracked'], { op: 'upsert', hlc: h(30), fence: 1, changedCols: {}, envelope: { note: 'n30' } });
  add('untracked/equal-row-stamp-larger-wins', shapes['live-untracked'], { op: 'upsert', hlc: h(10), fence: 1, changedCols: {}, envelope: { note: 'o10' } }, RELEASED.untracked);
  add('untracked/tracked-write-drops-untracked-clock', shapes['live-untracked'], { op: 'upsert', hlc: h(30), fence: 1, changedCols: { note: 'n30' }, envelope: { note: 'n30' } });
  add('untracked/embedded-write-drops-untracked-clock', shapes['live-untracked'], { op: 'upsert', hlc: h(30), fence: 1, changedCols: {}, envelope: { note: 'n30', _col_hlcs: { note: h(30) } } });
  // A stamped write older than the untracked clock still replaces the value: the stamped
  // field has no clock of its own to lose to.
  add('untracked/older-tracked-write-overwrites-later-untracked-value', shapes['live-untracked'], { op: 'upsert', hlc: h(30), fence: 1, changedCols: { note: 'n05' }, envelope: { note: 'n05', _col_hlcs: { note: h(5) } } });
  add('untracked/fence-advance-at-or-below-delete-clock', shapes.tombstone, { op: 'upsert', hlc: h(15), fence: 2, changedCols: {}, envelope: { note: 'n15' } });
  add('values/null-is-stored', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: null }, envelope: { title: null } }, RELEASED.nullValue);
  add('values/empty-change-touches-nothing', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: {}, envelope: {} });
  add('values/empty-change-on-empty-row', null, { op: 'upsert', hlc: h(30), fence: 0, changedCols: {}, envelope: {} });
  add('values/row-stamp-rises-without-field-change', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: 't05' }, envelope: { title: 't05', _col_hlcs: { title: h(5) } } });

  // Append-only tables.
  const post = merge(null, op({ table: 'posts', op: 'upsert', hlc: h(10), changedCols: { body: 'hello' }, envelope: { body: 'hello', author: 'a' } })).state;
  const deletedPost = merge(post, op({ table: 'posts', op: 'upsert', hlc: h(20), changedCols: {}, envelope: {} })).state;
  add('append-only/first-write', null, { table: 'posts', op: 'upsert', hlc: h(10), changedCols: { body: 'hello' }, envelope: { body: 'hello' } });
  add('append-only/identical-replay', post, { table: 'posts', op: 'upsert', hlc: h(30), changedCols: { body: 'hello' }, envelope: { body: 'hello', author: 'a', _col_hlcs: { body: h(1) } } });
  add('append-only/changed-replay-refused', post, { table: 'posts', op: 'upsert', hlc: h(30), changedCols: { body: 'edited' }, envelope: { body: 'edited', author: 'a' } });
  add('append-only/delete-refused', post, { table: 'decisions', op: 'delete', hlc: h(30) });
  add('append-only/delete-of-unknown-row', null, { table: 'events', op: 'delete', hlc: h(30) });
  add('append-only/stale-fence-before-append-check', merge(null, op({ table: 'posts', op: 'upsert', hlc: h(10), fence: 2, changedCols: { body: 'x' }, envelope: { body: 'x' } })).state, { table: 'posts', op: 'upsert', hlc: h(30), fence: 1, changedCols: { body: 'y' }, envelope: { body: 'y' } });
  add('append-only/write-after-tombstone-merges', merge(null, op({ table: 'posts', op: 'delete', hlc: h(10) })).state, { table: 'posts', op: 'upsert', hlc: h(30), changedCols: { body: 'z' }, envelope: { body: 'z' } });
  void deletedPost;
  add('append-only/namespace-is-ignored', merge(null, op({ namespace: 'plugin:notes', table: 'posts', op: 'upsert', hlc: h(10), changedCols: { body: 'x' }, envelope: { body: 'x' } })).state, { namespace: 'plugin:notes', table: 'posts', op: 'upsert', hlc: h(30), changedCols: { body: 'y' }, envelope: { body: 'y' } });

  // Forum rows: the namespace does not change the merge.
  const forumTask = merge(null, op({ namespace: 'plugin:forum', op: 'upsert', hlc: h(20), fence: 2, changedCols: { title: 'a', status: 'open' }, envelope: { title: 'a', status: 'open' } })).state;
  add('forum/tasks-stale-fence-refused-whole', forumTask, { namespace: 'plugin:forum', op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: 'b', status: 'done' }, envelope: { title: 'b', status: 'done' } }, RELEASED.forumFence);
  const forumTie = merge(null, op({ namespace: 'plugin:forum', op: 'upsert', hlc: h(10), fence: 1, changedCols: { status: '\uFF61' }, envelope: { status: '\uFF61' } })).state;
  add('forum/equal-stamp-utf16-order', forumTie, { namespace: 'plugin:forum', op: 'upsert', hlc: h(10), fence: 1, changedCols: { status: '\uD83D\uDE00' }, envelope: { status: '\uD83D\uDE00' } }, RELEASED.forumTie);

  // Cases that tell apart one-line changes to the function (mutants), each named in
  // MUTANTS below.
  add('mutant/field-clock-equal-to-delete-clock-stays-deleted', shapes.tombstone, { op: 'upsert', hlc: h(30), fence: 2, changedCols: { title: 't20' }, envelope: { title: 't20', _col_hlcs: { title: h(20) } } });
  add('mutant/changed-value-wins-over-envelope-value', live, { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 'a' }, envelope: { title: 'z', _col_hlcs: { title: h(10) } } });
  const untrackedThenTracked = merge(merge(null, op({ op: 'upsert', hlc: h(10), fence: 1, changedCols: {}, envelope: { note: 'n10' } })).state, op({ op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: 't30' }, envelope: { title: 't30' } })).state;
  add('mutant/delete-clears-untracked-field-row-stays-live', untrackedThenTracked, { op: 'delete', hlc: h(20), fence: 1 });
  add('mutant/missing-value-ties-as-null', shapes['tombstone-residual'], { op: 'upsert', hlc: h(18), fence: 3, changedCols: {}, envelope: { title: null, _col_hlcs: { title: h(15) } } });
  add('mutant/keys-sort-ascending-in-ties', at({ a: 1, b: 2 }, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: { b: 1, a: 2 } }, envelope: { title: { b: 1, a: 2 } } });
  add('mutant/nested-keys-compare-escaped', at({ 'a"b': 1 }, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: { 'a#': 1 } }, envelope: { title: { 'a#': 1 } } });

  // Boundaries.
  const PACKED_MAX = '99999999999999999-ffffffffffffffff';
  const ZERO = '00000000000000000-0000000000000000';
  add('boundary/packed-maximum-stamp-wins', live, { op: 'upsert', hlc: PACKED_MAX, fence: 1, changedCols: { title: 'max' }, envelope: { title: 'max' } });
  add('boundary/zero-stamp-on-empty-row', null, { op: 'upsert', hlc: ZERO, fence: 0, changedCols: { title: 'zero' }, envelope: { title: 'zero' } });
  add('boundary/zero-stamp-loses', live, { op: 'upsert', hlc: ZERO, fence: 1, changedCols: { title: 'zero' }, envelope: { title: 'zero' } });
  add('boundary/maximum-fence', live, { op: 'upsert', hlc: h(5), fence: Number.MAX_SAFE_INTEGER, changedCols: { title: 'f' }, envelope: { title: 'f' } });
  add('boundary/counter-9999-before-next-ms', at('t10', 10, { hlc: h(10, 9999) }), { op: 'upsert', hlc: h(11, 0), fence: 1, changedCols: { title: 'next' }, envelope: { title: 'next' } });
  add('boundary/next-ms-after-counter-9999', at('t11', 11, { hlc: h(11, 0) }), { op: 'upsert', hlc: h(10, 9999), fence: 1, changedCols: { title: 'prev' }, envelope: { title: 'prev' } });
  add('names/underscore-and-empty-field-names-merge', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { _private: 1, '': 'empty' }, envelope: { _private: 1, '': 'empty', _note: 'n' } }, RELEASED.underscore);
  add('values/nested-reserved-keys-are-plain-data', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { title: { '~u:x': 1, __deleted: true, _col_hlcs: { a: h(1) } } }, envelope: { title: { '~u:x': 1, __deleted: true, _col_hlcs: { a: h(1) } } } });
  add('equal-stamp/u2028-against-u007f', at('\u007f', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: '\u2028' }, envelope: { title: '\u2028' } });
  add('equal-stamp/u007f-against-u2028', at('\u2028', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: '\u007f' }, envelope: { title: '\u007f' } });
  add('equal-stamp/lone-surrogates', at('\uD800', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: '\uDC00' }, envelope: { title: '\uDC00' } });
  add('equal-stamp/lone-high-surrogate-against-pair', at('\uD83D\uDE00', 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: '\uD83D' }, envelope: { title: '\uD83D' } });
  add('equal-stamp/lone-surrogate-key', at({ '\uDBFF': 1 }, 10), { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: { '\uE000': 1 } }, envelope: { title: { '\uE000': 1 } } });

  // A row through more than two steps: each case's stored row is the previous case's result.
  const steps = [
    { op: 'upsert', hlc: h(10), fence: 1, changedCols: { title: 't10', status: 'open' }, envelope: { title: 't10', status: 'open' } },
    { op: 'delete', hlc: h(20), fence: 1 },
    { op: 'upsert', hlc: h(25), fence: 1, changedCols: { title: 't25' }, envelope: { title: 't25', status: 's15', _col_hlcs: { status: h(15) } } },
    { op: 'delete', hlc: h(26), fence: 1 },
    { op: 'upsert', hlc: h(40), fence: 2, changedCols: {}, envelope: { status: 's30', note: 'n40', _col_hlcs: { status: h(30) } } },
    { op: 'upsert', hlc: h(35), fence: 2, changedCols: { title: 't35' }, envelope: { title: 't35' } },
  ];
  let row = null;
  steps.forEach((step, i) => {
    add(`sequence/step-${i + 1}`, row, step);
    row = merge(plain(row), op(JSON.parse(JSON.stringify(step)))).state;
  });

  // Field names that are members of the JavaScript Object prototype. constructor, __proto__,
  // and prototype are refused earlier by validation (SECRET_DETECTED); the others reach the
  // function, which reads the inherited member as a field clock.
  const PROTO_NOTE = 'constructor, __proto__, and prototype are refused earlier by validateSyncOpSafety (SECRET_DETECTED); toString, valueOf, hasOwnProperty and the other Object.prototype members reach the merge, which reads the inherited member as the field clock.';
  add('prototype/changed-tostring-throws', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { toString: 'x' }, envelope: { toString: 'x' } }, null, { note: PROTO_NOTE });
  add('prototype/changed-hasownproperty-on-empty-row-throws', null, { op: 'upsert', hlc: h(30), fence: 0, changedCols: { hasOwnProperty: 'x' }, envelope: { hasOwnProperty: 'x' } }, null, { note: PROTO_NOTE });
  add('prototype/embedded-valueof-throws', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: {}, envelope: { valueOf: 'x', _col_hlcs: { valueOf: h(30) } } }, null, { note: PROTO_NOTE });
  add('prototype/envelope-only-tostring-is-skipped', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: {}, envelope: { toString: 'x' } }, null, { note: PROTO_NOTE });
  add('prototype/higher-fence-valueof-is-stored', live, { op: 'upsert', hlc: h(30), fence: 2, changedCols: { valueOf: 'v' }, envelope: { valueOf: 'v' } }, null, { note: PROTO_NOTE });
  add('prototype/constructor-refused-by-validation', live, { op: 'upsert', hlc: h(30), fence: 1, changedCols: { constructor: 'x' }, envelope: { constructor: 'x' } }, null, { note: PROTO_NOTE });
  return cases;
}

/** Mutants of `mergeEntityEnvelope` and `stableJson`: each must change some case's result. */
export const MUTANTS = [
  ['deleted when the delete clock equals the last field clock', 'compareHlc(finalDeleteHlc, maxLiveColHlc) >= 0', 'compareHlc(finalDeleteHlc, maxLiveColHlc) > 0'],
  ['envelope loop skips fields the change lists', 'if (changedSet.has(col)) continue;', ''],
  ['delete strips ~u: before removing the value', 'const envKey = key.startsWith(UNTRACKED_PREFIX)', 'const envKey = false'],
  ['nested keys are escaped in canonical text', '`${JSON.stringify(k)}:${stableJson(rec[k])}`', '`"${k}":${stableJson(rec[k])}`'],
  ['a lower fence is refused', 'if (current && incomingFence < currentFence)', 'if (current && incomingFence <= currentFence)'],
  ['a higher fence wins without comparing stamps', 'if (fenceAdvanced || winsLww(stamp, val, prevHlc, envelope[col]))', 'if (winsLww(stamp, val, prevHlc, envelope[col]))'],
  ['a delete clears fields at its own stamp', 'if (fenceAdvanced || compareHlc(stamp, deleteHlc) <= 0)', 'if (fenceAdvanced || compareHlc(stamp, deleteHlc) < 0)'],
  ['an unstamped field is skipped once tracked', 'if (col in colHlcs) continue;', ''],
  ['an identical append-only replay is not refused', 'return stableJson(candidate) === stableJson(current.envelope)', 'return stableJson(candidate) !== stableJson(current.envelope)'],
  ['a missing value is written as null in canonical text', 'return JSON.stringify(value) ?? "null";', 'return JSON.stringify(value) ?? "undefined";'],
  ['canonical text sorts keys ascending', 'const keys = Object.keys(rec).sort();', 'const keys = Object.keys(rec).sort().reverse();'],
  ['equal stamps compare canonical text', 'return stableJson(incomingVal) >= stableJson(existingVal);', 'return true;'],
];

const DEFECT_TEXT = {
  'untracked-clock-ignored': 'A stamped write compares only against a tracked field clock, so it replaces a value whose untracked (~u:) clock is later.',
  'delete-clock-clears-later-field': 'After a higher fence writes a field at or below the delete clock and the row stays live, a delete at that fence clears the field whatever its own stamp.',
  'prototype-field-name': 'A field named like an Object.prototype member reads the inherited member as its clock: the merge throws TypeError or skips the field.',
};

/** The defect a case shows, from the case and its result alone; null when it shows none. */
export function defectOf(stored, change, expect) {
  const inherited = (k) => k in Object.prototype;
  const fields = [...Object.keys(change.changedCols ?? {}), ...Object.keys(change.envelope ?? {})];
  if (fields.some(inherited) && (expect.throws || (!expect.state.deleted && expect.reason === undefined && fields.filter(inherited).some((k) => !Object.hasOwn(expect.state.envelope, k))))) {
    return 'prototype-field-name';
  }
  if (expect.throws || !stored || expect.reason !== undefined) return null;
  const fence = change.fence ?? 0;
  if (change.op === 'upsert') {
    for (const [k, clock] of Object.entries(stored.colHlcs)) {
      if (!k.startsWith('~u:')) continue;
      const f = k.slice(3);
      const now = expect.state.colHlcs[f];
      if (!(f in stored.colHlcs) && now !== undefined && now < clock && fence <= stored.fence) return 'untracked-clock-ignored';
    }
  } else if (fence === stored.fence && !stored.deleted) {
    for (const [k, clock] of Object.entries(stored.colHlcs)) {
      if (k === '__deleted' || clock <= change.hlc) continue;
      const f = k.startsWith('~u:') ? k.slice(3) : k;
      if (Object.hasOwn(stored.envelope, f) && !Object.hasOwn(expect.state.envelope, f)) return 'delete-clock-clears-later-field';
    }
  }
  return null;
}

/** Canonical JSON: keys sorted in UTF-16 order, so the bytes do not follow insertion order. */
export function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}

/** Builds the fixture object by running `merge` (and the relay's `validate`) over every case. */
export function buildFixture(merge, validate) {
  const seen = new Set();
  const cases = [];
  for (const c of [...namedCases(merge), ...gridCases(merge)]) {
    if (seen.has(c.name)) throw new Error(`duplicate case name ${c.name}`);
    seen.add(c.name);
    const stored = plain(c.stored);
    const change = changeOf(c.change);
    let expect;
    try {
      const result = merge(plain(c.stored), JSON.parse(JSON.stringify(c.change)));
      expect = { applied: result.applied };
      if (result.reason !== undefined) expect.reason = result.reason;
      expect.state = plain(result.state);
    } catch (error) {
      expect = { throws: error.name };
    }
    const out = { name: c.name, stored, change: plain(change), expect };
    const verdict = validate(JSON.parse(JSON.stringify(c.change)));
    if (!verdict.ok) out.relayRefuses = verdict.code;
    const defect = defectOf(stored, change, expect);
    if (defect) out.knownDefect = defect;
    if (c.releasedClient) out.releasedClient = c.releasedClient;
    if (c.note) out.note = c.note;
    cases.push(out);
  }
  return {
    format: 'sync-merge-v1',
    description:
      'Generated from mergeEntityEnvelope by scripts/sync-merge-fixture.mjs in vaportown/vaportown. Each case gives a stored row (null when absent), an incoming change, and the result: whether it applied, the refusal reason if any, and the stored row after the merge. Field clocks live in state.colHlcs; the key __deleted holds the row delete clock, and a key with the prefix ~u: holds the row-stamp clock of a field the writer did not track. Values compare as canonical JSON (keys sorted, JavaScript number text) in UTF-16 code units. A case with releasedClient is one where the released Rust client merges differently; the text names what it does. expect.throws names the error the function throws. state.colHlcs keeps untracked clocks under ~u:<field>; the relay sends them on the wire under the bare field name (wireFieldClocks). relayRefuses gives the code validateSyncOpSafety refuses the change with before any merge: the relay never merges such a change. knownDefect names a defect of today\'s function that the case shows; the ids are listed in knownDefects. Every object in this file is written with its keys sorted.',
    knownDefects: DEFECT_TEXT,
    cases,
  };
}

/** One case per line, so a change to the function shows as a readable diff. */
export function renderFixture(fixture) {
  const lines = fixture.cases.map((c) => canonical(c));
  return `{\n  "cases": [\n    ${lines.join(',\n    ')}\n  ],\n  "description": ${JSON.stringify(fixture.description)},\n  "format": ${JSON.stringify(fixture.format)},\n  "knownDefects": ${canonical(fixture.knownDefects)}\n}\n`;
}

/**
 * Runs the cases with V8 precise block coverage on and returns the fixture text plus the
 * blocks of `mergeEntityEnvelope` and `winsLww` that never ran (empty when every branch ran).
 * The engine module must not have been imported before this call in the same process.
 */
export async function generateWithCoverage() {
  const session = new Session();
  session.connect();
  await session.post('Profiler.enable');
  await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
  const engine = await import(pathToFileURL(ENGINE_PATH).href);
  const text = renderFixture(buildFixture(engine.mergeEntityEnvelope, engine.validateSyncOpSafety));
  const { result } = await session.post('Profiler.takePreciseCoverage');
  await session.post('Profiler.stopPreciseCoverage');
  session.disconnect();
  const script = result.find((s) => s.url === pathToFileURL(ENGINE_PATH).href);
  if (!script) throw new Error('no coverage for sync-engine.ts');
  const report = {};
  for (const name of ['mergeEntityEnvelope', 'winsLww']) {
    const fn = script.functions.find((f) => f.functionName === name);
    if (!fn) throw new Error(`no coverage for ${name}`);
    report[name] = {
      blocks: fn.ranges.length,
      unexecuted: fn.ranges.filter((r) => r.count === 0).map((r) => [r.startOffset, r.endOffset]),
    };
  }
  return { text, coverage: report };
}

async function main() {
  const write = process.argv.includes('--write');
  const { text, coverage } = await generateWithCoverage();
  for (const [name, { blocks, unexecuted }] of Object.entries(coverage)) {
    console.log(`${name}: ${blocks - unexecuted.length}/${blocks} blocks executed`);
  }
  const missed = Object.values(coverage).some((c) => c.unexecuted.length > 0);
  if (missed) {
    console.error('Some blocks never ran; add a case that reaches them:', JSON.stringify(coverage));
    process.exit(1);
  }
  const count = JSON.parse(text).cases.length;
  if (write) {
    writeFileSync(FIXTURE_PATH, text);
    console.log(`wrote ${count} cases to tests/fixtures/sync-merge-v1.json`);
    return;
  }
  const current = readFileSync(FIXTURE_PATH, 'utf8');
  if (current !== text) {
    console.error('tests/fixtures/sync-merge-v1.json is stale; run with --write and copy it to the vapor repository.');
    process.exit(1);
  }
  console.log(`tests/fixtures/sync-merge-v1.json is current (${count} cases)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
