// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { TOUR } from "../apps/web/src/data/tour.ts";

// The landing test blocks external requests. Fail even if a sign-in attempt was blocked.
export async function verifyBrowserHandoff(page) {
  const url = page.url();
  const origin = new URL(url).origin;
  let leftDemo = false;
  const onPopup = () => { leftDemo = true; };
  const onRequest = request => {
    const target = new URL(request.url());
    if (/^https?:$/.test(target.protocol) && target.origin !== origin) leftDemo = true;
    if (target.pathname.startsWith("/api/auth/") && request.method() !== "GET") leftDemo = true;
  };
  page.on("popup", onPopup);
  page.on("request", onRequest);
  try {
    const demo = page.locator(".bh-demo");
    await exercisePhoneControl(page, demo);
    await exerciseHandoff(page, demo);
    assert.equal(page.url(), url);
    assert.equal(leftDemo, false, "The sample must stay on the page without contacting a sign-in service.");
    await demo.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    return demo;
  } finally {
    page.off("popup", onPopup);
    page.off("request", onRequest);
  }
}

async function exercisePhoneControl(page, demo) {
  const examples = page.getByRole("tablist", { name: "Browser handoff examples", exact: true });
  const tab = name => examples.getByRole("tab", { name, exact: true });
  const button = (name, scope = demo) => scope.getByRole("button", { name, exact: true });
  const mac = demo.getByRole("group", { name: "Mac", exact: true });
  const phone = demo.getByRole("group", { name: "iPhone", exact: true });
  const active = async name => button(name).and(page.locator(":focus")).waitFor({ timeout: 3000 });
  const calendar = demo.locator('.bh-window svg[data-sample-site="calendar"]');
  const canvas = phone.locator(".tour-phone-screen");
  const delayFrame = async (screen, trigger, blocked) => {
    const url = "**/product/tour/ios-tab-" + screen + ".webp";
    const gate = Promise.withResolvers();
    const hold = async route => {
      await gate.promise;
      await route.fallback();
    };
    await page.route(url, hold);
    try {
      await Promise.all([page.waitForRequest(url, { timeout: 3000 }), trigger()]);
      assert.equal(await canvas.getAttribute("aria-busy"), "true");
      for (const name of blocked) {
        assert.ok(await button(name, phone).isDisabled(), name + " must wait for " + screen);
      }
      // Removing the previous button must not send Escape to the page body.
      await phone.locator(":focus").waitFor({ timeout: 3000 });
      await page.keyboard.press("Enter");
      assert.equal(await canvas.getAttribute("aria-busy"), "true");
      const stop = button("Stop sharing", phone);
      await stop.click({ trial: true, timeout: 3000 });
      const fits = await stop.locator("span").evaluate(el =>
        el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth);
      assert.ok(fits, "The stop control must fit while a phone frame loads.");
    } finally {
      gate.resolve();
      await canvas.locator("img").evaluate(el => el.decode());
      await page.unroute(url, hold);
    }
  };
  const state = async (step, screen) => {
    assert.equal(await demo.getAttribute("data-step"), step);
    const img = demo.locator(".tour-phone-screen img");
    assert.equal(await img.getAttribute("src"), "/product/tour/ios-tab-" + screen + ".webp");
    await img.evaluate(el => el.decode());
    assert.ok(await demo.evaluate(el => el.scrollWidth <= el.clientWidth), step);
    assert.equal(await demo.locator(".bh-site, .bt-stage a, form, input, select, textarea, [contenteditable], iframe, [role=textbox]").count(), 0);
    assert.deepEqual(await demo.locator("a").evaluateAll(links => links.map(link => link.getAttribute("href"))),
      ["/docs/vapor-browser#iphone-tab"]);
  };
  const reopen = async () => {
    await button("iPhone").click();
    await button("Share tab").click();
    await button("Open shared tab").click();
    await state("open", "calendar-10");
  };

  await tab("On your Mac").press("ArrowRight");
  await state("mac", "paired");
  assert.match(await calendar.locator("text").first().evaluate(el => getComputedStyle(el).fontFamily), /-apple-system/);
  assert.match(await demo.locator(".bh-instruction strong").evaluate(el => getComputedStyle(el).fontFamily), /IBM Plex Sans/);
  assert.match(await demo.locator(".bh-instruction small").evaluate(el => getComputedStyle(el).fontFamily), /OpenMono Nerd/);
  assert.equal(await demo.locator(".bh-note").last().textContent(), TOUR.sharedTab + " Pair your iPhone");
  // A missing image must not pull focus out of the tab list.
  const currentTab = tab("From your iPhone");
  await currentTab.focus();
  await demo.locator(".tour-phone-screen img").dispatchEvent("error");
  await demo.getByRole("alert").waitFor();
  assert.ok(await currentTab.evaluate(el => el.matches(":focus")), "A failed preview stole focus");
  await button("Reload preview").click();
  await active("iPhone");
  await state("mac", "paired");
  // When focus was inside the demo, keep it on the recovery action.
  await demo.locator(".tour-phone-screen img").dispatchEvent("error");
  await active("Reload preview");
  await page.keyboard.press("Enter");
  await active("iPhone");
  await state("mac", "paired");
  assert.equal(await button("Open shared tab").count(), 0);
  await button("iPhone").click();
  await active("Share tab");
  await page.keyboard.press("Escape");
  await active("iPhone");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await active("Open shared tab");
  await state("waiting", "paired");
  await delayFrame("calendar", () => page.keyboard.press("Space"), ["9 am", "10 am", "11 am", "Return to agent"]);
  await active("9 am");
  await state("open", "calendar");
  const frame = await canvas.boundingBox();
  for (const hour of [9, 11, 10]) {
    const slot = button(hour + " am", phone);
    const hit = await slot.boundingBox();
    assert.ok(hit.width >= 24 && hit.height >= 24, "All three time choices need a tap target at phone width.");
    // Exercise the ink in the simulator capture, independent of the button overlay.
    const centerY = 950 + 885 * (354 + 110 * (hour - 9)) / 720;
    const tap = () => canvas.click({ position: { x: frame.width * 116 / 960, y: frame.height * centerY / 2556 } });
    if (hour === 9) await delayFrame("calendar-9", tap, ["9 am", "10 am", "11 am", "Return to agent"]);
    else await tap();
    await active(hour + " am");
    assert.equal(await slot.getAttribute("aria-pressed"), "true");
    await state("open", "calendar-" + hour);
    assert.equal(await calendar.locator("text").filter({ hasText: /selected/ }).textContent(), hour + " am selected");
  }
  const compact = await button("View on Mac").isVisible();
  if (compact) await button("View on Mac").click();
  assert.ok(await mac.isVisible());
  if (compact) {
    await button("Back to iPhone").click();
    await active("10 am");
  }
  await delayFrame("confirm-10", () => button("Return to agent", phone).click(), ["Cancel", "Return to agent"]);
  await active("Cancel");
  await state("confirm", "confirm-10");
  await page.keyboard.press("Enter");
  await active("10 am");
  await button("Stop sharing", phone).click();
  await state("stopped", "stopped");
  assert.equal(await button("10 am", mac).getAttribute("aria-pressed"), "true");
  assert.equal(await button("Return to agent", phone).count(), 0);

  await reopen();
  if (compact) await button("View on Mac").click();
  // The first local click stops sharing without choosing a different time.
  await button("Stop sharing and use the Mac").click();
  await state("stopped", "stopped");
  assert.equal(await button("10 am", mac).getAttribute("aria-pressed"), "true");
  await reopen();
  await button("Return to agent", phone).click();
  await active("Cancel");
  await page.keyboard.press("Tab");
  await active("Return to agent");
  await page.keyboard.press("Enter");
  await active("Start over");
  await state("returned", "returned");
  assert.match(await demo.getByRole("status").innerText(), /10 am/);
  assert.equal(await button("Stop sharing").count(), 0);
  await page.keyboard.press("Enter");
  await active("iPhone");
  await state("mac", "paired");
  assert.doesNotMatch(await calendar.textContent(), /selected/);
  // The Mac footer does not require a site-specific selection.
  await button("Return to agent", mac).click();
  await state("returned", "returned");
  assert.match(await demo.getByRole("status").innerText(), /without a time selected/);
  await tab("From your iPhone").press("ArrowLeft");
}

