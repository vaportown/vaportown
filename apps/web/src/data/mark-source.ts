// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Vapor's own product marks live in /studio-icons. Third-party marks come from the
// shared vapor-ui library, vendored into /marks by scripts/vapor-marks.mjs.
const studio = new Set(["vapor", "browser", "forum", "music", "trail"]);

export function markSource(name: string) {
  if (studio.has(name)) return `/studio-icons/${name}.svg`;
  const extension = name === "litellm" ? "png" : "svg";
  return `/marks/${name}.${extension}`;
}
