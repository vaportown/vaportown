// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {effectTables, describeBuses, shapePatch, engines} from '../index.mjs';
import {arrange, smooth} from './motion.mjs';
import {direct, positions, perspective} from './choreography.mjs';
import {createStage} from './stage.mjs';
import {createWorld} from './world.mjs';
import {performers} from './performers.mjs';
import {lights} from './lights.mjs';
import {lens} from './lens.mjs';
import {bakeHall} from './irradiance.mjs';
import {scoreStage} from './score-stage.mjs';
import {keys} from './keys.mjs';
import {staves} from './staves.mjs';
import {direction} from './edits.mjs';
import {resonance} from './resonance.mjs';
import {playbackRatio, softwarePlayback} from './quality.mjs';

// The only clock is the performance time passed to paint(). The player
// shares its stage with the 3D roll. A movie gets its own offscreen stage.
export function createVisualizer(canvas, {stage, reducedMotion = false, exporting = false} = {}) {
  const surface = stage ?? createStage(canvas);
  const software = softwarePlayback(surface.renderer.getContext(), exporting);
  const scene = new T.Scene(), eye = new T.PerspectiveCamera(40, 1, .05, 100);
  const bake = bakeHall();
  const probe = new T.DataTexture(bake.data, bake.width, bake.height, T.RGBAFormat, T.UnsignedByteType);
  probe.minFilter = probe.magFilter = T.LinearFilter;
  probe.needsUpdate = true;
  const uniforms = {
    frame: {value: new T.Vector4()}, pulse: {value: new T.Vector4()}, optics: {value: new T.Vector4()},
    travel: {value: new T.Vector4()}, keyLight: {value: new T.Vector3()}, fillLight: {value: new T.Vector3()}, world: {value: 0},
    hall: {value: new T.Vector4()}, skew: {value: new T.Vector2()},
    clock: {value: new T.Vector4()}, sound: {value: new T.Vector4()}, wave: {value: new T.Vector4()},
    leftLamp: {value: new T.Vector3()}, rightLamp: {value: new T.Vector3()}, footLight: {value: new T.Vector3()},
    hallProbe: {value: probe}, lookingGlass: {value: 0}, mirror: {value: null},
  };
  const world = createWorld(scene, uniforms, software), cast = performers(scene, uniforms, software);
  const film = lens(surface.renderer, uniforms, software);
  const trails = lights(scene, uniforms), keyboard = keys(scene, uniforms);
  const hallSound = resonance(scene, uniforms);
  const parts = staves(scene, uniforms);
  let width = 1, height = 1, aspect = 1, focus = null, turn = 0, tilt = 0, cx = .5, cy = .5;
  let edges = {}, song = null, shots = [], score, lastTime;
  function frame() {
    const {left = 0, right = 0, top = 0, bottom = 0} = edges;
    const visible = Math.max(height * .25, height - top - bottom);
    aspect = Math.max(width * .32, width - left - right) / visible;
    cx = .5 + (left - right) / (2 * width);
    cy = .5 + (bottom - top) / (2 * height);
    uniforms.frame.value.set(cx, cy, width / visible, height / visible);
    eye.aspect = width / height;
    eye.fov = Math.atan(height / visible / 2.9) * 360 / Math.PI;
    eye.updateProjectionMatrix();
    lastTime = undefined;
  }

  function resize(w = canvas.clientWidth, h = canvas.clientHeight,
    ratio = playbackRatio(w, h, globalThis.devicePixelRatio || 1, software)) {
    if (!w || !h) return;
    width = w; height = h;
    surface.resize(w, h, ratio);
    film.resize(canvas.width, canvas.height);
    frame();
  }
  return {
    show(performance) {
      song = arrange(performance, {effectTables, describeBuses, shapePatch, engines});
      shots = direct(song);
      score = scoreStage(song);
      lastTime = undefined;
    },
    paint(now, {x = 0, y = 0} = {}) {
      if (!song || stage && now === lastTime) return;
      const centre = uniforms.frame.value;
      centre.x = cx + x / canvas.width;
      centre.y = cy + y / canvas.height;
      eye.projectionMatrix.elements[8] = 1 - 2 * centre.x;
      eye.projectionMatrix.elements[9] = 1 - 2 * centre.y;
      const f = song.at(now);
      if (!f) { surface.renderer.clear(); return; }
      const shot = shots[f.sec.index], motion = reducedMotion ? 0 : 1;
      const places = positions(shot, f, aspect, focus, reducedMotion);
      const seat = perspective(shot, f, aspect, focus, reducedMotion);
      uniforms.skew.value.set(seat.x, seat.y);
      uniforms.pulse.value.set(f.kick, f.snare, f.hat, f.rise).multiplyScalar(motion);
      world.set(shot, f, aspect, motion, turn, tilt, places);
      cast.draw(places, f, motion, turn, tilt, aspect);
      hallSound.draw(f, shot, places, motion, focus);
      keyboard.draw(score, song, f, places, motion, focus);
      parts.draw(score, song, f, places, aspect, motion);
      trails.draw(places, f, shot, aspect, motion, score, focus, turn, tilt);
      const exposure = (1 - smooth(1, 3.78, f.tail)) * (motion ? .16 + .84 * f.fade : 1);
      film.draw(scene, eye, exposure, .288 + f.rise * .24 * motion,
        motion * (f.kick * .5 + f.brake + f.rise), motion * (Math.floor(f.t * 24) % 137) * .413,
        direction(shot, f, places, motion, focus), places);
      lastTime = now;
    },
    resize,
    inset(next) { edges = next; frame(); },
    focus(part) { focus = part; lastTime = undefined; },
    motion(reduce) { reducedMotion = reduce; lastTime = undefined; },
    turn(dx, dy) {
      turn = Math.max(-.4, Math.min(.4, turn + dx));
      tilt = Math.max(-.25, Math.min(.25, tilt + dy));
      lastTime = undefined;
    },
    home() { turn = tilt = 0; lastTime = undefined; },
    dispose() {
      world.dispose(); cast.dispose(); trails.dispose(); film.dispose(); keyboard.dispose(); parts.dispose(); hallSound.dispose(); probe.dispose();
      if (!stage) surface.dispose();
    },
  };
}
