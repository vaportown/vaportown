// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const pw = require("playwright-core");
const { resolvePinnedBrowserPath, pinnedChromiumLaunchOptions } = require("./buildlog-browser.cjs");

const base = (process.env.VAPOR_URL || "http://127.0.0.1:5173").replace(/\/$/, "");
const output = process.env.VLINT_WALK_DIR;
const contexts = [];

function isVisionCaptureRequest(request) {
  if (!["fetch", "xhr"].includes(request.resourceType())) return false;
  const pathname = new URL(request.url()).pathname;
  return (
    (pathname.startsWith("/assets/vision.generated-") && pathname.endsWith(".json")) ||
    pathname.endsWith("/data/vision.generated.json")
  );
}

async function screenshot(page, name) {
  if (!output) return;
  await fs.mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(output, name) });
}

async function checkLoanCalendar(page, checkpoint) {
  const calendar = page.getByRole("region", { name: "When is the drill due?" });
  const day = calendar.getByRole("combobox", { name: "Borrowed on" });
  const results = calendar.locator("output strong");
  await calendar.scrollIntoViewIfNeeded();
  assert.deepEqual(await results.allTextContents(), ["Thursday", "Thursday (+8 days)"]);
  await day.selectOption("Monday");
  assert.deepEqual(await results.allTextContents(), ["Tuesday", "Monday (+7 days)"]);
  await day.selectOption("Wednesday");
  await calendar.getByRole("checkbox", { name: "Thursday" }).check();
  assert.deepEqual(await results.allTextContents(), ["Thursday (closed)", "Friday (+9 days)"]);
  await calendar.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await screenshot(page, checkpoint);
  for (const box of await calendar.getByRole("checkbox").all()) await box.check();
  assert.deepEqual(await results.allTextContents(), ["Thursday (closed)", "No open day"]);
  await calendar.getByRole("button", { name: "Reset calendar" }).click();
  assert.deepEqual(await results.allTextContents(), ["Thursday", "Thursday (+8 days)"]);
  assert.equal(await calendar.getByRole("link", { name: "Save loan_dates.py" }).getAttribute("href"), "/examples/loan_dates.py");
  assert.ok(await calendar.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
}

async function browserExecutable() {
  const metadata = JSON.parse(
    await fs.readFile(
      path.join(path.dirname(require.resolve("playwright-core/package.json")), "browsers.json"),
      "utf8",
    ),
  );
  const chromium = metadata.browsers.find((b) => b.name === "chromium");
  assert.ok(chromium, "Pinned Playwright package must specify Chromium.");
  const revisions = [chromium.revision, ...Object.values(chromium.revisionOverrides || {})];
  const executable = await resolvePinnedBrowserPath(pw.chromium.executablePath(), revisions);
  return { executable, version: chromium.browserVersion };
}

async function makeContext(browser, viewport, interceptState) {
  const ctx = await browser.newContext({
    reducedMotion: "reduce",
    ...viewport,
  });
  contexts.push(ctx);
  ctx.setDefaultTimeout(12_000);
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (!["http:", "https:"].includes(u.protocol)) return route.continue();
    if (u.origin !== new URL(base).origin) return route.abort();
    if (interceptState?.failFirst && isVisionCaptureRequest(req)) {
      interceptState.failFirst = false;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"schemaVersion":999}',
      });
    }
    return route.continue();
  });
  return ctx;
}

