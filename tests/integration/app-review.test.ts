import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import worker, { UserPoolDO, type WorkerEnv } from "../../apps/web/src/worker.ts";
import { createD1BillingStore } from "../../apps/web/src/server/billing-store.ts";
import { resetStripePriceCache } from "../../apps/web/src/server/stripe.ts";
import { createMockWebSocketPair, createSqliteD1Shim, type MockWebSocket } from "../support/relay-runtime.ts";

const ORIGIN = "https://vapor.town";
const REVIEW_EMAIL = "app-review@example.test";
const REVIEW_CODE = "kQ7v-2mXr-Lp9d-Tw4s";
const REVIEW_SHA = createHash("sha256").update(REVIEW_CODE).digest("hex");
let ipCounter = 0;
/** Each test gets its own client address, so the per-IP limiter never carries over. */
const freshIp = () => `198.51.100.${++ipCounter}`;

type Json = Record<string, unknown>;

function harness(config: { email?: string; sha?: string } = { email: REVIEW_EMAIL, sha: REVIEW_SHA }) {
  resetStripePriceCache();
  const { db, d1 } = createSqliteD1Shim();
  const now = 1_800_000_000_000;
  const pending: Promise<unknown>[] = [];
  const sockets: MockWebSocket[] = [];
  const relays = new Map<string, UserPoolDO>();
  const reviewVars = {
    ...(config.email ? { APP_REVIEW_EMAIL: config.email } : {}),
    ...(config.sha ? { APP_REVIEW_CODE_SHA256: config.sha } : {}),
  };
  const env: WorkerEnv = {
    DB: d1, AUTH_MODE: "dev", APP_ORIGIN: ORIGIN, RELAY_REQUIRE_SUBSCRIPTION: "true", ...reviewVars,
    __clock: { nowMs: () => now },
    USER_POOL_DO: {
      idFromName: (name) => name,
      get(id) {
        let relay = relays.get(String(id));
        if (!relay) {
          relay = new UserPoolDO({ waitUntil(p) { pending.push(p); } }, {
            DB: d1, ...reviewVars, __nowMs: () => now,
            __createWebSocketPair() { const pair = createMockWebSocketPair(); sockets.push(pair[0]); return pair; },
            __createUpgradeResponse() { return new Response(null, { status: 200 }); },
          });
          relays.set(String(id), relay);
        }
        return relay;
      },
    },
  };
  const request = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (init.method && init.method !== "GET" && !headers.has("origin")) {
      headers.set("origin", ORIGIN);
      headers.set("content-type", "application/json");
    }
    return worker.fetch(new Request(`${ORIGIN}${path}`, { ...init, headers }), env);
  };
  const reviewSignIn = (email: string, code: string, ip = freshIp()) =>
    request("/api/auth/review-code", { method: "POST", headers: { "cf-connecting-ip": ip }, body: JSON.stringify({ email, code }) });
  const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]!;
  const magicSignIn = async (email: string) => {
    const magic = await (await request("/api/auth/magic-link", { method: "POST", body: JSON.stringify({ email }) })).json() as { devPreview: { token: string } };
    const verified = await request("/api/auth/verify", { method: "POST", body: JSON.stringify({ token: magic.devPreview.token }) });
    return { cookie: cookieOf(verified), user: (await verified.json() as { user: { id: string } }).user };
  };
  const pair = async (cookie: string) => {
    const start = await (await request("/api/device/start", { method: "POST", body: JSON.stringify({ deviceName: "Review iPhone", kind: "ios" }) })).json() as { userCode: string; deviceCode: string };
    const approve = await request("/api/device/approve", { method: "POST", headers: { cookie }, body: JSON.stringify({ userCode: start.userCode }) });
    assert.equal(approve.status, 200);
    const poll = await (await request("/api/device/poll", { method: "POST", body: JSON.stringify({ deviceCode: start.deviceCode }) })).json() as Json & { token: string };
    return { bearer: { authorization: `Bearer ${poll.token}` }, poll };
  };
  const getJson = async (path: string, headers: HeadersInit) => {
    const res = await request(path, { headers });
    return { status: res.status, body: await res.json() as unknown };
  };
  const settle = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  return { db, d1, env, now, sockets, request, reviewSignIn, cookieOf, magicSignIn, pair, getJson, settle };
}

