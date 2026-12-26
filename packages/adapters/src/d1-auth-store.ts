// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  err,
  isMagicLinkIntent,
  ok,
  type AccountId,
  type AuthError,
  type AuthStorePort,
  type CredentialId,
  type MagicLinkRecord,
  type PasskeyRecord,
  type Result,
  type SessionId,
  type SessionRecord,
  type TokenHash,
  type UserRecord,
  type WebAuthnChallengePurpose,
  type WebAuthnChallengeRecord,
} from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";

const selectUser = `SELECT id, email, created_at_ms AS createdAtMs, updated_at_ms AS updatedAtMs FROM users`;
const selectPasskey = `SELECT credential_id AS credentialId, account_id AS accountId,
  public_key_base64url AS publicKeyBase64Url, counter, label, created_at_ms AS createdAtMs,
  last_used_at_ms AS lastUsedAtMs, verified_at_ms AS verifiedAtMs, algorithm FROM passkeys`;

// Preserve the contract's ordinary records even for drivers returning
// null-prototype SQLite rows.
function record<T extends object>(row: T | null): T | null {
  return row && { ...row };
}

interface MagicLinkSqlRow {
  readonly intent: string | null;
  readonly created_at_ms: number;
  readonly consumed_at_ms: number | null;
  readonly email: string;
  readonly token_hash: string;
  readonly expires_at_ms: number;
}

function mapMagicLinkSqlRow(row: MagicLinkSqlRow): MagicLinkRecord {
  return {
    ...(isMagicLinkIntent(row.intent) ? { intent: row.intent } : {}),
    tokenHash: row.token_hash,
    email: row.email,
    createdAtMs: Number(row.created_at_ms),
    expiresAtMs: Number(row.expires_at_ms),
    consumedAtMs:
      row.consumed_at_ms === null ? null : Number(row.consumed_at_ms),
  };
}