async function run() {
  const { executable, version } = await browserExecutable();
  console.log(`inspect-vision using pinned Chromium ${version} (${executable}) against ${base}`);
  const browser = await pw.chromium.launch(pinnedChromiumLaunchOptions(executable));

  try {
    // 1. Desktop happy path: cover, theses filter, lineage arc, prompt search + empty recovery, Mission substrate
    const desktopCtx = await makeContext(browser, { viewport: { width: 1440, height: 960 } });
    const page = await desktopCtx.newPage();
    await page.goto(`${base}/vision`);
    await page.getByRole("heading", { level: 1, name: /The Vapor Manifesto/ }).waitFor();
    await screenshot(page, "01-desktop-manifesto.png");

    // Filter theses to Malleable UI, then restore all six theses
    const thesesGroup = page.getByRole("group", { name: "Filter theses by theme" });
    await thesesGroup.getByRole("button", { name: "Malleable UI", exact: true }).click();
    assert.equal(await page.locator(".vv-thesis-card").count(), 1);
    await thesesGroup.getByRole("button", { name: "All six theses", exact: true }).click();
    assert.equal(await page.locator(".vv-thesis-card").count(), 6);

    await thesesGroup.getByRole("button", { name: "Malleable UI", exact: true }).click();
    await page.getByRole("link", { name: "Try the return calendar" }).click();
    await page.locator("#loan-test-title").waitFor();
    assert.equal(await page.locator(".vv-thesis-card").count(), 6);
    await checkLoanCalendar(page, "06-calendar.png");

    // Select Homebrew Computer Club node in computing lineage
    await page.getByRole("button", { name: /1975.*Homebrew Computer Club/ }).first().click();
    await page.locator("#lineage-inspector").getByRole("heading", { level: 3, name: /Homebrew Computer Club/ }).waitFor();
    await screenshot(page, "02-computing-lineage.png");

    // Search prompts for Gastown, then trigger empty search & recover
    const searchInput = page.locator("#vision-prompt-search");
    await searchInput.fill("Gastown");
    assert.equal(await page.locator(".vv-prompt-card").count(), 1);
    await searchInput.fill("zzzz-no-such-vision-query");
    await page.getByRole("button", { name: "Reset prompt filters", exact: true }).click();
    assert.ok((await page.locator(".vv-prompt-card").count()) >= 16);
    await screenshot(page, "03-founder-prompts-and-missions.png");

    // 2. 320px dark touch phone check (zero horizontal overflow)
    const phoneCtx = await makeContext(browser, {
      viewport: { width: 320, height: 740 },
      colorScheme: "dark",
      hasTouch: true,
      isMobile: true,
    });
    const phonePage = await phoneCtx.newPage();
    await phonePage.goto(`${base}/vision`);
    await phonePage.getByRole("heading", { level: 1, name: /The Vapor Manifesto/ }).waitFor();
    const overflow = await phonePage.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert.ok(overflow <= 1, `Expected zero horizontal overflow at 320px, saw +${overflow}px`);
    await screenshot(phonePage, "04-phone-dark-320.png");
    await checkLoanCalendar(phonePage, "07-calendar-phone.png");

    // 3. Recovery path: malformed capture -> alert + /vision.md fallback -> retry loads archive
    const recoveryState = { failFirst: true };
    const recoveryCtx = await makeContext(
      browser,
      { viewport: { width: 1280, height: 860 } },
      recoveryState,
    );
    const recoveryPage = await recoveryCtx.newPage();
    await recoveryPage.goto(`${base}/vision#thesis-03-malleable`);
    await recoveryPage.getByRole("alert").waitFor();
    await recoveryPage.getByRole("link", { name: "Read the Markdown edition", exact: true }).waitFor();
    await screenshot(recoveryPage, "05-recovery-alert.png");
    await recoveryPage.getByRole("button", { name: "Retry loading archive", exact: true }).click();
    await recoveryPage.locator(".vv-thesis-card").first().waitFor();
    assert.equal(await recoveryPage.locator(".vv-thesis-card").count(), 6);
    // The Browser page links to this thesis. Retry must preserve a deep link
    // even when the target did not exist at the time the router mounted.
    await recoveryPage.waitForFunction(() => {
      const y = document.getElementById("thesis-03-malleable")?.getBoundingClientRect().y;
      return y >= 0 && y < window.innerHeight / 2;
    });
    console.log("inspect-vision OK (desktop, lending calendar, lineage, prompt search recovery, 320px dark phone, malformed-capture retry).");
  } finally {
    await Promise.allSettled(contexts.map((c) => c.close()));
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
