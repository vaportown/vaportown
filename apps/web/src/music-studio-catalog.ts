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

const ESSAYS = {
  score: ["How a score fits in a URL", "/blog/music-sequencer-in-a-url"],
  audio: ["How a browser schedules notes", "/blog/web-audio-sequencer"],
  synth: ["How a synthesizer changes the sound of one note", "/blog/electronic-music-synthesis"],
} as const;

interface StudioDetail {
  readonly h1: string;
  readonly initialScore: string;
  readonly pattern: string;
  readonly summary: string;
  readonly highlights: readonly [string, string, string];
  readonly faqs: readonly MusicStudioFaq[];
  readonly next: MusicStudioMode;
  readonly essay: keyof typeof ESSAYS;
  readonly reference?: readonly [label: string, url: string];
}

export interface MusicStudioRouteSpec extends MusicStudioNavItem, StudioDetail {
  readonly title: string;
  readonly ogImage: `/og/music-${MusicStudioMode}.png`;
  readonly ogAlt: string;
}

// Each stop plays two major scales. K reads the degrees of the scene's own key.
const FIFTHS = ["C", "G", "D", "A", "E", "B", "Fs", "Db", "Ab", "Eb", "Bb", "F"] as const;
const keyLabel = (key: string) => key.replace("s", "♯").replace("b", "♭");
export const FIFTH_PAIRS = FIFTHS.map((from, i) => {
  const to = FIFTHS[(i + 1) % FIFTHS.length]!;
  const scale = (key: string) => `key:${key};chords:${key};keys:K12345678`;
  const score = `v19.${from}-to-${to}/tempo=76/human=0/auto=off/keys:piano/First=${scale(from)}/Next=${scale(to)}`;
  return { from: keyLabel(from), to: keyLabel(to), score };
});

