// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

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

  // spec[verify ui.design.site-and-app]
  async "filters releases and reopens the same Browser note without scripts"() {
    const page = await open("/changelog", { javaScriptEnabled: false });
    const filter = name => page.getByRole("radio", { name, exact: true }).check();
    const path = "/changelog/browser-profile-sign-in";
    const note = page.locator(`.change:has(a[href="${path}"])`);
    await filter("Browser");
    await note.locator("summary").press("Enter");
    assert.ok(await note.locator(".explanation").isVisible());
    assert.equal(await note.locator("img").count(), 0);
    const font = selector => note.locator(selector).evaluate(el => getComputedStyle(el).fontFamily.split(",")[0]);
    assert.equal(await font(".badge"), "Mono");
    assert.equal(await font(".lead"), "Sans");
    await filter("Mac");
    assert.ok(await note.isHidden());
    assert.equal(await page.locator(".day:visible:not(:has(.change:visible))").count(), 0);
    await filter("Browser");
    assert.ok(await note.locator(".explanation").isVisible());
    await note.locator('a[href^="/changelog/"]').click();
    await page.locator(".release h1").waitFor();
    assert.equal(new URL(page.url()).pathname, path);
    const capture = page.locator(".release .capture.handoff");
    await capture.locator("img").scrollIntoViewIfNeeded();
    await capture.locator("img").evaluate(img => img.decode());
    const box = await capture.boundingBox();
    assert.ok(box.width > box.height && box.width <= 432);
    await page.setViewportSize({ width: 820, height: 390 });
    await page.locator(".back").click();
    await filter("All products");
    await note.locator("summary").click();
    await note.locator("summary").press("Space");
    assert.ok(await note.locator(".explanation").isHidden());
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

  async "fits a shared Grok badge in a narrow window and keeps its full size for embedding"() {
    const path = "/api/trail/badge.svg?h=claude,codex,agy,grok";
    const page = await open(path, { viewport: { width: 320, height: 640 }, isMobile: false, hasTouch: false });
    const badge = page.getByRole("img", { name: /Grok Build/ });
    const clients = badge.locator("text").filter({ hasText: "Grok Build" });
    const note = badge.locator("text").filter({ hasText: "No prompts sent" });
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 640 });
      const box = await badge.boundingBox();
      const names = await clients.boundingBox();
      const privacy = await note.boundingBox();
      assert.equal(box.width, Math.min(width, 520));
      assert.ok(names.x + names.width < privacy.x);
      assert.ok(privacy.x + privacy.width <= box.x + box.width);
    }
    await page.goto(origin + "/trail");
    const intrinsic = await page.evaluate(async path => {
      const image = new Image();
      image.src = path;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, path);
    assert.deepEqual(intrinsic, [520, 148]);
  },

  async "reads through the last action in each manual"() {
    // These sections can be below the full-page screenshot limit.
    for (const path of ["/docs", "/docs/mac-app", "/field", "/trail", "/grid", "/docs/vapor-browser", "/docs/field", "/docs/trail", "/docs/grid", "/docs/git-worktrees-for-coding-agents"]) {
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
        const alternate = await page.locator('link[rel="alternate"][type="text/markdown"]').getAttribute("href");
        assert.equal(alternate, path + ".md");
        const requests = (await page.requests()).map(request => new URL(request.url()).pathname);
        assert.ok(requests.includes(path), path);
        assert.ok(!requests.includes(alternate), `${path} also fetched ${alternate}`);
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
      ["default model", "model-defaults"], ["Home starts with", "model-defaults"],
      ["[defaults]", "model-defaults"], ["preferred_model", "agents"], ["available_model", "agents"],
      ["vapor settings model-quality", "automatic"],
      ["API key", "connections"], ["vapor connections here", "connections"],
      ["vapor connections default", "connection-defaults"], ["vapor connections forget", "connection-defaults"],
      ["vapor codex --subscription", "connection-defaults"], ["/etc/vapor/connections.json", "team-connections"],
      ["vapor codex --connection dev", "team-connections"],
      ["vapor connections bind", "connection-folders"], ["vapor connections here --json", "agents"],
      ["usage limit", "limits"], ["vapor msg", "agents"], ["--until-done", "mission-stop"],
      ["vapor monitor add", "monitors"], ["vapor mission create", "mission-wake"],
      ["--judge", "mission-wake"], ["--notify-only", "mission-wake"], ["--for", "mission-stop"],
      ["--maintain", "mission-stop"], ["--wait", "mission-watches"], ["--watch", "mission-watches"],
    ]) {
      await input.fill(term);
      assert.equal(await page.locator("#sections a").first().getAttribute("href"), "#" + id, term);
      await input.press("Enter");
      await page.waitForURL(origin + "/docs#" + id);
      assert.equal(await input.inputValue(), "");
      assert.ok(await page.locator(".chapters #" + id).evaluate(el => el.getBoundingClientRect().top < innerHeight));
    }
  },

  async "opens the session instructions from an old layout link with or without scripts"() {
    for (const width of [320, 1280]) {
      for (const javaScriptEnabled of [false, true]) {
        const page = await open("/docs/session-layout#width", {
          javaScriptEnabled, viewport: { width, height: 740 }, isMobile: width === 320, hasTouch: width === 320,
        });
        await page.waitForURL(origin + "/docs#sessions");
        await page.evaluate(() => document.fonts.ready);
        await page.locator(".chapters #sessions").waitFor();
        assert.ok(await page.locator(".chapters #sessions").evaluate(el => {
          const { top, bottom } = el.getBoundingClientRect();
          return top >= 0 && bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth;
        }));
        await page.context().close();
      }
    }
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
        await page.goto(origin + "/field");
        const sample = page.locator("#field-sample");
        assert.equal(await sample.getByRole("listitem").count(), 14);
        assert.match(await sample.getByRole("link").first().getAttribute("href"), /stop.rs#L358-L378$/);
        assert.equal(await sample.locator("[download]").count(), 0);
        assert.ok(await sample.getByRole("searchbox").isHidden());
        await page.goto(origin + "/pricing");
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

  // spec[verify identity.free.no-sales] spec[verify field.boards.local]
  async "searches the sample offline and recovers a previous board without starting checkout"() {
    for (const width of [320, 1280]) {
      const page = await open("/field", {
        viewport: { width, height: 800 }, isMobile: width === 320, hasTouch: width === 320,
        colorScheme: width === 320 ? "dark" : "light",
      });
      const capture = async step => {
        await page.evaluate(() => document.fonts.ready);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${step} at ${width}px`);
        const folder = process.env.VLINT_WALK_DIR || process.env.PICTURES;
        if (folder) await page.screenshot({ path: resolve(folder, "field", `${width}-${step}.png`), fullPage: true });
      };
      const questions = page.locator("#field-questions");
      await questions.getByText("Where did my queued prompt go?").press("Enter");
      const sample = page.locator("#field-sample");
      await sample.getByRole("status").filter({ hasText: "2 of 14" }).waitFor();
      assert.match(await sample.getByRole("listitem").last().innerText(), /quota renewed/);
      await sample.locator(".hf-list:focus").waitFor();
      await capture("example");
      await page.reload();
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
      await page.goto(origin + "/pricing#hosted-field");
      await heading(page, "Vapor is free to use");
      assert.equal(await page.locator('#field-price, #hosted-field, a[href*="plan="]').count(), 0);
      await capture("costs");

      const user = { id: "u1", email: "reader@example.test" };
      const board = {
        id: "a48abb19-2eb2-4cd4-8b4f-fd0278516501", name: "Uploads", version: 2, updatedAtMs: 12,
        entries: [{ kind: "note", at: 10, topic: "retry", text: "Wait.", file: null, source: null }],
      };
      const calls = [];
      let signedIn = false;
      await page.route(origin + "/api/auth/session", route => route.fulfill({ json: { user: signedIn ? user : null } }));
      await page.route(origin + "/api/devices", route => route.fulfill({ json: { devices: [] } }));
      await page.route(origin + "/api/iphone-beta", route => route.fulfill({ json: { userId: user.id, requestedAtMs: null } }));
      await page.route(origin + "/api/billing/status", route => route.fulfill({
        json: { userId: user.id, hasCustomer: false, hasArchive: true },
      }));
      await page.route("**/api/*/checkout", route => {
        calls.push("checkout");
        return route.abort();
      });
      await page.route(origin + "/api/field", route => {
        const request = route.request();
        calls.push(request.method());
        assert.equal(request.headers()["x-vapor-user-id"], user.id);
        if (calls.length === 1) return route.abort();
        if (request.method() === "GET") return route.fulfill({ json: { ok: true, userId: user.id, boards: [board] } });
        assert.equal(request.method(), "DELETE");
        assert.deepEqual(request.postDataJSON(), { id: board.id, version: board.version });
        return route.fulfill({ json: { ok: true, userId: user.id } });
      });
      await page.goto(origin + "/account?plan=annual&checkout=success");
      await page.getByLabel("Your email address").waitFor();
      assert.doesNotMatch(await page.locator("main").innerText(), /checkout|annual|monthly|subscribe/i);
      signedIn = true;
      await page.reload();
      const button = name => page.getByRole("button", { name, exact: true });
      await button("Recover Field boards").waitFor();
      assert.deepEqual(calls, []);
      await button("Recover Field boards").click();
      await button("Refresh boards").click();
      await button("Download board").waitFor();
      // The previous owner’s data must disappear synchronously, even on a slow refresh.
      const hold = Promise.withResolvers();
      await page.route(origin + "/api/auth/session", async route => {
        await hold.promise;
        return route.fulfill({ json: { user: null } });
      }, { times: 1 });
      const checking = page.waitForRequest(origin + "/api/auth/session");
      const hidden = await page.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
        const concealed = !document.querySelector(".archive-row");
        window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
        return concealed;
      });
      try {
        await checking;
        assert.ok(hidden, "The archive is removed before a page enters history");
        assert.equal(await button("Download board").count(), 0);
        assert.equal(await page.getByText(board.name, { exact: true }).count(), 0);
      } finally {
        hold.resolve();
      }
      await page.getByLabel("Your email address").waitFor();
      await page.reload();
      await button("Recover Field boards").click();
      await button("Download board").waitFor();
      await capture("recover");
      const downloaded = page.waitForEvent("download");
      await button("Download board").click();
      assert.deepEqual(JSON.parse(await readFile(await (await downloaded).path(), "utf8")), { entries: board.entries, more: false });
      await button("Delete board…").click();
      await button("Cancel").click();
      assert.deepEqual(calls, ["GET", "GET", "GET", "GET"]);
      await button("Delete board…").click();
      await capture("confirm");
      await button("Delete board").click();
      await page.getByText("No saved boards.").waitFor();
      assert.deepEqual(calls, ["GET", "GET", "GET", "GET", "DELETE"]);
      await page.context().close();
    }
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
