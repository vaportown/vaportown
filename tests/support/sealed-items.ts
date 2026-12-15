// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { generateKeyPairSync, sign } from "node:crypto";
import { SealedJournal } from "../../packages/adapters/src/sealed-items/index.ts";
import { type Item, signingBytes, ZERO } from "../../packages/adapters/src/sealed-items/wire.ts";
import type { GroupGrant } from "../../packages/adapters/src/sealed-groups/types.ts";
import { digest, host, type Storage } from "./sealed-files.ts";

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
