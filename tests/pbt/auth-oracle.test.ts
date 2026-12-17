// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { DEFAULT_AUTH_POLICY, type AuthCommand, type AuthMachineState } from "@vaportown/contracts";
import { createEmptyAuthState, stepAuthMachine, type AuthEvent } from "@vaportown/domain";
import { commandSteps } from "../support/auth-commands.ts";
import { expiryCases, issuedAt, linkExpiresAt, sessionExpiresAt, verifiedAt, windowRequests } from "../support/auth-window.ts";

const oracle = resolve("specs/lean/.lake/build/bin/vaportown-oracle");
const required = process.env.VAPOR_REQUIRE_AUTH_ORACLE === "1";

function commandLine(cmd: AuthCommand): string {
  switch (cmd.type) {
    case "IssueMagicLink":
      return `ISSUE\t${cmd.email}\t${cmd.tokenHash}\t${cmd.nowMs}`;
    case "VerifyMagicLink":
      return `VERIFY_ML\t${cmd.tokenHash}\t${cmd.newAccountId}\t${cmd.newSessionId}\t${cmd.nowMs}`;
    case "RegisterPasskey":
      return `REG_PK\t${cmd.accountId}\t${cmd.credentialId}\t${cmd.publicKeyBase64Url}\t${cmd.label}\t${cmd.nowMs}`;
    case "VerifyPasskey":
      return `VERIFY_PK\t${cmd.credentialId}\t${cmd.nextCounter}\t${cmd.newSessionId}\t${cmd.nowMs}`;
    case "RotateSession":
      return `ROTATE\t${cmd.sessionId}\t${cmd.replacementSessionId}\t${cmd.nowMs}`;
    case "RevokeSession":
      return `REVOKE\t${cmd.sessionId}\t${cmd.nowMs}`;
  }
}

function runOracle(commands: readonly AuthCommand[], executable = oracle): string {
  const proc = spawnSync(executable, ["--trace"], {
    input: commands.map(commandLine).join("\n") + "\n",
    encoding: "utf8",
    timeout: 5_000,
  });
  if (proc.error) throw proc.error;
  assert.equal(proc.status, 0, `Lean exited with ${proc.signal ?? proc.status}: ${proc.stderr}`);
  return proc.stdout;
}

const wireTags: Record<AuthEvent["type"], string> = {
  MagicLinkIssued: "MAGIC_LINK_ISSUED",
  MagicLinkVerified: "MAGIC_LINK_VERIFIED",
  PasskeyRegistered: "PASSKEY_REGISTERED",
  PasskeyVerified: "PASSKEY_VERIFIED",
  SessionRotated: "SESSION_ROTATED",
  SessionRevoked: "SESSION_REVOKED",
};

// Lean derives JSON for tagged constructors and association lists. The shared
// domain uses nonnumeric keys, so object entries preserve insertion order.
function trace(state: AuthMachineState, event?: AuthEvent) {
  const maps = Object.entries(state).map(([key, records]) => [key, Object.entries(records)]);
  if (!event) return { event: null, state: Object.fromEntries(maps) };
  const { type, ...payload } = event;
  const constructor = type.charAt(0).toLowerCase() + type.slice(1);
  return { event: { [constructor]: payload }, state: Object.fromEntries(maps) };
}

function compare(commands: readonly AuthCommand[], output: string): string[] {
  assert.ok(commands.length > 0, "Empty comparison");
  assert.ok(output.endsWith("\n"), "Empty or truncated Lean response");
  const rows = output.slice(0, -1).split("\n");
  assert.equal(rows.length, commands.length, "Expected one Lean response per command");
  let state = createEmptyAuthState();
  return commands.map((cmd, index) => {
    const fields = rows[index]!.split("\t");
    const step = `step ${index + 1} (${cmd.type})`;
    assert.equal(fields.length, 3, `Malformed Lean response at ${step}`);
    const result = stepAuthMachine(state, cmd, DEFAULT_AUTH_POLICY);
    if (result.ok) state = result.value.state;
    const expected = result.ok ? ["OK", wireTags[result.value.event.type]] : ["ERR", result.error.code];
    assert.deepEqual(fields.slice(0, 2), expected, `Wrong result at ${step}`);
    assert.deepEqual(JSON.parse(fields[2]!), trace(state, result.ok ? result.value.event : undefined),
      `Wrong event or state at ${step}`);
    return result.ok ? result.value.event.type : result.error.code;
  });
}

