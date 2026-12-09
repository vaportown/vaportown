// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { it } from "node:test";
it("exhaustively checks the bounded relay admission and reconciliation protocol", async () => {
  await import("../../specs/protocols/relay-admission.mjs");
});
