// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SPACE_LIMITS, type SpaceAuthority, type SpaceCommand, type SpaceError } from "@vaportown/contracts";

// spec[impl shared-space.membership]
// spec[impl shared-space.access]
// The store supplies one snapshot and commits a new mutation only against that version.
// A lost acknowledgement has a separate check against the original membership.
export function spaceRefusal(
  command: SpaceCommand,
  state: SpaceAuthority | null,
  nowMs: number,
): SpaceError | null {
  if (command.action === "create") return null;
  if (!state) return "unavailable";

  if (command.action === "accept" || command.action === "decline") {
    if (state.archived || !state.hasInvitation || state.me) return "unavailable";
    return command.action === "accept" && state.members >= SPACE_LIMITS.members ? "limit" : null;
  }

  if (!state.me || command.generation !== state.generation) return "unavailable";
  if (state.archived && command.action !== "leave") return "unavailable";
  if (command.audience !== state.audience || command.reviewedAtMs > nowMs
    || nowMs - command.reviewedAtMs >= SPACE_LIMITS.reviewMs) return "stale";

  switch (command.action) {
    case "invite":
      if (!state.owner) return "unavailable";
      if (state.hasInvitation) return "stale";
      return state.invites >= SPACE_LIMITS.invites ? "limit" : null;
    case "revoke":
      return state.owner && state.hasInvitation ? null : "unavailable";
    case "remove":
    case "transfer":
      if (!state.owner || !state.hasTarget || command.memberId === state.me) return "unavailable";
      return command.action === "transfer" && state.transferTo ? "stale" : null;
    case "acceptTransfer":
      return state.transferTo === state.me ? null : "unavailable";
    case "cancelTransfer":
      return state.transferTo && (state.owner || state.me === state.transferTo) ? null : "unavailable";
    case "archive":
      return state.owner ? null : "unavailable";
    case "leave":
      return !state.owner || state.archived ? null : "unavailable";
    case "offer":
      if (state.hasTarget) return "stale";
      return state.offers >= SPACE_LIMITS.offers ? "limit" : null;
    case "add":
      return state.items >= SPACE_LIMITS.items ? "limit" : null;
    case "edit":
    case "delete":
      if (!state.author || (state.me !== state.author && !(command.action === "delete" && state.owner))) {
        return "unavailable";
      }
      return state.revision === command.revision ? null : "stale";
  }
}
