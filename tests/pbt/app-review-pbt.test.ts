import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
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
