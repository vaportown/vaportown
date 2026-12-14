// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { SPACE_LIMITS as limits, appReleasePayload, decodeAppRelease, type SpaceReceipt } from "@vaportown/contracts";
import { PAST_DUE_GRACE_MS } from "../../apps/web/src/server/billing-store.ts";
import { handleSpaces } from "../../apps/web/src/server/spaces.ts";
import { sha256Text, verifyAppRelease } from "../../apps/web/src/lib/portable-app.ts";
import { personId, migration, release, sample, spaceFixture, value } from "../support/spaces.ts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

const hidden = { ok: false, error: "unavailable" };
const stale = { ok: false, error: "stale" };
const limited = { ok: false, error: "limit" };

it("replays the additive migration and rolls back an interrupted application without changing sign-ins", () => {
  const { db } = createSqliteD1Shim();
  try {
    db.exec("INSERT INTO users VALUES ('seed','seed@example.test',1,1)");
    const snapshot = () => db.prepare("SELECT * FROM users ORDER BY id").all();
    const before = snapshot();
    db.exec("BEGIN IMMEDIATE");
    db.exec(migration);
    db.exec("ROLLBACK");
    assert.deepEqual(snapshot(), before);
    db.exec(migration);
    db.exec(migration);
    assert.deepEqual(snapshot(), before);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally { db.close(); }
});

// spec[verify shared-space.access]
// spec[verify shared-space.post.preview]
it("rechecks permission and preview time after the final request byte arrives", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  let signedIn = true;
  async function postDuring(change: () => void) {
    const raw = JSON.stringify(await f.change("a", id, { action: "add", fields: sample }));
    const stream = new ReadableStream({
      pull(controller) {
        change();
        controller.enqueue(new TextEncoder().encode(raw));
        controller.close();
      },
    }, { highWaterMark: 0 });
    const init = { headers: { "content-type": "application/json" }, method: "POST", body: stream, duplex: "half" };
    return handleSpaces(new Request("https://spaces.test/api/native/spaces", init),
      f.d1, f.devices.a!, async () => signedIn ? f.clock.now : null);
  }
  assert.equal((await postDuring(() => { f.clock.now += limits.reviewMs; })).status, 409);
  assert.equal((await postDuring(() => { signedIn = false; })).status, 401);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM space_items").get()!.n, 0);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM space_requests").get()!.n, 1);
});

// spec[verify shared-space.membership]
// spec[verify shared-space.access]
it("links, wrong identities, guessed codes, and cancelled or expired invitations cannot open posts", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  await f.write("a", id, { action: "add", fields: sample });
  assert.match(f.codes.a!, /^vps_[a-f0-9]{32}$/);
  assert.equal((await f.index("a")).code, f.codes.a);
  const accept = await f.invite(id, "b");
  const invitation = (await f.index("b")).invites[0]!;
  assert.equal(invitation.id, accept.inviteId);
  assert.equal(invitation.expiresAtMs, f.clock.now + limits.invitationMs);
  assert.equal(JSON.stringify(invitation).includes("Night Ferry"), false);
  assert.equal(JSON.stringify(invitation).includes(f.codes.a!), false);
  for (const response of [
    f.read("b", id), f.read("c", id), f.read("c", crypto.randomUUID()), f.read("a", id, f.codes.c),
    f.call("a", { headers: { "X-Vapor-Space": id } }),
    f.send("a", accept), f.send("c", { ...accept, code: f.codes.c }),
  ]) assert.deepEqual(await value(response, 404), hidden);
  await f.write("a", id, { action: "revoke", inviteId: invitation.id });
  assert.deepEqual(await value(f.send("b", accept), 404), hidden);
  const again = await f.invite(id, "b");
  f.clock.now += limits.invitationMs;
  assert.deepEqual((await f.index("b")).invites, []);
  assert.deepEqual(await value(f.send("b", again), 404), hidden);
  const next = await f.invite(id, "b");
  await value(f.send("b", f.command("b", { action: "decline", spaceId: id, inviteId: next.inviteId })));
  assert.deepEqual(await value(f.send("b", next), 404), hidden);
  await f.write("a", id, { action: "invite", recipient: "vps_" + "f".repeat(32) });
  const accepted = await f.invite(id, "b");
  const receipt = await value<SpaceReceipt>(f.send("b", accepted));
  assert.deepEqual(await value(f.send("b", accepted)), { ...receipt, replay: true });
  assert.deepEqual(await value(f.send("b", { ...accepted, requestId: crypto.randomUUID() }), 404), hidden);
  const own = await f.detail("b", id);
  assert.equal(own.items[0]!.title, sample.title);
  assert.deepEqual(own.invites, []);
  assert.equal(own.me, receipt.id);
  assert.equal(own.role, "member");
  assert.doesNotMatch(JSON.stringify(own), /vps_|example\.test|opaque-personal-signin-/);
  assert.deepEqual(await value(f.send("b", f.command("b", { action: "invite", recipient: f.codes.c }, own)), 404), hidden);
  assert.deepEqual(await value(f.send("b", f.command("b", { action: "remove", memberId: own.members[0]!.id }, own)), 404), hidden);
});

