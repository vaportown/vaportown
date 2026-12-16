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
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      async writeText(text) {
        if (window.denyCopy) throw new Error("Synthetic clipboard failure");
        window.copiedText = text;
      },
    } });
  });
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (!["http:", "https:"].includes(u.protocol)) return route.continue();
    if (u.origin !== new URL(base).origin || !["HEAD", "GET"].includes(req.method())) return route.abort();
    if (interceptState?.failFirst && isVisionCaptureRequest(req)) {
      if (interceptState.failFirst === "note") {
        interceptState.failFirst = false;
        const archive = JSON.parse(await fs.readFile(path.join(__dirname, "../apps/web/public/vision.json"), "utf8"));
        archive.lineage[0].coreIdea = { damaged: true };
        return route.fulfill({ status: 200, json: archive });
      }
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

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const link = (scope, name) => scope.getByRole("link", { name, exact: true });

async function screenshot(page, name, focus) {
  if (focus) await focus.evaluate(el => el.scrollIntoView({ behavior: "instant", block: "center" }));
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, name + " overflows by " + overflow + "px");
  if (!output) return;
  await fs.mkdir(output, { recursive: true });
  await page.screenshot({ path: path.join(output, name) });
}

async function ready(page) {
  // Wait for the interactive edition, including the archive loaded separately.
  await page.locator("button.vv-copy").waitFor();
  await page.locator(".vv-find input").waitFor({ state: "attached" });
  assert.equal(await page.locator(".vv-thesis-card").count(), 6);
}

async function atAnchor(page, id) {
  await page.waitForFunction(id => {
    const el = document.getElementById(id);
    if (location.hash !== "#" + id || !el?.getClientRects().length) return false;
    const y = el.getBoundingClientRect().top;
    return y >= 0 && y < innerHeight / 2;
  }, id);
}

async function calendar(page, touch) {
  const ticket = page.getByRole("region", { name: "When is the drill due?" });
  const results = ticket.locator("output strong");
  const day = name => ticket.getByRole("radio", { name });
  const closed = name => ticket.getByRole("checkbox", { name });
  const reset = button(ticket, "Reset calendar");
  const expected = ["Thursday", "Thursday (+8 days)"];
  const extended = ["Thursday (closed)", "Friday (+9 days)"];

  await link(page, "Try the return calendar").click();
  await atAnchor(page, "loan-test-title");
  assert.deepEqual(await results.allTextContents(), expected);
  if (touch) await day("Monday").tap();
  else {
    await button(ticket, "Try Monday").press("Enter");
    assert.ok(await day("Monday").evaluate(el => el === document.activeElement));
  }
  assert.deepEqual(await results.allTextContents(), ["Tuesday", "Monday (+7 days)"]);
  if (touch) await day("Wednesday").tap();
  else {
    await page.keyboard.press("ArrowRight");
    assert.deepEqual(await results.allTextContents(), ["Wednesday (closed)", "Tuesday (+7 days)"]);
    await page.keyboard.press("ArrowRight");
  }
  await closed("Thursday").check();
  assert.deepEqual(await results.allTextContents(), extended);
  await screenshot(page, touch ? "07-calendar-phone.png" : "02-return-desk.png", ticket);
  assert.ok(await ticket.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  assert.equal(await link(page, "Save loan_dates.py").getAttribute("href"), "/examples/loan_dates.py");

  const share = base + "/vision?borrowed=Wednesday&closed=Wednesday.Thursday#loan-test-title";
  await page.evaluate(() => { window.denyCopy = true; });
  await button(ticket, "Copy calendar link").click();
  const manual = ticket.getByRole("textbox", { name: "Copy the selected link" });
  await manual.waitFor();
  assert.equal(await manual.inputValue(), share);
  await page.waitForFunction(() => {
    const input = document.querySelector(".vv-manual textarea");
    return input === document.activeElement && input.selectionStart === 0 && input.selectionEnd === input.value.length;
  });
  assert.ok(await manual.evaluate(el => el.scrollHeight <= el.clientHeight + 1));
  if (touch) await screenshot(page, "08-manual-link.png", manual);
  await page.evaluate(() => { window.denyCopy = false; });
  await button(ticket, "Retry copy").click();
  await button(ticket, "Link copied").waitFor();
  assert.equal(await page.evaluate(() => window.copiedText), share);
  await page.goto(share);
  await ready(page);
  await atAnchor(page, "loan-test-title");
  assert.deepEqual(await results.allTextContents(), extended);
  for (const box of await ticket.getByRole("checkbox").all()) await box.check();
  assert.deepEqual(await results.allTextContents(), ["Thursday (closed)", "No open day"]);
  if (touch) {
    await page.evaluate(() => { window.denyCopy = true; });
    await button(ticket, "Copy calendar link").tap();
    await manual.waitFor();
    assert.ok(await manual.evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1));
    assert.equal(await manual.inputValue(), base +
      "/vision?borrowed=Wednesday&closed=Monday.Tuesday.Wednesday.Thursday.Friday.Saturday.Sunday#loan-test-title");
  }
  await reset.click();
  await page.reload();
  await ready(page);
  assert.deepEqual(await results.allTextContents(), expected);
  await closed("Wednesday").uncheck();
  await day("Monday").check();
  await closed("Monday").check();
  await button(ticket, "Try Tuesday").click();
  assert.deepEqual(await results.allTextContents(), ["Wednesday", "Tuesday (+7 days)"]);
  await closed("Monday").uncheck();
  await button(ticket, "Copy calendar link").click();
  const openWeek = await page.evaluate(() => window.copiedText);
  assert.equal(openWeek, base + "/vision?borrowed=Tuesday&closed=#loan-test-title");
  await page.goto(openWeek);
  await ready(page);
  assert.equal(await ticket.getByRole("checkbox", { checked: true }).count(), 0);
  await page.goto(base + "/vision?borrowed=Tuesday&closed=Friday.Friday#loan-test-title");
  await ready(page);
  await ticket.getByRole("alert").waitFor();
  assert.deepEqual(await results.allTextContents(), expected);
  await reset.click();
  await page.reload();
  await ready(page);
  assert.equal(await ticket.getByRole("alert").count(), 0);
}

