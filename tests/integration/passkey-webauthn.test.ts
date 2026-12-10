// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";
import { createSoftwareAuthenticator, type SoftwareAuthenticator } from "../support/webauthn-authenticator.ts";
import { clientRateKey, createFixedWindowLimiter } from "../../apps/web/src/server/request-guards.ts";

const ORIGIN = "https://vapor.town";

// Passkey failures return one generic answer; the specific reason is only logged.
const loggedReasons: string[] = [];
const loggedDetails: string[] = [];
const originalWarn = console.warn;
console.warn = (...args: unknown[]) => {
  try {
    const entry = JSON.parse(String(args[0])) as { event?: string; code?: string; reason?: string };
    if (entry.event?.startsWith("passkey_") && entry.code) {
      loggedReasons.push(entry.code);
      loggedDetails.push(entry.reason ?? "");
      return;
    }
  } catch { /* not a structured passkey log */ }
  originalWarn(...args);
};

/** Asserts the generic failure response and returns the logged reason. */
async function reasonOf(res: Response): Promise<string> {
  const body = (await res.json()) as { error?: { code: string; message: string } };
  const signIn = res.status === 401;
  assert.ok(signIn || res.status === 400, `unexpected status ${res.status}`);
  assert.equal(body.error?.code, signIn ? "PASSKEY_SIGN_IN_FAILED" : "PASSKEY_REGISTRATION_FAILED");
  assert.equal(res.headers.get("set-cookie"), null);
  return loggedReasons.at(-1)!;
}

async function setup() {
  const { db, d1 } = createSqliteD1Shim();
  let now = 1_800_000_000_000;
  const env: WorkerEnv = { DB: d1, APP_ORIGIN: ORIGIN, EMAIL_FROM: "auth@vapor.town", AUTH_MODE: "dev", __clock: { nowMs: () => now } };
  const post = (path: string, body: unknown, cookie?: string) => worker.fetch(new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  }), env);
  const signIn = async (email: string) => {
    const magic = await (await post("/api/auth/magic-link", { email })).json() as { devPreview: { token: string } };
    const res = await post("/api/auth/verify", { token: magic.devPreview.token });
    return { cookie: res.headers.get("set-cookie")!.split(";")[0]!, userId: ((await res.json()) as { user: { id: string } }).user.id };
  };
  const register = async (cookie: string, auth: SoftwareAuthenticator, overrides = {}) => {
    const { options } = await (await post("/api/auth/passkey/register/options", {}, cookie)).json() as {
      options: { challenge: string; rp: { id: string }; user: { id: string } };
    };
    return post("/api/auth/passkey/register", { label: "Test key", credential: await auth.register(options, ORIGIN, overrides) }, cookie);
  };
  const signInOptions = async () => ((await (await post("/api/auth/passkey/authenticate/options", {})).json()) as {
    options: { challenge: string; rpId: string };
  }).options;
  const assertWith = async (auth: SoftwareAuthenticator, overrides = {}) =>
    post("/api/auth/passkey/verify", { credential: await auth.authenticate(await signInOptions(), ORIGIN, overrides) });
  const code = async (res: Response) => ((await res.json()) as { error?: { code: string } }).error?.code;
  return { db, env, post, signIn, register, signInOptions, assertWith, code, advance: (ms: number) => { now += ms; } };
}

