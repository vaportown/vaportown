// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../../apps/web/src/worker";
import { shouldReportResourceError } from "../../apps/web/src/lib/analytics";
import {
  drawRoundRectPath,
  installCanvasRoundRectPolyfill,
} from "../../apps/web/src/lib/canvas-round-rect-polyfill";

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

test("drawRoundRectPath draws clamped rounded rectangles across radius forms", () => {
  const ops: Array<readonly [string, ...number[]]> = [];
  const ctx = {
    moveTo: (x: number, y: number) => ops.push(["moveTo", x, y]),
    lineTo: (x: number, y: number) => ops.push(["lineTo", x, y]),
    quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) =>
      ops.push(["quadraticCurveTo", cpx, cpy, x, y]),
    closePath: () => ops.push(["closePath"]),
    rect: (x: number, y: number, w: number, h: number) => ops.push(["rect", x, y, w, h]),
  };

  drawRoundRectPath(ctx, 10, 20, 100, 40, 50);
  // Radius 50 on height 40 must clamp to scale = 40 / 100 = 0.4 -> radius 20
  assert.deepEqual(ops[0], ["moveTo", 30, 20]);
  assert.deepEqual(ops.at(-1), ["closePath"]);

  ops.length = 0;
  drawRoundRectPath(ctx, 100, 50, -100, -50, [4, 8, 12, 16]);
  assert.deepEqual(ops[0], ["moveTo", 12, 0]);
  assert.deepEqual(ops.at(-1), ["closePath"]);

  // DOMPointInit radii
  ops.length = 0;
  drawRoundRectPath(ctx, 0, 0, 100, 50, { x: 10, y: 20 });
  assert.deepEqual(ops[0], ["moveTo", 10, 0]);
  assert.deepEqual(ops.at(-1), ["closePath"]);

  // Non-finite radii must be a silent no-op per WHATWG CanvasPath.roundRect spec
  ops.length = 0;
  drawRoundRectPath(ctx, 0, 0, 100, 50, Number.NaN);
  drawRoundRectPath(ctx, 0, 0, 100, 50, [4, Number.POSITIVE_INFINITY]);
  drawRoundRectPath(ctx, 0, 0, 100, 50, { x: 4, y: Number.NEGATIVE_INFINITY });
  assert.equal(ops.length, 0);

  // Empty array or >4 elements or negative radii must throw RangeError
  assert.throws(() => drawRoundRectPath(ctx, 0, 0, 100, 50, []), RangeError);
  assert.throws(() => drawRoundRectPath(ctx, 0, 0, 10, 10, -2), RangeError);
  assert.throws(() => drawRoundRectPath(ctx, 0, 0, 10, 10, [1, 2, 3, 4, 5]), RangeError);
});

test("installCanvasRoundRectPolyfill patches missing prototype method without clobbering native", () => {
  const g = globalThis as Record<string, unknown>;
  const orig = g.CanvasRenderingContext2D;
  try {
    const proto: Record<string, unknown> = {};
    g.CanvasRenderingContext2D = { prototype: proto };
    installCanvasRoundRectPolyfill();
    assert.equal(typeof proto.roundRect, "function");

    const nativeFn = () => "native";
    const nativeProto: Record<string, unknown> = { roundRect: nativeFn };
    g.CanvasRenderingContext2D = { prototype: nativeProto };
    installCanvasRoundRectPolyfill();
    assert.equal(nativeProto.roundRect, nativeFn);
  } finally {
    if (orig === undefined) {
      delete g.CanvasRenderingContext2D;
    } else {
      g.CanvasRenderingContext2D = orig;
    }
  }
});
