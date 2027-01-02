// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

// One identity for the CLI cards, comparison charts, and inline names.
export const HARNESS_META = {
  "claude-code": {
    label: "Claude Code",
    binary: "claude",
    mark: "claudecode",
    vendor: "Anthropic",
    shape: "circle",
    token: "var(--accent)",
  },
  codex: {
    label: "Codex",
    binary: "codex",
    mark: "codex",
    vendor: "OpenAI",
    shape: "square",
    token: "var(--ok)",
  },
  antigravity: {
    label: "Antigravity",
    binary: "agy",
    mark: "antigravity",
    vendor: "Google",
    shape: "diamond",
    token: "var(--code-ink-on-light)",
  },
  grok: {
    label: "Grok Build",
    binary: "grok",
    mark: "grok",
    vendor: "xAI",
    shape: "triangle",
    token: "var(--ink)",
  },
} as const;

// Display the OpenCode mark alongside the subscription clients.
// Only subscription clients belong in the rotation and usage controls.
export const OPENCODE_CLIENT = { label: "OpenCode", binary: "opencode", mark: "opencode" } as const;

export type CodingHarnessId = keyof typeof HARNESS_META;
