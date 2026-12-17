// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// One playing tab stages both scores. Ahead-of-time auto-DJ tracks and agent
// or listener submissions share the same beat-aligned dual-deck crossfader.
import {djContext, planTransition, readSubmission} from '../track/dj.mjs';
import {createDjSession} from './dj-session.mjs';
import {asScore} from './text.mjs';
import {check} from '../check.mjs';
import {scoreURL} from '../track/source.mjs';
import {styleNames} from '../compose/styles.mjs';

const $ = id => document.getElementById(id);
const refusal = reason => ({status: 'rejected', reason});
function rejection(reason) {
  if (reason === 'request-id-conflict') return 'Use a new request ID for a different score.';
  if (reason === 'no-transition-deck') return 'Start a set in the main music player to receive a track.';
  if (reason === 'invalid-request') return 'Check the score and session in the agent brief.';
  return reason || 'The playing tab declined this score.';
}
const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const strategyWord = strategy => ({blend: 'blend', pickup: 'drum pickup', echo: 'echo handoff', cut: 'quick cut'})[strategy];

export function createDjDesk({playback, current, switchTo, generate, onCancel, onEvict, modeControl, announce}) {
  const dialog = $('dj-set');
  let pending = null, lastReceipt = '', lastKey = '';
  // The gains can be changing before the main thread receives the cue marker.
  const phase = (progress = playback.transitionProgress) => pending ? progress?.phase ?? pending.phase : 'idle';
  const getContext = () => {
    const {score, performance, recipe} = current();
    if (!playback.playing || !performance?.sections.length) return null;
    return {...djContext(score, performance, Math.min(performance.seconds, playback.time)), mix: recipe || undefined,
      upNext: pending ? {title: pending.title, phase: phase(), strategy: pending.plan.strategy, auto: pending.origin === 'auto'} : null,
      skill: new URL('/music/skill.md', location.origin).href};
  };
  const session = createDjSession({
    styleNames,
    getContext,
    // Pause settles the mixer first. It can still report a completed fade.
    onEvict,
    accept: request => queue(request.score, request.mix, 'Submission', true, {origin: 'explicit', mode: 'soon', replaceAuto: true}),
  });
  function receipt(message, quiet = false) {
    lastReceipt = message;
    const node = $('dj-receipt');
    if (node) node.textContent = message;
    if (!quiet && message) announce(message);
  }

  function queue(score, recipe, author, syncControls = true, {origin = 'explicit', mode = 'soon', replace = false, replaceAuto = true} = {}) {
    if (!playback.playing) return refusal('Start playback before submitting a track.');
    const canSupersede = pending && phase() !== 'mixing' && (replace || (replaceAuto && pending.origin === 'auto'));
    if (pending && !canSupersede) return refusal('A track is already on deck. Submit a new request after it plays.');
    let result, plan;
    try {
      score = asScore(score);
      result = check(score);
      if (!result.performance.events.length) return refusal('The submitted score has no playable notes.');
      // open() preserves a score with warnings verbatim. Its URL must survive
      // the handoff before we let that score reach the incoming deck.
      if (result.warnings.length) scoreURL(score);
      const leadSeconds = mode === 'outro' ? 1.5 : .9;
      plan = planTransition(current().performance, result.performance, {at: playback.time, leadSeconds, mode, drums: true});
    } catch (error) { return refusal(error.message); }
    const next = {
      score, recipe, author, syncControls, origin, mode, result, plan,
      phase: 'preparing', title: result.track.title || 'Untitled',
    };
    const previous = playback.transitionState;
    try {
      const completion = playback.transition(score, plan, {
        origin,
        cueKind: mode === 'outro' ? 'outro' : 'soon',
        replace: Boolean(pending),
      });
      Promise.resolve(completion).then(state => {
        if (pending === next) changed(state);
      }, error => {
        if (pending === next) changed({phase: 'failed', reason: error.message});
      });
    } catch (error) { return refusal(error.message); }
    // The clock can pass the cue even while checking the new score. On
    // refusal the mixer retains its state object and the old cue stays ours.
    const accepted = playback.transitionState;
    if (!accepted || accepted === previous) {
      refresh(true);
      return refusal('The next track could not be cued. Try again while the current track is playing.');
    }
    pending = next;
    lastReceipt = '';
    // The mixer publishes its first state synchronously inside transition().
    changed(accepted);
    return {status: 'queued', title: next.title, plan: next.plan};
  }

  function fadeNow() {
    if (!pending || phase() === 'mixing' || !playback.playing) return false;
    const answer = queue(pending.score, pending.recipe, pending.author, pending.syncControls, {
      origin: 'explicit',
      mode: 'soon',
      replace: true,
    });
    if (answer.status === 'queued') {
      receipt('Fading into ' + answer.title + ' on the next bar.', true);
      return true;
    }
    return false;
  }

  function cancel(userInitiated = true) {
    if (!pending || phase() === 'mixing') return;
    const wasAuto = pending.origin === 'auto';
    playback.cancelTransition();
    if (userInitiated) onCancel?.(wasAuto);
  }

  // A manual load chooses its own score. The mixer can report a previous
  // handoff synchronously inside load() before a delayed marker arrives.
  function beforeLoad() {
    if (!pending) return;
    pending = null;
    receipt('');
    refresh(true);
  }

  function changed(event) {
    // Replacement, pause, seek, and device interruption all retire the cue.
    // A successor is installed only after the mixer accepts it.
    if (!event || !pending) return;
    const phase = event.phase ?? event.status;
    if (!phase || (event.text && event.text !== pending.score)) return;
    if (event.plan) pending.plan = event.plan;
    pending.phase = phase;
    if (phase === 'complete') {
      const next = pending;
      pending = null;
      switchTo(next);
      receipt('Mixed in ' + next.title + '. ' + next.plan.reason + '.', next.origin === 'auto' || next.author === 'Generator');
    } else if (phase === 'cancelled' || phase === 'failed') {
      const wasAuto = pending.origin === 'auto';
      pending = null;
      if ((!wasAuto && !event.replaced) || phase === 'failed') {
        receipt(phase === 'cancelled' ? 'Queued mix cancelled.' : (event.message || event.reason || 'The next score could not be cued.'));
      }
    }
    refresh(true);
  }

  function refresh(force = false) {
    const progress = playback.transitionProgress;
    const second = Math.floor(playback.time);
    const currentPhase = phase(progress);
    const pct = progress?.phase === 'mixing' ? Math.round(progress.progress * 100) : -1;
    const wait = progress ? Math.ceil(progress.startsIn) : -1;
    const key = [dialog.open, playback.playing, second, pending?.score ?? '', currentPhase, pct, wait, lastReceipt].join('|');
    if (!force && key === lastKey) return;
    lastKey = key;

    const active = current(), plan = pending?.plan;
    const running = currentPhase === 'mixing';
    const bars = plan?.barSeconds ? Math.max(1, Math.round(plan.duration / plan.barSeconds)) : null;
    const blendDetail = plan
      ? (plan.strategy === 'blend' && bars ? bars + (bars === 1 ? '-bar blend' : '-bar blend') : strategyWord(plan.strategy))
      : '';
    const countdown = wait > 0 ? clock(wait) : 'next beat';
    const cue = !pending ? ''
      : running ? 'Mixing · ' + Math.max(1, pct) + '%'
      : currentPhase === 'preparing' ? 'Preparing'
      : 'Fade in ' + countdown;

    const bar = $('deck-bar');
    if (bar) {
      bar.hidden = !pending;
      bar.dataset.phase = currentPhase;
      bar.style.setProperty('--mix-progress', running ? (Math.max(0.02, progress?.progress ?? 0) * 100).toFixed(1) + '%' : '0%');
      if (pending) {
        $('deck-badge').textContent = running ? 'Mixing' : pending.origin === 'auto' ? 'Auto-DJ' : 'Up next';
        $('deck-title').textContent = pending.title;
        $('deck-cue').textContent = running ? blendDetail + ' · ' + Math.max(1, pct) + '%' : blendDetail + ' · ' + (currentPhase === 'preparing' ? 'buffering' : countdown);
        $('deck-now').hidden = running || wait <= 2;
        $('deck-cancel').hidden = running;
      }
    }

    $('dj-current').textContent = active.title || 'Untitled';
    $('dj-current-meta').textContent = playback.playing ? active.now + ' · ' + clock(second) : 'Paused';
    $('dj-up-next').textContent = pending ? pending.title : 'No track queued';
    $('dj-plan').textContent = plan ? [cue, plan.reason, Math.round(plan.duration * 10) / 10 + 's overlap'].join(' · ') : '';
    $('dj-state').textContent = pending ? (running ? 'Mixing' : 'Queued') : '';
    $('dj-cancel').hidden = !pending || running;
    const djNow = $('dj-now');
    if (djNow) djNow.hidden = !pending || running || wait <= 2;
    $('dj-make').disabled = running;
    $('dj-make').textContent = playback.playing ? (pending ? 'Reroll deck' : 'Generate & mix') : 'Generate & play';
    $('dj-receipt').textContent = lastReceipt;
    $('newscore').disabled = running;
    // Same words again make a new take; new words (or none) compose afresh.
    const words = $('prompt')?.value.trim().replace(/\s+/g, ' ') ?? '', same = words && words === $('prompt')?.dataset.composed;
    $('newscore').textContent = same ? 'New take' : playback.playing ? 'Compose & fade' : 'Compose';
    modeControl?.sync?.();
  }

  async function send(score, mix, target, {probeTimeout = 550} = {}) {
    const active = await session.context(target, {timeout: probeTimeout});
    if (active.status !== 'active') return {status: active.status, reason: active.reason};
    const ack = await submit({version: 1, sessionId: active.sessionId, requestId: crypto.randomUUID(), score, mix: mix || undefined}, {timeout: 1800});
    return ack;
  }
  async function submit(request, options) {
    const ack = await session.submit(request, options);
    receipt(ack.status === 'queued' ? 'Queued ' + (ack.title || 'score') + ' in the playing tab.'
      : ack.status === 'stale' ? 'That set has ended. Press Play to start this score here.'
      : ack.status === 'rejected' ? rejection(ack.reason)
      : 'No receipt from the playing tab. Reopen the submission link to retry.');
    return ack;
  }

  $('dj-open').onclick = () => { dialog.showModal(); refresh(true); };
  $('dj-close').onclick = () => dialog.close();
  $('dj-make').onclick = () => generate();
  $('dj-cancel').onclick = () => cancel(true);
  if ($('dj-now')) $('dj-now').onclick = () => fadeNow();
  if ($('deck-now')) $('deck-now').onclick = () => fadeNow();
  if ($('deck-cancel')) $('deck-cancel').onclick = () => cancel(true);
  $('dj-copy').onclick = async () => {
    const active = await session.context();
    if (active.status !== 'active' || !active.context) { receipt('Play a score to start a DJ session.'); return; }
    const json = JSON.stringify(active.context, null, 2);
    try { await navigator.clipboard.writeText(json); receipt('Agent brief copied.'); }
    catch {
      const field = $('dj-brief');
      field.hidden = false; field.value = json; field.focus(); field.select();
      receipt('Select and copy the agent brief.');
    }
  };
  dialog.addEventListener('close', () => { $('dj-brief').hidden = true; $('dj-brief').value = ''; });
  dialog.addEventListener('keydown', event => event.stopPropagation());
  return {
    queue, fadeNow, cancel, beforeLoad, changed, refresh, send, submit, session,
    get pending() { return pending !== null; },
    get pendingOrigin() { return pending?.origin ?? null; },
    get phase() { return phase(); },
    receipt,
  };
}

