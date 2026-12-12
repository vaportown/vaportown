// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CodeBlock } from "../../components/CodeBlock";
import {
  FmAndEnvelopeLab,
  OscillatorHarmonicsLab,
  SubtractiveFilterLab,
  VaporMusicScoreLab,
} from "../../components/blog/SynthTutorialLabs";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
  TufteScrollTable,
} from "../../components/blog/TuftePrimitives";
import type { BlogPostDocument, BlogPostMeta } from "./types";

const CODE_POLYBLEP = `// vapor-music/audio/dsp.mjs: band-limited sawtooth and pulse oscillators
function blep(phase, step) {
  if (phase < step) {
    const t = phase / step;
    return t + t - t * t - 1;
  }
  if (phase > 1 - step) {
    const t = (phase - 1) / step;
    return t * t + t + t + 1;
  }
  return 0;
}

export const sawWave = (phase, step) => 2 * phase - 1 - blep(phase, step);

export function pulseWave(phase, step, width) {
  let second = phase + 1 - width;
  if (second >= 1) second -= 1;
  return (phase < width ? 1 : -1) + blep(phase, step) - blep(second, step) + 1 - 2 * width;
}`;

const CODE_SVF = `// vapor-music/audio/dsp.mjs: zero-delay trapezoidal state-variable filter (TPT SVF)
export function svf(rate) {
  let g = 0, k = 1, a1 = 0, a2 = 0, a3 = 0, ic1 = 0, ic2 = 0;
  const filter = {
    low: 0, band: 0, high: 0,
    set(hz, resonance = 0) {
      g = Math.tan(Math.PI * clamp(hz, 12, rate * 0.45) / rate);
      k = 2 - 1.96 * clamp(resonance, 0, 1);
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
    },
    run(x) {
      const v3 = x - ic2;
      const v1 = a1 * ic1 + a2 * v3;
      const v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1;
      ic2 = 2 * v2 - ic2;
      filter.low = v2;
      filter.band = v1;
      filter.high = x - k * v1 - v2;
      return v2;
    },
  };
  return filter;
}`;

const CODE_VAPOR_MUSIC = `import { render, encodeWav, spectrogram } from "vapor-music";
import { oscilloscope, harmonics, svfResponse } from "vapor-music/analyze";

// 1. Synthesize a complete stereo multi-track score from a compact URL string
const score = [
  "v19.Synth-101/tempo=120/key=D.dor/space=hall.decay34",
  "drums:k909.lp9500/bass:contour.duck35/keys:dx.rev22/pad:warm.duck45",
  "A=chords:i9,i9,IV9,IV9;drums:~deep;bass:1--1--1-,1--1-n1-;keys:x---....,..x-----;pad:x;pad.lp:600~5200",
  "form=A",
].join("/");

const mix = render(score, { rate: 44100 });
const wavBytes = encodeWav(mix.left, mix.right, mix.rate);

// 2. Inspect waveforms, harmonics, and filter Bode curves with zero AudioContext
const scope = oscilloscope(mix.left, mix.rate, { startSec: 1.0, cycles: 2, fundamentalHz: 146.83 });
const bode = svfResponse(950, 0.62, mix.rate, { mode: "low" });
const map = spectrogram(mix.left, mix.right, mix.rate, { columns: 160, rows: 48 });`;

interface WaveformRow {
  readonly waveform: string;
  readonly harmonics: string;
  readonly rolloff: string;
  readonly sonicRole: string;
}

const WAVEFORM_ROWS: readonly WaveformRow[] = [
  {
    waveform: "Sine",
    harmonics: "Fundamental (1f) only",
    rolloff: "None",
    sonicRole: "Sub-bass foundations, FM operators, pure test tones",
  },
  {
    waveform: "Triangle",
    harmonics: "Odd harmonics (1f, 3f, 5f...)",
    rolloff: "1 / k² (-12 dB/oct)",
    sonicRole: "Flute-like leads, mellow basses, soft lofi pads",
  },
  {
    waveform: "Square / Pulse",
    harmonics: "Odd harmonics at 50% duty; tunable via PWM",
    rolloff: "1 / k (-6 dB/oct)",
    sonicRole: "Clarinet-like hollow tones, acid basslines, pulse-width strings",
  },
  {
    waveform: "Sawtooth",
    harmonics: "All integer harmonics (1f, 2f, 3f, 4f...)",
    rolloff: "1 / k (-6 dB/oct)",
    sonicRole: "Brassy leads, detuned supersaw pads, prime subtractive clay",
  },
];

