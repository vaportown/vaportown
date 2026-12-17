// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { SPACE_LIMITS, type SpaceAuthority, type SpaceCommand } from "@vaportown/contracts";
import { spaceRefusal } from "../src/spaces.ts";

const now = 1_000_000;
const member: SpaceAuthority = {
  version: 2, audience: 2, archived: false, me: "b", label: "B", generation: "g", owner: false,
  transferTo: null, hasTarget: true, hasInvitation: false, author: "a", revision: 1,
  members: 2, invites: 0, items: 1, offers: 0, callerEntitled: false, hostEntitled: true,
};
const base = { code: "b", requestId: "r", spaceId: "s", generation: "g", audience: 2, reviewedAtMs: now };
const post = { title: "An update", date: "", tag: "", url: "", note: "" };

// spec[verify shared-space.access]
it("permits a member's own edit and gives the owner only a separate moderation choice", () => {
  const edit: SpaceCommand = { ...base, action: "edit", itemId: "p", revision: 1, fields: post };
  const remove: SpaceCommand = { ...base, action: "delete", itemId: "p", revision: 1 };
  assert.equal(spaceRefusal(edit, { ...member, author: "b" }, now), null);
  assert.equal(spaceRefusal(edit, { ...member, owner: true }, now), "unavailable");
  assert.equal(spaceRefusal(remove, member, now), "unavailable");
  assert.equal(spaceRefusal(remove, { ...member, owner: true }, now), null);
  assert.equal(spaceRefusal(remove, { ...member, owner: true, revision: 2 }, now), "stale");
  assert.equal(spaceRefusal(edit, { ...member, author: null }, now), "unavailable");
});

it("bounds offers, invitations, and membership without revealing a full space to strangers", () => {
  const invite: SpaceCommand = { ...base, action: "invite", recipient: "c" };
  const accept: SpaceCommand = { ...base, action: "accept", inviteId: "i", label: "C" };
  const offer: SpaceCommand = { ...base, action: "offer", package: "reviewed bytes" };
  const full = { ...member, members: SPACE_LIMITS.members, invites: SPACE_LIMITS.invites, offers: SPACE_LIMITS.offers };
  assert.equal(spaceRefusal(invite, full, now), "unavailable");
  assert.equal(spaceRefusal(invite, { ...full, owner: true }, now), "limit");
  assert.equal(spaceRefusal(accept, { ...full, me: null, hasInvitation: true }, now), "limit");
  assert.equal(spaceRefusal(accept, { ...full, me: null }, now), "unavailable");
  assert.equal(spaceRefusal(offer, { ...full, hasTarget: false }, now), "limit");
  assert.equal(spaceRefusal(offer, null, now), "unavailable");
});

it("lets the owner leave only after transferring responsibility or archiving the space", () => {
  const leave: SpaceCommand = { ...base, action: "leave" };
  assert.equal(spaceRefusal(leave, member, now), null);
  assert.equal(spaceRefusal(leave, { ...member, owner: true }, now), "unavailable");
  assert.equal(spaceRefusal(leave, { ...member, owner: true, archived: true }, now), null);
  const decline: SpaceCommand = { ...base, action: "cancelTransfer" };
  assert.equal(spaceRefusal(decline, { ...member, transferTo: "b" }, now), null);
  assert.equal(spaceRefusal(decline, { ...member, transferTo: "c" }, now), "unavailable");
});

// spec[verify vapor-pro.hosted.required+2]
it("requires Vapor Pro to create or take ownership while letting free invited members post until the host lapses", () => {
  const create: SpaceCommand = { code: "b", requestId: "r", action: "create", name: "Club", label: "B" };
  assert.equal(spaceRefusal(create, null, now), "unavailable");
  assert.equal(spaceRefusal(create, member, now), "subscription");
  assert.equal(spaceRefusal(create, { ...member, callerEntitled: true }, now), null);

  const accept: SpaceCommand = { code: "b", requestId: "r", spaceId: "s", action: "accept", inviteId: "i", label: "B" };
  const declineInvite: SpaceCommand = { code: "b", requestId: "r", spaceId: "s", action: "decline", inviteId: "i" };
  const invited = { ...member, me: null, hasInvitation: true };
  assert.equal(spaceRefusal(accept, invited, now), null);
  assert.equal(spaceRefusal(accept, { ...invited, hostEntitled: false }, now), "frozen");
  assert.equal(spaceRefusal(declineInvite, { ...invited, hostEntitled: false }, now), null);

  const add: SpaceCommand = { ...base, action: "add", fields: post };
  const leave: SpaceCommand = { ...base, action: "leave" };
  const archive: SpaceCommand = { ...base, action: "archive" };
  assert.equal(spaceRefusal(add, member, now), null);
  assert.equal(spaceRefusal(add, { ...member, hostEntitled: false }, now), "frozen");
  assert.equal(spaceRefusal(add, { ...member, owner: true, hostEntitled: false }, now), "subscription");
  assert.equal(spaceRefusal(archive, { ...member, hostEntitled: false }, now), "unavailable");
  assert.equal(spaceRefusal(leave, { ...member, hostEntitled: false }, now), null);

  const take: SpaceCommand = { ...base, action: "acceptTransfer" };
  assert.equal(spaceRefusal(take, { ...member, transferTo: "c" }, now), "unavailable");
  assert.equal(spaceRefusal(take, { ...member, transferTo: "b" }, now), "subscription");
  assert.equal(spaceRefusal(take, { ...member, transferTo: "b", callerEntitled: true, hostEntitled: false }, now), "frozen");
  assert.equal(spaceRefusal(take, { ...member, transferTo: "b", callerEntitled: true }, now), null);
});
