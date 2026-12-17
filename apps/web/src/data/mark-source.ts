// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const studio = new Set(["vapor", "browser", "forum", "music", "trail"]);

export function markSource(name: string) {
  const folder = studio.has(name) ? "studio-icons" : "compare-icons";
  const extension = name === "litellm" ? "png" : "svg";
  return `/${folder}/${name}.${extension}`;
}
