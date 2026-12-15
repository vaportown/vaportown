// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The reviewed source is the product README. Regenerate with npm run content:guides.
import type { SetupPrompt } from "@vaportown/contracts";
import guides from "./tool-guides.json";

export const SETUP = {
  vapor: { title: "Ask your agent to install the CLI", ...guides.vapor },
  mac: { title: "Ask your agent to install the Mac app alone", ...guides.mac },
  browser: { title: "Ask your agent to install Browser and keep your settings", ...guides.browser },
  trail: { title: "Ask your agent to try Trail with an empty database", ...guides.trail },
  music: { title: "Ask your agent to check First Light", ...guides.music },
  skills: { title: "Ask your agent to set up one project skill", ...guides.skills },
} satisfies Record<string, SetupPrompt>;

export const { cumulus, vlint, spec } = guides;

// The hero links, command sections, and Markdown use the same order and destinations.
export const VLINT_SETUP = [
  {
    id: "setting-up",
    link: "Use Bun",
    heading: "Run the receipt with Bun",
    body: vlint.bunRequirements,
    caption: "Bun",
    command: vlint.bun,
  },
  {
    id: "check-a-page-in-your-app",
    link: "Check your app",
    heading: "Check your own app",
    body: [vlint.reuse, vlint.local].join("\n\n"),
    caption: "Local app",
    command: vlint.app,
  },
] as const;

export function fenced(input: string, lang = "sh") {
  return ["```" + lang, input, "```", ""];
}

export function agentMarkdown(prompt: string) {
  return ["## Ask your agent", "", ...fenced(prompt, "text")];
}

export const GUIDE_START = "Start";

export function setupMarkdown(guide: typeof cumulus | typeof vlint, resultHeading?: string) {
  return [
    "## " + GUIDE_START, "", guide.requirements, "", ...fenced(guide.command),
    ...(resultHeading ? ["### " + resultHeading, ""] : []),
    guide.expectation, "", ...fenced(guide.output, "text"), guide.result, "",
  ];
}
