// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export type AccountId = string;
export type SessionId = string;
export type TokenHash = string;
export type CredentialId = string;

export interface UserRecord {
  readonly email: string;
  readonly updatedAtMs: number;
  readonly createdAtMs: number;
  readonly id: AccountId;
}

export type MagicLinkIntent = "account" | "enterprise" | "iphone_beta";

export function isMagicLinkIntent(value: unknown): value is MagicLinkIntent {
  return value === "account" || value === "enterprise" || value === "iphone_beta";
}

/** The only hint a Field sign-in link can carry. It cannot authorize a purchase. */
export function fieldPlan(value: unknown): "annual" | "monthly" | undefined {
  return value === "monthly" || value === "annual" ? value : undefined;
}

export interface MagicLinkRecord {
  readonly tokenHash: TokenHash;
  readonly intent?: MagicLinkIntent;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
  readonly email: string;
  readonly consumedAtMs: number | null;
}

export interface SessionRecord {
  readonly expiresAtMs: number;
  readonly revokedAtMs: number | null;
  readonly id: SessionId;
  readonly version: number;
  readonly createdAtMs: number;
  readonly accountId: AccountId;
}

export interface PasskeyRecord {
  readonly credentialId: CredentialId;
  readonly accountId: AccountId;
  readonly publicKeyBase64Url: string;
  readonly counter: number;
  readonly label: string;
  readonly createdAtMs: number;
  readonly lastUsedAtMs: number | null;
  /**
   * Set only when the server verified a WebAuthn attestation for this credential
   * against a server-issued challenge. Rows without it (registered before
   * verification existed) are kept but can never sign in.
   */
  readonly verifiedAtMs?: number | null;
  /** COSE algorithm of the stored public key (-7 ES256, -257 RS256). */
  readonly algorithm?: number | null;
}

export type WebAuthnChallengePurpose = "register" | "authenticate";

/** A server-issued, single-use WebAuthn challenge bound to one purpose. */
export interface WebAuthnChallengeRecord {
  /** base64url of 32 random bytes; also the primary key. */
  readonly challenge: string;
  readonly purpose: WebAuthnChallengePurpose;
  /** Account the registration challenge belongs to; null for sign-in. */
  readonly accountId: AccountId | null;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
  readonly consumedAtMs: number | null;
}

export type AuthErrorCode =
  | "PASSKEY_CHALLENGE_INVALID"
  | "SESSION_EXPIRED"
  | "INVALID_EMAIL"
  | "PASSKEY_NOT_FOUND"
  | "PASSKEY_COUNTER_REPLAY"
  | "RATE_LIMITED"
  | "SESSION_NOT_FOUND"
  | "SESSION_REVOKED"
  | "INVALID_TOKEN"
  | "TOKEN_ALREADY_USED"
  | "EXPIRED_TOKEN"
  | "PASSKEY_ALREADY_REGISTERED"
  | "EMAIL_DELIVERY_FAILED"
  | "PASSKEY_VERIFICATION_FAILED";

export interface AuthError {
  readonly code: AuthErrorCode;
  readonly message: string;
}

export type Result<T, E = AuthError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });

export interface AuthPolicy {
  readonly rateLimitWindowMs: number;
  readonly sessionTtlMs: number;
  readonly maxRequestsPerWindow: number;
  readonly magicLinkTtlMs: number;
}

export const DEFAULT_AUTH_POLICY: AuthPolicy = {
  magicLinkTtlMs: 15 * 60 * 1000,
  sessionTtlMs: 30 * 24 * 60 * 60 * 1000,
  maxRequestsPerWindow: 5,
  rateLimitWindowMs: 10 * 60 * 1000,
};

/**
 * Pure state-machine representation mirrored 1:1 in specs/tla/AuthProtocol.tla
 * and specs/lean/VaporTown/Auth.lean for differential PBT & DST verification.
 */
export interface AuthMachineState {
  readonly usersByEmail: Readonly<Record<string, UserRecord>>;
  readonly sessionsById: Readonly<Record<SessionId, SessionRecord>>;
  readonly tokensByHash: Readonly<Record<TokenHash, MagicLinkRecord>>;
  readonly requestTimestampsByEmail: Readonly<Record<string, readonly number[]>>;
  readonly passkeysById: Readonly<Record<CredentialId, PasskeyRecord>>;
}

