// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  parseByteRangeHeader,
  serveByteRangeAsset,
} from "../../apps/web/src/server/byte-range";

describe("HTTP 206 byte-range media serving", () => {
  it("handles Apple AVPlayer bytes=0-1 probe, open-ended, suffix, and 416 ranges", async () => {
    const payload = new Uint8Array(256);
    for (let i = 0; i < payload.length; i++) payload[i] = i;

    const makeAsset = () =>
      new Response(payload, {
        status: 200,
        headers: { "content-type": "video/mp4", etag: '"demo"' },
      });

    // 1. Apple AVPlayer initial probe: Range: bytes=0-1
    const probeReq = new Request("https://vapor.town/og/vapor-default.mp4", {
      headers: { range: "bytes=0-1" },
    });
    const probeRes = await serveByteRangeAsset(probeReq, makeAsset());
    assert.equal(probeRes.status, 206);
    assert.equal(probeRes.headers.get("accept-ranges"), "bytes");
    assert.equal(probeRes.headers.get("content-range"), "bytes 0-1/256");
    assert.equal(probeRes.headers.get("content-length"), "2");
    assert.deepEqual(new Uint8Array(await probeRes.arrayBuffer()), new Uint8Array([0, 1]));

    // 2. HEAD without Range reports exact content-length and accept-ranges
    const headReq = new Request("https://vapor.town/og/vapor-default.mp4", {
      method: "HEAD",
    });
    const headRes = await serveByteRangeAsset(headReq, makeAsset());
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get("accept-ranges"), "bytes");
    assert.equal(headRes.headers.get("content-length"), "256");
    assert.equal((await headRes.arrayBuffer()).byteLength, 0);

    // 3. Suffix range: bytes=-16
    const suffixReq = new Request("https://vapor.town/og/vapor-default.mp4", {
      headers: { range: "bytes=-16" },
    });
    const suffixRes = await serveByteRangeAsset(suffixReq, makeAsset());
    assert.equal(suffixRes.status, 206);
    assert.equal(suffixRes.headers.get("content-range"), "bytes 240-255/256");
    assert.deepEqual(
      new Uint8Array(await suffixRes.arrayBuffer()),
      payload.subarray(240, 256),
    );

    // 4. Unsatisfiable range returns 416
    const badReq = new Request("https://vapor.town/og/vapor-default.mp4", {
      headers: { range: "bytes=999-1000" },
    });
    const badRes = await serveByteRangeAsset(badReq, makeAsset());
    assert.equal(badRes.status, 416);
    assert.equal(badRes.headers.get("content-range"), "bytes */256");
  });

  it("slices arbitrary valid byte ranges identically to Uint8Array.subarray (PBT)", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uint8Array({ minLength: 4, maxLength: 512 }),
        fc.nat(),
        fc.nat(),
        async (bytes, rawA, rawB) => {
          const total = bytes.byteLength;
          const a = rawA % total;
          const b = rawB % total;
          const start = Math.min(a, b);
          const end = Math.max(a, b);

          const parsed = parseByteRangeHeader(`bytes=${start}-${end}`, total);
          assert.deepEqual(parsed, { start, end });

          const req = new Request("https://vapor.town/og/vapor-default.mp4", {
            headers: { range: `bytes=${start}-${end}` },
          });
          const asset = new Response(bytes, {
            status: 200,
            headers: { "content-type": "video/mp4" },
          });
          const res = await serveByteRangeAsset(req, asset);
          assert.equal(res.status, 206);
          assert.equal(res.headers.get("content-range"), `bytes ${start}-${end}/${total}`);
          assert.equal(res.headers.get("content-length"), String(end - start + 1));
          const got = new Uint8Array(await res.arrayBuffer());
          assert.deepEqual(got, bytes.subarray(start, end + 1));
        },
      ),
      { numRuns: 50 },
    );
  });
});