// A shell agent can open a receipt URL. This path needs neither WebGL nor an AudioContext.
export function receiveSubmission(url) {
  const request = readSubmission(url);
  if (!request) return false;
  const session = createDjSession({styleNames});
  const preview = new URL(url);
  for (const key of ['submit', 'session', 'id']) preview.searchParams.delete(key);
  $('dj-preview').href = preview.href;
  $('loading-score')?.remove();
  for (const element of document.querySelectorAll('main > :not(#dj-handoff)')) element.hidden = true;
  $('dj-handoff').hidden = false;
  document.title = 'DJ handoff · Vapor Music';
  async function deliver() {
    const result = $('dj-response'), retry = $('dj-retry');
    retry.hidden = true;
    result.textContent = 'Sending to the playing tab…';
    const ack = await session.submit(request);
    result.dataset.status = ack.status;
    if (ack.status === 'queued') result.textContent = 'Queued ' + (ack.title || 'the score') + ' in the playing tab.';
    else if (ack.status === 'stale' || ack.status === 'idle') result.textContent = 'That listening session has ended. Copy a fresh agent brief from the playing tab.';
    else if (ack.status === 'rejected') result.textContent = rejection(ack.reason);
    else { result.textContent = 'The playing tab has not confirmed this handoff.'; retry.hidden = false; }
  }
  $('dj-retry').onclick = deliver;
  addEventListener('pagehide', event => { if (!event.persisted) session.close(); });
  void deliver();
  return true;
}
