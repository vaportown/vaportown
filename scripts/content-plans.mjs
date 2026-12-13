// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { inventory } from "./content-review.mjs";

const root = resolve(import.meta.dirname, "..");
const endpoint = "https://vapor.town/api/billing/plans";

// Stripe can return plans in either order. Keep unrelated plans and fields
// out of the source value so a yearly price change leaves monthly copy alone.
export function monthlyPlan(body) {
  assert.ok(body?.ok === true && Array.isArray(body.plans), "Billing plans unavailable");
  const monthly = body.plans.filter((plan) => plan?.id === "monthly");
  assert.equal(monthly.length, 1, "Expected one public monthly plan");
  const { interval, amountCents, currency } = monthly[0];
  assert.ok(typeof interval === "string" && interval.length > 0, "Missing billing interval");
  assert.ok(Number.isSafeInteger(amountCents) && amountCents >= 0, "Invalid amount in cents");
  assert.match(currency, /^[a-z]{3}$/i);
  return { interval, amountCents, currency: currency.toLowerCase() };
}

export function comparePlan(plan, binary) {
  const claim = JSON.parse(readFileSync(join(root, "cumulus.json"), "utf8")).claims["pro.monthly"];
  const [source] = claim.sources;
  assert.equal(source.url, endpoint);
  const config = { claims: { "pro.monthly": { ...claim, sources: [{ ...source, equals: plan }, ...claim.sources.slice(1)] } } };
  const temp = mkdtempSync(join(tmpdir(), "cumulus-plans-"));
  try {
    return inventory(join(root, "apps/web/dist/client"), temp, config, (cwd) => {
      const rows = JSON.parse(execFileSync(binary, ["scan", "--json", "--repo", "site=" + root], { cwd, encoding: "utf8" }));
      if (rows[0].status !== "ok") {
        const passages = rows[0].occurrences.map(({ path, text }) => path.slice(0, -4) + "  " + text.slice(2));
        throw new Error([rows[0].reasons.join(", "), "Public monthly plan " + JSON.stringify(plan), ...passages].join("\n"));
      }
      return rows;
    }, undefined, { subset: true });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const response = await fetch(endpoint, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  assert.ok(response.ok, "Billing plans unavailable (HTTP " + response.status + ")");
  const plan = monthlyPlan(await response.json());
  const result = comparePlan(plan, process.env.CUMULUS_BIN ? resolve(process.env.CUMULUS_BIN) : "cumulus");
  console.log("Public monthly plan matches the snapshot", { ...plan, watched: result.watched });
}
