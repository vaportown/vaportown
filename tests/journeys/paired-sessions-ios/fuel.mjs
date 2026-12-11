// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The selected synthetic Mission passes were born on this same disposable host. */
export async function prepareFuel(home, local, remote, peerToken) {
  const selection = JSON.parse(await readFile(join(home, "fuel-selection.json"), "utf8"));
  const manage = async (operation, data) => {
    const response = await local("/v2/fuel-views/" + operation, data);
    assert.equal(response.status, 200, "local Fuel " + operation);
    return response.body;
  };
  const proposed = await manage("prepare-paired", { device_id: "phone-token", review: selection });
  assert.equal(proposed.device_id, "phone-token");
  const acceptance = {
    host_id: selection.host_id,
    sessions_grant_id: selection.sessions_grant_id,
    grant_id: proposed.review.grant_id,
    receipt: proposed.review.receipt,
  };
  assert.equal((await local("/v2/fuel-views/admit", acceptance)).status, 409);
  assert.equal((await local("/v2/fuel-views/admit-paired", { device_id: "device-b", review: acceptance })).status, 409);
  const locator = await manage("admit-paired", { device_id: "phone-token", review: acceptance });
  assert.deepEqual(Object.keys(locator).sort(), ["audience", "grant_id", "host_id", "issuer", "version"]);
  assert.equal(locator.audience, "vapor.fuel.paired.v1");
  const query = { query: "fuel.window", host_id: locator.host_id, grant_id: locator.grant_id };
  const response = await remote(query);
  assert.equal(response.status, 200);
  const series = await response.json();
  assert.deepEqual(series, proposed.review.series);
  assert.deepEqual(series.marks.map(m => [m.measured_microfuel, m.measured_passes, m.unpriced_passes]),
    [["455000", 1, 0], ["0", 0, 1], ["0", 1, 0], ["0", 0, 0]]);
  const other = await remote(query, peerToken);
  assert.equal(other.status, 403);
  assert.deepEqual(await other.json(), { kind: "unavailable" });
  const localOnly = await manage("prepare", selection);
  const profile = await manage("admit", { ...acceptance, grant_id: localOnly.grant_id, receipt: localOnly.receipt });
  assert.equal((await remote({ ...query, grant_id: profile.grant_id })).status, 403);
  assert.notEqual((await local("/v2/queries/read", query, profile.credential)).status, 200);
  return {locator, mark: series.marks[0]};
}
