// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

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
} as const;

// Display the OpenCode mark alongside the three subscription clients.
// Only subscription clients belong in the rotation and usage controls.
export const OPENCODE_CLIENT = { label: "OpenCode", binary: "opencode", mark: "opencode" } as const;

export type CodingHarnessId = keyof typeof HARNESS_META;
