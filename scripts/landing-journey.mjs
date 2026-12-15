// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { BROWSER, BROWSER_SETUP, CLI, CLI_QUICK_SETUP, CLI_VERSION, DOWNLOAD, HOME, MAC_DMG_URL, MAC_VERSION } from "../apps/web/src/data/product.ts";
import guides from "../apps/web/src/data/tool-guides.json" with { type: "json" };
import { MAC_TITLE } from "../apps/web/src/data/mac.ts";
import { TOUR } from "../apps/web/src/data/tour.ts";
import { verifyBrowserHandoff } from "./browser-handoff-journey.mjs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { assertNoOverflow, openInteractivePage } from "./navigation-assertions.mjs";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to the running site’s origin.");
const origin = new URL(base).origin;
const output = process.env.VLINT_WALK_DIR;
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));

async function checkpoint(page, name) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  // A full-page screenshot does not scroll past lazy product shots.
  await page.locator('img[loading="lazy"][src^="/product/"]').evaluateAll(images => Promise.all(images.map(image => {
    image.loading = "eager";
    return image.decode();
  })));
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: join(output, name), fullPage: true });
}

async function roundedMenuBars(page) {
  await page.locator(".sl-desktop > .sl-menubar").first().waitFor({ state: "attached" });
  const bars = await page.locator(".sl-desktop > .sl-menubar").evaluateAll(elements =>
    elements.map(bar => {
      const chrome = getComputedStyle(bar);
      return chrome.borderTopLeftRadius === getComputedStyle(bar.parentElement).borderTopLeftRadius
        && chrome.borderTopRightRadius === chrome.borderTopLeftRadius
        && chrome.clipPath.startsWith("inset(");
    }));
  assert.ok(bars.length && bars.every(Boolean), "Every menu bar must clip its own glass to the desktop radius.");
}

const routeTitles = new Map([
  ["/", HOME.title], ["/harness", CLI.title], ["/app", MAC_TITLE],
  ["/browser", BROWSER.title], ["/download", DOWNLOAD.title],
]);

async function checkMacDownload(container) {
  const link = container.getByRole("link", { name: "Download Vapor for Mac", exact: true })
    .and(container.locator("a.btn-primary"));
  assert.equal(await link.getAttribute("href"), MAC_DMG_URL);
  assert.ok(await link.evaluate(button => {
    const icon = button.firstElementChild;
    return icon?.textContent === "\uf179" && icon.ariaHidden === "true"
      && icon.getBoundingClientRect().right <= button.lastElementChild.getBoundingClientRect().left
      && getComputedStyle(button).borderRadius === getComputedStyle(button).getPropertyValue("--radius-action").trim();
  }), "Use the Apple icon to the left of the text and the shared action radius.");
}

// Test the initial article with script loading blocked, including its actual
// links and selectable command text. Reload the same pages with JS below.
async function checkReadingPages(context, viewport) {
  const page = await context.newPage();
  await page.setViewportSize(viewport);
  await page.route("**/*", route =>
    route.request().resourceType() === "script" ? route.abort() : route.fallback());
  try {
    for (const [path, title] of routeTitles) {
      const response = await page.goto(origin + path);
      assert.equal(response.status(), 200, path);
      const main = page.locator("main[data-prerendered-route]");
      assert.equal(await main.locator("h1").innerText(), title, path);
      const text = (await main.innerText()).replace(/\s+/g, " ");
      const url = origin + (path === "/" ? "/index" : path) + ".md";
      const markdown = await page.request.get(url);
      assert.equal(markdown.status(), 200, url);
      // The local worker rewrites the public origin in every Markdown URL.
      const raw = (await markdown.text()).replaceAll(origin, "https://vapor.town");
      if (path !== "/harness") {
        // The Mac reading page renders Markdown, so its download is a text link.
        if (path === "/app") {
          const link = main.getByRole("link", { name: "Download Vapor for Mac" });
          assert.equal(await link.getAttribute("href"), MAC_DMG_URL);
        } else await checkMacDownload(main);
        assert.ok(raw.includes(MAC_DMG_URL), url);
      }
      if (["/", "/download", "/harness"].includes(path)) {
        assert.ok((await main.locator(".term-line code").allTextContents()).includes(CLI_QUICK_SETUP), path);
        assert.ok(raw.includes(CLI_QUICK_SETUP), url);
        for (const version of [text, raw]) {
          assert.doesNotMatch(version, /cargo install|vapor daemon install|harness import|service setup guide/i);
        }
      }
      if (path === "/" || path === "/download") assert.ok(text.includes(HOME.planned), path);
      if (path === "/" || path === "/harness") {
        assert.ok(text.includes(TOUR.rotation) && text.includes(TOUR.retry), path);
      }
      if (path === "/" || path === "/browser") {
        assert.match(text, /PostHog/);
        assert.match(raw, /PostHog/);
      }
      if (path === "/") {
        for (const href of ["/app", "/app#ios", "/harness", "/browser", "/forum", "/app#missions"]) {
          assert.ok(await main.locator('a[href="' + href + '"]').count(), href);
        }
      }
      await fits(page);
    }
  } finally {
    await page.close();
  }
}

async function checkTabs(tabs, label) {
  // The pointer over a former dialog position can hover an unrelated tab.
  await tabs.page().mouse.move(0, 0);
  const selected = tabs.getByRole("tab", { name: label, exact: true, selected: true });
  const panelId = await selected.getAttribute("aria-controls");
  const selectedId = await selected.getAttribute("id");
  // spec[ref ui.design.site-and-app]
  const result = await tabs.evaluate(async (list, { panelId, selectedId }) => {
    const entries = Array.from(list.querySelectorAll('[role="tab"]'));
    await Promise.all(entries.flatMap(e => e.getAnimations().map(a => a.finished.catch(() => {}))));
    const panel = document.getElementById(panelId);
    const active = entries.filter(t => t.ariaSelected === "true");
    const inactive = entries.filter(t => t.ariaSelected === "false");
    const underlined = entries.every(t => {
      const css = getComputedStyle(t);
      return css.backgroundColor === "rgba(0, 0, 0, 0)" && css.borderTopWidth === "0px"
        && css.borderRightWidth === "0px" && css.borderLeftWidth === "0px" && css.borderBottomWidth === "2px"
        && (t === active[0] ? css.borderBottomColor === css.color : css.borderBottomColor === "rgba(0, 0, 0, 0)");
    });
    return getComputedStyle(list).borderBottomWidth === "1px" && underlined && active.length === 1
      && active[0].tabIndex === 0 && inactive.every(t => t.tabIndex === -1)
      && panel?.getAttribute("aria-labelledby") === selectedId && panel.getClientRects().length > 0;
  }, { panelId, selectedId });
  assert.ok(result, "Underline the selected tab and expose its panel: " + label);
  return selected;
}

async function checkBookmarks(context, viewport) {
  const page = await context.newPage();
  await page.setViewportSize(viewport);
  try {
    for (const [id, label] of [["cli", "CLI only"], ["mac", "Mac app"]]) {
      await openInteractivePage(page, origin + "/download#" + id);
      const tab = await checkTabs(page.getByRole("tablist", { name: "Install Vapor" }), label);
      assert.equal(await tab.getAttribute("id"), id);
      assert.ok(await tab.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      }), "The header covers the " + label + " bookmark.");
    }
    await openInteractivePage(page, origin + "/#menu");
    await page.locator("#workstation-demo").waitFor();
    await page.getByRole("tablist", { name: "App tour" }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.locator("#tour-title").evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.top >= document.querySelector("header").getBoundingClientRect().bottom
        && rect.bottom < innerHeight && el.contains(document.elementFromPoint(rect.left + 1, rect.top + 1));
    }), "Opening the tour bookmark must leave the heading in view as the hero loads.");

    // Hold the two lazy chunks until the browser has positioned the bookmark.
    // A warm cache can otherwise hide a phone-sized layout shift.
    const gate = Promise.withResolvers();
    await page.route(/\/(BrowserHandoffDemo|WorkflowDemo)[-.]/, async route => {
      await gate.promise;
      await route.fallback();
    });
    try {
      await page.goto(origin + "/browser#install", { waitUntil: "domcontentloaded" });
      await page.locator("main:not([data-prerendered-route]) #install").waitFor();
    } finally {
      gate.resolve();
    }
    await page.getByRole("button", { name: "Start teaching", exact: true }).waitFor();
    await page.getByText("Loading the PostHog demo…").waitFor({ state: "detached" });
    assert.ok(await page.locator("#install h2").evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.top >= document.querySelector("header").getBoundingClientRect().bottom && rect.bottom < innerHeight;
    }), "Late browser demos must leave the installation instructions in view.");
  } finally {
    await page.close();
  }
}

