export type MusicStudioMode =
  | "piano-roll"
  | "midi-editor"
  | "synth"
  | "chord-generator";

/** The built documents that answer paths under /music. */
export type MusicDocument =
  | "/music/"
  | "/music/legacy/"
  | "/music/docs/"
  | "/music/transfer/"
  | "/music/skill.md"
  | "/music/piano-roll/"
  | "/music/midi-editor/"
  | "/music/synth/"
  | "/music/chord-generator/"
  | "/music/piano-roll.md"
  | "/music/midi-editor.md"
  | "/music/synth.md"
  | "/music/chord-generator.md";

export interface MusicStudioFaq {
  readonly question: string;
  readonly answer: string;
}

export interface MusicStudioRouteSpec {
  readonly slug: MusicStudioMode;
  readonly path: `/music/${MusicStudioMode}`;
  readonly document: `/music/${MusicStudioMode}/`;
  readonly mdPath: `/music/${MusicStudioMode}.md`;
  readonly navLabel: string;
  readonly title: string;
  readonly h1: string;
  readonly description: string;
  readonly ogImage: `/og/music-${MusicStudioMode}.png`;
  readonly ogAlt: string;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly faqs: readonly MusicStudioFaq[];
}

export const MUSIC_STUDIO_ROUTES: readonly MusicStudioRouteSpec[] = [
  {
    slug: "piano-roll",
    path: "/music/piano-roll",
    document: "/music/piano-roll/",
    mdPath: "/music/piano-roll.md",
    navLabel: "3D Piano Roll",
    title: "Online 3D Piano Roll and Live Score Visualizer · Vapor Music",
    h1: "Online 3D Piano Roll",
    description:
      "Play, rotate, and inspect multi-part harmonic arrangements on a zero-login 3D WebGL 2 piano roll in your browser, edit live scores, and export MIDI or WAV.",
    ogImage: "/og/music-piano-roll.png",
    ogAlt:
      "Vapor Music 3D WebGL 2 online piano roll visualizing multi-voice chords, drum hits, and audio effects",
    summary:
      "Vapor Music renders every voice, drum pattern, filter sweep, sidechain duck, chorus, echo, and reverb tail in real time on an interactive 3D WebGL 2 piano roll directly in your browser with zero login.",
    highlights: [
      "Pitch runs horizontally while time flows toward the playhead line at 60 to 120 Hz.",
      "Click any part on the left legend to solo-focus its notes and inspect active DSP effects.",
      "Drag to orbit the 3D stage, double-click or press Home to reset camera framing, and export .mid or .wav.",
    ],
    faqs: [
      {
        question: "How do I read effects and dynamics on the 3D piano roll?",
        answer:
          "Each instrument voice has its own color, and active DSP modifiers (low-pass filter, high-pass thinning, drive, bitcrush, tremolo, sidechain ducking, chorus, echo repeats, and reverb room smoke) draw directly on the notes as they cross the bright playhead line.",
      },
      {
        question: "Can I edit notes on the online piano roll and export MIDI?",
        answer:
          "Yes. Press E or click Edit score to open the live score drawer alongside the piano roll, modify chords, melodies, drums, or tempos, press Cmd/Ctrl+Enter to hear changes immediately, and click Save MIDI (.mid) or Save WAV (.wav).",
      },
    ],
  },
  {
    slug: "midi-editor",
    path: "/music/midi-editor",
    document: "/music/midi-editor/",
    mdPath: "/music/midi-editor.md",
    navLabel: "Online MIDI Editor",
    title: "Online MIDI Editor and Live Text Score Studio · Vapor Music",
    h1: "Online MIDI Editor",
    description:
      "Write and edit multi-track arrangements in a zero-login browser MIDI editor, preview voices live on a 3D WebGL 2 piano roll, and export standard .mid or WAV.",
    ogImage: "/og/music-midi-editor.png",
    ogAlt:
      "Vapor Music online MIDI editor and live CodeMirror score drawer with one-click .mid and WAV export",
    summary:
      "Edit multi-track chord progressions, melodies, basslines, and drum grooves in a zero-login browser score and MIDI editor backed by instant WebAudio playback, URL-shareable text scores, and standard multi-track .mid export.",
    highlights: [
      "Opens directly into the CodeMirror score editor with autocomplete (Ctrl+Space) and instant audition (Cmd/Ctrl+Enter).",
      "Exports clean multi-track Standard MIDI Files (.mid) ready for Ableton Live, Logic Pro, FL Studio, Reaper, or Bitwig.",
      "Every arrangement encodes deterministically in the URL so you can bookmark or share edits without accounts or cloud uploads.",
    ],
    faqs: [
      {
        question: "How do I export a Standard MIDI File (.mid) from the browser editor?",
        answer:
          "Edit or generate any multi-part score in the open Score panel, click Play this (Cmd/Ctrl+Enter) to verify timing and voicings, and click Save MIDI in the editor footer to download a multi-track .mid file locally.",
      },
      {
        question: "Does this online MIDI editor require an account or upload files to a server?",
        answer:
          "No. Synthesis, score checking, WAV rendering, and MIDI encoding run 100% client-side in your browser via WebAudio and Web Workers with zero account sign-up.",
      },
    ],
  },
  {
    slug: "synth",
    path: "/music/synth",
    document: "/music/synth/",
    mdPath: "/music/synth.md",
    navLabel: "Online WebAudio Synth",
    title: "Online WebAudio Synthesizer and Multi-Voice Desk · Vapor Music",
    h1: "Online WebAudio Synth",
    description:
      "Play a zero-login polyphonic WebAudio online synth in your browser with filters, drive, chorus, sidechain ducking, delay, reverb buses, and WAV/MIDI export.",
    ogImage: "/og/music-synth.png",
    ogAlt:
      "Vapor Music polyphonic WebAudio online synthesizer with per-voice filters, chorus, echo, and reverb",
    summary:
      "Vapor Music includes a zero-dependency browser WebAudio synthesizer engine featuring polyphonic pads, keys, leads, basses, plucked strings, and synthesized drum kits routed through per-part filters, saturation, modulation, and send buses.",
    highlights: [
      "Off-main-thread audio worker rendering keeps synthesis glitch-free while the 3D WebGL 2 canvas animates.",
      "Per-voice DSP chain includes low-pass and high-pass filters, drive, crush, chorus, phaser, flanger, tremolo, and kick ducking.",
      "Offline bounce renders bit-accurate stereo WAV files alongside Standard MIDI File (.mid) export.",
    ],
    faqs: [
      {
        question: "What synthesis engines and effects run inside Vapor Music?",
        answer:
          "The browser engine combines subtractive, FM, physical-modeling pluck, and drum synthesis with per-voice filter envelopes, drive, bitcrushing, chorus, phaser, flanger, rotary speaker, tremolo, sidechain ducking, tempo-synced delay, and algorithmic hall/plate/room reverb.",
      },
      {
        question: "Can AI coding agents compose for the Vapor Music online synth?",
        answer:
          "Yes. Point Claude Code, Codex CLI, or Antigravity at https://vapor.town/music/skill.md so the agent can write a complete v19 URL score or join a live Auto-DJ browser session.",
      },
    ],
  },
  {
    slug: "chord-generator",
    path: "/music/chord-generator",
    document: "/music/chord-generator/",
    mdPath: "/music/chord-generator.md",
    navLabel: "Chord Progression Generator",
    title: "Chord Progression Generator and Harmony Studio · Vapor Music",
    h1: "Chord Progression Generator",
    description:
      "Generate playable chord progressions across 20+ musical styles in a zero-login browser WebAudio synth, cross-pollinate harmony and rhythm, and export MIDI.",
    ogImage: "/og/music-chord-generator.png",
    ogAlt:
      "Vapor Music random chord progression generator with Camelot key mixing, WebAudio playback, and MIDI",
    summary:
      "Generate multi-section harmonic progressions with voice-led extensions, modal interchange, and Camelot-compatible key transitions across 20+ musical styles, audition them live in WebAudio, and export multi-track MIDI.",
    highlights: [
      "Cross any Rhythm & tempo style with a separate Harmony & voices style (for example, Drum & Bass rhythm with Jazz or City Pop harmony).",
      "Inspect exact chord symbols per scene on the interactive timeline bar and edit voicings directly in the score drawer.",
      "Enable Autoplay in Extend or Fade mode to evolve new harmonic scenes continuously or harmonic-mix between keys.",
    ],
    faqs: [
      {
        question: "How do I generate a random chord progression in a specific style or key?",
        answer:
          "Choose a Harmony & voices style (or leave it on Random) and a Rhythm & tempo feel at the bottom bar, then click Reroll & play (or press N). Open Edit score (E) to lock or change the key= header and chord symbols for any section, then click Save MIDI.",
      },
      {
        question: "Can I export generated chord progressions to my DAW?",
        answer:
          "Yes. Press E to open the score panel and click Save MIDI to download the complete voiced chord progression, bassline, and rhythm parts as a Standard MIDI File (.mid), or click Save WAV for stereo audio.",
      },
    ],
  },
];

