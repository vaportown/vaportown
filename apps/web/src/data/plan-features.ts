// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The pricing page, its reading view, and the Markdown download share these claims.
// claim[relay.pairing]
export const PAIRING_ACCESS = "Each paired device gets its own Vapor token. Your coding agents use the provider sign-ins on the host.";

export const CLI_TERMS = "The Vapor CLI is available under FSL-1.1-MIT.";
export const TRIAL_SUMMARY = "Eligible first-time subscribers get a 30-day free trial. Checkout asks for a payment method and charges the selected price after 30 days unless you cancel.";

export const FREE_FEATURES = [
  "Pool Claude Code, Codex, and Antigravity subscriptions.",
  "Local Missions with a standing brief can run on a schedule. Set a daily fuel allowance for each one.",
  "When Claude Code or Codex hits a usage limit, Vapor can try another subscription in the same pane.",
  "At a Codex limit, Vapor can use a banked reset. On Mac, you can request an eligible Claude reset through Vapor Browser.",
  "Press ⌘⇧V to open Vapor for Mac, or use the Vapor CLI on macOS or Linux.",
  "Review local usage with the bundled Vapor Trail companion (MIT).",
  "Run Vapor Browser with CLI and MCP tools to inspect a page or replay a workflow.",
  "Run vapor plugin reload to pick up local plugin changes.",
] as const;

export const PRO_FEATURES = [
  {
    title: "Cloud Relay",
    detail: "Connect Macs and Linux hosts over outbound HTTPS without opening inbound ports.",
  },
  {
    title: "Workspace sync",
    detail: "Paired devices can sync supported workspace records through Vapor Pro.",
  },
  {
    title: "Sessions on iPhone",
    detail: "The iOS companion is in testing. If you have access, pair it with a host to check quota or start a session.",
  },
  {
    title: "Project Forum",
    detail: "Read and answer a project’s Forum questions on a paired iPhone.",
  },
  {
    title: "Provider credentials",
    detail: PAIRING_ACCESS + " Cloud Relay carries the workspace data you open or send.",
  },
] as const;
