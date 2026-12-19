// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run against a fresh loopback build. The clipboard is always synthetic.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "playwright-core";

const base = new URL(process.env.VAPOR_URL ?? "http://127.0.0.1:4173");
const live = base.origin === "https://vapor.town";
assert.ok(live || base.hostname === "127.0.0.1" || base.hostname === "localhost");
const target = new URL("/world", base).href;
const out = process.env.OUT_DIR;
if (out) await mkdir(out, { recursive: true });
const kit = process.argv.includes("--webkit");
const browser = kit
  ? await webkit.launch({ executablePath: process.env.WK })
  : await chromium.launch({ executablePath: process.env.CHROME, args: ["--enable-unsafe-swiftshader"] });
const errors = [];
const downloads = new WeakMap();
const phone = { width: 320, height: 568 };
const wide = { width: 1280, height: 800 };
async function fresh(viewport, options = {}) {
  const ctx = await browser.newContext({
    viewport,
    reducedMotion: "reduce",
    hasTouch: viewport.width < 600,
    ...options,
  });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text) {
          if (window.rejectClipboard) throw Error("Test clipboard unavailable");
          window.poseLink = text;
        },
      },
    });
  });
  // Production can inject the Cloudflare Web Analytics script after the build.
  // Keep the walkthrough independent of it and reject every POST, including RUM.
  const beacon = (u) =>
    live &&
    u.origin === "https://static.cloudflareinsights.com" &&
    /^\/beacon\.min\.js(?:\/v[0-9a-f]+)?$/.test(u.pathname) &&
    !u.search;
  if (live) await ctx.route(beacon, (route) => route.abort("blockedbyclient"));
  const page = await ctx.newPage();
  const files = [];
  downloads.set(page, files);
  page.setDefaultTimeout(45000);
  page.on("pageerror", (e) => errors.push(e.message));
  ctx.on("request", (req) => {
    const u = new URL(req.url());
    if (u.pathname.endsWith(".bin") || u.pathname.includes("/poster-")) files.push(u.pathname);
    if (beacon(u) && req.method() === "GET" && req.resourceType() === "script") return;
    if (
      !["blob:", "data:"].includes(u.protocol) &&
      (u.origin !== base.origin ||
        u.pathname.startsWith("/api/") ||
        u.pathname.endsWith(".glb") ||
        req.method() !== "GET")
    )
      errors.push(req.method() + " " + u.pathname);
  });
  return page;
}
async function settled(page) {
  await page.waitForFunction(
    () =>
      document.body.classList.contains("ready") &&
      document.getElementById("poster").hidden &&
      document.getElementById("scene").getAttribute("aria-busy") === "false" &&
      !document.getElementById("share").disabled,
  );
}
async function capture(page, name, fullPage = false) {
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + " exceeds the viewport",
  );
  if (out) await page.screenshot({ path: join(out, name + ".png"), fullPage });
}
async function range(page, id, ...values) {
  await page.locator("#" + id).evaluate((el, nums) => {
    for (const n of nums) {
      el.value = String(n);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, values);
}
async function readings(page) {
  await page.click("#readings");
  const stats = await page
    .locator("#stats")
    .evaluate((el) =>
      Object.fromEntries(
        Array.from(el.querySelectorAll("dt"), (k) => [k.textContent, k.nextElementSibling.textContent]),
      ),
    );
  await page.keyboard.press("Escape");
  await settled(page);
  return stats;
}

try {
  const page = await fresh(wide);
  const res = await page.goto(target);
  assert.equal(res.status(), 200);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex");
  await settled(page);
  assert.equal(await page.getAttribute("#play", "aria-label"), "Play");
  assert.ok(downloads.get(page).some((p) => p.includes("/mira-")));
  assert.ok(!downloads.get(page).some((p) => p.includes("/athlete-")));
  const stats = await readings(page);
  console.log(browser.version(), stats);
  assert.equal(stats.Cubes, "62,681");
  assert.equal(stats["Mesh triangles"], "42,521");
  assert.equal(stats["Smallest pitch"], "1.76 mm");
  await capture(page, "body");
  await page.click("#about");
  await page.click('[data-moment="1"]');
  await settled(page);
  assert.equal(await page.inputValue("#time"), "196");
  await range(page, "time", 18);
  await settled(page);
  // Change the selection twice in a single task, before the worker can
  // answer. Its active grid must match the accepted level on both paths.
  const cpu = () => page.evaluate(() => document.getElementById("software")?.toDataURL());
  const original = await cpu();
  await range(page, "detail", 6, 8);
  await settled(page);
  assert.equal((await cpu()) === original, true, "Stale CPU grid");
  await range(page, "detail", 7, 10, 6, 9);
  await range(page, "wind", 5, 83, 59);
  await settled(page);
  assert.equal((await readings(page)).Cubes, "209,433");
  await page.click('[data-focus="1"]');
  await page.click('[data-level="12"]');
  await range(page, "time", 22);
  await settled(page);
  assert.equal((await readings(page)).Cubes, "574,755");
  await capture(page, "portrait");
  await page.click('[data-view="1"]');
  await page.focus("#handle");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.getAttribute("#handle", "aria-valuenow"), "49");
  await range(page, "time", 62);
  await settled(page);
  await capture(page, "blink");
  await page.click('[data-dye="2"]');
  await page.click("#light");
  await page.focus("#scene");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Equal");
  await page.click("#next");
  await settled(page);
  assert.equal(await page.inputValue("#time"), "63");
  await page.evaluate(() => history.replaceState(null, "", "?source=test"));
  await page.click("#share");
  const link = await page.evaluate(() => window.poseLink);
  assert.equal(new URL(link).search, "");
  assert.equal(new URL(link).hash, "#m1.12.1.1.2.1.0.1.59.49.110.-280.27.63");
  await page.reload();
  await settled(page);
  assert.equal(await page.getAttribute("#play", "aria-label"), "Play");
  assert.equal(await page.inputValue("#time"), "63");
  assert.equal(await page.getAttribute("#handle", "aria-valuenow"), "49");
  await page.evaluate(() => {
    window.rejectClipboard = true;
  });
  await page.click("#share");
  await page.waitForSelector("#manual[open]");
  assert.equal(await page.inputValue("#link"), link);
  await page.keyboard.press("Escape");
  await page.click('[data-view="0"]');
  assert.match(await page.textContent("#count"), /42,521 triangles/);
  await page.click('[data-view="2"]');
  await page.click('[data-focus="2"]');
  await page.click("#bones");
  await range(page, "time", 228);
  await settled(page);
  await capture(page, "landing");
  const landing = await readings(page);
  assert.ok(parseFloat(landing["Calf shift"]) > 0);
  await page.click("#secondary");
  await settled(page);
  assert.equal((await readings(page))["Calf shift"], "0.00 mm");
  await page.click('[data-action="2"]');
  await page.click("#speed");
  await page.click("#play");
  await page.waitForFunction(() => Number(document.getElementById("time").value) > 3);
  await page.click("#play");
  await page.click("#expand");
  assert.equal(await page.isVisible("aside"), false);
  await page.keyboard.press("Escape");
  assert.ok(await page.isVisible("aside"));
  await page.context().close();

  const touch = await fresh(phone);
  await touch.goto(target + "#m1.invalid");
  await settled(touch);
  assert.equal(await touch.inputValue("#detail"), "8");
  await touch.evaluate(() => {
    location.hash = "";
  });
  await touch.waitForSelector("#message", { state: "hidden" });
  await capture(touch, "phone", true);
  await touch.tap("#about");
  await touch.tap('[data-moment="1"]');
  await settled(touch);
  await capture(touch, "phone-jump");
  await range(touch, "time", 18);
  await touch.tap('[data-focus="1"]');
  await range(touch, "detail", 12);
  await settled(touch);
  await capture(touch, "phone-face", true);
  await touch.tap("#about");
  await capture(touch, "measurements");
  await touch.locator("#notes").getByRole("button", { name: "Close" }).tap();
  await touch.setViewportSize({ width: 812, height: 375 });
  await touch.click('[data-focus="2"]');
  await touch.click("#bones");
  await range(touch, "time", 228);
  await settled(touch);
  await capture(touch, "landscape");
  for (const [width, height] of [
    [600, 580],
    [640, 590],
    [568, 320],
    [560, 320],
    [480, 307],
    [741, 570],
  ]) {
    await touch.setViewportSize({ width, height });
    await touch.evaluate(() => window.scrollTo(0, 0));
    await settled(touch);
    const bounds = await touch.evaluate(() => {
      const stage = document.getElementById("stage").getBoundingClientRect();
      const fits = [...document.querySelectorAll(".transport > *, header > *")].every((el) => {
        const r = el.getBoundingClientRect();
        return r.left >= stage.left && r.right <= stage.right && r.top >= stage.top && r.bottom <= stage.bottom;
      });
      const panel = document.querySelector("aside").getBoundingClientRect();
      return { fits, accessible: innerHeight - panel.top >= 88 };
    });
    await capture(touch, "layout-" + width);
    assert.deepEqual(bounds, { fits: true, accessible: true }, width + "px");
  }
  await touch.context().close();

  const scan = await fresh(wide);
  await scan.goto(new URL("/world/?model=scan&source=test", base).href);
  await settled(scan);
  assert.equal(await scan.textContent("h1"), "3D scan");
  assert.equal(await scan.isVisible("#secondary"), false);
  assert.equal(await scan.isVisible("#load"), false);
  assert.deepEqual(
    downloads.get(scan).map((p) => p.split("/").pop().split("-")[0]),
    ["athlete"],
  );
  const standing = await readings(scan);
  console.log("Scan", standing);
  assert.equal(standing["Hip drop"], "0.0 mm");
  assert.equal(standing.Cubes, "45,656");
  assert.equal(standing["Mesh triangles"], "41,999");
  assert.equal(standing["Calf shift"], undefined);
  await capture(scan, "scan-body");
  await scan.click("#about");
  assert.ok(
    await scan
      .locator("#notes")
      .getByText(/HSR0081-Body-074/)
      .isVisible(),
  );
  await capture(scan, "scan-notes");
  await scan.click('[data-moment="0"]');
  await settled(scan);
  assert.equal((await readings(scan)).Cubes, "308,692");
  assert.ok(await scan.isVisible("#divider"));
  await capture(scan, "scan-portrait");
  await scan.click("#about");
  await scan.click('[data-moment="1"]');
  await settled(scan);
  assert.equal((await readings(scan))["Hip drop"], "123.0 mm");
  await scan.click("#about");
  await scan.click('[data-moment="2"]');
  await settled(scan);
  assert.equal(await scan.textContent("#shift"), "7.3 mm");
  assert.ok(await scan.isVisible("#rig"));
  await capture(scan, "scan-calf");
  await scan.click("#share");
  const calf = new URL(await scan.evaluate(() => window.poseLink));
  assert.equal(calf.search, "?model=scan");
  assert.equal(calf.hash, "#m1.9.2.0.2.1.1.0.100.0.152.-1190.80.250");
  await scan.reload();
  await settled(scan);
  assert.equal(await scan.textContent("#shift"), "7.3 mm");
  await range(scan, "wind", 15, 100, 0);
  await settled(scan);
  assert.equal(await scan.textContent("#shift"), "12.8 mm");
  await scan.click('[data-load="1"]');
  await settled(scan);
  assert.equal(await scan.textContent("#shift"), "6.4 mm");
  await scan.click("#next");
  await scan.click('[data-load="0"]');
  await settled(scan);
  assert.equal(await scan.textContent("#shift"), "0.0 mm");
  await scan.click('[data-load="2"]');
  await settled(scan);
  assert.equal(await scan.inputValue("#time"), "251");
  await range(scan, "wind", 100);
  await scan.click('[data-action="2"]');
  await range(scan, "time", 80);
  await settled(scan);
  assert.equal((await readings(scan))["Hip drop"], "123.0 mm");
  await scan.click("#play");
  await scan.waitForFunction(() => Number(document.getElementById("time").value) > 90);
  await scan.click("#play");
  await Promise.all([scan.waitForURL(new URL("/world/", base).href), scan.click("#other")]);
  await settled(scan);
  assert.equal(await scan.textContent("h1"), "Mira");
  assert.equal(new URL(scan.url()).search, "");
  await scan.context().close();

  const narrow = await fresh(phone);
  await narrow.goto(target);
  await settled(narrow);
  await Promise.all([narrow.waitForURL(new URL("/world/?model=scan", base).href), narrow.tap("#other")]);
  await settled(narrow);
  assert.equal(await narrow.textContent("h1"), "3D scan");
  await capture(narrow, "scan-phone", true);
  await narrow.tap('[data-focus="1"]');
  await settled(narrow);
  assert.equal(await narrow.inputValue("#detail"), "11");
  await capture(narrow, "scan-phone-face", true);
  await narrow.tap('[data-focus="2"]');
  await narrow.tap('[data-load="2"]');
  await settled(narrow);
  assert.equal(await narrow.textContent("#shift"), "7.3 mm");
  await capture(narrow, "scan-phone-load", true);
  await narrow.setViewportSize({ width: 560, height: 320 });
  await capture(narrow, "scan-landscape");
  await narrow.context().close();

  if (!live) {
    const still = await fresh(phone, { javaScriptEnabled: false });
    await still.goto(target);
    assert.ok(await still.isVisible("#poster"));
    assert.ok(await still.isVisible("noscript"));
    await capture(still, "no-script");
    await still.context().close();

    // Interrupt the worker script download on loopback, then reload it.
    const retry = await fresh(wide);
    await retry.context().route("**/assets/worker-*.js", (r) => r.abort(), { times: 1 });
    await retry.goto(target);
    await retry.waitForSelector("#retry");
    assert.ok(await retry.isVisible("#poster"));
    assert.ok(await retry.isDisabled("#share"));
    await capture(retry, "interrupted");
    await retry.click("#retry");
    await settled(retry);
    await retry.context().close();

    // A damaged scan must stay recoverable without substituting Mira.
    const damaged = await fresh(phone);
    await damaged
      .context()
      .route("**/assets/athlete-*.bin", (r) => r.fulfill({ status: 200, body: "missing model" }), { times: 1 });
    await damaged.goto(calf.href);
    await damaged.waitForSelector("#retry");
    assert.equal(await damaged.isVisible("#poster"), false);
    assert.ok(await damaged.isDisabled("#share"));
    await capture(damaged, "scan-retry");
    await damaged.click("#retry");
    await settled(damaged);
    assert.equal(await damaged.textContent("#shift"), "7.3 mm");
    await damaged.context().close();

    const fallback = await fresh(phone);
    await fallback.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        if (kind === "webgl2") return null;
        return get.call(this, kind, ...args);
      };
    });
    await fallback.goto(link);
    await settled(fallback);
    assert.equal((await readings(fallback)).Renderer, "Rust · CPU");
    await fallback.context().close();
  }
  assert.deepEqual(errors, []);
  console.log("Passed on desktop, phone and landscape.", live ? "Live site." : "Local recovery paths passed.");
} finally {
  await browser.close();
}