const META: BlogPostMeta = {
  slug: "electronic-music-synthesis",
  title: "How electronic synthesizers turn math into music (interactive guide)",
  dek: "Play a note and change its waveform, filter, and envelope. Hear how a synthesizer builds a bass line or a piano sound from individual oscillations.",
  category: "Interactive tutorial",
  publishedAt: "2026-12-09",
  readingMinutes: 12,
  indexable: true,
  highlights: [
    "Every classic analog waveform differs only by its Fourier harmonic recipe: Sine carries one partial, Square carries odd partials, and Sawtooth packs every integer harmonic.",
    "Naive digital sawtooth and square waves create harsh aliasing above Nyquist; a 4-line PolyBLEP residual smooths discontinuities without oversampling.",
    "A zero-delay trapezoidal state-variable filter (TPT SVF) stays stable during fast resonant sweeps while outputting lowpass, bandpass, and highpass simultaneously.",
    "Audio-rate FM phase modulation turns two sine oscillators into electric pianos at integer ratios (1:2) and struck bronze bells at non-integer ratios (1:2.76).",
  ],
  headings: [
    { id: "roadmap", label: "What this guide covers" },
    { id: "history", label: "From Fourier to Moog and Chowning" },
    { id: "oscillators", label: "Oscillators and harmonic fingerprints" },
    { id: "subtractive", label: "Subtractive synthesis and resonant SVF filters" },
    { id: "envelopes-and-fm", label: "ADSR envelopes and FM sidebands" },
    { id: "dsp-code", label: "Inside Vapor Music's zero-dependency DSP" },
    { id: "recap", label: "Putting the full signal chain together" },
  ],
  review: {
    sourceCheckedAt: "2026-12-09",
    author: "Vapor Engineering",
    reviewerType: "AI editorial review",
    reviewer: "Verified against vapor-music v2.7.0 audio/dsp.mjs and test/analyze.test.mjs",
  },
};

