// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {crc32} from 'node:zlib';
import fc from 'fast-check';
import * as music from 'vapor-music';
import {exportFile} from '../../apps/web/music/open/export-files.mjs';

// Read the directory from the end, follow each local offset and verify the stored bytes independently.
async function extract(blob: Blob) {
  assert.equal(blob.type, 'application/zip');
  const zip = Buffer.from(await blob.arrayBuffer()), end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  const count = zip.readUInt16LE(end + 10), start = zip.readUInt32LE(end + 16);
  assert.equal(zip.readUInt16LE(end + 8), count);
  assert.equal(start + zip.readUInt32LE(end + 12), end);
  const files = new Map<string, Buffer>();
  let cursor = start, next = 0;
  for (let i = 0; i < count; i++) {
    assert.equal(zip.readUInt32LE(cursor), 0x02014b50);
    assert.equal(zip.readUInt16LE(cursor + 8), 0);
    assert.equal(zip.readUInt16LE(cursor + 10), 0);
    const length = zip.readUInt16LE(cursor + 28), size = zip.readUInt32LE(cursor + 24);
    const name = zip.toString('utf8', cursor + 46, cursor + 46 + length);
    assert.match(name, /^(score\.(mid|v19)|mix\.wav|[0-9]+-[a-zA-Z0-9_@]{1,64}\.wav)$/);
    assert.equal(zip.readUInt32LE(cursor + 20), size);
    const local = zip.readUInt32LE(cursor + 42);
    assert.equal(local, next);
    assert.equal(zip.readUInt32LE(local), 0x04034b50);
    assert.deepEqual(zip.subarray(local + 4, local + 30), zip.subarray(cursor + 6, cursor + 32));
    const from = local + 30 + length;
    assert.equal(zip.toString('utf8', local + 30, from), name);
    const data = zip.subarray(from, from + size);
    assert.equal(crc32(data), zip.readUInt32LE(cursor + 16));
    files.set(name, data);
    next = from + size;
    cursor += 46 + length;
  }
  assert.equal(cursor, end);
  assert.equal(next, start);
  assert.equal(new Set([...files.keys()].map(name => name.toLowerCase())).size, count);
  return files;
}

test('the score in the stem ZIP uses the same sharps as a desktop score', async () => {
  const input = 'v19.Blue/tempo=240/meter=1.4/key=F#m/p:piano/A=chords:F%23m;p:F#4';
  const files = await extract(exportFile({text: input, kind: 'stems'}, music));
  assert.equal(files.get('score.v19')!.toString(), 'v19.Blue/tempo=240/meter=1.4/key=Fsm/p:piano/A=chords:Fsm;p:Fs4');
});

const text = 'v19.Take/tempo=300/meter=1.4/human=0/fx:fuse/aA:emma.words=go,low.dly25/aa:filament/A=chords:Am;fx:1;aA:K1p5;into:rise';

test('stems line up with the standalone WAV and include the score, lyrics, silence, and transition effects', async () => {
  const files = await extract(exportFile({text: 'https://vapor.town/music/' + text + '?mix=trap', kind: 'stems'}, music));
  assert.equal(files.get('score.v19')!.toString(), text);
  assert.equal(files.get('score.mid')!.toString('ascii', 0, 4), 'MThd');
  assert.ok(files.get('score.mid')!.includes(Buffer.from([0xff, 5, 2, 103, 111]))); // “go”
  const wav = exportFile({text, kind: 'wav'}, music);
  assert.equal(wav.type, 'audio/wav');
  const reference = files.get('mix.wav')!;
  assert.deepEqual(Buffer.from(await wav.arrayBuffer()), reference);
  assert.equal(reference.readUInt16LE(20), 1);
  assert.equal(reference.readUInt16LE(34), 16);
  const frames = (reference.length - 44) / 4;
  assert.equal(frames, 44100 * 4.2);
  const names = ['00-returns.wav', '01-fx.wav', '02-aA.wav', '03-aa.wav', '04-@fx.wav'];
  assert.equal(files.size, names.length + 3);
  for (const name of names) {
    const audio = files.get(name)!;
    assert.equal(audio.toString('ascii', 0, 4), 'RIFF');
    assert.equal(audio.readUInt32LE(4), audio.length - 8);
    assert.equal(audio.toString('ascii', 8, 16), 'WAVEfmt ');
    assert.equal(audio.readUInt16LE(20), 3);
    assert.equal(audio.readUInt16LE(22), 2);
    assert.equal(audio.readUInt32LE(24), 44100);
    assert.equal(audio.readUInt16LE(34), 32);
    assert.equal(audio.toString('ascii', 38, 42), 'fact');
    assert.equal(audio.readUInt32LE(46), frames);
    assert.equal(audio.toString('ascii', 50, 54), 'data');
    assert.equal(audio.readUInt32LE(54), frames * 8);
    assert.equal(audio.length, 58 + frames * 8);
    assert.equal(audio.subarray(58).some(byte => byte !== 0), name !== '03-aa.wav');
  }
});

test('float exports preserve stereo samples beyond full scale and keep truncated or unsafe names distinct', async () => {
  const sample = fc.integer({min: -2048, max: 2048}).map(n => n / 1024);
  await fc.assert(fc.asyncProperty(fc.string({minLength: 1}), fc.array(fc.tuple(sample, sample), {minLength: 1}), async (name, values) => {
    const track = {rate: 44100, left: Float32Array.from(values, v => v[0]), right: Float32Array.from(values, v => v[1])};
    const stem = 'x'.repeat(64);
    const stems = new Map([['../' + name, track], [stem + 'a', track], [stem + 'A', track]]);
    const files = await extract(exportFile({text, kind: 'stems'}, {
      ...music, renderStems: () => ({...track, returns: track, stems}),
    }));
    assert.equal(files.size, 7);
    const audio = files.get('03-' + stem + '.wav')!;
    for (const [i, [l, r]] of values.entries()) {
      assert.equal(audio.readFloatLE(58 + i * 8), l);
      assert.equal(audio.readFloatLE(62 + i * 8), r);
    }
  }), {numRuns: 25});
});

test('oversized exports stop before synthesis and direct the listener to the CLI', () => {
  const blocked = () => { throw new Error('renderer reached'); };
  const engine = {...music, renderStems: blocked, renderAll: blocked};
  const medium = 'v19.Extended/tempo=120/v:emma/A=chords:E;bars:90;v:1';
  const long = 'v19.Long/tempo=20/v:emma/A=chords:E;bars:150;v:1';
  assert.throws(() => exportFile({text: medium, kind: 'stems', mobile: true}, engine), /vapor-music render .*--stems/);
  assert.throws(() => exportFile({text: medium, kind: 'stems'}, engine), /renderer reached/);
  for (const kind of ['stems', 'wav']) {
    assert.throws(() => exportFile({text: long, kind}, engine), /vapor-music render/);
    assert.throws(() => exportFile({text: 'v19.Empty', kind}, engine), /scene/);
  }
  assert.throws(() => exportFile({text, kind: 'other'}, engine), /WAV/);
});
