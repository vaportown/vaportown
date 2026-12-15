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

async function exerciseHandoff(page, demo) {
  const work = "Choose Work";
  const notification = "Open Session needs you notification";
  const phone = demo.locator(".bh-handset");
  const stageHeight = () => demo.locator(".bh-stage").evaluate(stage => stage.clientHeight);
  const initialHeight = await stageHeight();
  const action = name => demo.getByRole("button", { name, exact: true });
  const focused = name => action(name).and(page.locator(":focus")).waitFor({ timeout: 3000 });
  const screen = async shot => {
    await phone.and(page.locator('[data-screen="' + shot + '"]')).waitFor();
    const image = phone.locator("img");
    assert.equal(await image.getAttribute("src"), "/product/tour/ios-" + shot + ".webp");
    await image.evaluate(img => img.decode());
    assert.ok(await demo.evaluate(el => el.scrollWidth <= el.clientWidth), shot);
    assert.equal(await stageHeight(), initialHeight, "Opening " + shot + " moved the checkout demo controls.");
  };
  const step = async (name, focus) => {
    if (focus) await focused(focus);
    assert.equal(await demo.getAttribute("data-step"), name);
    assert.equal(await demo.getAttribute("data-running"), "false");
    assert.equal(await demo.locator("a, form, input, select, textarea, [contenteditable], iframe, [role=textbox]").count(), 0);
    assert.ok(await demo.evaluate(el => el.scrollWidth <= el.clientWidth), name);
    if (name === "choose") {
      assert.equal(await phone.count(), 0);
      assert.match(await action(work).innerText(), /@work\.example/);
      assert.ok(await action("Return to agent").isDisabled());
      const blank = demo.getByRole("table", { name: "Blank spreadsheet" });
      assert.match(await blank.innerText(), /^[A-E0-9\s]*$/, "Only column letters and row numbers appear before Work.");
      assert.doesNotMatch(await demo.locator(".gs-sheet").innerText(), /Add an item|Tap Pay|Passed|Failed|keyboard covers/i);
    }
    if (name === "cancelled") {
      assert.equal(await demo.getByRole("table").count(), 0);
      assert.match(await demo.innerText(), /cancelled/i);
      assert.doesNotMatch(await demo.innerText(), /keyboard covers|tests passed/i);
    }
  };
  const checkSheet = async (sheet, returned = false) => {
    const mobile = sheet === "Mobile";
    const table = demo.getByRole("table", { name: sheet + " checkout tests" });
    assert.equal(await action(sheet).getAttribute("aria-pressed"), "true");
    assert.equal(await action(mobile ? "Desktop" : "Mobile").getAttribute("aria-pressed"), "false");
    assert.equal(await table.getByRole("cell", { name: "Passed" }).count(), mobile ? 5 : 6);
    assert.equal(await table.getByRole("cell", { name: "Failed" }).count(), mobile ? 1 : 0);
    const pay = table.getByRole("row", { name: /Tap Pay/ });
    assert.match(await pay.innerText(), mobile ? /Failed/ : /Passed/);
    if (returned) {
      assert.equal(await pay.getAttribute("data-found"), "true");
      assert.match(await demo.locator('[aria-live="polite"]').innerText(),
        mobile ? /keyboard.*Pay.*iPhone/i : /(?:6|six).*passed.*Mac/i);
    }
  };

  await demo.scrollIntoViewIfNeeded();
  if (await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) {
    await action("Play").waitFor();
    await step("choose");
  }
  await action("Choose a login").click();
  await step("choose");
  await action(work).click();
  await step("sheet", "Mobile");
  await action("Desktop").click();
  await checkSheet("Desktop");
  await action("Cancel").click();
  await step("cancelled", "Try again");

  // Use the current focus so the keyboard path cannot skip either sheet.
  await page.keyboard.press("Enter");
  await step("choose", work);
  await page.keyboard.press("Enter");
  await step("sheet", "Mobile");
  await checkSheet("Mobile");
  await page.keyboard.press("Tab");
  await focused("Desktop");
  await page.keyboard.press("Space");
  await checkSheet("Desktop");
  await page.keyboard.press("Tab");
  await focused("Cancel");
  await page.keyboard.press("Tab");
  await focused("Return to agent");
  await page.keyboard.press("Enter");
  await step("answer", "Start over");
  await checkSheet("Desktop", true);
  assert.equal(await phone.count(), 0, "Passing checks must not trigger a session alert.");

  await action("Replay").click();
  await action("Pause").click();
  await step("choose");
  await action("Play").click();
  await action(work).focus();
  await action("Play").waitFor();
  await step("choose", work);
  await page.keyboard.press("Escape");
  await step("cancelled", "Try again");
  await action("Try again").click();
  await step("choose", work);
  await action(work).click();
  await action("Return to agent").click();
  await step("answer", notification);
  await screen("alert");
  assert.equal(await demo.locator(".bh-note").innerText(), TOUR.browserPhone);
  const compact = await action("Mac result").isVisible();
  if (compact) {
    await action("Mac result").click();
    assert.ok(await phone.isHidden());
  } else {
    const mac = await demo.locator(".bh-window").boundingBox();
    const handset = await phone.boundingBox();
    assert.ok(mac.x + mac.width < handset.x, "The phone must not cover the checkout result.");
  }
  await checkSheet("Mobile", true);
  if (compact) {
    await action("iPhone").click();
    await action(notification).focus();
  }
  await page.keyboard.press("Enter");
  await focused("Answer in Mission");
  await screen("question");
  await page.keyboard.press("Space");
  await screen("draft");
  const reply = phone.getByRole("textbox", { name: "Your answer" });
  assert.ok(await reply.evaluate(field => field === document.activeElement));
  await reply.fill("  ");
  assert.ok(await action("Send answer").isDisabled());
  await reply.fill(" Move Pay above the keyboard. ");
  await action("Back").click();
  await phone.getByText("Choose Answer in Mission", { exact: true }).click();
  if (compact) {
    await action("Mac result").click();
    await action("iPhone").click();
  }
  assert.equal(await reply.inputValue(), " Move Pay above the keyboard. ");
  await action("Send answer").click();
  await screen("sent");
  assert.equal(await phone.locator(".ios-receipt").innerText(), "Move Pay above the keyboard.");
  await action("Return to Sessions").click();
  await screen("continued");

  await action("Start over").click();
  await step("choose", work);
  await action("Return the tab").click();
  await step("sheet");
  await checkSheet("Mobile");
  assert.ok(await action("Play").isVisible());
}
