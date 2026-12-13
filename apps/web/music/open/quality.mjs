// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Only interactive playback has a frame deadline. When a host renders
// WebGL on its CPU, keep the note geometry and spend less on scenery.
export function softwarePlayback(gl, exporting = false) {
  if (exporting) return false;
  try {
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const name = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    return /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i.test(name);
  } catch {
    return false;
  }
}

export function playbackRatio(width, height, density, software) {
  const pixels = software ? 640 * 360 : 2200000;
  return Math.min(software ? 1 : 2, density, Math.sqrt(pixels / (width * height)));
}