async function checkWeekHistory(page) {
  const ticket = page.locator(".vv-ticket");
  const borrowed = day => ticket.getByRole("radio", { name: day, exact: true });
  const monday = base + "/vision?borrowed=Monday&closed=Wednesday#loan-test-title";
  await page.goto(monday);
  await ready(page);
  await link(page, "Prompts").click();
  await atAnchor(page, "prompts");
  await link(page, "Try the return calendar").click();
  await atAnchor(page, "loan-test-title");
  await borrowed("Friday").check();
  await page.goBack();
  await page.goBack();
  await page.waitForURL(monday);
  assert.ok(await borrowed("Monday").isChecked(), "Back should restore the week in the address");
  await button(ticket, "Copy calendar link").click();
  assert.equal(await page.evaluate(() => window.copiedText), monday);
  await page.goForward();
  await page.goForward();
  await page.waitForURL(monday.replace("Monday", "Friday"));
  assert.ok(await borrowed("Friday").isChecked(), "Forward should restore the edited shared week");

  // An ordinary chapter link has no week of its own.
  await page.goto(base + "/vision");
  await ready(page);
  await borrowed("Friday").check();
  await link(page, "Prompts").click();
  await atAnchor(page, "prompts");
  await page.goBack();
  assert.ok(await borrowed("Friday").isChecked(), "Keep the reader’s unshared week across chapter links");
}

async function readNotes(page) {
  await link(page, "Reading list").click();
  const history = page.locator("#lineage");
  await button(history, "1945–1965").click();
  assert.equal(await history.locator("details:visible").count(), 6);
  await link(page, "Club newsletter").click();
  await atAnchor(page, "homebrew-1975");
  const source = history.locator("#homebrew-1975[open]");
  assert.match(await link(source, "Read the source").getAttribute("href"), /homebrew\/V1_01/);
  await screenshot(page, "03-newsletter.png", source);

  await link(page, "Prompts").click();
  const search = page.getByRole("searchbox", { name: "Search prompts and notes" });
  const matches = page.locator(".vv-prompt-card:visible");
  const total = await page.locator(".vv-prompt-card").count();
  assert.ok(total >= 19);
  await search.fill("Gastown");
  assert.equal(await matches.count(), 1);
  assert.equal(await matches.getAttribute("id"), "prompt-vp-14");
  await matches.locator("summary").press("Enter");
  assert.match(await matches.locator("blockquote").innerText(), /Gastown/);
  await screenshot(page, "04-prompt.png", matches);
  await button(page.locator("#prompts"), "Claude").click();
  await page.getByText("No prompts match these filters.").waitFor();
  await button(page, "Reset prompt filters").click();
  assert.ok(await search.evaluate(el => el === document.activeElement));
  assert.equal(await matches.count(), total);
  await search.fill("no-such-phrase");
  await search.press("Escape");
  assert.equal(await matches.count(), total);
  await button(page.locator("#prompts"), "Malleable UI").click();
  const citations = page.locator("#thesis-05-cities .vv-cites");
  await citations.locator("summary").click();
  await citations.locator('[href="#prompt-vp-14"]').click();
  await atAnchor(page, "prompt-vp-14");
  assert.equal(await matches.count(), total);
  assert.equal(await page.locator("#prompt-vp-14[open]").count(), 1);

  await link(page, "What ships").click();
  const ledger = page.locator("#ledger");
  await button(ledger, "Proposed").click();
  assert.equal(await ledger.locator("details:visible").count(), 1);
  await button(ledger, "Released").click();
  const apps = ledger.locator("#led-apps-spaces");
  await apps.locator("summary").click();
  assert.match(await apps.innerText(), /active Vapor Pro/);
  await screenshot(page, "05-availability.png", apps);
  await page.locator("#substrate > summary").click();
  assert.equal(await page.locator("#substrate details").count(), 2);
  await page.locator("#vaportown-vision > summary").click();
  const stage = page.locator("#vaportown-vision figure").first();
  await stage.locator("pre").waitFor();
  assert.match(await page.locator("#vaportown-vision").innerText(), /vapor ask --forum/);
  await button(stage, "Copy").click();
  assert.equal(await page.evaluate(() => window.copiedText), "npm run vision:sync && npm run vision:scan-prompts");
  await page.locator('#vaportown-vision figure[data-highlight-state="ready"]').first().waitFor();
  assert.match(await page.locator("#substrate").innerText(), /archived/);
}