async function checkInstaller(page) {
  const install = page.locator(".home-install");
  const tabs = install.getByRole("tablist", { name: "Install Vapor" });
  await tabs.waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await tabs.getByRole("tab").allTextContents(), ["Mac app", "CLI only"]);
  const mac = await checkTabs(tabs, "Mac app");
  const panel = install.getByRole("tabpanel");
  await checkMacDownload(panel);
  assert.match(await panel.innerText(), /Apple silicon, macOS 14\+/);
  assert.equal(await panel.getByRole("link").count(), 1);
  assert.equal(await panel.locator("p").count(), 1);
  assert.doesNotMatch(await panel.innerText(), /Install in Terminal|Applications|releases|drag the/i);
  const bounds = () => tabs.getByRole("tab").evaluateAll(elements =>
    elements.map(element => [element.offsetLeft, element.offsetWidth, element.offsetHeight]));
  const before = await bounds();
  await mac.press("ArrowRight");
  const cli = await checkTabs(tabs, "CLI only");
  assert.ok(await cli.evaluate(el => el === document.activeElement));
  assert.deepEqual(await bounds(), before, "Changing tabs must not move the labels.");
  assert.equal(await panel.getByRole("link").count(), 0);
  assert.equal(await panel.locator(".term-prompt").count(), 1);
  const command = await copyTerminal(page, panel.locator("figure"));
  assert.equal(command, CLI_QUICK_SETUP);
  assert.match(command, /https:\/\/vapor\.town\/install\.sh[\s\S]+--open\b/);
  assert.doesNotMatch(command, /export PATH|vapor daemon|vapor harness|cargo|^\s*#/m);
  await fits(page);
  await cli.press("Home");
  assert.ok(await mac.evaluate(el => el === document.activeElement));
}

async function checkTerminalTour(page) {
  const controls = page.getByRole("group", { name: "Terminal playback" });
  const action = name => controls.getByRole("button", { name, exact: true });
  const terminal = page.locator(".tour-terminal");
  const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  await terminal.scrollIntoViewIfNeeded();
  if (reduced) await action("Play").waitFor();
  else await action("Pause").click();
  const workspace = terminal.getByRole("img", { name: /terminal workspace/ });
  assert.ok(await workspace.evaluate(async img => {
    await img.decode();
    return img.currentSrc.endsWith(innerWidth <= 760 ? "/terminal-sessions-compact.webp" : "/terminal-sessions.webp");
  }), "Use a readable terminal capture for the current width.");
  await action("At a limit").press("Enter");
  assert.match(await terminal.innerText(), /five-hour limit.+Claude · Work picked up the review in this pane/s);
  assert.equal(await page.locator(".tour-caption").innerText(), TOUR.rotation);
  await fits(page);
  await action("Auto-continue").click();
  assert.match(await terminal.innerText(), /temporarily unavailable.+15 seconds.+Continued the review/s);
  assert.equal(await page.locator(".tour-caption").innerText(), TOUR.retry);
  await action("Replay").press("Space");
  await action("Pause").click();
  await workspace.waitFor();
  await action("Play").waitFor();
  await fits(page);
}

// Run last on the reduced-motion phone. Advance one pending frame per tick so
// a regression that stops playback at the next view cannot pass by skipping it.
async function checkTimedPlayback(page) {
  const start = Date.now();
  await page.clock.install({ time: new Date(start) });
  await openInteractivePage(page, origin + "/#limits");
  const center = target => target.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const advance = async target => {
    await page.clock.fastForward(5000);
    await target.waitFor();
  };

  const terminal = page.locator(".tour-terminal");
  const controls = page.getByRole("group", { name: "Terminal playback" });
  const action = name => controls.getByRole("button", { name, exact: true });
  await terminal.getByText(/picked up the review/).waitFor();
  await center(terminal);
  await action("Workspace").press("Space");
  await action("Play").waitFor();
  await page.clock.pauseAt(new Date(start + 120_000));
  await advance(terminal.getByRole("img", { name: /terminal workspace/ }));
  await action("Play").press("Enter");
  const pool = terminal.getByRole("img", { name: /Pool lists/ });
  await advance(pool);
  await action("Pause").press("Space");
  await advance(pool);
  await action("Play").press("Enter");
  for (const frame of ["five-hour limit", "Starting a session", "picked up the review",
    "temporarily unavailable", "15 seconds", "Continued the review"]) {
    await advance(terminal.getByText(frame));
  }
  await action("Replay").waitFor();
  if (output) await page.screenshot({ path: join(output, "phone-retry.png") });

  const demo = page.getByRole("region", { name: "Browser sign-in example" });
  await center(demo);
  await demo.getByRole("button", { name: "Play" }).waitFor();
  await advance(demo.and(page.locator('[data-step="ask"]')));
  await demo.getByRole("button", { name: "Play" }).press("Space");
  await demo.and(page.locator('[data-running="true"]')).waitFor();
  for (const step of ["phone", "return", "answer"]) {
    await advance(demo.and(page.locator('[data-step="' + step + '"]')));
  }
  await demo.getByRole("button", { name: "Replay" }).waitFor();
  if (output) await page.screenshot({ path: join(output, "phone-report.png") });
}

