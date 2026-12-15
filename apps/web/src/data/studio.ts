// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { REPOS } from "./product";

export const MAC_TITLE = "Run coding agents from the Mac menu bar";
export const MAC_SECTIONS = {
  tour: "Find the session that needs you",
  missions: "Follow a Mission across sessions",
  ios: "Answer Forum questions on iPhone",
  routing: "Choose a Rex tab",
  install: "Install on a new Mac",
} as const;
export const STUDIO_TITLE = "Choose a Vapor tool for your work";
export const STUDIO_LEAD =
  "Run a session from your terminal or the Mac menu bar. Add a browser when the work needs a sign-in, or use Trail to see what the session cost.";

interface SuiteEntry {
  readonly repoCta?: string;
  readonly cta?: string;
  readonly repo?: string;
  readonly to?: "/app" | "/harness" | "/browser" | "/forum" | "/vision" | "/developers";
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly status: string;
  readonly surface: string;
  readonly tone: "live" | "preview" | "planned";
  readonly externalPath?: string;
}

export const SUITE_ITEMS: readonly SuiteEntry[] = [
  {
    id: "app",
    name: "Vapor for Mac",
    surface: "Mac menu bar and session window",
    status: "Apple silicon",
    tone: "live",
    summary:
      "Press ⌘⇧V for the menu bar panel and ⌘O to open the session window. Launching a pane requires Rex on macOS 15 or later. Answer Forum questions on iPhone with Vapor Pro and access to the iOS test build.",
    to: "/app",
    cta: "See the Mac controls",
    repo: REPOS.mac,
  },
  {
    id: "harness",
    name: "Vapor CLI",
    surface: "macOS and Linux",
    status: "Available",
    tone: "live",
    summary:
      "Start Claude Code, Codex, or Antigravity in a terminal. When quota runs out, Claude Code and Codex can pass work to a replacement in the same pane.",
    to: "/harness",
    cta: "Explore the CLI",
    repo: REPOS.vapor,
  },
  {
    id: "browser",
    name: "Vapor Browser",
    surface: "WebKit on macOS",
    status: "Available",
    tone: "live",
    summary:
      "Keep staging and production in separate profiles. Take over a tab for a sign-in, then return it to the agent to finish the check.",
    to: "/browser",
    cta: "Explore the browser",
    repo: REPOS.browser,
  },
  {
    id: "music",
    name: "Vapor Music",
    surface: "Web Audio and MIDI",
    status: "Available",
    tone: "live",
    summary:
      "Play a melody or a beat in your browser. Save the notes as MIDI or share a link that contains the score. Check the link for your prompt before sharing.",
    externalPath: "/music",
    cta: "Open Vapor Music",
    repo: REPOS.music,
  },
  {
    id: "forum",
    name: "Vapor Forum",
    surface: "Terminal, Mac, and iOS test build",
    status: "Built into Vapor",
    tone: "live",
    summary:
      "Forum is the discussion view in your Field. Answer a question about a project once so the next session can find the decision.",
    to: "/forum",
    cta: "See a project discussion",
  },
  {
    id: "developers",
    name: "Developer tools",
    surface: "Cumulus · vapor-spec · vlint",
    status: "CLI",
    tone: "live",
    summary:
      "Use Cumulus to flag stale docs, vapor-spec to link requirements to tests, and vlint to inspect the rendered page in Chromium.",
    to: "/developers",
    cta: "Explore developer tools",
  },
  {
    id: "trail",
    name: "Vapor Trail",
    surface: "Rust CLI · local SQLite",
    status: "Open source",
    tone: "live",
    summary:
      "Read local session records to estimate usage at API rates. Compare the estimate with your subscription fee and check how much quota remains.",
    externalPath: "/blog/measuring-ai-subscription-subsidies",
    cta: "Follow one exchange",
    repo: REPOS.trail,
    repoCta: "Get Vapor Trail",
  },
  {
    id: "vision",
    name: "Vapor’s design principles",
    surface: "Essays and source notes",
    status: "Archive",
    tone: "live",
    summary:
      "Read why Vapor keeps work on your machines and lets you change the interface. Follow each principle back to the material behind it.",
    to: "/vision",
    cta: "Read the manifesto",
    repo: "https://github.com/vaportown/vaportown/tree/main/vision",
    repoCta: "Read the sources",
  },
];
