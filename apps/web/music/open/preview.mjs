// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {createDjSession} from './dj-session.mjs';
import {createPlayback} from '../audio/play.mjs';

// The guide and the demo list share the same audio lock as the full player.
export function createPreview({onActive, onTick, previewStatus, styleNames}) {
  let playback = null, live = null, request, attempt = 0, active = null, offset = 0, loaded = false;
  const preview = createDjSession({styleNames, onEvict: stop});
  function stop() {
    attempt++;
    const previous = live;
    live = null;
    previous?.pause();
    request?.abort();
    request = null;
    active = null;
    loaded = false;
    playback?.pause();
    const context = playback?.context;
    if (context?.state === 'running') void context.suspend().catch(() => {});
    preview.release();
    onActive(null);
  }
  // Keep the grant and the attempt together. Pagehide, another example, or
  // eviction can cancel a request while its lock or holder is responding.
  async function reserve(current, notify) {
    let grant = await preview.claim();
    if (current !== attempt) return;
    if (grant.status === 'busy') {
      const holder = await preview.context(undefined, {timeout: 450});
      if (current !== attempt) return;
      if (holder.status === 'unavailable' || holder.status === 'idle' || holder.status === 'stale') {
        grant = await preview.claim({steal: true});
        if (current !== attempt) return;
      }
    }
    if (grant.status === 'owner') return true;
    stop();
    notify(grant.status === 'busy' ? 'Pause the music in your other tab to play this example.'
      : 'This browser could not reserve audio for the example.');
  }
  // Only the guide participates in the site's listening session. The public
  // element keeps its own transport on pages that embed it.
  function bindScore(player, notify) {
    const play = player.play.bind(player);
    player.play = async options => {
      if (live === player) throw new Error('This example is already starting or playing.');
      stop();
      const current = ++attempt;
      live = player;
      notify('Reserving audio');
      try {
        if (!await reserve(current, notify) || current !== attempt)
          throw new DOMException('Playback canceled', 'AbortError');
        return await play(options);
      } catch (error) {
        if (current === attempt) stop();
        throw error;
      }
    };
    for (const method of ['pause', 'stop']) {
      // Also cancel a pending grant, before the element has created a player.
      const end = player[method].bind(player);
      player[method] = () => {
        end();
        if (live === player) stop();
      };
    }
    const release = () => {
      if (live === player && player.state !== 'playing' && player.state !== 'preparing') stop();
    };
    player.addEventListener('ended', release);
    player.addEventListener('error', release);
    // A host can replace the score directly. Accepted edits reflect the new
    // attribute during playback and must retain the lock.
    new MutationObserver(release).observe(player, {attributes: true, attributeFilter: ['score', 'loop']});
  }
  function seek(button, at) {
    if (button !== active || !Number.isFinite(at) || at < 0) return;
    offset = at;
    if (loaded) playback.seek(at);
  }
  async function toggle(button, score, at = 0) {
    previewStatus('');
    if (active || live) {
      const same = active === button;
      stop();
      if (same) return;
    }
    if (!score) return;
    const current = ++attempt;
    active = button;
    offset = at;
    onActive(button);
    try {
      playback ??= createPlayback({
        worker: new Worker(new URL('../audio/worker.mjs', import.meta.url), {type: 'module'}),
        onEnd() { onTick?.(0); stop(); },
        onTick(time) { if (loaded) onTick?.(time); },
        onInterrupt: () => stop(),
        onError(error) { stop(); previewStatus(error.message); },
      });
      // Unlock on the initiating gesture. No notes are scheduled until the lock is ours.
      playback.volume(1);
      const unlocking = playback.unlock();
      // The guide supplies inline scores. Catalog scores arrive on demand, in parallel with the lock.
      request = new AbortController();
      const [granted, , text] = await Promise.all([
        reserve(current, previewStatus), unlocking, typeof score === 'function' ? score(request.signal) : score,
      ]);
      if (!granted || current !== attempt) return;
      if (playback.context && playback.context.state !== 'running') await playback.unlock();
      if (current !== attempt) return;
      playback.load(text, offset);
      loaded = true;
      await playback.play();
    } catch {
      if (current === attempt) { stop(); previewStatus('Audio did not start. Press Play to retry.'); }
    }
  }
  addEventListener('pagehide', event => {
    stop();
    playback?.dispose();
    playback = null;
    if (!event.persisted) preview.close();
  });
  return {stop, toggle, seek, bindScore};
}