const MARKDOWN_BODY = `## What this guide covers

An electronic synthesizer produces pads, resonant acid basses, electric pianos, and drums without a single recorded audio sample. Every note is computed live from floating-point arithmetic.

To hear these parts together, [edit a four-bar score](/blog/music-sequencer-in-a-url). To isolate one sound, use the controls below.

1. **Sound and harmonics**: how Fourier series give Sine, Triangle, Square, and Sawtooth waves their color.
2. **Subtractive synthesis**: band-limited PolyBLEP oscillators sculpted by a zero-delay trapezoidal state-variable filter (TPT SVF).
3. **Motion and FM synthesis**: shaping amplitude and timbre with ADSR envelopes, then generating harmonic and metallic sidebands with audio-rate phase modulation.
4. **Zero-dependency JavaScript DSP**: inspecting the production synthesis code inside [vapor-music](https://github.com/vaportown/vapor-music) and rendering complete multi-track mixes directly in the browser.

## From Fourier to Moog and Chowning

- **1822, Joseph Fourier**: proved that any repeating wave can be expressed as a sum of pure sine waves (harmonics) at integer multiples of the fundamental frequency.
- **1964, Robert Moog**: paired voltage-controlled oscillators with a 24 dB/octave resonant lowpass ladder filter, establishing subtractive synthesis as a playable instrument.
- **1973, John Chowning**: discovered frequency modulation (FM) synthesis at Stanford, showing that modulating one digital sine wave's phase with another produces rich spectra for electric pianos and bells.
- **Today, browser DSP**: those same analog topologies and digital algorithms run deterministically in plain JavaScript inside \`vapor-music\`, rendering full stereo arrangements faster than 14x real-time.

## Oscillators and harmonic fingerprints

| Waveform | Harmonics | Amplitude rolloff | Musical role |
| --- | --- | --- | --- |
| Sine | Fundamental (1f) only | None | Sub-bass foundations, FM operators |
| Triangle | Odd harmonics (1f, 3f, 5f...) | 1/k^2 (-12 dB/oct) | Mellow flute-like leads and soft pads |
| Square / Pulse | Odd harmonics at 50% duty; tunable via PWM | 1/k (-6 dB/oct) | Hollow clarinet tones, pulse-width strings |
| Sawtooth | All integer harmonics (1f, 2f, 3f...) | 1/k (-6 dB/oct) | Brassy leads, supersaw pads, subtractive clay |

Naive digital sawtooth waves (\`2 * phase - 1\`) contain infinite harmonics that fold back across the Nyquist limit as metallic aliasing. \`vapor-music\` applies a polynomial band-limited step (PolyBLEP) across each discontinuity so oscillators stay warm across the keyboard without costly oversampling.

## Subtractive synthesis and resonant SVF filters

Subtractive synthesis works like carving stone: start with a harmonically dense sawtooth or pulse wave, then attenuate frequencies above a cutoff frequency \`fc\` with a lowpass filter.

Raising **resonance** feeds energy back around \`fc\`, creating a sharp gain peak right before the -12 dB/octave rolloff. In \`vapor-music\`, \`svf(rate)\` uses Andy Simper's zero-delay trapezoidal integrator topology so rapid filter-envelope and LFO sweeps never blow up.

## ADSR envelopes and FM sidebands

A held oscillator sounds static until modulated over time:

- **Attack**: how quickly a note rises from silence to peak.
- **Decay**: exponential drop from peak down to sustain.
- **Sustain**: steady level while a key remains held.
- **Release**: fade back to silence after key-off.

Routing a fast-decay ADSR envelope to filter cutoff turns a sustained sawtooth into a percussive bass pluck or swelling brass stab.

**FM synthesis** flips subtractive synthesis around. Instead of removing harmonics, a modulator oscillator shifts a carrier sine wave's phase:

\`y(t) = sin(2 * pi * fc * t + beta * sin(2 * pi * fm * t))\`

As modulation index \`beta\` increases, sidebands bloom at \`fc +/- k * fm\`. Integer ratios like \`1:2\` produce harmonic electric pianos; non-integer ratios like \`1:2.76\` produce inharmonic bronze bells.

## Inside Vapor Music's zero-dependency DSP

\`\`\`js
${CODE_POLYBLEP}
\`\`\`

\`\`\`js
${CODE_SVF}
\`\`\`

\`\`\`js
${CODE_VAPOR_MUSIC}
\`\`\`

## Putting the full signal chain together

1. **Band-limited oscillators** supply rich harmonic raw material with zero aliasing.
2. **Resonant state-variable filters** sculpt brightness and vocal squelch across time.
3. **ADSR envelopes and FM sidebands** turn static waveforms into plucks, pads, electric pianos, and bells.
4. **Zero-dependency JavaScript DSP** inside \`vapor-music\` compiles text scores directly into stereo Float32Audio in Node.js or any browser.

Explore the full interactive player at [vapor.town/music](/music) or inspect the open-source SDK at [github.com/vaportown/vapor-music](https://github.com/vaportown/vapor-music).
`;

