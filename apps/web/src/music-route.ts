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
  | "/music/embed/"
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
    "Watch C, E, G, and the next C climb the piano roll. Play them together in bar two, then shorten the chord in the score.",
  ),
  navItem(
    "midi-editor",
    "MIDI editor and export",
    "Start with a text score, change one note, and save a MIDI file or WAV in your browser. This editor can write .mid files but cannot open them.",
  ),
  navItem(
    "synth",
    "Synthesizer",
    "Hear A4 on a sine wave and a sawtooth. Switch the second sound to a square wave to compare three tones at one pitch.",
  ),
  navItem(
    "chord-generator",
    "Chord generator",
    "Start with C, G, Am, and F. Generate another arrangement from a style or prompt, inspect the chords, and save a progression as MIDI.",
  ),
  navItem(
    "circle-of-fifths",
    "Circle of fifths",
    "Start in any of 12 keys. Play two adjacent major scales and listen for the one note that changes as you move by fifths.",
  ),
  navItem(
    "tap-tempo",
    "Tap tempo",
    "Tap a beat to measure beats per minute. Compare the measured BPM with the score tempo, then play the drum pattern to check your timing.",
  ),
  navItem(
    "808-drum-machine",
    "808 drum machine",
    "Move one kick in bar two of an eight-step drum pattern. Compare the two bars, then save your beat as a WAV or MIDI file.",
  ),
  navItem(
    "minor-pentatonic-scale",
    "Minor pentatonic",
    "Hear C minor pentatonic on piano, then play it from D. Count the gaps to see why every note moves up two semitones.",
  ),
  navItem(
    "a-minor-pentatonic-scale",
    "A minor pentatonic",
    "Use A, C, D, E, and G to play a two-bar piano phrase. Fill the last rest with a note of your own and try another ending.",
  ),
  navItem(
    "e-minor-pentatonic-scale",
    "E minor pentatonic",
    "Play E, G, A, B, and D on piano. Replace B with C to hear the shift from E minor pentatonic to A minor pentatonic.",
  ),
  navItem(
    "major-pentatonic-scale",
    "Major pentatonic",
    "Play C major pentatonic, then move the five notes to G. Find both scales on the white keys and write a melody in G.",
  ),
  navItem(
    "dorian-scale",
    "Dorian mode",
    "Compare D natural minor and D Dorian on piano. Hear the same phrase twice and listen for B flat rising to B natural.",
  ),
  navItem(
    "piano-scales",
    "Piano scales",
    "Play C major, C natural minor, and C harmonic minor on piano. Compare the size of the last step up to the octave.",
  ),
  navItem(
    "common-chord-progressions",
    "Common progressions",
    "Play C, G, Am, and F, then start the loop on A minor. Hear how the order of the same four chords changes the emphasis.",
  ),
  navItem(
    "piano-chords",
    "Piano chords",
    "Keep C and G in place and lower E to E flat. Listen for the change from C major to C minor, then try adding a seventh.",
  ),
  navItem(
    "sad-chord-progressions",
    "Sad progressions",
    "Play Am, F, and C on piano. Try ending on E minor and then E major. Listen for one note pulling the music back to A.",
  ),
  navItem(
    "jazz-chord-progressions",
    "Jazz progressions",
    "Follow two voices through Dm7, G7, and Cmaj7 on piano. Listen for one note holding while the other falls a half step.",
  ),
  navItem(
    "royal-road-chord-progression",
    "Royal Road progression",
    "Play F, G, Em, and Am on piano. Replace Em with C to hear how the third chord changes the Royal Road progression.",
  ),
];

/** Backward-compatible alias for route-level callers and property tests. */
export const MUSIC_STUDIO_ROUTES = MUSIC_STUDIO_NAV_ITEMS;

const STUDIO_BY_PATH = new Map<string, MusicStudioNavItem>(
  MUSIC_STUDIO_NAV_ITEMS.map((item) => [item.path, item]),
);

export function getMusicStudioRoute(pathname: string): MusicStudioNavItem | null {
  return STUDIO_BY_PATH.get(pathname.replace(/\/$/, "")) ?? null;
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
  if (route === "/music/embed") return "/music/embed/";
  if (route === "/music/transfer") return "/music/transfer/";
  if (route === "/music/docs") return "/music/docs/";
  const lesson = STUDIO_BY_PATH.get(route);
  if (lesson) return lesson.document;
  const edition = /^\/music\/v(\d{1,4})(?:[./]|$)/.exec(route);
  if (edition && Number(edition[1]) >= 19) return "/music/play/";
  return /^\/music\/[^/]+$/.test(route) ? "/music/legacy/" : null;
}

export function isIndexedMusicRoute(pathname: string, documentPath: MusicDocument): boolean {
  return documentPath.endsWith(".md") || documentPath === "/music/" ||
    documentPath === "/music/docs/" || getMusicStudioRoute(pathname) !== null;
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
    `- [Vapor Music guide](${site}/music/docs): Compare takes, cue a DJ set, transcribe audio, or embed a player.`,
    ...MUSIC_STUDIO_NAV_ITEMS.map(
      (studio) => `- [${studio.navLabel}](${site}${studio.mdPath}): ${studio.description}`,
    ),
    "",
  ].join("\n");
}