it("rejects an absent oracle, empty or malformed output, wrong error codes and changed state", () => {
  const commands: AuthCommand[] = [{ type: "RevokeSession", sessionId: "missing", nowMs: 1 }];
  assert.throws(() => runOracle(commands, resolve(oracle, "missing")), /ENOENT|ENOTDIR/);
  const tag = "ERR\tSESSION_NOT_FOUND\t";
  const good = tag + JSON.stringify(trace(createEmptyAuthState())) + "\n";
  assert.deepEqual(compare(commands, good), ["SESSION_NOT_FOUND"]);
  assert.throws(() => compare([], ""));
  for (const bad of [
    "", good.trimEnd(), good + good, good + "\n", "ERR\n", tag + "{\n",
    good.replace("ERR", "OK"), good.replace("SESSION_NOT_FOUND", "SESSION_REVOKED"),
    good.replace('"sessionsById":[]', '"sessionsById":[["wrong",{}]]'),
  ]) assert.throws(() => compare(commands, bad));
});

it("compares every sign-in result, event and state against Lean", {
  skip: !required && !existsSync(oracle) ? "Build the oracle with npm run spec:lean" : false,
}, (t) => {
  let comparisons = 0;
  const check = (commands: readonly AuthCommand[], output = runOracle(commands)) => {
    const outcomes = compare(commands, output);
    comparisons += outcomes.length;
    return outcomes;
  };

  const email = "alice@example.com";
  const window = windowRequests.map(([nowMs], index): AuthCommand => ({
    type: "IssueMagicLink", email, tokenHash: `tok_${Math.min(index + 1, 6)}`, nowMs,
  }));
  const output = runOracle(window);
  assert.deepEqual(check(window, output), windowRequests.map(([, expected]) => expected));
  assert.throws(() => compare(window, output.replace("MAGIC_LINK_ISSUED", "MAGIC_LINK_VERIFIED")),
    /Wrong result at step 1/);
  assert.throws(() => compare(window, output.replace('"magicLinkIssued"', '"magicLinkVerified"')),
    /Wrong event or state at step 1/);
  assert.throws(() => compare(window, output.replace('"requestTimestampsByEmail"', '"missing"')),
    /Wrong event or state at step 1/);

  const issue = { type: "IssueMagicLink", email, tokenHash: "tok", nowMs: issuedAt } as const;
  const redeem = { type: "VerifyMagicLink", tokenHash: "tok", newAccountId: "a",
    newSessionId: "s", nowMs: verifiedAt } as const;
  for (const { offset, link, rotation } of expiryCases) {
    assert.deepEqual(check([issue, { ...redeem, nowMs: linkExpiresAt + offset }]),
      ["MagicLinkIssued", link]);
    assert.deepEqual(check([
      issue, redeem,
      { type: "RotateSession", sessionId: "s", replacementSessionId: "r", nowMs: sessionExpiresAt + offset },
    ]), ["MagicLinkIssued", "MagicLinkVerified", rotation]);
  }

  const register = { type: "RegisterPasskey", accountId: "a", credentialId: "c",
    publicKeyBase64Url: "pk", label: " Key " } as const;
  const verify = { type: "VerifyPasskey", credentialId: "c", nextCounter: 1 } as const;
  assert.deepEqual(check([
    issue, redeem,
    { ...register, nowMs: 3 },
    { ...register, nowMs: 4 },
    { ...verify, newSessionId: "s", nowMs: 5 },
    { ...verify, newSessionId: "p", nowMs: 6 },
    { type: "RotateSession", sessionId: "p", replacementSessionId: "s", nowMs: 7 },
    { type: "RotateSession", sessionId: "p", replacementSessionId: "r", nowMs: 8 },
    { type: "RevokeSession", sessionId: "r", nowMs: 9 },
    { type: "RevokeSession", sessionId: "r", nowMs: 10 },
  ]), [
    "MagicLinkIssued", "MagicLinkVerified", "PasskeyRegistered", "PASSKEY_COUNTER_REPLAY",
    "SESSION_REVOKED", "PasskeyVerified", "SESSION_REVOKED", "SessionRotated",
    "SessionRevoked", "SESSION_REVOKED",
  ]);

  assert.equal(comparisons, 33, "Expected all eight fixed histories before generating commands");

  // Stay within the common validator domain and Lean's natural-number counters.
  const steps = commandSteps([email, "bob@vaportown.dev"], 0);
  let generated = 0;
  fc.assert(fc.property(fc.array(steps, { minLength: 1, maxLength: 30 }), history => {
    let nowMs = 1_000;
    check(history.map(step => {
      nowMs += step.deltaMs;
      return step.command(nowMs);
    }));
    generated++;
  }), { numRuns: 40 });
  assert.equal(generated, 40);
  assert.ok(comparisons >= 33 + generated);
  t.diagnostic(`Lean compared ${comparisons} commands across 8 fixed and ${generated} generated histories`);
});
