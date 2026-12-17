// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { SCORE_ARTICLE } from "./manifest";

const opening = `[Play First Light at 118 beats per minute](https://vapor.town/music/v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs). Then [play the same four bars at 128](https://vapor.town/music/v19.First-Light/tempo=128/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs). Press Play in each tab in turn. Listen for the bass between the kicks and the short piano chords above it.

Only one number changed in the address. The faster version reaches the end of the fourth bar about six tenths of a second sooner. Both contain 146 note events, including drum hits. The browser can play either version because the link carries instructions for a music sequencer.`;

export const POST_SCORE = essay(SCORE_ARTICLE, "2026-12-13", opening, [
  {
    id: "score",
    label: "Read the link as a score",
    body: `Everything after \`/music/\` is score text. Here’s the first link split at the slashes for reading.

\`\`\`text
v19.First-Light
tempo=118
key=Am
drums:k909
bass:sub
keys:epiano
A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs
\`\`\`

The first line identifies the notation and names the piece. The next two set the tempo and key. Three more lines give the parts their sounds. The last line describes what those parts play together in a section called A.

Each of the four chord symbols lasts one bar. Am9 is an A minor chord with a seventh and ninth. Listen to the piano. The name \`keys\` connects the electric piano sound to the pattern \`~stabs\`. The pattern tells the sequencer when to strike a chord. The chord list tells it which notes to choose. A composer can change the harmony without writing out the rhythm again.`,
  },
  {
    id: "edit",
    label: "Make one change you can hear",
    body: `[Play this version with a different drum pattern](https://vapor.town/music/v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~deep;bass:~pump;keys:~stabs). The only edit is \`~house\` becoming \`~deep\`. Compare the drum accents against the piano. To try your own edit, open the original, change the last chord from G to Am, and play the last bar into the first.

For a timing experiment, count four beats in each of the four bars. At 118 beats per minute, those 16 beats take 16 × 60 ÷ 118, or about 8.14 seconds. At 128 they take 7.5 seconds. You can check that calculation against the sequencer’s output.

With Node.js 20 or later and the [Vapor Music package](https://github.com/vaportown/vapor-music/tree/v2.9.0#install) installed in your project, run the following in the project directory. Keep the quotes around the address so the shell passes the whole score to the program.

\`\`\`sh
./node_modules/.bin/vapor-music check "https://vapor.town/music/v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs"
\`\`\`

\`\`\`text
First Light: 8.1 s, 146 notes, 118 bpm
form:  A(4)
parts: drums=k909 bass=sub keys=epiano
\`\`\``,
  },
  {
    id: "events",
    label: "Count what changed in the performance",
    body: `There are four chord symbols, yet the piano plays 42 notes. A chord can sound several pitches together, and the rhythm can repeat that chord within a bar. The count also includes each kick and hi-hat separately.

With the same package installed, save this as \`parts.mjs\` and run \`node parts.mjs\`. Parsing reads the symbols. Performing the score expands them into timed events, before any samples are made.

\`\`\`js
import { parseTrack, perform } from "vapor-music/track";

const score = "v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs";
for (const pattern of ["~house", "~deep"]) {
  const take = perform(parseTrack(score.replace("~house", pattern)));
  const counts = take.parts.map((part, i) => [
    part.id, take.events.filter(event => event.part === i).length
  ]);
  console.log(pattern, take.seconds.toFixed(2), Object.fromEntries(counts));
}
\`\`\`

| Drum pattern | Seconds in the score | Drum hits | Bass notes | Piano notes |
| --- | ---: | ---: | ---: | ---: |
| ~house | 8.14 | 88 | 16 | 42 |
| ~deep | 8.14 | 108 | 16 | 42 |

Changing the pattern added 20 drum hits without adding a beat. Raising the tempo changed how long each beat lasted and left all three counts alone.

To see which pitches went into the opening chord, inspect the first four events for the piano. The MIDI note numbers are 60, 64, 71, and 67. Put them in pitch order and you get C, E, G, and B. The bass supplies the A a little later. The two parts together spell Am9.`,
  },
  {
    id: "compose",
    label: "Keep a performance you can edit",
    body: `You can also ask a generator to write the score. Run this command twice with the same package version and seed.

\`\`\`sh
./node_modules/.bin/vapor-music new --style hyperpop --seed 9
\`\`\`

The seed makes the experiment repeatable. Send the resulting link to someone who wants to change the music. They can keep a section they like, change an instrument, or extend the form using the [score guide](/music/docs). Anyone who receives that URL can read the score.

A recording captures one performance. The link lets the next musician change the instructions before hearing them. To follow those instructions all the way to the speakers, see [how the player schedules Web Audio](/blog/web-audio-sequencer).`,
  },
]);
