// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Local tangent plane of the WGS84 ellipsoid. Ground distances, altitude,
// and camera motion share one metre. Preserve curvature in the projection
// rather than stretching longitude equally in San Jose and Santa Rosa.
const a = 6378137, b2 = (1 - 1 / 298.257223563) ** 2, rad = Math.PI / 180;
export function tangent(east: number, north: number) {
  const c = Math.cos(north * rad), s = Math.sin(north * rad);
  const origin = a / Math.sqrt(c*c + b2*s*s), r0 = origin*c, h0 = origin*b2*s;

  function project(lon: number, lat: number) {
    const longitude = (lon - east) * rad, latitude = lat * rad;
    const v = Math.cos(latitude), w = Math.sin(latitude), n = a / Math.sqrt(v*v + b2*w*w);
    return { x: n*v*Math.sin(longitude), z: s*(n*v*Math.cos(longitude) - r0) - c*(n*b2*w - h0) };
  }
  function inverse(x: number, z: number) {
    const r = r0 + s*z, h = h0 - c*z, k = c*c + s*s/b2, d = c*r + s*h/b2;
    const y = (Math.sqrt(d*d - k*(x*x + r*r + h*h/b2 - a*a)) - d) / k;
    return { lon: Math.atan2(x, r + c*y) / rad + east,
      lat: Math.atan2(h + s*y, b2*Math.hypot(x, r + c*y)) / rad };
  }
  return {project,inverse};
}

export const {project,inverse} = tangent(-122.4,37.8);
