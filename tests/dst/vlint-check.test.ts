// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { checkBatch } from "../../scripts/vlint-shard-check.mjs";
import { parseSeeds } from "../support/dst-seeds.ts";

const url = "http://127.0.0.1:4173";
const views = ["phone", "phone.dark", "narrow"].map(name => ({
  name, width: name === "narrow" ? 320 : 390, height: name === "narrow" ? 640 : 844,
}));
const states = [{ name: "home", views }, { name: "models", views: views.slice(0, 2) }];
const batch = { url, states, jobs: "2" };
const receipt = { executable: "/chromium-1255/chrome", version: "159.0", playwright: "1.65.1",
  muted: true, disabledFeatures: ["PaintHolding", "MacAppCodeSignClone"] };
const busy = { kind: "busy", where: "", selector: "",
  message: "The page stopped answering: vlint's checks on it did not finish within 63s, so the look stopped there." };
const clean = states.flatMap(state => state.views.map(view => ({
  state: state.name, view: view.name, url: url + "/" + state.name, status: 200,
  viewport: { width: view.width, height: view.height },
  picture: "view.png", fullPicture: "full.png", findings: [], notes: [], ms: 1200,
})));
const reports = (looks: unknown[], ok = false) => ({ ok, origin: url, live: false, receipt, looks, skipped: [], notes: [] });
function attempt(report: ReturnType<typeof reports>) {
  return { status: report.ok ? 0 : 1, stdout: JSON.stringify(report) };
}

function simulate(...responses: unknown[]) {
  const calls: string[][] = [];
  const messages: string[] = [];
  const status = checkBatch(batch, (bin: string, args: string[]) => {
    assert.equal(bin, "npx");
    const response = responses[calls.length];
    calls.push(args);
    assert.ok(response, "no extra browser runs");
    return response;
  }, (s: string) => messages.push(s));
  return { calls, status, log: messages.join("\n") };
}

function timeout(index: number) {
  return { ...clean[index]!, findings: [busy], ms: 64001, fullPicture: null };
}

it("rechecks just the stalled view in a fresh process and reports both browser receipts", () => {
  for (const index of clean.keys()) {
    const stalled = timeout(index);
    const first = reports(clean.map((look, i) => i === index ? stalled : look));
    const { status, calls, log } = simulate(attempt(first), attempt(reports([clean[index]], true)));
    assert.equal(status, 0);
    assert.deepEqual(calls, [
      ["--no-install", "vlint", "check", "--json", "--jobs", "2", "--url", url, "home", "models"],
      ["--no-install", "vlint", "check", "--json", "--jobs", "1", "--url", url, "--at", stalled.view, stalled.state],
    ]);
    assert.match(log, /warning/i);
    assert.ok(log.includes(busy.message));
    assert.equal(log.split(receipt.executable).length, 3);
  }
});

it("checks both light and dark inspections when the same viewport stalls in each theme", () => {
  const first = attempt(reports(clean.map((look, i) => i < 2 ? timeout(i) : look)));
  const one = attempt(reports([clean[0]], true)), two = attempt(reports([clean[1]], true));
  const pass = simulate(first, one, two);
  assert.equal(pass.status, 0);
  assert.deepEqual(pass.calls.slice(1).map(call => call.slice(-3)), [
    ["--at", "phone", "home"], ["--at", "phone.dark", "home"],
  ]);
  const again = simulate(first, attempt(reports([timeout(0)])));
  assert.equal(again.status, 1);
  assert.equal(again.calls.length, 2);
  const incomplete = simulate(first, one, attempt(reports([timeout(1)])));
  assert.equal(incomplete.status, 1);
  assert.equal(incomplete.calls.length, 3);
  const stolen = simulate(first, one, one);
  assert.equal(stolen.status, 1);
  for (const indexes of [[0, 2], [0, 3], [0, 1, 2]]) {
    const stalled = attempt(reports(clean.map((look, i) => indexes.includes(i) ? timeout(i) : look)));
    const result = simulate(stalled);
    assert.equal(result.status, 1);
    assert.equal(result.calls.length, 1);
  }
});

