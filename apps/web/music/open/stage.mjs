// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';

// The roll and the visualizer trade one context. An offline caller supplies a
// canvas and sets its own drawing size, without a window or a resize observer.
export function createStage(canvas) {
  const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: false, powerPreference: 'high-performance'});
  renderer.setClearColor(0x121212, 1);
  return {
    renderer,
    resize(width, height, ratio) { renderer.setDrawingBufferSize(width, height, ratio); },
    dispose() {
      renderer.dispose();
      renderer.getContext().getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

export const unit = {vertices: [-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], indices: [0, 1, 2, 0, 2, 3]};
export function batch(scene, count, vertexShader, fragmentShader, uniforms, order, additive = false, shape = unit) {
  const material = new T.RawShaderMaterial({glslVersion: shape.glslVersion ?? null, vertexShader, fragmentShader, uniforms, transparent: !shape.solid, depthTest: !!shape.depth, depthWrite: !!shape.solid,
    side: shape.solid ? T.FrontSide : T.DoubleSide, blending: additive ? T.AdditiveBlending : T.NormalBlending});
  // A geometry is made for a fixed number of instances: the renderer remembers that number, so more room means a new geometry.
  const room = capacity => {
    const geometry = new T.InstancedBufferGeometry();
    geometry.setIndex(shape.indices);
    geometry.setAttribute('position', new T.Float32BufferAttribute(shape.vertices, 3));
    if (shape.normals) geometry.setAttribute('normal', new T.Float32BufferAttribute(shape.normals, 3));
    for (let i = 0; i < count; i++) geometry.setAttribute('a' + i, new T.InstancedBufferAttribute(new Float32Array(4 * capacity), 4).setUsage(T.DynamicDrawUsage));
    geometry.instanceCount = 0;
    return geometry;
  };
  let capacity = 16;
  const mesh = new T.Mesh(room(capacity), material);
  mesh.frustumCulled = false; mesh.renderOrder = order;
  scene.add(mesh);
  const set = rows => {
    const n = rows.length / (4 * count);
    if (n > capacity) {
      capacity = 2 ** Math.ceil(Math.log2(n));
      mesh.geometry.dispose(); mesh.geometry = room(capacity);
    }
    const geometry = mesh.geometry;
    for (let i = 0; i < count; i++) {
      const attribute = geometry.getAttribute('a' + i), array = attribute.array;
      for (let j = 0; j < n; j++) for (let k = 0; k < 4; k++) array[4 * j + k] = rows[(j * count + i) * 4 + k];
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, n * 4);
      attribute.needsUpdate = n > 0;
    }
    geometry.instanceCount = n;
  };
  return {set, mesh, dispose() { mesh.geometry.dispose(); material.dispose(); }};
}
