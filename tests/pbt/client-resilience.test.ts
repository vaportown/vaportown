// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../../apps/web/src/worker";
import { shouldReportResourceError } from "../../apps/web/src/lib/analytics";

test("worker permanently redirects http://vapor.town and http://vaportown.co to https", async () => {
  const res = await worker.fetch(new Request("http://vapor.town/download?ref=test"), {});
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("location"), "https://vapor.town/download?ref=test");

  const wwwRes = await worker.fetch(new Request("http://www.vapor.town/harness"), {});
  assert.equal(wwwRes.status, 301);
  assert.equal(wwwRes.headers.get("location"), "https://vapor.town/harness");

  const mirrorRes = await worker.fetch(new Request("http://vaportown.co/"), {});
  assert.equal(mirrorRes.status, 301);
  assert.equal(mirrorRes.headers.get("location"), "https://vaportown.co/");

  const localRes = await worker.fetch(new Request("http://localhost:5173/robots.txt"), {});
  assert.equal(localRes.status, 200);
});

test("shouldReportResourceError ignores third-party beacons and preload hints", () => {
  const origin = "https://vapor.town";
  // Ad-blocked Cloudflare beacon & third-party scripts must not pollute $exception
  assert.equal(
    shouldReportResourceError(
      "script",
      "",
      "https://static.cloudflareinsights.com/beacon.min.js/vce701823e",
      origin,
    ),
    false,
  );
  assert.equal(shouldReportResourceError("script", "", "[url]", origin), false);
  // Aborted font preloads / non-stylesheet links must not pollute $exception
  assert.equal(
    shouldReportResourceError(
      "link",
      "preload",
      "https://vapor.town/fonts/OpenMonoNerd-Regular-latin.woff2",
      origin,
    ),
    false,
  );
  assert.equal(
    shouldReportResourceError(
      "link",
      "modulepreload",
      "https://vapor.town/assets/HarnessPage-abc.js",
      origin,
    ),
    false,
  );
  // First-party /assets/ script and stylesheet failures must be reported
  assert.equal(
    shouldReportResourceError(
      "script",
      "",
      "https://vapor.town/assets/AppPage-DTVeDeV0.js",
      origin,
    ),
    true,
  );
  assert.equal(
    shouldReportResourceError(
      "link",
      "stylesheet",
      "https://vapor.town/assets/index-abc.css",
      origin,
    ),
    true,
  );
  assert.equal(
    shouldReportResourceError("script", "", "/assets/chunk-123.js", origin),
    true,
  );
});