// spec[verify shared-space.separate+2]
// spec[verify shared-space.post.address]
// spec[verify shared-space.post.preview]
it("binds writes to the author, destination, exact contribution, version, and membership at the time of review", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  const sibling = await f.create("a", "Another group");
  const b = await f.join(id, "b");
  await f.join(sibling, "b");
  const siblingInvite = await f.invite(sibling, "c");
  for (const action of [
    { action: "remove", memberId: b.id }, { action: "transfer", memberId: b.id },
  ]) {
    assert.deepEqual(await value(f.send("a", await f.change("a", sibling, action)), 404), hidden);
  }
  const wrongSpace = await f.change("a", id, { action: "revoke", inviteId: siblingInvite.inviteId });
  assert.deepEqual(await value(f.send("a", wrongSpace), 404), hidden);
  assert.deepEqual(await value(f.send("c", { ...siblingInvite, spaceId: id }), 404), hidden);
  assert.equal((await f.index("c")).invites.length, 1);
  const submission = await f.change("b", id, { action: "add", fields: sample });
  const posted = await value<SpaceReceipt>(f.send("b", submission));
  assert.deepEqual(await value(f.send("b", { ...submission, fields: { ...sample, title: "Replaced" } }), 409), stale);
  assert.deepEqual((await f.detail("b", sibling)).items, []);
  const item = (await f.detail("a", id)).items[0]!;
  assert.deepEqual(item, {
    ...sample, id: posted.id, createdAtMs: f.clock.now, updatedAtMs: f.clock.now,
    author: b.id, authorLabel: "B", revision: 1,
  });
  const edit = { action: "edit", fields: { ...sample, note: "A correction" }, revision: 1, itemId: item.id };
  for (const [person, space] of [["a", id], ["b", sibling]] as const) {
    assert.deepEqual(await value(f.send(person, await f.change(person, space, edit)), 404), hidden);
  }
  const deletion = { action: "delete", itemId: item.id, revision: 1 };
  assert.deepEqual(await value(f.send("a", await f.change("a", sibling, deletion)), 404), hidden);
  const before = await f.detail("b", id);
  const old = f.command("b", edit, before);
  f.clock.now += limits.reviewMs;
  assert.deepEqual(await value(f.send("b", old), 409), stale);
  await f.write("b", id, edit);
  assert.deepEqual(await value(f.send("b", await f.change("b", id, edit)), 409), stale);
  assert.deepEqual(await value(f.send("a", await f.change("a", id, deletion)), 409), stale);
  assert.equal((await f.detail("a", id)).items[0]!.revision, 2);
  const pending = await f.change("b", id, { action: "add", fields: sample });
  await f.join(id, "c");
  await f.write("c", id, { action: "leave" });
  assert.deepEqual(await value(f.send("b", pending), 409), stale);
  assert.deepEqual(await value(f.send("b", submission)), { ...posted, replay: true });
  await f.write("a", id, { action: "remove", memberId: b.id });
  assert.deepEqual(await value(f.read("b", id), 404), hidden);
  await f.join(id, "b");
  const rejoined = await f.detail("b", id);
  assert.notEqual(rejoined.me, b.id);
  assert.notEqual(rejoined.generation, before.generation);
  assert.deepEqual(await value(f.send("b", submission), 404), hidden);
  assert.deepEqual(await value(f.send("b", { ...pending, audience: rejoined.audience }), 404), hidden);
  assert.deepEqual(await value(f.send("b", f.command("b", { ...edit, revision: 2 }, rejoined)), 404), hidden);
  await f.write("a", id, { ...deletion, revision: 2 });
  assert.deepEqual((await f.detail("a", id)).items, []);
});

