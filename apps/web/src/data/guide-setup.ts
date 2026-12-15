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
} satisfies Record<string, SetupPrompt>;

export const { cumulus, vlint, spec } = guides;

export function fenced(input: string, lang = "sh") {
  return ["```" + lang, input, "```", ""];
}

export function agentMarkdown(prompt: string) {
  return ["## Ask your agent", "", ...fenced(prompt, "text")];
}

export function setupMarkdown(guide: typeof cumulus | typeof vlint) {
  return [
    "## Start", "", guide.requirements, "", ...fenced(guide.command),
    guide.expectation, "", ...fenced(guide.output, "text"), guide.result, "",
  ];
}
