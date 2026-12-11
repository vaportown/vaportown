// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { object, keys, number, id, hostId } from "./view-fields.js";
import type { PairedViewAuthority } from "./session-views.js";

export const pairedFuelAudience = "vapor.fuel.paired.v1";
export const pairedFuelRead = "fuel-window-paired-read-v1";
export type PairedFuelAuthority = Omit<PairedViewAuthority, "audience"> & {
  audience: typeof pairedFuelAudience;
};
export interface FuelViewRead {
  query: "fuel.window";
  host_id: string;
  grant_id: string;
}
export interface FuelSeries {
  window: { start_secs: number; bucket_secs: number; buckets: number };
  marks: Array<{
    id: string;
    revision: string;
    start_secs: number;
    measured_microfuel: string;
    measured_passes: number;
    unpriced_passes: number;
  }>;
}
export function fuelViewRead(v: unknown): v is FuelViewRead {
  return (
    object(v) &&
    keys(v, ["query", "host_id", "grant_id"]) &&
    v.query === "fuel.window" &&
    hostId(v.host_id) &&
    id(v.grant_id, "f-")
  );
}

/** Mirrors vapor-proto::FuelSeries. Decimal sums can exceed JavaScript's safe integer range. */
export function fuelViewSeries(v: unknown): v is FuelSeries {
  if (!object(v) || !keys(v, ["window", "marks"]) || !object(v.window) || !Array.isArray(v.marks))
    return false;
  const w = v.window;
  if (
    !keys(w, ["start_secs", "bucket_secs", "buckets"]) ||
    !number(w.start_secs, Number.MAX_SAFE_INTEGER) ||
    !number(w.bucket_secs, 0xffffffff) ||
    !w.bucket_secs ||
    !number(w.buckets, 64) ||
    !w.buckets ||
    !Number.isSafeInteger(w.start_secs + w.bucket_secs * w.buckets) ||
    v.marks.length !== w.buckets
  )
    return false;
  const ids = new Set<string>();
  let passes = 0;
  for (const [i, m] of v.marks.entries()) {
    if (
      !object(m) ||
      !keys(m, [
        "id",
        "revision",
        "start_secs",
        "measured_microfuel",
        "measured_passes",
        "unpriced_passes",
      ]) ||
      !id(m.id, "m-") ||
      ids.has(m.id) ||
      !id(m.revision, "v-") ||
      m.start_secs !== w.start_secs + i * w.bucket_secs ||
      !number(m.measured_passes, 256) ||
      !number(m.unpriced_passes, 256) ||
      typeof m.measured_microfuel !== "string" ||
      m.measured_microfuel.length > 22 ||
      !/^(?:0|[1-9][0-9]*)$/.test(m.measured_microfuel) ||
      BigInt(m.measured_microfuel) > BigInt(m.measured_passes) * ((1n << 63n) - 1n)
    )
      return false;
    passes += m.measured_passes + m.unpriced_passes;
    if (passes > 256) return false;
    ids.add(m.id);
  }
  return true;
}
