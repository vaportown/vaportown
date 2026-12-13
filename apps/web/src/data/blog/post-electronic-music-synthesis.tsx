// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  FmAndEnvelopeLab,
  OscillatorHarmonicsLab,
  SubtractiveFilterLab,
  VaporMusicScoreLab,
} from "../../components/blog/SynthTutorialLabs";
import { essay } from "./essay";
import { ELECTRONIC_MUSIC_SYNTHESIS_ARTICLE } from "./manifest";

const opening = `Play an A on a flute and then on a violin. You can match the pitch and volume and tell which instrument is playing. That difference in sound is called **timbre**.

A synthesizer lets you change one part of the sound at a time. In the first experiment, keep the pitch at A3, or 220 vibrations per second. Change the shape of the wave and listen to what happens above that note.`;

export const POST_ELECTRONIC_MUSIC_SYNTHESIS = essay(ELECTRONIC_MUSIC_SYNTHESIS_ARTICLE, "2026-12-13", opening, [
  {
    id: "roadmap",
    label: "Listen for the change above the note",
    body: `Start with the volume low. Select **Sine** and press **Play A3**. Then select **Sawtooth** and play A3 again. The pitch stays in place. The second note sounds brighter, and more bars appear in the right-hand plot.

The left plot shows the shape of about two cycles. The bars show how strongly the first 12 multiples of the note’s frequency contribute to the signal, relative to the strongest one. To repeat the experiment without the controls, use the code below or [open the interactive article](/blog/electronic-music-synthesis#roadmap).`,
    figure: OscillatorHarmonicsLab,
  },
  {
    id: "history",
    label: "Read the waveform as a set of frequencies",
    note: {
      term: "Harmonic",
      anchor: "The first bar represents the note’s fundamental frequency. The third represents a frequency three times as high.",
      text: "A harmonic is a whole-number multiple of a fundamental frequency. An instrument can also produce frequencies between these multiples.",
    },
    body: `The two plots show the same sound in different ways. The first follows a wave through time. The second uses Fourier analysis to estimate how much of each frequency is present.

For the sine wave, almost all the energy is at 220 Hz. The sawtooth repeats at the same rate, but it also has components at 440, 660, and 880 Hz. The ear can combine these into one bright note. You might hear a separate pitch if someone plays the 660 Hz component on its own.

In the first experiment, choose **Triangle** and then **Pulse or square**. Leave the duty cycle at 50%, so the pulse spends half of each cycle high. Look at bar three. It’s taller for the square wave. Both shapes omit the even harmonics in the ideal case.`,
  },
  {
    id: "oscillators",
    label: "Predict the third bar before playing",
    body: `For these ideal waves, take the fundamental amplitude as one. The relationship between harmonics predicts much of what you hear.

| Wave | Which harmonics occur | Third harmonic at 660 Hz |
| --- | --- | ---: |
| Sine | Fundamental alone | 0 |
| Triangle | Odd multiples, falling with the square of the harmonic number | 1/9 |
| Square at 50% duty | Odd multiples, falling with the harmonic number | 1/3 |
| Sawtooth | All positive multiples, falling with the harmonic number | 1/3 |

Set the pulse duty to 30%. The even harmonics can appear because the two halves of the cycle have lost their symmetry. The note keeps its pitch.

A digital oscillator has a limit. At 44,100 samples per second, half the sample rate is 22,050 Hz. Higher components can appear at lower frequencies, an effect called **aliasing**. Vapor Music’s [saw and pulse oscillators](https://github.com/vaportown/vapor-music/blob/v2.9.0/audio/dsp.mjs) smooth the sudden jumps in each cycle to reduce it.`,
  },
  {
    id: "subtractive",
    label: "Remove some of the upper harmonics",
    body: `Select **Lowpass** and press **Play chord**. Lower the cutoff from 950 Hz to 300 Hz and play again. The upper notes lose more of their brightness. This is **subtractive synthesis**. The oscillator provides a set of frequencies and the filter weakens some of them.

The orange line marks the cutoff. The gold curve shows the gain of the filter. The blue marks show the filtered harmonics of a single sawtooth at 146.83 Hz, measured relative to its strongest harmonic. The chord adds two more oscillators. Use the curve to predict which parts of the chord will change.

Raise **Resonance** to emphasize frequencies near the cutoff. **Play filter sweep** moves the cutoff from 160 Hz to 5,120 Hz and back. The fixed cutoff control applies to **Play chord**.`,
    figure: SubtractiveFilterLab,
  },
  {
    id: "envelopes-and-fm",
    label: "Use a second oscillator to change the tone",
    body: `Select **1:2 Electric piano** and play the tone. Then try **1:2.76 Bronze bell**. The first has a regular spacing between strong frequencies. In the second, some peaks fall between the harmonics of A3.

The lab uses phase modulation, a way to produce the spectra associated with [FM synthesis](https://www.sfu.ca/~truax/fmtut.html). One sine wave changes where the other is in its cycle. With a steady modulation depth, new frequencies appear on either side of the carrier, spaced by multiples of the modulator frequency.

For the bell, the 220 Hz carrier has a modulator at 220 × 2.76 = 607.2 Hz. The first pair appears near 387.2 and 827.2 Hz. The lower frequency is the absolute difference. The upper is the sum. The middle plot measures the first 93 milliseconds, so the peaks cover a small range.

Set **Index β** to zero. With the second oscillator’s influence gone, changing the ratio should have no effect on the sound. Bring the index back up, then shorten **Decay**. The note gets quieter and loses brightness sooner. The amplitude envelope shows how the note rises during attack, decays toward a sustain level, and fades after release.`,
    figure: FmAndEnvelopeLab,
  },
  {
    id: "dsp-code",
    label: "Measure a note with JavaScript",
    body: `With Node.js 20 or later and [Vapor Music installed](https://github.com/vaportown/vapor-music/tree/v2.9.0#install), save this as \`partials.mjs\` and run \`node partials.mjs\`. It generates a sawtooth, measures the third harmonic, and repeats the measurement after filtering.

\`\`\`js
import { sawWave, svf } from "vapor-music/dsp";
import { harmonics } from "vapor-music/analyze";

const rate = 44100;
const step = 220 / rate;
const dry = Float32Array.from({ length: rate }, (_, i) =>
  sawWave(i * step % 1, step));
const filter = svf(rate);
filter.set(300, 0);
const wet = dry.map(sample => filter.run(sample));

for (const wave of [dry, wet]) {
  const { partials } = harmonics(wave, rate, 220, { startSec: 0.2 });
  console.log(partials[2].hz, partials[2].amplitude.toFixed(2));
}
\`\`\`

With Vapor Music 2.9.0, both readings are at 660 Hz. The measured amplitude falls from 0.36 to 0.09 relative to the strongest harmonic. The estimate uses a short window of samples, which helps explain the difference from the ideal 1/3. To hear why cutoff matters, raise it to 3,000 Hz and compare the two numbers again.`,
  },
  {
    id: "recap",
    label: "Follow the filter through a score",
    body: `Select **Dorian Synthwave** and press **Synthesize and play**. In the last part of the score, \`pad.lp:600~5200\` opens a lowpass filter on the sustained pad. Listen for the upper frequencies appearing as the chords repeat.

The spectrogram shows time from left to right and frequency from bottom to top. It includes the drums and other instruments too. For a closer comparison, [edit a four-bar score](/blog/music-sequencer-in-a-url) and change one part. The [Web Audio article](/blog/web-audio-sequencer) follows those notes into the buffers that play them.`,
    figure: VaporMusicScoreLab,
  },
]);
