// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Deterministic 12-scene Pacific seascape mood selector shared across:
 * - Static HTML generation (`apps/web/blog/build.mjs`, `apps/web/music/build.mjs`)
 * - Runtime document metadata (`apps/web/src/components/AppShell.tsx`)
 * - Static OG card compositing (`scripts/export-og-cards.mjs`)
 *
 * Homepage ("/") is always pinned to `/og/vapor-default.mp4` (Blue Hour, cumulus, no rain).
 * All other routes deterministically hash their title into one of 12 varied Pacific scenes
 * so their `og:video` loop and `og:image` seascape backdrop match 1:1.
 */

export const OG_SCENE_IDS = [
  "blue-hour",
  "golden-sunset",
  "cerulean-midday",
  "rose-dawn",
  "amber-dusk",
  "moonlit-bio",
  "silver-clearing",
  "tropical-lagoon",
  "indigo-moonrise",
  "apricot-morning",
  "pacific-gale",
  "violet-afterglow",
] as const;

export type OgSceneId = (typeof OG_SCENE_IDS)[number];

export function pickOgSceneId(seed: string): OgSceneId {
  let hash = 0x811c9dc5;
  const normalized = seed.trim().toLowerCase();
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return OG_SCENE_IDS[(hash >>> 0) % OG_SCENE_IDS.length] ?? "blue-hour";
}

export function pickOgSceneVideoPath(seed: string): string {
  return `/og/scene-${pickOgSceneId(seed)}.mp4`;
}
