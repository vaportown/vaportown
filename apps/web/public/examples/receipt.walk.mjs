// Run through vlint walk delivery, from the directory with fixture/receipt.html.
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const directory = process.env.VLINT_WALK_DIR;
assert.ok(directory, "Run this example with vlint walk delivery");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  const file = pathToFileURL("fixture/receipt.html");
  file.hash = "fit";
  await page.goto(file.href);
  const toggle = page.locator("summary");
  const estimate = page.getByText("Standard delivery, 3 to 5 days", { exact: true });
  const total = page.getByText("$22.00", { exact: true });

  async function capture(name, expanded) {
    assert.equal(await estimate.isVisible(), expanded, name + " delivery estimate");
    assert.ok(await total.isVisible(), name + " total");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.screenshot({ path: join(directory, name + ".png") });
  }

  await capture("receipt", false);
  await toggle.click();
  await capture("delivery", true);
  await toggle.press("Enter");
  await capture("closed", false);
} finally {
  await browser.close();
}
