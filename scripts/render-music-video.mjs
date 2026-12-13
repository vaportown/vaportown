// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Draw the player's visualizer at frame timestamps. Neither audio playback nor
// the browser's refresh rate advances the clock during a render.
import {execFileSync, spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {link, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {dirname, join, resolve} from 'node:path';
import {buffer} from 'node:stream/consumers';
import {parseArgs} from 'node:util';
import * as music from 'vapor-music';
import {exportFile} from '../apps/web/music/open/export-files.mjs';
import {asScore} from '../apps/web/music/open/text.mjs';

const usage = `node scripts/render-music-video.mjs score.v19 movie.mp4 [--audio master.wav]
node scripts/render-music-video.mjs score.v19 still.png [--start 2.5]
node scripts/render-music-video.mjs score.v19 shots.png --stills 0,2.5,5

--width 1920 --height 1080 --scale 1    Use --scale 2 for 2× supersampling.
--fps 60 --start 0 --duration 10         Omit --duration to run through the audio tail.
--shutter 180                            Average four samples over half a frame.

Install the pinned Chromium with npx --no-install playwright-core install chromium.
MP4 needs FFmpeg with libx264 and ffprobe. Without --audio, the player renders the mix.
Use new output paths. A list of stills writes shots-001.png, shots-002.png, and so on.`;

export function renderOptions(args) {
  const names = ['width', 'height', 'scale', 'fps', 'audio', 'start', 'duration', 'stills', 'shutter'];
  const {values, positionals} = parseArgs({args, allowPositionals: true,
    options: Object.fromEntries(names.map(name => [name, {type: 'string'}]))});
  if (Object.values(values).some(value => !value.trim())) throw Error(usage);
  const [input, output] = positionals;
  if (positionals.length !== 2 || !/\.(mp4|png)$/i.test(output)) throw Error(usage);
  const width = Number(values.width ?? 1920), height = Number(values.height ?? 1080);
  const scale = Number(values.scale ?? 1), fps = Number(values.fps ?? 60);
  const shutter = Number(values.shutter ?? 0);
  const start = Number(values.start ?? 0), duration = Number(values.duration ?? Infinity);
  if (![width, height].every(n => n >= 2 && n <= 4096 && n % 2 === 0)) throw Error('Use even dimensions from 2 to 4096 pixels.');
  if (![1, 2].includes(scale)) throw Error('Choose --scale 1 or 2.');
  if (!(shutter >= 0 && shutter <= 360)) throw Error('Use a shutter angle from 0 to 360 degrees.');
  if (!Number.isInteger(fps) || fps < 1 || fps > 120) throw Error('Use a frame rate from 1 to 120 fps.');
  if (duration <= 0 || (values.duration != null && !Number.isFinite(duration))) throw Error('Use a positive duration in seconds.');
  const times = values.stills?.split(',').map(t => t.trim() ? Number(t) : NaN);
  if (![start, ...(times ?? [])].every(t => Number.isFinite(t) && t >= 0)) throw Error('Use nonnegative times in seconds.');
  const png = /\.png$/i.test(output);
  if (times && (!png || values.start != null)) throw Error('Use --stills with a PNG path and omit --start.');
  const stills = png ? (times ?? [start]).map((time, i) => ({
    time, file: times ? output.slice(0, -4) + '-' + String(i + 1).padStart(3, '0') + '.png' : output,
  })) : null;
  return {input, output, audio: values.audio, width, height, scale, fps, start, duration, shutter, stills};
}

// A rotated grid covers four subpixels. The shutter angle is the fraction
// of one frame interval that the virtual camera spends gathering light.
export function sampleOffsets({shutter, fps}) {
  if (!shutter) return [{x: 0, y: 0, dt: 0}];
  return [[-3, -1], [1, -3], [-1, 3], [3, 1]].map(([x, y], i) => ({
    x: x / 8, y: y / 8, dt: (i - 1.5) / 4 * shutter / (360 * fps),
  }));
}

export function clipRange({start, duration, fps}, seconds) {
  const length = Math.min(duration, seconds - start);
  if (!Number.isFinite(length) || length <= 0) throw Error('Choose a start time before the audio ends.');
  // Round up the last partial frame. Ignore floating point noise at an exact frame boundary.
  return {length, count: Math.max(1, Math.ceil(length * fps - 1e-9))};
}

// Keep scores out of URLs. The browser can load only the player's modules.
// esbuild produces Uint8Array, but Playwright accepts a Buffer or string body.
export function assetResponse(assets, origin, request) {
  const url = new URL(request.url());
  if (url.origin !== origin || request.method() !== 'GET') return null;
  if (url.pathname === '/') return {
    contentType: 'text/html', body: '<!doctype html><canvas></canvas>',
    headers: {'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self'"},
  };
  const photo = /^\/open\/(desk|pool)\.webp$/.test(url.pathname);
  const body = (photo || url.pathname.endsWith('.mjs')) && assets.get(url.pathname.slice(1));
  return body ? {contentType: photo ? 'image/webp' : 'text/javascript', body: Buffer.from(body)} : null;
}

async function withVisualizer(score, opts, origin, draw) {
  const {width, height, scale} = opts;
  const {musicAssets} = await import('../apps/web/music/build.mjs');
  const {launchMusicBrowser} = await import('./music-journey.cjs');
  const assets = await musicAssets(), browser = await launchMusicBrowser();
  let context, view;
  try {
    context = await browser.newContext({serviceWorkers: 'block'});
    const page = await context.newPage();
    let error;
    page.on('console', message => { if (message.type() === 'error') error ??= Error(message.text()); });
    page.on('pageerror', cause => { error ??= cause; });
    await context.route('**/*', route => {
      const response = assetResponse(assets, origin, route.request());
      return response ? route.fulfill(response) : route.abort();
    });
    await page.goto(origin);
    view = await page.evaluateHandle(async ({score, width, height, scale, samples}) => {
      const [{check}, {createVisualizer}] = await Promise.all([import('/index.mjs'), import('/open/visualizer.mjs')]);
      const {performance} = check(score);
      if (!performance.events.length) throw Error('Add notes to the score before rendering.');
      const canvas = document.querySelector('canvas');
      const scene = createVisualizer(canvas, {exporting: true});
      scene.show(performance);
      scene.resize(width, height, scale);
      // A camera cut falls on a bar line. Close the shutter for its
      // boundary frame so two different shots never ghost into each other.
      const bars = performance.sections.flatMap(sec => Array.from({length: sec.bars},
        (_, i) => sec.start + i * (sec.end - sec.start) / sec.bars));
      const half = samples.at(-1).dt;
      const target = new OffscreenCanvas(width, height).getContext('2d', {alpha: false});
      let previous;
      return {
        draw(time) {
          // The player skips a repeated timestamp. Its WebGL drawing buffer
          // may already be empty, but the offscreen copy keeps those pixels.
          if (time === previous) return target;
          const boundary = half && bars.some(t => Math.abs(t - time) <= half);
          for (const [i, sample] of samples.entries()) {
            scene.paint(boundary ? time : Math.max(0, time + sample.dt), sample);
            if (canvas.width !== width * scale || canvas.height !== height * scale || canvas.getContext('webgl2').isContextLost())
              throw Error('The graphics device could not draw this size. Reduce the dimensions or scale.');
            // Read the drawing buffer before the browser presents it. At 2×,
            // bilinear filtering samples the four source pixels of each output pixel.
            target.globalAlpha = 1 / (i + 1);
            target.drawImage(canvas, 0, 0, width, height);
          }
          previous = time;
          return target;
        },
        dispose: () => scene.dispose(),
      };
    }, {score, width, height, scale, samples: sampleOffsets(opts)});
    // Stop intercepting before streaming video. Otherwise every frame is
    // serialized into the debugging protocol, even for a loopback request.
    if (!opts.stills) await context.unrouteAll();
    await draw(view);
    if (error) throw error;
  } finally {
    await view?.evaluate(v => v.dispose()).catch(() => {});
    try { await context?.close(); } finally { await browser.close(); }
  }
}

async function movie(score, opts, dir) {
  const {width, height, start, fps, output} = opts;
  const audio = opts.audio ? resolve(opts.audio) : join(dir, 'mix.wav'), file = join(dir, 'video.mp4');
  if (!opts.audio) await writeFile(audio, exportFile({text: score, kind: 'wav'}, music).stream());
  const {streams: [wav]} = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-f', 'wav', '-i', audio,
    '-select_streams', 'a:0', '-show_entries', 'stream=duration_ts,sample_rate', '-of', 'json'], {encoding: 'utf8'}));
  const {length, count} = clipRange(opts, wav.duration_ts / wav.sample_rate);
  const encoder = spawn('ffmpeg', ['-nostdin', '-loglevel', 'error', '-n',
    '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', width + 'x' + height, '-framerate', String(fps), '-i', 'pipe:0',
    '-ss', start.toFixed(9), '-t', length.toFixed(9), '-f', 'wav', '-i', audio,
    '-map', '0:v', '-map', '1:a', '-map_metadata', '-1',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,setsar=1', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-profile:v', 'high', '-crf', '16', '-g', String(fps * 2), '-flags:v', '+cgop',
    '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', file],
    {stdio: ['pipe', 'ignore', 'inherit']});
  let failure, next = 0;
  const fail = error => { failure ??= error; };
  encoder.on('error', fail);
  encoder.stdin.on('error', fail);
  const done = new Promise(resolve => encoder.once('close', resolve));

  // One raw frame at a time, with backpressure from the encoder. A binary
  // Blob avoids sending millions of pixels through the browser control channel.
  const path = '/' + randomUUID() + '/';
  const server = createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== path + next || Number(req.headers['content-length']) !== width * height * 4) {
      res.writeHead(404).end();
      return;
    }
    try {
      const frame = await buffer(req);
      await new Promise((resolve, reject) => encoder.stdin.write(frame, e => e ? reject(e) : resolve()));
      next++;
      if (next % (fps * 5) === 0 || next === count) console.log(next + '/' + count + ' frames');
      res.writeHead(204).end();
    } catch (error) { fail(error); res.writeHead(500).end(); }
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    await withVisualizer(score, opts, 'http://127.0.0.1:' + server.address().port, view =>
      view.evaluate(async (v, {path, start, fps, count}) => {
        for (let i = 0; i < count; i++) {
          const target = v.draw(start + i / fps);
          const frame = target.getImageData(0, 0, target.canvas.width, target.canvas.height);
          const response = await fetch(path + i, {method: 'POST', body: new Blob([frame.data])});
          if (!response.ok) throw Error('The video encoder rejected frame ' + i);
        }
      }, {path, start, fps, count}));
  } catch (error) { fail(error); }
  finally {
    server.close();
    server.closeAllConnections();
    encoder.stdin.end();
  }
  const code = await done;
  if (failure) throw failure;
  if (code !== 0 || next !== count) throw Error('FFmpeg stopped before finishing the video.');
  await link(file, output);
}

async function main(args) {
  if (args.includes('--help')) return console.log(usage);
  const opts = renderOptions(args);
  for (const path of opts.stills?.map(s => s.file) ?? [opts.output]) {
    if (existsSync(path)) throw Error(path + ' already exists. Choose a new output path.');
  }
  const score = asScore(await readFile(opts.input, 'utf8'));
  if (opts.stills) {
    await withVisualizer(score, opts, 'https://music.invalid', async view => {
      for (const {time, file} of opts.stills) {
        const bytes = await view.evaluate(async (v, t) =>
          new Uint8Array(await (await v.draw(t).canvas.convertToBlob()).arrayBuffer()), time);
        await writeFile(file, bytes, {flag: 'wx'});
      }
    });
  } else {
    // Publish only a finished movie. A hard link also refuses a destination
    // someone created between the initial check and the last encoded frame.
    const dir = await mkdtemp(join(dirname(resolve(opts.output)), '.vapor-video-'));
    try { await movie(score, opts, dir); }
    finally { await rm(dir, {recursive: true, force: true}); }
  }
}

if (import.meta.main) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
