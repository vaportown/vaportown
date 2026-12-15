// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Shared by the interactive tour, the reading view, and the Markdown pages.
export const TOUR = {
  title: "Follow a session",
  prompt: "Check the setup guide for broken links.",
  // claim[mac.dispatch]
  dispatch: "Send a prompt from the desktop window or the menu bar. Starting a local session from the app requires Rex on macOS 15 or later.",
  // claim[mac.navigation]
  sessions: "Look for “Reading files” in the grid or menu bar. The latest turn says “Found two broken links.” Open a session to see which pages moved.",
  // claim[cli.commands]
  terminal: "Run Vapor to see your sessions. Press 2 to see which subscriptions are ready.",
  // claim[cli.rotation]
  rotation: "When Claude Code or Codex hits a limit, Vapor can continue the work on another available subscription in the same pane.",
  // claim[cli.continuation]
  retry: "After a temporary API error, Vapor can ask the agent to continue. The first wait is 15 seconds. Typing cancels the retry.",
  // claim[ios.access]
  phone: "Answer a project question in Forum from a paired iPhone. You’ll need Vapor Pro, the iOS test build, and a connected computer.",
} as const;
