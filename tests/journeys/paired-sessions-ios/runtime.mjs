// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, writeFile, readFile, chmod, rm } from "node:fs/promises";
import http from "node:http";
import { once } from "node:events";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { startRelayFixture } from "../../fixtures/relay-runtime.ts";
import WebSocket from "ws";
import { prepareFuel } from "./fuel.mjs";

let cancelled = false;
process.once("SIGTERM", () => { cancelled = true; });
process.once("SIGINT", () => { cancelled = true; });
const [base, binary, mode] = process.argv.slice(2);
const fuel = mode === "--fuel";
assert.ok(base && binary, "provide a new private run directory and the test-only daemon binary");
await mkdir(base, { recursive: true, mode: 0o700 });
const root = await mkdtemp(join(base, "pair-"));
const home = join(root, "host"),
  conf = join(home, ".config/vapor");
const user = join(home, "example-project");
await mkdir(conf, { recursive: true, mode: 0o700 });
await mkdir(user, { recursive: true });
const { mf, db } = await startRelayFixture("tests/journeys/paired-sessions-ios/counting-worker.ts");
await db.exec("CREATE TABLE fixture_trace (kind TEXT NOT NULL)");
await db.exec("CREATE TABLE fixture_control (timed_only INTEGER NOT NULL)");
await db.exec("INSERT INTO fixture_control VALUES (1)");
const origin = (await mf.ready).origin;
assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
const token = "vpt_" + "1".repeat(64);
const tokenHash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))).toString(
  "hex",
);
await db.prepare("UPDATE devices SET token_hash=? WHERE id='phone-token'").bind(tokenHash).run();
await writeFile(join(conf, "host-id"), "mac1\n", { mode: 0o600 });
await writeFile(
  join(conf, "cloud.json"),
  JSON.stringify({ relay_url: origin, token: "host-token", host_id: "mac1", device_id: "host-token" }),
  { mode: 0o600 },
);

