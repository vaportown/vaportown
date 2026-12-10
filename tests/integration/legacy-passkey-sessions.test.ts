// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
// @ts-expect-error untyped operator script
import { run, sqliteRunner, wranglerArgv } from "../../scripts/legacy-passkey-sessions.mjs";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

it("lists accounts with used legacy passkeys read-only, and revokes their sessions only with a matching confirmation", async () => {
  const { db } = createSqliteD1Shim();
  try {
    const now = 10_000;
    for (const id of ["acct_used", "acct_unused", "acct_verified"]) {
      db.prepare("INSERT INTO users (id, email, created_at_ms, updated_at_ms) VALUES (?, ?, 1, 1)").run(id, `${id}@example.test`);
      db.prepare("INSERT INTO sessions (id, account_id, version, created_at_ms, expires_at_ms) VALUES (?, ?, 1, 1, ?)").run(`s_${id}`, id, now + 1000);
    }
    db.prepare("INSERT INTO sessions (id, account_id, version, created_at_ms, expires_at_ms) VALUES ('s_used_old', 'acct_used', 1, 1, 5)").run();
    const pk = db.prepare("INSERT INTO passkeys (credential_id, account_id, public_key_base64url, counter, label, created_at_ms, last_used_at_ms, verified_at_ms) VALUES (?, ?, 'k', 0, 'k', 1, ?, ?)");
    pk.run("legacy_used", "acct_used", 500, null);
    pk.run("legacy_unused", "acct_unused", null, null);
    pk.run("verified_used", "acct_verified", 600, 400);

    const runner = sqliteRunner(db);
    const dry = await run({ runner, nowMs: now });
    assert.equal(dry.mode, "dry-run");
    assert.equal(dry.affectedAccounts, 1);
    assert.equal(dry.activeSessions, 1);
    assert.deepEqual(dry.accounts.map((a: { accountId: string }) => a.accountId), ["acct_used"]);
    assert.ok(!JSON.stringify(dry).includes("@"), "no emails in output");
    const revokedCount = () => (db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE revoked_at_ms IS NOT NULL").get() as { n: number }).n;
    assert.equal(revokedCount(), 0, "a dry run writes nothing");

    await assert.rejects(run({ runner, nowMs: now, revoke: true, confirm: 2 }), /Refusing to write/);
    assert.equal(revokedCount(), 0);

    // A session created after the confirmed read is outside the snapshot.
    db.prepare("INSERT INTO sessions (id, account_id, version, created_at_ms, expires_at_ms) VALUES ('s_after', 'acct_used', 1, ?, ?)").run(now + 1, now + 5000);
    const done = await run({ runner, nowMs: now, revoke: true, confirm: 1 });
    assert.equal(done.revokedSessions, 1);
    assert.equal(done.remainingActiveSessions, 0);
    const revoked = db.prepare("SELECT id FROM sessions WHERE revoked_at_ms IS NOT NULL").all() as { id: string }[];
    assert.deepEqual(revoked.map((r) => r.id), ["s_acct_used"]);
    // Re-running finds nothing left to revoke.
    assert.equal((await run({ runner, nowMs: now, revoke: true, confirm: 0 })).revokedSessions, 0);
    assert.throws(() => wranglerArgv("bad name; DROP", "SELECT 1"), /Invalid database/);
  } finally { db.close(); }
});