it("requires a new invitation after removal even if one was sent during membership", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  const b = await f.join(id, "b");
  const queued = await f.invite(id, "b");
  await f.write("a", id, { action: "remove", memberId: b.id });
  assert.deepEqual((await f.index("b")).invites, []);
  assert.deepEqual(await value(f.send("b", queued), 404), hidden);
});

it("withholds an owner's invitation receipt after an accepted transfer cancels pending invitations", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  const b = await f.join(id, "b");
  const invite = await f.change("a", id, { action: "invite", recipient: f.codes.c });
  const sent = await value<SpaceReceipt>(f.send("a", invite));
  assert.deepEqual(await value(f.send("a", invite)), { ...sent, replay: true });
  await f.write("a", id, { action: "transfer", memberId: b.id });
  await f.write("b", id, { action: "acceptTransfer" });
  assert.deepEqual((await f.index("c")).invites, []);
  assert.deepEqual(await value(f.send("a", invite), 404), hidden);
});

it("accepts a transfer only from the intended member and preserves posts after the founder deletes their sign-in", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  const b = await f.join(id, "b");
  await f.join(id, "c");
  await f.write("a", id, { action: "add", fields: sample });
  await f.write("b", id, { action: "add", fields: { ...sample, title: "Late Ferry" } });
  assert.deepEqual(await value(f.send("a", await f.change("a", id, { action: "leave" })), 404), hidden);
  await f.write("a", id, { action: "transfer", memberId: b.id });
  const accept = await f.change("b", id, { action: "acceptTransfer" });
  assert.deepEqual(await value(f.send("c", await f.change("c", id, { action: "acceptTransfer" })), 404), hidden);
  await f.write("a", id, { action: "cancelTransfer" });
  await f.write("a", id, { action: "transfer", memberId: b.id });
  assert.deepEqual(await value(f.send("b", accept), 409), stale);
  await f.write("b", id, { action: "acceptTransfer" });
  assert.equal((await f.detail("a", id)).role, "member");
  f.erase("a");
  const members = await f.detail("b", id);
  assert.equal(members.archived, false);
  assert.equal(members.role, "owner");
  assert.equal(members.items.length, 2);
  assert.equal(members.members.length, 2);
  assert.doesNotMatch(JSON.stringify(members), /opaque-personal-signin-|@example\.test/);
  f.erase("b");
  const archive = await f.detail("c", id);
  assert.equal(archive.archived, true);
  assert.equal(archive.items.length, 2);
  assert.deepEqual(await value(f.send("c", f.command("c", { action: "add", fields: sample }, archive)), 404), hidden);
  f.erase("c");
  for (const table of ["shared_spaces", "space_members", "space_invites", "space_items", "space_offers", "space_requests"]) {
    assert.deepEqual(f.db.prepare("SELECT * FROM " + table).all(), []);
  }
  assert.deepEqual(f.db.prepare("PRAGMA foreign_key_check").all(), []);
});

