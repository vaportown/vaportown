// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Offline planning model in USD. It cannot change pricing, plans, or admission.
// node --import tsx scripts/estimate-sync-cost.mjs --accounts 100 --paying 95
// Use --json to see the workload and the cost of each meter. Model one shared
// provider account. Included units can be used by other products or workloads.
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { limits } from "../apps/web/src/server/sync-admission.ts";
import { SYNC_D1_MAX_BYTES, SYNC_R2_MAX_BYTES, SYNC_MAX_MONTHLY_BLOB_PUTS } from "../packages/contracts/src/sync.ts";

const million = 1_000_000;
const gb = 1_000_000_000;
const hours = 31 * 24;
const mib = 2 ** 20;

// Published list rates, 2026-12. Budget for the announced R2 Standard increase.
// https://developers.cloudflare.com/workers/platform/pricing/
// https://developers.cloudflare.com/durable-objects/platform/pricing/
// https://developers.cloudflare.com/d1/platform/pricing/
// https://developers.cloudflare.com/r2/pricing/
// https://stripe.com/pricing and https://stripe.com/billing/pricing
export const rates = Object.freeze({
  workersMinimum: 5, workerMillion: .30, cpuMillionMs: .02,
  doMillion: .15, gbSecondsMillion: 12.50, allocatedGB: .128,
  sqlReadMillion: .001, sqlWriteMillion: 1, d1GB: .75, doGB: .20,
  r2GB: .0185, r2ClassAMillion: 4.5, r2ClassBMillion: .36,
  domesticCardFraction: .029, payment: .30, billingFraction: .007,
});

// These are illustrative loads, never measurements of a person's account.
// HTTP includes authentication, reconnects and repair polls. Model one agent
// hello every 30 s per host. Live traffic and alarms are independent of the
// sync budget. Budget three admission rows per cold frame, including the
// expiration index. Count control and tenant I/O independently of these rows.
const regular = Object.freeze({
  sqlBytes: 80 * mib, r2Bytes: 1024 * mib, http: 40_000, cpuMsPerHttp: 5,
  liveMessages: hours * 120, alarms: 100, billableHours: 6,
  reads: 4 * million, writes: 100_000, admissionWrites: 60_000 + hours * 120 * 3,
  controlReads: 800_000, controlWrites: 2_000, classA: 500, classB: 2_000,
});
const busy = Object.freeze({
  sqlBytes: SYNC_D1_MAX_BYTES, r2Bytes: SYNC_R2_MAX_BYTES, http: limits.requests,
  cpuMsPerHttp: 10, liveMessages: hours * 120 * 3, alarms: 1_000, billableHours: 48,
  reads: limits.readRows, writes: limits.writeRows, admissionWrites: 250_000 + hours * 120 * 3 * 3,
  controlReads: 6 * million, controlWrites: 15_000, classA: SYNC_MAX_MONTHLY_BLOB_PUTS,
  classB: limits.blobRequests - SYNC_MAX_MONTHLY_BLOB_PUTS + limits.blobChecks,
});

export const loads = Object.freeze({
  regular,
  connected: Object.freeze({ ...regular, billableHours: hours }),
  busy,
  stress: Object.freeze({ ...busy, billableHours: hours, admissionWrites: 2 * million,
    classA: limits.blobRequests, classB: limits.blobChecks }),
});

function checkNumber(n, min, max, label) {
  if (!Number.isSafeInteger(n) || n < min || n > max) throw Error("Invalid " + label);
}
const round = x => Math.round(x * 10_000) / 10_000;
const backends = ["d1", "trial", "rollback", "native"];

