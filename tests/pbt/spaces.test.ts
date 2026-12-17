// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { it } from "node:test";
import fc from "fast-check";
import { d1Spaces } from "@vaportown/adapters";
import {
  parseSpaceCommand, SPACE_LIMITS, spaceId, spaceRecipient, validSpaceFields,
  type SpaceAuthority, type SpaceCommand, type SpaceReceipt,
} from "@vaportown/contracts";
import { spaceRefusal } from "@vaportown/domain";
import { personId, sample, spaceFixture, value } from "../support/spaces.ts";

const id = "12bd12b1-d323-4264-b864-833433a18084";
const command = {
  code: "vps_" + "a".repeat(32), requestId: id, generation: id, spaceId: id, audience: 2,
  reviewedAtMs: 123, action: "add", fields: sample,
} satisfies SpaceCommand;

// spec[verify shared-space.access]
it("requires the member's live device, matching token, and fresh last use for every read", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const spaceId = await f.create();
  const detail = await f.detail("a", spaceId);
  await fc.assert(fc.asyncProperty(
    fc.constantFrom("a", "b"), fc.constantFrom("a", "b"), fc.boolean(),
    fc.integer({ min: -1, max: 1 }), async (id, token, revoked, age) => {
      f.db.prepare("UPDATE devices SET revoked_at_ms = ? WHERE id = ?").run(revoked ? f.clock.now : null, id);
      const store = d1Spaces(f.d1, {
        id: personId("a"), code: f.codes.a!,
        device: { id, tokenHash: f.devices[token]!.tokenHash, seenAfterMs: f.clock.now + age },
      }, f.clock.now);
      const allowed = id === "a" && token === "a" && !revoked && age < 0;
      assert.equal(Boolean(await store.index()), allowed);
      assert.equal(Boolean(await store.detail(spaceId)), allowed);
      assert.equal(await store.canReturn(detail), allowed);
    },
  ), { seed: 2911, numRuns: 80 });
});

// spec[verify shared-space.access]
// spec[verify vapor-pro.hosted.required+2]
it("changing an actor, admission, audience, expiry, or permission cannot extend a post review", () => {
  fc.assert(fc.property(
    fc.record({
      joined: fc.boolean(), sameMembership: fc.boolean(), archived: fc.boolean(), owner: fc.boolean(),
      callerEntitled: fc.boolean(), hostEntitled: fc.boolean(),
      audience: fc.integer({ min: 1, max: 3 }), items: fc.integer({ min: 0, max: SPACE_LIMITS.items }),
      age: fc.oneof(fc.constantFrom(-1, 0, SPACE_LIMITS.reviewMs - 1, SPACE_LIMITS.reviewMs), fc.nat(SPACE_LIMITS.reviewMs * 2)),
    }), fact => {
      const state: SpaceAuthority = {
        me: fact.joined ? "person" : null, generation: fact.sameMembership ? command.generation : "new",
        audience: fact.audience, archived: fact.archived, owner: fact.owner, items: fact.items,
        version: 3, label: "Name", transferTo: null, hasTarget: false, hasInvitation: false,
        author: null, revision: null, members: 2, invites: 0, offers: 0,
        callerEntitled: fact.callerEntitled, hostEntitled: fact.hostEntitled,
      };
      const refusal = spaceRefusal(command, state, command.reviewedAtMs + fact.age);
      if (fact.joined && fact.sameMembership && !fact.archived && !fact.hostEntitled) {
        assert.equal(refusal, fact.owner ? "subscription" : "frozen");
      }
      assert.equal(!refusal, fact.joined && fact.sameMembership && !fact.archived && fact.hostEntitled
        && fact.audience === command.audience && fact.age >= 0 && fact.age < SPACE_LIMITS.reviewMs
        && fact.items < SPACE_LIMITS.items);
    },
  ), { seed: 9311, numRuns: 500 });
});

it("the spaces parser round trips accepted commands and admits only explicitly selected fields", () => {
  fc.assert(fc.property(fc.jsonValue(), input => {
    const parsed = parseSpaceCommand(input);
    if (parsed) assert.deepEqual(parsed, JSON.parse(JSON.stringify(input)));
    assert.equal(spaceId(input), typeof input === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(input));
    assert.equal(spaceRecipient(input), typeof input === "string" && /^vps_[a-f0-9]{32}$/.test(input));
  }));
  fc.assert(fc.property(fc.string(), fc.jsonValue(), (suffix, content) => {
    const extra = "personal-" + suffix;
    assert.equal(parseSpaceCommand({ ...command, [extra]: content }), null);
    assert.equal(parseSpaceCommand({ ...command, fields: { ...sample, [extra]: content } }), null);
    const candidate = { ...command, fields: { ...sample, note: suffix } };
    if (validSpaceFields(candidate.fields)) assert.deepEqual(parseSpaceCommand(candidate), candidate);
    else assert.equal(parseSpaceCommand(candidate), null);
  }));
  for (const url of ["javascript:alert()", "//example.org", "https://login:pin@example.org/", "file:///a", "https://", "https://a\\@b"]) {
    assert.equal(validSpaceFields({ ...sample, url }), false);
  }
  for (const date of ["2027-02-29", "1900-02-29", "2027-04-31", "2027-1-08", "2027-13-09"]) {
    assert.equal(validSpaceFields({ ...sample, date }), false);
  }
  assert.equal(validSpaceFields({ ...sample, date: "2000-02-29" }), true);
  assert.ok(parseSpaceCommand(command));
});

