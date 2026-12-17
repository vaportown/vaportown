// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { parseSeeds } from "../support/dst-seeds.ts";
import { digest, publish, tree } from "../support/sealed-files.ts";
import { signedJournal } from "../support/sealed-items.ts";

// spec[verify crypto.sync.column-sealed]
test("lost replies, overlapping retries, and competing histories keep exactly one pinned receipt", async () => {
  for (const seed of parseSeeds(24)) {
    const {h, build, grant, state, hash, next} = signedJournal();
    try {
      const first = next();
      const roots = [tree("a"), tree("b")];
      for (const graph of roots) await publish(h.store, graph);
      const winner = next(first, [roots[seed & 1]!.root]);
      const loser = next(first, [roots[1 - (seed & 1)]!.root]);
      const chain = [first, winner, next(winner)];
      const check = (head: number) => {
        const {head_seq, changes} = build().pull({since_seq: 0, limit: 3});
        assert.equal(head_seq, head, "seed " + seed);
        assert.deepEqual(changes.map((c) => hash(c.item)), chain.slice(0, head).map(hash));
        const pins = h.storage.sql.exec(`SELECT p.holder, t.root FROM sf_field_pin p
          JOIN sf_transfer t ON t.id=p.id`).toArray();
        assert.deepEqual(pins.map(({holder, root}) => [holder, root]),
          head < 2 ? [] : [[hash(winner), winner.field.blob_refs[0]]], "seed " + seed);
      };
      const prefix = (seed >> 1) & 1;
      if (prefix) await build().push({items: [first]});
      check(prefix);
      const failed = build().push({items: [first, loser]});
      const fault = (seed >> 2) % 3;
      if (fault === 0) state.grant = {...grant, head: digest("advanced")};
      if (fault === 1) h.state.live = false;
      if (fault === 2) state.fits = false;
      await assert.rejects(failed, {code: fault === 2 ? "quota" : "denied"}, "seed " + seed);
      state.grant = grant;
      state.fits = h.state.live = true;
      check(prefix);

      // Lose a successful reply. A cold client races a retry with a fork and
      // an overlapping page. Every completion order has the same outcome.
      await build().push({items: chain.slice(prefix, 2)});
      check(2);
      const [retry, suffix] = await Promise.all([
        build().push({items: chain.slice(0, 2)}),
        build().push({items: chain.slice(seed % 3)}),
        assert.rejects(build().push({items: [first, loser]}), {code: "conflict"}),
      ]);
      assert.deepEqual(retry.receipts.map((r) => r.server_seq), [1, 2]);
      assert.equal(suffix.receipts.at(-1)!.server_seq, 3);
      check(3);
    } finally {
      h.storage.db.close();
    }
  }
});
