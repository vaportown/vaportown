// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The pricing page, its reading view, and the Markdown download share these claims.
// claim[relay.pairing]
export const PAIRING_ACCESS = "Each paired device gets its own Vapor token. Your coding agents use the provider sign-ins on the host.";

export const CLI_TERMS = "The Vapor CLI is available under FSL-1.1-MIT.";
export const TRIAL_SUMMARY = "Eligible first-time subscribers get a 30-day free trial. Checkout asks for a payment method and charges the selected price after 30 days unless you cancel.";

export const PRICING = {
  provider: "You pay your AI provider separately on either plan.",
  local: "Run coding agents locally on Mac or Linux.",
  remote: "Check a session or answer a question from a paired device while your computer stays online.",
  hosting: "Your subscription helps cover the cost of hosting Cloud Relay and syncing supported project records across devices.",
  guide: "How Cloud Relay works",
} as const;

export const FREE_FEATURES = [
  "Run Claude Code, Codex, or Antigravity from the Mac app or CLI.",
  "At a Claude Code or Codex limit, switch subscriptions in the same pane.",
  "Let Vapor ask an agent to continue after a temporary error.",
  "Check your usage with Vapor Trail.",
  "Give your agents a separate browser on Mac.",
] as const;

export const PRO_FEATURES = [
  {
    title: "Cloud Relay",
    detail: "Connect your Macs and Linux computers.",
  },
  {
    title: "Workspace sync",
    detail: "Share supported project records across paired devices.",
  },
  {
    title: "Sessions on iPhone",
    detail: "With the iOS test build, start a session or answer a project question in Forum.",
  },
  {
    title: "Sign-ins",
    detail: PAIRING_ACCESS + " Cloud Relay carries the workspace data you open or send.",
  },
] as const;