async function checkSessionTour(page) {
  const tabs = page.getByRole("tablist", { name: "App tour" });
  await tabs.waitFor();
  const mac = await checkTabs(tabs, "Mac app");
  const tour = page.locator(".session-tour");
  const controls = tour.getByRole("group", { name: "Mac views" });
  for (const [label, window, menu] of [
    ["Send a prompt", "guide", "guide-menu"],
    ["Open a session", "guide-detail", "guide-progress"],
    ["Check usage", "guide-detail", "accounts"],
  ]) {
    const button = controls.getByRole("button", { name: label, exact: true });
    await button.press("Enter");
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    const images = await tour.locator(".tour-mac img").evaluateAll(images => Promise.all(images.map(async image => {
      image.loading = "eager";
      await image.decode();
      return [image.getAttribute("src"), Boolean(image.alt),
        image.naturalWidth === 2 * Number(image.getAttribute("width")) && image.naturalHeight === 2 * Number(image.getAttribute("height"))];
    })));
    assert.deepEqual(images, [window, menu].map(id => ["/product/app-" + id + ".webp", true, true]), label);
    if (menu === "guide-progress") assert.equal(await tour.locator(".tour-caption").innerText(), TOUR.sessions);
    await fits(page);
  }
  for (const label of ["Desktop window", "Menu bar panel"]) {
    await controls.getByRole("button", { name: label === "Desktop window" ? "Send a prompt" : "Check usage" }).click();
    const button = tour.getByRole("button", { name: "Enlarge the " + label.toLowerCase() });
    if (page.viewportSize().width === 320) {
      assert.ok(await button.locator(".tour-enlarge").isVisible(), "Make enlargement discoverable without a pointer.");
    }
    await button.press("Enter");
    const zoom = page.getByRole("dialog", { name: label });
    await zoom.waitFor();
    assert.equal(await zoom.locator("img").getAttribute("src"), await button.locator("img").getAttribute("src"));
    const preview = zoom.getByRole("region", { name: label + " preview" });
    assert.equal(await preview.count(), 1, "The enlarged image needs a named, focusable scroll area.");
    await zoom.getByRole("button", { name: "Close", exact: true }).press("Tab");
    assert.ok(await preview.evaluate(el => el === document.activeElement && getComputedStyle(el).outlineStyle !== "none"));
    if (await preview.evaluate(el => el.scrollWidth > el.clientWidth)) {
      assert.equal(await preview.evaluate(el => el.scrollLeft), 0);
      await page.keyboard.press("ArrowRight");
      await page.waitForFunction(() => document.querySelector(".tour-zoom[open] [role=region]")?.scrollLeft > 0);
    }
    if (label === "Desktop window") await page.keyboard.press("Escape");
    else await zoom.getByRole("button", { name: "Close" }).click();
    await zoom.waitFor({ state: "hidden" });
    assert.ok(await button.evaluate(el => el === document.activeElement), label);
  }
  await mac.press("ArrowRight");
  const terminal = await checkTabs(tabs, "Terminal");
  await checkTerminalTour(page);
  await terminal.press("End");
  const phone = await checkTabs(tabs, "iPhone");
  const draft = tour.getByRole("textbox", { name: "Your answer" });
  const answer = tour.getByRole("button", { name: "Answer", exact: true });
  const keep = tour.getByRole("checkbox", { name: "Keep as project decision" });
  assert.ok(await draft.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
  assert.ok(await keep.evaluate(el => el.closest("label").getBoundingClientRect().height >= 24));
  await draft.fill("   ");
  assert.equal(await answer.isEnabled(), false);
  await draft.fill("  Use the quickstart.  ");
  assert.equal(await keep.isChecked(), false);
  await answer.press("Space");
  const replies = page.viewportSize().width === 320 ? [".tour-phone"] : [".tour-phone", ".tour-thread"];
  for (const reply of replies) {
    assert.match(await tour.locator(reply).locator(".tour-reply").innerText(), /Answered\s+Use the quickstart\./);
  }
  assert.equal(await tour.getByRole("status").count(), 1, "Announce a reply once across both devices.");
  await tour.getByRole("button", { name: "Try again" }).click();
  assert.equal(await keep.isChecked(), false);
  await keep.check();
  await answer.press("Enter");
  assert.equal(await tour.getByRole("status").filter({ hasText: "Kept decision" }).count(), 1);
  await tour.getByRole("button", { name: "Try again" }).click();
  assert.equal(await keep.isChecked(), false);
  assert.equal(await tour.locator(".tour-caption").innerText(), TOUR.phone);
  await fits(page);
  await phone.press("ArrowRight");
  assert.ok(await mac.evaluate(el => el === document.activeElement));
}

async function copyTerminal(page, frame, button = "Copy") {
  const shown = await frame.locator(".term-line code").allTextContents();
  await frame.getByRole("button", { name: button, exact: true }).click();
  const receipt = frame.getByRole("button", { name: "Copied", exact: true });
  await receipt.waitFor();
  assert.equal(await receipt.getAttribute("aria-live"), "polite");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(copied, shown.join("\n"), "Copy only the commands shown in this terminal.");
  return copied;
}

async function checkGuideBlock(page, frame, expected, button = "Copy") {
  assert.equal((await frame.locator("pre").textContent()).trim(), expected);
  await frame.getByRole("button", { name: button, exact: true }).click();
  await frame.getByRole("button", { name: "Copied", exact: true }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
}

async function checkSetup(page, guide, deny = false) {
  if (guide.command) await checkGuideBlock(page, page.locator("#example"), guide.command);
  await page.locator('main a[href="#ask-your-agent"]').click();
  await page.waitForURL("**#ask-your-agent");
  const request = page.getByRole("region", { name: "Ask your agent", exact: true });
  const prompt = request.getByRole("button", { name: "Copy prompt" });
  await prompt.waitFor();
  if (deny) {
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { async writeText() {
          delete navigator.clipboard;
          throw new DOMException("Clipboard denied", "NotAllowedError");
        } },
      });
    });
    await prompt.press("Enter");
    const retry = request.getByRole("button", { name: "Retry copy" });
    await retry.waitFor();
    assert.ok(await retry.evaluate(button => document.activeElement === button));
    assert.match(await retry.getAttribute("title"), /Select the text or try again/);
  }
  await checkGuideBlock(page, request, guide.prompt, deny ? "Retry copy" : "Copy prompt");
  assert.equal(await request.locator(".code-copy").getAttribute("title"), null);
  await fits(page);
}

async function checkGuideCopy(page, markdown) {
  const article = page.locator(".docs-article");
  await article.getByRole("button", { name: "Markdown", exact: true }).click();
  const copy = article.getByRole("button", { name: "Copy", exact: true });
  await copy.click();
  await article.getByRole("button", { name: "Copied", exact: true }).waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const published = new URL(markdown.match(/^- Canonical(?: URL)?: (\S+)$/m)[1]).origin;
  assert.equal(copied, markdown.replaceAll(published, "https://vapor.town").trimEnd());
}

async function fits(page) {
  await assertNoOverflow(page, new URL(page.url()).pathname);
  if (page.viewportSize().width === 320) {
    const examples = page.locator(".term-body, .code-frame[data-code-resolved-lang='bash'] pre.shiki, #forges .doc-table-wrap, #commands .doc-table-wrap");
    const clipped = await examples.evaluateAll(nodes => nodes.filter(el =>
      el.scrollWidth > el.clientWidth + 1).map(el => el.closest("section")?.id || el.className));
    assert.deepEqual(clipped, [], "Shell examples and command tables must be readable without panning.");
  }
  const clipped = await page.locator(".sl-cli-caption").evaluateAll(elements =>
    elements.filter(element => {
      const bounds = element.getBoundingClientRect();
      const panel = element.closest("section").getBoundingClientRect();
      return bounds.right > panel.right + 1;
    }).length);
  assert.equal(clipped, 0, "Section captions are clipped by their panel.");
}

