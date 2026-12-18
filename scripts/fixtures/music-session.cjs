#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The only executable named vapor on the journey's private PATH. All
// snapshots and files live below a new, empty, per-run temporary directory.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync, realpathSync, writeFileSync} = require('node:fs');
const {dirname, extname} = require('node:path');

assert.equal(process.cwd(), process.env.HOME);
assert.equal(process.env.PATH, process.cwd());
const panel = JSON.parse(readFileSync('panel.json'));
assert.equal(panel.id, process.env.VAPOR_SESSION_ID);
const [area, operation, source] = process.argv.slice(2);
if (area === 'files' && operation === 'add') {
  const file = realpathSync(source);
  assert.equal(dirname(dirname(file)), process.cwd());
  assert.ok(['.vmusic', '.wav'].includes(extname(file)));
  const bytes = readFileSync(file);
  const key = 'f_' + createHash('sha256').update(bytes).digest('hex').slice(0, 26);
  writeFileSync(key, bytes, {mode: 0o600});
  console.log(key);
} else if (area === 'files' && operation === 'cat') {
  assert.match(source, /^f_[0-9a-f]{26}$/);
  process.stdout.write(readFileSync(source));
} else if (area === 'panel' && operation === 'read') {
  console.log(JSON.stringify(panel));
} else {
  assert.deepEqual(process.argv.slice(2), ['panel', 'set', '--json-stdin']);
  const next = JSON.parse(readFileSync(0));
  for (const key of ['host_id', 'kind', 'id', 'revision']) assert.equal(next[key], panel[key]);
  if (process.env.INTERRUPT_PIN) process.exit(1);
  next.revision++;
  writeFileSync('panel.json', JSON.stringify(next));
  console.log(JSON.stringify(next));
}