export const POST_ELECTRONIC_MUSIC_SYNTHESIS: BlogPostDocument = {
  ...META,
  markdownBody: MARKDOWN_BODY,
  renderBody: () => (
    <>
      <ProseWithNote
        note={
          <MarginNote id="note-companion" term="Companion video" number={1}>
            Every waveform, filter Bode curve, FM sideband plot, and spectrogram
            in this guide uses the exact DSP math from{" "}
            <a href="https://github.com/vaportown/vapor-music">vapor-music</a>,
            the open-source zero-dependency synthesizer behind{" "}
            <a href="/music">vapor.town/music</a>.
          </MarginNote>
        }
      >
        <p className="vb-lead">
          An electronic synthesizer turns pure arithmetic into warm analog pads,
          squelching acid basslines, glassy electric pianos, and drums without
          loading a single recorded audio sample. Every sound you hear in this
          interactive guide is synthesized live in your browser from{" "}
          <MarginTerm noteId="note-companion" number={1}>
            floating-point math
          </MarginTerm>
          .
        </p>
      </ProseWithNote>

      <SectionHeading id="roadmap">01. What this guide covers</SectionHeading>

      <p>
        To hear these parts together, <a href="/blog/music-sequencer-in-a-url">edit a four-bar score</a>. To isolate one sound, use the controls below.
      </p>

      <TakeawayCard kicker="Roadmap" title="Four-part mental model">
        <ol>
          <li>
            <strong>Oscillators and harmonics</strong>: why Sine, Triangle,
            Square, and Sawtooth waves have distinct colors, and how PolyBLEP
            prevents digital aliasing.
          </li>
          <li>
            <strong>Subtractive filtering</strong>: carving away upper
            harmonics with a zero-delay trapezoidal state-variable filter (TPT
            SVF).
          </li>
          <li>
            <strong>ADSR envelopes and FM synthesis</strong>: shaping notes
            over time and generating metallic or electric-piano sidebands by
            modulating phase.
          </li>
          <li>
            <strong>Real-time JavaScript DSP</strong>: inspecting the actual
            production code inside <code>vapor-music</code> and synthesizing a
            complete multi-track groove live in this page.
          </li>
        </ol>
      </TakeawayCard>

      <SectionHeading id="history">
        02. From Fourier to Moog and Chowning
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-fourier" term="Why 1822 still matters" number={2}>
            Fourier originally derived harmonic decomposition to solve heat
            diffusion in metal plates, not music. Two centuries later, it
            remains the foundation of every equalizer, spectrum analyzer, and
            synthesizer.
          </MarginNote>
        }
      >
        <p>
          Modern sound synthesis grew out of three breakthroughs spanning two
          centuries. In <strong>1822</strong>, French mathematician{" "}
          <MarginTerm noteId="note-fourier" number={2}>
            Joseph Fourier
          </MarginTerm>{" "}
          proved that any repeating waveform can be constructed by summing pure
          sine waves called <strong>harmonics</strong> at integer multiples of a
          base pitch.
        </p>
        <p>
          In <strong>1964</strong>, <strong>Robert Moog</strong> turned that
          theory into a playable instrument, pairing voltage-controlled
          oscillators with his famous 24 dB/octave resonant lowpass ladder
          filter. Nine years later in <strong>1973</strong>, Stanford composer{" "}
          <strong>John Chowning</strong> discovered{" "}
          <strong>FM synthesis</strong>, showing that modulating one sine
          oscillator with another at audio rate could synthesize shimmering
          bronze bells and the iconic electric pianos of the 1980s.
        </p>
      </ProseWithNote>

      <SectionHeading id="oscillators">
        03. Oscillators and harmonic fingerprints
      </SectionHeading>

      <p>
        Every subtractive synthesizer begins with an oscillator: a periodic
        waveform repeating at the fundamental frequency <code>f</code> (for
        example, 220 Hz for A3). What makes a sawtooth sound bright and brassy
        while a sine wave sounds hollow and smooth is the relative amplitude of
        its upper harmonics (<code>2f, 3f, 4f, ...</code>).
      </p>

      <OscillatorHarmonicsLab />

      <TufteScrollTable>
        <table>
          <caption>
            Fourier harmonic recipes of the four foundational synthesizer
            waveforms.
          </caption>
          <thead>
            <tr>
              <th>Waveform</th>
              <th>Harmonic content</th>
              <th>Rolloff</th>
              <th>Typical role</th>
            </tr>
          </thead>
          <tbody>
            {WAVEFORM_ROWS.map((row) => (
              <tr key={row.waveform}>
                <td>
                  <strong>{row.waveform}</strong>
                </td>
                <td>{row.harmonics}</td>
                <td>{row.rolloff}</td>
                <td>{row.sonicRole}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TufteScrollTable>

      <ProseWithNote
        note={
          <MarginNote id="note-nyquist" term="Nyquist aliasing" number={3}>
            At a 44,100 Hz sample rate, any harmonic above 22,050 Hz folds back
            down into audible pitch as harsh, out-of-tune digital grit.
          </MarginNote>
        }
      >
        <p>
          In digital code, writing a naive sawtooth (<code>2 * phase - 1</code>)
          creates an infinitely sharp vertical step every cycle. That sharp jump
          contains harmonics extending past the{" "}
          <MarginTerm noteId="note-nyquist" number={3}>
            Nyquist limit
          </MarginTerm>
          , causing audible aliasing on high notes. Instead of running the whole
          synthesizer at 4x oversampling, <code>vapor-music</code> subtracts a
          tiny 2-sample polynomial residual called <strong>PolyBLEP</strong>{" "}
          right across the wrap-around edge, keeping waveforms crisp and clean
          in a handful of multiplications.
        </p>
      </ProseWithNote>

      <SectionHeading id="subtractive">
        04. Subtractive synthesis and resonant SVF filters
      </SectionHeading>

      <p>
        Subtractive synthesis works like sculpture: start with a harmonically
        rich sawtooth or pulse wave, then shave off upper partials with a{" "}
        <strong>lowpass filter</strong>. Drag the cutoff frequency below to
        watch the Bode transfer curve roll off upper harmonics and melt sharp
        sawtooth corners into a warm rounded wave. Then push{" "}
        <strong>resonance</strong> above <code>0.65</code> to see energy pile up
        right at the cutoff peak.
      </p>

      <SubtractiveFilterLab />

      <p>
        Standard textbook biquad filters can glitch or blow up when modulated
        rapidly by an envelope or LFO. <code>vapor-music</code> uses a{" "}
        <strong>zero-delay trapezoidal state-variable filter (TPT SVF)</strong>{" "}
        that stays mathematically stable even when cutoff updates every single
        audio block, while providing lowpass, bandpass, and highpass outputs
        from the same two integrator states.
      </p>

      <SectionHeading id="envelopes-and-fm">
        05. ADSR envelopes and FM sidebands
      </SectionHeading>

      <p>
        Acoustic instruments never sit at one flat brightness or volume. An{" "}
        <strong>ADSR envelope</strong> (Attack, Decay, Sustain, Release) shapes
        a note from onset through key-off. Routing a fast-decay envelope to
        filter cutoff turns a single sawtooth into a snappy bass pluck; slowing
        the attack turns the exact same oscillator into a cinematic pad.
      </p>

      <p>
        <strong>FM synthesis</strong> takes the opposite route from subtractive
        filtering. Instead of carving harmonics away, you feed one sine
        oscillator (the <em>modulator</em>) directly into the phase input of a
        second sine oscillator (the <em>carrier</em>). Raising the{" "}
        <strong>modulation index (β)</strong> spawns pairs of Bessel sidebands
        at <code>fc ± k · fm</code>. Try switching between{" "}
        <code>1:2 E-Piano</code> and <code>1:2.76 Bronze Bell</code> below to
        hear how integer ratios stay harmonic while irrational ratios ring like
        struck metal.
      </p>

      <FmAndEnvelopeLab />

      <SectionHeading id="dsp-code">
        06. Inside Vapor Music&apos;s zero-dependency DSP
      </SectionHeading>

      <p>
        All of these primitives live in plain, dependency-free JavaScript inside{" "}
        <code>vapor-music/audio/dsp.mjs</code>, so the exact same code renders
        deterministically in Node.js, headless video pipelines, and browser Web
        Audio workers:
      </p>

      <CodeBlock
        title="vapor-music/audio/dsp.mjs (PolyBLEP oscillators)"
        lang="javascript"
        code={CODE_POLYBLEP}
      />

      <CodeBlock
        title="vapor-music/audio/dsp.mjs (Zero-delay TPT SVF)"
        lang="javascript"
        code={CODE_SVF}
      />

      <p>
        Combine those oscillators, filters, and FM operators with a compact text
        score, and a single function call renders an entire stereo electronic
        arrangement in milliseconds. Press <strong>Synthesize &amp; Play</strong>{" "}
        below to run <code>vapor-music.render()</code> live inside your browser
        and inspect its real log-frequency spectrogram:
      </p>

      <VaporMusicScoreLab />

      <CodeBlock
        title="Using vapor-music as a synthesis and analysis SDK"
        lang="javascript"
        code={CODE_VAPOR_MUSIC}
      />

      <SectionHeading id="recap">
        07. Putting the full signal chain together
      </SectionHeading>

      <TakeawayCard kicker="Recap" title="Signal chain summary">
        <ul>
          <li>
            <strong>Band-limited oscillators</strong> (<code>sawWave</code>,{" "}
            <code>pulseWave</code>, <code>triWave</code>, <code>sine</code>)
            provide harmonic raw material without Nyquist aliasing.
          </li>
          <li>
            <strong>Zero-delay SVF filters</strong> carve timbre smoothly under
            fast cutoff and resonance modulation.
          </li>
          <li>
            <strong>ADSR envelopes and FM phase modulation</strong> add
            percussive transients, swelling motion, and glassy metallic
            sidebands.
          </li>
          <li>
            <strong>Deterministic pure-JS DSP</strong> lets you synthesize,
            analyze, and play full multi-track scores anywhere JavaScript runs.
          </li>
        </ul>
      </TakeawayCard>

      <p>
        Ready to compose your own tracks or experiment with 120 procedural
        instruments? Open the live player at <a href="/music">vapor.town/music</a>{" "}
        or explore the open-source engine at{" "}
        <a href="https://github.com/vaportown/vapor-music">
          github.com/vaportown/vapor-music
        </a>
        .
      </p>
    </>
  ),
};