it("preserves the original failures and never retries another check or a partial batch", () => {
  const good = simulate(attempt(reports(clean, true)));
  assert.equal(good.status, 0);
  assert.equal(good.calls.length, 1);

  const timed = timeout(3);
  const layout = { ...busy, kind: "contrast", message: "Low contrast", selector: ".title" };
  const first = reports(clean.map((look, i) => i === 3 ? timed : look));
  const normal = attempt(first);
  for (const response of [
    { ...normal, error: Error("interrupted") }, { ...normal, status: null, signal: "SIGTERM" },
    { ...normal, status: 2 }, { ...normal, status: 3 }, { ...normal, status: 0 },
    { ...normal, stdout: busy.message }, { ...normal, stdout: normal.stdout.slice(0, -1) },
    attempt({ ...first, live: true }), attempt({ ...first, origin: "https://example.test" }),
    attempt(reports(first.looks.with(3, { ...timed, ms: 100 }))),
    attempt({ ...first, receipt: { ...receipt, muted: false } }),
    attempt(reports(first.looks.slice(1))), attempt(reports(first.looks.with(0, clean[1]))),
    attempt(reports(first.looks.with(0, timeout(0)))),
    attempt(reports(first.looks.with(0, { ...clean[0], picture: null }))),
    attempt(reports(first.looks.with(3, { ...timed, findings: [{ ...busy, kind: "expect" }] }))),
    attempt(reports(first.looks.with(3, { ...timed, findings: [{ ...busy, message: "Still loading" }] }))),
    attempt(reports(first.looks.with(3, { ...timed, findings: [busy, layout] }))),
  ]) {
    const failure = simulate(response);
    assert.notEqual(failure.status, 0);
    assert.equal(failure.calls.length, 1);
  }
  const mixed = simulate(attempt(reports(first.looks.with(0, { ...clean[0], findings: [layout] }))));
  assert.notEqual(mixed.status, 0);
  assert.match(mixed.log, /Low contrast/);
  assert.match(mixed.log, /\.title/);
  assert.ok(mixed.log.includes(busy.message));
});

it("stops after one retry and requires the same page, view, and browser to finish", () => {
  const index = 2;
  const first = attempt(reports(clean.map((look, i) => i === index ? timeout(i) : look)));
  const look = clean[index]!;
  const pass = reports([look], true);
  const failures = [
    attempt(reports([timeout(index)])),
    attempt(reports([{ ...look, findings: [{ ...busy, kind: "expect" }] }])),
    attempt(reports([], true)), attempt(reports([look, look], true)), attempt(reports([clean[0]], true)),
    attempt(reports([{ ...look, url: url + "/other" }], true)),
    attempt(reports([{ ...look, status: null }], true)),
    attempt(reports([{ ...look, viewport: { width: 1200, height: 950 } }], true)),
    attempt(reports([{ ...look, fullPicture: null }], true)),
    attempt(reports([{ ...look, notes: ["The page could not be inspected: context closed"] }], true)),
    attempt({ ...pass, receipt: { ...receipt, executable: "/different" } }),
    { status: 0, stdout: JSON.stringify({ ...pass, skipped: [{ state: look.state }] }) },
    { status: null, signal: "SIGTERM" }, { status: 3, stdout: "error" },
    { ...attempt(pass), status: 1 }, { status: 0, stdout: "" },
  ];
  for (const seed of parseSeeds(48)) {
    const failure = simulate(first, failures[Math.abs(seed) % failures.length]);
    assert.notEqual(failure.status, 0, "DST_SEED=" + seed);
    assert.equal(failure.calls.length, 2);
    assert.match(failure.log, /warning/i);
  }
});
