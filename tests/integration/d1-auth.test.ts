// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { createD1AuthStore } from "@vaportown/adapters";
import { DEFAULT_AUTH_POLICY, ok } from "@vaportown/contracts";
import { createAuthService } from "@vaportown/domain";
import { expiryCases, issuedAt, linkExpiresAt, sessionExpiresAt, verifiedAt, windowRequests } from "../support/auth-window.ts";
import type {
  D1DatabaseLike,
  D1PreparedStatementLike,
  D1ResultLike,
} from "@vaportown/db";

const MIGRATION_PATH = fileURLToPath(
  new URL("../../packages/db/migrations/0001_init_auth.sql", import.meta.url),
);
const MIGRATION_SQL = readFileSync(MIGRATION_PATH, "utf8");
const LATER_MIGRATIONS_SQL = ["0002_billing_relay_push.sql", "0003_checkout_attempts.sql", "0004_user_d1_and_sync_quotas.sql", "0005_passkey_verification.sql", "0006_billing_trial_grace.sql", "0007_enterprise_calls.sql", "0009_iphone_beta.sql", "0010_hosted_field.sql"]
  .map((file) => readFileSync(fileURLToPath(new URL(`../../packages/db/migrations/${file}`, import.meta.url)), "utf8"))
  .join("\n");

function toSqlInputValue(value: unknown): SQLInputValue {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  throw new TypeError(`Unsupported SQLite parameter type: ${typeof value}`);
}

function createSqliteD1Shim(db: DatabaseSync): D1DatabaseLike {
  const syncExecutors = new WeakMap<
    D1PreparedStatementLike,
    () => D1ResultLike<unknown>
  >();

  function makeStatement(
    query: string,
    params: readonly SQLInputValue[] = [],
  ): D1PreparedStatementLike {
    const runSync = <T = Record<string, unknown>>(): D1ResultLike<T> => {
      const prepared = db.prepare(query);
      if (/^\s*SELECT\b/i.test(query) || /\bRETURNING\b/i.test(query)) {
        const rows = prepared.all(...params) as T[];
        return {
          results: rows,
          success: true,
          meta: { changes: rows.length },
        };
      }
      const info = prepared.run(...params);
      return {
        results: [],
        success: true,
        meta: {
          changes: Number(info.changes),
          last_row_id: Number(info.lastInsertRowid),
        },
      };
    };

    const stmt: D1PreparedStatementLike = {
      bind(...values: unknown[]): D1PreparedStatementLike {
        return makeStatement(query, values.map(toSqlInputValue));
      },

      async first<T = Record<string, unknown>>(
        colName?: string,
      ): Promise<T | null> {
        const prepared = db.prepare(query);
        const row = prepared.get(...params) as
          | Record<string, unknown>
          | undefined;
        if (!row) {
          return null;
        }
        if (colName !== undefined) {
          return (row[colName] as T) ?? null;
        }
        return row as T;
      },

      async run<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
        return runSync<T>();
      },

      async all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
        const prepared = db.prepare(query);
        const rows = prepared.all(...params) as T[];
        return {
          results: rows,
          success: true,
          meta: { changes: rows.length },
        };
      },

      async raw<T = unknown[]>(options?: {
        columnNames?: boolean;
      }): Promise<T[]> {
        const prepared = db.prepare(query);
        const rows = prepared.all(...params) as Record<string, unknown>[];
        const values = rows.map((row) => Object.values(row));
        if (options?.columnNames && rows.length > 0) {
          return [Object.keys(rows[0]!), ...values] as T[];
        }
        return values as T[];
      },
    };

    syncExecutors.set(stmt, () => runSync<unknown>());
    return stmt;
  }

  return {
    prepare(query: string): D1PreparedStatementLike {
      return makeStatement(query);
    },

    async batch<T = unknown>(
      statements: readonly D1PreparedStatementLike[],
    ): Promise<D1ResultLike<T>[]> {
      db.exec("BEGIN");
      try {
        const results: D1ResultLike<T>[] = [];
        for (const stmt of statements) {
          const execSync = syncExecutors.get(stmt);
          if (!execSync) {
            throw new Error("Statement did not originate from this D1 shim.");
          }
          results.push(execSync() as D1ResultLike<T>);
        }
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },

    async exec(query: string) {
      db.exec(query);
      return { count: 1, duration: 0 };
    },
  };
}