const STUDIO_DETAILS: Record<MusicStudioMode, StudioDetail> = {
  "piano-roll": {
    h1: "How to read a piano roll",
    initialScore: "v19.One-note-at-a-time/tempo=84/human=0/auto=off/keys:piano/Steps=chords:C;keys:C4E4G4C5/Together=chords:C;keys:C4+E4+G4+C5",
    pattern: "C E G C · four attacks, then one",
    summary:
      "Play the same four notes as an arpeggio and a block chord. In the first bar you hear four separate starts. In the second you hear one. Watch where the blocks meet the bright line.",
    highlights: [
      "Select 3D roll if you’re in another view. Press Play. Follow the four blocks as they cross the bright line. Time runs toward you. Higher notes sit farther to the right in the starting view.",
      "In the second bar, all four blocks line up. Each is four times as long because the chord gets the whole bar.",
      "Open Edit score. In Together, replace `C4+E4+G4+C5` with `C4+E4G4+C5`. Choose Play this, then Close. Each plus sign joins two notes. Watch C and E start on beat one, then G and the higher C on beat three.",
    ],
    faqs: [
      {
        question: "How does this compare with a horizontal piano roll?",
        answer:
          "Many editors put pitch on the vertical axis and time on the horizontal axis. Here the keyboard runs across the screen and the length of a block shows duration.",
      },
      {
        question: "Can I drag a note to move it?",
        answer:
          "Dragging changes the view. Edit the note name in the score to move the pitch. On a keyboard, Home restores the starting view.",
      },
    ],
    next: "piano-chords",
    essay: "audio",
  },
  "midi-editor": {
    h1: "Edit a score and export a MIDI file",
    initialScore: "v19.End-on-C/tempo=96/human=0/auto=off/keys:piano/A=chords:C;keys:C4E4G4C5",
    pattern: "Text score · MIDI export only",
    summary:
      "The editor opens with C4, E4, G4, and C5 in Vapor Music’s text format. A new note starts on each beat. You can write a MIDI file from this score. If you need to import a .mid file, use a sequencer with MIDI import.",
    highlights: [
      "On the last line, find `C4E4G4C5`. Read it from left to right. Each letter and octave number names one pitch.",
      "Replace the last `C5` with `B4` and choose Play this. Listen for the ending one piano key below the original C.",
      "Open Edit score if the editor is closed. Choose Save MIDI for notes you can arrange in another program, or Save WAV to keep this piano sound.",
    ],
    faqs: [
      {
        question: "Why does the MIDI file sound different in another app?",
        answer:
          "A MIDI file stores performance instructions. The receiving app chooses the sound. Assign a piano to the imported part, or use the WAV if the sound matters.",
      },
      {
        question: "How do I come back to the editable score?",
        answer:
          "Choose Play this to apply an edit. Share copies a link to the score you applied. Keep the link before trying another ending.",
      },
    ],
    next: "piano-roll",
    essay: "score",
    reference: ["What a standard MIDI file contains", "https://midi.org/about-midi-part-4midi-files"],
  },
  synth: {
    h1: "Compare two synthesizer sounds at one pitch",
    initialScore: "v19.One-pitch-two-tones/human=0/auto=off/round:sine/bright:saw/Sine=chords:Am;round:A4/Saw=chords:Am;bright:A4",
    pattern: "A4 · sine, then sawtooth",
    summary:
      "Both parts play the A above middle C. The second A starts four beats after the first. Listen past the start of the second note. Its buzz continues even as the pitch stays put.",
    highlights: [
      "Press Play and count four beats on the first A. On the next downbeat, the part named bright takes over.",
      "Open Edit score. Change `bright:saw` to `bright:square` and choose Play this. Only the second instrument changes.",
      "To check your ear, try `bright:sine`. Listen again at the change of bar. Both parts use the same instrument and pitch.",
    ],
    faqs: [
      {
        question: "Where does the buzz come from?",
        answer:
          "An ideal sine has one frequency. A sawtooth adds harmonics at whole-number multiples of that frequency. The synthesizer also shapes the attack and decay you hear.",
      },
      {
        question: "Why keep the notes in separate parts?",
        answer:
          "One instrument setting applies to a whole part. Two parts let you change the second sound while keeping a reference in the first bar.",
      },
    ],
    next: "piano-roll",
    essay: "synth",
  },
  "chord-generator": {
    h1: "Chord progression generator for piano",
    initialScore: "v19.Four-chords/tempo=112/human=0/auto=off/keys:piano/A=chords:C,G,Am,F;keys:x",
    pattern: "C · G · Am · F",
    summary:
      "Press Play to hear four piano chords, one per bar. You can keep this rhythm and write different chords, or ask the composer for a new arrangement.",
    highlights: [
      "Open Edit score. Change `chords:C,G,Am,F` to `chords:C,Am,F,G` and choose Play this. The first chord stays put. Listen for how the last one leads back to C.",
      "Close the editor. Type “slow jazz trio” in the prompt and choose Compose. This generates a whole piece, so the rhythm, instruments, and tempo may change too.",
      "Open Edit score and find the first chords line. Copy its sequence into the piano example to judge the harmony on its own. Use Share to keep a link to either version.",
    ],
    faqs: [
      {
        question: "Can I ask for exactly four chords?",
        answer:
          "Write your four chord names after chords in the score. The composer interprets style and mood. A prompt does not guarantee a particular chord sequence.",
      },
      {
        question: "Why does one x play four bars?",
        answer:
          "Here x means play the current chord for a whole bar. A one-bar pattern repeats until the four chords run out. Try x-x- for two attacks per bar.",
      },
    ],
    next: "common-chord-progressions",
    essay: "score",
  },
  "circle-of-fifths": {
    h1: "Hear neighboring keys on the circle of fifths",
    initialScore: FIFTH_PAIRS[0]!.score,
    pattern: "C → G · F becomes F♯",
    summary:
      "C major and G major share six of their seven notes. Play the scales and listen for F in the first one, then F sharp immediately before the last G in the second.",
    highlights: [
      "Start at C, at the top of the circle. Move one place clockwise to G, a perfect fifth above C.",
      "Select a starting key to open that scale and its clockwise neighbor in a new tab. Press Play. Each scale runs from its first note to the octave.",
      "Try F followed by C. The B flat in F major gives way to B natural in C major. Move counterclockwise to undo the change.",
    ],
    faqs: [
      {
        question: "Why do sharp names give way to flats?",
        answer:
          "F sharp and G flat share a piano key. The circle switches to flat names to keep the next keys easy to read. The next stop, D flat, sounds like C sharp on this keyboard.",
      },
      {
        question: "Does a neighboring key have to sound higher?",
        answer:
          "The direction of travel tells you the relationship between keys. Some scales here start lower to keep them near the middle of the piano. Compare the note names across octaves.",
      },
    ],
    next: "piano-scales",
    essay: "score",
    reference: ["How the key signatures change around the circle", "https://musictheory.pugetsound.edu/mt21c/MajorKeySignatures.html"],
  },
  "tap-tempo": {
    h1: "Tap tempo and play a beat at your BPM",
    initialScore: "v19.Tap-tempo/human=0/auto=off/drums:k808/Count=chords:C*4;drums.k:x.x.;drums.s:.x.x;drums.h:xxxx",
    pattern: "Four taps mark three intervals",
    summary:
      "Tap BPM once per beat, or press T on your keyboard. The first tap starts the clock. The second gives an estimate. Keep tapping for a steadier reading.",
    highlights: [
      "Tap along with a recording for eight beats. Read the measured BPM and the tempo assigned to the score.",
      "Press Play. The hi-hat marks each beat. If it runs twice as fast as the pulse you meant, try tapping every other hit.",
      "Pause for more than 2.5 seconds before measuring another song. Your next tap starts a new count.",
    ],
    faqs: [
      {
        question: "How does the counter calculate BPM?",
        answer:
          "It keeps up to nine taps. Divide 60,000 by the mean time between taps in milliseconds. A 500 ms gap gives 120 beats per minute.",
      },
      {
        question: "Why do the two numbers differ?",
        answer:
          "The measurement shows one decimal place. The tap control sets a whole number between 52 and 200 BPM. For example, taps at 240 BPM give a score tempo of 200 BPM.",
      },
    ],
    next: "808-drum-machine",
    essay: "audio",
  },
  "808-drum-machine": {
    h1: "Program an 808 drum beat in eight steps",
    initialScore: "v19.One-extra-kick/tempo=96/human=0/auto=off/drums:k808/A=chords:C,C;drums.k:x...x...,x..xx...;drums.s:..x...x.;drums.h:xxxxxxxx",
    pattern: "Kick · x...x... → x..xx...",
    summary:
      "The snare and closed hi-hat repeat exactly. In the second bar, an extra kick lands halfway between beats two and three. Count “one and two and three and four and” to hear where it falls.",
    highlights: [
      "Play both bars. The kick lands on one and three in the first bar. The snare answers on two and four.",
      "Open Edit score and find `drums.k`. A comma separates the bars. The letter `x` marks a hit and a dot leaves that step empty.",
      "Move the extra hit one step earlier by changing `x..xx...` to `x.x.x...` and choose Play this. The added kick lands with the first snare.",
    ],
    faqs: [
      {
        question: "Where do these sounds come from?",
        answer:
          "The score selects the k808 kit in Vapor Music’s browser synthesizer. The name describes the style of the sounds. The player does not connect to a Roland drum machine.",
      },
      {
        question: "How can I change only the hi-hat?",
        answer:
          "Change drums.h:xxxxxxxx to drums.h:x.x.x.x. for four evenly spaced hits per bar. Both bars use the same hat pattern.",
      },
    ],
    next: "tap-tempo",
    essay: "audio",
  },
  "minor-pentatonic-scale": {
    h1: "Build a minor pentatonic scale from any note",
    initialScore: "v19.Move-the-pattern/tempo=84/key=Cm/human=0/auto=off/keys:piano/First=chords:Cm;keys:C4Eb4F4G4Bb4C5--/Second=key:Dm;chords:Dm;keys:D4F4G4A4C5D5--",
    pattern: "3 · 2 · 2 · 3 · 2 semitones",
    summary:
      "The quickest way to move this scale is to remember its gaps. Start on any piano key. Each step to the next key, white or black, counts as one semitone.",
    highlights: [
      "Start at C. Move up three semitones to E flat. Move two to F, two to G, three to B flat, and two to the next C.",
      "Press Play. In the second bar the starting note moves up to D. Follow D, F, G, A, and C back to D. The shape of the melody stays the same.",
      "Try starting on G with the same five gaps. Check your answer against G, B flat, C, D, F, and the higher G.",
    ],
    faqs: [
      {
        question: "Why are there six notes in each bar?",
        answer:
          "The sixth note repeats the first an octave higher. The five gaps add up to twelve semitones, one octave.",
      },
      {
        question: "What does 1 ♭3 4 5 ♭7 mean?",
        answer:
          "Count from the major scale on the same starting note. Lower the third and seventh by a semitone, and leave out the second and sixth. That gives the five notes of the minor pentatonic scale.",
      },
    ],
    next: "a-minor-pentatonic-scale",
    essay: "score",
    reference: ["Berklee’s pentatonic scale exercise", "https://pulse.berklee.edu/content/public/pub_unit_assets/lessons/lesson1_banded/The_Pentatonic_Scale.pdf"],
  },
  "a-minor-pentatonic-scale": {
    h1: "A minor pentatonic on piano",
    initialScore: "v19.A-minor-pentatonic/tempo=84/key=Am/human=0/auto=off/keys:piano/A=chords:Am,Am;keys:A3-C4-D4-E4-,G4-E4-C4-..",
    pattern: "A · C · D · E · G",
    summary:
      "Find middle C. The A two white keys to its left is your starting note. All five notes in this phrase are white keys. The last beat gives you room to answer.",
    highlights: [
      "Leave B and F out. Play A, C, D, E with one note on each beat, then G, E, C, and a beat of silence.",
      "Fill the silence on your piano with the low A. Play the phrase again, this time answering with the higher A.",
      "To hear the low ending in the player, open Edit score. Change the final `..` to `A3-` and choose Play this. Try `A4-` for the higher answer.",
    ],
    faqs: [
      {
        question: "Which octave does the score use?",
        answer:
          "The score calls middle C C4. A3 is the A below it, and A4 is the A above it. The digit tells you which octave to use.",
      },
      {
        question: "Are these the notes of C major pentatonic?",
        answer:
          "Yes. Start on C and arrange the notes as C, D, E, G, and A. The same piano keys can support a phrase that settles on C instead of A.",
      },
    ],
    next: "e-minor-pentatonic-scale",
    essay: "score",
    reference: ["Berklee’s pentatonic scale exercise", "https://pulse.berklee.edu/content/public/pub_unit_assets/lessons/lesson1_banded/The_Pentatonic_Scale.pdf"],
  },
  "e-minor-pentatonic-scale": {
    h1: "E minor pentatonic on piano",
    initialScore: "v19.E-minor-pentatonic/tempo=88/key=Em/human=0/auto=off/keys:piano/Eminor=chords:Em;keys:E4G4A4B4D5B4A4E4/Aminor=key:Am;chords:Am;keys:E4G4A4C5D5C5A4E4",
    pattern: "E · G · A · B · D",
    summary:
      "Two bars start and end on E. In the first, the melody rises through E minor pentatonic. In the second, two strikes on B move up one piano key to C.",
    highlights: [
      "Find E to the right of middle C. Play E, G, A, B, D, then come back through B and A to E.",
      "On the next pass, play C in place of each B. Four note names stay the same. You’re using the notes of A minor pentatonic.",
      "Open Edit score and change the final `E4` in the second bar to `A3`. Choose Play this. Does the second phrase feel more settled on A?",
    ],
    faqs: [
      {
        question: "What distinguishes the two sets?",
        answer:
          "E minor pentatonic has B where A minor pentatonic has C. They share E, G, A, and D. This exercise keeps the starting pitch fixed to make that difference audible.",
      },
      {
        question: "Is this E natural minor?",
        answer:
          "E natural minor also includes F sharp and C. Leave out those two notes to get the five used in the first bar.",
      },
    ],
    next: "a-minor-pentatonic-scale",
    essay: "score",
    reference: ["E minor pentatonic on guitar, with the same five note names", "https://www.fender.com/articles/scales/e-minor-pentatonic-scale"],
  },
  "major-pentatonic-scale": {
    h1: "Play the major pentatonic scale in C and G",
    initialScore: "v19.Major-pentatonic/tempo=86/human=0/auto=off/keys:piano/First=chords:C;keys:C4D4E4G4A4C5--/Second=key:G;chords:G;keys:G3A3B3D4E4G4--",
    pattern: "1 · 2 · 3 · 5 · 6 of the major scale",
    summary:
      "Start with C major and skip F and B. That leaves C, D, E, G, and A. You can move this pattern to G without touching a black key, even though the full G major scale includes F sharp.",
    highlights: [
      "Play C, D, E, G, A, and the higher C. Listen for the larger gaps after E and A.",
      "Start again from G. Keep the same spacing to get G, A, B, D, E, and the higher G.",
      "In Edit score, replace `G3A3B3D4E4G4--` with `G3B3D4A3E4G4--`. Choose Play this. The pitches stay in the scale but change order.",
    ],
    faqs: [
      {
        question: "Which gaps should I count?",
        answer:
          "Go up 2, 2, 3, 2, and 3 semitones. The final jump of three brings you back to your starting note one octave higher.",
      },
      {
        question: "Why is there no F sharp in the second bar?",
        answer:
          "The seventh note of G major is F sharp. Major pentatonic leaves out the fourth and seventh notes of the major scale.",
      },
    ],
    next: "piano-scales",
    essay: "score",
    reference: ["Berklee’s pentatonic scale exercise", "https://pulse.berklee.edu/content/public/pub_unit_assets/lessons/lesson1_banded/The_Pentatonic_Scale.pdf"],
  },
  "dorian-scale": {
    h1: "Hear Dorian against natural minor",
    initialScore: "v19.Dorian-or-minor/tempo=88/key=Dm/human=0/auto=off/keys:piano/Minor=chords:Dm;keys:D4F4G4A4Bb4A4G4D4/Dorian=key:D.dor;chords:Dm;keys:D4F4G4A4B4A4G4D4",
    pattern: "D E F G A B C · D Dorian",
    summary:
      "The phrase climbs to its highest note on beat three. The first time it reaches B flat. The second time it reaches B natural. That half step is the difference between D natural minor and D Dorian.",
    highlights: [
      "Press Play. Count four beats per bar and listen to the first note of beat three each time.",
      "On a piano, keep one finger on A. Alternate the black key immediately above A with the next white key, B. Return to A after each one.",
      "Open Edit score. Change `Bb4` in the first bar to `B4` and choose Play this. The two phrases should sound alike even though the section names differ.",
    ],
    faqs: [
      {
        question: "Why does the second phrase sound minor?",
        answer:
          "F is a minor third above D. Both phrases use it. Dorian raises the sixth of natural minor and leaves the third alone.",
      },
      {
        question: "Can I play D Dorian on white keys?",
        answer:
          "Yes. Start on D and use the white keys through the next D. Returning to D helps you hear it as home even though C major uses those same keys.",
      },
    ],
    next: "minor-pentatonic-scale",
    essay: "score",
    reference: ["How the diatonic modes differ", "https://online.berklee.edu/takenote/music-modes-major-and-minor/"],
  },
  "piano-scales": {
    h1: "Compare three piano scales that start on C",
    initialScore: "v19.Three-scales-on-C/tempo=76/human=0/auto=off/keys:piano/Major=chords:C;keys:C4D4E4F4G4A4B4C5/Natural=key:Cm;chords:Cm;keys:C4D4Eb4F4G4Ab4Bb4C5/Harmonic=key:C.hm;chords:Cm;keys:C4D4Eb4F4G4Ab4B4C5",
    pattern: "Major · natural minor · harmonic minor",
    summary:
      "Keep the same starting C for all three scales. Listen to the two notes at the end of each bar. The second bar finishes with a whole step. The first and third finish with a half step.",
    highlights: [
      "Play the eight white keys from middle C through the next C. This is C major.",
      "Lower E, A, and B to the black keys immediately to their left. Play C, D, E flat, F, G, A flat, B flat, and C for natural minor.",
      "Move only B flat back to B. The gap from A flat to B grows to three semitones. The last step into C shrinks to one.",
    ],
    faqs: [
      {
        question: "Why does the last scale have a B natural?",
        answer:
          "Harmonic minor raises the seventh note of natural minor by a half step. That brings it within a half step of the octave.",
      },
      {
        question: "How do I slow down the example?",
        answer:
          "Open Edit score, change tempo=76 to tempo=60, and choose Play this. Each beat lasts one second at 60 BPM. There are two notes per beat in this exercise.",
      },
    ],
    next: "circle-of-fifths",
    essay: "audio",
    reference: ["The three forms of minor scales", "https://musictheory.pugetsound.edu/mt21c/MinorScales.html"],
  },
  "common-chord-progressions": {
    h1: "Compare two common four-chord progressions",
    initialScore: "v19.Where-the-loop-starts/tempo=120/human=0/auto=off/keys:piano/First=chords:C,G,Am,F;keys:C4+E4+G4,B3+D4+G4,A3+C4+E4,A3+C4+F4/Second=chords:Am,F,C,G;keys:A3+C4+E4,A3+C4+F4,C4+E4+G4,B3+D4+G4",
    pattern: "C G Am F · Am F C G",
    summary:
      "The second progression starts halfway through the first. Keep counting in groups of four bars. Which chord feels like the beginning when the group starts on A minor?",
    highlights: [
      "Press Play. Count four beats on each chord. The first four bars start on C. The next four start on A minor.",
      "Open Edit score and look at each group of notes joined by plus signs. When a chord returns, its pitches stay in the same octave. That keeps a change in register from coloring the comparison.",
      "To try your own order, replace the notes after `keys:` in each scene with `x`. Then reorder the four chord names after `chords:` and choose Play this. The player will choose the voicings.",
    ],
    faqs: [
      {
        question: "What do the Roman numerals mean?",
        answer:
          "Count the chord roots from the notes of C major. C is I, G is V, A minor is vi, and F is IV. Here uppercase means major and lowercase means minor.",
      },
      {
        question: "Does starting on A minor make it the key?",
        answer:
          "The starting chord is one clue. The melody, bass, and points of rest can pull the ear toward another chord. Try singing one ending on C and another on A.",
      },
    ],
    next: "sad-chord-progressions",
    essay: "score",
    reference: ["Four-chord patterns and their rotations", "https://openmusictheory.github.io/popRockHarmony-sscp.html"],
  },
  "piano-chords": {
    h1: "Turn a major piano chord into a minor chord",
    initialScore: "v19.One-finger-moves/tempo=96/human=0/auto=off/keys:piano/Major=chords:C;keys:C4+E4+G4/Minor=key:Cm;chords:Cm;keys:C4+Eb4+G4",
    pattern: "C E G · C E♭ G",
    summary:
      "Put your thumb on middle C and your little finger on G. Keep them there. The finger in the middle moves from E to the black key immediately to its left.",
    highlights: [
      "Play C, E, and G together. Count the four half steps from C to E. That interval is a major third.",
      "Move E down to E flat. Count again. The three half steps from C to E flat give you a minor third.",
      "Open Edit score. In the Minor section, append `+Bb4` to the last `G4` and change `chords:Cm` to `chords:Cm7`. Choose Play this to hear C minor seventh.",
    ],
    faqs: [
      {
        question: "Do I have to put C on the bottom?",
        answer:
          "No. Play E, G, and the next C for a first inversion of C major. The chord has the same three note names with a different one in the bass.",
      },
      {
        question: "Why does the score use a plus sign?",
        answer:
          "C4+E4+G4 plays three notes at once. Remove the plus signs and the player fits three separate notes into the bar.",
      },
    ],
    next: "jazz-chord-progressions",
    essay: "score",
    reference: ["Triads and seventh chords", "https://openmusictheory.github.io/triads.html"],
  },
  "sad-chord-progressions": {
    h1: "What makes a chord progression sound sad?",
    initialScore: "v19.Two-endings/tempo=86/key=Am/human=0/auto=off/keys:piano/First=chords:Am,F,C,Em;keys:A3+C4+E4,A3+C4+F4,G3+C4+E4,G3+B3+E4/Second=chords:Am,F,C,E;keys:A3+C4+E4,A3+C4+F4,G3+C4+E4,Gs3+B3+E4",
    pattern: "Am F C Em · Am F C E",
    summary:
      "Which ending sounds sadder to you? The two four-bar phrases differ by one note. Listen to the low note of the last chord in each phrase before you look at the answer.",
    highlights: [
      "Play through the fourth bar. The low G stays in place when the chord changes from C major to E minor.",
      "Listen to the eighth bar. This time G rises to G sharp. Sing an A over the silence that follows. Does the second ending pull you toward it?",
      "Open Edit score. Change `tempo=86` to `tempo=64`, then choose Play this. Compare the two endings again before deciding whether the harmony or the pace matters more to you.",
    ],
    faqs: [
      {
        question: "Why does E major work in A minor?",
        answer:
          "Its G sharp lies a half step below A. You can hear that same motion at the top of the A harmonic minor scale.",
      },
      {
        question: "Does a minor key guarantee a sad sound?",
        answer:
          "Listeners bring their own associations. Register, rhythm, and the melody can change how the same chords feel. This example holds the instrument and rhythm steady so you can judge one change.",
      },
    ],
    next: "common-chord-progressions",
    essay: "audio",
  },
  "jazz-chord-progressions": {
    h1: "Hear the inside notes of a jazz ii–V–I",
    initialScore: "v19.Inside-a-two-five-one/tempo=96/human=0/auto=off/keys:piano/Chords=chords:Dm7,G7,Cmaj7;keys:D3+F3+A3+C4,G2+F3+B3+D4,C3+E3+B3+G4/Inside=chords:Dm7,G7,Cmaj7;keys:F3+C4,F3+B3,E3+B3",
    pattern: "Dm7 → G7 → Cmaj7",
    summary:
      "In the second pass the piano drops the bass note and the fifth of each chord. Two notes remain. One holds while the other moves down a half step, then they trade jobs.",
    highlights: [
      "Press Play. Each chord lasts four beats. Count three bars for the full chords, then three more for the pair of notes inside them.",
      "At the change from Dm7 to G7, follow C down to B while F stays. From G7 to Cmaj7, follow F down to E while B stays.",
      "Open Edit score. Change the last `E3+B3` to `F3+B3` and choose Play this. Without the motion to E, would you know where the last chord begins?",
    ],
    faqs: [
      {
        question: "Why call these notes guide tones?",
        answer:
          "They are the third and seventh of each chord. Their movement lets you follow the harmony even when the player leaves out the roots and fifths.",
      },
      {
        question: "How do I find a ii–V–I in F major?",
        answer:
          "Count the second, fifth, and first notes of F major to get G, C, and F. The corresponding seventh chords are Gm7, C7, and Fmaj7.",
      },
    ],
    next: "piano-chords",
    essay: "score",
    reference: ["How the thirds and sevenths move in a ii–V–I", "https://online.berklee.edu/takenote/voice-leading-for-guitar/"],
  },
  "royal-road-chord-progression": {
    h1: "Play the Royal Road progression in C major",
    initialScore: "v19.The-Royal-Road/tempo=112/human=0/auto=off/keys:piano/Royal=chords:F,G,Em,Am;keys:F3+A3+C4,G3+B3+D4,E3+G3+B3,A3+C4+E4/Compare=chords:F,G,C,Am;keys:F3+A3+C4,G3+B3+D4,E3+G3+C4,A3+C4+E4",
    pattern: "IV V iii vi · F G Em Am",
    summary:
      "Listen for the third chord. The first time G leads to E minor. The second time it leads to C major. The piano moves a single finger to make that change.",
    highlights: [
      "Count one bar each on F, G, E minor, and A minor. In C major those roots are scale degrees four, five, three, and six.",
      "Watch the highest note when G gives way to E minor. The G chord has D on top. The E minor chord lands on B.",
      "Listen to the second pass. Its third chord has E and G in the same places, with C on top instead of B. Which pass makes the final A minor sound more like an arrival?",
    ],
    faqs: [
      {
        question: "Which pass is the Royal Road progression?",
        answer:
          "The first. This is the triad version of the J-pop progression often written IV–V–iii–vi. You may also hear seventh chords on those roots.",
      },
      {
        question: "Why is the C chord written E, G, C?",
        answer:
          "It is a first inversion of C major. Putting E on the bottom keeps the lower notes identical to the E minor chord in the first pass.",
      },
    ],
    next: "common-chord-progressions",
    essay: "score",
    reference: ["A Royal Road variation with seventh chords (PDF)", "https://j-sounds.com/resources/files/progressions-en.pdf"],
  },
};

