// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { SealedStorage } from "../sealed-files/types";
import { digest, grant, opaque, packet, registry, same } from "./policy";
import {
  insist, protectedCall, type GroupActor, type GroupDevice, type GroupGrant, type GroupPolicy,
  type GroupUpdate, type Verified,
} from "./types";
import { Replay } from "./verifier";

export { SealedGroupError, type Advertisement, type GroupActor, type GroupAuthor, type GroupDevice,
  type GroupFreeze, type GroupGrant, type GroupPolicy, type GroupUpdate } from "./types";

interface Tip { head: string; version: number }

/** Account-local Durable Object SQL. A cold read replays the complete bounded
 * log in the client verifier. Every read checks live registrations, including
 * reads inside the file and journal transactions. */
export class SealedGroups {
  private readonly account: string;
  private cached?: Verified;

  constructor(
    private readonly storage: SealedStorage,
    private readonly module: WebAssembly.Module,
    private readonly policy: GroupPolicy,
  ) {
    this.account = opaque(policy.accountId);
    new Replay(module);
    protectedCall("storage", () => storage.transactionSync(() => {
      storage.sql.exec(`CREATE TABLE IF NOT EXISTS sg_tip (
        id INTEGER PRIMARY KEY CHECK(id=1), account TEXT NOT NULL,
        version INTEGER NOT NULL, head TEXT NOT NULL)`);
      storage.sql.exec(`CREATE TABLE IF NOT EXISTS sg_versions (
        version INTEGER PRIMARY KEY CHECK(version BETWEEN 1 AND 32),
        head TEXT NOT NULL UNIQUE, packet TEXT NOT NULL)`);
      storage.sql.exec(`CREATE TABLE IF NOT EXISTS sg_binding (
        author TEXT PRIMARY KEY, device TEXT NOT NULL UNIQUE,
        generation TEXT NOT NULL, public_key TEXT NOT NULL UNIQUE)`);
    }));
  }

  private tip(): Tip | null {
    const [row] = this.storage.sql.exec(`SELECT account, version, head,
      (SELECT count(*) FROM sg_versions) AS n,
      (SELECT head FROM sg_versions ORDER BY version DESC LIMIT 1) AS latest FROM sg_tip`).toArray();
    if (!row) return null;
    insist(row.account === this.account && digest(row.head) && row.head === row.latest &&
      typeof row.version === "number" && row.version === row.n, "storage");
    return {version: row.version, head: row.head};
  }

  private bindings(): GroupDevice[] {
    return this.storage.sql.exec(`SELECT author, device AS deviceId, generation, public_key AS signKey
      FROM sg_binding LIMIT 17`).toArray().map((row) => {
      insist(typeof row.deviceId === "string" && typeof row.generation === "string" &&
        typeof row.author === "string" && digest(row.signKey), "storage");
      return {deviceId: row.deviceId, generation: row.generation, author: row.author, signKey: row.signKey};
    });
  }

  private replay(engine: Replay, tip: Tip | null): Verified | undefined {
    const versions = this.storage.sql.exec(`SELECT version, head, packet FROM sg_versions ORDER BY version LIMIT 33`).toArray();
    insist(versions.length === (tip?.version ?? 0), "storage");
    let view: Verified | undefined;
    for (const entry of versions) {
      insist(typeof entry.packet === "string", "storage");
      view = engine.check(entry.packet);
      insist(view.version === entry.version && view.head === entry.head, "storage");
    }
    insist(view?.head === tip?.head, "storage");
    return view;
  }

  read(actor: GroupActor): GroupGrant {
    return protectedCall("storage", () => {
      const live = registry(this.account, this.policy, actor);
      const tip = this.tip();
      insist(tip);
      if (tip.head !== this.cached?.head || tip.version !== this.cached.version) {
        const verified = this.replay(new Replay(this.module), tip);
        insist(verified);
        this.cached = verified;
      }
      return grant(this.cached, this.bindings(), live);
    });
  }

  advance(actor: GroupActor, update: GroupUpdate): GroupGrant {
    return this.advanceBatch(actor, [update]);
  }

  /** Multiple changes may only remove members. A surviving approver can
   * exclude several revoked registrations without opening an interim head. */
  advanceBatch(actor: GroupActor, updates: readonly GroupUpdate[]): GroupGrant {
    insist(Array.isArray(updates) && updates.length > 0 && updates.length <= 7, "invalid");
    const packets = protectedCall("invalid", () => Array.from(updates, packet));
    return protectedCall("storage", () => {
      const result = this.storage.transactionSync(() => {
        const live = registry(this.account, this.policy, actor);
        const {caller} = live;
        const previous = this.tip();
        const engine = new Replay(this.module);
        let view = this.replay(engine, previous);
        const pinned = this.bindings();
        if (view) {
          insist(view.authors.some((m) => m.author === caller.author && m.approves && m.signKey === caller.signKey)
            && same(pinned.find((p) => p.author === caller.author), caller));
          const last = this.storage.sql.exec(`SELECT packet FROM sg_versions
            ORDER BY version DESC LIMIT ?`, packets.length).toArray().reverse();
          if (last.length === packets.length && last.every((row, i) => row.packet === packets[i])) {
            insist(view.signer === caller.author);
            return {view, receipt: grant(view, pinned, live)};
          }
        } else {
          insist(pinned.length === 0, "storage");
        }
        for (const text of packets) {
          const next = engine.check(text);
          insist(caller.author === next.signer);
          if (packets.length > 1) insist(view && next.freezes.length > view.freezes.length, "invalid");
          for (const member of next.authors) {
            if (view?.authors.some((v) => v.author === member.author)) continue;
            const device = live.roster.get(member.author);
            insist(device && device.signKey === member.signKey && !pinned.some((p) =>
              p.deviceId === device.deviceId || p.signKey === device.signKey || p.author === device.author));
            this.storage.sql.exec(`INSERT INTO sg_binding(author,device,generation,public_key) VALUES(?,?,?,?)`,
              device.author, device.deviceId, device.generation, device.signKey);
            pinned.push(device);
          }
          this.storage.sql.exec(`INSERT INTO sg_versions(version,head,packet) VALUES(?,?,?)`,
            next.version, next.head, text);
          view = next;
        }
        insist(view, "invalid");
        const fresh = registry(this.account, this.policy, actor);
        insist(same(fresh.caller, caller));
        const receipt = grant(view, this.bindings(), fresh);
        if (!previous) {
          this.storage.sql.exec("INSERT INTO sg_tip(id,account,version,head) VALUES(1,?,?,?)",
            this.account, view.version, view.head);
        } else {
          const changed = this.storage.sql.exec(`UPDATE sg_tip SET version=?, head=?
            WHERE id=1 AND account=? AND version=? AND head=? RETURNING head`,
            view.version, view.head, this.account, previous.version, previous.head).toArray();
          insist(changed.length === 1, "conflict");
        }
        return {view, receipt};
      });
      this.cached = result.view;
      return result.receipt;
    });
  }
}
