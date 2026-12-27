// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  DEFAULT_AUTH_POLICY,
  fieldPlan,
  err,
  ok,
  trimSlashes,
  type AccountId,
  type AuthError,
  type AuthPolicy,
  type AuthStorePort,
  type ClockPort,
  type CredentialId,
  type CryptoPort,
  type EmailPort,
  type MagicLinkIntent,
  type MagicLinkRecord,
  type PasskeyRecord,
  type Result,
  type RngPort,
  type RuntimeConfig,
  type SessionId,
  type SessionRecord,
  type UserRecord,
  type WebAuthnCryptoPort,
} from "@vaportown/contracts";
import { isValidEmail, normalizeEmail } from "./email-address.js";
import { renderMagicLinkEmail } from "./email-templates.js";
import {
  WEBAUTHN_SUPPORTED_ALGORITHMS,
  base64UrlToBytes,
  bytesToBase64Url,
  challengeFromClientData,
  parseAuthenticationCredentialJSON,
  parseRegistrationCredentialJSON,
  utf8Bytes,
  verifyAuthenticationCredential,
  verifyRegistrationCredential,
  type WebAuthnExpectations,
} from "./webauthn.js";

/** Server-issued WebAuthn challenges are single use and short lived. */
export const PASSKEY_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const PASSKEY_RP_NAME = "Vapor";

export interface AuthServiceDeps {
  readonly store: AuthStorePort;
  readonly email: EmailPort;
  readonly clock: ClockPort;
  readonly rng: RngPort;
  readonly crypto: CryptoPort;
  readonly config: RuntimeConfig;
  readonly policy?: AuthPolicy;
  /** Required for passkeys; without it every passkey ceremony is refused. */
  readonly webauthn?: WebAuthnCryptoPort;
}

/** JSON-safe `PublicKeyCredentialCreationOptions` for `navigator.credentials.create`. */
export interface PasskeyRegistrationOptions {
  readonly challenge: string;
  readonly pubKeyCredParams: readonly { readonly type: "public-key"; readonly alg: number }[];
  readonly attestation: "none";
  readonly user: { readonly id: string; readonly name: string; readonly displayName: string };
  readonly excludeCredentials: readonly { readonly type: "public-key"; readonly id: string }[];
  readonly rp: { readonly id: string; readonly name: string };
  readonly timeout: number;
  readonly authenticatorSelection: {
    readonly residentKey: "required";
    readonly requireResidentKey: true;
    readonly userVerification: "required";
  };
}

/** JSON-safe `PublicKeyCredentialRequestOptions` for `navigator.credentials.get`. */
export interface PasskeyAuthenticationOptions {
  readonly allowCredentials: readonly never[];
  readonly rpId: string;
  readonly userVerification: "required";
  readonly timeout: number;
  readonly challenge: string;
}

/** The WebAuthn user handle is the opaque account id, never the email. */
export function passkeyUserHandle(accountId: AccountId): string {
  return bytesToBase64Url(utf8Bytes(accountId));
}

export function isPasskeyUsable(passkey: PasskeyRecord): boolean {
  return typeof passkey.verifiedAtMs === "number" && typeof passkey.algorithm === "number";
}

export interface RequestMagicLinkOutput {
  readonly devToken?: string;
  readonly devMagicLinkUrl?: string;
  readonly expiresAtMs: number;
  readonly messageId: string;
  readonly email: string;
}

export interface AuthenticatedSessionOutput {
  readonly user: UserRecord;
  readonly session: SessionRecord;
}

export interface VerifyMagicLinkOutput extends AuthenticatedSessionOutput {
  readonly createdUser: boolean;
  readonly intent?: MagicLinkIntent;
}

export interface VerifyPasskeyOutput extends AuthenticatedSessionOutput {
  readonly passkey: PasskeyRecord;
}

export interface RevokeSessionOutput {
  readonly sessionId: SessionId;
  readonly revokedAtMs: number;
}

export interface AuthService {
  requestMagicLink(email: string, intent?: MagicLinkIntent, plan?: ReturnType<typeof fieldPlan>): Promise<Result<RequestMagicLinkOutput, AuthError>>;
  verifyMagicLink(rawToken: string): Promise<Result<VerifyMagicLinkOutput, AuthError>>;
  beginPasskeyRegistration(
    accountId: AccountId,
  ): Promise<Result<PasskeyRegistrationOptions, AuthError>>;
  finishPasskeyRegistration(
    accountId: AccountId,
    credential: unknown,
    label: string,
  ): Promise<Result<PasskeyRecord, AuthError>>;
  beginPasskeySignIn(): Promise<Result<PasskeyAuthenticationOptions, AuthError>>;
  finishPasskeySignIn(credential: unknown): Promise<Result<VerifyPasskeyOutput, AuthError>>;
  rotateSession(sessionId: SessionId): Promise<Result<SessionRecord, AuthError>>;
  revokeSession(sessionId: SessionId): Promise<Result<RevokeSessionOutput, AuthError>>;
  getSessionUser(sessionId: SessionId): Promise<Result<AuthenticatedSessionOutput, AuthError>>;
}

