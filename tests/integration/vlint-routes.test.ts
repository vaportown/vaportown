// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { readConfig } from "@vaportown/vlint";
import config from "../../vlint.config.ts";

test("each visual check waits for route content beyond the shared navigation and footer", () => {
  const { states } = readConfig(config, process.cwd());
  const markers = new Map(states.map(({ name, ready }) => [name, ready]));
  assert.deepEqual(states.filter(({ ready }) => !ready).map(({ name }) => name), []);
  // Reading pages have the same heading before the interactive page opens.
  for (const route of ["download", "blog", "model-detail", "docs-getting-started"]) {
    assert.equal(markers.get(route), "main:not([data-prerendered-route]) h1", route);
  }
  assert.equal(markers.get("lab"), ".lab-index-grid .lab-exp-card");
  // These routes mount a heading before their asynchronous result is usable.
  assert.equal(markers.get("pricing"), ".plan-pro button.btn-primary:enabled");
  assert.equal(markers.get("pricing-canceled"), '[role="status"] ~ .plan-grid .plan-pro button.btn-primary:enabled');
  assert.equal(markers.get("account"), "#account-email");
  assert.equal(markers.get("enterprise-no-prices"), ".section-head button");
  assert.equal(markers.get("account-active"), ".status-ok");
  assert.equal(markers.get("device-approved"), "#device-code");
});