it("keeps archived history available until the last departure and cannot recreate it by retrying creation", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const create = f.command("a", { action: "create", name: "Shared", label: "Alpha" });
  const { spaceId } = await value<SpaceReceipt>(f.send("a", create));
  await f.join(spaceId, "b");
  await f.invite(spaceId, "c");
  await f.write("a", spaceId, { action: "archive" });
  assert.deepEqual((await f.index("c")).invites, []);
  await f.write("a", spaceId, { action: "leave" });
  assert.equal((await f.detail("b", spaceId)).archived, true);
  await f.write("b", spaceId, { action: "leave" });
  assert.deepEqual((await f.index("b")).spaces, []);
  assert.deepEqual(await value(f.send("a", create), 404), hidden);
  assert.deepEqual(f.db.prepare("SELECT * FROM shared_spaces").all(), []);
});

// spec[verify app.revision.signed+3]
// spec[verify app.share.definition]
it("offers only signed reusable versions and leaves every other collection and choice alone", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create(), other = await f.create();
  await f.join(id, "b");
  const offer = await f.change("a", id, { action: "offer", package: release });
  const posted = await value<SpaceReceipt>(f.send("a", offer));
  assert.deepEqual(await value(f.send("a", offer)), { ...posted, replay: true });
  const detail = await f.detail("b", id);
  assert.equal(detail.offers[0]!.package, release);
  assert.equal(detail.offers[0]!.id, posted.id);
  assert.deepEqual(detail.items, []);
  assert.deepEqual((await f.detail("a", other)).offers, []);
  assert.deepEqual(await value(f.read("c", id), 404), hidden);
  const duplicate = f.command("b", { action: "offer", package: release }, detail);
  assert.deepEqual(await value(f.send("b", duplicate), 409), stale);
  for (const raw of [release + " ", release.replace("Friday picks", "Private rows"), "{}", "a".repeat(8193)]) {
    const bad = f.command("b", { action: "offer", package: raw }, detail);
    assert.deepEqual(await value(f.send("b", bad), 400), { ok: false, error: "invalid" });
  }
  f.db.prepare("UPDATE space_offers SET package = ? WHERE id = ?").run(release.replace("Friday picks", "Unexpected"), posted.id);
  assert.deepEqual((await f.detail("b", id)).offers, []);
});

// spec[verify app.revision.signed+3]
it("rejects a valid signature without reuse permission and two different signed definitions for one version", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  const { publicKey, privateKey } = await crypto.subtle.generateKey("Ed25519", false, ["sign", "verify"]) as CryptoKeyPair;
  const publisher = Buffer.from(await crypto.subtle.exportKey("raw", publicKey)).toString("hex");
  async function sign(name: string, reusable: boolean) {
    const payload = appReleasePayload(publisher, { ...decodeAppRelease(release).definition, name }, reusable);
    const signature = await crypto.subtle.sign("Ed25519", privateKey, new TextEncoder().encode(payload));
    const file = JSON.stringify({ ...JSON.parse(payload), digest: await sha256Text(payload), signature: Buffer.from(signature).toString("hex") });
    assert.equal((await verifyAppRelease(file)).reusable, reusable);
    return file;
  }
  const post = async (raw: string) => f.send("a", await f.change("a", id, { action: "offer", package: raw }));
  const first = await sign("By author", true);
  const replacement = await sign("Alternate", true);
  assert.deepEqual(await value(post(await sign("Private", false)), 400), { ok: false, error: "invalid" });
  await value(post(first));
  assert.deepEqual(await value(post(replacement), 409), stale);
  assert.deepEqual((await f.detail("a", id)).offers.map(o => o.package), [first]);
  f.db.prepare("UPDATE space_offers SET package = ? WHERE space_id = ?").run(replacement, id);
  assert.deepEqual((await f.detail("a", id)).offers, []);
});