async function run() {
  const { executable, version } = await browserExecutable();
  console.log("inspect-vision using pinned Chromium", version, "against", base);
  const browser = await pw.chromium.launch(pinnedChromiumLaunchOptions(executable));
  const errors = [];

  async function open(options, suffix = "", state) {
    const ctx = await makeContext(browser, options, state);
    const page = await ctx.newPage();
    page.on("pageerror", err => errors.push(err.message));
    await page.goto(base + "/vision" + suffix);
    await page.getByRole("heading", { level: 1, name: "The Vapor Manifesto" }).waitFor();
    return page;
  }

  try {
    const desktop = { viewport: { width: 1440, height: 960 } };
    const phone = { viewport: { width: 320, height: 740 }, colorScheme: "dark", hasTouch: true, isMobile: true };
    const page = await open(desktop);
    await ready(page);
    await screenshot(page, "01-desktop-manifesto.png");
    await calendar(page, false);
    await readNotes(page);
    await checkWeekHistory(page);

    const narrow = await open(phone);
    await ready(narrow);
    await screenshot(narrow, "06-phone-dark-320.png");
    await calendar(narrow, true);
    await link(narrow, "Prompts").tap();
    const search = narrow.locator("#vision-prompt-search");
    await search.fill("zzzz-no-such-vision-query");
    const reset = button(narrow, "Reset prompt filters");
    await screenshot(narrow, "09-empty-search.png", reset);
    await reset.tap();
    assert.equal(await search.inputValue(), "");

    const retry = await open(desktop, "#thesis-03-malleable", { failFirst: true });
    const message = retry.getByRole("alert");
    await message.waitFor();
    assert.equal(await link(message, "Read the Markdown edition").getAttribute("href"), "/vision.md");
    assert.equal(await retry.locator(".vv-thesis-card").count(), 6);
    await atAnchor(retry, "thesis-03-malleable");
    await button(retry, "Try Monday").click();
    assert.equal(await retry.locator(".vv-ticket output strong").last().textContent(), "Monday (+7 days)");
    await screenshot(retry, "10-recovery-alert.png", message);
    await button(message, "Retry loading archive").click();
    await ready(retry);
    await atAnchor(retry, "thesis-03-malleable");
    assert.equal(await retry.locator(".vv-ticket output strong").last().textContent(), "Monday (+7 days)");
    const brokenNote = await open(desktop, "#prompt-vp-14", { failFirst: "note" });
    await brokenNote.locator(".vv-retry").waitFor();
    assert.equal(await brokenNote.locator(".vv-thesis-card").count(), 6);
    await button(brokenNote, "Retry loading archive").click();
    await ready(brokenNote);
    await atAnchor(brokenNote, "prompt-vp-14");
    await brokenNote.locator("#prompts[open] #prompt-vp-14[open] blockquote").waitFor();

    const direct = await open(desktop, "#prompt-vp-14");
    await ready(direct);
    await atAnchor(direct, "prompt-vp-14");
    await direct.locator("#prompts[open] #prompt-vp-14[open] blockquote").waitFor();

    const paper = await open({ ...desktop, javaScriptEnabled: false });
    assert.equal(await paper.locator(".vv-thesis-card").count(), 6);
    assert.deepEqual(await paper.locator(".vv-prose").allTextContents(), await page.locator(".vv-prose").allTextContents());
    await link(paper, "Python calendar").waitFor();
    await screenshot(paper, "11-paper.png");
    await paper.locator("#prompts > summary").click();
    await paper.locator("#prompt-vp-14 > summary").click();
    assert.match(await paper.locator("#prompt-vp-14 blockquote").innerText(), /Gastown/);
    assert.deepEqual(errors, []);
    console.log("inspect-vision OK (desktop, touch, shared weeks, citations, filters, damaged archive, script-free reading).");
  } finally {
    await Promise.allSettled(contexts.map(c => c.close()));
    await browser.close();
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
