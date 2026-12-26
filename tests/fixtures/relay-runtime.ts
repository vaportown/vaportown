// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
// Use the runtime/bundler belonging to the repository's exact Wrangler pin.
const wrangler = createRequire(require.resolve("wrangler/package.json"));
const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");
const { build } = wrangler("esbuild") as typeof import("esbuild");

export async function startRelayFixture(entryPoint = 'apps/web/src/worker.ts', pairedMailbox = false, pairedInput = false, decisions = false) {
  const script = entryPoint === "apps/web/src/worker.ts" && process.env.VAPOR_TEST_BUILT_WORKER === "1"
    ? readFileSync("apps/web/dist/vaportown/worker.js", "utf8")
    : (await build({ entryPoints: [entryPoint], bundle: true, format: "esm", platform: "browser", write: false, logLevel: "silent" })).outputFiles[0]!.text;
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script, host: "127.0.0.1",
    compatibilityDate: "2026-04-01", compatibilityFlags: [],
    bindings: { APP_ORIGIN: "https://vapor.town", AUTH_MODE: "live", RELAY_REQUIRE_SUBSCRIPTION: "true",
      ...(pairedMailbox ? { PAIRED_NOTIFICATION_ANSWERS_ENABLED: "true" } : {}),
      ...(decisions ? { PAIRED_SESSION_DECISIONS_ENABLED: "true" } : {}),
      ...(pairedInput ? { PAIRED_SESSION_INPUT_ENABLED: "true" } : {}) },
    d1Databases: ["DB"], durableObjects: { USER_POOL_DO: { className: "UserPoolDO", useSQLite: true } },
  }));
  try {
    const db = await mf.getD1Database("DB");
    for (const file of ["0001_init_auth.sql", "0002_billing_relay_push.sql", "0003_checkout_attempts.sql", "0004_user_d1_and_sync_quotas.sql", "0005_passkey_verification.sql", "0006_billing_trial_grace.sql", "0007_enterprise_calls.sql", "0009_iphone_beta.sql", "0010_hosted_field.sql"]) {
      const statements = readFileSync(`packages/db/migrations/${file}`, "utf8").replace(/^\s*--.*$/gm, "").split(";").map((sql) => sql.trim()).filter(Boolean);
      await db.batch(statements.map((sql) => db.prepare(sql)));
    }
    await db.prepare("INSERT INTO users VALUES ('user', 'runtime@example.test', 1, 1)").run();
    await db.prepare("INSERT INTO subscriptions (account_id, plan, status, updated_at_ms) VALUES ('user', 'pro', 'active', 1)").run();
    for (const [id, kind, hostId] of [["host-token", "mac", "mac1"], ["second-token", "linux", "linux2"], ["phone-token", "ios", null]]) {
      const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id!))).toString("hex");
      await db.prepare("INSERT INTO devices (id, account_id, name, kind, host_id, token_hash, last_seen_at_ms, created_at_ms) VALUES (?, 'user', ?, ?, ?, ?, ?, 1)").bind(id!, id!, kind!, hostId, hash, Date.now()).run();
    }
    return { mf, db };
  } catch (error) {
    await mf.dispose();
    throw error;
  }
}
