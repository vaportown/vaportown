// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { parseSeeds } from "../support/dst-seeds.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import {
  err,
  ok,
  type AccountId,
  type AuthError,
  type AuthMachineState,
  type AuthPolicy,
  type AuthStorePort,
  type ClockPort,
  type CredentialId,
  type CryptoPort,
  type EmailMessage,
  type EmailPort,
  type MagicLinkRecord,
  type PasskeyRecord,
  type Result,
  type RngPort,
  type SessionId,
  type SessionRecord,
  type UserRecord,
  type WebAuthnChallengePurpose,
  type WebAuthnChallengeRecord,
} from "@vaportown/contracts";
import { createWebAuthnCryptoAdapter } from "@vaportown/adapters";
import { createSoftwareAuthenticator, type SoftwareAuthenticator } from "../support/webauthn-authenticator.ts";
import {
  checkAuthInvariants,
  createAuthService,
  createEmptyAuthState,
} from "@vaportown/domain";

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class VirtualClock implements ClockPort {
  private currentMs: number;

  constructor(startMs = 1_700_000_000_000) {
    this.currentMs = startMs;
  }

  nowMs(): number {
    return this.currentMs;
  }

  advance(deltaMs: number): void {
    this.currentMs += Math.max(0, Math.floor(deltaMs));
  }
}

class FaultInjectingStore implements AuthStorePort {
  private readonly usersByEmail = new Map<string, UserRecord>();
  private readonly usersById = new Map<AccountId, UserRecord>();
  private readonly tokensByHash = new Map<string, MagicLinkRecord>();
  private readonly sessionsById = new Map<SessionId, SessionRecord>();
  private readonly passkeysById = new Map<CredentialId, PasskeyRecord>();
  private readonly requestTimestampsByEmail = new Map<string, number[]>();
  private readonly challenges = new Map<string, WebAuthnChallengeRecord>();

  constructor(private readonly rand: () => number) {}

  private async maybeYield(): Promise<void> {
    if (this.rand() < 0.35) {
      await Promise.resolve();
    }
  }

  snapshot(): AuthMachineState {
    const usersByEmail: Record<string, UserRecord> = {};
    for (const [k, v] of this.usersByEmail) usersByEmail[k] = { ...v };

    const tokensByHash: Record<string, MagicLinkRecord> = {};
    for (const [k, v] of this.tokensByHash) tokensByHash[k] = { ...v };

    const sessionsById: Record<string, SessionRecord> = {};
    for (const [k, v] of this.sessionsById) sessionsById[k] = { ...v };

    const passkeysById: Record<string, PasskeyRecord> = {};
    for (const [k, v] of this.passkeysById) passkeysById[k] = { ...v };

    const requestTimestampsByEmail: Record<string, readonly number[]> = {};
    for (const [k, v] of this.requestTimestampsByEmail) {
      requestTimestampsByEmail[k] = [...v];
    }

    return {
      usersByEmail,
      tokensByHash,
      sessionsById,
      passkeysById,
      requestTimestampsByEmail,
    };
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    await this.maybeYield();
    return this.usersByEmail.get(email) ?? null;
  }

  async getUserById(id: AccountId): Promise<UserRecord | null> {
    await this.maybeYield();
    return this.usersById.get(id) ?? null;
  }

  async upsertUser(user: UserRecord): Promise<void> {
    await this.maybeYield();
    this.usersByEmail.set(user.email, user);
    this.usersById.set(user.id, user);
  }

  async countRecentMagicLinks(email: string, sinceMs: number): Promise<number> {
    await this.maybeYield();
    const list = this.requestTimestampsByEmail.get(email) ?? [];
    let count = 0;
    for (const ts of list) {
      if (ts >= sinceMs) count++;
    }
    return count;
  }

  async insertMagicLink(record: MagicLinkRecord): Promise<void> {
    await this.maybeYield();
    this.tokensByHash.set(record.tokenHash, record);
    const list = this.requestTimestampsByEmail.get(record.email) ?? [];
    list.push(record.createdAtMs);
    this.requestTimestampsByEmail.set(record.email, list);
  }