// spec[verify shared-space.post.preview]
it("typed edits, retries, and unauthorized fields round trip through the database without changing their scope", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  const b = await f.join(id, "b");
  const review = await f.detail("b", id);
  await fc.assert(fc.asyncProperty(
    fc.string({ unit: "grapheme", maxLength: 36 }).filter(s => validSpaceFields({ ...sample, note: s })),
    fc.boolean(), async (note, change) => {
      const c = f.command("b", { action: "add", fields: { ...sample, note } }, review);
      const saved = await value<SpaceReceipt>(f.send("b", c));
      if (change) {
        const altered = { ...c, fields: { ...sample, note: note + "." } };
        assert.equal((await f.send("b", altered)).status, 409);
      }
      assert.deepEqual(await value(f.send("b", c)), { ...saved, replay: true });
      const rows = (await f.detail("a", id)).items.filter(row => row.id === saved.id);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.note, note);
      assert.equal(rows[0]!.author, b.id);
      assert.equal((await f.read("c", id)).status, 404);
    },
  ), { numRuns: 20, seed: 3041 });
});

type Tick = {
  event: string;
  outcome: "refused" | "committed" | "replayed" | "interrupted";
  state: { owner: string | null; members: string[]; audience: number; invited: boolean; submitted: boolean; transfer: boolean };
};

// spec[verify shared-space.membership]
// The independent CLI defines every expected transition. Exercise the actual
// Worker handler, domain, and SQLite batch for each schedule in its output.
it("matches the space oracle after every transaction, including lost replies and sign-in deletion", async () => {
  const schedules: Tick[][] = JSON.parse(execFileSync(process.execPath, ["specs/protocols/spaces.mjs", "--oracle"], { encoding: "utf8" }));
  assert.ok(schedules.length >= 20);
  for (const trace of schedules) {
    const f = await spaceFixture();
    try {
      const id = await f.create();
      const b = await f.join(id, "b");
      const c = await f.invite(id, "c");
      const owner = await f.detail("a", id), member = await f.detail("b", id);
      const send = f.command("b", { action: "add", fields: sample }, member);
      async function fresh(actor: string, action: object) {
        const response = await f.read(actor, id);
        const view = response.ok ? await response.json() : actor === "a" ? owner : member;
        return f.send(actor, f.command(actor, action, view));
      }
      async function run(event: string): Promise<Response | undefined> {
        switch (event) {
          case "crash":
          case "lost":
            return f.send("b", send, { ...f.d1, batch: async statements => {
              if (event === "lost") await f.d1.batch(statements);
              throw new Error("Interrupted request");
            } });
          case "send":
          case "retry": return f.send("b", send);
          case "accept": return f.send("c", c);
          case "cancel": return fresh("a", { action: "revoke", inviteId: c.inviteId });
          case "remove": return fresh("a", { action: "remove", memberId: b.id });
          case "return": return f.send("b", await f.invite(id, "b"));
          case "leave": return fresh("c", { action: "leave" });
          case "transfer": return fresh("a", { action: "transfer", memberId: b.id });
          case "take": return fresh("b", { action: "acceptTransfer" });
          case "delete": f.erase("a"); return;
          default: throw Error("Unexpected oracle event");
        }
      }
      for (const { event, outcome, state } of trace) {
        const response = await run(event);
        const actual = !response ? "committed" : response.status === 503 ? "interrupted"
          : !response.ok ? "refused" : (await response.json()).replay ? "replayed" : "committed";
        const context = trace.map(t => t.event).join(" ") + " after " + event;
        assert.equal(actual, outcome, context);
        const detail = await f.detail(state.members[0]!, id);
        assert.equal(detail.archived, state.owner === null, context);
        assert.equal(detail.members.find(m => m.role === "owner")?.label.toLowerCase() ?? null, state.owner, context);
        assert.deepEqual(detail.members.map(m => m.label.toLowerCase()).sort(), [...state.members].sort(), context);
        assert.equal(detail.items.length, Number(state.submitted), context);
        assert.equal(detail.audience, state.audience, context);
        assert.equal(detail.transferTo, state.transfer ? b.id : null, context);
        assert.equal((await f.index("c")).invites.length, Number(state.invited), context);
      }
    } finally {
      f.db.close();
    }
  }
});