describe("passkeys use verified WebAuthn ceremonies", () => {
  it("registers and signs in with ES256 and RS256 authenticators", async () => {
    const t = await setup();
    try {
      const { cookie } = await t.signIn("pk@example.test");
      for (const alg of [-7, -257] as const) {
        const auth = await createSoftwareAuthenticator({ alg });
        assert.equal((await t.register(cookie, auth)).status, 201);
        const res = await t.assertWith(auth);
        assert.equal(res.status, 200, `alg ${alg}`);
        assert.match(res.headers.get("set-cookie") ?? "", /vt_session=/);
      }
      const session = await (await worker.fetch(new Request(`${ORIGIN}/api/auth/session`, { headers: { cookie } }), t.env)).json() as {
        passkeys: Array<{ verified: boolean; publicKeyBase64Url?: string }>;
      };
      assert.equal(session.passkeys.length, 2);
      assert.ok(session.passkeys.every((pk) => pk.verified && pk.publicKeyBase64Url === undefined));
    } finally { t.db.close(); }
  });

  it("rejects forged signatures, wrong origins, wrong RP IDs, missing user verification, and wrong ceremony types", async () => {
    const t = await setup();
    try {
      const { cookie } = await t.signIn("forge@example.test");
      const auth = await createSoftwareAuthenticator();
      const attacker = await createSoftwareAuthenticator();
      assert.equal((await t.register(cookie, auth)).status, 201);
      const cases: Array<[string, object, string]> = [
        ["key from another authenticator", { signWith: attacker }, "PASSKEY_VERIFICATION_FAILED"],
        ["tampered signature", { tamperSignature: true }, "PASSKEY_VERIFICATION_FAILED"],
        ["wrong origin", { origin: "https://vapor.town.evil.example" }, "PASSKEY_VERIFICATION_FAILED"],
        ["mirror origin", { origin: "https://vaportown.co" }, "PASSKEY_VERIFICATION_FAILED"],
        ["wrong RP ID", { rpId: "evil.example" }, "PASSKEY_VERIFICATION_FAILED"],
        ["no user verification", { flags: 0x01 }, "PASSKEY_VERIFICATION_FAILED"],
        ["no user presence", { flags: 0x04 }, "PASSKEY_VERIFICATION_FAILED"],
        ["registration type on sign-in", { type: "webauthn.create" }, "PASSKEY_VERIFICATION_FAILED"],
        ["cross-origin iframe", { crossOrigin: true }, "PASSKEY_VERIFICATION_FAILED"],
        ["wrong user handle", { userHandle: "YWNjdF9vdGhlcg" }, "PASSKEY_VERIFICATION_FAILED"],
        ["unissued challenge", { challenge: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }, "PASSKEY_CHALLENGE_INVALID"],
      ];
      for (const [name, overrides, expected] of cases) {
        const res = await t.assertWith(auth, overrides);
        assert.equal(res.status, 401, name);
        assert.equal(await reasonOf(res), expected, name);
      }
      // The genuine authenticator still works afterwards.
      assert.equal((await t.assertWith(auth)).status, 200);
    } finally { t.db.close(); }
  });

  it("burns each challenge once: replayed and expired assertions never sign in", async () => {
    const t = await setup();
    try {
      const { cookie } = await t.signIn("replay@example.test");
      const auth = await createSoftwareAuthenticator();
      await t.register(cookie, auth);
      const assertion = await auth.authenticate(await t.signInOptions(), ORIGIN);
      const [a, b] = await Promise.all([
        t.post("/api/auth/passkey/verify", { credential: assertion }),
        t.post("/api/auth/passkey/verify", { credential: assertion }),
      ]);
      assert.deepEqual([a.status, b.status].sort(), [200, 401]);
      const late = await auth.authenticate(await t.signInOptions(), ORIGIN);
      t.advance(5 * 60 * 1000 + 1);
      const expired = await t.post("/api/auth/passkey/verify", { credential: late });
      assert.equal(await reasonOf(expired), "PASSKEY_CHALLENGE_INVALID");
      // A sign-in challenge cannot complete a registration.
      const signInChallenge = await t.signInOptions();
      const crossPurpose = await t.post("/api/auth/passkey/register", {
        credential: await (await createSoftwareAuthenticator()).register(
          { challenge: signInChallenge.challenge, rp: { id: "vapor.town" }, user: { id: "x" } }, ORIGIN),
      }, cookie);
      assert.equal(await reasonOf(crossPurpose), "PASSKEY_CHALLENGE_INVALID");
    } finally { t.db.close(); }
  });

  it("rejects unknown and pre-verification credentials the same way", async () => {
    const t = await setup();
    try {
      const { cookie, userId } = await t.signIn("legacy@example.test");
      const unknown = await createSoftwareAuthenticator();
      assert.equal(await reasonOf(await t.assertWith(unknown)), "PASSKEY_NOT_FOUND");
      // A row stored by the old unverified endpoint stays, but cannot sign in.
      const legacy = await createSoftwareAuthenticator();
      t.db.prepare("INSERT INTO passkeys (credential_id, account_id, public_key_base64url, counter, label, created_at_ms) VALUES (?, ?, ?, 0, 'old', 1)")
        .run(legacy.credentialId, userId, Buffer.from(await legacy.coseKey()).toString("base64url"));
      const res = await t.assertWith(legacy, { userHandle: null });
      assert.equal(await reasonOf(res), "PASSKEY_NOT_FOUND");
      const session = await (await worker.fetch(new Request(`${ORIGIN}/api/auth/session`, { headers: { cookie } }), t.env)).json() as {
        passkeys: Array<{ label: string; verified: boolean }>;
      };
      assert.deepEqual(session.passkeys.map((p) => [p.label, p.verified]), [["old", false]]);
      // Re-registering the same authenticator key is refused rather than silently upgraded.
      assert.equal((await t.register(cookie, legacy)).status, 409);
    } finally { t.db.close(); }
  });

  it("requires a session and binds registration challenges to the account that asked", async () => {
    const t = await setup();
    try {
      assert.equal((await t.post("/api/auth/passkey/register/options", {})).status, 401);
      const alice = await t.signIn("alice@example.test");
      const bob = await t.signIn("bob@example.test");
      const { options } = await (await t.post("/api/auth/passkey/register/options", {}, alice.cookie)).json() as {
        options: { challenge: string; rp: { id: string }; user: { id: string } };
      };
      const credential = await (await createSoftwareAuthenticator()).register(options, ORIGIN);
      const stolen = await t.post("/api/auth/passkey/register", { credential }, bob.cookie);
      assert.equal(await reasonOf(stolen), "PASSKEY_CHALLENGE_INVALID");
      const wrongOrigin = await t.register(alice.cookie, await createSoftwareAuthenticator(), { origin: "https://evil.example" });
      assert.equal(await reasonOf(wrongOrigin), "PASSKEY_VERIFICATION_FAILED");
      const noUv = await t.register(alice.cookie, await createSoftwareAuthenticator(), { flags: 0x41 });
      assert.equal(await reasonOf(noUv), "PASSKEY_VERIFICATION_FAILED");
    } finally { t.db.close(); }
  });

  it("applies the signature counter rule, including authenticators that always report 0", async () => {
    const t = await setup();
    try {
      const { cookie } = await t.signIn("counter@example.test");
      const zero = await createSoftwareAuthenticator({ counter: "zero" });
      await t.register(cookie, zero);
      assert.equal((await t.assertWith(zero)).status, 200);
      assert.equal((await t.assertWith(zero)).status, 200);

      const counting = await createSoftwareAuthenticator();
      await t.register(cookie, counting);
      assert.equal((await t.assertWith(counting, { signCount: 5 })).status, 200);
      const cloned = await t.assertWith(counting, { signCount: 5 });
      assert.equal(await reasonOf(cloned), "PASSKEY_COUNTER_REPLAY");
      assert.equal(await reasonOf(await t.assertWith(counting, { signCount: 0 })), "PASSKEY_COUNTER_REPLAY");
      assert.equal((await t.assertWith(counting, { signCount: 6 })).status, 200);
    } finally { t.db.close(); }
  });

  it("checks the user handle only after the signature", async () => {
    const t = await setup();
    try {
      const { cookie } = await t.signIn("handle@example.test");
      const auth = await createSoftwareAuthenticator();
      assert.equal((await t.register(cookie, auth)).status, 201);
      const attacker = await createSoftwareAuthenticator();
      const res = await t.assertWith(auth, { signWith: attacker, userHandle: "YWNjdF9vdGhlcg" });
      assert.equal(await reasonOf(res), "PASSKEY_VERIFICATION_FAILED");
      assert.match(loggedDetails.at(-1)!, /BAD_SIGNATURE/, "an unsigned user handle never decides the outcome");
      const signedWrongHandle = await t.assertWith(auth, { userHandle: "YWNjdF9vdGhlcg" });
      assert.equal(await reasonOf(signedWrongHandle), "PASSKEY_VERIFICATION_FAILED");
      assert.match(loggedDetails.at(-1)!, /USER_HANDLE_MISMATCH/);
    } finally { t.db.close(); }
  });

  it("revokes the session a passkey sign-in replaces", async () => {
    const t = await setup();
    try {
      const { cookie } = await t.signIn("replace@example.test");
      const auth = await createSoftwareAuthenticator();
      assert.equal((await t.register(cookie, auth)).status, 201);
      const options = await t.signInOptions();
      const res = await t.post("/api/auth/passkey/verify", { credential: await auth.authenticate(options, ORIGIN) }, cookie);
      assert.equal(res.status, 200);
      const fresh = res.headers.get("set-cookie")!.split(";")[0]!;
      assert.notEqual(fresh, cookie);
      const session = (c: string) => worker.fetch(new Request(`${ORIGIN}/api/auth/session`, { headers: { cookie: c } }), t.env).then((r) => r.json() as Promise<{ authenticated: boolean }>);
      assert.equal((await session(cookie)).authenticated, false, "the replaced session no longer works");
      assert.equal((await session(fresh)).authenticated, true);
    } finally { t.db.close(); }
  });

  it("rate-limits passkey routes per client IP", async () => {
    const t = await setup();
    try {
      const fromIp = (ip: string) => worker.fetch(new Request(`${ORIGIN}/api/auth/passkey/authenticate/options`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN, "cf-connecting-ip": ip },
        body: "{}",
      }), t.env);
      for (let i = 0; i < 30; i++) assert.equal((await fromIp("198.51.100.7")).status, 200, `request ${i + 1}`);
      const limited = await fromIp("198.51.100.7");
      assert.equal(limited.status, 429);
      assert.equal(limited.headers.get("retry-after"), "60");
      assert.equal((await fromIp("198.51.100.8")).status, 200, "other clients are unaffected");
      t.advance(60_000);
      assert.equal((await fromIp("198.51.100.7")).status, 200, "the window resets");
      // A configured Workers rate limiting binding takes precedence.
      const calls: string[] = [];
      const env = { ...t.env, PASSKEY_RATE_LIMITER: { async limit({ key }: { key: string }) { calls.push(key); return { success: false }; } } };
      const viaBinding = await worker.fetch(new Request(`${ORIGIN}/api/auth/passkey/verify`, {
        method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, "cf-connecting-ip": "203.0.113.9" }, body: "{}",
      }), env);
      assert.equal(viaBinding.status, 429);
      assert.deepEqual(calls, ["passkey:203.0.113.9"]);
    } finally { t.db.close(); }
  });

  it("refuses cross-site and non-JSON state changes from browsers", async () => {
    const t = await setup();
    try {
      const { cookie } = await t.signIn("csrf@example.test");
      const send = (path: string, method: string, headers: Record<string, string>, body?: string) =>
        worker.fetch(new Request(`${ORIGIN}${path}`, { method, headers, ...(body === undefined ? {} : { body }) }), t.env);
      const json = JSON.stringify({ email: "victim@example.test" });
      const rejected: Array<[string, string, Record<string, string>, string?]> = [
        ["/api/auth/magic-link", "POST", { "content-type": "application/json" }, json],
        ["/api/auth/magic-link", "POST", { "content-type": "application/json", origin: "https://evil.example" }, json],
        ["/api/auth/magic-link", "POST", { "content-type": "application/json", origin: "null" }, json],
        ["/api/auth/magic-link", "POST", { "content-type": "text/plain", origin: ORIGIN }, json],
        ["/api/auth/verify", "POST", { "content-type": "application/x-www-form-urlencoded", origin: "https://evil.example" }, "token=x"],
        ["/api/auth/passkey/verify", "POST", { "content-type": "text/plain", origin: "https://evil.example" }, "{}"],
        ["/api/auth/logout", "POST", { cookie, origin: "https://evil.example" }],
        ["/api/billing/checkout", "POST", { cookie, "content-type": "application/json", origin: "https://vapor.town.evil.example" }, "{}"],
        ["/api/billing/portal", "POST", { cookie }],
        ["/api/devices/dev_x", "DELETE", { cookie, origin: "https://evil.example" }],
        ["/api/device/approve", "POST", { cookie, "content-type": "text/plain", origin: ORIGIN }, "{}"],
      ];
      for (const [path, method, headers, body] of rejected) {
        const res = await send(path, method, headers, body);
        assert.equal(res.status, 403, `${method} ${path} ${JSON.stringify(headers)}`);
        assert.equal(((await res.json()) as { error: { code: string } }).error.code, "CROSS_SITE_REQUEST_REJECTED");
      }
      // A GET never mints a session: it sends the browser to the sign-in page.
      const magic = await (await t.post("/api/auth/magic-link", { email: "victim@example.test" })).json() as { devPreview: { token: string } };
      const getVerify = await worker.fetch(new Request(`${ORIGIN}/api/auth/verify?token=${magic.devPreview.token}`), t.env);
      assert.equal(getVerify.status, 303, "GET /api/auth/verify is refused");
      assert.equal(getVerify.headers.get("set-cookie"), null);
      assert.equal(getVerify.headers.get("location"), `/auth/verify?token=${magic.devPreview.token}`);
      // The token was not consumed: the same-origin POST from the page still works.
      assert.equal((await t.post("/api/auth/verify", { token: magic.devPreview.token })).status, 200);

      // The session survived the forged logout.
      const session = await (await worker.fetch(new Request(`${ORIGIN}/api/auth/session`, { headers: { cookie } }), t.env)).json() as { authenticated: boolean };
      assert.equal(session.authenticated, true);
      // Same-origin JSON requests from the page work, as do bearer clients and the signed webhook.
      assert.equal((await send("/api/auth/magic-link", "POST", { "content-type": "application/json; charset=utf-8", origin: ORIGIN }, json)).status, 200);
      assert.notEqual((await send("/api/devices/push-token", "POST", { authorization: "Bearer vpt_unknown", cookie }, "{}")).status, 403);
      assert.notEqual((await send("/api/billing/webhook", "POST", { "stripe-signature": "t=1,v1=00" }, "{}")).status, 403);
      assert.equal((await send("/api/auth/logout", "POST", { cookie, origin: ORIGIN, "content-type": "application/json" }, "{}")).status, 200);
    } finally { t.db.close(); }
  });

  it("accepts loopback origins only in dev mode", async () => {
    const t = await setup();
    try {
      const fromLocal = (env: typeof t.env, origin: string) => worker.fetch(new Request(`${ORIGIN}/api/auth/magic-link`, {
        method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ email: "dev@example.test" }),
      }), env);
      for (const origin of ["http://localhost:5174", "http://127.0.0.1:8787", "http://[::1]:3000"]) {
        assert.equal((await fromLocal(t.env, origin)).status, 200, origin);
      }
      assert.equal((await fromLocal(t.env, "http://localhost.evil.example")).status, 403);
      const live = { ...t.env, AUTH_MODE: "live" };
      assert.equal((await fromLocal(live, "http://localhost:5174")).status, 403, "never in live mode");
    } finally { t.db.close(); }
  });
});

