// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// What a person does on the site, on a phone, in a real browser and against the real Worker.
// Run: npm run build && node scripts/serve-built-site.mjs -- node scripts/site-journey.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { verifyMusicTransfer } from "./music-transfer.mjs";

const { origin, hostname } = new URL(process.env.VAPOR_URL);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(hostname), "Serve the build on loopback.");
const { browser, receipt } = await openBrowser();
console.log(JSON.stringify(receipt));
const problems = [];

async function open(path, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, reducedMotion: "reduce", colorScheme: "dark", ...options,
  });
  await context.route((url) => url.origin !== origin, (route) => {
    problems.push(`${path} asked another site for ${route.request().url()}`);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (error) => problems.push(`${path}: ${error.message}`));
  await page.goto(origin + path);
  return page;
}
const heading = (page, name) => page.getByRole("heading", { level: 1, name }).waitFor();
const ask = (path, body) => fetch(origin + path, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });

const journeys = {
  async "opens Products under its trigger and lines up every name with its description"() {
    for (const [path, width] of [["/", 1280], ["/", 320], ["/browser", 1280]]) {
      const phone = width === 320;
      const height = phone ? 480 : 720;
      const page = await open(path, {
        viewport: { width, height }, isMobile: phone, hasTouch: phone, javaScriptEnabled: !phone,
      });
      const trigger = page.locator(".head .products summary");
      const panel = page.locator(".head .products > div");
      if (phone) await trigger.tap();
      else await trigger.press("Enter");
      await panel.waitFor();
      await page.evaluate(() => document.fonts.ready);

      // Measure the text itself. A centered name can sit inside a full-width box.
      const starts = await panel.locator("a span").evaluateAll(spans => spans.flatMap(span => {
        const range = new Range();
        range.selectNodeContents(span);
        return [...range.getClientRects()].map(rect => rect.left);
      }));
      assert.ok(starts.length && Math.max(...starts) - Math.min(...starts) <= 1, `${path} at ${width}px has text starts at ${starts}`);
      const box = await panel.boundingBox();
      const button = await trigger.boundingBox();
      const center = button.x + button.width / 2;
      assert.ok(box.y >= button.y + button.height && box.y + box.height <= height);
      assert.ok(box.x >= 0 && box.x <= center && center <= box.x + box.width && box.x + box.width <= width);
      assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
      if (phone) {
        await panel.locator(".product-name").first().evaluate(el => { el.textContent = "W".repeat(60); });
        assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
        const last = panel.locator("a").last();
        const destination = await last.evaluate(a => a.href);
        await last.tap();
        await page.waitForURL(destination);
      } else {
        assert.ok(Math.abs(box.x - button.x) <= 1, `${path} menu starts ${box.x - button.x}px from Products`);
        await page.keyboard.press("Tab");
        assert.ok(await panel.locator("a").first().evaluate(el => el === document.activeElement));
        await page.keyboard.press("Escape");
        assert.ok(await panel.isHidden());
        assert.ok(await trigger.evaluate(el => el === document.activeElement));
      }
      await page.context().close();
    }
  },

  async "reads highlighted commands without scripts and copies the same text with scripts"() {
    for (const width of [320, 1280]) {
      const page = await open("/blog", {
        viewport: { width, height: 720 }, javaScriptEnabled: false, isMobile: width === 320, hasTouch: width === 320,
      });
      await page.locator(".feature").press("Enter");
      const essay = new URL(page.url()).pathname;
      await page.locator(".essay h1").waitFor();
      assert.equal(await page.locator(".essay .source").getAttribute("href"), essay + ".md");
      if (width === 1280) {
        const section = page.locator('.essay nav a[href^="#"]').first();
        await section.click();
        assert.equal(new URL(page.url()).hash, await section.getAttribute("href"));
      }
      await page.locator('.essay footer a[href="/blog"]').click();
      await page.locator('a[href="/blog/measuring-ai-subscription-subsidies"]').click();
      await page.waitForLoadState("load");
      const block = page.locator(".essay .language-sh").first();
      const sample = await block.textContent();
      const tokens = block.locator(".token");
      assert.ok(await tokens.count() > 1);
      assert.ok(await block.locator(".property").count() > 0);
      assert.ok(await tokens.evaluateAll(nodes => new Set(nodes.map(node => getComputedStyle(node).color)).size >= 3));
      const path = new URL(page.url()).pathname;
      const markdown = await (await page.request.get(origin + path + ".md")).text();
      assert.ok(markdown.includes("\n" + sample + "\n"));
      await page.context().close();

      const enabled = await open(path, {
        viewport: { width, height: 720 }, isMobile: width === 320, hasTouch: width === 320,
        colorScheme: "light", permissions: ["clipboard-read", "clipboard-write"],
      });
      const copy = enabled.locator(".essay [data-copy]").first();
      await copy.click();
      await enabled.getByRole("status").filter({ hasText: "Copied" }).waitFor({ state: "attached" });
      assert.equal(await enabled.evaluate(() => navigator.clipboard.readText()), sample);
      assert.ok(await enabled.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await enabled.context().close();
    }
  },

  async "checks both widths of the standalone receipt example without scripts"() {
    for (const width of [320, 1280]) {
      const page = await open("/examples/receipt/", {
        viewport: { width, height: 720 }, javaScriptEnabled: false, isMobile: width === 320, hasTouch: width === 320,
      });
      await page.locator("summary").click();
      const right = () => page.locator(".receipt").evaluate(node => node.getBoundingClientRect().right);
      assert.equal(await right(), 356);
      await page.goto(origin + "/examples/receipt/#fit");
      assert.equal(await right(), Math.min(356, width - 16));
      await page.context().close();
    }
  },

  async "reads through the last action in each manual"() {
    // These sections can be below the full-page screenshot limit.
    for (const path of ["/docs", "/docs/mac-app", "/docs/session-layout", "/field", "/trail", "/grid", "/docs/vapor-browser", "/docs/field", "/docs/trail", "/docs/grid", "/docs/git-worktrees-for-coding-agents"]) {
      for (const width of [320, 1280]) {
        const page = await open(path, {
          viewport: { width, height: 640 }, isMobile: width === 320, hasTouch: width === 320,
          permissions: ["clipboard-read", "clipboard-write"],
        });
        await page.evaluate(() => document.fonts.ready);
        for (const link of await page.locator(".contents a").all()) {
          const hash = await link.getAttribute("href");
          await link.click();
          assert.equal(new URL(page.url()).hash, hash);
          const title = page.locator(".chapters h2" + hash);
          assert.ok(await title.evaluate((node) => {
            const box = node.getBoundingClientRect();
            return box.top >= -1 && box.top < innerHeight && box.left >= 0 && box.right <= innerWidth;
          }), `${path}${hash} at ${width} px`);
        }
        const last = page.locator(".chapters a, .chapters button").last();
        await last.scrollIntoViewIfNeeded();
        // Trial clicks check for overlays without opening an external link.
        await last.click({ trial: true });
        const copy = page.locator(".chapters [data-copy]").last();
        const command = await copy.locator("..").locator("code").textContent();
        await copy.click();
        await page.getByRole("status").filter({ hasText: "Copied" }).waitFor({ state: "attached" });
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), command);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
        await page.context().close();
      }
    }
  },

  async "follows an upload decision to its cost and a mission limit"() {
    for (const javaScriptEnabled of [true, false]) {
      const page = await open("/", { javaScriptEnabled });
      await page.locator('.tour a[href="#chapters"]').click();
      await page.getByRole("link", { name: "Share decisions", exact: true }).click();
      await heading(page, "Vapor Field");
      const sample = page.locator(".example");
      assert.deepEqual(await sample.locator(".record span").allTextContents(), ["#2", "#4", "#3"]);
      assert.match(await sample.innerText(), /vapor-field find --file src\/upload\.rs/);
      assert.match(await page.locator(".chapters").innerText(), /--history/);
      assert.match(await page.locator(".chapters").innerText(), /--until 2026-12-26T10:32:00Z/);

      await page.locator(".chapters").getByRole("link", { name: "Vapor Trail" }).click();
      await heading(page, "Vapor Trail");
      assert.match(await sample.innerText(), /1 of 2 calls priced/);
      assert.equal(await sample.locator(".total").innerText(), "0.45 fuel");
      await page.locator('.chapters a[href="/docs#missions"]').click();
      await page.locator("h2#missions").waitFor();
      assert.equal(new URL(page.url()).hash, "#missions");
      await page.getByText("A mission starts without a fuel limit.").waitFor();
      await page.context().close();
    }
  },

  async "copies a setup request with the keyboard and keeps it selectable on a phone"() {
    for (const path of ["/docs", "/docs/vapor-browser", "/docs/field", "/docs/trail", "/docs/grid", "/grid", "/field", "/trail"]) {
      const page = await open(path, { permissions: ["clipboard-read", "clipboard-write"] });
      const button = page.getByRole("button", { name: "Copy prompt", exact: true });
      const request = await page.locator(".agent-request code").textContent();
      await button.press("Enter");
      await page.getByRole("status").filter({ hasText: "Copied" }).waitFor({ state: "attached" });
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), request);
      await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
      await page.locator(".agent-request button").press("Space");
      await page.getByRole("status").filter({ hasText: "Selected" }).waitFor({ state: "attached" });
      assert.equal(await page.evaluate(() => getSelection().toString()), request);
      // The button recovers its original accessible name after the result clears.
      if (path === "/docs/grid") await button.waitFor();
      await page.context().close();
      const plain = await open(path, { javaScriptEnabled: false });
      assert.equal(await plain.locator(".agent-request button:visible").count(), 0);
      assert.equal(await plain.locator(".agent-request code").textContent(), request);
      await plain.context().close();
    }
  },

  async "copies each install command on a phone"() {
    const vapor = '(setup=$(curl -fsSL https://vapor.town/install.sh) && sh -c "${setup:?}" sh)';
    for (const [path, command] of [["/", "curl -fsS https://vapor.town/setup | sh"], ["/docs", vapor]]) {
      const page = await open(path, { permissions: ["clipboard-read", "clipboard-write"] });
      await page.locator("[data-copy]").filter({ hasNotText: "Copy prompt" }).first().click();
      await page.getByRole("status").filter({ hasText: "Copied" }).waitFor({ state: "attached" });
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), command);
    }
  },

  async "downloads Browser and copies a request for the agent on a phone"() {
    const page = await open("/", { permissions: ["clipboard-read", "clipboard-write"] });
    const site = page.getByRole("navigation", { name: "Site" });
    await site.getByText("Products", { exact: true }).click();
    await site.getByRole("link", { name: /^Vapor Browser/ }).click();
    assert.equal(new URL(page.url()).pathname, "/browser");
    const download = page.getByRole("link", { name: "Download for Mac" });
    await download.click({ trial: true });
    assert.match(await download.getAttribute("href"), /-macos\.zip$/);
    await page.getByRole("button", { name: "Copy prompt" }).click();
    await page.getByRole("status").filter({ hasText: "Copied" }).waitFor({ state: "attached" });
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()),
      "Use Vapor Browser in Applications to open example.com in a temporary tab. Show me the page, wait for me to return it, then tell me the heading.");
    await page.locator("#more summary").click();
    await page.locator("#more a").last().click({ trial: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  },

  async "switches between the same request on iPhone and Mac without losing the page"() {
    const page = await open("/");
    const pair = page.locator(".devices");
    const nav = page.locator(".pair nav");
    const mac = nav.getByRole("link", { name: "Mac" });
    const phone = nav.getByRole("link", { name: "iPhone" });
    const command = page.locator("#install code");
    const lines = () => command.evaluate(el => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight));
    // The old phone tour framed a 393 by 852 point display. Terminal rows must fit inside it.
    const checkPhone = async () => {
      await page.evaluate(() => document.fonts.ready);
      const frame = await pair.locator(".phone").boundingBox();
      const display = await pair.locator(".phone-display").boundingBox();
      const screen = await pair.locator(".phone .screen").boundingBox();
      const keys = await pair.locator(".keys").boundingBox();
      const header = await pair.locator(".phone-head").boundingBox();
      assert.ok(Math.abs(display.height - display.width * 852 / 393) < 1, `Display is ${display.width} by ${display.height}`);
      assert.ok(Math.abs((frame.width - display.width) - (frame.height - display.height)) < 1);
      assert.ok(screen.x >= display.x && screen.x + screen.width <= display.x + display.width);
      assert.ok(screen.y >= header.y + header.height && screen.y + screen.height <= keys.y);
      assert.ok(keys.y + keys.height <= display.y + display.height + 1);
    };
    await checkPhone();
    assert.equal(await lines(), 1);
    const top = await page.evaluate(() => scrollY);
    await mac.press("Enter");
    await nav.locator('a[href="#mac"][aria-current]').waitFor();
    assert.ok(await pair.evaluate(el => Math.abs(el.scrollLeft - el.lastElementChild.offsetLeft) < 2));
    assert.equal(await page.evaluate(() => scrollY), top);
    await phone.click();
    await nav.locator('a[href="#iphone"][aria-current]').waitFor();
    assert.equal(await pair.evaluate(el => el.scrollLeft), 0);
    await page.setViewportSize({ width: 320, height: 640 });
    await checkPhone();
    assert.ok(await lines() <= 2);
    for (const code of await page.locator(".get code").all()) {
      assert.ok(await code.evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    await page.setViewportSize({ width: 1366, height: 860 });
    await checkPhone();
    assert.ok(await nav.isHidden());
    assert.ok(await pair.evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.equal(await lines(), 1);
    const plain = await open("/", { javaScriptEnabled: false });
    await plain.locator('.pair a[href="#mac"]').click();
    await plain.waitForFunction(() => document.querySelector(".devices").scrollLeft > 0);
    assert.equal(await plain.locator("[data-copy]:visible").count(), 0);
  },

  // [ui.terminal.responsive] Reuse the compact and wide captures of the same step.
  async "loads only the visible terminal graphics on a direct visit to Usage"() {
    for (const [width, columns, colorScheme] of [[390, 40, "light"], [1440, 100, "dark"]]) {
      const page = await open("/#usage", { viewport: { width, height: 900 }, colorScheme, isMobile: width === 390 });
      const screen = page.locator("#usage .screen:visible");
      assert.ok((await screen.textContent()).includes("tok/hr"));
      const files = await page.evaluate(() => performance.getEntriesByType("resource")
        .map(item => new URL(item.name).pathname).filter(file => file.startsWith("/terminal/")));
      const picture = (view, n) => `/terminal/${view}-${n}-${colorScheme}.webp`;
      const expected = [picture("usage", columns), picture("request", 40), picture("request", 100)];
      assert.deepEqual(files.filter(file => file !== picture("prompt", columns)).sort(), expected.sort());
    }
  },

  // [ui.terminal.responsive] Reuse the compact and wide captures of the same step.
  async "moves the Mac tour between a window and the menu bar without changing the task"() {
    const page = await open("/#prompt", {
      viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, reducedMotion: "no-preference",
    });
    const windowView = page.getByRole("radio", { name: "Window" });
    const menu = page.getByRole("radio", { name: "Menu bar" });
    const stage = page.locator(".step:visible");
    async function checkMenu(step, inset = 10) {
      const box = selector => step.locator(selector).boundingBox();
      const [scene, item, tray, panel] = await Promise.all([".scene", ".system b", ".tray", ".panel"].map(box));
      // The step slides vertically on entry. Its transformed bounds can lose a fraction of a pixel.
      assert.equal(await step.locator(".system").evaluate(bar => bar.offsetHeight), 24);
      assert.ok(await step.locator(".menus .apple").isVisible());
      assert.ok(await step.locator(".system b svg").isVisible());
      const gap = tray.x - (item.x + item.width);
      assert.ok(gap >= 4 && gap <= 10, `Vapor sits ${gap}px from the system icons`);
      const center = item.x + item.width / 2;
      const expected = Math.min(center - panel.width / 2, scene.x + scene.width - inset - panel.width);
      assert.ok(Math.abs(panel.x - expected) < 1, `Panel starts at ${panel.x}, expected ${expected}`);
    }
    await stage.locator(".screen:not(.small)").waitFor();
    const draft = "Fix the flaky upload test";
    assert.ok((await stage.locator(".screen:visible").textContent()).includes(draft));
    await windowView.press("ArrowRight");
    assert.ok(await menu.isChecked());
    assert.ok(await stage.locator(".system").isVisible());
    await checkMenu(stage);
    assert.equal(await stage.locator(".tray svg:visible").count(), 4);
    assert.ok((await stage.locator(".small:visible").textContent()).includes(draft));
    await page.locator('.tour [href="#request"]').click();
    await stage.getByText("Needs you · 4", { exact: true }).waitFor();
    assert.equal(await stage.getAttribute("id"), "request");
    // CSS switches the visible step before the hashchange handler updates the links.
    await page.locator('.tour a[href="#request"][aria-current="location"]').waitFor();
    assert.equal(await page.locator(".tour a[aria-current]").count(), 1);
    assert.equal(await stage.locator(".system b").textContent(), "4");
    await checkMenu(stage);
    assert.ok((await stage.locator(".small:visible").textContent()).includes("Allow once"));
    await windowView.press("Space");
    assert.ok((await stage.locator(".screen:visible").textContent()).includes("Allow once"));
    assert.ok(await stage.locator(".system").isHidden());
    assert.equal(new URL(page.url()).hash, "#request");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await stage.getAttribute("id"), "request");
    await page.locator(".views label").last().click();
    assert.ok(await page.locator("#request .system").isVisible());
    await checkMenu(stage);
    await page.setViewportSize({ width: 320, height: 740 });
    await checkMenu(stage, 3);
    assert.equal(await stage.locator(".tray svg:visible").count(), 1);
    const plain = await open("/#request", { javaScriptEnabled: false });
    await plain.locator(".views label").last().click();
    assert.ok(await plain.locator("#request .system").isVisible());
    await checkMenu(plain.locator("#request"));
    assert.ok((await plain.locator("#request .screen:visible").textContent()).includes("Allow once"));
  },

  async "finds a manual section by command, clears a miss, and follows the result"() {
    const page = await open("/docs");
    const find = page.getByRole("searchbox", { name: "Find a section" });
    const links = page.locator(".contents a:visible");
    const all = await links.count();
    await find.fill("no matching keys here");
    assert.equal(await links.count(), 0);
    assert.equal(await page.locator(".contents .matches").textContent(), "No matching sections");
    await find.press("Escape");
    assert.equal(await links.count(), all);
    await find.fill("VAPOR  UPDATE --CHECK");
    assert.equal(await links.count(), 1);
    assert.equal(await links.getAttribute("href"), "#update");
    await find.press("Enter");
    await page.waitForURL(origin + "/docs#update");
    assert.equal(await links.count(), all);
    await page.locator('.contents [href="#update"][aria-current]').waitFor();
    assert.ok(await page.locator(".chapters #update").evaluate(el => el.getBoundingClientRect().top < innerHeight));
    await page.locator('.foot [href="/blog"]').click();
    await page.locator(".journal .feature").click();
    await page.locator(".essay h1").waitFor();
    await page.locator('.essay footer a[href="/blog"]').click();
    await page.locator(".journal .entry").first().waitFor();
  },

  // [limit.switch] [limit.other-client] [limit.wait]
  async "shows all three limit outcomes at once and visits the Mac examples"() {
    for (const javaScriptEnabled of [true, false]) {
      const page = await open("/", { javaScriptEnabled, viewport: { width: 320, height: 740 } });
      assert.equal(await page.locator("#session-rows:visible").count(), 0);
      assert.deepEqual(await page.locator(".outcome h3").allInnerTexts(), [
        "1. Same client",
        "2. Another client",
        "3. No login with room",
      ]);
      for (const hash of ["usage", "mission", "chapters", "request", "prompt"]) {
        await page.locator('.tour a[href="#' + hash + '"]').click();
        assert.equal(await page.locator(".step:visible").getAttribute("id"), hash);
        assert.equal(await page.locator(".step .screen:visible").count(), 1);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await page.goBack();
      assert.equal(await page.locator(".step:visible").getAttribute("id"), "request");
    }
  },

  async "searches guide steps and opens the matching command"() {
    const page = await open("/docs");
    const input = page.getByRole("searchbox", { name: "Find a section" });
    for (const [term, id] of [
      ["iPhone", "remote"], ["GitHub checks", "checks"], ["vapor land", "checks"],
      ["Ctrl+O", "session-layout"], ["vapor layout", "session-layout"],
      ["usage limit", "limits"], ["vapor msg", "agents"], ["--until-done", "mission-stop"],
    ]) {
      await input.fill(term);
      assert.equal(await page.locator("#sections a").first().getAttribute("href"), "#" + id, term);
      await input.press("Enter");
      await page.waitForURL(origin + "/docs#" + id);
      assert.equal(await input.inputValue(), "");
      assert.ok(await page.locator(".chapters #" + id).evaluate(el => el.getBoundingClientRect().top < innerHeight));
    }
  },

  // [screen.widths] [screen.guard] The layout table shows all four widths at once.
  async "reads the session layout table at all four sample widths"() {
    for (const javaScriptEnabled of [false, true]) {
      const page = await open("/#session-rows", { javaScriptEnabled, viewport: { width: 320, height: 740 } });
      await page.locator("#session-rows").click();
      await page.waitForURL(origin + "/docs/session-layout#width");
      const table = page.locator(".chapters table").first();
      const rows = await table.locator("tbody tr").allInnerTexts();
      assert.equal(rows.length, 4);
      assert.match(rows[0], /60 × 30[\s\S]*Replaces Opus with 2\/7[\s\S]*Keep model/);
      assert.match(rows[1], /80 × 30[\s\S]*Opus high/);
      assert.match(rows[2], /92 × 30[\s\S]*Too little room/);
      assert.match(rows[3], /144 × 40[\s\S]*2\/7/);
    }
  },

  async "copies an agent preview and reads it without scripts"() {
    const page = await open("/docs/session-layout", { permissions: ["clipboard-read", "clipboard-write"] });
    const command = "vapor layout preview checks --json";
    await page.locator("pre").filter({ hasText: command }).locator("[data-copy]").click();
    await page.getByRole("status").filter({ hasText: "Copied" }).waitFor({ state: "attached" });
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), command);
    const plain = await open("/docs/session-layout", { javaScriptEnabled: false });
    await plain.locator(".contents a[href='#agents']").click();
    assert.equal(new URL(plain.url()).hash, "#agents");
    assert.ok((await plain.locator("main").innerText()).includes(command));
    assert.equal(await plain.locator("[data-copy]:visible").count(), 0);
  },

  async "keeps the section a reader chose when several fit at the bottom"() {
    const page = await open("/docs/mac-app", { viewport: { width: 1440, height: 1350 }, isMobile: false, hasTouch: false });
    for (const hash of ["#browser", "#updates", "#window"]) {
      const link = page.locator(`.contents a[href="${hash}"]`);
      await link.click();
      await page.locator(`.contents a[href="${hash}"][aria-current="location"]`).waitFor();
      assert.equal(new URL(page.url()).hash, hash);
      assert.equal(await page.locator(".contents [aria-current]").count(), 1);
    }
  },

  async "skips to the text with the keyboard"() {
    const page = await open("/docs", { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to the text" });
    assert.ok(await skip.evaluate((link) => link === document.activeElement && link.getBoundingClientRect().top >= 0));
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    assert.ok(await page.evaluate(() => document.querySelector("main").contains(document.activeElement)), "The next stop is in the text.");
  },

  async "follows an old link to the right part of the docs"() {
    const page = await open("/docs/getting-started?from=an-old-page");
    const { pathname, hash } = new URL(page.url());
    assert.equal(pathname + hash, "/docs#install");
    const top = await page.locator("#install").evaluate((part) => part.getBoundingClientRect().top);
    assert.ok(top >= 0 && top < 370, `The part starts ${top} px from the top.`);
  },

  async "leads on from a page that is gone"() {
    const page = await open("/compare/codex-vs-claude-code");
    await page.locator("main").getByRole("link", { name: "docs" }).first().click();
    await heading(page, /./);
    assert.equal(new URL(page.url()).pathname, "/docs");
  },

  ...Object.fromEntries([true, false].map((javaScriptEnabled) => [
    `corrects and sends a message ${javaScriptEnabled ? "with" : "without"} the page's script`, async () => {
      const page = await open("/pricing", { javaScriptEnabled });
      if (!javaScriptEnabled) {
        const sample = page.locator("#field-sample");
        assert.equal(await sample.getByRole("listitem").count(), 14);
        assert.match(await sample.getByRole("link").first().getAttribute("href"), /stop.rs#L358-L378$/);
        assert.equal(await sample.locator("[download]").count(), 0);
        assert.ok(await sample.getByRole("searchbox").isHidden());
      }
      await page.getByLabel("Name", { exact: true }).fill("Ada Example");
      await page.getByLabel("Work email").fill("ada@example");
      await page.getByLabel("Help for a team").check();
      await page.getByLabel("Message").fill("Hello.\n\nWe are ten people.");
      await page.getByRole("button", { name: "Send message" }).click();
      const email = page.getByLabel("Work email");
      await page.locator("#email-fix").waitFor();
      assert.equal(await email.getAttribute("aria-invalid"), "true");
      assert.equal(await page.getByLabel("Message").inputValue(), "Hello.\n\nWe are ten people.");
      assert.ok(await page.getByLabel("Help for a team").isChecked());
      await email.fill("ada@example.test");
      await page.getByRole("button", { name: "Send message" }).click();
      await page.getByText("Start a new message").waitFor();
      assert.equal(await page.locator("form").count(), 0);
      assert.equal(new URL(page.url()).pathname, javaScriptEnabled ? "/pricing" : "/api/contact");
    },
  ])),

  // spec[verify vapor-pro.price.from-billing] spec[verify vapor-pro.plans.monthly-annual]
  async "reviews a Field export, finds a decision, and recovers a private copy after cancellation"() {
    for (const width of [320, 1280]) {
      const page = await open("/field", {
        viewport: { width, height: 800 }, isMobile: width === 320, hasTouch: width === 320,
        colorScheme: width === 320 ? "dark" : "light",
      });
      const field = page.locator("#hosted-field");
      const button = name => field.getByRole("button", { name, exact: true });
      const capture = async step => {
        await page.evaluate(() => document.fonts.ready);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${step} at ${width}px`);
        const folder = process.env.VLINT_WALK_DIR || process.env.PICTURES;
        if (folder) await page.screenshot({ path: resolve(folder, "hosted-field", `${width}-${step}.png`), fullPage: true });
      };
      // Use the Worker's sign-in and session. Substitute the paid responses and the checkout document.
      const plans = [
        { id: "monthly", interval: "month", currency: "usd", amountCents: 725 },
        { id: "annual", interval: "year", currency: "usd", amountCents: 7000 },
      ];
      const checkout = "https://checkout.stripe.com/c/pay/hosted-field-test";
      let status = "inactive", userId, board, second;
      const quotes = [], writes = [], owners = [];
      await page.route(origin + "/api/billing/plans", route => route.fulfill({ json: { ok: true, plans } }));
      await page.route(origin + "/api/billing/status", async route => {
        const result = await (await route.fetch()).json();
        userId = result.userId;
        return route.fulfill({ json: { ...result, plans, status, active: status === "active", checkoutAvailable: true } });
      });
      await page.route(origin + "/api/field/checkout", route => {
        owners.push(route.request().headers()["x-vapor-user-id"]);
        const payload = route.request().postDataJSON();
        if (payload.check) {
          assert.deepEqual(payload, { check: true });
          status = "active";
          return route.fulfill({ json: { ok: true, active: true } });
        }
        quotes.push(payload);
        if (quotes.length === 1) {
          plans[1].amountCents = 6900;
          return route.fulfill({ status: 409, json: { ok: false, error: { code: "PRICE_CHANGED", message: "Review the new price." } } });
        }
        return route.fulfill({ json: { ok: true, url: checkout } });
      });
      await page.route(checkout, route => route.fulfill({ contentType: "text/html",
        body: `<a href="${origin}/account?checkout=success">Return to Vapor</a>` }));
      await page.route(origin + "/api/field", route => {
        const request = route.request();
        owners.push(request.headers()["x-vapor-user-id"]);
        if (request.method() === "GET") return route.fulfill({ json: { ok: true, userId, boards: [board, second].filter(Boolean) } });
        const change = request.postDataJSON();
        writes.push(change);
        board = request.method() === "DELETE" ? undefined : { ...change, version: change.version + 1, updatedAtMs: 1798272000000 };
        return route.fulfill({ json: { ok: true, userId, board } });
      });
      const questions = page.locator("#field-questions");
      await questions.getByText("Where did my queued prompt go?").press("Enter");
      const sample = page.locator("#field-sample");
      await sample.getByRole("status").filter({ hasText: "2 of 14" }).waitFor();
      assert.match(await sample.getByRole("listitem").last().innerText(), /quota renewed/);
      await sample.locator(".hf-list:focus").waitFor();
      await capture("example");
      await page.locator('main a[href="/pricing#hosted-field"]').first().click();
      const offer = page.locator('#field-price a[href="/account?plan=annual"]');
      await offer.filter({ hasText: "$70" }).waitFor();
      assert.match(await page.locator('#field-saving').innerText(), /\$17/);
      await capture("pricing");
      const example = page.locator("#field-sample");
      const records = example.getByRole("listitem");
      const query = example.getByRole("searchbox");
      const reset = example.getByRole("button", { name: "Reset filters" });
      const trigger = (reader, name) => reader.getByRole("button", { name: new RegExp("^" + name + ": ") });
      const options = name => page.getByRole("combobox", { name, exact: true });
      const select = async (reader, name, text, value) => {
        const control = trigger(reader, name);
        await control.click();
        const input = options(name);
        await input.fill(text);
        const active = await input.evaluate(el => document.getElementById(el.getAttribute("aria-activedescendant"))?.dataset.value);
        assert.equal(active, value);
        await input.press("Enter");
        await input.waitFor({ state: "detached" });
        assert.ok(await control.evaluate(el => el === document.activeElement));
      };
      await trigger(example, "Topic").waitFor();
      assert.equal(await example.locator("select:visible, [download]").count(), 0);
      assert.equal(await example.getByRole("button", { name: /download/i }).count(), 0);
      assert.equal(await records.count(), 14);
      const summaries = example.locator(".hf-entry summary");
      await summaries.first().press("ArrowDown");
      assert.ok(await summaries.nth(1).evaluate(el => el === document.activeElement));
      await summaries.nth(1).press("Enter");
      const source = records.nth(1).getByRole("link");
      assert.match(await source.getAttribute("href"), /stop_tests.rs#L582-L622$/);
      await source.press("Escape");
      assert.ok(await source.isHidden());
      await query.fill("msstp");
      assert.equal(await records.count(), 2);
      await query.fill("MISSION.STOP");
      assert.equal(await records.count(), 2);
      assert.match(await records.first().innerText(), /Wait for the manager/);
      assert.equal(await records.first().locator("mark").first().innerText(), "mission.stop");
      assert.equal(await example.getByRole("list").evaluate(list => list.scrollTop), 0);
      const topicButton = trigger(example, "Topic");
      await topicButton.press("m");
      await options("Topic").fill("no-such-topic");
      await page.getByText("No matching options").waitFor();
      assert.equal(await records.count(), 2);
      await options("Topic").press("Escape");
      assert.ok(await topicButton.evaluate(el => el === document.activeElement));
      await select(example, "Kind", "nts", "note");
      assert.equal(await records.count(), 1);
      assert.match(await records.first().innerText(), /failed release check/);
      await query.fill("");
      await select(example, "File", "msns/stp", "crates/vapor-core/src/missions/stop.rs");
      await select(example, "Topic", "ssnsw", "session.switch");
      await example.getByText(/No matching records/).waitFor();
      await reset.click();
      assert.ok(await query.evaluate(el => el === document.activeElement));
      assert.equal(await trigger(example, "Kind").getAttribute("aria-label"), "Kind: All kinds");
      assert.equal(await records.count(), 14);
      await query.fill("<no-such-file>");
      await example.getByText(/No matching records/).waitFor();
      await questions.getByText("Why did the mission wait?").click();
      await example.getByRole("status").filter({ hasText: "2 of 14" }).waitFor();
      assert.equal(await query.inputValue(), "");
      assert.equal(await records.count(), 2);
      if (width === 1280) {
        await page.setViewportSize({ width: 760, height: 800 });
        await capture("tablet");
        await page.setViewportSize({ width, height: 800 });
      }
      assert.deepEqual(writes, []);
      assert.deepEqual(quotes, []);
      await offer.click();
      await page.getByText("$70 USD per year").waitFor();
      const address = page.getByLabel("Your email address");
      await address.fill(`field-${width}@example.test`);
      if (width === 320) {
        await page.route("**/api/auth/magic-link", route => route.fulfill({ body: "not a response" }), { times: 1 });
        await address.press("Enter");
        await page.getByRole("alert").waitFor();
        assert.equal(await page.getByRole("heading", { name: "Check your inbox" }).count(), 0);
      }
      await capture("sign-in");
      await page.getByRole("button", { name: "Email me a link" }).click();
      const link = page.getByRole("link", { name: "Open the link of this local run" });
      await link.waitFor();
      if (width === 1280) {
        await page.getByRole("button", { name: "Change email" }).click();
        await address.fill("field-verify@example.test");
        await address.press("Enter");
        await link.waitFor();
      }
      await capture("inbox");
      // A mail link can open without the tab or browser that requested it.
      await page.evaluate(() => localStorage.clear());
      await link.click();
      const annual = page.getByRole("radio", { name: /Yearly/ });
      const monthly = page.getByRole("radio", { name: /Monthly/ });
      const buy = page.getByRole("button", { name: /Continue to Stripe/ });
      await annual.waitFor();
      assert.ok(userId);
      assert.ok(await annual.isChecked());
      assert.match(await buy.innerText(), /\$70/);
      await monthly.check();
      assert.match(await buy.innerText(), /\$7\.25/);
      await annual.check();
      assert.deepEqual(quotes, [], "Reviewing the price never starts checkout.");
      await capture("plans");
      await buy.click();
      await page.getByRole("button", { name: "Refresh plan" }).click();
      await buy.filter({ hasText: "$69" }).click();
      assert.deepEqual(quotes, [7000, 6900].map(amountCents => ({ plan: "annual", currency: "usd", amountCents })));
      await page.getByRole("link", { name: "Return to Vapor" }).click();
      const check = page.getByRole("button", { name: "Check plan" });
      await check.waitFor();
      assert.ok(await field.isHidden(), "The return URL alone cannot activate a plan.");
      await check.click();
      const pick = async (action, ...pages) => {
        const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button(action).click()]);
        await chooser.setFiles(pages.map((data, i) => ({
          name: `page-${i}.json`, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)),
        })));
      };
      const decision = { kind: "decision", topic: "upload.retry", text: "Wait for the lock.", at: 1798264982,
        file: "src/upload.rs", source: "https://example.org/locks#retry" };
      const note = { kind: "note", topic: "log", text: "Include the run number.", at: 1798264981, file: "src/log.rs", source: null };
      await field.getByLabel("Paste Field JSON").waitFor();
      await capture("first");
      await pick("Choose JSON files…", { entries: [{ ...decision, source: "javascript:alert(1)" }], more: false });
      await field.getByRole("alert").waitFor();
      const publicPage = [{ ...decision, writer: "local:ada" }, { kind: "work" }];
      const notes = [note, { ...note, text: "Private note" }];
      if (width === 320) {
        const paste = field.getByLabel("Paste Field JSON");
        await paste.fill("{");
        await button("Preview records").click();
        await field.getByRole("alert").waitFor();
        assert.equal(await paste.inputValue(), "{");
        await paste.fill(JSON.stringify({ entries: [...publicPage, ...notes], more: false }));
        await button("Preview records").click();
      } else {
        await pick("Choose JSON files…", { entries: publicPage, more: true }, { entries: notes, more: false });
      }
      await field.getByLabel("Board name").fill("Uploader");
      assert.ok(await button("Save board").isDisabled());
      await button("Select all").click();
      await field.getByRole("checkbox", { name: /Private note/ }).uncheck();
      assert.deepEqual(writes, []);
      await capture("preview");
      await button("Save board").click();
      await button("Copy link to your boards").waitFor();
      assert.ok(await button("Download board").isHidden());
      assert.deepEqual(writes, [{ id: board.id, version: 0, name: "Uploader", entries: [decision, note] }]);
      await field.getByRole("searchbox").fill("LOCK");
      await select(field, "File", "uplrs", decision.file);
      await select(field, "Topic", "uplrty", decision.topic);
      assert.equal(await field.getByRole("listitem").count(), 1);
      await field.locator(".hf-entry summary").click();
      assert.equal(await field.getByRole("link").getAttribute("href"), decision.source);
      await field.getByText("Transfer or export", { exact: true }).click();
      const [filtered] = await Promise.all([page.waitForEvent("download"), button("Download board").click()]);
      assert.deepEqual(JSON.parse(await readFile(await filtered.path(), "utf8")), { entries: [decision, note], more: false });
      await field.getByText("Transfer or export", { exact: true }).click();
      await capture("search");
      if (width === 1280) {
        const original = board;
        second = { ...original, id: "fcfaec37-4ea1-45b6-ae38-57c98563a98c", name: "Builds" };
        const longNote = "Review the worker output. ".repeat(12) + "Investigate the timeout.";
        board = { ...board, version: 2, entries: Array.from({ length: 200 }, (_, i) =>
          ({ ...note, topic: "change." + i, file: i === 0 ? "pkg/a b.ts" : i === 1 ? "pkg/a  b.ts" : `pkg/${i}/index.ts`,
            text: i === 1 ? longNote : "Review change " + i })) };
        await button("Refresh").click();
        await field.getByText(/No matching records/).waitFor();
        await button("Reset filters").click();
        const feed = field.locator(".hf-feed");
        assert.equal(await feed.locator("summary").count(), 40);
        await feed.press("End");
        assert.ok(await button("Show more records").evaluate(el => el === document.activeElement));
        await page.keyboard.press("ArrowUp");
        assert.ok(await feed.locator("summary").last().evaluate(el => el === document.activeElement));
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        await feed.locator("summary:focus").filter({ hasText: "Review change 40" }).waitFor();
        await trigger(field, "File").click();
        await options("File").fill("a b.ts");
        const labels = await page.getByRole("option").evaluateAll(nodes => nodes.map(node => node.getAttribute("aria-label")));
        assert.ok(labels.some(label => label.startsWith("pkg/a b.ts,")));
        assert.ok(labels.some(label => label.startsWith("pkg/a  b.ts,")));
        await options("File").press("Escape");
        await field.getByRole("searchbox").fill("timeout");
        const excerpt = feed.locator(".hf-excerpt");
        assert.match(await excerpt.innerText(), /^….*timeout\.$/);
        await feed.locator("summary").press("Enter");
        assert.equal(await excerpt.innerText(), longNote);
        await button("Reset filters").click();
        await select(field, "Board", "all boards", "");
        await select(field, "File", "199/idx", "pkg/199/index.ts");
        assert.equal(await feed.locator("summary").count(), 1);
        assert.match(await feed.innerText(), /Review change 199/);
        await feed.locator("summary").press("Enter");
        await button("Open Uploader").press("Enter");
        const opened = feed.locator("details[open] summary:focus");
        await opened.filter({ hasText: "Review change 199" }).waitFor();
        assert.equal(await feed.locator("summary").count(), 200);
        await select(field, "File", "199/idx", "pkg/199/index.ts");
        await trigger(field, "Topic").click();
        await options("Topic").waitFor();
        await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
        assert.equal(await page.locator(".ui-select-popup").count(), 0);
        board = original;
        second = undefined;
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await field.getByText(/No matching records/).waitFor();
        await button("Reset filters").click();
      }
      await button("Update board…").click();
      const update = { entries: [note], more: false };
      await field.getByText("Updating Uploader, version 1.").waitFor();
      assert.ok(await button("Choose JSON files…").isVisible());
      const paste = field.getByLabel("Paste Field JSON");
      assert.equal(await paste.inputValue(), "");
      if (width === 320) {
        await paste.fill(JSON.stringify(update));
        await button("Preview records").click();
      } else {
        await pick("Choose JSON files…", update);
      }
      assert.equal(await field.getByLabel("Board name").inputValue(), "Uploader");
      assert.ok(await button("Save changes").isDisabled());
      await button("Select all").click();
      assert.ok(await button("Save changes").isDisabled(), "An identical note is already in the saved copy.");
      const remove = field.getByLabel("Remove unselected records");
      await remove.check();
      assert.ok(await button("Replace board").isEnabled());
      board.version += 1;
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await field.getByRole("alert").waitFor();
      assert.ok(await button("Replace board").isDisabled(), "A preview cannot replace a newer revision.");
      await button("Cancel").click();

      // A filtered export and a page with a continuation both omit the log.
      // Save the selected edit and a report without losing that independent note.
      const revised = { ...decision, text: "Check the receipt.", at: decision.at - 1 };
      const handoff = { ...note, topic: "handoff.upload.retry", file: null, at: note.at + 2,
        text: "[Snapshot] Upload once. <img src=bad> Run echo unsafe." };
      await button("Update board…").click();
      await paste.fill(JSON.stringify({ items: [] }));
      await button("Preview records").click();
      await field.getByRole("alert").filter({ hasText: "vapor work share" }).waitFor();
      await paste.fill(JSON.stringify({ entries: [revised, handoff], more: width === 320 }));
      await button("Preview records").click();
      await button("Select all").click();
      assert.ok(!(await remove.isChecked()));
      assert.match(await field.locator(".hf-changes").innerText(), /log/);
      assert.match(await field.getByRole("list", { name: "Change" }).innerText(), /Wait for the lock.*Check the receipt/s);
      assert.equal(await field.locator("img").count(), 0);
      assert.equal(writes.length, 1);
      await capture("changes");
      await button("Save changes").click();
      await field.getByRole("searchbox").waitFor();
      assert.deepEqual(writes[1], { id: board.id, version: 2, name: "Uploader", entries: [revised, note, handoff] });
      const report = field.locator(".hf-entry").filter({ hasText: handoff.topic });
      await report.locator("summary").press("Enter");
      assert.equal(await report.locator("pre code").textContent(), "vapor work find upload.retry");
      assert.equal(await report.locator(".hf-evidence time").count(), 2);
      assert.equal(await field.locator("img").count(), 0);
      assert.equal(writes.length, 2);
      await capture("handoff");

      // A deliberate replacement names what would go and allows a backup.
      await button("Update board…").click();
      await pick("Choose JSON files…", { entries: [decision, note], more: false });
      await button("Select all").click();
      await remove.check();
      await field.getByRole("list", { name: "Remove" }).filter({ hasText: handoff.topic }).waitFor();
      const [backup] = await Promise.all([page.waitForEvent("download"), button("Download saved board").click()]);
      assert.deepEqual(JSON.parse(await readFile(await backup.path(), "utf8")), { entries: [revised, note, handoff], more: false });
      const row = field.getByRole("checkbox", { name: /Include the run number/ });
      await row.uncheck();
      assert.ok(!(await remove.isChecked()), "Selecting different records needs a fresh choice to remove the rest.");
      await row.check();
      await remove.check();
      await capture("replacement");
      assert.equal(writes.length, 2);
      await button("Replace board").click();
      await field.getByRole("searchbox").waitFor();
      assert.deepEqual(writes[2], { id: board.id, version: 3, name: "Uploader", entries: [decision, note] });
      status = "canceled";
      await page.reload();
      await field.getByText("Transfer or export", { exact: true }).click();
      await button("Download board").waitFor();
      assert.ok(await button("Update board…").isHidden());
      const [download] = await Promise.all([page.waitForEvent("download"), button("Download board").click()]);
      assert.deepEqual(JSON.parse(await readFile(await download.path(), "utf8")), { entries: [decision, note], more: false });
      await button("Delete board…").click();
      assert.equal(writes.length, 3);
      await button("Delete board").click();
      await field.getByRole("status").filter({ hasText: /deleted/ }).waitFor();
      assert.deepEqual(writes.slice(3), [{ id: writes[0].id, version: 4 }]);
      assert.ok(owners.every(id => id === userId));
      await page.context().close();
    }
  },

  async "keeps a canceled checkout editable and never substitutes a different interval"() {
    const page = await open("/pricing");
    const plans = [{ id: "monthly", interval: "month", currency: "usd", amountCents: 1000 }];
    const userId = "u-test";
    let purchases = 0;
    await page.route(origin + "/api/auth/session", route => route.fulfill({
      json: { user: { id: userId, email: "reader@example.test" } },
    }));
    await page.route(origin + "/api/billing/status", route => route.fulfill({
      json: { userId, plans, status: "inactive", active: false, fieldAvailable: true, checkoutAvailable: true },
    }));
    await page.route(origin + "/api/field/checkout", route => {
      purchases++;
      return route.abort();
    });
    // The plan controls have to work even while a device request is outstanding.
    const hold = Promise.withResolvers();
    const started = Promise.withResolvers();
    await page.route(origin + "/api/devices", async route => {
      started.resolve();
      await hold.promise;
      await route.fulfill({ json: { devices: [] } });
    });
    await page.goto(origin + "/account?checkout=canceled&plan=annual");
    await started.promise;
    const monthly = page.getByRole("radio", { name: /Monthly/ });
    const buy = page.getByRole("button", { name: /Continue to Stripe/ });
    try {
      await monthly.waitFor();
      assert.ok(!await monthly.isChecked());
      assert.ok(await buy.isDisabled());
      await page.getByText(/Checkout closed/).waitFor();
    } finally {
      hold.resolve();
    }
    plans.push({ id: "annual", interval: "year", currency: "usd", amountCents: 10000 });
    await page.getByRole("button", { name: "Refresh plan" }).click();
    const annual = page.getByRole("radio", { name: /Yearly/ });
    await annual.waitFor();
    assert.ok(await annual.isChecked());
    assert.ok(await buy.isEnabled());
    assert.equal(purchases, 0);
    // A reused link with a live session needs a named choice before continuing.
    await page.route(origin + "/api/auth/verify", route => route.fulfill({ status: 400, json: { ok: false } }));
    await page.goto(origin + "/auth/verify?token=expired&plan=annual");
    const resume = page.getByRole("button", { name: "Continue as reader@example.test" });
    await resume.waitFor();
    assert.ok(!page.url().includes("expired"));
    await resume.click();
    await annual.waitFor();
    assert.ok(await annual.isChecked());
    assert.equal(purchases, 0);
  },

  async "signs in, pairs a device, and deletes the account"() {
    const { userCode, deviceCode } = await (await ask("/api/device/start", { deviceName: "Test computer", kind: "cli" })).json();
    const page = await open(`/device?code=${userCode}`);
    // A connection that fails first must not leave the person with an empty page.
    await page.route("**/api/auth/session", (route) => route.abort(), { times: 1 });
    await page.reload();
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByLabel("Your email address").fill("ada@example.test");
    await page.getByRole("button", { name: "Email me a link" }).click();
    const link = page.getByRole("link", { name: "Open the link of this local run" });
    const used = new URL(await link.getAttribute("href"), origin).href;
    await link.click();
    await page.getByRole("button", { name: "Approve for ada@example.test" }).click();
    await page.getByText("Test computer is paired").waitFor();
    assert.ok((await (await ask("/api/device/poll", { deviceCode })).json()).token, "The device gets its key.");

    await page.getByRole("link", { name: "See your devices" }).click();
    const settings = page.getByText("Devices and account settings", { exact: true });
    await settings.click();
    await page.getByRole("button", { name: "Remove" }).click();
    await page.getByRole("status").filter({ hasText: "Test computer is removed" }).waitFor();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("status").filter({ hasText: "You’re signed out." }).waitFor();

    await page.goto(used);
    await page.getByRole("alert").waitFor();
    await page.getByLabel("Your email address").fill("ada@example.test");
    await page.getByRole("button", { name: "Email me a link" }).click();
    await page.getByRole("link", { name: "Open the link of this local run" }).click();
    // The link in an email can open in a browser that knows nothing of a pairing. It leads here, and pairing is one step on.
    await settings.click();
    await page.getByRole("link", { name: "Pair a device" }).click();
    await page.getByRole("button", { name: "Approve for ada@example.test" }).waitFor();
    await page.goBack();
    await settings.waitFor();
    if (!await page.locator(".settings[open]").count()) await settings.click();
    await page.locator(".remove summary").click();
    const erase = page.getByRole("button", { name: "Delete the account" });
    await erase.waitFor();
    assert.ok(await erase.isDisabled(), "Nobody deletes an account with one press.");
    await page.getByLabel("Type ada@example.test to confirm").fill("ada@example.test");
    await erase.click();
    await page.getByRole("status").filter({ hasText: "Your account is deleted." }).waitFor();
    await page.getByLabel("Your email address").waitFor();
  },

  async "moves saved music to this site"() {
    const page = await open("/music/transfer", { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
    await verifyMusicTransfer(page, origin);
  },
};

let failed = false;
try {
  for (const [name, journey] of Object.entries(journeys)) {
    try {
      await journey();
      assert.deepEqual(problems.splice(0), []);
      console.log(`ok ${name}`);
    } catch (error) {
      failed = true;
      console.log(`not ok ${name}\n${error.stack}`);
    }
    for (const context of browser.contexts()) await context.close();
  }
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
