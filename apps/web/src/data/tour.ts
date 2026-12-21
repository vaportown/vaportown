// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Shared by the interactive tour, the reading view, and the Markdown pages.
export const TOUR = {
  title: "Follow a session",
  prompt: "Fix the checkout button on mobile.",
  // claim[mac.dispatch]
  dispatch: "Send a prompt from the desktop or the menu bar. Starting a local session from the app requires Rex on macOS 15 or later.",
  // claim[mac.navigation]
  sessions: "Look for “Reading files” in the grid or menu bar. Open a session to see the latest update, “Opening checkout on iPhone.”",
  // claim[mac.meters]
  usage: "See what’s left on each subscription and when each limit resets.",
  // claim[cli.commands]
  terminal: "See your sessions with Kitty graphics in a supported terminal. Press 2 to see which subscriptions are ready.",
  // claim[cli.rotation]
  rotation: "At a supported usage limit, Vapor can continue the work on another available subscription in the same pane.",
  // claim[cli.continuation]
  retry: "After a temporary API error, Vapor can ask the agent to continue. The first wait is 15 seconds. Typing cancels the retry.",
  // claim[ios.access]
  phone: "Check progress and usage on your paired iPhone. You’ll need Vapor Pro, the iOS test build, and a connected computer.",
  // claim[cli.forum]
  answer: "Choose Answer in Mission to reply to a Mission question. You can save your reply as a project decision.",
  // claim[ios.access,relay.alerts]
  browserPhone: "The tab stays on your Mac. Session alerts on iPhone require Vapor Pro. Pair the iOS test build with your Mac and allow notifications.",
  // claim[browser.phone]
  sharedTab: "Tap or scroll in one Mac tab from your iPhone. You’ll need Vapor Pro, macOS 26+, and the test build on iOS 26+.",
  // claim[browser.handoff]
  browserDemo: "Try the sample sign-in and two-step verification. Once you see the deployments, choose Return to agent. The tab stays open.",
} as const;

export const TOUR_TIME = { day: "Dec 15", clock: "9:41 AM" } as const;