describe("passkey rate-limit keys", () => {
  it("groups IPv6 clients by /64 and keeps IPv4 addresses whole", () => {
    assert.equal(clientRateKey("203.0.113.9"), "203.0.113.9");
    assert.equal(clientRateKey("2001:db8:abcd:12:1::5"), "2001:db8:abcd:12::/64");
    assert.equal(clientRateKey("2001:DB8:ABCD:0012:ffff:ffff:ffff:ffff"), "2001:db8:abcd:12::/64");
    assert.equal(clientRateKey("2001:db8::1"), "2001:db8:0:0::/64");
    assert.equal(clientRateKey("::1"), "0:0:0:0::/64");
  });

  it("evicts in constant time from the front and never grows past its bound", () => {
    const limiter = createFixedWindowLimiter(2, 1000, 3);
    assert.equal(limiter.allow("a", 0), true);
    assert.equal(limiter.allow("a", 1), true);
    assert.equal(limiter.allow("a", 2), false);
    for (const [i, key] of ["b", "c", "d", "e"].entries()) limiter.allow(key, 10 + i);
    assert.equal(limiter.size(), 3);
    // "a" was evicted, so it starts a fresh window.
    assert.equal(limiter.allow("a", 20), true);
    assert.equal(limiter.size(), 3);
    // After the window, expired entries are dropped as new keys arrive.
    limiter.allow("z", 5000);
    assert.equal(limiter.size(), 1);
  });
});
