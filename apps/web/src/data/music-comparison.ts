// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ComparisonContent } from "./compare-page";

export const MUSIC_COMPARISON = {
  reviewedAt: "2026-12-17",
  summary: "Use Vapor Music to compare takes in a desktop editor or put an arrangement in your own app. Try Strudel to perform by rewriting patterns in a browser. Use Sonic Pi for live loops on your computer. If you prefer to draw notes on a grid and send a link, try BeepBox.",
  table: {
    title: "How would you change the next bar?",
    columns: ["What you edit", "What to pass to a collaborator", "Choose it for"],
    rows: [
      ["Vapor Music", "/music", "Named parts, patterns, and scenes in a score", "A score URL that opens the player", "Comparing takes over the same bars and embedding the arrangement in a page"],
      ["Strudel", "https://strudel.cc/workshop/first-sounds/", "Patterns in the browser editor", "The program and any samples it uses", "Transforming patterns during a performance"],
      ["Sonic Pi", "https://sonic-pi.net/tutorial.html", "Code and live loops", "The code, external samples, and playback instructions", "Performing layered loops in a local coding environment"],
      ["BeepBox", "https://www.beepbox.co/", "Notes and patterns on a grid", "A URL containing the song", "Drawing each note and arranging patterns by sight"],
      ["Tone.js", "https://tonejs.github.io/", "JavaScript for synthesis and scheduling", "An application or source files", "Building a custom instrument or transport in a browser"],
      ["Ableton Learning Music", "https://learningmusic.ableton.com/", "Notes in a guided exercise", "A lesson to try", "Learning beats or harmony before choosing a language"],
    ],
  },
  sections: [
    {
      id: "embed-the-same-four-bars",
      heading: "Put four bars on a page",
      paragraphs: [
        "Try Courtyard in both players. Let the bass repeat and change the melody in bar three. Both examples play four bars in eight seconds and both can render a WAV. The choice for an app developer is what someone on the page should be able to change.",
        "Give a listener a button that plays a different take with Vapor Music. The page can send a score, a bar number, and the revision the edit belongs to. It can also send the score to the command line to render each part separately.",
        "Give a performer a pattern to rewrite with Strudel’s editor component. The next cycle can distribute a different number of notes across the same span of time. Both projects also offer an iframe for a page that only needs playback.",
      ],
      references: [
        ["Play Courtyard and change bar three", "/music/docs#strudel"],
        ["Embed a Vapor Music player", "/music/docs#embed"],
        ["Embed the Strudel editor", "https://strudel.cc/technical-manual/project-start/"],
        ["Divide a cycle in Strudel", "https://strudel.cc/learn/mini-notation/"],
      ],
    },
    {
      id: "where-strudel-and-sonic-pi-win",
      heading: "Listen for the downbeat of bar four",
      paragraphs: [
        "Play First Light at 118 beats per minute. Count four groups of four beats from the first kick. Open the faster version and count again. Both versions have the same 146 note events. The four bars last about 8.14 seconds at 118 and 7.50 at 128.",
        "To try the same exercise in another instrument, use its clock or tempo control and leave the note pattern alone. A pattern system can also fit twice as many notes into the same span. Listen for the difference between those edits.",
      ],
      references: [
        ["Play First Light at 118 BPM", "/music/v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs"],
        ["Play First Light at 128 BPM", "/music/v19.First-Light/tempo=128/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs"],
      ],
    },
    {
      id: "where-vapor-music-wins",
      heading: "Send one edit to someone else",
      paragraphs: [
        "In Vapor Music, choose Edit score and find the drum pattern. Change ~house to ~deep and keep the tempo at 118. The number of drum events rises from 88 to 108 while the bass and keyboard parts keep their counts. Choose Play this, then Share. Open the copied link in a fresh tab to check the handoff.",
        "BeepBox is a close alternative for that last step. Try it when the person receiving the link wants to move a single note by dragging. For a performance in which a pattern keeps evolving, sending the Strudel or Sonic Pi program may preserve more of the musician’s intent.",
      ],
      references: [
        ["Hear First Light with the other drum pattern", "/music/v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~deep;bass:~pump;keys:~stabs"],
      ],
    },
  ],
  faqs: [
    {
      question: "Does a score URL contain a recording?",
      answer: "No. The player interprets the score and synthesizes audio. Send a recording if the exact take, effects, or sound of another instrument matters.",
    },
    {
      question: "When should I build this in Tone.js?",
      answer: "Use Tone.js when your app schedules individual events or defines the instrument. For example, a game might trigger a synth when a ball hits a wall. Vapor Music lets you use your own controls to play and edit a written score.",
    },
  ],
  related: [
    ["Browse the Vapor Music library", "/music#listen"],
    ["Read the Tone.js synthesis examples", "https://tonejs.github.io/"],
    ["Read a score URL", "/blog/music-sequencer-in-a-url"],
    ["See how the sequencer keeps time", "/blog/web-audio-sequencer"],
  ],
} as const satisfies ComparisonContent;
