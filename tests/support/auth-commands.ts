// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import fc from "fast-check";
import type { AuthCommand } from "@vaportown/contracts";

const EMAIL_POOL = [
  "alice@example.com",
  "ALICE@Example.com",
  "  bob+tag@vaportown.dev ",
  "carol@sub.domain.org",
  "invalid-email",
  "",
];

const TOKEN_POOL = ["tok_1", "tok_2", "tok_3", "tok_4", "tok_5", "tok_6"];
const ACCOUNT_POOL = ["acct_1", "acct_2", "acct_3"];
const SESSION_POOL = ["sess_1", "sess_2", "sess_3", "sess_4", "sess_5", "sess_6", "sess_7"];
const CRED_POOL = ["cred_1", "cred_2", "cred_3"];

interface CommandStep {
  readonly deltaMs: number;
  readonly command: (nowMs: number) => AuthCommand;
}

export const commandSteps = (emails = EMAIL_POOL, minCounter = -1): fc.Arbitrary<CommandStep> => fc.oneof(
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 40_000 }),
    email: fc.constantFrom(...emails),
    tokenHash: fc.constantFrom(...TOKEN_POOL),
  }).map<CommandStep>(({ deltaMs, email, tokenHash }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "IssueMagicLink",
      email,
      tokenHash,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 80_000 }),
    tokenHash: fc.constantFrom(...TOKEN_POOL),
    newAccountId: fc.constantFrom(...ACCOUNT_POOL),
    newSessionId: fc.constantFrom(...SESSION_POOL),
  }).map<CommandStep>(({ deltaMs, tokenHash, newAccountId, newSessionId }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "VerifyMagicLink",
      tokenHash,
      newAccountId,
      newSessionId,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 10_000 }),
    accountId: fc.constantFrom(...ACCOUNT_POOL),
    credentialId: fc.constantFrom(...CRED_POOL),
    label: fc.constantFrom("Touch ID", "YubiKey", "  "),
  }).map<CommandStep>(({ deltaMs, accountId, credentialId, label }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "RegisterPasskey",
      accountId,
      credentialId,
      publicKeyBase64Url: `pk_${credentialId}`,
      label,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 10_000 }),
    credentialId: fc.constantFrom(...CRED_POOL),
    nextCounter: fc.integer({ min: minCounter, max: 12 }),
    newSessionId: fc.constantFrom(...SESSION_POOL),
  }).map<CommandStep>(({ deltaMs, credentialId, nextCounter, newSessionId }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "VerifyPasskey",
      credentialId,
      nextCounter,
      newSessionId,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 120_000 }),
    sessionId: fc.constantFrom(...SESSION_POOL),
    replacementSessionId: fc.constantFrom(...SESSION_POOL),
  }).map<CommandStep>(({ deltaMs, sessionId, replacementSessionId }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "RotateSession",
      sessionId,
      replacementSessionId,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 50_000 }),
    sessionId: fc.constantFrom(...SESSION_POOL),
  }).map<CommandStep>(({ deltaMs, sessionId }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "RevokeSession",
      sessionId,
      nowMs,
    }),
  })),
);
