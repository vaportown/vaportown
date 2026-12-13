// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { startRelayFixture } from "../tests/fixtures/relay-runtime.ts";
import { CLI_VERSION } from "../apps/web/src/data/product.ts";

const run = promisify(execFile);
const releases = process.argv.slice(2);
assert.ok(releases.length && releases.length % 2 === 0, "Pass a version and an extracted release directory for each host.");

function request(url, init) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(3000) });
}

async function stopHost(child, stopped) {
  const running = () => child.exitCode === null && child.signalCode === null;
  if (running()) child.kill("SIGTERM");
  const closedInTime = () => Promise.race([stopped.then(() => true), delay(5000, false, { ref: false })]);
  if (await closedInTime()) return;
  // A wedged disposable daemon must fail the regression. This handle belongs to our spawn.
  if (running()) child.kill("SIGKILL");
  assert.ok(await closedInTime(), "The test daemon could not be reaped");
  throw new Error("The test daemon did not shut down gracefully");
}

async function exercise(origin, directory, version, oldHost) {
  const bin = resolve(directory);
  const root = await mkdtemp(join(await realpath(tmpdir()), "vwr-"));
  const home = join(root, "host"), clientHome = join(root, "client");
  const project = join(home, "src", "sample"), socket = join(root, "h.sock");
  const host = oldHost ? "mac1" : "linux2";
  const fixtureBin = join(root, "bin");
  const env = { PATH: fixtureBin + ":/usr/bin:/bin", TMPDIR: root };
  const headers = { authorization: "Bearer phone-token" };
  const endpoint = origin + "/api/relay";
  let daemon, stopped;
  try {
    await mkdir(join(home, ".config/vapor"), { recursive: true });
    await mkdir(join(project, ".git"), { recursive: true });
    await mkdir(clientHome, { mode: 0o700 });
    if (!oldHost) {
      await mkdir(fixtureBin, { mode: 0o700 });
      const provider = await readFile(new URL("../tests/fixtures/slow-model-catalog.sh", import.meta.url));
      await writeFile(join(fixtureBin, "claude"), provider, { mode: 0o700 });
    }
    await writeFile(join(home, ".config/vapor/host-id"), host, { mode: 0o600 });
    for (const name of ["vapor", "vapord"]) {
      const { stdout } = await run(join(bin, name), ["--version"], { env: { ...env, HOME: home }, timeout: 5000 });
      assert.equal(stdout.trim(), name + " " + version);
    }
    daemon = spawn(join(bin, "vapord"), [
      "--socket", socket, "--state", join(home, "pool.json"), "--probe-interval-secs", "0",
      "--relay", "--relay-url", origin,
    ], {
      cwd: project, stdio: ["ignore", "ignore", "inherit"],
      env: { ...env, HOME: home, VAPOR_RELAY_TOKEN: oldHost ? "host-token" : "second-token" },
    });
    stopped = once(daemon, "close");
    stopped.catch(() => {}); // Observe a spawn failure while the first HTTP request is pending.
    const url = path => endpoint + path + "?host_id=" + host;
    const list = url("/v1/missions");
    assert.equal((await request(list)).status, 401);
    const deadline = Date.now() + 10_000;
    while (true) {
      const response = await request(list, { headers });
      if (response.ok) {
        assert.equal((await response.json()).host, host);
        break;
      }
      assert.equal(response.status, 503);
      assert.ok(daemon.exitCode === null && Date.now() < deadline, "Timed out waiting for the fixture host");
      await delay(50);
    }
    async function client(args, local = false, timeout = 10_000) {
      const location = local
        ? { HOME: home, VAPOR_DAEMON_URL: "unix://" + socket }
        : { HOME: clientHome, VAPOR_DAEMON_URL: endpoint, VAPOR_HOST_ID: host, VAPOR_AUTH_TOKEN: "phone-token" };
      const { stdout } = await run(join(bin, "vapor"), args, { cwd: project, env: { ...env, ...location }, timeout });
      return stdout;
    }
    // These legal Mission IDs overlap names that carry private data in other messages.
    const weights = { config_dir: 2, transcript_path: 1, authorization: 3 };
    for (const id of Object.keys(weights)) {
      await client(["mission", "create", id, "Check the guide when asked.", "--cwd", project,
        "--project", "sample", "--daily-fuel", "0", "--capacity", "20", "--estimate", "4"]);
    }
    const show = async () => JSON.parse(await client(["mission", "show", "authorization", "--json"]));
    const before = await show();
    const command = { host, mission_id: "authorization", request_id: "receipt-on-retry",
      expected_revision: before.revision, action: { kind: "grant", microfuel: 1_234_567 } };
    async function grant() {
      const response = await request(url("/v1/missions/commands"), { method: "POST",
        headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(command) });
      assert.equal(response.status, 200);
      return response.json();
    }
    const applied = await grant();
    assert.deepEqual(await grant(), applied);
    assert.deepEqual(await show(), applied);
    assert.equal(applied.balance_microfuel, before.balance_microfuel + command.action.microfuel);
    assert.equal(applied.revision, before.revision + 1);

    const set = ["mission", "share", "studio", "60", "0", "config_dir=2", "transcript_path=1", "authorization=3"];
    const get = ["mission", "pool", "studio"];
    const receipt = JSON.parse(await client(set, oldHost));
    assert.deepEqual(receipt.weights, weights);
    if (oldHost) {
      const response = await request(url("/v1/fuel-pools/studio"), { headers });
      assert.equal(response.status, 409);
      assert.equal((await response.json()).error.code, "HOST_UPDATE_REQUIRED");
      await assert.rejects(client(["mission", "share", "studio", "10", "1", "authorization=1"]), /HTTP 409/);
    } else {
      assert.deepEqual(JSON.parse(await client(get)), receipt);
    }
    assert.deepEqual(JSON.parse(await client(get, true)), receipt);
    console.log("Verified Mission commands, grant replay and fuel-pool compatibility with Vapor " + version);
    if (!oldHost) {
      // The real host probes these accounts in bounded batches. Together their catalogs
      // take longer than the ordinary relay timeout, as can happen on a user's first preview.
      const ids = Array.from({ length: 9 }, (_, i) => "claude:wire-" + i);
      for (const [index, id] of ids.entries()) {
        const profile = join(home, "wire-profile-" + index);
        await mkdir(profile);
        await client(["pool", "add", "--provider", "claude", "--id", id,
          "--label", "Fixture " + index, "--config-dir", profile], true);
      }
      const start = performance.now();
      const preview = JSON.parse(await client(["routing", "preview", "taste", "--project", "sample",
        "--cwd", project], false, 40_000));
      const elapsed = Math.round(performance.now() - start);
      assert.ok(elapsed > 15_000, "The cold fixture must outlast the ordinary 15-second relay timeout");
      assert.deepEqual(preview.routes.map(r => r.account_id).sort(), ids);
      for (const route of preview.routes) {
        assert.equal(route.family, "fable");
        assert.equal(route.model, "claude-fable-20-1");
        assert.equal(route.effort, "max");
      }
      console.log("Verified all nine cold routing results in " + elapsed + " ms");
    }
  } finally {
    try {
      if (daemon) await stopHost(daemon, stopped);
    } finally {
      if (!daemon?.pid || daemon.exitCode !== null || daemon.signalCode !== null) {
        await rm(root, { recursive: true, force: true });
      }
    }
  }
}

const { mf } = await startRelayFixture();
try {
  const address = await mf.ready;
  assert.equal(address.hostname, "127.0.0.1");
  for (let i = 0; i < releases.length; i += 2) {
    const version = releases[i];
    assert.ok(["0.7.0", "0.7.2", "0.7.3", "0.7.4", CLI_VERSION].includes(version), "Unsupported fixture release");
    await exercise(address.origin, releases[i + 1], version, version === "0.7.0");
  }
} finally {
  await mf.dispose();
}
