// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {asScore, portableText, rewriteIssue} from './text.mjs';

const utf8 = new TextEncoder();
const rate = 44100, tail = 4;
const checksumTable = Uint32Array.from({length: 256}, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

function header(length) {
  const bytes = new Uint8Array(length), view = new DataView(bytes.buffer);
  return {
    bytes,
    text: (at, s) => bytes.set(utf8.encode(s), at),
    u16: (at, n) => view.setUint16(at, n, true),
    u32: (at, n) => view.setUint32(at, n, true),
  };
}

// IEEE float stereo preserves headroom. The fact chunk counts frames in both channels together.
function* floatWav({left, right, rate}) {
  const frames = left.length, h = header(58);
  h.text(0, 'RIFF'); h.u32(4, 50 + frames * 8); h.text(8, 'WAVEfmt ');
  h.u32(16, 18); h.u16(20, 3); h.u16(22, 2);
  h.u32(24, rate); h.u32(28, rate * 8); h.u16(32, 8); h.u16(34, 32);
  h.text(38, 'fact'); h.u32(42, 4); h.u32(46, frames);
  h.text(50, 'data'); h.u32(54, frames * 8);
  yield h.bytes;

  const stride = 65536;
  const block = new Uint8Array(Math.min(frames, stride) * 8), view = new DataView(block.buffer);
  for (let start = 0; start < frames; start += stride) {
    const count = Math.min(stride, frames - start);
    for (let i = 0; i < count; i++) {
      view.setFloat32(i * 8, left[start + i], true);
      view.setFloat32(i * 8 + 4, right[start + i], true);
    }
    yield block.subarray(0, count * 8);
  }
}

// ZIP STORE with flat ASCII names. The audio budget keeps offsets below the ZIP32 limit.
// Snapshot each block before the encoder reuses it. No contiguous archive-sized buffer.
function archive() {
  const files = [], directory = [];
  let offset = 0, directorySize = 0;
  function add(name, blocks) {
    const local = header(30 + name.length), entry = header(46 + name.length);
    files.push(local.bytes);
    let crc = 0xffffffff, size = 0;
    for (const block of blocks) {
      for (let i = 0; i < block.length; i++) crc = (crc >>> 8) ^ checksumTable[(crc ^ block[i]) & 255];
      size += block.length;
      files.push(new Blob([block]));
    }
    local.u32(0, 0x04034b50); local.u16(4, 20);
    local.u16(12, 0x21); // Fixed DOS date, 1980-01-01.
    local.u32(14, ~crc); local.u32(18, size); local.u32(22, size);
    local.u16(26, name.length); local.text(30, name);
    entry.u32(0, 0x02014b50); entry.u16(4, 20);
    entry.bytes.set(local.bytes.subarray(4, 30), 6);
    entry.u32(42, offset); entry.text(46, name);
    directory.push(entry.bytes);
    directorySize += entry.bytes.length;
    offset += local.bytes.length + size;
  }
  function finish() {
    const end = header(22);
    end.u32(0, 0x06054b50);
    end.u16(8, directory.length); end.u16(10, directory.length);
    end.u32(12, directorySize); end.u32(16, offset);
    return new Blob([...files, ...directory, end.bytes], {type: 'application/zip'});
  }
  return {add, finish};
}

/** Render the same performance once for all files, including silent parts and transition effects. */
export function exportFile({text, kind, mobile = false}, music) {
  if (kind !== 'wav' && kind !== 'stems') throw new RangeError('Choose WAV or stems for audio export.');
  const score = asScore(text);
  const {performance} = music.check(score);
  if (!performance.sections.length) throw new RangeError('Add a scene before exporting audio.');
  // Reserve a stereo float pair and a second copy for encoding each track.
  // For the mix the second copy covers the 16-bit WAV and its Blob snapshot.
  const frames = Math.ceil((performance.seconds + tail) * rate);
  const tracks = kind === 'stems' ? performance.parts.length + 2 : 1;
  if (frames * tracks * 16 > (mobile ? 256 : 1024) * 1048576) {
    const command = kind === 'stems' ? 'vapor-music render "<link>" --stems tracks' : 'vapor-music render "<link>"';
    throw new RangeError('This export exceeds the browser memory budget. Shorten the score or use the CLI command ' + command + '.');
  }

  const options = {rate, tail, cache: music.noteCache(mobile ? 16 : 64)};
  const mix = kind === 'stems' ? music.renderStems(performance, options) : music.renderAll(performance, options);
  const wav = music.encodeWav(mix.left, mix.right, mix.rate);
  if (kind === 'wav') return new Blob([wav], {type: 'audio/wav'});

  const zip = archive();
  // A stem render can include flagged drafts. Keep those escapes verbatim.
  zip.add('score.v19', [utf8.encode(rewriteIssue(score) ? score : portableText(score))]);
  zip.add('score.mid', [music.trackMidi(performance)]);
  zip.add('mix.wav', [wav]);
  const width = Math.max(2, String(mix.stems.size).length);
  zip.add('0'.repeat(width) + '-returns.wav', floatWav(mix.returns));
  let index = 0;
  for (const [id, stem] of mix.stems) {
    const name = id.slice(0, 64).replace(/[^a-zA-Z0-9@]/g, '_');
    zip.add(String(++index).padStart(width, '0') + '-' + name + '.wav', floatWav(stem));
  }
  return zip.finish();
}