it("bounds memberships, per-space pending invitations, and daily invitations independently", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  for (let i = 1; i < limits.memberships; i++) await f.create("a", "Second space " + i);
  const over = f.command("a", { action: "create", name: "Over the limit", label: "Ada" });
  assert.deepEqual(await value(f.send("a", over), 429), limited);
  const other = await f.create("b");
  const acceptance = await f.invite(other, "a", "b");
  assert.deepEqual(await value(f.send("a", acceptance), 429), limited);
  assert.equal((await f.index("a")).invites.length, 1);
  const target = (i: number) => ({ action: "invite", recipient: "vps_" + i.toString(16).padStart(32, "0") });
  for (let i = 0; i < limits.invites; i++) await f.write("a", id, target(i));
  const extra = await f.change("a", id, target(limits.invites));
  assert.deepEqual(await value(f.send("a", extra), 429), limited);
  const second = (await f.index("a")).spaces.find(s => s.id !== id)!;
  for (let i = limits.invites; i < limits.invitesPerDay; i++) await f.write("a", second.id, target(i));
  const next = target(limits.invitesPerDay);
  assert.deepEqual(await value(f.send("a", await f.change("a", second.id, next)), 429), limited);
  f.clock.now += 86_400_000;
  await f.write("a", second.id, next);
  assert.equal((await f.index("a")).spaces.length, limits.memberships);
});

it("checks request bytes, limits, and prior receipts in the same write transaction", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  const c = await f.change("a", id, { action: "add", fields: sample });
  for (const body of [
    new Uint8Array([0xff, 0x12]), "a".repeat(limits.requestBytes + 1), '{"action":"edit",' + JSON.stringify(c).slice(1),
    JSON.stringify({ ...c, author: personId("b") }), JSON.stringify({ ...c, fields: { ...sample, evidence: "/private" } }),
  ]) {
    assert.deepEqual(await value(f.call("a", { method: "POST", headers: { "Content-Type": "application/json" }, body }), 400),
      { ok: false, error: "invalid" });
  }
  for (let i = 0; i < limits.writesPerHour - 2; i++) {
    await value(f.send("a", { ...c, requestId: crypto.randomUUID() }));
  }
  const receipt = await value<SpaceReceipt>(f.send("a", c));
  assert.deepEqual(await value(f.send("a", { ...c, requestId: crypto.randomUUID() }), 429), limited);
  assert.deepEqual(await value(f.send("a", c)), { ...receipt, replay: true });
  f.clock.now += 3_600_000;
  const next = await f.change("a", id, { action: "add", fields: sample });
  for (let n = limits.writesPerHour - 1; n < limits.items; n++) {
    await value(f.send("a", { ...next, requestId: crypto.randomUUID() }));
  }
  assert.deepEqual(await value(f.send("a", next), 429), limited);
  assert.equal((await f.detail("a", id)).items.length, limits.items);
});

