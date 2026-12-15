// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";

// The same example appears on / and /browser. Start from any point in playback.
export async function verifyBrowserHandoff(page) {
  const demo = page.getByRole("region", { name: "Browser sign-in example" });
  const action = name => demo.getByRole("button", { name, exact: true });
  const checkStep = async (name, { focus } = {}) => {
    assert.equal(await demo.getAttribute("data-step"), name);
    assert.equal(await demo.locator("a, form, input, textarea, [contenteditable], iframe").count(), 0);
    assert.equal(await demo.evaluate(el => el.scrollWidth <= el.clientWidth), true);
    if (focus) assert.ok(await action(focus).evaluate(el => el === document.activeElement), focus);
  };
  await demo.scrollIntoViewIfNeeded();
  if (await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) {
    await action("Play").waitFor();
    assert.equal(await demo.getAttribute("data-running"), "false");
    await checkStep("ask");
  }
  await action("Ask").click();
  await checkStep("ask");
  assert.match(await demo.innerText(), /PostHog/);
  await action("Use phone").press("Enter");
  await checkStep("phone", { focus: "Continue demo" });
  await action("Cancel").click();
  await checkStep("cancelled", { focus: "Try again" });
  assert.match(await demo.getByRole("status").innerText(), /stopped/);
  assert.equal(await demo.getByRole("listitem").count(), 0);

  await page.keyboard.press("Enter");
  await checkStep("ask", { focus: "Use phone" });
  await page.keyboard.press("Enter");
  await checkStep("phone", { focus: "Continue demo" });
  await page.keyboard.press("Space");
  await checkStep("return", { focus: "Return to agent" });
  assert.equal(await demo.getByRole("listitem").count(), 7);
  await page.keyboard.press("Enter");
  await checkStep("answer", { focus: "Start over" });
  assert.match(await demo.getByRole("status").innerText(), /Friday led with 2,216 views/);
  const peak = demo.getByRole("listitem", { name: "Friday, 2216 views" });
  assert.equal(await peak.getAttribute("data-highlight"), "true");
  assert.equal(await peak.locator("span").evaluate(el =>
    el.getBoundingClientRect().height <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))), true);

  await action("Start over").click();
  await checkStep("ask");
  await action("Answer").click();
  await action("Replay").click();
  await action("Pause").click();
  await checkStep("ask");
  await action("iPhone").click();
  await checkStep("phone");
  assert.ok(await action("Play").isVisible());
  await demo.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  return demo;
}
