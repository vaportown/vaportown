// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SPACE_LIMITS, type SpaceAuthority, type SpaceCommand, type SpaceError } from "@vaportown/contracts";

function unauthorized(command: SpaceCommand, state: SpaceAuthority): boolean {
  switch (command.action) {
    case "invite":
    case "archive":
      return !state.owner;
    case "revoke":
      return !state.owner || !state.hasInvitation;
    case "remove":
    case "transfer":
      return !state.owner || !state.hasTarget || command.memberId === state.me;
    case "acceptTransfer":
      return state.transferTo !== state.me;
    case "cancelTransfer":
      return !state.transferTo || (!state.owner && state.me !== state.transferTo);
    case "leave":
      return state.owner && !state.archived;
    case "edit":
    case "delete":
      return !state.author || (state.me !== state.author && !(command.action === "delete" && state.owner));
    default:
      return false;
  }
}

// spec[impl shared-space.membership]
// spec[impl shared-space.access]
// spec[impl vapor-pro.hosted.required+2]
// The store supplies one snapshot and commits a new mutation only against that version.
// A lost acknowledgement has a separate check against the original membership.
export function spaceRefusal(
  command: SpaceCommand,
  state: SpaceAuthority | null,
  nowMs: number,
): SpaceError | null {
  if (command.action === "create") {
    if (!state) return "unavailable";
    return state.callerEntitled ? null : "subscription";
  }
  if (!state) return "unavailable";

  if (command.action === "accept" || command.action === "decline") {
    if (state.archived || !state.hasInvitation || state.me) return "unavailable";
    if (command.action === "decline") return null;
    if (!state.hostEntitled) return "frozen";
    return state.members >= SPACE_LIMITS.members ? "limit" : null;
  }

  if (!state.me || command.generation !== state.generation) return "unavailable";
  if (state.archived && command.action !== "leave") return "unavailable";
  if (unauthorized(command, state)) return "unavailable";

  if (command.action !== "leave") {
    if (command.action === "acceptTransfer" && !state.callerEntitled) return "subscription";
    if (!state.hostEntitled) return state.owner ? "subscription" : "frozen";
  }

  if (command.audience !== state.audience || command.reviewedAtMs > nowMs
    || nowMs - command.reviewedAtMs >= SPACE_LIMITS.reviewMs) return "stale";

  switch (command.action) {
    case "invite":
      if (state.hasInvitation) return "stale";
      return state.invites >= SPACE_LIMITS.invites ? "limit" : null;
    case "transfer":
      return state.transferTo ? "stale" : null;
    case "offer":
      if (state.hasTarget) return "stale";
      return state.offers >= SPACE_LIMITS.offers ? "limit" : null;
    case "add":
      return state.items >= SPACE_LIMITS.items ? "limit" : null;
    case "edit":
    case "delete":
      return state.revision === command.revision ? null : "stale";
    default:
      return null;
  }
}
