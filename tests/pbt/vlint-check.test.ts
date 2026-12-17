// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { checkBatch } from "../../scripts/vlint-shard-check.mjs";

it("arbitrary text in a finding, note, or CLI stream cannot trigger an inspection retry", () => {
  const url = "http://127.0.0.1:4173";
  const viewport = { width: 320, height: 640 };
  const states = [{ name: "story", views: [{ name: "narrow", ...viewport }] }];
  const receipt = { executable: "/chromium-1255/chrome", version: "159.0", playwright: "1.65.1",
    muted: true, disabledFeatures: ["PaintHolding", "MacAppCodeSignClone"] };
  const timeout = "The page stopped answering: vlint's checks on it did not finish within 63s, so the look stopped there.";
  fc.assert(fc.property(fc.string(), fc.jsonValue(), (suffix, extra) => {
    const look = { state: "story", view: "narrow", viewport, url: url + "/story", status: 200,
      notes: [timeout], ms: 64001, picture: "screen.png", fullPicture: null };
    const report = { origin: url, ok: false, live: false, skipped: [], notes: [], receipt };
    const timeoutFinding = { kind: "busy", message: timeout, where: "", selector: "" };
    const output = (findings: unknown) => JSON.stringify({ ...report, looks: [{ ...look, findings }] });
    for (const stdout of [
      suffix + timeout, JSON.stringify(extra),
      output([{ ...timeoutFinding, kind: "console" }]),
      output([{ ...timeoutFinding, message: timeout + " " + suffix }]),
      output([timeoutFinding, extra]), output([{ ...timeoutFinding, accepted: suffix }]),
      output([timeoutFinding]) + "\n" + JSON.stringify(extra),
    ]) {
      let calls = 0;
      const result = checkBatch({ url, states, jobs: "1" }, () => {
        calls++;
        return { status: 1, stdout };
      }, () => {});
      assert.notEqual(result, 0);
      assert.equal(calls, 1);
    }
  }));
});
