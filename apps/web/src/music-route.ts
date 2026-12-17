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
  | "/music/play/"
  | "/music/legacy/"
  | "/music/docs/"
  | "/music/transfer/"
  | "/music/skill.md"
  | `/music/${MusicStudioMode}/`
  | `/music/${MusicStudioMode}.md`;

export interface MusicStudioNavItem {
  readonly description: string;
  readonly document: `/music/${MusicStudioMode}/`;
  readonly mdPath: `/music/${MusicStudioMode}.md`;
  readonly navLabel: string;
  readonly path: `/music/${MusicStudioMode}`;
  readonly slug: MusicStudioMode;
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
    "Piano roll",
    "Play four notes, then hear the same pitches as a chord. Follow the notes on a 3D piano roll and edit the timing in the score.",
  ),
  navItem(
    "midi-editor",
    "MIDI editor and export",
    "Start with a text score, change one note, and save a MIDI file or WAV in your browser. This editor can write .mid files but cannot open them.",
  ),
  navItem(
    "synth",
    "Synthesizer",
    "Play the same A on a sine and a sawtooth synthesizer. Switch the second sound to a square wave and listen for the difference at one pitch.",
  ),
  navItem(
    "chord-generator",
    "Chord generator",
    "Start with C, G, Am, and F. Generate another arrangement from a style or prompt, inspect the chords, and save a progression as MIDI.",
  ),
  navItem(
    "circle-of-fifths",
    "Circle of fifths",
    "Select any of twelve starting keys to open two neighboring major scales. Listen for the new note and follow the order of fifths around the circle.",
  ),
  navItem(
    "tap-tempo",
    "Tap tempo",
    "Tap a beat to measure beats per minute. Compare the measured BPM with the score tempo, then play the drum pattern to check your timing.",
  ),
  navItem(
    "808-drum-machine",
    "808 drum machine",
    "Read an eight-step drum grid, then move one kick in the score. Hear how it changes the second bar and save your beat as WAV or MIDI.",
  ),
  navItem(
    "minor-pentatonic-scale",
    "Minor pentatonic",
    "Count five gaps on a piano to build the minor pentatonic scale. Play the pattern from C, then move each note up two semitones to D.",
  ),
  navItem(
    "a-minor-pentatonic-scale",
    "A minor pentatonic",
    "Play A, C, D, E, and G on the white keys. Follow a two-bar piano phrase, then fill its final rest with a different ending.",
  ),
  navItem(
    "e-minor-pentatonic-scale",
    "E minor pentatonic",
    "Play E, G, A, B, and D on piano. Compare the notes with A minor pentatonic and hear what changes when C replaces B.",
  ),
  navItem(
    "major-pentatonic-scale",
    "Major pentatonic",
    "Learn the five notes of C major pentatonic and transpose them to G. Play both scales on white keys, then turn the second into a melody.",
  ),
  navItem(
    "dorian-scale",
    "Dorian mode",
    "Play the same piano phrase in D natural minor and D Dorian. Listen for the sixth moving from B flat to B while the starting note stays on D.",
  ),
  navItem(
    "piano-scales",
    "Piano scales",
    "Play C major, C natural minor, and C harmonic minor. See which piano keys change, then listen to the last step before the octave.",
  ),
  navItem(
    "common-chord-progressions",
    "Common progressions",
    "Hear the same four chords in two orders. Play I, V, vi, IV in C major, move A minor to the front, and listen for a change of emphasis.",
  ),
  navItem(
    "piano-chords",
    "Piano chords",
    "Play C major and C minor. See which piano key moves when the chord changes, hear the same two outer notes, and try adding a seventh.",
  ),
  navItem(
    "sad-chord-progressions",
    "Sad progressions",
    "Compare two endings to Am, F, and C. Keep the tempo and piano sound fixed, change one note in the final chord, and listen for tension.",
  ),
  navItem(
    "jazz-chord-progressions",
    "Jazz progressions",
    "Play Dm7, G7, and Cmaj7 on piano. Follow two notes through the chords and hear how each moves a half step while the other holds.",
  ),
  navItem(
    "royal-road-chord-progression",
    "Royal Road progression",
    "Play F, G, Em, and Am on piano. Hear where the Royal Road progression goes after G, then compare it with a version that lands on C.",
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
export function musicDocument(pathname: string, query?: URLSearchParams): MusicDocument | null {
  if (pathname !== "/music" && !pathname.startsWith("/music/")) return null;
  if (pathname === "/music/skill.md") return "/music/skill.md";
  for (const studio of MUSIC_STUDIO_NAV_ITEMS) {
    if (pathname === studio.mdPath) return studio.mdPath;
  }
  const route = pathname.replace(/\/$/, "");
  if (route === "/music") {
    // Keep bookmarked player settings and composition requests working.
    const play = ["prompt", "mix", "view", "auto", "smart", "seed"].some((key) => query?.has(key));
    return play ? "/music/play/" : "/music/";
  }
  if (route === "/music/play") return "/music/play/";
  if (route === "/music/transfer") return "/music/transfer/";
  if (route === "/music/docs") return "/music/docs/";
  for (const studio of MUSIC_STUDIO_NAV_ITEMS) {
    if (route === studio.path) return studio.document;
  }
  const edition = /^\/music\/v(\d{1,4})(?:[./]|$)/.exec(route);
  if (edition && Number(edition[1]) >= 19) return "/music/play/";
  return /^\/music\/[^/]+$/.test(route) ? "/music/legacy/" : null;
}

export function isIndexedMusicRoute(pathname: string, documentPath: MusicDocument): boolean {
  if (documentPath === "/music/skill.md" || documentPath.endsWith(".md")) return true;
  const route = pathname.replace(/\/$/, "");
  if (documentPath === "/music/" || route === "/music/docs") return true;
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
    `- [Vapor Music skill](${site}/music/skill.md): Read the score language and instrument list. Write the requested piece as a ${site}/music/v19.… link that plays in the browser.`,
    `- [Vapor Music guide](${site}/music/docs): Edit and play a score, or use the DJ set guide to submit the next track to an active browser session.`,
    ...MUSIC_STUDIO_NAV_ITEMS.map(
      (studio) => `- [${studio.navLabel}](${site}${studio.mdPath}): ${studio.description}`,
    ),
    "",
  ].join("\n");
}
