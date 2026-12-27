// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// What a person does on the site, on a phone, in a real browser and against the real Worker.
// Run: npm run build && node scripts/serve-built-site.mjs -- node scripts/site-journey.mjs
import assert from "node:assert/strict";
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
    for (const path of ["/docs", "/docs/vapor-browser", "/docs/field", "/docs/trail", "/docs/grid"]) {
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
    await site.locator("summary").click();
    await site.getByRole("link", { name: /^Vapor Browser/ }).click();
    assert.equal(new URL(page.url()).pathname, "/browser");
    const download = page.getByRole("link", { name: "Download for Mac" });
    await download.click({ trial: true });
    assert.match(await download.getAttribute("href"), /-macos\.zip$/);
    await page.getByRole("button", { name: "Copy sample request" }).click();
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
  async "moves the Mac tour between a window and the menu bar without changing the task"() {
    const page = await open("/#prompt", {
      viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, reducedMotion: "no-preference",
    });
    const windowView = page.getByRole("radio", { name: "Window" });
    const menu = page.getByRole("radio", { name: "Menu bar" });
    const stage = page.locator(".step:visible");
    await stage.locator(".screen:not(.small)").waitFor();
    const draft = "Fix the flaky upload test";
    assert.ok((await stage.locator(".screen:visible").textContent()).includes(draft));
    await windowView.press("ArrowRight");
    assert.ok(await menu.isChecked());
    assert.ok(await stage.locator(".system").isVisible());
    assert.ok((await stage.locator(".small:visible").textContent()).includes(draft));
    await page.locator('.tour [href="#request"]').click();
    await stage.getByText("Needs you · 4", { exact: true }).waitFor();
    assert.equal(await stage.getAttribute("id"), "request");
    // CSS switches the visible step before the hashchange handler updates the links.
    await page.locator('.tour a[href="#request"][aria-current="location"]').waitFor();
    assert.equal(await page.locator(".tour a[aria-current]").count(), 1);
    assert.equal(await stage.locator(".system b").textContent(), "4");
    assert.ok((await stage.locator(".small:visible").textContent()).includes("Allow once"));
    await windowView.press("Space");
    assert.ok((await stage.locator(".screen:visible").textContent()).includes("Allow once"));
    assert.ok(await stage.locator(".system").isHidden());
    assert.equal(new URL(page.url()).hash, "#request");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await stage.getAttribute("id"), "request");
    await page.locator(".views label").last().click();
    assert.ok(await page.locator("#request .system").isVisible());
    const plain = await open("/#request", { javaScriptEnabled: false });
    await plain.locator(".views label").last().click();
    assert.ok(await plain.locator("#request .system").isVisible());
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
    for (const hash of ["#mac-app", "#back", "#gone"]) {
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
    await page.getByRole("link", { name: "Pair a device" }).click();
    await page.getByRole("button", { name: "Approve for ada@example.test" }).waitFor();
    await page.goBack();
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
