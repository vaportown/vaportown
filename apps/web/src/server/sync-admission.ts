// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Reservations survive a DO restart. Unused in-memory permits are forfeited on eviction.
export interface SyncBudgetSql {
  exec(sql: string, ...params: (string | number)[]): { toArray(): Record<string, unknown>[] };
}
// Keep mandatory HEAD / fallback GET checks separate from the owner's I/O.
// No write to object storage can draw on this verification allowance.
export const limits = Object.freeze({
  requests: 500_000, blobRequests: 30_000, blobChecks: 30_000,
  readRows: 50_000_000, writeRows: 1_500_000,
});
type Resource = keyof typeof limits;

export class SyncAdmission {
  private month = "";
  private readonly available = new Map<Resource, number>();
  private readonly burst = new Map<Resource, number>();
  private ready = false;
  private readonly sealed = new Set<Resource>();
  constructor(private readonly sql: SyncBudgetSql) {}

  take(month: string, resource: Resource, units: number): boolean {
    if (!Number.isSafeInteger(units) || units <= 0 || units > limits[resource] ||
        !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) || month < this.month) return false;
    if (this.month !== month) {
      this.month = month;
      this.available.clear();
      this.sealed.clear();
      this.burst.clear();
    }
    const local = this.available.get(resource) ?? 0;
    if (units <= local) {
      this.available.set(resource, local - units);
      return true;
    }
    if (this.sealed.has(resource)) return false;
    if (!this.ready) {
      this.sql.exec("CREATE TABLE IF NOT EXISTS sync_admission (resource TEXT PRIMARY KEY, month TEXT NOT NULL, used INTEGER NOT NULL)");
      this.ready = true;
    }
    const row = this.sql.exec("SELECT used,month FROM sync_admission WHERE resource=?", resource).toArray()[0];
    if (row && String(row["month"]) > month) return false;
    const used = row?.["month"] === month ? Number(row["used"]) : 0;
    if (!Number.isSafeInteger(used) || used < 0 || used >= limits[resource]) {
      this.sealed.add(resource);
      return false;
    }
    // A sleeping object loses unused permits. Reserve one request on a cold
    // poll, grow during a burst, and cap unused R2 work at seven operations.
    const size = this.burst.get(resource) ?? (resource === "readRows" ? 64 : 1);
    const max = resource === "blobRequests" || resource === "blobChecks" ? 8 : 256;
    const block = Math.min(limits[resource] - used, Math.max(units - local, size));
    if (block === limits[resource] - used) this.sealed.add(resource);
    if (block <= 0) return false;
    this.sql.exec("INSERT INTO sync_admission (resource,month,used) VALUES (?,?,?) ON CONFLICT(resource) DO UPDATE SET month=excluded.month,used=excluded.used",
      resource, month, used + block);
    this.burst.set(resource, Math.min(size * 2, max));
    const permitted = local + block >= units;
    this.available.set(resource, local + block - (permitted ? units : 0));
    return permitted;
  }
}