let daemon, exited;
const logs = [];
function bootHost() {
  daemon = spawn(binary, ["--exact", "command::synthetic_paired_host_fixture", "--nocapture"], {
    cwd: home,
    env: {
      HOME: home,
      PATH: "/usr/bin:/bin",
      TMPDIR: home,
      VAPOR_FIXTURE_HOME: home,
      VAPOR_FIXTURE_ORIGIN: origin,
      VAPOR_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const pipe of [daemon.stdout, daemon.stderr]) pipe.on("data", (chunk) => logs.push(chunk));
  exited = once(daemon, "close");
}
bootHost();
async function stopHost() {
  if (daemon.exitCode === null && daemon.signalCode === null) daemon.kill("SIGTERM");
  await exited;
}
let person;
const remote = (req, bearer = token) =>
  fetch(origin + "/api/relay/v2/queries/read", {
    method: "POST",
    headers: {
      "x-fixture-controller": "1",
      authorization: "Bearer " + bearer,
      "content-type": "application/json",
    },
    body: JSON.stringify(req),
    signal: AbortSignal.timeout(6000),
  });
const local = (path, body, credential = person) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath: join(home, "host.sock"),
        path,
        method: body ? "POST" : "GET",
        headers: { Host: "localhost", authorization: "Bearer " + credential, "content-type": "application/json" },
      },
      (res) => {
        const bytes = [];
        res.on("data", (b) => bytes.push(b));
        res.on("end", () => {
          try {
            const raw = Buffer.concat(bytes);
            resolve({ status: res.statusCode, body: raw.length ? JSON.parse(raw.toString()) : null });
          } catch {
            reject(new Error("non-JSON local response on " + path));
          }
        });
      },
    );
    req.on("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
const admin = async (action, data) => {
  const r = await local("/v2/session-views/" + action, { host_id: "mac1", ...data });
  assert.equal(r.status, 200, "local " + action);
  return r.body;
};
const nativeSockets = [];
try {
  for (let i = 0; i < 100; i++) {
    if (daemon.exitCode !== null) throw new Error("fixture daemon stopped");
    try {
      person = (
        await readFile(join(conf, "local-token"), "utf8").catch(() =>
          readFile(join(home, ".local/share/vapor/local-token"), "utf8"),
        )
      ).trim();
      await local("/v2/meta");
      break;
    } catch {
      await delay(60);
    }
  }
  assert.ok(person);
  const row = await local("/v1/sessions/adopt", {
    pid: 0,
    host_id: "mac1",
    provider: "claude",
    account_id: "example",
    session_id: "synthetic-wrapper",
    native_session_id: "00000000-0000-4000-8000-000000000001",
    cwd: user,
  });
  assert.equal(row.status, 200);
  assert.ok(row.body.project);
  const locator = await admin("create-paired", {
    project: row.body.project,
    instance_id: "sessions",
    device_id: "phone-token",
  });
  assert.deepEqual(Object.keys(locator).sort(), ["audience", "grant_id", "host_id", "issuer", "version"]);
  const q = {
    query: "sessions.list",
    host_id: locator.host_id,
    grant_id: locator.grant_id,
    offset: 0,
    cursor: null,
  };
  for (let i = 0; i < 60; i++) {
    const r = await remote(q);
    if (r.status === 200) break;
    assert.ok([404, 503].includes(r.status), "selected host status " + r.status);
    await delay(100);
  }
  const start = await remote(q);
  assert.equal(start.status, 200);
  assert.equal((await start.json()).total, 0);
  const prep = await admin("prepare", {
    grant_id: locator.grant_id,
    task_id: row.body.id,
    mode: "saved",
    name: "Reviewed test row",
  });
  assert.equal((await admin("admit", { grant_id: locator.grant_id, receipt: prep.receipt })).applied, true);
  const page = await (await remote(q)).json();
  assert.equal(page.total, 1);
  assert.deepEqual(page.rows, [prep.row]);
  const localGrant = await admin("create", { project: row.body.project, instance_id: "local-panel" });
  const blocked = await (await remote({ ...q, grant_id: localGrant.grant_id })).json();
  assert.deepEqual(blocked, { kind: "unavailable" });
  const peerToken = "vpt_" + "2".repeat(64);
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(peerToken))).toString(
    "hex",
  );
  await db
    .prepare(
      "INSERT INTO devices(id,account_id,name,kind,token_hash,last_seen_at_ms,created_at_ms) VALUES('device-b','user','second','ios',?,?,1)",
    )
    .bind(hash, Date.now())
    .run();
  assert.deepEqual(await (await remote(q, peerToken)).json(), { kind: "unavailable" });
  const wsurl = origin.replace("http:", "ws:") + "/api/relay/v2/subscriptions?host_id=mac1";
  const ws = new WebSocket(wsurl, { headers: { "x-fixture-controller": "1", authorization: "Bearer " + token } });
  nativeSockets.push(ws);
  await once(ws, "open");
  const reply = once(ws, "message");
  ws.send(JSON.stringify({ op: "subscribe", subscription: "view", request: q }));
  let f = JSON.parse(String((await reply)[0]));
  assert.equal(f.subscription, "view");
  assert.deepEqual(f.result.rows, page.rows);
  console.log(
    "Verified isolated real host and workerd, one saved row, different iOS device and local grant denied, positive cursor socket.",
  );
  const chart = fuel ? await prepareFuel(home, local, remote, peerToken) : undefined;
  const ready = join(root, "ready.json");
  await writeFile(ready, JSON.stringify({ origin, locator, query: q, row: prep.row, chart }), { mode: 0o600 });
  await writeFile(join(base, "control-path"), ready, { mode: 0o600 });
  console.log("READY " + ready);
  const commands = fuel ? ["layout-offline", "layout-online", "fuel-read", "fuel-disconnect", "fuel-reconnect", "fuel-revoke", "done"] : ["subscribe", "disconnect", "reconnect", "remove", "readmit", "revoke", "done"];
  const until = Date.now() + 15 * 60_000;
  for (const command of commands) {
    for (;;) {
      if (cancelled || Date.now() > until) throw new Error("fixture control timed out at " + command);
      try {
        await readFile(join(root, command));
        break;
      } catch {
        await delay(100);
      }
    }
    if (command === "fuel-read") {
      const count = await db.prepare("SELECT count(*) AS n FROM fixture_trace WHERE kind='fuel'").first("n");
      assert.ok(count > 0, "the iOS SDK loaded the financial series through workerd");
    }
    if (command === "layout-offline" || command === "fuel-disconnect") await stopHost();
    if (command === "layout-online" || command === "fuel-reconnect") {
      bootHost();
      const read = {query: "fuel.window", host_id: "mac1", grant_id: chart.locator.grant_id};
      for (let i=0;i<100;i++) {
        if ((await remote(read)).status === 200) break;
        await delay(100);
      }
      assert.equal((await remote(read)).status, 200);
    }
    if (command === "fuel-revoke") {
      const status=await local("/v2/fuel-views/revoke", {host_id: "mac1",grant_id: chart.locator.grant_id});
      assert.equal(status.status, 200);
      assert.equal(status.body.applied, true);
      assert.equal((await remote({query:"fuel.window",host_id:"mac1",grant_id:chart.locator.grant_id})).status,403);
    }
    if (command === "subscribe") {
      const fallback = await db.prepare("SELECT count(*) AS n FROM fixture_trace WHERE kind='timed'").first("n");
      assert.ok(fallback > 0, "the actual iOS reader used the authorized timed fallback");
      await db.exec("UPDATE fixture_control SET timed_only=0");
    }
    if (command === "disconnect") {
      const sockets = await db.prepare("SELECT count(*) AS n FROM fixture_trace WHERE kind='socket'").first("n");
      assert.ok(sockets > 0, "the actual iOS reader opened the supported subscription");
      await stopHost();
    }
    if (command === "reconnect") {
      bootHost();
      let live = false;
      for (let i = 0; i < 160; i++) {
        try {
          const r = await remote(q);
          if (r.ok && (await r.json()).total === 1) {
            live = true;
            break;
          }
        } catch {}
        await delay(100);
      }
      assert.ok(live, "same private host returned authorized row");
      // Daemon-local person sessions rotate when the disposable host restarts.
      person = (
        await readFile(join(conf, "local-token"), "utf8").catch(() =>
          readFile(join(home, ".local/share/vapor/local-token"), "utf8"),
        )
      ).trim();
    }
    if (command === "remove") {
      assert.equal((await admin("forget", { grant_id: locator.grant_id, row_id: prep.row.id })).applied, true);
      assert.equal((await (await remote(q)).json()).total, 0);
    }
    if (command === "readmit") {
      const fresh = await admin("prepare", {
        grant_id: locator.grant_id,
        task_id: row.body.id,
        mode: "saved",
        name: "Readmitted fixture row",
      });
      assert.equal((await admin("admit", { grant_id: locator.grant_id, receipt: fresh.receipt })).applied, true);
      assert.equal((await (await remote(q)).json()).rows[0].name, "Readmitted fixture row");
    }
    if (command === "revoke") {
      assert.equal((await admin("revoke", { grant_id: locator.grant_id })).applied, true);
      assert.deepEqual(await (await remote(q)).json(), { kind: "unavailable" });
    }
    if (command === "done") {
      const counts = (
        await db.prepare("SELECT kind,count(*) AS n FROM fixture_trace GROUP BY kind ORDER BY kind").all()
      ).results;
      await writeFile(join(base, "transport-counts.json"), JSON.stringify(counts) + "\n");
    }
    await writeFile(join(root, command + "-ack"), "ok", { mode: 0o600 });
    console.log("Verified " + command);
    if (command === "done") await delay(1500);
  }
} finally {
  for (const ws of nativeSockets) ws.terminate();
  if (daemon.exitCode === null && daemon.signalCode === null) daemon.kill("SIGTERM");
  await Promise.race([exited, delay(4000, null, { ref: false })]);
  if (daemon.exitCode === null && daemon.signalCode === null) {
    daemon.kill("SIGKILL");
    await exited;
  }
  const text = Buffer.concat(logs).toString();
  if (text.includes("panicked at")) console.error("Synthetic host fixture exited with a panic");
  await mf.dispose();
  await rm(root, { recursive: true, force: true });
}
