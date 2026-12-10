// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  MUSIC_STUDIO_NAV_ITEMS,
  type MusicStudioMode,
  type MusicStudioNavItem,
} from "./music-route";

export interface MusicStudioFaq {
  readonly question: string;
  readonly answer: string;
}

export interface MusicStudioRouteSpec extends MusicStudioNavItem {
  readonly title: string;
  readonly theoryFormula?: string;
  readonly ogImage: `/og/music-${MusicStudioMode}.png`;
  readonly h1: string;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly faqs: readonly MusicStudioFaq[];
  readonly initialPrompt?: string;
  readonly ogAlt: string;
}

interface StudioDetail {
  readonly h1: string;
  readonly highlights: readonly string[];
  readonly ogAlt: string;
  readonly faqs: readonly MusicStudioFaq[];
  readonly theoryFormula?: string;
  readonly initialPrompt?: string;
  readonly summary: string;
  readonly title: string;
}

const STUDIO_DETAILS: Record<MusicStudioMode, StudioDetail> = {
  "piano-roll": {
    title: "Online 3D Piano Roll and Live Score Visualizer · Vapor Music",
    h1: "Online 3D Piano Roll",
    ogAlt:
      "Vapor Music 3D WebGL 2 online piano roll visualizing multi-voice chords, drum hits, and audio effects",
    summary:
      "Vapor Music renders every voice, drum pattern, filter sweep, sidechain duck, chorus, echo, and reverb tail in real time on an interactive 3D WebGL 2 piano roll directly in your browser with zero login.",
    highlights: [
      "Pitch runs horizontally while time flows toward the playhead line at 60 to 120 Hz.",
      "Click any voice on the left legend to solo-focus its notes and inspect active DSP effects.",
      "Drag to orbit the 3D view, double-click or press Home to reset camera framing, and export .mid or .wav.",
    ],
    faqs: [
      {
        question: "How do I read effects and dynamics on the 3D piano roll?",
        answer:
          "Each instrument voice has its own color, and active DSP modifiers (low-pass filter, high-pass thinning, drive, bitcrush, tremolo, ducking, chorus, echo repeats, and reverb room smoke) draw directly on the notes as they cross the bright playhead line.",
      },
      {
        question: "Can I edit notes on the online piano roll and export MIDI?",
        answer:
          "Yes. Press E or click Edit score to open the live score drawer alongside the piano roll, modify chords, melodies, drums, or tempos, press Cmd/Ctrl+Enter to hear changes immediately, and click Save MIDI (.mid) or Save WAV (.wav).",
      },
    ],
  },
  "midi-editor": {
    title: "Online MIDI Editor and Live Text Score Studio · Vapor Music",
    h1: "Online MIDI Editor",
    ogAlt:
      "Vapor Music online MIDI editor and live CodeMirror score drawer with one-click .mid and WAV export",
    summary:
      "Edit multi-track chord progressions, melodies, basslines, and drum grooves in a zero-login browser score and MIDI editor backed by instant WebAudio playback, URL-shareable text scores, and standard multi-track .mid export.",
    highlights: [
      "Opens directly into the CodeMirror score editor with autocomplete (Ctrl+Space) and instant audition (Cmd/Ctrl+Enter).",
      "Exports clean multi-track Standard MIDI Files (.mid) ready for Ableton Live, Logic Pro, FL Studio, Reaper, or Bitwig.",
      "Every arrangement encodes deterministically in the URL so you can bookmark or share edits without sign-ups or cloud uploads.",
    ],
    faqs: [
      {
        question: "How do I export a Standard MIDI File (.mid) from the browser editor?",
        answer:
          "Edit or generate any multi-voice score in the open Score drawer, click Play this (Cmd/Ctrl+Enter) to verify timing and voicings, and click Save MIDI in the editor footer to download a multi-track .mid file locally.",
      },
      {
        question: "Does this online MIDI editor require sign-up or upload files to a server?",
        answer:
          "No. Synthesis, score checking, WAV rendering, and MIDI encoding run 100% client-side in your browser via WebAudio and Web Workers with zero registration.",
      },
    ],
  },
  synth: {
    title: "Online WebAudio Synthesizer and Multi-Voice Desk · Vapor Music",
    h1: "Online WebAudio Synth",
    ogAlt:
      "Vapor Music polyphonic WebAudio online synthesizer with per-voice filters, chorus, echo, and reverb",
    summary:
      "Vapor Music includes a zero-dependency browser WebAudio synthesizer engine featuring polyphonic pads, keys, leads, basses, plucked strings, and synthesized drum kits routed through per-voice filters, saturation, modulation, and send buses.",
    highlights: [
      "Off-main-thread audio worker rendering keeps synthesis glitch-free while the 3D WebGL 2 canvas animates.",
      "Per-voice DSP chain includes low-pass and high-pass filters, drive, crush, chorus, phaser, flanger, tremolo, and kick ducking.",
      "Offline bounce renders bit-accurate stereo WAV files alongside Standard MIDI File (.mid) export.",
    ],
    faqs: [
      {
        question: "What synthesis engines and effects run inside Vapor Music?",
        answer:
          "The browser engine combines subtractive, FM, physical-modeling pluck, and drum synthesis with per-voice filter envelopes, drive, bitcrushing, chorus, phaser, flanger, rotary speaker, tremolo, kick ducking, tempo-synced delay, and algorithmic hall, plate, and room reverb.",
      },
      {
        question: "Can AI coding agents compose for the Vapor Music online synth?",
        answer:
          "Yes. Point Claude Code, Codex CLI, or Antigravity at https://vapor.town/music/skill.md so the agent can write a complete v19 URL score or join a live Auto-DJ browser session.",
      },
    ],
  },
  "chord-generator": {
    title: "Chord Progression Generator and Harmony Studio · Vapor Music",
    h1: "Chord Progression Generator",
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
          "Choose a Harmony & voices style (or leave it on Random) and a Rhythm & tempo feel at the bottom bar, then click Reroll & play (or press N). Open Edit score (E) to pin or change the key= header and chord symbols for any section, then click Save MIDI.",
      },
      {
        question: "Can I export generated chord progressions to my DAW?",
        answer:
          "Yes. Press E to open the score drawer and click Save MIDI to download the complete voiced chord progression, bassline, and rhythm voices as a Standard MIDI File (.mid), or click Save WAV for stereo audio.",
      },
    ],
  },
  "circle-of-fifths": {
    title: "Interactive Circle of Fifths and Camelot Wheel · Vapor Music",
    h1: "Circle of Fifths Studio",
    ogAlt:
      "Interactive Circle of Fifths and Camelot harmonic mixing studio with WebAudio synth and MIDI export",
    initialPrompt: "warm harmonic jazz and city pop chords, smooth key modulations",
    theoryFormula:
      "Clockwise fifths: C (8B) -> G (9B) -> D (10B) -> A (11B) -> E (12B) -> B (1B) -> F# (2B) -> Db (3B) -> Ab (4B) -> Eb (5B) -> Bb (6B) -> F (7B); Relative minors: Am (8A) -> Em (9A) -> Bm (10A) -> F#m (11A) -> C#m (12A) -> G#m (1A) -> D#m (2A) -> Bbm (3A) -> Fm (4A) -> Cm (5A) -> Gm (6A) -> Dm (7A).",
    summary:
      "The Circle of Fifths maps all 12 major keys and their relative minors by ascending perfect fifths (+7 semitones) clockwise and perfect fourths (+5 semitones) counter-clockwise. Vapor Music uses adjacent Circle-of-Fifths and Camelot steps in Fade Auto-DJ mode to transition smoothly between keys in real time.",
    highlights: [
      "Adjacent clockwise and counter-clockwise keys share 6 of 7 diatonic notes, enabling seamless I-IV-V-vi pivots and Camelot harmonic DJ fades.",
      "Press F while Autoplay Fade mode is active to hear a live Camelot key transition into a neighboring fifth, fourth, or relative minor.",
      "Open Edit score (E) to inspect the key= header, transpose to any of the 12 major or minor keys, and download multi-track MIDI.",
    ],
    faqs: [
      {
        question: "How do producers use the Circle of Fifths to write chord progressions?",
        answer:
          "Pick any home key on the circle (for example C major): its immediate counter-clockwise neighbor is IV (F major), its clockwise neighbor is V (G major), and its inner-ring partner is the relative minor vi (A minor), giving the foundational I-IV-V-vi harmonic family.",
      },
      {
        question: "How does the Circle of Fifths map to Camelot harmonic DJ mixing?",
        answer:
          "Each clockwise fifth advances one Camelot number (8B C major to 9B G major, or 8A A minor to 9A E minor), while moving between outer major and inner relative minor switches B and A at the same number (8B <-> 8A). Vapor Music's Auto-DJ Fade engine follows these exact moves.",
      },
    ],
  },
  "tap-tempo": {
    title: "Online Tap Tempo, BPM Counter, and Groove Studio · Vapor Music",
    h1: "Tap Tempo & BPM Counter",
    ogAlt:
      "Zero-latency online tap tempo and BPM counter paired with a live WebAudio groove studio",
    initialPrompt: "punchy house groove, crisp drums and warm Rhodes, 124 bpm",
    theoryFormula:
      "BPM = 60,000 / mean_inter_tap_ms (rolling 8-tap window; resets automatically after a 2.5s pause). Common ranges: Lo-Fi 70-88 BPM, Hip-Hop 85-100 BPM, House 120-128 BPM, Techno 130-142 BPM, Drum & Bass 165-176 BPM.",
    summary:
      "Tap the T key (or click the Tap BPM button in the top bar) in rhythm with any song or internal melody to measure exact beats per minute over a rolling 8-tap window, then audition a full WebAudio drum and synth groove locked to that exact BPM.",
    highlights: [
      "Press T repeatedly (or click Tap BPM) to compute live average BPM, beat period in milliseconds, and matching genre tempo bands.",
      "Applies your tapped BPM directly to the active score's tempo= header so you can hear drums, bass, and chords at your exact tempo.",
      "Export the tempo-locked multi-track arrangement as a Standard MIDI File (.mid) with embedded MIDI tempo meta-events or stereo WAV.",
    ],
    faqs: [
      {
        question: "How do I measure BPM accurately with Tap Tempo?",
        answer:
          "Press the T key or click Tap BPM on four to eight consecutive quarter-note downbeats. The rolling interval estimator averages consecutive tap deltas for sub-BPM stability and resets cleanly if you pause for more than 2.5 seconds.",
      },
      {
        question: "Does exported MIDI preserve the tapped BPM?",
        answer:
          "Yes. Clicking Save MIDI writes the exact tempo= value into the Standard MIDI File Set Tempo meta-event (FF 51 03) so your DAW opens at the exact BPM you tapped.",
      },
    ],
  },
  "808-drum-machine": {
    title: "Online 808 Drum Machine and Sub-Bass Beat Studio · Vapor Music",
    h1: "Online 808 Drum Machine",
    ogAlt:
      "Browser WebAudio 808 drum machine with pitched sub-bass kicks, crisp snares, hi-hat rolls, and MIDI",
    initialPrompt: "booming 808 trap sub bass, crisp snare and fast hi-hats, dark pads, 140 bpm",
    theoryFormula:
      "TR-808 voice architecture: pitch-swept Bridged-T sine sub kick (45-65 Hz fundamental), dual-resonator + noise clap/snare, 6-oscillator metallic square cowbell/cymbal bank, and 16th/32nd hi-hat velocity rolls.",
    summary:
      "Play, edit, and bounce booming 808 sub-bass kicks, snappy snares, claps, open hats, and triplet hi-hat rolls directly in your browser's WebAudio drum synthesis engine without sample packs or sign-ups.",
    highlights: [
      "Synthesizes punchy pitch-enveloped 808 kicks with automatic bass/pad ducking so low-end sub notes stay clean and loud.",
      "Open Edit score (E) to tweak kick patterns, snare backbeats, hi-hat subdivisions, and saturation drive in plain text.",
      "Bounce lossless stereo WAV stems for sampling or export multi-track MIDI (.mid) straight into FL Studio, Ableton, or Logic.",
    ],
    faqs: [
      {
        question: "How does Vapor Music keep 808 sub-bass kicks from clashing with chords?",
        answer:
          "Scores use per-voice high-pass filtering on pads and keys plus dynamic kick-triggered ducking envelopes so every 808 transient punches cleanly through the mix.",
      },
      {
        question: "Can I change the tempo and drum pattern of the 808 beat?",
        answer:
          "Yes. Press E to open the live score drawer, edit the tempo= value or drum pattern lines, press Cmd/Ctrl+Enter to audition instantly, and click Save WAV or Save MIDI.",
      },
    ],
  },
  "minor-pentatonic-scale": {
    title: "Minor Pentatonic Scale Interactive Piano Roll · Vapor Music",
    h1: "Minor Pentatonic Scale",
    ogAlt:
      "Interactive minor pentatonic scale (1-b3-4-5-b7) 3D WebGL 2 piano roll and WebAudio synth player",
    initialPrompt: "soulful minor pentatonic lead, warm electric piano and deep bass, 92 bpm",
    theoryFormula:
      "Scale degrees: 1 - b3 - 4 - 5 - b7 (semitone steps from root: 0, +3, +5, +7, +10). Omits the 2nd and 6th degrees so there are zero half-step dissonances against minor, blues, or dominant vamps.",
    summary:
      "The minor pentatonic scale (1 - b3 - 4 - 5 - b7) is the five-note backbone of blues, rock, neo-soul, lo-fi, and electronic lead writing. Removing the second and sixth degrees eliminates tritone and semitone clashes, letting every note sit consonantly over minor seventh harmonies.",
    highlights: [
      "Boots with a playable minor pentatonic melody and backing groove visualized across octaves on the 3D piano roll.",
      "Solo the lead or bass voice on the left legend to trace exact 3-semitone and 2-semitone interval jumps as notes cross the playhead.",
      "Open Edit score (E) to transpose key= to any root (Am, Cm, Dm, Em, Gm) and download the voiced MIDI file.",
    ],
    faqs: [
      {
        question: "What is the interval formula of the minor pentatonic scale?",
        answer:
          "Starting from the root, move up a minor third (+3 semitones), whole step (+2), whole step (+2), minor third (+3), and whole step (+2) back to the octave, producing degrees 1, b3, 4, 5, and b7.",
      },
      {
        question: "How do I turn the minor pentatonic scale into the blues scale?",
        answer:
          "Add the flat fifth (b5, +6 semitones above the root) as a chromatic passing tone between degrees 4 and 5 (1 - b3 - 4 - b5 - 5 - b7).",
      },
    ],
  },
  "a-minor-pentatonic-scale": {
    title: "A Minor Pentatonic Scale Notes & 3D Piano Roll · Vapor Music",
    h1: "A Minor Pentatonic Scale",
    ogAlt:
      "A minor pentatonic scale (A-C-D-E-G) interactive 3D piano roll with WebAudio synth and MIDI export",
    initialPrompt: "A minor pentatonic lead melody, dusty Rhodes chords and mellow groove, 86 bpm",
    theoryFormula:
      "Notes: A - C - D - E - G (100% white keys on piano; relative major: C major pentatonic C - D - E - G - A). Diatonic backing chords: Am7 - Dm7 - Em7 - Fmaj7 - G6.",
    summary:
      "A minor pentatonic consists of the five white keys A, C, D, E, and G. Because it shares its exact pitch collection with C major pentatonic while centering A as the tonic gravity, it is the fastest five-note keyboard scale to visualize and improvise on.",
    highlights: [
      "Uses only natural white keys (A - C - D - E - G), making octave shapes effortless to spot on the 3D piano roll.",
      "Pairs naturally with Am7, Dm9, G, and Fmaj7 progressions in lo-fi, synthwave, house, and rock arrangements.",
      "Click Save MIDI (.mid) in Edit score (E) to bring the A minor lead, bass, and chord voicings into any DAW.",
    ],
    faqs: [
      {
        question: "Which five notes are in the A minor pentatonic scale?",
        answer:
          "The A minor pentatonic scale contains A (root), C (minor third), D (perfect fourth), E (perfect fifth), and G (minor seventh), with zero sharps or flats.",
      },
      {
        question: "What chords sound best under an A minor pentatonic melody?",
        answer:
          "Am7, Fmaj7, Cmaj7, G, Dm7, and Em7 all share the white-key diatonic collection, so every note of A minor pentatonic lands on a chord tone or sweet extension.",
      },
    ],
  },
  "e-minor-pentatonic-scale": {
    title: "E Minor Pentatonic Scale Notes & 3D Piano Roll · Vapor Music",
    h1: "E Minor Pentatonic Scale",
    ogAlt:
      "E minor pentatonic scale (E-G-A-B-D) playable 3D WebGL 2 piano roll with WebAudio synth and MIDI",
    initialPrompt: "E minor pentatonic pluck and synth lead, driving bass and drums, 118 bpm",
    theoryFormula:
      "Notes: E - G - A - B - D (zero sharps or flats; relative major: G major pentatonic G - A - B - D - E). Compatible chords: Em7 - Cmaj7 - D - Gmaj7 - Am7 - Bm7.",
    summary:
      "E minor pentatonic (E - G - A - B - D) contains zero accidentals on the keyboard and aligns with all six open strings on standard-tuned guitar, making it the universal bridge key between guitar riffs, synth basslines, and electronic leads.",
    highlights: [
      "All five notes (E, G, A, B, D) are white keys on piano and open-string pitches on guitar and bass.",
      "Low E1 (41.2 Hz) sits right in club sub-bass territory, ideal for synthwave, deep house, rock, and trap basslines.",
      "Audition live in WebAudio, inspect voice separation on the 3D piano roll, and export multi-track MIDI.",
    ],
    faqs: [
      {
        question: "Does the E minor pentatonic scale have an F#?",
        answer:
          "No. While the seven-note E natural minor scale includes F# (its second degree), E minor pentatonic omits degrees 2 (F#) and b6 (C), leaving only E, G, A, B, and D.",
      },
      {
        question: "What is the relative major of E minor pentatonic?",
        answer:
          "G major pentatonic (G - A - B - D - E) uses the exact same five notes with G functioning as the tonal center instead of E.",
      },
    ],
  },
  "major-pentatonic-scale": {
    title: "Major Pentatonic Scale Formula & 3D Piano Roll · Vapor Music",
    h1: "Major Pentatonic Scale",
    ogAlt:
      "Major pentatonic scale (1-2-3-5-6) interactive 3D browser piano roll with WebAudio playback and MIDI",
    initialPrompt: "uplifting major pentatonic bells and warm synth pads, bright groove, 112 bpm",
    theoryFormula:
      "Scale degrees: 1 - 2 - 3 - 5 - 6 (semitone steps from root: 0, +2, +4, +7, +9). Example in C: C - D - E - G - A; in G: G - A - B - D - E; in F: F - G - A - C - D.",
    summary:
      "The major pentatonic scale (1 - 2 - 3 - 5 - 6) drops the fourth and seventh degrees of the major scale, removing the F-B tritone tension and giving melodies an open, luminous, consonant character heard across soul, gospel, country, ambient, and house hooks.",
    highlights: [
      "Omits degrees 4 and 7 so melodies glide smoothly across I, IV, V, and vi chords without semitone friction.",
      "Playable on black keys alone when transposed to F#/Gb major pentatonic (F# - G# - A# - C# - D#).",
      "Inspect melodic contours live on the 3D WebGL 2 piano roll and export .mid or .wav in one click.",
    ],
    faqs: [
      {
        question: "What is the formula for the major pentatonic scale?",
        answer:
          "Take scale degrees 1, 2, 3, 5, and 6 of any major scale (whole step, whole step, minor third, whole step, minor third to the octave).",
      },
      {
        question: "How are major pentatonic and minor pentatonic connected?",
        answer:
          "Starting on the sixth degree of any major pentatonic scale gives its relative minor pentatonic using the exact same five pitches (for example, C major pentatonic C-D-E-G-A and A minor pentatonic A-C-D-E-G).",
      },
    ],
  },
  "dorian-scale": {
    title: "Dorian Scale Mode Formula & Playable Piano Roll · Vapor Music",
    h1: "Dorian Scale Studio",
    ogAlt:
      "Dorian mode (1-2-b3-4-5-6-b7) interactive WebAudio Rhodes and 3D piano roll with MIDI export",
    initialPrompt: "smoky Dorian jazz-funk Rhodes, syncopated bass and warm drums, 98 bpm",
    theoryFormula:
      "Scale degrees: 1 - 2 - b3 - 4 - 5 - 6 - b7 (minor scale with a natural major 6th). D Dorian uses all white keys (D-E-F-G-A-B-C); signature vamp: Dm7 <-> G7 (i7 - IV7) or Dm7 <-> Em7 (i7 - ii7).",
    summary:
      "Dorian is the second mode of the major scale: a minor mode distinguished by its bright natural sixth degree (6 instead of b6). That single raised note unlocks the classic i7 - IV7 soul, jazz-funk, deep house, and cinematic soundtrack vamp (such as Miles Davis's So What or Daft Punk's Get Lucky).",
    highlights: [
      "Highlights the characteristic natural 6th interval against minor seventh Rhodes and synth voicings in live WebAudio.",
      "D Dorian (D - E - F - G - A - B - C) plays on all white keys with B natural supplying the unmistakable Dorian color.",
      "Edit voicings live in the score drawer (E) and download multi-track MIDI or WAV.",
    ],
    faqs: [
      {
        question: "How is the Dorian scale different from the natural minor scale?",
        answer:
          "Both have a minor third (b3) and minor seventh (b7), but Dorian raises the sixth degree by one half step (natural 6 instead of b6), turning the iv chord into a bright major/dominant IV7 chord.",
      },
      {
        question: "What is the classic two-chord Dorian progression?",
        answer:
          "Alternating i7 and IV7 (for example Dm9 to G13, or Am7 to D9) emphasizes both the minor third and the raised natural sixth that define Dorian harmony.",
      },
    ],
  },
  "piano-scales": {
    title: "Interactive Piano Scales Chart and 3D Visualizer · Vapor Music",
    h1: "Interactive Piano Scales",
    ogAlt:
      "Interactive 3D browser piano scales visualizer and WebAudio player with multi-track MIDI download",
    initialPrompt: "expressive piano melody and harmonic pads, clear scale runs, 104 bpm",
    theoryFormula:
      "Core formulas: Major (1-2-3-4-5-6-7), Natural Minor (1-2-b3-4-5-b6-b7), Harmonic Minor (1-2-b3-4-5-b6-7), Dorian (1-2-b3-4-5-6-b7), Mixolydian (1-2-3-4-5-6-b7), Minor Pentatonic (1-b3-4-5-b7), Blues (1-b3-4-b5-5-b7).",
    summary:
      "Hear how major, natural minor, harmonic minor, pentatonic, blues, and modal piano scales function inside real multi-voice musical arrangements on an interactive 3D WebGL 2 piano roll rather than isolated dry textbook exercises.",
    highlights: [
      "Compare scale intervals in context against voiced chords and basslines at 60 to 120 Hz.",
      "Switch keys or modes in the Edit score drawer (E) using plain-text key= headers (C, Am, D dorian, G mixolydian).",
      "Download any scale study or generated arrangement as a Standard MIDI File (.mid) for keyboard practice.",
    ],
    faqs: [
      {
        question: "Which piano scales should producers and songwriters learn first?",
        answer:
          "Start with Major (Ionian), Natural Minor (Aeolian), Major and Minor Pentatonic, and Dorian. Those five patterns cover more than 90% of pop, electronic, R&B, lo-fi, and film-score writing.",
      },
      {
        question: "How do I change the key of a piano scale in Vapor Music?",
        answer:
          "Press E to open the score drawer, update the key= line to your target root and mode, and press Cmd/Ctrl+Enter to re-voice and play immediately.",
      },
    ],
  },
  "common-chord-progressions": {
    title: "Common Chord Progressions Chart & WebAudio Player · Vapor Music",
    h1: "Common Chord Progressions",
    ogAlt:
      "Playable common chord progressions chart (I-V-vi-IV, vi-IV-I-V, ii-V-I) with WebAudio and MIDI",
    initialPrompt: "anthemic pop synth and piano chords, warm bass and drums, 116 bpm",
    theoryFormula:
      "Essential formulas (in C): Pop Anthem I-V-vi-IV (C-G-Am-F); Sensitive Female/Pop Minor vi-IV-I-V (Am-F-C-G); 50s Doo-Wop I-vi-IV-V (C-Am-F-G); Mixolydian Rock I-bVII-IV (C-Bb-F); Jazz ii7-V7-Imaj7 (Dm7-G7-Cmaj7).",
    summary:
      "Audition, remix, and export the foundational chord progressions behind modern pop, electronic, indie, R&B, and film music in a zero-login WebAudio synthesizer with real voice leading on a 3D piano roll.",
    highlights: [
      "See exact chord symbols light up on the section timeline bar as each bar plays in WebAudio.",
      "Swap between 20+ harmonic and rhythmic styles at the bottom bar to hear how voicing and groove transform the same Roman numerals.",
      "Export clean multi-track MIDI (.mid) voicings directly to your DAW with zero sign-up.",
    ],
    faqs: [
      {
        question: "What is the most common four-chord progression in modern music?",
        answer:
          "I - V - vi - IV (C - G - Am - F in C major) and its minor-starting rotation vi - IV - I - V (Am - F - C - G) anchor thousands of pop, rock, and EDM hooks because they balance tonic stability, dominant pull, and relative-minor warmth.",
      },
      {
        question: "How do I make common chord progressions sound richer?",
        answer:
          "Add diatonic extensions (maj7, m9, add9, sus2/sus4), keep shared common tones in the same octave for smooth voice leading, and use inversions so the top melody note moves by steps rather than wide leaps.",
      },
    ],
  },
  "piano-chords": {
    title: "Interactive Piano Chords Visualizer & MIDI Studio · Vapor Music",
    h1: "Interactive Piano Chords",
    ogAlt:
      "Interactive 3D piano chords visualizer playing triads, 7ths, 9ths, and inversions in WebAudio",
    initialPrompt: "rich warm grand piano and Rhodes chords, gentle rhythm, 88 bpm",
    theoryFormula:
      "Interval structures (semitones from root): Major (0-4-7), Minor (0-3-7), Maj7 (0-4-7-11), Dom7 (0-4-7-10), Min7 (0-3-7-10), Min9 (0-3-7-10-14), Maj9 (0-4-7-11-14), Sus2 (0-2-7), Sus4 (0-5-7), Half-Dim m7b5 (0-3-6-10).",
    summary:
      "Inspect and hear how triads, seventh chords, lush ninths, suspended voicings, and smooth keyboard inversions sit across registers on an interactive 3D WebGL 2 piano roll with instant WebAudio synthesis.",
    highlights: [
      "Solo the chord or keys voice on the left legend to see exact note spacings and smooth voice-leading inversions in 3D.",
      "Type any chord symbol (Cmaj9, Am11, Fmaj7#11, G13, Dm7b5) in the Edit score drawer (E) and hear it voiced immediately.",
      "Download multi-track MIDI (.mid) or rendered stereo WAV (.wav) locally in your browser.",
    ],
    faqs: [
      {
        question: "How are piano chords built from semitone intervals?",
        answer:
          "Major triads stack a major third (+4 semitones) and perfect fifth (+7); minor triads lower the third to +3 semitones; seventh and ninth chords continue stacking thirds (+10 or +11 for sevenths, +14 for major ninths).",
      },
      {
        question: "Why do keyboardists use chord inversions instead of root-position jumps?",
        answer:
          "Inversions keep common notes stationary between adjacent chords (for example keeping C and E in place when moving from C major C-E-G to A minor C-E-A), creating smooth, professional voice leading.",
      },
    ],
  },
  "sad-chord-progressions": {
    title: "Sad & Emotional Minor Chord Progressions Player · Vapor Music",
    h1: "Sad Chord Progressions",
    ogAlt:
      "Playable sad and emotional minor chord progressions on WebAudio piano, pads, and 3D piano roll",
    initialPrompt: "sad piano ballad, emotional minor strings and soft atmospheric reverb, 76 bpm",
    theoryFormula:
      "Signature progressions (in A minor): Emotional Pop vi-IV-I-V (Am-F-C-G); Cinematic Epic i-VI-III-VII (Am-F-C-G / Cm-Ab-Eb-Bb); Heartbreak Borrowed Minor iv (Fmaj7-Fm6-Cmaj7); Descending Line Cliché (Am-Am(maj7)-Am7-Am6).",
    summary:
      "Compose and audition poignant minor ballads, melancholic lo-fi loops, and bittersweet borrowed-minor cadences (such as IV to iv6) on warm WebAudio piano, Rhodes, and lush reverb pads.",
    highlights: [
      "Pre-loaded with a slow, expressive minor piano and pad progression featuring long hall reverb tails.",
      "Experiment with modal interchange (major IV collapsing to minor iv) in the Edit score drawer (E) for instant cinematic tension.",
      "Save multi-track MIDI (.mid) voicings or stereo WAV audio with zero login.",
    ],
    faqs: [
      {
        question: "What makes a chord progression sound sad or bittersweet?",
        answer:
          "Slower tempos (68 to 84 BPM), minor-sixth intervals (such as VImaj7 and borrowed minor iv chords), suspended 9th/add9 extensions, and descending chromatic inner voices create the nostalgic tension listeners hear as sadness.",
      },
      {
        question: "What is the IV to iv minor-plagal cadence?",
        answer:
          "In a major key (like C major), playing F major (IV) followed by borrowed F minor (iv) before resolving to Cmaj7 drops the A natural down to Ab by a single half step, producing an unmistakable bittersweet resolution.",
      },
    ],
  },
  "jazz-chord-progressions": {
    title: "Jazz Chord Progressions (ii-V-I) WebAudio Studio · Vapor Music",
    h1: "Jazz Chord Progressions",
    ogAlt:
      "Playable ii7-V7-Imaj9 jazz chord progressions on WebAudio Rhodes, upright bass, and brushed drums",
    initialPrompt: "jazz trio, late and smoky, warm Rhodes ii-V-I chords and upright bass, 94 bpm",
    theoryFormula:
      "Core jazz cadences (in C): Major ii7-V7-Imaj9 (Dm9 - G13 - Cmaj9); Minor iiø7-V7alt-im9 (Dm7b5 - G7b9 - Cm9); Turnaround Imaj7-VI7-ii7-V7 (Cmaj7 - A7b9 - Dm9 - G13); Tritone Sub ii7-bII7-Imaj7 (Dm9 - Db7#11 - Cmaj9).",
    summary:
      "Hear voice-led ii7 - V7 - Imaj9 cadences, altered dominant turnarounds, shell voicings, and tritone substitutions played live by a smoky WebAudio electric piano, walking bass, and brushed drum kit.",
    highlights: [
      "Demonstrates smooth 3rd-to-7th guide-tone voice leading (F -> F/E, C -> B) across ii9 - V13 - Imaj9 turnarounds.",
      "Cross Jazz harmony with Lo-Fi, House, or Drum & Bass rhythms at the bottom picker for instant nu-jazz and liquid DnB.",
      "Export voiced multi-track MIDI (.mid) directly to study chord extensions in your DAW.",
    ],
    faqs: [
      {
        question: "Why is ii-V-I the most important progression in jazz?",
        answer:
          "Root motion down by consecutive fifths (D -> G -> C) combines with effortless half-step guide-tone resolution: the 7th of Dm7 (C) drops one semitone to the 3rd of G7 (B), while the 3rd of G7 (B) and 7th of G7 (F) resolve to C and E in Cmaj7.",
      },
      {
        question: "What is a tritone substitution in a ii-V-I?",
        answer:
          "Replacing V7 (G7, guide tones B and F) with the dominant chord six semitones away (Db7, which shares the exact same B/Cb and F tritone) turns the bassline into a silky chromatic descent: D -> Db -> C.",
      },
    ],
  },
  "royal-road-chord-progression": {
    title: "Royal Road Chord Progression (IVmaj7-V7-iii7-vi) · Vapor Music",
    h1: "Royal Road Chord Progression",
    ogAlt:
      "Playable IVmaj7-V7-iii7-vi7 Royal Road (Odo Shinko) J-pop and City Pop synth studio with MIDI",
    initialPrompt: "rainy Tokyo night, City Pop Rhodes and glossy synth brass, Royal Road chords, 108 bpm",
    theoryFormula:
      "Formula: IVmaj7 - V7 - iii7 - vi7 (in C major: Fmaj7 - G7 - Em7 - Am7; secondary-dominant variant: Fmaj7 - G7 - E7 - Am9; anime chorus turnaround: Fmaj7 - G7 - Em7 - A7 -> Dm7 - G7 - Cmaj7).",
    summary:
      "The Royal Road progression (Odo Shinko: IVmaj7 - V7 - iii7 - vi7) powers City Pop, anime themes, J-pop choruses, and modern future-funk. By avoiding the tonic I chord completely, it sustains forward nostalgic momentum loop after loop.",
    highlights: [
      "Boots with a glossy Tokyo City Pop arrangement highlighting lush seventh and ninth voicings.",
      "Try substituting E7 (III7) for Em7 (iii7) in Edit score (E) to hear the classic dramatic pull into Am9.",
      "Download multi-track MIDI (.mid) or stereo WAV (.wav) directly from your browser.",
    ],
    faqs: [
      {
        question: "Why does the Royal Road progression feel both uplifting and nostalgic?",
        answer:
          "Starting on lush IVmaj7 and rising to V7 promises a bright major resolution, but stepping into iii7 and vi7 deflects into the relative minor without ever resting on the tonic I chord, creating endless forward yearning.",
      },
      {
        question: "What is the secondary-dominant variation of Royal Road?",
        answer:
          "Raising the minor third of iii7 (Em7: E-G-B-D) by a half step into III7 (E7: E-G#-B-D) introduces a strong leading-tone G# -> A resolution into vi7 (Am9).",
      },
    ],
  },
};

export const MUSIC_STUDIO_CATALOG: readonly MusicStudioRouteSpec[] = MUSIC_STUDIO_NAV_ITEMS.map(
  (nav) => {
    const detail = STUDIO_DETAILS[nav.slug];
    return {
      ...nav,
      ...detail,
      ogImage: `/og/music-${nav.slug}.png`,
    };
  },
);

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
    ...(studio.theoryFormula
      ? ["## Theory & Formula", "", studio.theoryFormula, ""]
      : []),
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
    ...MUSIC_STUDIO_CATALOG.filter((s) => s.slug !== studio.slug).map(
      (s) => `- [${s.navLabel}](${site}${s.path}): ${s.description}`,
    ),
    "",
  ].join("\n");
}