  async consumeMagicLinkAtomic(
    tokenHash: string,
    nowMs: number,
  ): Promise<Result<MagicLinkRecord, AuthError>> {
    await this.maybeYield();
    const rec = this.tokensByHash.get(tokenHash);
    if (!rec) {
      return err({ code: "INVALID_TOKEN", message: "Magic link token not found." });
    }
    if (rec.consumedAtMs !== null) {
      return err({ code: "TOKEN_ALREADY_USED", message: "Magic link already consumed." });
    }
    if (nowMs >= rec.expiresAtMs) {
      return err({ code: "EXPIRED_TOKEN", message: "Magic link expired." });
    }
    const consumed: MagicLinkRecord = { ...rec, consumedAtMs: nowMs };
    this.tokensByHash.set(tokenHash, consumed);
    return ok(consumed);
  }

  async insertSession(session: SessionRecord): Promise<void> {
    await this.maybeYield();
    this.sessionsById.set(session.id, session);
  }

  async getSession(sessionId: SessionId): Promise<SessionRecord | null> {
    await this.maybeYield();
    return this.sessionsById.get(sessionId) ?? null;
  }

  async revokeSession(sessionId: SessionId, nowMs: number): Promise<boolean> {
    await this.maybeYield();
    const session = this.sessionsById.get(sessionId);
    if (!session || session.revokedAtMs !== null) {
      return false;
    }
    this.sessionsById.set(sessionId, { ...session, revokedAtMs: nowMs });
    return true;
  }

  async rotateSessionAtomic(
    oldSessionId: SessionId,
    newSession: SessionRecord,
    nowMs: number,
  ): Promise<Result<SessionRecord, AuthError>> {
    await this.maybeYield();
    const existing = this.sessionsById.get(oldSessionId);
    if (!existing) {
      return err({ code: "SESSION_NOT_FOUND", message: "Session not found." });
    }
    if (existing.revokedAtMs !== null) {
      return err({ code: "SESSION_REVOKED", message: "Session already revoked." });
    }
    if (nowMs >= existing.expiresAtMs) {
      return err({ code: "SESSION_EXPIRED", message: "Session expired." });
    }
    this.sessionsById.set(oldSessionId, { ...existing, revokedAtMs: nowMs });
    this.sessionsById.set(newSession.id, newSession);
    return ok(newSession);
  }

  async insertPasskey(passkey: PasskeyRecord): Promise<void> {
    await this.maybeYield();
    this.passkeysById.set(passkey.credentialId, passkey);
  }

  async getPasskey(credentialId: CredentialId): Promise<PasskeyRecord | null> {
    await this.maybeYield();
    return this.passkeysById.get(credentialId) ?? null;
  }

  async listPasskeysByAccount(accountId: AccountId): Promise<readonly PasskeyRecord[]> {
    await this.maybeYield();
    return [...this.passkeysById.values()].filter((p) => p.accountId === accountId);
  }

  async updatePasskeyCounterAtomic(
    credentialId: CredentialId,
    expectedMinCounter: number,
    nextCounter: number,
    nowMs: number,
  ): Promise<boolean> {
    await this.maybeYield();
    const existing = this.passkeysById.get(credentialId);
    if (!existing || existing.counter !== expectedMinCounter) return false;
    const zero = nextCounter === 0 && expectedMinCounter === 0 && typeof existing.verifiedAtMs === "number";
    if (!zero && nextCounter <= existing.counter) return false;
    this.passkeysById.set(credentialId, {
      ...existing,
      counter: nextCounter,
      lastUsedAtMs: nowMs,
    });
    return true;
  }

  async insertWebAuthnChallenge(record: WebAuthnChallengeRecord): Promise<void> {
    await this.maybeYield();
    if (this.challenges.has(record.challenge)) throw new Error("duplicate challenge");
    this.challenges.set(record.challenge, record);
  }

  async consumeWebAuthnChallengeAtomic(
    challenge: string,
    purpose: WebAuthnChallengePurpose,
    accountId: string | null,
    nowMs: number,
  ): Promise<WebAuthnChallengeRecord | null> {
    await this.maybeYield();
    const rec = this.challenges.get(challenge);
    if (!rec || rec.purpose !== purpose || rec.accountId !== accountId || rec.consumedAtMs !== null || rec.expiresAtMs < nowMs) return null;
    const consumed = { ...rec, consumedAtMs: nowMs };
    this.challenges.set(challenge, consumed);
    return consumed;
  }

  async deleteUserCascade(): Promise<boolean> {
    throw new Error("not exercised by the auth DST");
  }
}

class FaultInjectingEmailPort implements EmailPort {
  public sentCount = 0;
  public failedCount = 0;

  constructor(
    private readonly rand: () => number,
    private readonly failureRate = 0.2,
  ) {}