export type AuthCommand =
  | {
      readonly type: "IssueMagicLink";
      readonly email: string;
      readonly tokenHash: TokenHash;
      readonly nowMs: number;
    }
  | {
      readonly type: "VerifyMagicLink";
      readonly tokenHash: TokenHash;
      readonly newAccountId: AccountId;
      readonly newSessionId: SessionId;
      readonly nowMs: number;
    }
  | {
      readonly type: "RegisterPasskey";
      readonly accountId: AccountId;
      readonly credentialId: CredentialId;
      readonly publicKeyBase64Url: string;
      readonly label: string;
      readonly nowMs: number;
    }
  | {
      readonly type: "VerifyPasskey";
      readonly credentialId: CredentialId;
      readonly nextCounter: number;
      readonly newSessionId: SessionId;
      readonly nowMs: number;
    }
  | {
      readonly type: "RotateSession";
      readonly sessionId: SessionId;
      readonly replacementSessionId: SessionId;
      readonly nowMs: number;
    }
  | {
      readonly type: "RevokeSession";
      readonly sessionId: SessionId;
      readonly nowMs: number;
    };

export interface EmailMessage {
  /** Left out when the message is only text. */
  readonly html?: string;
  readonly from: string;
  readonly fromName?: string;
  readonly to: string;
  /** One address, without a name, for answers that shouldn't go to `from`. */
  readonly replyTo?: string;
  readonly text: string;
  readonly subject: string;
}

export interface ClockPort {
  nowMs(): number;
}

export interface RngPort {
  randomId(prefix: string): string;
  randomTokenHex(bytes?: number): string;
}

export interface CryptoPort {
  sha256Hex(input: string): Promise<string>;
}

/** COSE public key parameters the WebAuthn verifier accepts. */
export type WebAuthnPublicKey =
  | { readonly alg: -7; readonly kty: 2; readonly crv: 1; readonly x: Uint8Array; readonly y: Uint8Array }
  | { readonly alg: -257; readonly kty: 3; readonly n: Uint8Array; readonly e: Uint8Array };

/** Byte-level primitives the pure WebAuthn verifier needs (WebCrypto in production). */
export interface WebAuthnCryptoPort {
  sha256(data: Uint8Array): Promise<Uint8Array>;
  /**
   * Verify a WebAuthn assertion signature. `signature` is in the authenticator's
   * wire format (ASN.1 DER for ES256, PKCS#1 v1.5 for RS256).
   */
  verifySignature(
    key: WebAuthnPublicKey,
    signedData: Uint8Array,
    signature: Uint8Array,
  ): Promise<boolean>;
}

export interface EmailPort {
  send(message: EmailMessage): Promise<Result<{ readonly messageId: string }, AuthError>>;
}

export interface AuthStorePort {
  getUserByEmail(email: string): Promise<UserRecord | null>;
  getUserById(id: AccountId): Promise<UserRecord | null>;
  upsertUser(user: UserRecord): Promise<void>;
  countRecentMagicLinks(email: string, sinceMs: number): Promise<number>;
  insertMagicLink(record: MagicLinkRecord): Promise<void>;
  consumeMagicLinkAtomic(
    tokenHash: TokenHash,
    nowMs: number,
  ): Promise<Result<MagicLinkRecord, AuthError>>;
  insertSession(session: SessionRecord): Promise<void>;
  getSession(sessionId: SessionId): Promise<SessionRecord | null>;
  revokeSession(sessionId: SessionId, nowMs: number): Promise<boolean>;
  rotateSessionAtomic(
    oldSessionId: SessionId,
    newSession: SessionRecord,
    nowMs: number,
  ): Promise<Result<SessionRecord, AuthError>>;
  insertPasskey(passkey: PasskeyRecord): Promise<void>;
  getPasskey(credentialId: CredentialId): Promise<PasskeyRecord | null>;
  listPasskeysByAccount(accountId: AccountId): Promise<readonly PasskeyRecord[]>;
  /**
   * Record a verified assertion. Succeeds iff the stored counter still equals
   * `expectedCounter` and either `nextCounter > expectedCounter`, or both are 0
   * (authenticators that never implement a signature counter).
   */
  updatePasskeyCounterAtomic(
    credentialId: CredentialId,
    expectedMinCounter: number,
    nextCounter: number,
    nowMs: number,
  ): Promise<boolean>;
  insertWebAuthnChallenge(record: WebAuthnChallengeRecord): Promise<void>;
  /**
   * Atomically consume an unexpired, unconsumed challenge of the given purpose
   * that is bound to `accountId` (null for sign-in challenges). A challenge
   * presented by another account is left untouched.
   */
  consumeWebAuthnChallengeAtomic(
    challenge: string,
    purpose: WebAuthnChallengePurpose,
    accountId: AccountId | null,
    nowMs: number,
  ): Promise<WebAuthnChallengeRecord | null>;
  /**
   * Delete the account row (sessions, passkeys, challenges, subscriptions,
   * devices and pairing codes cascade) and the email's sign-in links.
   * Returns false when no such account existed (a completed earlier attempt).
   */
  deleteUserCascade(accountId: AccountId, email: string): Promise<boolean>;
}