export const MUSIC_STUDIO_CATALOG: readonly MusicStudioRouteSpec[] = MUSIC_STUDIO_NAV_ITEMS.map(
  (nav) => {
    const detail = STUDIO_DETAILS[nav.slug];
    return {
      ...nav,
      ...detail,
      title: `${detail.h1} · Vapor Music`,
      ogAlt: `Vapor Music · ${detail.h1}`,
      ogImage: `/og/music-${nav.slug}.png`,
    };
  },
);

export function studioLinks(studio: MusicStudioRouteSpec): readonly (readonly [string, string])[] {
  const next = STUDIO_DETAILS[studio.next];
  return [
    [next.h1, `/music/${studio.next}`],
    ESSAYS[studio.essay],
    ["How to write a score", "/music/docs"],
    ...(studio.reference ? [studio.reference] : []),
  ];
}

export function renderMusicStudioMarkdown(
  studio: MusicStudioRouteSpec,
  origin = "https://vapor.town",
): string {
  const site = origin.replace(/\/$/, "");
  return [
    `# ${studio.h1}`,
    "",
    studio.summary,
    "",
    `[Open the exercise](${site}${studio.path}) · [Open the starting score](${site}/music/${studio.initialScore})`,
    "",
    `**${studio.pattern}**`,
    "",
    ...studio.highlights.map((h, i) => `${i + 1}. ${h}`),
    "",
    ...(studio.slug === "circle-of-fifths"
      ? ["## Choose a pair of major scales", "",
          ...FIFTH_PAIRS.map(({ from, to, score }) => `- [${from} to ${to}](${site}/music/${score})`), ""]
      : []),
    "## Starting score",
    "",
    "```text",
    studio.initialScore,
    "```",
    "",
    ...studio.faqs.flatMap((f) => [`## ${f.question}`, "", f.answer, ""]),
    "## Related exercises and references",
    "",
    ...studioLinks(studio).map(([name, path]) => `- [${name}](${path.startsWith("/") ? site + path : path})`),
    `- [Write music with a coding agent](${site}/music/skill.md)`,
    "",
  ].join("\n");
}
