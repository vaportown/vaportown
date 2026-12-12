// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { SCORE_ARTICLE } from "./manifest";

const opening = `[Play First Light at 118 beats per minute](https://vapor.town/music/v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs). Then [play the same four bars at 128](https://vapor.town/music/v19.First-Light/tempo=128/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs). Press Play in each tab in turn. Listen for the bass between the kicks and the short piano chords above it.

Only one number changed in the address. The faster version finishes about six tenths of a second sooner. Both contain 146 notes. The browser can play either version because the link carries instructions for a music sequencer.`;

export const POST_SCORE = essay(SCORE_ARTICLE, opening, [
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

Follow the piano. The name \`keys\` connects the electric piano sound to the pattern \`~stabs\`. The pattern tells the sequencer when to strike a chord. The chord list tells it which notes to choose. A composer can change the harmony without writing out the rhythm again.`,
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
