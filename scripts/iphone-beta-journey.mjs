// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { assertNoOverflow, assertReadableOverlay, assertViewport, openInteractivePage } from "./navigation-assertions.mjs";

const base = process.env.VAPOR_JOURNEY_URL;
assert.match(base ?? "", /^http:\/\/127\.0\.0\.1:\d+$/, "Serve a fresh build on loopback and set VAPOR_JOURNEY_URL.");
const output = process.env.VLINT_WALK_DIR;
await mkdir(output, { recursive: true });
const owned = await openBrowser({ from: process.cwd(), timeout: 15000 });
console.log(JSON.stringify({ browser: owned.receipt }));

// spec[verify ui.design.site-and-app]
async function replay(phone) {
  const context = await owned.browser.newContext({
    viewport: phone ? { width: 320, height: 740 } : { width: 1360, height: 924 },
    reducedMotion: "reduce", colorScheme: phone ? "dark" : "light", isMobile: phone, hasTouch: phone,
  });
  const errors = [];
  const user = { id: "fixture-user", email: "fixture@example.test" };
  const plans = [
    { id: "monthly", amountCents: 1000, interval: "month", currency: "usd" },
    { id: "annual", amountCents: 9600, interval: "year", currency: "usd" },
  ];
  const actions = [];
  const billing = [];
  let intent, requestedAtMs = null, switched = false, loseReply = true, signedIn = phone;
  const saved = 1797350400000;
  try {
    await context.route("**/*", async route => {
      const request = route.request();
      const { origin, pathname } = new URL(request.url());
      if (origin !== base) return route.abort();
      if (!pathname.startsWith("/api/")) return route.continue();
      const respond = (json, status = 200) => route.fulfill({ status, json });
      switch (pathname) {
        case "/api/auth/session": return respond({ authenticated: signedIn, user: signedIn ? user : null, authMode: "live", passkeys: [] });
        case "/api/auth/magic-link":
          intent = request.postDataJSON().intent;
          return respond({ ok: true });
        case "/api/auth/verify":
          signedIn = true;
          return respond({ ok: true, user, intent });
        case "/api/auth/passkey/authenticate/options":
          return respond({ ok: true, options: { challenge: "AQID", rpId: "127.0.0.1", userVerification: "required", timeout: 5000 } });
        case "/api/auth/passkey/verify":
          assert.equal(request.postDataJSON().credential.id, "fixture");
          signedIn = true;
          return respond({ ok: true });
        case "/api/auth/logout": signedIn = false; return respond({ ok: true });
        case "/api/billing/status":
          billing.push(pathname);
          return respond({
          plan: phone ? "pro" : "free", active: phone, status: phone ? "active" : "inactive",
          interval: phone ? "year" : null, trialEligible: !phone, configured: true, plans,
        });
        case "/api/billing/plans": billing.push(pathname); return respond({ plans });
        case "/api/account/enterprise": return respond({ state: "idle" });
        case "/api/devices": return respond({ devices: [{
          id: "host", name: "Fixture Mac", kind: "mac", lastSeenAtMs: saved, hasPushToken: false,
        }] });
        case "/api/iphone-beta": {
          if (switched) return respond({ ok: false }, 409);
          if (request.method() === "GET") {
            assert.equal(request.headers()["x-vapor-user-id"], user.id);
          } else {
            const action = request.postDataJSON();
            actions.push(action);
            assert.equal(action.userId, user.id);
            if (action.action === "request") requestedAtMs ??= saved;
            else if (action.action === "withdraw" && action.requestedAtMs === requestedAtMs) requestedAtMs = null;
            else errors.push("Invalid request action");
            if (loseReply) { loseReply = false; return respond({ ok: false }, 503); }
            if (phone && action.action === "withdraw") return route.abort("timedout");
          }
          return respond({ userId: user.id, requestedAtMs });
        }
        case "/api/analytics": case "/api/analytics/config": return respond({ enabled: false });
        case "/api/health": return respond({ status: "ok" });
        default: errors.push(pathname); return route.abort();
      }
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
        writeText: async text => { window.copied = text; },
      } });
      // Never call a real authenticator. The Worker tests cover signatures and replay.
      const data = new Uint8Array([1, 2, 3]).buffer;
      Object.defineProperty(navigator, "credentials", { configurable: true, value: {
        get: async () => ({
          id: "fixture", rawId: data, type: "public-key",
          response: { clientDataJSON: data, authenticatorData: data, signature: data, userHandle: null },
        }),
      } });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8500);
    page.on("pageerror", error => errors.push(error.message));
    const button = name => page.getByRole("button", { name, exact: true });
    const shot = async name => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(output, name + ".png"), fullPage: true });
      await assertNoOverflow(page, name);
      await assertReadableOverlay(page.locator(".member-home"));
    };
    const beta = "/account?ios=1";
    const request = button("Request iPhone beta access");
    const withdraw = button("Withdraw request");
    const signIn = page.getByLabel("Email address", { exact: true });
    const receipt = page.locator(".member-receipt time");
    if (!phone) {
      await openInteractivePage(page, base + "/account");
      const start = page.getByRole("link", { name: "Request iPhone beta access" });
      await start.waitFor();
      assert.equal(await start.getAttribute("href"), beta);
      await shot("01-sign-in");
      billing.length = 0;
      await start.press("Enter");
      await page.waitForURL(base + beta);
      await signIn.waitFor();
      await assertViewport(page, signIn);
      assert.equal(await request.count(), 0);
      await shot("02-beta");
      await signIn.fill(user.email);
      await signIn.press("Enter");
      await page.getByText(/one-time verification link/).waitFor();
      assert.equal(intent, "iphone_beta");
      await page.evaluate(() => localStorage.clear());
      await openInteractivePage(page, base + "/auth/verify?token=fixture");
      await page.waitForURL(base + beta);
    } else {
      await openInteractivePage(page, base + beta);
    }
    await request.waitFor();
    await assertViewport(page, request);
    assert.deepEqual(actions, []);
    await request.focus();
    await shot(phone ? "07-phone" : "03-ready");
    if (phone) await request.tap();
    else await request.press("Enter");
    const retry = button("Check request status");
    await retry.waitFor();
    assert.equal(actions.length, 1);
    await assertViewport(page, retry);
    if (!phone) await shot("04-uncertain");
    if (phone) await retry.tap();
    else await retry.press("Enter");
    await receipt.waitFor();
    assert.equal(await receipt.getAttribute("datetime"), new Date(saved).toISOString());
    await page.reload();
    await withdraw.waitFor();
    await assertViewport(page, withdraw);
    assert.deepEqual(actions, [{ action: "request", userId: user.id }]);
    await shot(phone ? "08-phone-saved" : "05-saved");
    if (phone) await withdraw.tap();
    else await withdraw.press("Enter");
    if (phone) {
      await retry.tap();
      await page.getByText("No active request.").waitFor();
    } else {
      await page.getByText("Request withdrawn.").waitFor();
    }
    await request.waitFor();
    assert.equal(await receipt.count(), 0);
    assert.equal(requestedAtMs, null);
    assert.deepEqual(actions[1], { action: "withdraw", userId: user.id, requestedAtMs: saved });
    assert.deepEqual(billing, [], "The beta link never starts a payment or plan lookup");
    const plan = page.getByRole("link", { name: "Plan and devices", exact: true });
    if (!phone) {
      await shot("06-withdrawn");
      await plan.press("Enter");
      await request.waitFor();
      await page.getByRole("radio", { name: /Monthly/ }).waitFor();
      const steps = page.locator(".member-instructions > div");
      const top = await steps.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
      assert.equal(top[0], top[1], "Both pairing instructions share one row on desktop");
      await shot("06a-free");
      await page.locator(".member-instructions .code-copy").click();
      await button("Copied").waitFor();
      assert.equal(await page.evaluate(() => window.copied), "vapor login");
    } else {
      switched = true;
      await request.tap();
      await button("Reload page").waitFor();
      assert.equal(await receipt.count(), 0);
      assert.doesNotMatch(await page.locator(".member-home").innerText(), /fixture@example.test/);
      await shot("09-switched");
      switched = false;
      await button("Reload page").click();
      await request.waitFor();
      await plan.tap();
      await button("Manage billing").waitFor();
      await request.waitFor();
      await shot("09a-pro");
      await page.goBack();
      await plan.waitFor();
      await button("Sign out").tap();
      await signIn.waitFor();
      await assertViewport(page, signIn);
      assert.equal(await request.count(), 0);
      await shot("10-phone-sign-in");
      await page.getByRole("link", { name: "Sign in with a passkey", exact: true }).tap();
      await button("Sign in with a passkey").tap();
      await page.waitForURL(base + beta);
      await request.waitFor();
      await page.getByText("No active request.").waitFor();
      await shot("11-passkey");
    }
    assert.equal(actions.length, 2);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}

try {
  await replay(false);
  await replay(true);
  await writeFile(join(output, "browser.json"), JSON.stringify(owned.receipt, null, 2) + "\n");
} finally { await owned.close(); }
