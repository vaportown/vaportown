// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { retrySlot } from "../../apps/web/src/server/telemetry-routes.ts";
import { artifactFor, distEvents, runDistStats, type DistCount } from "../../apps/web/src/server/dist-stats.ts";
import { COMMANDS, FEATURES } from "../../apps/web/src/server/telemetry-events.ts";
import { POSTHOG_BATCH_URL, sanitizeEvent } from "../../apps/web/src/server/telemetry-proxy.ts";

const base = { distinct_id: "ee995681-d78d-4af1-8031-68f59d2d9191" };
const asset: DistCount = { source: "github", package: "vapor", version: "v1.2.3", asset: "Vapor-1.2.3-macos.dmg", window: "cumulative", count: 1 };

it("uses the UTC day and public asset identity, independent of counts and reruns", async () => {
  await fc.assert(fc.asyncProperty(fc.nat(30_000), fc.nat(86_399_999), fc.nat(), async (day, offset, count) => {
    const at = day * 86_400_000;
    const [first, other] = await distEvents([asset, { ...asset, version: "v1.2.4" }], at);
    const [retry] = await distEvents([{ ...asset, count }], at + offset);
    const [next] = await distEvents([asset], at + 86_400_000);
    assert.equal(first!.uuid, retry!.uuid);
    assert.equal(first!.timestamp, retry!.timestamp);
    assert.equal(new Set([first!.uuid, other!.uuid, next!.uuid]).size, 3);
  }));
});

it("distinguishes complete, missing, and corrupt counts", async () => {
  await fc.assert(fc.asyncProperty(fc.oneof(fc.nat(), fc.double(), fc.jsonValue()), async count => {
    const parsed = JSON.parse(JSON.stringify(count));
    const valid = Number.isSafeInteger(parsed) && parsed >= 0;
    const result = await runDistStats({ POSTHOG_TOKEN: "phc_fixture" }, {
      fetch: async url => {
        if (url === POSTHOG_BATCH_URL) return Response.json({ status: 1 });
        switch (new URL(url).origin) {
          case "https://api.github.com":
            return Response.json([{ tag_name: "v1", draft: false, assets: [{ name: "binary", download_count: count }] }]);
          case "https://api.npmjs.org":
            return Response.json({ downloads: count });
          case "https://pypistats.org":
            return Response.json({ data: { last_day: count } });
          default:
            return new Response(null, { status: 400 });
        }
      },
    }, 0);
    assert.equal(result.ok, valid);
    assert.equal(result.sent, valid ? 10 : 0);
    for (const source of result.sources) assert.equal(source.status, valid ? "ok" : "invalid");
  }), { numRuns: 35 });
});

it("keeps support files outside the installer categories", () => {
  for (const [name, kind] of [
    ["vapor-v1-aarch64-apple-darwin.tar.gz", "cli"], ["vapor-field-v1-linux.tar.gz", "field"],
    ["Vapor-1-macos.dmg", "desktop"], ["VaporBrowser-1-macos.zip", "browser"], ["vapor-browser-1.mcpb", "browser_mcp"],
    ["vapor-grid-x86_64-pc-windows-msvc.exe", "grid"], ["install.sh", "other"],
    ["trail-x86_64-unknown-linux-gnu", "trail"], ["vapor_trail-1-py3-none-any.whl", "trail"],
    ["VaporAppCore.xcframework.zip", "other"], ["vapor-release.json", "other"], ["appcast.xml", "other"],
  ] as const) {
    assert.equal(artifactFor({ ...asset, asset: name }), kind);
    assert.equal(artifactFor({ ...asset, asset: name + ".sig" }), "other");
  }
});

it("separates Music releases, UI archives and Grid installer requests from Mac app downloads", () => {
  for (const [pkg, name, kind] of [
    ["vapor-grid", "install.ps1", "grid_script"], ["vapor-grid", "install.sh", "grid_script"],
    ["vapor-music", "Vapor-Music-darwin-arm64.dmg", "music"], ["vapor-music", "Vapor-Music-darwin-arm64.zip", "music"],
    ["vapor-music", "Vapor-Music-linux-x64.tar.gz", "music"], ["vapor-music", "vapor-music-2.17.0.tgz", "music"],
    ["vapor-ui", "vapor-ui-v0.1.15.tar.gz", "ui"], ["vapor-mac", "Vapor-0.14.116-macos.zip", "mac"],
  ] as const) {
    const classify = (name: string) => artifactFor({ ...asset, package: pkg, asset: name });
    assert.equal(classify(name), kind);
    for (const extra of [name + ".sig", "SHA256SUMS", "SHA256SUMS.txt", "other.zip"]) {
      assert.equal(classify(extra), "other");
    }
  }
});