describe("App Review demo account", () => {
  it("is off unless both the email and the code digest are configured", async () => {
    for (const config of [{}, { email: REVIEW_EMAIL }, { sha: REVIEW_SHA }, { email: REVIEW_EMAIL, sha: "not-a-digest" }]) {
      const h = harness(config);
      try {
        const res = await h.reviewSignIn(REVIEW_EMAIL, REVIEW_CODE);
        assert.equal(res.status, 401);
        assert.equal(res.headers.get("set-cookie"), null);
        assert.deepEqual(await res.json(), { ok: false, error: { code: "REVIEW_CODE_REJECTED", message: "That email and review code do not match." } });
        assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM users").get()!["n"], 0);
      } finally { h.db.close(); }
    }
  });

  it("gives one answer for a wrong code, a wrong email, or an empty code, then rate limits", async () => {
    const h = harness();
    try {
      const ip = freshIp();
      const expected = { ok: false, error: { code: "REVIEW_CODE_REJECTED", message: "That email and review code do not match." } };
      for (const [email, code] of [[REVIEW_EMAIL, "wrong-code"], ["someone@example.test", REVIEW_CODE], [REVIEW_EMAIL, ""], ["", ""], ["someone@example.test", "x"]] as const) {
        const res = await h.reviewSignIn(email, code, ip);
        assert.equal(res.status, 401);
        assert.deepEqual(await res.json(), expected);
      }
      const limited = await h.reviewSignIn(REVIEW_EMAIL, REVIEW_CODE, ip);
      assert.equal(limited.status, 429);
      assert.equal(limited.headers.get("retry-after"), "900");
      assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM users").get()!["n"], 0);
      // Another address is unaffected.
      assert.equal((await h.reviewSignIn(REVIEW_EMAIL, REVIEW_CODE)).status, 200);
    } finally { h.db.close(); }
  });

  it("refuses a cross-site review-code request like every other auth POST", async () => {
    const h = harness();
    try {
      const res = await h.request("/api/auth/review-code", {
        method: "POST", headers: { origin: "https://attacker.example", "content-type": "application/json", "cf-connecting-ip": freshIp() },
        body: JSON.stringify({ email: REVIEW_EMAIL, code: REVIEW_CODE }),
      });
      assert.equal(res.status, 403);
    } finally { h.db.close(); }
  });

  it("signs in exactly the configured email with the right code and reuses its account", async () => {
    const h = harness();
    try {
      const first = await h.reviewSignIn(`  ${REVIEW_EMAIL.toUpperCase()} `, `${REVIEW_CODE}\n`);
      assert.equal(first.status, 200);
      const body = await first.json() as { user: { id: string; email: string }; createdUser: boolean };
      assert.equal(body.user.email, REVIEW_EMAIL);
      assert.equal(body.createdUser, true);
      const session = await (await h.request("/api/auth/session", { headers: { cookie: h.cookieOf(first) } })).json() as { authenticated: boolean; user: { email: string } };
      assert.equal(session.authenticated, true);
      assert.equal(session.user.email, REVIEW_EMAIL);

      const second = await h.reviewSignIn(REVIEW_EMAIL, REVIEW_CODE);
      const again = await second.json() as { user: { id: string }; createdUser: boolean };
      assert.equal(again.user.id, body.user.id);
      assert.equal(again.createdUser, false);
      assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM users").get()!["n"], 1);
      // The minted sign-in links are consumed: none can be replayed.
      assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM magic_links WHERE consumed_at_ms IS NULL").get()!["n"], 0);
    } finally { h.db.close(); }
  });

  it("reports Vapor Pro for the review account only, without a subscription row or Stripe", async () => {
    const h = harness();
    try {
      const review = await h.reviewSignIn(REVIEW_EMAIL, REVIEW_CODE);
      const reviewCookie = h.cookieOf(review);
      const status = (await h.getJson("/api/billing/status", { cookie: reviewCookie })).body as Json;
      assert.equal(status["plan"], "pro");
      assert.equal(status["status"], "active");
      assert.equal(status["active"], true);
      assert.equal(status["trialEligible"], false);
      assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM subscriptions").get()!["n"], 0);

      const other = await h.magicSignIn("other@example.test");
      const otherStatus = (await h.getJson("/api/billing/status", { cookie: other.cookie })).body as Json;
      assert.equal(otherStatus["plan"], "free");
      assert.equal(otherStatus["active"], false);

      for (const path of ["/api/billing/checkout", "/api/billing/portal"]) {
        const res = await h.request(path, { method: "POST", headers: { cookie: reviewCookie }, body: "{}" });
        assert.equal(res.status, 409);
        assert.equal(((await res.json()) as { error: { code: string } }).error.code, "BILLING_NOT_AVAILABLE");
      }

      const { poll } = await h.pair(reviewCookie);
      assert.deepEqual(poll["subscription"], { active: true, plan: "pro", status: "active" });
    } finally { h.db.close(); }
  });

  it("shows the demo Mac with sessions, projects, and harnesses to the review account only", async () => {
    const h = harness();
    try {
      const review = await h.pair(h.cookieOf(await h.reviewSignIn(REVIEW_EMAIL, REVIEW_CODE)));
      const hosts = (await h.getJson("/api/relay/v1/hosts", review.bearer)).body as Json[];
      assert.equal(hosts.length, 1);
      assert.equal(hosts[0]!["host_id"], "demo-mac");
      assert.equal(hosts[0]!["name"], "Demo Mac");
      assert.equal(hosts[0]!["online"], true);
      assert.equal(hosts[0]!["account_count"], 4);
      assert.equal(hosts[0]!["project_count"], 3);

      const tasks = (await h.getJson("/api/relay/v1/tasks", review.bearer)).body as Json[];
      assert.equal(tasks.length, 5);
      assert.ok(tasks.every((t) => t["host_id"] === "demo-mac" && t["host_name"] === "Demo Mac"));
      assert.deepEqual(new Set(tasks.map((t) => t["state"])), new Set(["working", "waiting", "idle"]));
      assert.ok(tasks.some((t) => (t["facets"] as Json | undefined)?.["vapor.landing"]));
      const nowSecs = Math.floor(h.now / 1000);
      assert.ok(tasks.every((t) => Number(t["created_at_secs"]) <= nowSecs && Number(t["created_at_secs"]) > nowSecs - 6 * 3600));

      const snapshot = (await h.getJson("/api/relay/v1/snapshot", review.bearer)).body as { accounts: Json[]; leases: Json[] };
      assert.equal(snapshot.accounts.length, 4);
      assert.ok(snapshot.accounts.every((a) => a["host_id"] === "demo-mac" && (a["usage"] as Json)["five_hour"] && (a["usage"] as Json)["weekly"]));
      assert.deepEqual(new Set(snapshot.accounts.map((a) => a["provider"])), new Set(["claude", "codex"]));
      assert.equal(((await h.getJson("/api/relay/v1/projects", review.bearer)).body as Json[]).length, 3);

      // The event stream's first frame carries the same harnesses.
      await h.request("/api/relay/v1/events", { headers: { ...review.bearer, upgrade: "websocket" } });
      const first = JSON.parse(h.sockets.at(-1)!.peer!.sent[0]!) as { type: string; accounts: Json[] };
      assert.equal(first.type, "snapshot");
      assert.equal(first.accounts.length, 4);

      // The demo data uses the shapes a real host sends.
      const real = JSON.parse(readFileSync("tests/fixtures/relay-v1.json", "utf8")).host_hello as { tasks: Json[]; accounts: Json[] };
      for (const key of Object.keys(real.tasks[0]!)) assert.ok(key in tasks[0]!, `task field ${key}`);
      for (const key of Object.keys(real.accounts[0]!)) assert.ok(key in snapshot.accounts[0]!, `harness field ${key}`);

      // Another account with Vapor Pro sees no demo Mac.
      const other = await h.magicSignIn("other@example.test");
      await createD1BillingStore(h.d1).upsertSubscription({ accountId: other.user.id, plan: "pro", status: "active", updatedAtMs: h.now });
      const otherDevice = await h.pair(other.cookie);
      assert.deepEqual((await h.getJson("/api/relay/v1/hosts", otherDevice.bearer)).body, []);
      assert.deepEqual((await h.getJson("/api/relay/v1/tasks", otherDevice.bearer)).body, []);
      assert.deepEqual(((await h.getJson("/api/relay/v1/snapshot", otherDevice.bearer)).body as Json)["accounts"], []);

      // Without Vapor Pro, another account is still refused by the relay.
      const free = await h.magicSignIn("free@example.test");
      const freeDevice = await h.pair(free.cookie);
      assert.equal((await h.request("/api/relay/v1/hosts", { headers: freeDevice.bearer })).status, 402);
    } finally { h.db.close(); }
  });

  it("answers dispatch, hold, dismiss, and Forum requests on the demo Mac without a socket", async () => {
    const h = harness();
    try {
      const { bearer } = await h.pair(h.cookieOf(await h.reviewSignIn(REVIEW_EMAIL, REVIEW_CODE)));
      const json = { ...bearer, "content-type": "application/json" };
      const dispatched = await h.request("/api/relay/v1/dispatch", {
        method: "POST", headers: json,
        body: JSON.stringify({ prompt: "Add a dark mode toggle", project: "weather-app", provider: "claude", host_id: "demo-mac" }),
      });
      assert.equal(dispatched.status, 200);
      const task = ((await dispatched.json()) as { task: Json }).task;
      assert.equal(task["state"], "working");
      assert.equal(task["project"], "weather-app");
      assert.equal(task["host_id"], "demo-mac");
      await h.settle();
      const tasks = (await h.getJson("/api/relay/v1/tasks", bearer)).body as Json[];
      assert.equal(tasks.length, 6);
      assert.ok(tasks.some((t) => t["id"] === task["id"] && t["state"] === "working"));

      const hold = await h.request(`/api/relay/v1/accounts/${encodeURIComponent("claude:work")}/hold?host_id=demo-mac`, { method: "POST", headers: json, body: JSON.stringify({ reason: "Held from Vapor iOS" }) });
      assert.equal(hold.status, 200);
      await h.settle();
      const held = ((await h.getJson("/api/relay/v1/snapshot", bearer)).body as { accounts: Json[] }).accounts.find((a) => a["id"] === "claude:work")!;
      assert.deepEqual(held["readiness"], { held: { reason: "Held from Vapor iOS" } });
      await h.request(`/api/relay/v1/accounts/${encodeURIComponent("claude:work")}/unhold?host_id=demo-mac`, { method: "POST", headers: json, body: "{}" });
      await h.settle();
      const unheld = ((await h.getJson("/api/relay/v1/snapshot", bearer)).body as { accounts: Json[] }).accounts.find((a) => a["id"] === "claude:work")!;
      assert.equal(unheld["readiness"], "ready");

      const focus = await h.request("/api/relay/v1/tasks/demo-task-1/focus?host_id=demo-mac", { method: "POST", headers: json, body: "{}" });
      assert.equal(((await focus.json()) as Json)["focused_block"], true);
      const dismissed = await h.request("/api/relay/v1/tasks/demo-task-5?host_id=demo-mac", { method: "DELETE", headers: bearer });
      assert.deepEqual(await dismissed.json(), { dismissed: true });
      await h.settle();
      assert.equal(((await h.getJson("/api/relay/v1/tasks", bearer)).body as Json[]).length, 5);

      const forum = (await h.getJson("/api/relay/v1/forum/snapshot?host_id=demo-mac", bearer)).body as { threads: Json[]; questions: Json[] };
      assert.ok(forum.threads.length >= 2);
      const question = forum.questions[0]!;
      const answered = await h.request(`/api/relay/v1/forum/questions/${String(question["id"])}/answer?host_id=demo-mac&project=${String(question["project"])}`, {
        method: "POST", headers: json, body: JSON.stringify({ answer: "Keep them for 6 hours.", keep_decision: false }),
      });
      assert.equal(((await answered.json()) as Json)["answer"], "Keep them for 6 hours.");

      const probe = await h.request("/api/relay/v1/probe?host_id=demo-mac", { method: "POST", headers: json, body: "{}" });
      assert.equal(((await probe.json()) as { accounts: Json[] }).accounts.length, 4);
      // Nothing was sent to any socket: the demo Mac has none.
      assert.equal(h.sockets.length, 0);
    } finally { h.db.close(); }
  });

  it("still relays a real Mac paired to the review account alongside the demo Mac", async () => {
    const h = harness();
    try {
      const review = await h.reviewSignIn(REVIEW_EMAIL, REVIEW_CODE);
      const accountId = ((await review.json()) as { user: { id: string } }).user.id;
      const { bearer } = await h.pair(h.cookieOf(review));
      const hostToken = "review-host-token";
      const tokenHash = createHash("sha256").update(hostToken).digest("hex");
      await createD1BillingStore(h.d1).insertDevice({ id: "host-review", accountId, name: "Mac Studio", kind: "mac", hostId: "mac-studio", tokenHash, apnsToken: null, apnsEnvironment: null, lastSeenAtMs: h.now, createdAtMs: h.now, revokedAtMs: null });
      const upgrade = await h.request("/api/relay/agent/ws?hostId=mac-studio&hostName=Mac%20Studio", { headers: { upgrade: "websocket", authorization: `Bearer ${hostToken}` } });
      assert.equal(upgrade.status, 200);
      const rust = JSON.parse(readFileSync("tests/fixtures/relay-v1.json", "utf8"));
      h.sockets[0]!.send(JSON.stringify(rust.host_hello));
      await h.settle();
      const hosts = (await h.getJson("/api/relay/v1/hosts", bearer)).body as Json[];
      assert.deepEqual(hosts.map((host) => host["host_id"]).sort(), ["demo-mac", "mac-studio"]);
      const tasks = (await h.getJson("/api/relay/v1/tasks", bearer)).body as Json[];
      assert.equal(tasks.filter((t) => t["host_id"] === "mac-studio").length, 1);
      assert.equal(tasks.filter((t) => t["host_id"] === "demo-mac").length, 5);
      assert.equal(h.sockets[0]!.closed, false);
    } finally { h.db.close(); }
  });
});