try {
  const context = await owned.browser.newContext({
    viewport: { width: 1440, height: 1000 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) {
      if (url.pathname === "/api/analytics/config") {
        return route.fulfill({ json: { enabled: false } });
      }
      return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await openInteractivePage(page, origin);
  await page.getByRole("heading", { level: 1, name: HOME.title }).waitFor();
  const hero = page.locator(".hero-panel");
  assert.ok((await hero.innerText()).includes(HOME.planned));
  assert.equal(await hero.locator('a[href="/vision"], a[href="/app"]').count(), 0);
  await checkInstaller(page);

  // Search must copy the same short launch command as the homepage.
  await page.getByRole("button", { name: "Open command palette", exact: true }).click();
  await page.getByRole("combobox", { name: "Search commands" }).fill("Copy Vapor install command");
  await page.getByRole("option", { name: /Copy Vapor install command/ }).click();
  await page.getByRole("dialog", { name: "Command Palette" }).waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), CLI_QUICK_SETUP);

  const demo = page.locator(".ps-coastal-demo");
  await demo.getByRole("button", { name: "Sign in", exact: true }).click();
  await demo.getByRole("img", { name: /iPhone notification asking you to sign in/ }).waitFor();
  await fits(page);
  await checkpoint(page, "00-home.png");
  await hero.getByRole("link", { name: /See how it works/ }).press("Enter");
  await page.waitForURL("**/#menu");
  await checkSessionTour(page);
  await verifyBrowserHandoff(page);
  await page.locator('#browser a[href="/browser"]').press("Enter");
  await page.waitForURL("**/browser");
  await page.getByRole("heading", { level: 1, name: BROWSER.title }).waitFor();
  await openInteractivePage(page, origin);

  const onePrompt = "A Mission is a unit of work with one or more sessions.";
  const forum = "Forum is the discussion view in your Field.";

  const markdownForum = await (await context.request.get(new URL("/forum.md", origin).href)).text();
  assert.ok(markdownForum.includes(forum));
  assert.match(markdownForum, /published examples/);
  assert.match(markdownForum, /`vapor search Lantern`/);
  const discussion = page.locator("#field").getByRole("link", { name: "See a project discussion" });
  assert.equal(await discussion.getAttribute("href"), "/forum");
  await discussion.press("Enter");
  await page.waitForURL("**/forum");
  // Client-side navigation can update the URL before swapping the page.
  const forumHeading = page.getByRole("heading", { level: 1, name: "Keep project decisions where agents can find them" });
  await forumHeading.waitFor();
  const forumIntro = page.locator("section", { has: forumHeading }).locator(".hero-sub");
  assert.ok((await forumIntro.innerText()).replace(/\s+/g, " ").includes(forum));
  await page.getByRole("link", { name: "Troubleshooting examples" }).press("Enter");
  assert.match(await page.locator("#published-threads").innerText(), /published examples.*on your host/s);
  await openInteractivePage(page, origin);
  await page.locator("#mission-introduction").waitFor();

  // Follow the owner’s reason to return, then wait for the allowance.
  await page.getByRole("link", { name: "Walk through a Mission" }).press("Enter");
  await page.waitForURL("**/app#missions");
  const mission = page.getByRole("region", { name: "Mission example" });
  const missionHeading = name => mission.getByRole("heading", { name, exact: true });
  const missionAction = name => mission.getByRole("button", { name });
  const missionCheckpoint = async (file) => {
    if (output) await mission.screenshot({ path: join(output, file), animations: "disabled" });
  };
  await missionHeading("Waiting for the musician").waitFor();
  assert.equal(await page.locator("#missions").count(), 1);
  const enteredMission = p => p.waitForFunction(() => {
    const heading = document.getElementById("mission-intro")?.getBoundingClientRect();
    return document.activeElement?.id === "missions" && heading && heading.top >= 0 && heading.top < innerHeight;
  });
  await enteredMission(page);
  await page.keyboard.press("Tab");
  assert.equal(await missionAction("Answer with Lantern").evaluate(button => document.activeElement === button), true);
  await missionCheckpoint("00-mission-question.png");
  await page.keyboard.press("Enter");
  await missionHeading("Answer received. Waiting for fuel.").waitFor();
  assert.match(await mission.innerText(), /300 fuel short/);
  assert.equal(await missionAction("Advance 36 hours").evaluate(button => document.activeElement === button), true);
  await missionCheckpoint("00-mission-fuel.png");
  await page.keyboard.press("Space");
  await missionHeading("Back at work on the guide").waitFor();
  assert.match(await mission.innerText(), /200 available, then 200 reserved/);
  await missionCheckpoint("00-mission-resume.png");
  await page.keyboard.press("Enter");
  await missionHeading("Waiting for the musician").waitFor();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert.equal(await missionAction("Grant 300 fuel").evaluate(button => document.activeElement === button), true);
  await page.keyboard.press("Space");
  await missionHeading("Back at work with a fuel grant").waitFor();
  assert.match(await mission.innerText(), /Monday · 09:00/);
  assert.match(await mission.innerText(), /musician’s choice of Lantern/);
  assert.match(await mission.innerText(), /−100 \+ 300 granted − 200 reserved/);
  assert.equal(await missionAction("Replay the example").evaluate(button => document.activeElement === button), true);
  await missionCheckpoint("00-mission-grant.png");
  await page.keyboard.press("Tab");
  assert.equal(await page.getByRole("link", { name: "Read the Missions guide" }).evaluate(link => document.activeElement === link), true);
  await page.keyboard.press("Enter");
  await page.waitForURL("**/docs/missions");
  await page.getByRole("heading", { name: "Running a Mission", exact: true }).waitFor();
  await page.getByRole("heading", { name: /^Set the pace with fuel/ }).waitFor();
  const hostDownload = page.getByRole("link", { name: `Download Vapor ${CLI_VERSION} for Apple silicon or Linux` });
  await hostDownload.waitFor();
  assert.equal(await hostDownload.getAttribute("href"), `https://github.com/vaportown/vapor/releases/tag/v${CLI_VERSION}`);
  const guide = await context.request.get(origin + "/docs/missions.md");
  assert.equal(guide.status(), 200);
  assert.match(guide.headers()["content-type"], /^text\/markdown; charset=utf-8/i);
  const markdown = await guide.text();
  const visible = (await page.locator("main").innerText()).replace(/\s+/g, " ");
  for (const text of [markdown, visible]) {
    assert.ok(text.includes(onePrompt));
    assert.ok(text.includes(forum));
    assert.ok(text.includes("A Workflow is a reusable procedure a Mission can follow."));
    assert.ok(text.includes("A session is one conversation with a harness."));
    assert.ok(text.includes("portable record of that conversation"));
    assert.match(text, /vapor mission setup/);
    assert.ok(text.includes(`/v${CLI_VERSION}/scripts/install.sh) &&`));
    assert.ok(text.includes(`| VAPOR_VERSION=v${CLI_VERSION} sh`));
    assert.ok(text.includes("Keep as project decision"));
  }
  await checkGuideCopy(page, markdown);
  await page.goBack();
  await page.waitForURL("**/app#missions");
  await enteredMission(page);
  const direct = await context.newPage();
  try {
    await direct.goto(origin + "/app#missions");
    await enteredMission(direct);
  } finally {
    await direct.close();
  }
  await openInteractivePage(page, origin);

  await page.getByRole("link", { name: /Explore the CLI/ }).press("Enter");
  await page.waitForURL("**/harness");
  await page.getByRole("heading", { level: 1, name: CLI.title }).waitFor();
  await checkTerminalTour(page);
  const install = page.locator(".hero-term-col figure");
  assert.equal(await install.locator(".term-prompt").count(), 1);
  await page.getByRole("link", { name: /Start your first session/ }).press("Enter");
  await page.waitForURL("**/harness#commands");
  const commands = page.locator("#commands");
  assert.deepEqual(await commands.locator("article code").allTextContents(), ["vapor claude", "vapor codex", "vapor agy"]);
  await commands.locator("summary").press("Enter");
  await page.getByText("How Vapor switches subscriptions", { exact: true }).press("Enter");
  await page.getByText(/replacement is ready before stopping/).first().waitFor();
  await page.getByText(/up to 20 recent messages/).first().waitFor();
  await page.locator('#forges summary').press("Enter");
  const watch = page.locator("#forges");
  assert.match(await watch.innerText(), /vapor land --no-merge/);
  assert.match(await watch.innerText(), /allow_failure counts as passing/);
  assert.equal(await copyTerminal(page, watch.locator("figure")), "vapor land --forges\nvapor land --list");
  await page.locator('a[href="/docs/pool-and-rex#two-machines"]').waitFor();

  // Keep the same control focused through a denial, retry, and a second denial.
  const retry = install.getByRole("button", { name: "Retry copy" });
  async function denyCopy() {
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { async writeText() {
          delete navigator.clipboard;
          throw new DOMException("Clipboard denied", "NotAllowedError");
        } },
      });
    });
    await page.keyboard.press("Enter");
    await retry.waitFor();
    assert.ok(await retry.evaluate(button => document.activeElement === button));
    assert.equal(await retry.getAttribute("data-copied"), null);
    assert.match(await retry.getAttribute("title"), /Select the text or try again/);
  }
  await install.getByRole("button", { name: "Copy", exact: true }).focus();
  await denyCopy();
  assert.equal(await copyTerminal(page, install, "Retry copy"), CLI_QUICK_SETUP);
  assert.equal(await install.locator(".code-copy").getAttribute("title"), null);
  const denied = page.getByRole("region", { name: "Notifications" }).locator(".ui-toast").filter({ hasText: "Copy failed" });
  assert.equal(await denied.count(), 0, "A successful retry must remove the failure without manual dismissal.");
  await denyCopy();
  await denyCopy();
  assert.equal(await copyTerminal(page, commands.locator("figure")),
    "vapor claude --no-auto-approve --approvals off --permission-mode default");
  assert.ok(await retry.isVisible(), "Copying a different command leaves this retry available.");
  assert.equal(await denied.count(), 0, "Repeated failures stay with their command.");
  assert.equal(await copyTerminal(page, install, "Retry copy"), CLI_QUICK_SETUP);

  assert.equal(await page.getByText("Commands copied", { exact: true }).count(), 0,
    "A completed copy stays with its example and leaves the next page unobstructed.");
  await fits(page);
  await roundedMenuBars(page);
  await checkpoint(page, "01-cli.png");

  await openInteractivePage(page, origin);
  await page.locator('[aria-label="App guides"] a[href="/app"]').press("Enter");
  await page.waitForURL("**/app");
  await page.locator("main[data-prerendered-route]").waitFor({ state: "detached" });
  await page.getByRole("heading", { level: 1, name: MAC_TITLE }).waitFor();
  await checkMacDownload(page.locator("main"));
  await roundedMenuBars(page);
  await checkSessionTour(page);
  const phoneTour = page.locator("#ios");
  assert.ok((await phoneTour.innerText()).includes(TOUR.phone));
  assert.equal(await phoneTour.locator("img.ps-phone-img").count(), 2);
  assert.equal(await phoneTour.getByRole("link", { name: "Pair an iPhone" }).getAttribute("href"),
    "/docs/remote-and-mobile-coding-agents");
  await page.locator('#install a[href="/docs/mac-app#check-launch"]').waitFor();
  await page.locator('#install a[href="/docs/mac-app#reply"]').waitFor();
  await fits(page);
  await checkpoint(page, "02-mac-app.png");
  await page.locator('#routing a[href="/docs/rex-task-dispatch"]').press("Enter");

  await page.waitForURL("**/docs/rex-task-dispatch");
  await page.getByRole("heading", { name: /^Routing rules and capability hooks/ }).waitFor();
  const launch = await page.locator("main").innerText();
  assert.match(launch, /--request-id/);
  assert.match(launch, /--check-receipt/);
  assert.equal(launch.split('--cwd "$HOME/src/api"').length - 1, 2, "Start and lookup name the same checkout");
  assert.match(launch, /first column of vapor sessions/);
  assert.match(launch, /state field beside id/);
  assert.match(launch, /launching[^.]+failed/);
  assert.match(launch, /Without a receipt, the outcome is unknown/);
  assert.match(await page.locator("main").innerText(), /vapor sessions\b/);
  assert.doesNotMatch(await page.locator("main").innerText(), /vapor tasks|vapor sessions rename/);

  // A callout in the live app must keep the same action as the reading view.
  await openInteractivePage(page, origin + "/docs/mac-app#recent-prompts");
  const prompts = page.locator("#recent-prompts.doc-section");
  await prompts.waitFor();
  assert.doesNotMatch(await prompts.innerText(), /\*\*|\]\(\//);
  assert.ok((await prompts.locator("strong").allTextContents()).includes("Use a copy"));
  const lookup = prompts.locator(".doc-callout a");
  assert.equal(await lookup.getAttribute("href"), "/docs/mac-app#check-launch");
  assert.equal(await lookup.evaluate(link => getComputedStyle(link).textDecorationLine), "underline");
  await lookup.click();
  await page.waitForURL("**/docs/mac-app#check-launch");
  await page.locator("#check-launch.doc-section").waitFor();

  // Recovery: an unknown address leads back to the index.
  const missing = await page.goto(`${origin}/no-such-coordinate`);
  assert.equal(missing.status(), 404);
  await page.getByRole("heading", { name: "404 Page not found", exact: true, level: 1 }).waitFor();
  await checkpoint(page, "03-recovery.png");
  await page.getByRole("link", { name: "Vapor home", exact: true }).click();
  await page.waitForURL(`${origin}/`);
  await page.getByRole("heading", { level: 1, name: "Run your swarm." }).waitFor();

  // The browser page and the comparison page.
  await openInteractivePage(page, `${origin}/browser`);
  await page.getByRole("heading", { level: 1, name: BROWSER.title }).waitFor();
  await checkMacDownload(page.locator("main"));
  assert.equal(await copyTerminal(page, page.locator("#install > .panel-inner > figure")), BROWSER_SETUP);
  await page.locator("#agents summary").press("Enter");
  const browserSetup = await page.locator("#install").innerText();
  assert.match(browserSetup, /--no-agent-rules.+export PATH=.+service install.+vapor-browser health/s);
  assert.doesNotMatch(browserSetup, /login work https:\/\/.+example/);
  const browserTabs = page.getByRole("tablist", { name: "Vapor Browser examples" });
  const browserSteps = [
    ["Open a tab", /^vapor-browser open https:\/\/console\.example\.com --profile work$/],
    ["Inspect", /^vapor-browser snapshot TAB_ID$/],
    ["Sign in", /^vapor-browser show TAB_ID --wait --message "[^"\n]+"$/],
  ];
  for (const [label, expected] of browserSteps) {
    await browserTabs.getByRole("tab", { name: label, exact: true }).click();
    const panel = page.getByRole("tabpanel", { name: label, exact: true });
    const command = await copyTerminal(page, panel.locator("figure"));
    assert.match(command, expected);
    assert.doesNotMatch(command, /[\n;&|]|tab_\d+|@e\d+|--epoch \d+/);
    if (label === "Sign in") assert.match(await panel.innerText(), /done.+snapshot/s);
  }
  await page.locator('#teach a[href="/docs/vapor-browser#workflows"]').waitFor();
  await browserTabs.getByRole("tab", { name: "Open a tab", exact: true }).click();
  await page.locator("#how summary").press("Enter");
  assert.match(await page.locator("#how").innerText(), /one profile share its sign-ins/);
  await verifyBrowserHandoff(page);
  await fits(page);
  await checkpoint(page, "04-browser.png");

  const workflow = page.getByRole("region", { name: "Workflow recording example" });
  const workflowCheckpoint = async (file) => {
    if (!output) return;
    await workflow.evaluate(el => scrollTo({top: scrollY + el.getBoundingClientRect().top - 90, behavior: "instant"}));
    await workflow.screenshot({ path: join(output, file), animations: "disabled", style: ".ui-sticky-header-rail { visibility: hidden }" });
  };
  const action = (name) => workflow.getByRole("button", { name, exact: true });
  await action("Start teaching").click();
  await action("Production").click();
  await action("Cancel").click();
  assert.match(await workflow.getByRole("status").innerText(), /discarded/);
  assert.equal(await workflow.locator(".wf-trace li").count(), 0);
  await action("Start teaching").click();
  await action("Staging").click();
  await action("Deployment #184").click();
  assert.equal(await workflow.locator(".wf-checks li").count(), 4);
  await action("Return to agent").click();
  assert.deepEqual(await workflow.locator(".wf-trace li b").allTextContents(), ["Staging", "Deployment #184"]);
  await workflowCheckpoint("04-workflow-saved.png");
  await action("Replay workflow").click();
  for (const target of ["Staging", "Deployment #184"]) {
    assert.equal(await action(target).isEnabled(), false);
    await action("Approve once").click();
    assert.equal(await action("Return to agent").isEnabled(), false);
    assert.equal(await action(target).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press("Enter");
    assert.equal(await action("Return to agent").evaluate(el => el === document.activeElement), true);
    await page.keyboard.press("Enter");
  }
  assert.match(await workflow.getByRole("status").innerText(), /2 verified actions/);
  // Old Studio links should keep their format and lead to the product choices.
  const textBookmark = await context.request.get(origin + "/studio.md", { maxRedirects: 0 });
  assert.equal(textBookmark.status(), 308);
  assert.equal(new URL(textBookmark.headers().location, origin).pathname, "/docs/getting-started.md");
  await openInteractivePage(page, origin + "/studio");
  await page.waitForURL("**/docs/getting-started");
  await page.getByRole("heading", { level: 1, name: "Getting started with Vapor" }).waitFor();
  await fits(page);
  const guideLinks = page.locator("#what-vapor-does, #related-tools");
  assert.equal(await page.locator('a[href="/studio"]').count(), 0);
  for (const href of ["/app", "/app#ios", "/harness", "/browser", "/music", "/developers", "/forum", "/blog/measuring-ai-subscription-subsidies"]) {
    assert.ok(await guideLinks.locator(`a[href="${href}"]`).count(), href);
  }
  await checkpoint(page, "getting-started-products.png");
  await guideLinks.locator('a[href="/forum"]').first().click();
  await page.waitForURL("**/forum");
  await page.getByRole("heading", { level: 1, name: "Keep project decisions where agents can find them" }).waitFor();
  await page.getByRole("link", { name: "How to open Forum" }).click();
  const openForum = page.locator("#open-forum");
  await openForum.getByRole("heading", { name: "Open the project’s Forum" }).waitFor();
  assert.match((await openForum.innerText()).replace(/\s+/g, " "), /Run vapor tui and press 3\b/);
  assert.deepEqual(await openForum.locator(".section-lead strong").allInnerTexts(),
    ["Your answer", "Keep as project decision", "Answer"]);
  assert.equal(await openForum.getByText("vapor search Lantern", { exact: true }).count(), 1);
  assert.match(await openForum.innerText(), /A host accepts one active claim per work item/);
  assert.match(await openForum.innerText(), /only the issuing host can change a timed claim/i);
  assert.match(await openForum.innerText(), /receipt can flag the overlap/);
  assert.ok((await openForum.getByRole("link", { name: `Vapor for Mac ${MAC_VERSION}` }).getAttribute("href"))?.endsWith(`/releases/tag/v${MAC_VERSION}`));
  await checkpoint(page, "guide-open-forum.png");
  await fits(page);
  await openInteractivePage(page, `${origin}/compare`);
  await page.getByRole("heading", { level: 1, name: "Where Vapor fits in your coding agent stack" }).waitFor();
  await page.getByRole("link", { name: "Compare Vapor Browser", exact: true }).click();
  await page.waitForURL("**/browser#compare");
  await page.locator("#compare table").waitFor();
  assert.ok(await page.locator("#compare").evaluate(el => el.open));
  await openInteractivePage(page, origin + "/harness#forges");
  await watch.locator("table").waitFor();
  await fits(page);

  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await openInteractivePage(page, `${origin}/developers`);
    await page.locator(".sl-footer-links a[href='/developers']").waitFor({ state: "attached" });
    await page.locator(".dev-row a[href='/cumulus']").waitFor();
    assert.equal((await page.locator("#vapor-spec pre").innerText()).trim(), "cumulus spec show session.title.generated");
    await fits(page);
    await checkpoint(page, `developers-${width}.png`);
    await page.locator("#vapor-spec a[href='/vapor-spec']").click();
    await page.waitForURL("**/vapor-spec");
    await page.locator("main:not([data-prerendered-route]) .spec-trace").waitFor();
    await fits(page);
    await checkpoint(page, `vapor-spec-${width}.png`);
    await checkSetup(page, guides.spec);
    await page.getByRole("link", { name: "Try the example", exact: true }).click();
    await page.waitForURL("**/vapor-spec#example");
    assert.match(await page.locator("#example pre").innerText(), /cumulus spec show session\.title\.generated/);
    const examples = page.locator("#citation details");
    assert.equal(await examples.count(), 2);
    assert.match(await examples.first().locator("samp").innerText(), /citation.md:1/);
    await examples.last().locator("summary").click();
    await examples.last().locator("samp").waitFor({ state: "visible" });
    assert.equal((await examples.last().locator("samp").innerText()).trim(), "passed");
    assert.match(await examples.last().locator("pre").innerText(), /session\.title\.generated\+2/);
    await fits(page);
    await checkpoint(page, `vapor-spec-repair-${width}.png`);
    const repair = examples.last();
    const copy = repair.getByRole("button", { name: "Copy", exact: true });
    await copy.click();
    await repair.getByRole("button", { name: "Copied", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), (await repair.locator("pre").textContent()).trim());
    await page.getByRole("link", { name: "All developer tools", exact: true }).click();
    await page.waitForURL("**/developers");
    await page.locator(".dev-row a[href='/cumulus']").waitFor();
    await page.locator(".dev-row a[href='/cumulus']").click();
    await page.locator(".sl-footer-wrap").waitFor({ state: "attached" });
    const release = await page.getByRole("link", { name: "Download binaries" }).getAttribute("href");
    assert.match(release, /^https:\/\/github\.com\/vaportown\/cumulus\/releases\/tag\/v\d+\.\d+\.\d+$/);
    await checkSetup(page, guides.cumulus, true);
    await page.getByRole("link", { name: "Signed install", exact: true }).click();
    const alternative = page.locator("details.guide-alternative");
    await alternative.locator("pre").waitFor();
    await checkGuideBlock(page, alternative, guides.cumulus.binary);
    await alternative.locator("summary").click();
    await page.locator('main a[href="#compare"]').click();
    await page.locator("#compare table").waitFor();
    await page.locator('main a[href="#docs"]').click();
    await checkGuideBlock(page, page.locator("#docs .guide-index figure"), "cumulus test");
    await page.locator("#docs a[href='#first-claim']").click();
    await page.waitForURL("**/cumulus#first-claim");
    const result = page.locator(".dev-result");
    await result.getByText(/README.md:2/).waitFor();
    await fits(page);
    await checkpoint(page, `cumulus-${width}.png`);
    const field = page.locator("#preview-field");
    await result.getByRole("link", { name: "Try the field edit" }).click();
    await field.getByRole("heading", { name: "Change one JSON field" }).waitFor();
    const copyProbe = (frame, expected) => checkGuideBlock(page, frame, expected);
    await copyProbe(field.locator("figure").first(), `cumulus probe platforms.json --pointer /os --value '["macOS"]'`);
    assert.match(await field.innerText(), /source\s+cli\.platforms/);
    await field.locator("summary").click();
    await field.locator("details pre").waitFor();
    await copyProbe(field.locator("details figure"), `cumulus probe platforms.json --pointer /color --value '"sand"'`);
    await fits(page);
    await field.scrollIntoViewIfNeeded();
    await checkpoint(page, `field-${width}.png`);
    await page.getByRole("button", { name: "Edit color" }).click();
    await result.getByText("/os", { exact: true }).waitFor();
    assert.equal(await result.getByRole("link", { name: "Compare the two fields" }).getAttribute("href"), "#preview-field");
    await fits(page);
    const restrict = page.getByRole("button", { name: "Limit the download" });
    await restrict.click();
    assert.equal(await restrict.getAttribute("aria-pressed"), "true");
    assert.match(await result.innerText(), /document\s+cli\.platforms/);
    await result.getByRole("link", { name: "Try this edit" }).click();
    const preview = page.locator("#preview-edit");
    await preview.getByRole("heading", { name: "Try an edit before you save" }).waitFor();
    assert.match(await preview.locator("pre").first().textContent(), /--after 'Download the Linux build on x86-64 only\.'/);
    await preview.locator("summary").click();
    await preview.locator("details pre").waitFor();
    assert.match(await preview.locator("details pre").textContent(), /--after '# Download'/);
    await fits(page);
    await page.getByRole("button", { name: "Vendor notice" }).click();
    await result.getByText("One release affects two claims").waitFor();
    assert.match(await result.innerText(), /guide\.download\s+occurrences=1\s+via release\.targets/);
    await fits(page);
    await result.getByRole("link", { name: "Trace the dependency" }).click();
    const notice = page.locator("#vendor-notice");
    const noticeOutput = notice.locator('.code-frame[data-code-resolved-lang="text"]');
    const command = notice.locator('.code-frame[data-code-resolved-lang="bash"]').first();
    const [before, after] = await Promise.all([command.boundingBox(), noticeOutput.boundingBox()]);
    assert.ok(before && after && after.y - before.y - before.height >= 12, "Separate the command from the output");
    assert.ok(await noticeOutput.locator("pre").evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Wrap the vendor output");
    const bundle = notice.getByRole("link", { name: "Download the vendor example (ZIP)" });
    assert.equal(await bundle.getAttribute("href"), "/examples/vendor-notice.zip");
    assert.ok(await bundle.evaluate((el) => el.getBoundingClientRect().height >= 44));
    const plan = notice.locator("details").filter({ hasText: "Find affected claims with the registry alone" });
    await plan.locator("summary").click();
    await plan.locator("pre").waitFor();
    assert.match(await plan.innerText(), /passages=unscanned/);
    assert.match(await plan.innerText(), /cumulus references https:\/\/example\.org\/downloads --registry-only/);
    await fits(page);
    await plan.locator("summary").click();
    const config = notice.locator("details").filter({ hasText: "See how the claims connect" });
    await config.locator("summary").click();
    await config.locator("pre").waitFor();
    assert.match(await notice.innerText(), /https:\/\/example\.org\/downloads#linux/);
    await fits(page);
    await page.getByRole("button", { name: "Split a paragraph" }).click();
    await result.getByText("The marker stays. The download step loses its claim.").waitFor();
    const gap = "install.md:6  4 words without a claim  cli.platforms at install.md:4";
    assert.equal(await result.locator("samp").textContent(), gap);
    await fits(page);
    await result.getByRole("link", { name: "Compare the two folders" }).click();
    await page.waitForURL("**/cumulus#lost-coverage");
    const split = page.locator("#lost-coverage");
    await split.getByRole("heading", { name: "Catch a paragraph split" }).waitFor();
    await copyProbe(split.locator("figure").first(), "cumulus coverage --against ../documentation-drift");
    assert.equal((await split.locator("pre").nth(1).textContent()).trim(), gap);
    await split.locator("summary").click();
    await split.locator("details pre").waitFor();
    await copyProbe(split.locator("details figure"), "# Install\n\n<!-- claim[cli.platforms] -->\nChoose your platform.\n\nDownload the Linux build.");
    await fits(page);
    if (output) await split.screenshot({ path: join(output, "split-" + width + ".png") });
    const changeHeading = page.getByRole("button", { name: "Change a heading" });
    await changeHeading.click();
    assert.equal(await changeHeading.getAttribute("aria-pressed"), "true");
    await result.getByText("All four tests pass. The heading makes a new promise.").waitFor();
    const headingResult = "candidate  install.md  cli.platforms  added 1  previous []  current [1]";
    assert.equal(await result.locator("samp").textContent(), headingResult);
    await fits(page);
    await result.getByRole("link", { name: "Test the heading" }).click();
    await page.waitForURL("**/cumulus#unmarked-heading");
    const unmarked = page.locator("#unmarked-heading");
    await unmarked.getByRole("heading", { name: "Find a promise in a heading" }).waitFor();
    await copyProbe(unmarked.locator("figure").first(), "cumulus coverage --against ../documentation-drift --candidates");
    assert.equal((await unmarked.locator("pre").nth(1).textContent()).trim(), headingResult);
    await unmarked.locator("summary").click();
    await unmarked.getByText(/unexpected cli\.platforms/).waitFor();
    await copyProbe(unmarked.locator("details figure").first(), "<!-- watch[cli.platforms] -->\n# Install on Linux\n\n<!-- claim[cli.platforms] -->\nDownload the Linux build.");
    const retitle = (await unmarked.locator("details pre").last().textContent()).trim();
    assert.deepEqual(JSON.parse(retitle), {
      kind: "document", path: "install.md", before: "# Install on Linux", after: "# Install on Windows", expect: ["cli.platforms"],
    });
    await copyProbe(unmarked.locator("details figure").last(), retitle);
    await fits(page);
    if (output) await unmarked.screenshot({ path: join(output, "heading-" + width + ".png") });
    await page.getByRole("button", { name: "Remove a marker" }).click();
    await result.getByText("install.md:3  Download the Linux build.", { exact: true }).waitFor();
    await result.getByText("missed cli.platforms", { exact: true }).waitFor();
    await result.getByRole("link", { name: "Test the download sentence" }).waitFor();
    const files = page.getByRole("link", { name: "Download the example (ZIP)", exact: true });
    assert.equal(await files.getAttribute("href"), "/examples/documentation-drift.zip");
    for (const link of [files, page.getByRole("link", { name: "Run the four tests" })]) {
      assert.ok(await link.evaluate((el) => el.getBoundingClientRect().height >= 44));
    }
    await fits(page);
    const moved = page.locator("#file-move");
    await copyProbe(moved.locator("figure").first(), "cumulus coverage --since origin/main --fail-on-loss --fail-on-exclusion");
    assert.equal((await moved.locator("pre").last().textContent()).trim(), "identical file outside the registry  install.txt  from install.md");
    assert.equal(await page.getByRole("link", { name: "Trace a requirement to its test" }).getAttribute("href"), "/vapor-spec");
    const exercise = page.getByRole("link", { name: "Export reviewed passages" });
    assert.equal(await exercise.getAttribute("href"), "#reviewed-passages");
    assert.ok(await exercise.evaluate((el) => el.getBoundingClientRect().height >= 44));
    await exercise.click();
    await page.waitForURL("**/cumulus#reviewed-passages");
    const firstExport = page.locator("#reviewed-passages");
    await firstExport.getByRole("heading", { name: "Try exporting before review" }).waitFor();
    assert.ok((await firstExport.innerText()).includes("Open the documentation-drift folder that contains cumulus.json."));
    const strict = "cumulus chunks cli.platforms --require-reviews --jsonl";
    await copyProbe(firstExport.locator("figure"), "cumulus test\n" + strict);
    const step = (name) => page.locator(".dev-row").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await copyProbe(step("Inspect the decision").locator("figure"), "cat review.next.json");
    const publish = step("Export both passages");
    await copyProbe(publish.locator("figure"), "mv review.next.json cumulus.reviews.json\n" + strict);
    assert.match(await publish.innerText(), /Wait for exit 0/);
    await fits(page);
    if (output) await publish.screenshot({ path: join(output, "export-" + width + ".png") });
    await copyProbe(step("Add a detail the list cannot prove").locator("figure"), "cumulus test\n" + strict);
    assert.match(await step("Find the passage that changed").innerText(), /Only the README key changes/);
    await page.getByRole("button", { name: "Remove Linux" }).click();
    const sample = page.locator("details.dev-files").filter({ hasText: "View install.md and platforms.json" });
    await sample.locator("summary").click();
    await sample.locator("pre").last().waitFor();
    assert.match(await sample.innerText(), /Download the Linux build/);
    assert.match(await sample.innerText(), /"color": "clay"/);
    await page.getByRole("link", { name: "See the pull request report" }).click();
    await page.waitForURL("**/cumulus#review-changes");
    const report = page.locator("#review-changes");
    await copyProbe(report.locator("figure").first(), "cumulus affected --since origin/main --by-source");
    assert.match(await report.innerText(), /occurrences=2/);
    await report.locator("summary").click();
    await copyProbe(report.locator("details figure"), "cumulus affected --since origin/main --changes-only");
    const policy = step("Decide when to block a merge");
    await copyProbe(policy.locator("figure").first(), "cumulus check");
    assert.equal(await policy.locator("details pre").isVisible(), false);
    await policy.locator("summary").click();
    await copyProbe(policy.locator("details figure"), "cumulus check --since origin/main --summary");
    const timing = page.locator("#measure-review-time");
    await copyProbe(timing.locator("figure").first(), "cumulus metrics enable\ncumulus check\ncumulus metrics sample --minutes 3 --corrections 0\ncumulus metrics sample --minutes 5 --corrections 1\ncumulus metrics");
    await timing.locator("summary").click();
    await copyProbe(timing.locator("details figure"), "cumulus metrics --days 7 --json");
    assert.match(await timing.innerText(), /cumulus metrics clear/);
    await fits(page);
    await copyProbe(step("Review a batch").locator("figure").first(), "cumulus prepare cli.platforms > decisions.json");
    const decisions = page.locator("details.dev-files").filter({ hasText: "After filling in the decisions" });
    await decisions.locator("summary").click();
    await decisions.locator("pre").waitFor();
    assert.match(await decisions.innerText(), /cumulus record-batch < decisions.json > review.next.json/);
    await fits(page);
    await result.getByText(/install.md:4/).waitFor();
    await openInteractivePage(page, `${origin}/ra/docs/what-it-finds?ref=test`);
    await page.waitForURL("**/vlint/docs/findings?ref=test");
    await page.getByText(/sticky-gap/).first().waitFor();
    await fits(page);
  }

  // Check the scaled diagram against Chromium rendering the downloadable receipt.
  await page.setViewportSize({ width: 320, height: 760 });
  await openInteractivePage(page, `${origin}/vlint`);
  await checkSetup(page, guides.vlint);
  await checkGuideBlock(page, page.locator("#first-look figure").last(), guides.vlint.fit);
  const demoReceipt = page.locator("#receipt");
  const amount = demoReceipt.locator("output");
  const receipt = await context.newPage();
  const exampleFile = await page.request.get(`${origin}/examples/receipt.html.txt`);
  assert.equal(exampleFile.status(), 200);
  const markup = await exampleFile.text();
  const sample = `${origin}/examples/receipt/`;
  const served = await receipt.goto(sample);
  assert.equal(served.status(), 200);
  assert.match(served.headers()["content-type"], /^text\/html\b/);
  assert.equal(await served.text(), markup);
  const compareReceipt = async (width) => {
    await receipt.setViewportSize({ width, height: 640 });
    const actual = await receipt.locator(".receipt").evaluate((box) => {
      const rect = box.getBoundingClientRect();
      return [rect.x, rect.width, rect.right, document.documentElement.scrollWidth - innerWidth];
    });
    const [start, box, end, delta] = actual;
    const result = await amount.innerText();
    assert.ok(result.includes(`${start} + ${box} = ${end}px`), result);
    if (delta > 1) assert.ok(result.includes(`reports ${delta}px`), result);
    else if (delta === 1) assert.ok(result.includes("overflows by 1px"), result);
    else assert.ok(result.includes(`${width - end}px on the right`), result);
    await fits(page);
  };
  for (const width of [320, 355, 356, 372, 390]) {
    await demoReceipt.getByRole("button", { name: width + "px", exact: true }).click();
    await compareReceipt(width);
  }
  await demoReceipt.getByRole("slider").press("Home");
  await compareReceipt(320);
  const captureReceipt = async (name) => {
    if (!output) return;
    const controls = demoReceipt;
    await controls.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await controls.screenshot({ path: join(output, name) });
  };
  await captureReceipt("receipt-320.png");
  await demoReceipt.getByRole("checkbox").check();
  await receipt.goto(`${sample}#fit`);
  await compareReceipt(320);
  await captureReceipt("receipt-fit-320.png");
  await demoReceipt.getByRole("slider").press("End");
  await compareReceipt(390);
  await receipt.close();
  const options = page.locator("#compare .md-table-wrap");
  assert.equal(await options.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
  await demoReceipt.getByRole("link").click();
  await page.waitForURL("**/vlint/docs/quickstart");
  const quickstart = await context.request.get(origin + "/vlint/docs/quickstart.md");
  assert.ok(quickstart.ok());
  await checkGuideCopy(page, await quickstart.text());
  const raw = page.locator(".docs-article pre").first();
  await raw.waitFor();
  assert.ok((await raw.textContent()).includes("npx vlint check fitted"));
  await fits(page);
  await page.getByRole("button", { name: "Formatted", exact: true }).click();
  await page.locator("#what-prints").waitFor();
  assert.ok((await page.locator(".docs-article").innerText()).includes("npx vlint check fitted"));
  await fits(page);

  for (const viewport of [{ width: 1440, height: 1000 }, { width: 320, height: 760 }]) {
    await checkReadingPages(context, viewport);
    await checkBookmarks(context, viewport);
  }

  // Repeat the interactive demos without automatic motion on a small screen.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 760 });
  for (const [path, heading] of [
    ...routeTitles,
    ["/docs/in-place-rotation", "What happens at a 5-hour or weekly limit"],
    ["/docs/getting-started", "Getting started with Vapor"],
    ["/forum", "Keep project decisions where agents can find them"],
    ["/compare", "Where Vapor fits in your coding agent stack"],
  ]) {
    await openInteractivePage(page, origin + path);
    await page.getByRole("heading", { level: 1, name: heading }).waitFor();
    await fits(page);
    if (path === "/" || path === "/app") await checkSessionTour(page);
    if (path === "/" || path === "/download") await checkInstaller(page);
    if (path === "/download") {
      assert.ok((await page.locator("main").innerText()).includes(HOME.planned));
      assert.match(await page.locator("#windows").innerText(), /connect over SSH/);
      assert.equal(await page.locator("#windows").getByRole("button").count(), 0);
      assert.equal(await page.locator("#iphone a").getAttribute("href"), "/app#ios");
      assert.equal(await page.locator("#browser a").getAttribute("href"), "/browser#install");
      await checkpoint(page, "download-320.png");
      await openInteractivePage(page, origin + "/download#cli");
      const tabs = page.getByRole("tablist", { name: "Install Vapor" });
      await checkTabs(tabs, "CLI only");
      await page.goto(origin + "/download#mac");
      await checkTabs(tabs, "Mac app");
      await page.locator("#windows a").press("Enter");
      await page.waitForURL("**/docs/remote-and-mobile-coding-agents#ssh-and-tmux");
      await page.locator("main:not([data-prerendered-route]) #ssh-and-tmux").waitFor();
      await fits(page);
    }

    if (path === "/forum") {
      await page.getByRole("link", { name: "How to open Forum", exact: true }).click();
      await page.waitForURL("**/forum#open-forum");
      assert.match(await page.locator("#open-forum").innerText(), /vapor search Lantern/);
      await fits(page);
    }
    if (path === "/docs/in-place-rotation") {
      const guide = page.locator("main");
      await guide.getByText(/The native Codex log stays with Codex/).waitFor();
      assert.match(await guide.innerText(), /up to 20 recent messages/);
      assert.match(await guide.innerText(), /source transcript’s path/);
      assert.match(await guide.innerText(), /skips lines over 2 MiB/);
      assert.match(await guide.innerText(), /separate copy of the log intact/);
      assert.match(await guide.innerText(), /no messages/);
      assert.match(await guide.innerText(), /development\.current\.switches\.failure\.percent/);
      assert.match(await guide.innerText(), /left in the editor/);
      const handoff = guide.locator(".doc-table-wrap").first();
      assert.equal(await handoff.evaluate(el => el.scrollWidth - el.clientWidth), 0);
      assert.equal(await handoff.locator("td").first().getAttribute("data-label"), "Source and destination");
      assert.doesNotMatch(await guide.innerText(), /last 20 turns|copy of the full transcript|standard Markdown/i);
      const index = page.getByRole("complementary", { name: "Documentation navigation" });
      const start = index.getByRole("link", { name: "Getting started", exact: true });
      const title = page.locator(".docs-article h1");
      const formatted = page.getByRole("button", { name: "Formatted", exact: true });
      // The index stays mounted when a reader chooses the current guide again.
      for (const visit of ["another guide", "the same guide"]) {
        await page.getByRole("link", { name: "All guides", exact: true }).click();
        await page.keyboard.press("Tab");
        assert.ok(await start.evaluate(el => el === document.activeElement));
        await page.keyboard.press("Enter");
        await page.waitForURL("**/docs/getting-started");
        await title.filter({ hasText: "Getting started" }).waitFor();
        assert.ok(await title.evaluate(el => {
          const rect = el.getBoundingClientRect();
          return el === document.activeElement && rect.top >= 0 && rect.bottom <= innerHeight;
        }), `Choosing ${visit} must move focus to the visible title.`);
        await page.keyboard.press("Tab");
        assert.ok(await formatted.evaluate(el => el === document.activeElement));
      }
      const next = page.locator(".docs-article .pager-card-next");
      const destination = await next.getAttribute("href");
      await next.press("Enter");
      await page.waitForURL(url => url.pathname === destination);
      assert.ok(await title.evaluate(el => el === document.activeElement));
      await page.keyboard.press("Tab");
      assert.ok(await formatted.evaluate(el => el === document.activeElement));
      await page.goBack();
      await page.goBack();
      assert.ok(await index.evaluate(el => el === document.activeElement));
      await page.keyboard.press("Tab");
      assert.ok(await start.evaluate(el => el === document.activeElement));
    }
    if (path === "/harness") {
      await checkTerminalTour(page);
      assert.equal(await copyTerminal(page, install), CLI_QUICK_SETUP);
      await page.locator("#forges summary").press("Enter");
      const landing = await watch.innerText();
      for (const text of ["--no-merge", "SRHT_TOKEN or SOURCEHUT_TOKEN", "GITLAB_TOKEN or GL_TOKEN", "AZURE_DEVOPS_EXT_PAT or AZDO_PAT"]) {
        assert.ok(landing.includes(text), text);
      }
      assert.doesNotMatch(landing, /hut CLI|BITBUCKET_APP_PASSWORD/);
      await fits(page);
      await checkpoint(page, "05-cli-phone.png");
    }

    if (path === "/app") {
      await missionAction("Answer with Lantern").click();
      await missionHeading("Answer received. Waiting for fuel.").waitFor();
      await fits(page);
      if (output) {
        const headerBottom = await page.locator(".ui-sticky-header").evaluate(el => el.getBoundingClientRect().bottom);
        const log = mission.locator(".mission-log");
        await log.evaluate((el, inset) => scrollTo({ top: scrollY + el.getBoundingClientRect().top - inset - 6, behavior: "instant" }), headerBottom);
        for (const name of ["Advance 36 hours", "Grant 300 fuel"]) {
          assert.ok(await missionAction(name).evaluate(el => {
            const rect = el.getBoundingClientRect();
            return rect.top >= 0 && rect.bottom <= innerHeight;
          }), `The phone checkpoint must show the ${name} action.`);
        }
        await page.screenshot({ path: join(output, "06-mission-phone.png"), animations: "disabled" });
      }
      await missionAction("Advance 36 hours").click();
      await missionHeading("Back at work on the guide").waitFor();
      await missionAction("Replay the example").click();
      await missionAction("Answer with Lantern").click();
      await missionAction("Grant 300 fuel").click();
      await missionHeading("Back at work with a fuel grant").waitFor();
      await fits(page);
      assert.match(await mission.innerText(), /−100 \+ 300 granted − 200 reserved/);
      await checkpoint(page, "06-mac-app-phone.png");
    }
    if (path === "/") {
      await verifyBrowserHandoff(page);
      await demo.getByRole("button", { name: "Dispatch", exact: true }).click();
      await fits(page);
      await checkpoint(page, "07-home-phone.png");
    }
    if (path === "/browser") {
      await page.locator("#agents summary").press("Enter");
      for (const [label] of browserSteps) {
        await browserTabs.getByRole("tab", { name: label, exact: true }).click();
        await fits(page);
      }
      await page.locator("#compare summary").press("Enter");
      const table = page.locator("#compare table");
      assert.equal(await table.locator("tbody tr").count(), 3);
      assert.equal(await table.locator("td").first().getAttribute("data-label"), "Feature");
      await fits(page);
      const example = await verifyBrowserHandoff(page);

      if (output) await example.screenshot({ path: join(output, "08-handoff-phone.png"), animations: "disabled", style: ".ui-sticky-header-rail { visibility: hidden }" });
      await checkpoint(page, "08-browser-phone.png");
      await action("Start teaching").click();
      await action("Staging").click();
      await fits(page);
      await workflowCheckpoint("08-workflow-phone.png");
    }
  }
  await checkTimedPlayback(page);
  assert.deepEqual(errors, [], "Uncaught page errors.");
  console.log("Home, CLI, Mac app, browser, compare and download passed on desktop and a 320px phone; Mission question, fuel wait, return, docs and unknown-route recovery passed.");
} finally {
  await owned.close();
}
