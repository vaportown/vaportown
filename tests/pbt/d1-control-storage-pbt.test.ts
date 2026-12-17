// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { createRequire } from "node:module";
import fc from "fast-check";
import { createD1AuthStore } from "../../packages/adapters/src/d1-auth-store.ts";
import type { MagicLinkRecord, PasskeyRecord, SessionRecord, WebAuthnChallengeRecord } from "@vaportown/contracts";
import { authSchema, magicLinks, passkeys, sessions, users, webauthnChallenges } from "@vaportown/db";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

// The adapter workspace owns the pinned Drizzle dependency.
const require = createRequire(new URL("../../packages/adapters/package.json", import.meta.url));
const { and, eq, gte, sql } = require("drizzle-orm");
const { drizzle } = require("drizzle-orm/d1");

// Compare the production adapter and the original Drizzle statements on
// separate, fully migrated SQLite databases. Physical rows expose binding
// mistakes even if a read were to make the same mistake in the other direction.
it("matches Drizzle on auth records and rate counts, and refuses link use and rotation at expiry", async () => {
  await fc.assert(fc.asyncProperty(
    fc.string({ maxLength: 40 }), fc.integer({ min: 1, max: 2_000_000_000_000 }),
    fc.nat(1_000_000), fc.constantFrom(-7, -257), fc.boolean(),
    async (suffix, at, counter, algorithm, revoked) => {
      const left = createSqliteD1Shim(), right = createSqliteD1Shim();
      try {
        const subject = createD1AuthStore(left.d1);
        const oracle = drizzle(right.d1 as Parameters<typeof drizzle>[0], { schema: authSchema });
        const ids = ["alice", "bob"];
        for (const [i, name] of ids.entries()) {
          const id = name + "'?" + suffix;
          const email = name + ".'+@" + suffix + ".example.test";
          const user = { id, email, createdAtMs: at + i, updatedAtMs: at + 10 + i };
          for (const row of [user, { ...user, id: "unused-" + id, createdAtMs: at + 20, updatedAtMs: at + 99 }]) {
            await subject.upsertUser(row);
            await oracle.insert(users).values(row).onConflictDoUpdate({
              target: users.email, set: { updatedAtMs: row.updatedAtMs },
            });
          }
          assert.deepEqual(await subject.getUserById(id), (await oracle.select().from(users).where(eq(users.id, id)).limit(1))[0]);
          assert.deepEqual(await subject.getUserByEmail(email), (await oracle.select().from(users).where(eq(users.email, email)).limit(1))[0]);
          assert.equal(await subject.getUserById("unused-" + id), null);

          const session: SessionRecord = { id: "s-" + id, accountId: id, version: i + 1,
            createdAtMs: at + 2, expiresAtMs: at + 700, revokedAtMs: revoked !== !!i ? at + 40 : null };
          await subject.insertSession(session);
          await oracle.insert(sessions).values(session);
          assert.deepEqual(await subject.getSession(session.id), (await oracle.select().from(sessions).where(eq(sessions.id, session.id)).limit(1))[0]);

          for (const [j, intent] of ([undefined, "account", "enterprise"] as const).entries()) {
            const link: MagicLinkRecord = {
              tokenHash: "link-" + j + id, email, createdAtMs: at + j, expiresAtMs: at + 200 + j,
              consumedAtMs: j === 1 ? at + 4 : null, ...(intent && { intent }),
            };
            await subject.insertMagicLink(link);
            await oracle.insert(magicLinks).values(link);
            const key: PasskeyRecord = {
              credentialId: "credential-" + j + id, accountId: id, publicKeyBase64Url: "pub-" + i + j,
              counter: j ? counter : 0, label: "Clé '?" + suffix, createdAtMs: at + j,
              lastUsedAtMs: j ? at + 17 : null,
              ...(j === 0 ? {} : j === 1 ? { verifiedAtMs: null, algorithm: null } : { verifiedAtMs: i ? 0 : at, algorithm }),
            };
            await subject.insertPasskey(key);
            await oracle.insert(passkeys).values(key);
            assert.deepEqual(await subject.getPasskey(key.credentialId),
              (await oracle.select().from(passkeys).where(eq(passkeys.credentialId, key.credentialId)).limit(1))[0]);
          }

          for (const since of [at, at + 1, at + 3]) {
            const rows = await oracle.select({ count: sql<number>`count(*)` }).from(magicLinks)
              .where(and(eq(magicLinks.email, email), gte(magicLinks.createdAtMs, since)));
            assert.equal(await subject.countRecentMagicLinks(email, since), Number(rows[0]!.count));
          }
          for (const purpose of ["register", "authenticate"] as const) {
            const row: WebAuthnChallengeRecord = {
              challenge: purpose + id, purpose, accountId: purpose === "register" ? id : null,
              createdAtMs: at + 1, expiresAtMs: at + 800, consumedAtMs: i === 1 ? at + 5 : null,
            };
            await subject.insertWebAuthnChallenge(row);
            await oracle.insert(webauthnChallenges).values(row);
            await right.d1.prepare(`DELETE FROM webauthn_challenges WHERE challenge IN (
              SELECT challenge FROM webauthn_challenges WHERE expires_at_ms < ? LIMIT 100)`).bind(row.createdAtMs).run();
          }
        }
        for (const name of ids) {
          const id = name + "'?" + suffix;
          assert.deepEqual(await subject.listPasskeysByAccount(id), await oracle.select().from(passkeys).where(eq(passkeys.accountId, id)));
        }
        for (const table of ["users", "magic_links", "sessions", "passkeys", "webauthn_challenges"]) {
          const rows = "SELECT * FROM " + table + " ORDER BY rowid";
          assert.deepEqual(left.db.prepare(rows).all(), right.db.prepare(rows).all(), table);
        }
        assert.equal(await subject.getPasskey("none"), null);
        assert.equal(await subject.getSession("none"), null);
        assert.equal(await subject.getUserByEmail("none"), null);
        assert.deepEqual(await subject.listPasskeysByAccount("none"), []);
        const alice = "alice'?" + suffix, bob = "bob'?" + suffix;
        assert.equal(await subject.consumeWebAuthnChallengeAtomic("register" + alice, "register", bob, at + 5), null);
        assert.equal((await subject.consumeWebAuthnChallengeAtomic("register" + alice, "register", alice, at + 5))?.accountId, alice);
        assert.equal((await subject.consumeWebAuthnChallengeAtomic("authenticate" + alice, "authenticate", null, at + 5))?.accountId, null);
        for (const [j, code] of [[0, "EXPIRED_TOKEN"], [1, "TOKEN_ALREADY_USED"], [9, "INVALID_TOKEN"]] as const) {
          const failed = await subject.consumeMagicLinkAtomic("link-" + j + alice, at + 300);
          assert.ok(!failed.ok);
          assert.equal(failed.error.code, code);
        }
        const once = await subject.consumeMagicLinkAtomic("link-2" + alice, at + 201);
        assert.ok(once.ok);
        assert.equal(once.value.intent, "enterprise");
        const replay = await subject.consumeMagicLinkAtomic("link-2" + alice, at + 202);
        assert.ok(!replay.ok);
        assert.equal(replay.error.code, "TOKEN_ALREADY_USED");
        const expired = await subject.consumeMagicLinkAtomic("link-2" + bob, at + 202);
        assert.ok(!expired.ok);
        assert.equal(expired.error.code, "EXPIRED_TOKEN");

        const active = await subject.getSession("s-" + (revoked ? bob : alice));
        assert.ok(active && active.revokedAtMs === null);
        const rotated = await subject.rotateSessionAtomic(active.id, {
          ...active, id: "replacement", version: active.version + 1, createdAtMs: at + 700, expiresAtMs: at + 1400,
        }, at + 700);
        assert.ok(!rotated.ok);
        assert.equal(rotated.error.code, "SESSION_EXPIRED");
        assert.deepEqual(await subject.getSession(active.id), active);
        assert.equal(await subject.getSession("replacement"), null);
      } finally {
        left.db.close();
        right.db.close();
      }
    }), { numRuns: 40 });
});
