// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { generateKeyPairSync, sign } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { SealedJournal } from "../../packages/adapters/src/sealed-items/index.ts";
import { type Item, signingBytes, ZERO } from "../../packages/adapters/src/sealed-items/wire.ts";
import type { GroupGrant } from "../../packages/adapters/src/sealed-groups/types.ts";
import { digest, host, type Storage } from "./sealed-files.ts";

/** Restore the same packets and endpoints under a key that permits a hole. */
export function restoreWrongKey(db: DatabaseSync, kind: "composite" | "descending" | "without rowid") {
  const key = kind === "composite" ? "INTEGER" : kind === "descending" ? "INTEGER PRIMARY KEY DESC" : "INTEGER PRIMARY KEY";
  const constraint = kind === "composite" ? ", PRIMARY KEY(seq,ictr)" : "";
  const options = kind === "without rowid" ? " WITHOUT ROWID" : "";
  db.exec(`ALTER TABLE sj_item RENAME TO original;
    CREATE TABLE sj_item(seq ${key}, author TEXT NOT NULL, ictr INTEGER NOT NULL,
      digest TEXT NOT NULL, packet TEXT NOT NULL, stamp TEXT NOT NULL UNIQUE, UNIQUE(author,ictr)${constraint}
    )${options};
    INSERT INTO sj_item SELECT CASE seq WHEN 2 THEN ${kind === "composite" ? 1 : 1.5} ELSE seq END,
      author,ictr,digest,packet,stamp FROM original;`);
}

export function signedJournal(author = "dev_" + "0".repeat(26), storage?: Storage) {
  const h = host(storage);
  const {privateKey, publicKey} = generateKeyPairSync("ed25519");
  const signKey = Uint8Array.from(Buffer.from(publicKey.export({format:"jwk"}).x!, "base64url"));
  const stampSuffix = digest(author).slice(0,16);
  const grant: GroupGrant = {
    author, signKey, epoch: h.scope.epoch, groupId: h.scope.groupId, version: 1,
    generation: h.scope.generation, legacyOff: true, head: digest("head"), freezes: [],
    authors: [{author, signKey, fullReplica: true, approves: true, stampSuffix}],
  };
  const state = {fits: true, grant};
  const build = () => new SealedJournal(h.storage, h.create(), {
    nowMs: () => h.state.now, fits: () => state.fits, current: () => state.grant,
  });
  function hash(item: Item) {
    return digest(Buffer.concat([signingBytes(item), Buffer.from(item.sig)]));
  }
  function resign(item: Item): Item {
    item.sig = sign(null, signingBytes(item), privateKey).toString("base64url");
    return item;
  }
  function next(prior?: Item, refs: string[] = []): Item {
    const ictr = (prior?.ictr ?? 0) + 1;
    return resign({
      group_id: grant.groupId, key_epoch: grant.epoch, head: grant.head, author, ictr,
      prev: prior ? hash(prior) : ZERO, sig: "",
      field: {namespace: "personal", table_name: "mission", pk: digest("opaque"),
        col_name: refs.length ? "attachment" : "note", blob_refs: refs,
        col_hlc: String(ictr).padStart(17, "0") + "-" + stampSuffix},
      ciphertext: Buffer.alloc(4124, ictr).toString("base64url"),
    });
  }
  return { h, state, build, journal: build(), hash, next, resign, grant };
}
