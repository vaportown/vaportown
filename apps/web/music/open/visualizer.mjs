// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {effectTables, describeBuses, shapePatch, engines} from '../index.mjs';
import {arrange, smooth} from './motion.mjs';
import {direct, positions} from './choreography.mjs';
import {createStage} from './stage.mjs';
import {createWorld} from './world.mjs';
import {performers} from './performers.mjs';
import {lights} from './lights.mjs';
import {lens} from './lens.mjs';

// The only clock is the performance time passed to paint(). The player
// shares its stage with the 3D roll. A movie gets its own offscreen stage.
export function createVisualizer(canvas, {stage, reducedMotion = false} = {}) {
  const surface = stage ?? createStage(canvas);
  const scene = new T.Scene(), eye = new T.PerspectiveCamera(40, 1, .05, 100);
  const uniforms = {
    frame: {value: new T.Vector4()}, pulse: {value: new T.Vector4()}, optics: {value: new T.Vector4()},
    travel: {value: new T.Vector4()}, keyLight: {value: new T.Vector3()}, fillLight: {value: new T.Vector3()}, world: {value: 0},
  };
  const world = createWorld(scene, uniforms), cast = performers(scene, uniforms), film = lens(surface.renderer);
  const trails = lights(scene, uniforms);
  let width = 1, height = 1, aspect = 1, focus = null, turn = 0, tilt = 0, cx = .5, cy = .5;
  let edges = {}, song = null, shots = [], lastTime;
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
    ratio = Math.min(2, globalThis.devicePixelRatio || 1, Math.sqrt(2200000 / (w * h)))) {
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
      uniforms.pulse.value.set(f.kick, f.snare, f.hat, f.rise).multiplyScalar(motion);
      world.set(shot, f, aspect, motion, turn, tilt);
      cast.draw(places, f, motion, turn, tilt, aspect);
      trails.draw(places, f, shot, aspect, motion);
      const exposure = (1 - smooth(1, 3.78, f.tail)) * (motion ? .16 + .84 * f.fade : 1);
      film.draw(scene, eye, exposure, .288 + f.rise * .24 * motion,
        motion * (f.kick * .5 + f.brake + f.rise), motion * (Math.floor(f.t * 24) % 137) * .413);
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
      world.dispose(); cast.dispose(); trails.dispose(); film.dispose();
      if (!stage) surface.dispose();
    },
  };
}