const STUDIO_BY_SLUG = new Map<string, MusicStudioRouteSpec>(
  MUSIC_STUDIO_ROUTES.map((item) => [item.slug, item]),
);

export function getMusicStudioRoute(pathname: string): MusicStudioRouteSpec | null {
  const clean = pathname.replace(/\/$/, "");
  if (!clean.startsWith("/music/")) return null;
  const slug = clean.slice("/music/".length);
  return STUDIO_BY_SLUG.get(slug) ?? null;
}

/**
 * Which document answers a /music path, or null when none does.
 *
 * A text score (edition 19 on) is the whole path after /music/, slashes
 * included, and opens the player. A score from editions 1 to 18 is one signed
 * segment and opens the desk it was made on, which also lives at /music/legacy.
 * Dedicated studio entry routes (/music/piano-roll, /music/midi-editor,
 * /music/synth, /music/chord-generator) and their .md twins have their own
 * indexed documents. /music/skill.md is the agent skill as plain Markdown.
 */
export function musicDocument(pathname: string): MusicDocument | null {
  if (pathname !== "/music" && !pathname.startsWith("/music/")) return null;
  if (pathname === "/music/skill.md") return "/music/skill.md";
  for (const studio of MUSIC_STUDIO_ROUTES) {
    if (pathname === studio.mdPath) return studio.mdPath;
  }
  const route = pathname.replace(/\/$/, "");
  if (route === "/music") return "/music/";
  if (route === "/music/transfer") return "/music/transfer/";
  if (route === "/music/docs") return "/music/docs/";
  for (const studio of MUSIC_STUDIO_ROUTES) {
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
  return MUSIC_STUDIO_ROUTES.some((studio) => studio.path === route);
}

export function musicSitemapPaths(): readonly string[] {
  return [
    "/music",
    "/music/docs",
    "/music/skill.md",
    ...MUSIC_STUDIO_ROUTES.flatMap((studio) => [studio.path, studio.mdPath]),
  ];
}

export function renderMusicStudioMarkdown(
  studio: MusicStudioRouteSpec,
  origin = "https://vapor.town",
): string {
  const site = origin.replace(/\/$/, "");
  return [
    `# ${studio.title.replace(/ · Vapor Music$/, "")}`,
    "",
    `> ${studio.description}`,
    "",
    `- Canonical URL: ${site}${studio.path}`,
    `- Markdown URL: ${site}${studio.mdPath}`,
    `- Agent Composition Skill: ${site}/music/skill.md`,
    `- Full Studio & Score Guide: ${site}/music/docs`,
    "",
    "---",
    "",
    studio.summary,
    "",
    "## Capabilities",
    "",
    ...studio.highlights.map((h) => `- ${h}`),
    "",
    "## Frequently asked questions",
    "",
    ...studio.faqs.flatMap((f) => [`### ${f.question}`, "", f.answer, ""]),
    "## Related Vapor Music modes",
    "",
    `- [Vapor Music Live Score Desk](${site}/music): Full WebGL 2 + WebAudio generative score player and Auto-DJ mixer.`,
    ...MUSIC_STUDIO_ROUTES.filter((s) => s.slug !== studio.slug).map(
      (s) => `- [${s.navLabel}](${site}${s.path}): ${s.description}`,
    ),
    "",
  ].join("\n");
}

/** The part of /llms.txt that tells an agent it can write music here. */
export function musicLlmsSection(origin: string): string {
  const site = origin.replace(/\/$/, "");
  return [
    "## Music",
    "",
    `- [Vapor Music skill](${site}/music/skill.md): Write a piece of music as a link. The whole score language, every instrument and effect, and a compact guide to composing in any style. Read it, then answer with a ${site}/music/v19.… link that plays in the browser.`,
    `- [Vapor Music guide](${site}/music/docs): Edit and play a score, or use the DJ set guide to submit the next track to an active browser session.`,
    ...MUSIC_STUDIO_ROUTES.map(
      (studio) => `- [${studio.navLabel}](${site}${studio.mdPath}): ${studio.description}`,
    ),
    "",
  ].join("\n");
}
