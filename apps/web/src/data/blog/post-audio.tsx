// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { AUDIO_ARTICLE } from "./manifest";

const opening = `At 120 beats per minute, a sixteenth note lasts 125 milliseconds. If a browser tab spends 150 milliseconds drawing a complex frame, a drum machine that waits for the next frame to play each note will miss a beat.

[Play a four-bar score](https://vapor.town/music/v19.First-Light/tempo=120/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs) and watch the roll. Vapor Music prepares sound ahead of the playhead. The roll reads the playback position when the browser can draw again.`;

export const POST_AUDIO = essay(AUDIO_ARTICLE, opening, [
  {
    id: "render",
    label: "Turn a score into samples",
    body: `The [score](/blog/music-sequencer-in-a-url) names a piano and gives it a chord progression. The sequencer resolves the chord symbols into pitches and places notes in time. A synthesizer calculates the changing amplitude of each sound. The mixer combines the parts into left and right channels.

You can inspect those channels without opening a browser. With [Vapor Music](https://github.com/vaportown/vapor-music/tree/v2.9.0#install) installed, save this example as \`listen.mjs\` and run \`node listen.mjs\` with Node.js 20 or later.

\`\`\`js
import { render } from "vapor-music";

const score = "v19.First-Light/tempo=120/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs";
const { left, right, rate } = render(score);
console.log(left.length, right.length, rate);
console.log(left.length / rate);
\`\`\`

The example prints 529,200 samples per channel at 44,100 samples per second. That’s 12 seconds for an eight-second score. The [mixer](https://github.com/vaportown/vapor-music/blob/v2.9.0/audio/mixer.mjs) adds four seconds by default so the last sounds can decay.

Each channel holds one sample per time step. Divide the length of **one** channel by the sample rate to get seconds. Adding the two lengths would double the duration because the channels play together.`,
  },
  {
    id: "schedule",
    label: "Put each buffer on the audio clock",
    body: `In the browser, a [worker](https://github.com/vaportown/vapor-music/blob/v2.9.0/audio/worker.mjs) renders slices ahead of playback. The main thread copies each pair of channels into an audio buffer. It creates a source for that buffer and tells Web Audio when to start it.

The important number is the start time on the [audio context’s clock](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/currentTime). Suppose the listener seeks to second 12 in a longer piece. Playback resumes when the audio clock reads 30 seconds. Where should the slice at second 14 go?

\`\`\`text
audio start = 30 + (14 - 12) = 32 seconds
\`\`\`

The [player](https://github.com/vaportown/vapor-music/blob/v2.9.0/audio/play.mjs) can schedule that slice with [start()](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/start) before the clock reaches 32. A delayed drawing callback won’t move a start time that Web Audio already has.`,
  },
  {
    id: "late",
    label: "Handle a slice that arrives late",
    body: `Rendering ahead buys time. If the worker runs out of that time, the next buffer can arrive after its intended start. During ordinary playback the scheduler moves the origin forward and starts the late slice a short distance into the future.

That choice preserves the attack of the next note. The listener may hear a gap. Skipping into the buffer to catch up would keep the original schedule at the cost of losing some sound, possibly the strike of a drum.

The playhead uses the adjusted origin too. When you debug a timing problem, compare the scheduled start with the audio clock as the buffer arrives. If the buffer was ready in time and only the picture jumped, look at the drawing work. If it arrived late, measure how long the worker spent rendering the preceding slice.

To hear how much the first few milliseconds of a note matter, try changing the attack in the [interactive synthesis guide](/blog/electronic-music-synthesis).`,
  },
]);