export function createD1AuthStore(d1: D1DatabaseLike): AuthStorePort {
  async function getSession(
    sessionId: SessionId,
  ): Promise<SessionRecord | null> {
    return record(await d1.prepare(`SELECT id, account_id AS accountId, version,
      created_at_ms AS createdAtMs, expires_at_ms AS expiresAtMs, revoked_at_ms AS revokedAtMs
      FROM sessions WHERE id = ? LIMIT 1`).bind(sessionId).first<SessionRecord>());
  }

  return {
    async getUserByEmail(email: string): Promise<UserRecord | null> {
      return record(await d1.prepare(`${selectUser} WHERE email = ? LIMIT 1`).bind(email).first<UserRecord>());
    },

    async getUserById(id: AccountId): Promise<UserRecord | null> {
      return record(await d1.prepare(`${selectUser} WHERE id = ? LIMIT 1`).bind(id).first<UserRecord>());
    },

    async upsertUser(user: UserRecord): Promise<void> {
      await d1.prepare(`INSERT INTO users (id, email, created_at_ms, updated_at_ms)
        VALUES (?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET updated_at_ms = excluded.updated_at_ms`)
        .bind(user.id, user.email, user.createdAtMs, user.updatedAtMs).run();
    },

    async countRecentMagicLinks(
      email: string,
      sinceMs: number,
    ): Promise<number> {
      const row = await d1.prepare("SELECT count(*) AS count FROM magic_links WHERE email = ? AND created_at_ms >= ?")
        .bind(email, sinceMs).first<{ count: number }>();
      return Number(row?.count ?? 0);
    },

    async insertMagicLink(record: MagicLinkRecord): Promise<void> {
      await d1.prepare(`INSERT INTO magic_links (token_hash, intent, email, created_at_ms, expires_at_ms, consumed_at_ms)
        VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(record.tokenHash, record.intent ?? null, record.email, record.createdAtMs, record.expiresAtMs, record.consumedAtMs)
        .run();
    },

    async consumeMagicLinkAtomic(
      tokenHash: TokenHash,
      nowMs: number,
    ): Promise<Result<MagicLinkRecord, AuthError>> {
      const updated = await d1
        .prepare(
          `UPDATE magic_links
           SET consumed_at_ms = ?
           WHERE token_hash = ?
             AND consumed_at_ms IS NULL
             AND expires_at_ms > ?
           RETURNING token_hash, email, created_at_ms, expires_at_ms, consumed_at_ms, intent`,
        )
        .bind(nowMs, tokenHash, nowMs)
        .first<MagicLinkSqlRow>();

      if (updated) {
        return ok(mapMagicLinkSqlRow(updated));
      }

      const existing = await d1.prepare(`SELECT consumed_at_ms AS consumedAtMs, expires_at_ms AS expiresAtMs
        FROM magic_links WHERE token_hash = ? LIMIT 1`)
        .bind(tokenHash).first<Pick<MagicLinkRecord, "consumedAtMs" | "expiresAtMs">>();

      if (!existing) {
        return err({
          code: "INVALID_TOKEN",
          message: "Magic link token was not found.",
        });
      }

      if (existing.consumedAtMs !== null) {
        return err({
          code: "TOKEN_ALREADY_USED",
          message: "Magic link token has already been used.",
        });
      }

      if (existing.expiresAtMs <= nowMs) {
        return err({
          code: "EXPIRED_TOKEN",
          message: "Magic link token has expired.",
        });
      }

      return err({
        code: "TOKEN_ALREADY_USED",
        message: "Magic link token could not be consumed.",
      });
    },

    async insertSession(session: SessionRecord): Promise<void> {
      await d1.prepare(`INSERT INTO sessions (id, account_id, version, created_at_ms, expires_at_ms, revoked_at_ms)
        VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(session.id, session.accountId, session.version, session.createdAtMs, session.expiresAtMs, session.revokedAtMs)
        .run();
    },

    getSession,

    async revokeSession(
      sessionId: SessionId,
      nowMs: number,
    ): Promise<boolean> {
      const result = await d1
        .prepare(
          `UPDATE sessions
           SET revoked_at_ms = ?
           WHERE id = ?
             AND revoked_at_ms IS NULL`,
        )
        .bind(nowMs, sessionId)
        .run();

      return (result.meta.changes ?? 0) > 0;
    },

    async rotateSessionAtomic(
      oldSessionId: SessionId,
      newSession: SessionRecord,
      nowMs: number,
    ): Promise<Result<SessionRecord, AuthError>> {
      const revokeStmt = d1
        .prepare(
          `UPDATE sessions
           SET revoked_at_ms = ?
           WHERE id = ?
             AND account_id = ?
             AND revoked_at_ms IS NULL
             AND expires_at_ms > ?`,
        )
        .bind(nowMs, oldSessionId, newSession.accountId, nowMs);

      const insertStmt = d1
        .prepare(
          `INSERT INTO sessions (id, account_id, version, created_at_ms, expires_at_ms, revoked_at_ms)
           SELECT ?, ?, ?, ?, ?, ?
           WHERE changes() = 1`,
        )
        .bind(
          newSession.id,
          newSession.accountId,
          newSession.version,
          newSession.createdAtMs,
          newSession.expiresAtMs,
          newSession.revokedAtMs,
        );

      const [revokeRes, insertRes] = await d1.batch([revokeStmt, insertStmt]);

      if (
        (revokeRes?.meta.changes ?? 0) === 1 &&
        (insertRes?.meta.changes ?? 0) === 1
      ) {
        return ok(newSession);
      }

      const existing = await getSession(oldSessionId);
      if (!existing) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Session was not found.",
        });
      }

      if (existing.revokedAtMs !== null) {
        return err({
          code: "SESSION_REVOKED",
          message: "Session has already been revoked.",
        });
      }

      if (existing.expiresAtMs <= nowMs) {
        return err({
          code: "SESSION_EXPIRED",
          message: "Session has expired.",
        });
      }

      return err({
        code: "SESSION_REVOKED",
        message: "Session could not be rotated.",
      });
    },

    async insertPasskey(passkey: PasskeyRecord): Promise<void> {
      await d1.prepare(`INSERT INTO passkeys (credential_id, account_id, public_key_base64url, counter, label,
        created_at_ms, last_used_at_ms, verified_at_ms, algorithm) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(passkey.credentialId, passkey.accountId, passkey.publicKeyBase64Url, passkey.counter, passkey.label,
          passkey.createdAtMs, passkey.lastUsedAtMs, passkey.verifiedAtMs ?? null, passkey.algorithm ?? null)
        .run();
    },

    async getPasskey(
      credentialId: CredentialId,
    ): Promise<PasskeyRecord | null> {
      return record(await d1.prepare(`${selectPasskey} WHERE credential_id = ? LIMIT 1`)
        .bind(credentialId).first<PasskeyRecord>());
    },

    async listPasskeysByAccount(
      accountId: AccountId,
    ): Promise<readonly PasskeyRecord[]> {
      const rows = await d1.prepare(`${selectPasskey} WHERE account_id = ?`).bind(accountId).all<PasskeyRecord>();
      return rows.results.map(row => ({ ...row }));
    },

    async updatePasskeyCounterAtomic(
      credentialId: CredentialId,
      expectedMinCounter: number,
      nextCounter: number,
      nowMs: number,
    ): Promise<boolean> {
      const zeroCounter = nextCounter === 0 && expectedMinCounter === 0;
      if (!zeroCounter && nextCounter <= expectedMinCounter) {
        return false;
      }

      const result = zeroCounter
        ? await d1
            .prepare(
              `UPDATE passkeys
               SET last_used_at_ms = ?
               WHERE credential_id = ?
                 AND counter = 0
                 AND verified_at_ms IS NOT NULL`,
            )
            .bind(nowMs, credentialId)
            .run()
        : await d1
            .prepare(
              `UPDATE passkeys
               SET counter = ?, last_used_at_ms = ?
               WHERE credential_id = ?
                 AND counter >= ?
                 AND counter < ?`,
            )
            .bind(nextCounter, nowMs, credentialId, expectedMinCounter, nextCounter)
            .run();

      return (result.meta.changes ?? 0) > 0;
    },

    async insertWebAuthnChallenge(record: WebAuthnChallengeRecord): Promise<void> {
      await d1.prepare(`INSERT INTO webauthn_challenges (challenge, purpose, account_id,
        created_at_ms, expires_at_ms, consumed_at_ms) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(record.challenge, record.purpose, record.accountId, record.createdAtMs, record.expiresAtMs, record.consumedAtMs)
        .run();
      // Opportunistic, bounded cleanup of every expired challenge, consumed or not.
      await d1
        .prepare(
          `DELETE FROM webauthn_challenges WHERE challenge IN (
             SELECT challenge FROM webauthn_challenges WHERE expires_at_ms < ? LIMIT 100)`,
        )
        .bind(record.createdAtMs)
        .run();
    },

    async consumeWebAuthnChallengeAtomic(
      challenge: string,
      purpose: WebAuthnChallengePurpose,
      accountId: AccountId | null,
      nowMs: number,
    ): Promise<WebAuthnChallengeRecord | null> {
      const row = await d1
        .prepare(
          `UPDATE webauthn_challenges
           SET consumed_at_ms = ?
           WHERE challenge = ?
             AND purpose = ?
             AND account_id IS ?
             AND consumed_at_ms IS NULL
             AND expires_at_ms >= ?
           RETURNING challenge, purpose, account_id, created_at_ms, expires_at_ms, consumed_at_ms`,
        )
        .bind(nowMs, challenge, purpose, accountId, nowMs)
        .first<{
          challenge: string;
          purpose: string;
          account_id: string | null;
          created_at_ms: number;
          expires_at_ms: number;
          consumed_at_ms: number | null;
        }>();
      if (!row || (row.purpose !== "register" && row.purpose !== "authenticate")) return null;
      return {
        challenge: row.challenge,
        purpose: row.purpose,
        accountId: row.account_id ?? null,
        createdAtMs: Number(row.created_at_ms),
        expiresAtMs: Number(row.expires_at_ms),
        consumedAtMs: row.consumed_at_ms === null ? null : Number(row.consumed_at_ms),
      };
    },

    // spec[impl identity.delete.effects]
    async deleteUserCascade(accountId: AccountId, email: string): Promise<boolean> {
      // Child rows are also removed by ON DELETE CASCADE; deleting them
      // explicitly in the same transaction does not depend on that pragma.
      const children = [
        "sessions", "passkeys", "webauthn_challenges", "subscriptions", "checkout_attempts",
        "device_auth_codes", "devices", "user_sync_databases", "enterprise_calls", "iphone_beta_requests", "hosted_field_boards",
      ];
      const results = await d1.batch([
        d1.prepare("DELETE FROM magic_links WHERE email = ?").bind(email),
        ...children.map((table) => d1.prepare(`DELETE FROM ${table} WHERE account_id = ?`).bind(accountId)),
        d1.prepare("DELETE FROM users WHERE id = ?").bind(accountId),
      ]);
      return (results[results.length - 1]?.meta.changes ?? 0) > 0;
    },
  };
}