function createTestEnv() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec(MIGRATION_SQL);
  sqlite.exec(LATER_MIGRATIONS_SQL);
  const d1 = createSqliteD1Shim(sqlite);
  const store = createD1AuthStore(d1);
  return { sqlite, d1, store };
}

function createSignInEnv() {
  const { sqlite, store } = createTestEnv();
  const clock = { now: issuedAt };
  let sent = 0;
  const service = createAuthService({
    store,
    clock: { nowMs: () => clock.now },
    rng: { randomId: prefix => prefix + "_" + clock.now, randomTokenHex: () => "token_" + clock.now },
    crypto: { sha256Hex: async token => token },
    email: { send: async () => ok({ messageId: String(++sent) }) },
    config: { authMode: "dev", appOrigin: "https://example.test", emailFrom: "test@example.test" },
  });
  return { sqlite, store, clock, service, sentCount: () => sent };
}

describe("D1 auth store integration (node:sqlite shim)", () => {
  it("counts the oldest sign-in link at ten minutes and admits the next millisecond", async () => {
    const { sqlite, store, clock, service, sentCount } = createSignInEnv();
    try {
      for (const [time, expected] of windowRequests) {
        clock.now = time;
        const result = await service.requestMagicLink("alice@example.com");
        assert.equal(result.ok ? "MagicLinkIssued" : result.error.code, expected, "time " + time);
      }
      assert.equal(sentCount(), 6);
      assert.equal(await store.countRecentMagicLinks("alice@example.com", 0), 6);
      assert.equal(await store.getUserByEmail("alice@example.com"), null);
    } finally {
      sqlite.close();
    }
  });

  for (const { offset, link, rotation } of expiryCases) {
    it(`verifies a sign-in link at expiry offset ${offset} ms`, async () => {
      const { sqlite, store, clock, service } = createSignInEnv();
      try {
        const issued = await service.requestMagicLink("alice@example.com");
        assert.ok(issued.ok && issued.value.devToken);
        assert.equal(issued.value.expiresAtMs, linkExpiresAt);
        clock.now = linkExpiresAt + offset;
        const result = await service.verifyMagicLink(issued.value.devToken);
        assert.equal(result.ok ? "MagicLinkVerified" : result.error.code, link);
        const row = sqlite.prepare("SELECT consumed_at_ms FROM magic_links WHERE token_hash = ?")
          .get(issued.value.devToken);
        assert.equal(row?.consumed_at_ms, result.ok ? clock.now : null);
        assert.deepEqual(await store.getUserByEmail("alice@example.com"), result.ok ? result.value.user : null);
        assert.equal(sqlite.prepare("SELECT count(*) AS n FROM sessions").get()?.n, result.ok ? 1 : 0);
      } finally {
        sqlite.close();
      }
    });

    // The service has its own expiry check. Call the adapter directly too so
    // that check cannot hide a wider SQL predicate.
    for (const path of ["service", "adapter"]) {
      it(`rotates a session via the ${path} at expiry offset ${offset} ms`, async () => {
        const { sqlite, store, clock, service } = createSignInEnv();
        try {
          const issued = await service.requestMagicLink("alice@example.com");
          assert.ok(issued.ok && issued.value.devToken);
          clock.now = verifiedAt;
          const verified = await service.verifyMagicLink(issued.value.devToken);
          assert.ok(verified.ok);
          const { session } = verified.value;
          assert.equal(session.expiresAtMs, sessionExpiresAt);
          clock.now = sessionExpiresAt + offset;
          const next = {
            ...session, id: "sess_" + clock.now, version: 2, createdAtMs: clock.now,
            expiresAtMs: clock.now + DEFAULT_AUTH_POLICY.sessionTtlMs,
          };
          const result = path === "service"
            ? await service.rotateSession(session.id)
            : await store.rotateSessionAtomic(session.id, next, clock.now);
          assert.equal(result.ok ? "SessionRotated" : result.error.code, rotation);
          assert.deepEqual(await store.getSession(session.id), {
            ...session, revokedAtMs: result.ok ? clock.now : null,
          });
          assert.deepEqual(await store.getSession(next.id), result.ok ? next : null);
        } finally {
          sqlite.close();
        }
      });
    }
  }

  // spec[verify identity.delete.effects]
  it("adds the beta table to a populated database and cascades deletion by an older Worker", () => {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec("PRAGMA foreign_keys = ON");
      db.exec(MIGRATION_SQL);
      db.exec(`INSERT INTO users VALUES ('u','prior@example.test',1,1);
        INSERT INTO sessions VALUES ('s','u',1,1,9000,NULL)`);
      const migration = readFileSync("packages/db/migrations/0009_iphone_beta.sql", "utf8");
      db.exec(migration);
      db.exec("INSERT INTO iphone_beta_requests VALUES ('u',123)");
      db.exec(migration);
      const pending = db.prepare(readFileSync("scripts/pending-iphone-beta.sql", "utf8"));
      assert.deepEqual({ ...pending.get() }, { id: "u", email: "prior@example.test", requested_at_ms: 123 });
      assert.deepEqual(db.prepare("PRAGMA table_info(iphone_beta_requests)").all().map(row => row.name), ["account_id", "requested_at_ms"]);
      assert.equal(db.prepare("SELECT account_id FROM sessions WHERE id = 's'").get()?.account_id, "u");
      assert.throws(() => db.exec("INSERT INTO iphone_beta_requests VALUES ('unknown',456)"), /FOREIGN KEY/);
      db.exec("DELETE FROM users WHERE id = 'u'");
      assert.equal(db.prepare("SELECT * FROM iphone_beta_requests").get(), undefined);
      assert.deepEqual(pending.all(), []);
    } finally { db.close(); }
  });

  it("pages private beta requests past timestamp ties even when the previous page changes", () => {
    const { sqlite } = createTestEnv();
    try {
      const lookup = readFileSync("scripts/pending-iphone-beta.sql", "utf8");
      for (let i = 0; i < 13; i++) {
        const id = String(i).padStart(2, "0");
        sqlite.prepare("INSERT INTO users VALUES (?, ?, 1, 1)").run(id, id + "@example.test");
        sqlite.prepare("INSERT INTO iphone_beta_requests VALUES (?, ?)").run(id, i === 0 ? 20 : 10);
      }
      const first = sqlite.prepare(lookup).all();
      assert.equal(first.length, 10);
      const last = first.at(-1)!;
      assert.equal(last.id, "10");
      assert.equal(last.requested_at_ms, 10);
      sqlite.exec("DELETE FROM iphone_beta_requests WHERE account_id IN ('02', '10', '11')");
      const next = sqlite.prepare(lookup.replace("(-1, '')", "(?, ?)")).all(last.requested_at_ms, last.id);
      assert.deepEqual(next.map(row => row.id), ["12", "00"]);
    } finally { sqlite.close(); }
  });

  it("applies 0001_init_auth.sql idempotently and works with Drizzle queries", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      // Idempotent re-application
      sqlite.exec(MIGRATION_SQL);

      const indexes = sqlite
        .prepare(
          `SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name`,
        )
        .all() as { name: string }[];
      assert.deepEqual(
        indexes.map((row) => row.name),
        [
          "idx_device_auth_codes_user_code",
          "idx_devices_account",
          "idx_magic_links_email_created",
          "idx_passkeys_account",
          "idx_sessions_account",
          "idx_webauthn_challenges_expires",
        ],
      );

      await store.upsertUser({
        id: "usr_1",
        email: "alice@example.com",
        createdAtMs: 1_000,
        updatedAtMs: 1_000,
      });

      // Upsert on existing email updates updatedAtMs without replacing id/createdAtMs
      await store.upsertUser({
        id: "usr_ignored",
        email: "alice@example.com",
        createdAtMs: 2_000,
        updatedAtMs: 2_500,
      });

      const byEmail = await store.getUserByEmail("alice@example.com");
      assert.deepEqual(byEmail, {
        id: "usr_1",
        email: "alice@example.com",
        createdAtMs: 1_000,
        updatedAtMs: 2_500,
      });

      const byId = await store.getUserById("usr_1");
      assert.deepEqual(byId, byEmail);
      assert.equal(await store.getUserById("usr_missing"), null);

      await store.insertMagicLink({
        tokenHash: "hash_1",
        email: "alice@example.com",
        createdAtMs: 1_000,
        expiresAtMs: 2_000,
        consumedAtMs: null,
      });
      await store.insertMagicLink({
        tokenHash: "hash_2",
        email: "alice@example.com",
        createdAtMs: 1_500,
        expiresAtMs: 2_500,
        consumedAtMs: null,
      });

      assert.equal(
        await store.countRecentMagicLinks("alice@example.com", 1_000),
        2,
      );
      assert.equal(
        await store.countRecentMagicLinks("alice@example.com", 1_200),
        1,
      );
      assert.equal(
        await store.countRecentMagicLinks("alice@example.com", 2_000),
        0,
      );
    } finally {
      sqlite.close();
    }
  });

  it("consumes magic links atomically under concurrent race and rejects double-use / expiry", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      await store.insertMagicLink({
        tokenHash: "tok_race",
        email: "race@example.com",
        createdAtMs: 10_000,
        expiresAtMs: 20_000,
        consumedAtMs: null,
      });

      const results = await Promise.all([
        store.consumeMagicLinkAtomic("tok_race", 15_000),
        store.consumeMagicLinkAtomic("tok_race", 15_000),
        store.consumeMagicLinkAtomic("tok_race", 15_000),
      ]);

      const successes = results.filter((r) => r.ok);
      const failures = results.filter((r) => !r.ok);

      assert.equal(successes.length, 1);
      assert.equal(failures.length, 2);
      assert.equal(successes[0]?.value.consumedAtMs, 15_000);
      for (const failure of failures) {
        assert.equal(failure.error.code, "TOKEN_ALREADY_USED");
      }

      // Subsequent replay is also rejected
      const replay = await store.consumeMagicLinkAtomic("tok_race", 16_000);
      assert.equal(replay.ok, false);
      if (!replay.ok) {
        assert.equal(replay.error.code, "TOKEN_ALREADY_USED");
      }

      // Expired token
      await store.insertMagicLink({
        tokenHash: "tok_expired",
        email: "race@example.com",
        createdAtMs: 10_000,
        expiresAtMs: 12_000,
        consumedAtMs: null,
      });
      const expired = await store.consumeMagicLinkAtomic("tok_expired", 12_001);
      assert.equal(expired.ok, false);
      if (!expired.ok) {
        assert.equal(expired.error.code, "EXPIRED_TOKEN");
      }

      // Unknown token
      const unknown = await store.consumeMagicLinkAtomic("tok_missing", 15_000);
      assert.equal(unknown.ok, false);
      if (!unknown.ok) {
        assert.equal(unknown.error.code, "INVALID_TOKEN");
      }
    } finally {
      sqlite.close();
    }
  });

  it("rotates sessions atomically via d1.batch and rolls back on failure", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      await store.upsertUser({
        id: "usr_rot",
        email: "rot@example.com",
        createdAtMs: 1_000,
        updatedAtMs: 1_000,
      });

      await store.insertSession({
        id: "ses_1",
        accountId: "usr_rot",
        version: 1,
        createdAtMs: 1_000,
        expiresAtMs: 10_000,
        revokedAtMs: null,
      });

      // Successful rotation
      const rotated = await store.rotateSessionAtomic(
        "ses_1",
        {
          id: "ses_2",
          accountId: "usr_rot",
          version: 2,
          createdAtMs: 5_000,
          expiresAtMs: 15_000,
          revokedAtMs: null,
        },
        5_000,
      );
      assert.equal(rotated.ok, true);
      assert.equal((await store.getSession("ses_1"))?.revokedAtMs, 5_000);
      assert.equal((await store.getSession("ses_2"))?.revokedAtMs, null);

      // Re-rotating already-revoked ses_1 fails and does not insert ses_3
      const secondRotate = await store.rotateSessionAtomic(
        "ses_1",
        {
          id: "ses_3",
          accountId: "usr_rot",
          version: 3,
          createdAtMs: 6_000,
          expiresAtMs: 16_000,
          revokedAtMs: null,
        },
        6_000,
      );
      assert.equal(secondRotate.ok, false);
      if (!secondRotate.ok) {
        assert.equal(secondRotate.error.code, "SESSION_REVOKED");
      }
      assert.equal(await store.getSession("ses_3"), null);

      // Expired session rotation fails and does not insert replacement
      const expiredRotate = await store.rotateSessionAtomic(
        "ses_2",
        {
          id: "ses_4",
          accountId: "usr_rot",
          version: 3,
          createdAtMs: 20_000,
          expiresAtMs: 30_000,
          revokedAtMs: null,
        },
        20_000,
      );
      assert.equal(expiredRotate.ok, false);
      if (!expiredRotate.ok) {
        assert.equal(expiredRotate.error.code, "SESSION_EXPIRED");
      }
      assert.equal(await store.getSession("ses_4"), null);

      // Missing session rotation fails with SESSION_NOT_FOUND
      const missingRotate = await store.rotateSessionAtomic(
        "ses_nope",
        {
          id: "ses_5",
          accountId: "usr_rot",
          version: 2,
          createdAtMs: 6_000,
          expiresAtMs: 16_000,
          revokedAtMs: null,
        },
        6_000,
      );
      assert.equal(missingRotate.ok, false);
      if (!missingRotate.ok) {
        assert.equal(missingRotate.error.code, "SESSION_NOT_FOUND");
      }
      assert.equal(await store.getSession("ses_5"), null);

      // Batch rollback: colliding newSession.id must leave active old session unrevoked
      await store.insertSession({
        id: "ses_active",
        accountId: "usr_rot",
        version: 1,
        createdAtMs: 5_000,
        expiresAtMs: 25_000,
        revokedAtMs: null,
      });
      await assert.rejects(() =>
        store.rotateSessionAtomic(
          "ses_active",
          {
            id: "ses_1", // duplicate PK triggers batch rollback
            accountId: "usr_rot",
            version: 2,
            createdAtMs: 6_000,
            expiresAtMs: 26_000,
            revokedAtMs: null,
          },
          6_000,
        ),
      );
      assert.equal((await store.getSession("ses_active"))?.revokedAtMs, null);

      // Direct revocation is idempotent
      assert.equal(await store.revokeSession("ses_active", 7_000), true);
      assert.equal(await store.revokeSession("ses_active", 8_000), false);
    } finally {
      sqlite.close();
    }
  });

  it("enforces strictly monotonic passkey counter updates and rejects replays", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      await store.upsertUser({
        id: "usr_pk",
        email: "pk@example.com",
        createdAtMs: 1_000,
        updatedAtMs: 1_000,
      });

      await store.insertPasskey({
        credentialId: "cred_1",
        accountId: "usr_pk",
        publicKeyBase64Url: "dGVzdC1wdWJsaWMta2V5",
        counter: 0,
        label: "Touch ID",
        createdAtMs: 1_000,
        lastUsedAtMs: null,
      });

      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 0, 1, 2_000),
        true,
      );
      assert.deepEqual(await store.getPasskey("cred_1"), {
        credentialId: "cred_1",
        accountId: "usr_pk",
        publicKeyBase64Url: "dGVzdC1wdWJsaWMta2V5",
        counter: 1,
        label: "Touch ID",
        createdAtMs: 1_000,
        lastUsedAtMs: 2_000,
        verifiedAtMs: null,
        algorithm: null,
      });

      // Equal counter replay rejected
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 0, 1, 3_000),
        false,
      );
      // Lower counter replay rejected
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 0, 0, 3_500),
        false,
      );
      // Non-monotonic nextCounter <= expectedMinCounter rejected
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 5, 5, 3_600),
        false,
      );

      // Valid monotonic advance succeeds
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 1, 7, 4_000),
        true,
      );
      const updated = await store.getPasskey("cred_1");
      assert.equal(updated?.counter, 7);
      assert.equal(updated?.lastUsedAtMs, 4_000);

      // Unknown credential rejected
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_missing", 0, 1, 5_000),
        false,
      );

      const listed = await store.listPasskeysByAccount("usr_pk");
      assert.equal(listed.length, 1);
      assert.equal(listed[0]?.credentialId, "cred_1");
    } finally {
      sqlite.close();
    }
  });

  it("accepts a 0 -> 0 counter only for verified passkeys whose stored counter is still 0", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      await store.upsertUser({ id: "usr_z", email: "z@example.com", createdAtMs: 1, updatedAtMs: 1 });
      const base = { accountId: "usr_z", publicKeyBase64Url: "a", counter: 0, label: "k", createdAtMs: 1, lastUsedAtMs: null };
      await store.insertPasskey({ ...base, credentialId: "verified", verifiedAtMs: 1, algorithm: -7 });
      await store.insertPasskey({ ...base, credentialId: "legacy" });
      assert.equal(await store.updatePasskeyCounterAtomic("verified", 0, 0, 10), true);
      assert.equal(await store.updatePasskeyCounterAtomic("verified", 0, 0, 11), true);
      assert.equal((await store.getPasskey("verified"))?.lastUsedAtMs, 11);
      assert.equal(await store.updatePasskeyCounterAtomic("legacy", 0, 0, 12), false);
      assert.equal(await store.updatePasskeyCounterAtomic("verified", 0, 3, 13), true);
      // Once a counter appeared, reporting 0 again is a regression.
      assert.equal(await store.updatePasskeyCounterAtomic("verified", 3, 0, 14), false);
    } finally {
      sqlite.close();
    }
  });

  it("consumes WebAuthn challenges once, only for their purpose, and only before expiry", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      await store.upsertUser({ id: "usr_c", email: "c@example.com", createdAtMs: 1, updatedAtMs: 1 });
      await store.insertWebAuthnChallenge({ challenge: "reg", purpose: "register", accountId: "usr_c", createdAtMs: 100, expiresAtMs: 200, consumedAtMs: null });
      await store.insertWebAuthnChallenge({ challenge: "auth", purpose: "authenticate", accountId: null, createdAtMs: 100, expiresAtMs: 200, consumedAtMs: null });
      await store.upsertUser({ id: "usr_other", email: "o@example.com", createdAtMs: 1, updatedAtMs: 1 });
      assert.equal(await store.consumeWebAuthnChallengeAtomic("reg", "authenticate", null, 150), null);
      assert.equal(await store.consumeWebAuthnChallengeAtomic("auth", "authenticate", null, 201), null);
      // Bound to usr_c: another account cannot consume (or burn) it.
      assert.equal(await store.consumeWebAuthnChallengeAtomic("reg", "register", "usr_other", 150), null);
      assert.equal(await store.consumeWebAuthnChallengeAtomic("reg", "register", null, 150), null);
      assert.equal(await store.consumeWebAuthnChallengeAtomic("auth", "authenticate", "usr_c", 150), null);
      const consumed = await store.consumeWebAuthnChallengeAtomic("reg", "register", "usr_c", 150);
      assert.equal(consumed?.accountId, "usr_c");
      assert.equal(consumed?.consumedAtMs, 150);
      assert.equal(await store.consumeWebAuthnChallengeAtomic("reg", "register", "usr_c", 151), null);
      assert.equal(await store.consumeWebAuthnChallengeAtomic("missing", "register", "usr_c", 150), null);
      assert.ok(await store.consumeWebAuthnChallengeAtomic("auth", "authenticate", null, 150));

      // Issuing a challenge removes every expired one, consumed or not.
      await store.insertWebAuthnChallenge({ challenge: "late", purpose: "authenticate", accountId: null, createdAtMs: 500, expiresAtMs: 800, consumedAtMs: null });
      const left = sqlite.prepare("SELECT challenge FROM webauthn_challenges ORDER BY challenge").all() as { challenge: string }[];
      assert.deepEqual(left.map((r) => r.challenge), ["late"]);
    } finally {
      sqlite.close();
    }
  });

  it("deletes an account with its sessions, passkeys, challenges and sign-in links, idempotently", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      await store.upsertUser({ id: "usr_d", email: "d@example.com", createdAtMs: 1, updatedAtMs: 1 });
      await store.upsertUser({ id: "usr_keep", email: "keep@example.com", createdAtMs: 1, updatedAtMs: 1 });
      await store.insertMagicLink({ tokenHash: "h1", email: "d@example.com", createdAtMs: 1, expiresAtMs: 2, consumedAtMs: null });
      await store.insertMagicLink({ tokenHash: "h2", email: "keep@example.com", createdAtMs: 1, expiresAtMs: 2, consumedAtMs: null });
      await store.insertSession({ id: "s1", accountId: "usr_d", version: 1, createdAtMs: 1, expiresAtMs: 99, revokedAtMs: null });
      await store.insertPasskey({ credentialId: "p1", accountId: "usr_d", publicKeyBase64Url: "a", counter: 0, label: "k", createdAtMs: 1, lastUsedAtMs: null });
      await store.insertWebAuthnChallenge({ challenge: "c1", purpose: "register", accountId: "usr_d", createdAtMs: 1, expiresAtMs: 99, consumedAtMs: null });
      assert.equal(await store.deleteUserCascade("usr_d", "d@example.com"), true);
      assert.equal(await store.getUserById("usr_d"), null);
      assert.equal(await store.getSession("s1"), null);
      assert.equal(await store.getPasskey("p1"), null);
      assert.equal(await store.consumeWebAuthnChallengeAtomic("c1", "register", "usr_d", 2), null);
      const links = sqlite.prepare("SELECT token_hash FROM magic_links ORDER BY token_hash").all() as { token_hash: string }[];
      assert.deepEqual(links.map((r) => r.token_hash), ["h2"]);
      assert.ok(await store.getUserById("usr_keep"));
      assert.equal(await store.deleteUserCascade("usr_d", "d@example.com"), false);
    } finally {
      sqlite.close();
    }
  });
});
