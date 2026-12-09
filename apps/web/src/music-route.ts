// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const MUSIC_STUDIO_SLUGS = [
  "piano-roll",
  "midi-editor",
  "synth",
  "chord-generator",
  "circle-of-fifths",
  "tap-tempo",
  "808-drum-machine",
  "minor-pentatonic-scale",
  "a-minor-pentatonic-scale",
  "e-minor-pentatonic-scale",
  "major-pentatonic-scale",
  "dorian-scale",
  "piano-scales",
  "common-chord-progressions",
  "piano-chords",
  "sad-chord-progressions",
  "jazz-chord-progressions",
  "royal-road-chord-progression",
] as const;

export type MusicStudioMode = (typeof MUSIC_STUDIO_SLUGS)[number];

/** The built documents that answer paths under /music. */
export type MusicDocument =
  | "/music/"
  | "/music/legacy/"
  | "/music/docs/"
  | "/music/transfer/"
  | "/music/skill.md"
  | `/music/${MusicStudioMode}/`
  | `/music/${MusicStudioMode}.md`;

export interface MusicStudioNavItem {
  readonly slug: MusicStudioMode;
  readonly path: `/music/${MusicStudioMode}`;
  readonly document: `/music/${MusicStudioMode}/`;
  readonly mdPath: `/music/${MusicStudioMode}.md`;
  readonly navLabel: string;
  readonly description: string;
}

function navItem(
  slug: MusicStudioMode,
  navLabel: string,
  description: string,
): MusicStudioNavItem {
  return {
    slug,
    path: `/music/${slug}`,
    document: `/music/${slug}/`,
    mdPath: `/music/${slug}.md`,
    navLabel,
    description,
  };
}

export const MUSIC_STUDIO_NAV_ITEMS: readonly MusicStudioNavItem[] = [
  navItem(
    "piano-roll",
    "3D Piano Roll",
    "Play, rotate, and inspect multi-part harmonic arrangements on a zero-login 3D WebGL 2 piano roll in your browser, edit live scores, and export MIDI or WAV.",
  ),
  navItem(
    "midi-editor",
    "Online MIDI Editor",
    "Write and edit multi-track arrangements in a zero-login browser MIDI editor, preview voices live on a 3D WebGL 2 piano roll, and export standard .mid or WAV.",
  ),
  navItem(
    "synth",
    "Online WebAudio Synth",
    "Play a zero-login polyphonic WebAudio online synth in your browser with filters, drive, chorus, sidechain ducking, delay, reverb buses, and WAV/MIDI export.",
  ),
  navItem(
    "chord-generator",
    "Chord Progression Generator",
    "Generate playable chord progressions across 20+ musical styles in a zero-login browser WebAudio synth, cross-pollinate harmony and rhythm, and export MIDI.",
  ),
  navItem(
    "circle-of-fifths",
    "Circle of Fifths",
    "Explore an interactive Circle of Fifths and Camelot harmonic mixing studio in WebAudio, audition key transitions live on a 3D piano roll, and export MIDI.",
  ),
  navItem(
    "tap-tempo",
    "Tap Tempo & BPM Counter",
    "Measure exact song tempo with a zero-latency keyboard and click BPM tapper, audition live WebAudio drum grooves at your tapped BPM, and export MIDI or WAV.",
  ),
  navItem(
    "808-drum-machine",
    "808 Drum Machine",
    "Program and audition booming 808 sub-bass kicks, crisp snares, and trap or house hi-hat rolls in a zero-login browser WebAudio drum studio with MIDI export.",
  ),
  navItem(
    "minor-pentatonic-scale",
    "Minor Pentatonic Scale",
    "Hear and visualize the minor pentatonic scale (1-b3-4-5-b7) across keys on an interactive 3D piano roll with instant WebAudio playback and .mid file export.",
  ),
  navItem(
    "a-minor-pentatonic-scale",
    "A Minor Pentatonic Scale",
    "Play and inspect the A minor pentatonic scale (A-C-D-E-G) on a 3D WebGL 2 piano roll with live WebAudio lead, bass, and chord backing plus MIDI download.",
  ),
  navItem(
    "e-minor-pentatonic-scale",
    "E Minor Pentatonic Scale",
    "Audition the E minor pentatonic scale (E-G-A-B-D) with playable WebAudio synth and guitar-voiced plucks on a 3D piano roll and download multi-track MIDI.",
  ),
  navItem(
    "major-pentatonic-scale",
    "Major Pentatonic Scale",
    "Explore the major pentatonic scale formula (1-2-3-5-6) on a zero-login 3D browser piano roll, hear live WebAudio melodic voicings, and export .mid or .wav.",
  ),
  navItem(
    "dorian-scale",
    "Dorian Scale Studio",
    "Hear the Dorian mode (1-2-b3-4-5-6-b7) with its signature raised sixth in a playable WebAudio jazz-funk Rhodes arrangement on a 3D piano roll with MIDI.",
  ),
  navItem(
    "piano-scales",
    "Interactive Piano Scales",
    "Audition major, natural minor, harmonic minor, pentatonic, blues, and modal piano scales on a 3D browser piano roll with WebAudio synth playback and MIDI.",
  ),
  navItem(
    "common-chord-progressions",
    "Common Chord Progressions",
    "Play and edit the most popular pop, rock, and electronic chord progressions (I-V-vi-IV, vi-IV-I-V, I-vi-IV-V) live in WebAudio and export multi-track MIDI.",
  ),
  navItem(
    "piano-chords",
    "Interactive Piano Chords",
    "Inspect and hear major, minor, seventh, ninth, suspended, and altered piano chords voiced across registers on a 3D WebGL 2 piano roll with instant MIDI save.",
  ),
  navItem(
    "sad-chord-progressions",
    "Sad & Minor Chord Progressions",
    "Audition expressive minor and melancholic chord progressions (vi-IV-I-V, i-VI-III-VII, iv-i-V) on warm WebAudio piano and strings with one-click MIDI export.",
  ),
  navItem(
    "jazz-chord-progressions",
    "Jazz Chord Progressions",
    "Hear voice-led ii7-V7-Imaj9 turnarounds, tritone substitutions, and modal jazz chord progressions on WebAudio Rhodes and upright bass with .mid export.",
  ),
  navItem(
    "royal-road-chord-progression",
    "Royal Road Chord Progression",
    "Play the classic IVmaj7-V7-iii7-vi7 Royal Road (Odo Shinko) J-pop and City Pop chord progression live in a WebAudio browser synth and download the MIDI.",
  ),
];