export function estimate({ accounts = 100, paying = accounts, priceCents = 1000,
  backend = "d1", profile = "regular", shared = false, activeHours } = {}) {
  checkNumber(accounts, 1, 1_000_000, "account count");
  checkNumber(paying, 0, accounts, "paying count");
  checkNumber(priceCents, 1, 100_000, "price in cents");
  if (!Object.hasOwn(loads, profile) || !backends.includes(backend) || typeof shared !== "boolean") {
    throw Error("Invalid profile, backend or allowance mode");
  }
  const per = { ...loads[profile] };
  if (activeHours !== undefined) {
    if (!Number.isFinite(activeHours) || activeHours < 0 || activeHours > hours) throw Error("Invalid billable hours");
    per.billableHours = activeHours;
  }
  // Round the combined invoice for each service, never each tenant's share.
  // In shared mode the minimum and included units are consumed elsewhere.
  const over = (amount, included, unit = 1) =>
    Math.ceil(Math.max(0, amount - (shared ? 0 : included)) / unit);
  const sql = (reads, writes, bytes, rate) =>
    over(accounts * reads, 25_000 * million, million) * rates.sqlReadMillion +
    over(accounts * writes, 50 * million, million) * rates.sqlWriteMillion +
    over(accounts * bytes, 5 * gb, gb) * rate;
  // During a trial or rollback both copies occupy storage for the month.
  // Charge one active tenant, one control plane and one set of R2 objects.
  // Assume equal physical copy sizes. Copy I/O must be measured separately.
  const d1 = backend === "d1" || backend === "rollback";
  const retainsD1 = backend !== "native";
  const retainsNative = backend !== "d1";
  const liveGbSeconds = accounts * per.billableHours * 3600 * rates.allocatedGB;
  const charges = {
    workers: (shared ? 0 : rates.workersMinimum) +
      over(accounts * per.http, 10 * million, million) * rates.workerMillion +
      over(accounts * per.http * per.cpuMsPerHttp, 30 * million, million) * rates.cpuMillionMs,
    doRequests: over(accounts * (per.http + per.alarms + per.liveMessages / 20), million, million) * rates.doMillion,
    doDuration: over(liveGbSeconds, 400_000, million) * rates.gbSecondsMillion,
    d1: sql(per.controlReads + (d1 ? per.reads : 0), per.controlWrites + (d1 ? per.writes : 0),
      (retainsD1 ? per.sqlBytes : 0) + 64 * 1024, rates.d1GB) +
      over((retainsD1 ? accounts : 0) + 1, 100_000) * .10,
    doSql: sql(per.admissionWrites + (d1 ? 0 : per.reads), per.admissionWrites + (d1 ? 0 : per.writes),
      (retainsNative ? per.sqlBytes : 0) + 64 * 1024, rates.doGB),
    r2: over(accounts * per.r2Bytes, 10 * gb, gb) * rates.r2GB +
      over(accounts * per.classA, million, million) * rates.r2ClassAMillion +
      over(accounts * per.classB, 10 * million, million) * rates.r2ClassBMillion,
  };
  const provider = Object.values(charges).reduce((a,b) => a + b, 0);
  const revenue = paying * priceCents / 100;
  const processing = paying * (Math.round(priceCents * rates.domesticCardFraction) / 100 + rates.payment) +
    revenue * rates.billingFraction;
  const remainder = revenue - provider - processing;
  return { accounts, paying, priceCents, backend, profile, shared, per, liveGbSeconds: round(liveGbSeconds),
    charges: Object.fromEntries(Object.entries(charges).map(([key,value]) => [key,round(value)])),
    provider: round(provider), revenue: round(revenue), processing: round(processing),
    contribution: round(remainder), perPayer: paying ? round(remainder / paying) : null,
    marginPercent: paying ? round(100 * remainder / revenue) : null,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { values } = parseArgs({ options: {
    accounts: { type: "string" }, paying: { type: "string" }, shared: { type: "boolean" },
    "active-hours": { type: "string" }, json: { type: "boolean" },
  } });
  const results = [];
  for (const accounts of values.accounts !== undefined ? [Number(values.accounts)] : [1, 2, 10, 100]) {
    for (const backend of backends) for (const profile of Object.keys(loads)) {
      for (const priceCents of [1000, 2000]) {
        results.push(estimate({ accounts, paying: values.paying === undefined ? accounts : Number(values.paying),
          backend, profile, priceCents, shared: values.shared,
          activeHours: values["active-hours"] === undefined ? undefined : Number(values["active-hours"]) }));
      }
    }
  }
  if (values.json) console.log(JSON.stringify({ rates, results }, null, 2));
  else {
    console.log("Monthly USD forecast for synthetic traffic, US cards and pay-as-you-go Billing.");
    console.log("Trial keeps a frozen D1 copy. Rollback keeps a frozen actor copy. Both assume equal SQL sizes and exclude copy traffic.");
    console.table(results.map(({ accounts,paying,backend,profile,priceCents,provider,processing,perPayer,marginPercent }) =>
      ({ accounts,paying,backend,profile,price:priceCents/100,provider,processing,perPayer,marginPercent })));
    console.log("Per payer is contribution after modeled services and collection. Excludes support, taxes, disputes, backups outside R2, and other services. Use --json for assumptions.");
  }
}
