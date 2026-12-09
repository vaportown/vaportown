import assert from "node:assert/strict";
import { describe, it } from "node:test";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";
import { createSoftwareAuthenticator, type SoftwareAuthenticator } from "../support/webauthn-authenticator.ts";

const ORIGIN = "https://vapor.town";

async function setup() {
  const { db, d1 } = createSqliteD1Shim();
  let now = 1_800_000_000_000;
  const env: WorkerEnv = { DB: d1, APP_ORIGIN: ORIGIN, EMAIL_FROM: "auth@vapor.town", AUTH_MODE: "dev", __clock: { nowMs: () => now } };
  const post = (path: string, body: unknown, cookie?: string) => worker.fetch(new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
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
        assert.equal(await t.code(res), expected, name);
        assert.equal(res.headers.get("set-cookie"), null, name);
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
      assert.equal(await t.code(expired), "PASSKEY_CHALLENGE_INVALID");
      // A sign-in challenge cannot complete a registration.
      const signInChallenge = await t.signInOptions();
      const crossPurpose = await t.post("/api/auth/passkey/register", {
        credential: await (await createSoftwareAuthenticator()).register(
          { challenge: signInChallenge.challenge, rp: { id: "vapor.town" }, user: { id: "x" } }, ORIGIN),
      }, cookie);
      assert.equal(await t.code(crossPurpose), "PASSKEY_CHALLENGE_INVALID");
    } finally { t.db.close(); }
  });

  it("rejects unknown and pre-verification credentials the same way", async () => {
    const t = await setup();
    try {
      const { cookie, userId } = await t.signIn("legacy@example.test");
      const unknown = await createSoftwareAuthenticator();
      assert.equal(await t.code(await t.assertWith(unknown)), "PASSKEY_NOT_FOUND");
      // A row stored by the old unverified endpoint stays, but cannot sign in.
      const legacy = await createSoftwareAuthenticator();
      t.db.prepare("INSERT INTO passkeys (credential_id, account_id, public_key_base64url, counter, label, created_at_ms) VALUES (?, ?, ?, 0, 'old', 1)")
        .run(legacy.credentialId, userId, Buffer.from(await legacy.coseKey()).toString("base64url"));
      const res = await t.assertWith(legacy, { userHandle: null });
      assert.equal(res.status, 401);
      assert.equal(await t.code(res), "PASSKEY_NOT_FOUND");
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
      assert.equal(await t.code(stolen), "PASSKEY_CHALLENGE_INVALID");
      const wrongOrigin = await t.register(alice.cookie, await createSoftwareAuthenticator(), { origin: "https://evil.example" });
      assert.equal(await t.code(wrongOrigin), "PASSKEY_VERIFICATION_FAILED");
      const noUv = await t.register(alice.cookie, await createSoftwareAuthenticator(), { flags: 0x41 });
      assert.equal(await t.code(noUv), "PASSKEY_VERIFICATION_FAILED");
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
      assert.equal(cloned.status, 409);
      assert.equal(await t.code(cloned), "PASSKEY_COUNTER_REPLAY");
      assert.equal(await t.code(await t.assertWith(counting, { signCount: 0 })), "PASSKEY_COUNTER_REPLAY");
      assert.equal((await t.assertWith(counting, { signCount: 6 })).status, 200);
    } finally { t.db.close(); }
  });
});