  async send(_message: EmailMessage): Promise<Result<{ readonly messageId: string }, AuthError>> {
    if (this.rand() < this.failureRate) {
      this.failedCount++;
      return err({
        code: "EMAIL_DELIVERY_FAILED",
        message: "Simulated transient email outage",
      });
    }
    this.sentCount++;
    return ok({ messageId: `dst_msg_${this.sentCount}` });
  }
}

let passkeySignIns = 0;

async function runDstSeed(seed: number): Promise<void> {
  const rand = createMulberry32(seed);
  const clock = new VirtualClock(1_700_000_000_000 + seed * 1_000);
  const store = new FaultInjectingStore(rand);
  const emailPort = new FaultInjectingEmailPort(rand, 0.18);

  let rngCounter = 0;
  const rng: RngPort = {
    randomId: (prefix) => `${prefix}_${seed}_${++rngCounter}`,
    randomTokenHex: (bytes = 32) => {
      const hex = Math.floor(rand() * 0xffffffff)
        .toString(16)
        .padStart(8, "0");
      return `${seed}_${++rngCounter}_${hex}_${"f".repeat(Math.min(16, bytes))}`;
    },
  };
  const crypto: CryptoPort = {
    sha256Hex: async (input) => createHash("sha256").update(input).digest("hex"),
  };

  const policy: AuthPolicy = {
    magicLinkTtlMs: 30_000,
    sessionTtlMs: 120_000,
    maxRequestsPerWindow: 3,
    rateLimitWindowMs: 45_000,
  };

  const service = createAuthService({
    store,
    email: emailPort,
    clock,
    rng,
    crypto,
    config: {
      appOrigin: "https://vaportown.dev",
      emailFrom: "auth@vaportown.dev",
      authMode: "dev",
    },
    policy,
    webauthn: createWebAuthnCryptoAdapter(),
  });
  const ORIGIN = "https://vaportown.dev";
  const authenticators = new Map<CredentialId, SoftwareAuthenticator>();

  const emails = ["alice@vaportown.dev", "bob@vaportown.dev", "carol@vaportown.dev"];
  const knownTokens: string[] = [];
  const knownAccounts = new Set<AccountId>();
  const knownSessions: SessionId[] = [];
  const knownPasskeys = new Map<CredentialId, number>();

  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;

  let prevState = createEmptyAuthState();
  const ticks = 45;

  for (let tick = 0; tick < ticks; tick++) {
    const action = Math.floor(rand() * 9);

    switch (action) {
      case 0: {
        // Request magic link (includes transient email failures & rate limit hits)
        const target = pick(emails);
        const res = await service.requestMagicLink(target);
        if (res.ok && res.value.devToken) {
          knownTokens.push(res.value.devToken);
        }
        break;
      }

      case 1: {
        // Rate-limit burst on a single email
        const target = pick(emails);
        const results = await Promise.all([
          service.requestMagicLink(target),
          service.requestMagicLink(target),
          service.requestMagicLink(target),
          service.requestMagicLink(target),
        ]);
        for (const r of results) {
          if (r.ok && r.value.devToken) {
            knownTokens.push(r.value.devToken);
          }
        }
        break;
      }

      case 2: {
        // Concurrent / duplicate magic-link clicks on the same token
        if (knownTokens.length === 0) break;
        const token = pick(knownTokens);
        const [a, b] = await Promise.all([
          service.verifyMagicLink(token),
          service.verifyMagicLink(token),
        ]);
        const successes = [a, b].filter((r) => r.ok);
        assert.ok(
          successes.length <= 1,
          `DST_SEED=${seed} tick=${tick}: duplicate magic-link click succeeded twice!`,
        );
        for (const r of [a, b]) {
          if (r.ok) {
            knownAccounts.add(r.value.user.id);
            knownSessions.push(r.value.session.id);
          }
        }
        break;
      }

      case 3: {
        // Clock jump (sometimes past magic-link TTL or session TTL)
        const jumpMs = rand() < 0.35 ? 150_000 : Math.floor(rand() * 35_000);
        clock.advance(jumpMs);
        break;
      }

      case 4: {
        // Register a passkey for an existing account; sometimes forge the origin.
        if (knownAccounts.size === 0) break;
        const accountId = pick([...knownAccounts]);
        const options = await service.beginPasskeyRegistration(accountId);
        if (!options.ok) break;
        const auth = await createSoftwareAuthenticator({ counter: rand() < 0.3 ? "zero" : "increment" });
        const forged = rand() < 0.25;
        const credential = await auth.register(options.value, ORIGIN, forged ? { origin: "https://evil.example" } : {});
        if (rand() < 0.3) clock.advance(rand() < 0.5 ? 400_000 : 1_000); // sometimes past the challenge TTL
        const reg = await service.finishPasskeyRegistration(accountId, credential, "Device");
        if (forged) {
          assert.equal(reg.ok, false, `DST_SEED=${seed} tick=${tick}: forged-origin registration accepted!`);
        }
        if (reg.ok) {
          assert.equal(reg.value.credentialId, auth.credentialId);
          knownPasskeys.set(reg.value.credentialId, 0);
          authenticators.set(reg.value.credentialId, auth);
        }
        break;
      }

      case 5: {
        // Passkey sign-in: genuine, replayed (raced), forged signature, or stale counter.
        if (knownPasskeys.size === 0) break;
        const credId = pick([...knownPasskeys.keys()]);
        const auth = authenticators.get(credId)!;
        const options = await service.beginPasskeySignIn();
        if (!options.ok) break;
        const mode = Math.floor(rand() * 4);
        const forger = mode === 2 ? await createSoftwareAuthenticator() : undefined;
        const credential = await auth.authenticate(options.value, ORIGIN,
          mode === 2 ? { signWith: forger! } : mode === 3 ? { signCount: knownPasskeys.get(credId) ?? 0 } : {});
        const [a, b] = await Promise.all([
          service.finishPasskeySignIn(credential),
          service.finishPasskeySignIn(credential),
        ]);
        const successes = [a, b].filter((r) => r.ok);
        assert.ok(successes.length <= 1, `DST_SEED=${seed} tick=${tick}: one challenge signed in twice!`);
        if (mode === 2) {
          assert.equal(successes.length, 0, `DST_SEED=${seed} tick=${tick}: forged passkey signature accepted!`);
        }
        const stored = knownPasskeys.get(credId) ?? 0;
        if (mode === 3 && stored > 0) {
          assert.equal(successes.length, 0, `DST_SEED=${seed} tick=${tick}: passkey counter replay accepted!`);
        }
        for (const r of [a, b]) {
          if (r.ok) {
            assert.ok(r.value.passkey.counter > stored || (stored === 0 && r.value.passkey.counter === 0),
              `DST_SEED=${seed} tick=${tick}: counter did not advance`);
            knownPasskeys.set(credId, r.value.passkey.counter);
            knownSessions.push(r.value.session.id);
            passkeySignIns++;
          }
        }
        break;
      }

      case 6: {
        // Concurrent session rotation race
        if (knownSessions.length === 0) break;
        const sessionId = pick(knownSessions);
        const [a, b] = await Promise.all([
          service.rotateSession(sessionId),
          service.rotateSession(sessionId),
        ]);
        const successes = [a, b].filter((r) => r.ok);
        assert.ok(
          successes.length <= 1,
          `DST_SEED=${seed} tick=${tick}: concurrent session rotation succeeded twice!`,
        );
        for (const r of [a, b]) {
          if (r.ok) {
            knownSessions.push(r.value.id);
          }
        }
        break;
      }

      case 7: {
        // Revoke session and verify subsequent lookup fails
        if (knownSessions.length === 0) break;
        const sessionId = pick(knownSessions);
        const rev = await service.revokeSession(sessionId);
        if (rev.ok) {
          const lookup = await service.getSessionUser(sessionId);
          assert.equal(
            lookup.ok,
            false,
            `DST_SEED=${seed} tick=${tick}: revoked session returned active user!`,
          );
          if (!lookup.ok) {
            assert.equal(lookup.error.code, "SESSION_REVOKED");
          }
        }
        break;
      }

      default: {
        // Inspect a known session
        if (knownSessions.length === 0) break;
        const sessionId = pick(knownSessions);
        await service.getSessionUser(sessionId);
        break;
      }
    }

    const nextState = store.snapshot();
    const inv = checkAuthInvariants(nextState, prevState);
    assert.equal(
      inv.ok,
      true,
      `DST_SEED=${seed} tick=${tick} invariant failure: ${inv.violations.join("; ")}`,
    );
    prevState = nextState;
  }
}

describe("auth deterministic simulation testing (DST)", () => {
  const seeds = parseSeeds();

  it(`holds all invariants across ${seeds.length} deterministic seed(s)`, async () => {
    for (const seed of seeds) {
      await runDstSeed(seed);
    }
    if (seeds.length > 5) assert.ok(passkeySignIns > 0, "the simulation never completed a genuine passkey sign-in");
  });
});
