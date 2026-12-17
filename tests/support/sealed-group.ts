// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { GroupDevice, Verified } from "../../packages/adapters/src/sealed-groups/types.ts";

/** Isolate the live registration policy. The separate paired check creates
 * signed changes and a Wasm verifier from the Rust checkout. */
export function roster() {
  const bindings: GroupDevice[] = ["1","2","3"].map((c) => ({
    author: "dev_" + c.repeat(25) + "0", deviceId: "peer-" + c, signKey: c.repeat(64), generation: "paired",
  }));
  const first = bindings[0]!;
  const actor = {accountId: "test", deviceId:first.deviceId, generation:first.generation};
  const view: Verified = {
    head:"4".repeat(64), groupId:"5".repeat(64), epoch:"6".repeat(64), signer:first.author,
    version:5, legacyOff:true, freezes:[],
    authors:bindings.map(({author,signKey}) => ({
      author, signKey, fullReplica:true, approves:true, stampSuffix:signKey.slice(0,16),
    })),
  };
  return {bindings, actor, view};
}