export function createAuthService(deps: AuthServiceDeps): AuthService {
  const { store, email, clock, rng, crypto, config } = deps;
  const policy = deps.policy ?? DEFAULT_AUTH_POLICY;

  const rpId = (): string => new URL(config.appOrigin).hostname;
  const expectations = (challenge: string): WebAuthnExpectations => ({
    challenge,
    origin: new URL(config.appOrigin).origin,
    rpId: rpId(),
    requireUserVerification: true,
  });
  const issueChallenge = async (
    purpose: "register" | "authenticate",
    accountId: AccountId | null,
  ): Promise<string> => {
    // Hashing keeps the RNG's full entropy whatever its string format.
    const digest = await crypto.sha256Hex(rng.randomTokenHex(32));
    const challenge = bytesToBase64Url(Uint8Array.from(digest.match(/../g) ?? [], (h) => Number.parseInt(h, 16)));
    const nowMs = clock.nowMs();
    await store.insertWebAuthnChallenge({
      challenge,
      purpose,
      accountId,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + PASSKEY_CHALLENGE_TTL_MS,
      consumedAtMs: null,
    });
    return challenge;
  };
  const passkeysUnavailable = (): Result<never, AuthError> =>
    err({ code: "PASSKEY_VERIFICATION_FAILED", message: "Passkeys are not available on this server." });
  const verificationFailed = (message: string): Result<never, AuthError> =>
    err({ code: "PASSKEY_VERIFICATION_FAILED", message });
  const challengeInvalid = (): Result<never, AuthError> =>
    err({
      code: "PASSKEY_CHALLENGE_INVALID",
      message: "The passkey challenge expired or was already used. Try again.",
    });

  return {
    async requestMagicLink(rawEmail: string, intent?: MagicLinkIntent, plan?: ReturnType<typeof fieldPlan>): Promise<Result<RequestMagicLinkOutput, AuthError>> {
      const normalized = normalizeEmail(rawEmail);
      if (!isValidEmail(normalized)) {
        return err({
          code: "INVALID_EMAIL",
          message: "Please provide a valid email address.",
        });
      }

      const nowMs = clock.nowMs();
      const recentCount = await store.countRecentMagicLinks(
        normalized,
        nowMs - policy.rateLimitWindowMs,
      );
      if (recentCount >= policy.maxRequestsPerWindow) {
        return err({
          code: "RATE_LIMITED",
          message: "Too many magic link requests. Please wait before trying again.",
        });
      }

      const rawToken = rng.randomTokenHex(32);
      const tokenHash = await crypto.sha256Hex(rawToken);
      const record: MagicLinkRecord = {
        tokenHash,
        ...(intent ? { intent } : {}),
        email: normalized,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + policy.magicLinkTtlMs,
        consumedAtMs: null,
      };

      await store.insertMagicLink(record);

      const baseOrigin = trimSlashes(config.appOrigin);
      // spec[impl vapor-pro.plans.monthly-annual]
      const interval = intent ? undefined : fieldPlan(plan);
      const verifyUrl = `${baseOrigin}/auth/verify?token=${encodeURIComponent(rawToken)}` + (interval ? "&plan=" + interval : "");
      const message = renderMagicLinkEmail({
        enterprise: intent === "enterprise",
        appName: "Vapor",
        to: normalized,
        from: config.emailFrom,
        verifyUrl,
        expiresInMinutes: Math.max(1, Math.round(policy.magicLinkTtlMs / 60_000)),
        appOrigin: config.appOrigin,
      });

      const delivery = await email.send(message);
      if (!delivery.ok) {
        return err(delivery.error);
      }

      const output: RequestMagicLinkOutput =
        config.authMode === "dev"
          ? {
              email: normalized,
              expiresAtMs: record.expiresAtMs,
              messageId: delivery.value.messageId,
              devMagicLinkUrl: verifyUrl,
              devToken: rawToken,
            }
          : {
              email: normalized,
              expiresAtMs: record.expiresAtMs,
              messageId: delivery.value.messageId,
            };

      return ok(output);
    },

    async verifyMagicLink(rawToken: string): Promise<Result<VerifyMagicLinkOutput, AuthError>> {
      const trimmed = rawToken.trim();
      if (trimmed.length === 0) {
        return err({
          code: "INVALID_TOKEN",
          message: "Magic link token is required.",
        });
      }

      const tokenHash = await crypto.sha256Hex(trimmed);
      const nowMs = clock.nowMs();
      const consumed = await store.consumeMagicLinkAtomic(tokenHash, nowMs);
      if (!consumed.ok) {
        return consumed;
      }

      const existingUser = await store.getUserByEmail(consumed.value.email);
      const createdUser = existingUser === null;
      const user: UserRecord =
        existingUser !== null
          ? {
              ...existingUser,
              updatedAtMs: Math.max(existingUser.updatedAtMs, nowMs),
            }
          : {
              id: rng.randomId("acct"),
              email: consumed.value.email,
              createdAtMs: nowMs,
              updatedAtMs: nowMs,
            };

      await store.upsertUser(user);

      const session: SessionRecord = {
        id: rng.randomId("sess"),
        accountId: user.id,
        version: 1,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + policy.sessionTtlMs,
        revokedAtMs: null,
      };
      await store.insertSession(session);

      const { intent } = consumed.value;
      return ok({ user, session, createdUser, ...(intent ? { intent } : {}) });
    },

    async beginPasskeyRegistration(
      accountId: AccountId,
    ): Promise<Result<PasskeyRegistrationOptions, AuthError>> {
      if (!deps.webauthn) return passkeysUnavailable();
      const user = await store.getUserById(accountId);
      if (user === null) {
        return err({ code: "SESSION_NOT_FOUND", message: "Account not found." });
      }
      const challenge = await issueChallenge("register", accountId);
      const existing = await store.listPasskeysByAccount(accountId);
      return ok({
        challenge,
        rp: { id: rpId(), name: PASSKEY_RP_NAME },
        user: { id: passkeyUserHandle(accountId), name: user.email, displayName: user.email },
        pubKeyCredParams: WEBAUTHN_SUPPORTED_ALGORITHMS.map((alg) => ({ type: "public-key" as const, alg })),
        timeout: PASSKEY_CHALLENGE_TTL_MS,
        attestation: "none",
        authenticatorSelection: {
          residentKey: "required",
          requireResidentKey: true,
          userVerification: "required",
        },
        excludeCredentials: existing
          .filter(isPasskeyUsable)
          .map((pk) => ({ type: "public-key" as const, id: pk.credentialId })),
      });
    },

    async finishPasskeyRegistration(
      accountId: AccountId,
      rawCredential: unknown,
      label: string,
    ): Promise<Result<PasskeyRecord, AuthError>> {
      if (!deps.webauthn) return passkeysUnavailable();
      const credential = parseRegistrationCredentialJSON(rawCredential);
      if (!credential) return verificationFailed("Malformed passkey registration response.");
      const challenge = challengeFromClientData(credential.response.clientDataJSON);
      if (!challenge) return verificationFailed("Malformed passkey client data.");

      const nowMs = clock.nowMs();
      const consumed = await store.consumeWebAuthnChallengeAtomic(challenge, "register", accountId, nowMs);
      if (consumed === null || consumed.accountId !== accountId) {
        return challengeInvalid();
      }

      const verified = await verifyRegistrationCredential(
        credential,
        expectations(challenge),
        deps.webauthn,
      );
      if (!verified.ok) return verificationFailed(`Passkey registration rejected (${verified.reason}).`);

      const existing = await store.getPasskey(verified.value.credentialId);
      if (existing !== null) {
        return err({
          code: "PASSKEY_ALREADY_REGISTERED",
          message: "This passkey is already registered. Remove the old entry from your password manager and create a new passkey.",
        });
      }

      const passkey: PasskeyRecord = {
        credentialId: verified.value.credentialId,
        accountId,
        publicKeyBase64Url: verified.value.publicKeyCoseBase64Url,
        counter: verified.value.signCount,
        label: label.trim().slice(0, 64) || "Passkey",
        createdAtMs: nowMs,
        lastUsedAtMs: null,
        verifiedAtMs: nowMs,
        algorithm: verified.value.algorithm,
      };
      try {
        await store.insertPasskey(passkey);
      } catch (error) {
        // A concurrent registration of the same credential won the primary key.
        if ((await store.getPasskey(passkey.credentialId)) !== null) {
          return err({ code: "PASSKEY_ALREADY_REGISTERED", message: "This passkey is already registered." });
        }
        throw error;
      }
      return ok(passkey);
    },

    async beginPasskeySignIn(): Promise<Result<PasskeyAuthenticationOptions, AuthError>> {
      if (!deps.webauthn) return passkeysUnavailable();
      const challenge = await issueChallenge("authenticate", null);
      return ok({
        challenge,
        rpId: rpId(),
        timeout: PASSKEY_CHALLENGE_TTL_MS,
        userVerification: "required",
        allowCredentials: [],
      });
    },

    async finishPasskeySignIn(rawCredential: unknown): Promise<Result<VerifyPasskeyOutput, AuthError>> {
      if (!deps.webauthn) return passkeysUnavailable();
      const credential = parseAuthenticationCredentialJSON(rawCredential);
      if (!credential) return verificationFailed("Malformed passkey sign-in response.");
      const challenge = challengeFromClientData(credential.response.clientDataJSON);
      if (!challenge) return verificationFailed("Malformed passkey client data.");

      // Burn the challenge first: a replayed or forged assertion can never reuse it.
      const nowMs = clock.nowMs();
      const consumed = await store.consumeWebAuthnChallengeAtomic(challenge, "authenticate", null, nowMs);
      if (consumed === null) return challengeInvalid();

      const rawId = base64UrlToBytes(credential.rawId);
      const credentialId: CredentialId | null = rawId ? bytesToBase64Url(rawId) : null;
      const passkey = credentialId ? await store.getPasskey(credentialId) : null;
      if (passkey === null || !isPasskeyUsable(passkey)) {
        // Unverified legacy rows look exactly like unknown credentials.
        return err({ code: "PASSKEY_NOT_FOUND", message: "Passkey credential not found." });
      }

      const verified = await verifyAuthenticationCredential(
        credential,
        {
          credentialId: passkey.credentialId,
          publicKeyCoseBase64Url: passkey.publicKeyBase64Url,
          counter: passkey.counter,
          userHandle: passkeyUserHandle(passkey.accountId),
        },
        expectations(challenge),
        deps.webauthn,
      );
      if (!verified.ok) {
        if (verified.reason === "COUNTER_REGRESSION") {
          return err({
            code: "PASSKEY_COUNTER_REPLAY",
            message: "Passkey signature counter did not increase; the authenticator may be cloned.",
          });
        }
        return verificationFailed(`Passkey sign-in rejected (${verified.reason}).`);
      }

      const updated = await store.updatePasskeyCounterAtomic(
        passkey.credentialId,
        passkey.counter,
        verified.value.newCounter,
        nowMs,
      );
      if (!updated) {
        return err({
          code: "PASSKEY_COUNTER_REPLAY",
          message: "Concurrent passkey counter replay detected.",
        });
      }

      const user = await store.getUserById(passkey.accountId);
      if (user === null) {
        return err({ code: "SESSION_NOT_FOUND", message: "Account not found." });
      }

      const session: SessionRecord = {
        id: rng.randomId("sess"),
        accountId: user.id,
        version: 1,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + policy.sessionTtlMs,
        revokedAtMs: null,
      };
      await store.insertSession(session);

      return ok({
        user,
        session,
        passkey: { ...passkey, counter: verified.value.newCounter, lastUsedAtMs: nowMs },
      });
    },

    async rotateSession(sessionId: SessionId): Promise<Result<SessionRecord, AuthError>> {
      const session = await store.getSession(sessionId);
      if (session === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Session not found.",
        });
      }

      if (session.revokedAtMs !== null) {
        return err({
          code: "SESSION_REVOKED",
          message: "Revoked session cannot be rotated.",
        });
      }

      const nowMs = clock.nowMs();
      if (nowMs >= session.expiresAtMs) {
        return err({
          code: "SESSION_EXPIRED",
          message: "Expired session cannot be rotated.",
        });
      }

      const replacement: SessionRecord = {
        id: rng.randomId("sess"),
        accountId: session.accountId,
        version: session.version + 1,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + policy.sessionTtlMs,
        revokedAtMs: null,
      };

      return store.rotateSessionAtomic(sessionId, replacement, nowMs);
    },

    async revokeSession(sessionId: SessionId): Promise<Result<RevokeSessionOutput, AuthError>> {
      const session = await store.getSession(sessionId);
      if (session === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Session not found.",
        });
      }

      if (session.revokedAtMs !== null) {
        return err({
          code: "SESSION_REVOKED",
          message: "Session is already revoked.",
        });
      }

      const nowMs = clock.nowMs();
      const revoked = await store.revokeSession(sessionId, nowMs);
      if (!revoked) {
        return err({
          code: "SESSION_REVOKED",
          message: "Session is already revoked.",
        });
      }

      return ok({ sessionId, revokedAtMs: nowMs });
    },

    async getSessionUser(
      sessionId: SessionId,
    ): Promise<Result<AuthenticatedSessionOutput, AuthError>> {
      const session = await store.getSession(sessionId);
      if (session === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Session not found.",
        });
      }

      if (session.revokedAtMs !== null) {
        return err({
          code: "SESSION_REVOKED",
          message: "Session has been revoked.",
        });
      }

      const nowMs = clock.nowMs();
      if (nowMs >= session.expiresAtMs) {
        return err({
          code: "SESSION_EXPIRED",
          message: "Session has expired.",
        });
      }

      const user = await store.getUserById(session.accountId);
      if (user === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Account not found.",
        });
      }

      return ok({ user, session });
    },
  };
}
