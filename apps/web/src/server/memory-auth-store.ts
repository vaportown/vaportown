// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  err,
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

/**
 * In-memory AuthStorePort used only as a graceful dev-mode fallback
 * when Cloudflare D1 is not bound locally.
 */
export function createInMemoryAuthStore(): AuthStorePort {
  const usersByEmail = new Map<string, UserRecord>();
  const usersById = new Map<AccountId, UserRecord>();
  const magicLinks = new Map<TokenHash, MagicLinkRecord>();
  const sessions = new Map<SessionId, SessionRecord>();
  const passkeys = new Map<CredentialId, PasskeyRecord>();
  const challenges = new Map<string, WebAuthnChallengeRecord>();

  return {
    async getUserByEmail(email: string): Promise<UserRecord | null> {
      return usersByEmail.get(email) ?? null;
    },

    async getUserById(id: AccountId): Promise<UserRecord | null> {
      return usersById.get(id) ?? null;
    },

    async upsertUser(user: UserRecord): Promise<void> {
      const existing = usersByEmail.get(user.email);
      const merged: UserRecord = existing
        ? { ...existing, updatedAtMs: user.updatedAtMs }
        : user;
      usersByEmail.set(merged.email, merged);
      usersById.set(merged.id, merged);
    },

    async countRecentMagicLinks(email: string, sinceMs: number): Promise<number> {
      let count = 0;
      for (const link of magicLinks.values()) {
        if (link.email === email && link.createdAtMs >= sinceMs) {
          count += 1;
        }
      }
      return count;
    },

    async insertMagicLink(record: MagicLinkRecord): Promise<void> {
      magicLinks.set(record.tokenHash, record);
    },

    async consumeMagicLinkAtomic(
      tokenHash: TokenHash,
      nowMs: number,
    ): Promise<Result<MagicLinkRecord, AuthError>> {
      const existing = magicLinks.get(tokenHash);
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
      if (existing.expiresAtMs < nowMs) {
        return err({
          code: "EXPIRED_TOKEN",
          message: "Magic link token has expired.",
        });
      }
      const consumed: MagicLinkRecord = {
        ...existing,
        consumedAtMs: nowMs,
      };
      magicLinks.set(tokenHash, consumed);
      return ok(consumed);
    },

    async insertSession(session: SessionRecord): Promise<void> {
      sessions.set(session.id, session);
    },

    async getSession(sessionId: SessionId): Promise<SessionRecord | null> {
      return sessions.get(sessionId) ?? null;
    },

    async revokeSession(sessionId: SessionId, nowMs: number): Promise<boolean> {
      const existing = sessions.get(sessionId);
      if (!existing || existing.revokedAtMs !== null) {
        return false;
      }
      sessions.set(sessionId, { ...existing, revokedAtMs: nowMs });
      return true;
    },

    async rotateSessionAtomic(
      oldSessionId: SessionId,
      newSession: SessionRecord,
      nowMs: number,
    ): Promise<Result<SessionRecord, AuthError>> {
      const existing = sessions.get(oldSessionId);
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
      if (existing.expiresAtMs < nowMs) {
        return err({
          code: "SESSION_EXPIRED",
          message: "Session has expired.",
        });
      }
      sessions.set(oldSessionId, { ...existing, revokedAtMs: nowMs });
      sessions.set(newSession.id, newSession);
      return ok(newSession);
    },

    async insertPasskey(passkey: PasskeyRecord): Promise<void> {
      passkeys.set(passkey.credentialId, passkey);
    },

    async getPasskey(credentialId: CredentialId): Promise<PasskeyRecord | null> {
      return passkeys.get(credentialId) ?? null;
    },

    async listPasskeysByAccount(
      accountId: AccountId,
    ): Promise<readonly PasskeyRecord[]> {
      const result: PasskeyRecord[] = [];
      for (const pk of passkeys.values()) {
        if (pk.accountId === accountId) {
          result.push(pk);
        }
      }
      return result;
    },

    async updatePasskeyCounterAtomic(
      credentialId: CredentialId,
      expectedMinCounter: number,
      nextCounter: number,
      nowMs: number,
    ): Promise<boolean> {
      const existing = passkeys.get(credentialId);
      if (!existing) {
        return false;
      }
      if (nextCounter === 0 && expectedMinCounter === 0) {
        if (existing.counter !== 0 || typeof existing.verifiedAtMs !== "number") return false;
        passkeys.set(credentialId, { ...existing, lastUsedAtMs: nowMs });
        return true;
      }
      if (nextCounter <= expectedMinCounter || nextCounter <= existing.counter) {
        return false;
      }
      passkeys.set(credentialId, {
        ...existing,
        counter: nextCounter,
        lastUsedAtMs: nowMs,
      });
      return true;
    },

    async insertWebAuthnChallenge(record: WebAuthnChallengeRecord): Promise<void> {
      if (challenges.has(record.challenge)) throw new Error("Duplicate WebAuthn challenge.");
      challenges.set(record.challenge, record);
    },

    async consumeWebAuthnChallengeAtomic(
      challenge: string,
      purpose: WebAuthnChallengePurpose,
      accountId: AccountId | null,
      nowMs: number,
    ): Promise<WebAuthnChallengeRecord | null> {
      const existing = challenges.get(challenge);
      if (!existing || existing.purpose !== purpose || existing.accountId !== accountId || existing.consumedAtMs !== null || existing.expiresAtMs < nowMs) {
        return null;
      }
      const consumed = { ...existing, consumedAtMs: nowMs };
      challenges.set(challenge, consumed);
      return consumed;
    },

    async deleteUserCascade(accountId: AccountId, email: string): Promise<boolean> {
      for (const [hash, link] of magicLinks) if (link.email === email) magicLinks.delete(hash);
      for (const [id, session] of sessions) if (session.accountId === accountId) sessions.delete(id);
      for (const [id, pk] of passkeys) if (pk.accountId === accountId) passkeys.delete(id);
      for (const [id, c] of challenges) if (c.accountId === accountId) challenges.delete(id);
      const user = usersById.get(accountId);
      if (!user) return false;
      usersById.delete(accountId);
      usersByEmail.delete(user.email);
      return true;
    },
  };
}
