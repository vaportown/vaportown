// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { marked } from "marked";
import { MAC_SHARE_CARD_ALT, type RouteMetaEntry } from "./route-meta";
import { SYSTEM_PATHS, type SystemPath } from "./system-nav";

export const SYSTEM_PAGE_META = {
  "/systems": {
    path: "/systems",
    title: "AI agent workflows for your own computer | Vapor",
    description: "Explore personal AI agent workflows you can run with Vapor. Each work system includes its steps, a diagram, and a way to check the result.",
    ogImage: "/og/vapor-app.png",
    ogVideo: "/og/vapor-app.mp4",
    ogAlt: MAC_SHARE_CARD_ALT,
    markdownHref: "/systems.md",
  },
  "/systems/check-a-guide": {
    path: "/systems/check-a-guide",
    title: "Check a guide after each release with a Vapor mission",
    description: "Run an event-driven AI agent workflow on your project. Check a guide after a release, keep the result, and pause for a human decision.",
    ogImage: "/og/vapor-app.png",
    ogVideo: "/og/vapor-app.mp4",
    ogAlt: MAC_SHARE_CARD_ALT,
    markdownHref: "/systems/check-a-guide.md",
  },
} satisfies Record<SystemPath, RouteMetaEntry>;

// These are the two checked-in documents used by the site, static HTML and Markdown twins.
const hub = `# Work systems

A work system gives your agents a repeatable job. Run it as a mission on your own computer, with your own AI subscriptions. The mission remembers where the work stopped and what should wake it next.

## [Check a guide after each release](/systems/check-a-guide)

Give an agent the first exercise in your guide. A release wakes it to try the instructions. When it needs a decision about the result, it can ask you and wait for your answer.`;

const guide = `# Check a guide after each release

You ship a new version. Can someone following last week's guide still finish the first exercise? Give that question to a mission. It can fix a broken command, ask you whether an example still sounds right, and come back for the next release.

## How it runs

1. Your release script sends a release ID. The same ID can be retried.
2. Vapor starts a pass in the project when its host, subscription and Fuel budget allow.
3. The agent tries the exercise and records what happened. If it needs your judgment, it asks in Forum and saves the question as the next wake. Otherwise it waits for another release.
4. Read the result in Mission detail. Open pass history for measured Fuel and the model evidence available for each pass.`;

const instructions = `## Try it

Run this from the project directory on a computer with Vapor, a running daemon, Rex and an enrolled subscription.

\`\`\`sh
vapor mission create guide \\
  'After a release, try the first exercise. Fix steps you can verify. If a choice needs me, ask in Forum and checkpoint on the question. Otherwise checkpoint on the next release.published event.' \\
  --title 'Check the first exercise' --event release.published \\
  --class routine --daily-fuel 60 --capacity 90 --estimate 30

vapor mission signal guide release.published v1.8.0
vapor mission show guide
vapor mission passes guide
\`\`\`

Use the release ID your project actually shipped. If the check ends at a question, answer it in the project Forum. When you want the mission to take a break, run \`vapor mission pause guide\`.

## Try the recovery case

The macOS arm64 replay for Vapor 0.7.12 uses the published Vapor executables and local stand-ins for Rex and Claude. It exercises a restart, a Forum answer, a repeated event, and a pass whose measured Fuel exceeded its reservation. It runs without a live subscription. [Vapor release](https://github.com/vaportown/vapor/releases/tag/v0.7.12) · [Replay source](https://github.com/vaportown/vapor/blob/35c266f5f6b604c68f6ef58ba058bd35f567330b/scripts/test-mission-lifecycle.py) · [Mission guide](https://github.com/vaportown/vapor/blob/35c266f5f6b604c68f6ef58ba058bd35f567330b/docs/missions.md)`;

const diagramSource = "https://github.com/vaportown/vapor-diagrams/blob/fc2dfebcc6308a9178d0d678798b729f803c483b/examples/systems/release-guide.json";
const diagramAlt = "A release wakes the guide check. Its checkpoint selects one next wake, either another release or the answer to its question.";

export function systemMarkdown(path: SystemPath): string {
  if (path === SYSTEM_PATHS[0]) return hub + "\n";
  return [guide, `![${diagramAlt}](/system-diagrams/release-guide-light.svg)`, `[Text diagram](/system-diagrams/release-guide.txt) · [Diagram source](${diagramSource})`, instructions, ""].join("\n\n");
}

// Only local, versioned copy enters this renderer. Requests select an enumerated path.
export function systemArticleHtml(path: SystemPath): string {
  const html = (markdown: string) => marked.parse(markdown, { async: false });
  if (path === SYSTEM_PATHS[0]) return html(hub);
  return [
    '<a class="system-back" href="/systems" aria-label="Back to work systems"><span aria-hidden="true">‹</span> Back</a>',
    html(guide),
    `<figure><picture><source media="(prefers-color-scheme: dark)" srcset="/system-diagrams/release-guide-dark.svg"><img src="/system-diagrams/release-guide-light.svg" alt="${diagramAlt}"></picture><figcaption><a href="/system-diagrams/release-guide.txt">Text diagram</a> · <a href="${diagramSource}">Diagram source</a></figcaption></figure>`,
    html(instructions),
  ].join("\n");
}