// spec[verify telemetry.event.enumerated]
// spec[verify telemetry.event.allowlist]
it("accepts only the finite usage vocabulary, including shape-valid unlisted values", () => {
  for (const [event, key, values] of [["command_run", "command", COMMANDS], ["feature_used", "feature", FEATURES]] as const) {
    const accepted = new Set<string>(values);
    assert.equal(accepted.size, values.length);
    fc.assert(fc.property(fc.oneof(fc.constantFrom(...values), fc.stringMatching(/^[a-z_ ]{1,30}$/)), name => {
      const properties = { app: "vapor-cli", [key]: name, origin: "agent", result: "ok", prompt: "private" };
      const projected = sanitizeEvent({ ...base, event, properties });
      assert.equal(projected !== null, accepted.has(name));
      if (projected) {
        assert.equal(projected.properties[key], name);
        assert.equal(projected.properties.prompt, undefined);
        assert.equal(projected.properties.origin, event === "command_run" ? "agent" : undefined);
        assert.equal(projected.properties.result, event === "feature_used" ? "ok" : undefined);
      }
    }));
  }
});

it("permits exactly the six lifecycle outcomes and requires both versions and method", () => {
  const valid = ["attempt/started", "install/failed", "install/canceled", "restart/ready", "restart/superseded", "restart/expired"];
  for (const stage of ["attempt", "install", "restart", "other"]) {
    for (const result of ["started", "failed", "canceled", "ready", "superseded", "expired", "other"]) {
      for (const method of ["auto", "manual", "rollback", "private"]) {
        for (const to_version of ["unknown", "0.10.0", "private"]) {
          const properties = { app: "vapord", app_version: "0.10.0", stage, result, method, from_version: "0.9.0", to_version };
          const allowed = method !== "private" && to_version !== "private" && (stage !== "restart" || to_version !== "unknown") && valid.includes(stage + "/" + result);
          assert.equal(sanitizeEvent({ ...base, event: "update_lifecycle", properties }) !== null, allowed);
        }
      }
    }
  }
});

it("counts restart success only from the daemon running the target release", () => {
  const ready = { app: "vapord", app_version: "0.9.0", stage: "restart", result: "ready", method: "auto", from_version: "0.8.0", to_version: "0.9.0" };
  const check = (props: object) => sanitizeEvent({ ...base, event: "update_lifecycle", properties: { ...ready, ...props } });
  assert.ok(check({}));
  for (const change of [{ app: "vapor-cli" }, { app: "vapor-desktop" }, { app_version: "0.8.0" }, { to_version: "unknown" },
    { from_version: "0.8.0-private" }, { from_version: "0.8.0+private" }, { method: null }, { stage: undefined }]) {
    assert.equal(check(change), null);
  }
});

it("repairs only the same UTC date after the primary attempt had time to finish", () => {
  fc.assert(fc.property(fc.nat(50_000), fc.nat(86_399_999), (day, offset) => {
    const at = day * 86_400_000 + offset;
    const date = new Date(at).toISOString().slice(0, 10);
    const due = Date.parse(date + "T04:37:00Z");
    assert.equal(retrySlot(at), at < due ? null : Date.parse(date + "T04:17:00Z"));
  }));
  for (const at of [NaN, Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER]) assert.equal(retrySlot(at), null);
});

it("never creates a request counter from arbitrary paths, methods, or response codes", async () => {
  const { countRequest } = await import("../../apps/web/src/server/telemetry-routes.ts");
  const { createSqliteD1Shim } = await import("../support/relay-runtime.ts");
  const { db, d1 } = createSqliteD1Shim();
  try {
    const paths = ["/install.sh", "/mac/appcast.xml", "/api/update/check"];
    await fc.assert(fc.asyncProperty(fc.oneof(fc.constantFrom(...paths), fc.string()), fc.boolean(),
      fc.constantFrom(200, 302, 404, 503), fc.boolean(), async (path, read, status, dnt) => {
        const tasks: Promise<unknown>[] = [];
        countRequest(new Request("https://vapor.town/", { method: read ? "GET" : "HEAD", headers: { DNT: Number(dnt).toString() } }),
          path, status, { DB: d1, POSTHOG_TOKEN: "phc_fixture" }, { waitUntil: task => tasks.push(task) });
        await Promise.all(tasks);
        const expected = paths.includes(path) && read && !dnt && (path === paths[2] ? [200, 503].includes(status) : status === 302);
        assert.equal(tasks.length, Number(expected));
      }));
  } finally {
    db.close();
  }
});
