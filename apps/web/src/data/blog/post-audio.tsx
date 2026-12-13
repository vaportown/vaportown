// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { AUDIO_ARTICLE } from "./manifest";

const opening = `At 120 beats per minute, a sixteenth note lasts 125 milliseconds. If a browser tab spends 150 milliseconds drawing a complex frame, a drum machine that waits for the next frame to start a note can play it late.

[Play a four-bar score](https://vapor.town/music/v19.First-Light/tempo=120/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs) and watch the roll. Vapor Music prepares sound ahead of the playhead. The roll reads the playback position when the browser can draw again.`;

export const POST_AUDIO = essay(AUDIO_ARTICLE, "2026-12-13", opening, [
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

Each channel holds one sample per time step. Divide the length of **one** channel by the sample rate to get seconds. Adding the two lengths would double the duration because the channels play together.

Run the example a second time with this line at the end.

\`\`\`js
console.log(left.subarray(8 * rate).some(sample => Math.abs(sample) > 0.001));
\`\`\`

It prints \`true\`. At least one sample after the end of bar four exceeds that threshold. If you’re looping the phrase, the next downbeat belongs at eight seconds. Waiting for the file to end would delay the next downbeat by four seconds. At 120 beats per minute in 4/4, that’s two bars while the sounds decay.`,
  },
  {
    id: "schedule",
    label: "Put each buffer on the audio clock",
    body: `In the browser, a [worker](https://github.com/vaportown/vapor-music/blob/v2.9.0/audio/worker.mjs) renders slices ahead of playback. The main thread copies each pair of channels into an audio buffer. It creates a source for that buffer and tells Web Audio when to start it.

The main thread can send that instruction [ahead of playback](https://web.dev/articles/audio-scheduling). What matters is the start time on the [audio context’s clock](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/currentTime). Suppose the listener seeks to second 12 in a longer piece. Playback resumes when the audio clock reads 30 seconds. Where should the slice at second 14 go?

\`\`\`text
audio start = 30 + (14 - 12) = 32 seconds
\`\`\`

The [player](https://github.com/vaportown/vapor-music/blob/v2.9.0/audio/play.mjs) can schedule that slice with [start()](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/start) before the clock reaches 32. A delayed drawing callback won’t move a start time that Web Audio already has.`,
  },
  {
    id: "late",
    label: "Handle a slice that arrives late",
    body: `The [scheduler in Vapor Music 2.9.0](https://github.com/vaportown/vapor-music/blob/v2.9.0/audio/play.mjs#L92-L105) gives a slice a little time to start. During ordinary playback, it looks for at least 10 milliseconds of lead time. If there’s less, it sets the start 30 milliseconds ahead of the audio clock and moves the origin by the same delay.

| Clock when the buffer is ready | Original target | Scheduled start | Shift for following slices |
| --- | ---: | ---: | ---: |
| 31.950 s | 32.000 s | 32.000 s | 0 ms |
| 31.995 s | 32.000 s | 32.025 s | 25 ms |
| 32.020 s | 32.000 s | 32.050 s | 50 ms |

These are three separate runs of the seeking example. The middle buffer arrives before its deadline, yet the player reschedules it. A log that counts only buffers arriving after the target would miss this case. An explicitly timed start uses a separate rule when two decks play together.

That choice preserves the attack of the next note. The listener may hear a gap. Skipping into the buffer to catch up would keep the original schedule at the cost of losing some sound, possibly the strike of a drum.

The playhead uses the adjusted origin too. When you debug a timing problem, compare the scheduled start with the audio clock as the buffer arrives. If the buffer was ready in time and only the picture jumped, look at the drawing work. If it arrived late, measure how long the worker spent rendering the preceding slice.

To hear how much the first few milliseconds of a note matter, try changing the attack in the [interactive synthesis guide](/blog/electronic-music-synthesis).`,
  },
]);
