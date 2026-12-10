// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  APP_REVIEW_DEMO_MAX_POSTS_PER_THREAD,
  APP_REVIEW_DEMO_REBASE_SECS,
  AppReviewDemoMac,
  resolveAppReviewConfig,
  seedDemoHostState,
  timingSafeEqualText,
  verifyAppReviewCode,
} from "../../apps/web/src/server/app-review.ts";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

describe("App Review demo account kernels", () => {
  it("compares text exactly like ===", () => {
    fc.assert(fc.property(fc.string(), fc.string(), (a, b) => {
      assert.equal(timingSafeEqualText(a, b), a === b);
      assert.equal(timingSafeEqualText(a, a), true);
    }));
  });

  it("accepts only the configured email with the configured code", async () => {
    const email = "review@example.test";
    await fc.assert(fc.asyncProperty(
      fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim().length > 0),
      fc.string({ maxLength: 40 }),
      fc.emailAddress(),
      async (code, guess, otherEmail) => {
        const config = resolveAppReviewConfig({ APP_REVIEW_EMAIL: email, APP_REVIEW_CODE_SHA256: sha(code.trim()) });
        assert.ok(config);
        assert.equal(await verifyAppReviewCode(config, email.toUpperCase(), code), true);
        assert.equal(await verifyAppReviewCode(config, email, guess), guess.trim() === code.trim() && guess.trim().length > 0);
        assert.equal(await verifyAppReviewCode(config, otherEmail, code), otherEmail.trim().toLowerCase() === email);
        assert.equal(await verifyAppReviewCode(null, email, code), false);
      },
    ), { numRuns: 60 });
  });

  it("keeps every demo timestamp within hours of now however much time passes", () => {
    fc.assert(fc.property(
      fc.integer({ min: 1_700_000_000, max: 1_900_000_000 }),
      fc.array(fc.integer({ min: 0, max: 30 * 86_400 }), { minLength: 1, maxLength: 8 }),
      (start, gaps) => {
        const state = seedDemoHostState(start);
        const demo = new AppReviewDemoMac(start);
        let now = start;
        for (const gap of gaps) {
          now += gap;
          demo.rebase(state, now);
          for (const task of state.tasks) {
            const created = Number(task["created_at_secs"]);
            assert.ok(created <= now && created >= now - 6 * 3600 - APP_REVIEW_DEMO_REBASE_SECS);
            assert.ok(Number(task["updated_at_secs"]) >= created);
          }
        }
      },
    ));
  });
});

describe("App Review demo Forum", () => {
  it("keeps only the newest replies in each thread", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 120 }), (replies) => {
      const now = 1_800_000_000;
      const demo = new AppReviewDemoMac(now);
      const state = seedDemoHostState(now);
      const before = demo.forum.posts.filter((p) => p["thread_id"] === "thread-1").length;
      for (let i = 0; i < replies; i++) {
        const res = demo.handle(state, "POST", "/v1/forum/posts", { thread_id: "thread-1", body_md: `reply ${i}` }, now + i);
        assert.equal(res.status, 200);
      }
      const thread = demo.forum.posts.filter((p) => p["thread_id"] === "thread-1");
      assert.equal(thread.length, Math.min(APP_REVIEW_DEMO_MAX_POSTS_PER_THREAD, before + replies));
      assert.equal(thread.at(-1)!["body"], `reply ${replies - 1}`);
      // Other threads keep their posts.
      assert.equal(demo.forum.posts.filter((p) => p["thread_id"] === "thread-2").length, 1);
    }), { numRuns: 30 });
  });
});