/** Backward-compatible alias for route-level callers and property tests. */
export const MUSIC_STUDIO_ROUTES = MUSIC_STUDIO_NAV_ITEMS;

const STUDIO_BY_SLUG = new Map<string, MusicStudioNavItem>(
  MUSIC_STUDIO_NAV_ITEMS.map((item) => [item.slug, item]),
);

export function getMusicStudioRoute(pathname: string): MusicStudioNavItem | null {
  const clean = pathname.replace(/\/$/, "");
  if (!clean.startsWith("/music/")) return null;
  const slug = clean.slice("/music/".length);
  return STUDIO_BY_SLUG.get(slug) ?? null;
}

/**
 * Which document answers a /music path, or null when none does.
 */
export function musicDocument(pathname: string): MusicDocument | null {
  if (pathname !== "/music" && !pathname.startsWith("/music/")) return null;
  if (pathname === "/music/skill.md") return "/music/skill.md";
  for (const studio of MUSIC_STUDIO_NAV_ITEMS) {
    if (pathname === studio.mdPath) return studio.mdPath;
  }
  const route = pathname.replace(/\/$/, "");
  if (route === "/music") return "/music/";
  if (route === "/music/transfer") return "/music/transfer/";
  if (route === "/music/docs") return "/music/docs/";
  for (const studio of MUSIC_STUDIO_NAV_ITEMS) {
    if (route === studio.path) return studio.document;
  }
  const edition = /^\/music\/v(\d{1,4})(?:[./]|$)/.exec(route);
  if (edition && Number(edition[1]) >= 19) return "/music/";
  return /^\/music\/[^/]+$/.test(route) ? "/music/legacy/" : null;
}

export function isIndexedMusicRoute(pathname: string, documentPath: MusicDocument): boolean {
  if (documentPath === "/music/skill.md" || documentPath.endsWith(".md")) return true;
  const route = pathname.replace(/\/$/, "");
  if (route === "/music" || route === "/music/docs") return true;
  return MUSIC_STUDIO_NAV_ITEMS.some((studio) => studio.path === route);
}

export function musicSitemapPaths(): readonly string[] {
  return [
    "/music",
    "/music/docs",
    "/music/skill.md",
    ...MUSIC_STUDIO_NAV_ITEMS.flatMap((studio) => [studio.path, studio.mdPath]),
  ];
}

/** The part of /llms.txt that tells an agent it can write music here. */
export function musicLlmsSection(origin: string): string {
  const site = origin.replace(/\/$/, "");
  return [
    "## Music",
    "",
    `- [Vapor Music skill](${site}/music/skill.md): Write a piece of music as a link. The whole score language, every instrument and effect, and a compact guide to composing in any style. Read it, then answer with a ${site}/music/v19.… link that plays in the browser.`,
    `- [Vapor Music guide](${site}/music/docs): Edit and play a score, or use the DJ set guide to submit the next track to an active browser session.`,
    ...MUSIC_STUDIO_NAV_ITEMS.map(
      (studio) => `- [${studio.navLabel}](${site}${studio.mdPath}): ${studio.description}`,
    ),
    "",
  ].join("\n");
}