export async function exerciseHandoff(page, demo, photograph = async () => {}) {
  const button = name => demo.getByRole("button", { name, exact: true });
  const window = demo.locator(".bh-window");
  const site = demo.getByRole("group", { name: "Fernhill sample site" });
  const state = async (phase, screen) => {
    await demo.and(page.locator('[data-step="' + phase + '"][data-page="' + screen + '"]')).waitFor();
    assert.equal(await demo.locator("a, input, textarea, form, select, iframe, [contenteditable], [role=textbox]").count(), 0);
    if (phase === "request") {
      assert.match(await window.innerText(), /profile: work · console\.fernhill\.example/);
      assert.equal(await demo.locator(".bh-instruction strong").innerText(), "Sign in to Fernhill, then choose Return to agent.");
      assert.ok(await button("Return to agent").isEnabled());
    } else if (phase === "returned") {
      assert.match(await window.innerText(), /Control returned\. Page stays open\./);
      assert.ok(await button("Returned").isDisabled());
    } else {
      assert.equal(await window.isVisible(), false);
      assert.equal(await button("Return to agent").count(), 0);
    }
  };
  const active = async name => button(name).and(page.locator(":focus")).waitFor({ timeout: 4000 });
  const press = async name => button(name).press("Space");
  const digits = demo.getByRole("img", { name: "Six digits from a sample authenticator" });

  await state("request", "login");
  await demo.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  assert.match(await site.innerText(), /Sign in to Fernhill/);
  assert.match(await site.innerText(), /dev@atlas-team\.example/);
  assert.match(await demo.locator(".bh-note").innerText(), /Demo only/);
  assert.match(await demo.locator(".bh-site p").evaluate(el => getComputedStyle(el).fontFamily), /IBM Plex Sans/);
  assert.match(await button("Continue").evaluate(el => getComputedStyle(el).fontFamily), /OpenMono Nerd/);
  await photograph("login");

  // Return can settle the handoff without authenticating the site.
  await button("Return to agent").click();
  await state("returned", "login");
  await active("Reopen the handoff");
  assert.match(await demo.locator(".bh-note").innerText(), /before sign-in finished/);
  assert.ok(await button("Continue").isDisabled());
  assert.equal(await site.getByRole("table").count(), 0);
  await photograph("early");
  await page.keyboard.press("Enter");
  await active("Continue");

  await press("Continue");
  await state("request", "verify");
  await active("Verify");
  assert.match(await site.innerText(), /Two-step verification/);
  assert.match(await digits.textContent(), /^\d{6}$/);
  await photograph("verify");
  await page.keyboard.press("Escape");
  await state("cancelled", "verify");
  await active("Reopen the handoff");
  assert.match(await demo.getByRole("status").innerText(), /cancelled/);
  await photograph("cancelled");
  await page.keyboard.press("Enter");
  await active("Verify");
  await page.keyboard.press("Meta+Enter");
  await state("returned", "verify");
  assert.equal(await site.getByRole("table").count(), 0);
  assert.ok(await button("Verify").isDisabled());
  await press("Reopen the handoff");
  await state("request", "verify");
  await active("Verify");
  await page.keyboard.press("Enter");
  await state("request", "deployments");
  await active("Return to agent");
  assert.match(await site.innerText(), /Signed in as dev@atlas-team\.example/);
  const builds = site.getByRole("table", { name: "Atlas deployments" });
  assert.match(await builds.innerText(), /atlas-web #184/);
  await photograph("signed-in");

  // A finished sign-in survives cancellation, return, hide and show.
  await button("Cancel").click();
  await state("cancelled", "deployments");
  await button("Reopen the handoff").click();
  await state("request", "deployments");
  await active("Return to agent");
  await page.keyboard.press("Meta+Enter");
  await state("returned", "deployments");
  await active("Start over");
  await press("Hide");
  await state("hidden", "deployments");
  await active("Show tab");
  await page.keyboard.press("Enter");
  await state("returned", "deployments");
  assert.match(await builds.innerText(), /atlas-web #184/);
  await active("Start over");
  await press("Start over");
  await state("request", "login");
  await active("Continue");
  for (const name of ["Continue", "Verify", "Return to agent"]) await button(name).click();
  await state("returned", "deployments");
  assert.match(await demo.locator(".bh-note").innerText(), /check deployment #184/);
  await photograph("returned");
}