// spec[verify vapor-pro.hosted.required+2]
it("gates hosting on Vapor Pro, sponsors free invited members, meters writes to the host, and freezes past grace", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  assert.equal(limits.graceMs, PAST_DUE_GRACE_MS);
  const subscription = {
    ok: false,
    error: "subscription",
    upgradeUrl: "https://vapor.town/pricing",
    storefrontSafe: true,
  };
  const frozen = { ok: false, error: "frozen" };

  // Free vapor.town user "c" cannot create a shared space.
  const freeCreate = f.command("c", { action: "create", name: "Free Space", label: "Cara" });
  assert.deepEqual(await value(f.send("c", freeCreate), 402), subscription);

  // Active Vapor Pro subscriber "a" creates a space and invites free member "c" and Pro member "b".
  const id = await f.create("a", "Studio");
  const memberC = await f.join(id, "c");
  const memberB = await f.join(id, "b");

  // Free invited member "c" reads, posts, edits, offers a reusable app, and deletes their own post.
  const posted = await f.write("c", id, { action: "add", fields: sample });
  await f.write("c", id, { action: "edit", itemId: posted.id, revision: 1, fields: { ...sample, note: "Free edit" } });
  await f.write("c", id, { action: "offer", package: release });
  assert.equal((await f.detail("c", id)).items[0]?.note, "Free edit");
  assert.equal((await f.detail("c", id)).offers.length, 1);

  // Free member "c" cannot take over hosting ownership via acceptTransfer, while non-target "b" gets 404.
  await f.write("a", id, { action: "transfer", memberId: memberC.id });
  assert.deepEqual(await value(f.send("b", await f.change("b", id, { action: "acceptTransfer" })), 404), hidden);
  assert.deepEqual(await value(f.send("c", await f.change("c", id, { action: "acceptTransfer" })), 402), subscription);
  await f.write("a", id, { action: "cancelTransfer" });

  // Host "a" remains active during trial and up to 1 ms before the 7-day past_due grace deadline.
  f.setPlan("a", "trialing");
  await f.write("c", id, { action: "delete", itemId: posted.id, revision: 2 });
  f.setPlan("a", "past_due", f.clock.now - PAST_DUE_GRACE_MS + 1);
  const duringGrace = await f.write("c", id, { action: "add", fields: { ...sample, title: "Within grace" } });

  // Once the 7-day grace window expires, writes freeze for both free/Pro members and the lapsed owner,
  // while reads, declining invitations, and leaving still succeed, and unauthorized actions still return 404.
  await f.signIn("d", false);
  const pendingInvite = await f.invite(id, "d");
  await f.signIn("e", false);
  const declineInvite = await f.invite(id, "e");
  f.setPlan("a", "past_due", f.clock.now - PAST_DUE_GRACE_MS);

  assert.equal((await f.detail("c", id)).items[0]?.id, duringGrace.id);
  assert.equal((await f.index("c")).spaces[0]?.id, id);
  assert.deepEqual(await value(f.send("c", await f.change("c", id, { action: "archive" })), 404), hidden);
  assert.deepEqual(await value(f.send("c", await f.change("c", id, { action: "add", fields: sample })), 402), frozen);
  assert.deepEqual(await value(f.send("b", await f.change("b", id, { action: "add", fields: sample })), 402), frozen);
  assert.deepEqual(await value(f.send("d", pendingInvite), 402), frozen);
  assert.deepEqual(await value(f.send("a", await f.change("a", id, { action: "add", fields: sample })), 402), subscription);
  await value(f.send("e", f.command("e", { action: "decline", spaceId: id, inviteId: declineInvite.inviteId })));

  // Renewing host "a" unfreezes the space; transferring ownership to Pro subscriber "b" shifts plan and write quota to "b".
  f.setPlan("a", "active");
  await value<SpaceReceipt>(f.send("d", pendingInvite));
  await f.write("a", id, { action: "transfer", memberId: memberB.id });
  await f.write("b", id, { action: "acceptTransfer" });
  f.setPlan("a", "canceled");
  await f.write("c", id, { action: "add", fields: { ...sample, title: "Hosted by B" } });

  // Exhaust host "b"'s hourly write budget using invited free members "c" and "d", while another Pro host stays unaffected.
  await f.signIn("h", true);
  const independent = await f.create("h", "Independent");
  f.clock.now += 3_600_001;
  for (let i = 0; i < limits.writesPerHour; i++) {
    const author = i % 2 === 0 ? "c" : "d";
    await f.write(author, id, { action: "add", fields: { ...sample, title: "Metered " + i } });
  }
  assert.deepEqual(await value(f.send("d", await f.change("d", id, { action: "add", fields: sample })), 429), limited);
  await f.write("h", independent, { action: "add", fields: sample });

  // When new host "b" lapses past grace, free member "d" can still leave the frozen space.
  f.setPlan("b", "canceled");
  assert.deepEqual(await value(f.send("c", await f.change("c", id, { action: "add", fields: sample })), 402), frozen);
  await f.write("d", id, { action: "leave" });
});
