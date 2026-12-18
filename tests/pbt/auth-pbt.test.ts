// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { AuthPolicy } from "@vaportown/contracts";
import { commandSteps } from "../support/auth-commands.ts";
import {
  checkAuthInvariants,
  createEmptyAuthState,
  isValidEmail,
  normalizeEmail,
  stepAuthMachine,
} from "@vaportown/domain";

const PBT_POLICY: AuthPolicy = {
  magicLinkTtlMs: 60_000,
  sessionTtlMs: 300_000,
  maxRequestsPerWindow: 4,
  rateLimitWindowMs: 30_000,
};

describe("auth state-machine PBT", () => {
  it("preserves all invariants across arbitrary command sequences", () => {
    fc.assert(
      fc.property(fc.array(commandSteps(), { minLength: 1, maxLength: 60 }), (steps) => {
        let state = createEmptyAuthState();
        let nowMs = 100_000;

        for (const step of steps) {
          nowMs += step.deltaMs;
          const cmd = step.command(nowMs);
          const prevState = state;
          const res = stepAuthMachine(state, cmd, PBT_POLICY);

          if (res.ok) {
            state = res.value.state;
          }

          const inv = checkAuthInvariants(state, prevState);
          assert.equal(inv.ok, true, `Invariant violated: ${inv.violations.join("; ")}`);

          // Property: Every consumed magic link must reject re-verification with TOKEN_ALREADY_USED.
          for (const token of Object.values(state.tokensByHash)) {
            if (token.consumedAtMs !== null) {
              const replay = stepAuthMachine(
                state,
                {
                  type: "VerifyMagicLink",
                  tokenHash: token.tokenHash,
                  newAccountId: "acct_replay",
                  newSessionId: "sess_replay_unique",
                  nowMs: nowMs + 1,
                },
                PBT_POLICY,
              );
              assert.equal(replay.ok, false);
              if (!replay.ok) {
                assert.equal(replay.error.code, "TOKEN_ALREADY_USED");
              }
            }
          }

          // Property: Every revoked session must reject rotation with SESSION_REVOKED.
          for (const session of Object.values(state.sessionsById)) {
            if (session.revokedAtMs !== null) {
              const rot = stepAuthMachine(
                state,
                {
                  type: "RotateSession",
                  sessionId: session.id,
                  replacementSessionId: "sess_rot_unique",
                  nowMs: nowMs + 1,
                },
                PBT_POLICY,
              );
              assert.equal(rot.ok, false);
              if (!rot.ok) {
                assert.equal(rot.error.code, "SESSION_REVOKED");
              }
            }
          }

          // Property: Every passkey must reject counter <= current counter.
          for (const passkey of Object.values(state.passkeysById)) {
            const replay = stepAuthMachine(
              state,
              {
                type: "VerifyPasskey",
                credentialId: passkey.credentialId,
                nextCounter: passkey.counter,
                newSessionId: "sess_pk_unique",
                nowMs: nowMs + 1,
              },
              PBT_POLICY,
            );
            assert.equal(replay.ok, false);
            if (!replay.ok) {
              assert.equal(replay.error.code, "PASSKEY_COUNTER_REPLAY");
            }
          }
        }
      }),
      { numRuns: 200 },
    );
  });

  it("fuzzes email normalization idempotence and validation safety", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), (raw) => {
        const once = normalizeEmail(raw);
        const twice = normalizeEmail(once);
        assert.equal(once, twice);
        assert.equal(isValidEmail(raw), isValidEmail(once));

        if (isValidEmail(raw)) {
          assert.ok(once.includes("@"));
          assert.equal(once.length <= 254, true);
          assert.equal(/\s/.test(once), false);
        }
      }),
      { numRuns: 500 },
    );

    const localArb = fc.stringMatching(/^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,20}[a-zA-Z0-9]$/)
      .filter((s) => !s.includes(".."));
    const labelArb = fc.stringMatching(/^[a-zA-Z0-9]{1,12}$/);
    const tldArb = fc.stringMatching(/^[a-zA-Z]{2,8}$/);

    fc.assert(
      fc.property(localArb, labelArb, tldArb, (local, domain, tld) => {
        const email = `  ${local}@${domain}.${tld}  `;
        assert.equal(isValidEmail(email), true);
        assert.equal(normalizeEmail(email), `${local}@${domain}.${tld}`.toLowerCase());
      }),
      { numRuns: 300 },
    );
  });
});
