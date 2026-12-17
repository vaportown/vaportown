#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * The default sweep holds the real homepage still for reproducible frames.
 * On a GPU, add --motion to time live playback and verify pause and resume.
 * Browser frame intervals describe page responsiveness. Read the stage's own
 * telemetry for submitted FPS, backend, tier and optional GPU timestamps.
 *
 * OUT_DIR=/tmp/seascape-bench npm run bench:seascape -- [--motion] [--webgl | --software-webgl]
 */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { openBrowser } from "@vaportown/vlint";

/** The showcase sits below the fold and starts only once it is on screen. */
async function revealShowcase(page, timeout) {
  const stage = page.getByRole("region", { name: "Vapor 3D workstation showcase", exact: true });
  await stage.waitFor({ state: "attached", timeout });
  // Sections above load lazily and can move the stage: wait for their placeholders to go.
  await page.waitForFunction(
    () => !document.querySelector('.sl-desktop[aria-hidden="true"]'),
    undefined,
    { timeout },
  );
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await stage.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const settled = await stage.evaluate(async (element) => {
      const before = element.getBoundingClientRect().top;
      await new Promise((resolve) => setTimeout(resolve, 500));
      const after = element.getBoundingClientRect();
      return Math.abs(after.top - before) < 1 && after.top < innerHeight && after.bottom > 0;
    });
    if (settled) return;
  }
  assert.fail("The 3D showcase never settled inside the viewport.");
}
const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const CLIENT_DIST = resolve(ROOT, "apps/web/dist/client");
const MIME_TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".json": "application/json",
};

const base = process.env.VAPOR_URL || "http://vaportown.local";
const useLocalDiskRoute = !process.env.VAPOR_URL;
const origin = new URL(base).origin;
const outArg = process.argv.find((arg) => arg.startsWith("--out="))?.slice(6);
const outDir = outArg || process.env.OUT_DIR || "";
const softwareWebGL =
  process.platform === "linux" || process.argv.includes("--software-webgl");
const forceWebGL = softwareWebGL || process.argv.includes("--webgl");

const browserOptions = {
  args: softwareWebGL
    ? [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ]
    : [],
};

const motion = process.argv.includes("--motion");
const posters = process.argv.includes("--posters");
if (posters) assert.ok(outDir && !motion && !softwareWebGL, "Use --posters with OUT_DIR on a GPU in still mode.");
const dpr = softwareWebGL ? 0.5 : 1;
const timeoutMs = 45_000;

const owned = await openBrowser(browserOptions);
const errors = [];
const warnings = [];

try {
  const context = await owned.browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: motion ? "no-preference" : "reduce",
    deviceScaleFactor: dpr,
  });

  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/session") {
      return route.fulfill({
        json: {
          authenticated: false,
          authMode: "live",
          user: null,
          session: null,
          passkeys: [],
        },
      });
    }
    if (url.pathname === "/api/analytics/config") {
      return route.fulfill({ json: { enabled: false } });
    }
    if (url.pathname.startsWith("/api/")) {
      return route.fulfill({
        status: 401,
        json: { ok: false, error: "UNAUTHORIZED" },
      });
    }
    if (useLocalDiskRoute) {
      let file = resolve(CLIENT_DIST, `.${decodeURIComponent(url.pathname)}`);
      if (file !== CLIENT_DIST && !file.startsWith(CLIENT_DIST + sep)) {
        return route.fulfill({ status: 403, body: "Forbidden" });
      }
      let body;
      try {
        body = await readFile(file);
      } catch {
        file = resolve(CLIENT_DIST, "index.html");
        body = await readFile(file);
      }
      return route.fulfill({
        status: 200,
        contentType: MIME_TYPES[extname(file)] ?? "application/octet-stream",
        body,
      });
    }
    return route.continue();
  });

  const page = await context.newPage();
  if (forceWebGL) {
    await page.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  }
  page.setDefaultTimeout(timeoutMs);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(msg.text().slice(0, 600));
    } else if (msg.type() === "warning") {
      warnings.push(`${msg.type()}: ${msg.text().slice(0, 300)}`);
    }
  });

  const navStart = performance.now();
  await page.goto(origin);
  await revealShowcase(page, timeoutMs);

  await page.waitForFunction(
    () => {
      const c = document.querySelector(
        'canvas[aria-label^="3D MacBook Air terminal mockup"]',
      );
      return c && getComputedStyle(c).opacity === "1";
    },
    undefined,
    { timeout: timeoutMs },
  );
  const canvasReadyMs = +(performance.now() - navStart).toFixed(1);

  await page.waitForFunction(
    () => {
      const c = document.querySelector(
        'canvas[aria-label^="3D MacBook Air terminal mockup"]',
      );
      return c?.closest("[aria-busy]")?.getAttribute("aria-busy") === "false";
    },
    undefined,
    { timeout: timeoutMs },
  );
  const sceneReadyMs = +(performance.now() - navStart).toFixed(1);

  if (motion) {
    await page.waitForFunction(() => window.__VAPOR_SEASIDE_TELEMETRY__?.skySeconds > 0.25);
  }
  const frameCount = motion ? 120 : 16;
  const frameStats = await page.evaluate(async (nFrames) => {
    const deltas = [];
    let prev = performance.now();
    for (let i = 0; i < nFrames; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      if (i > 1) deltas.push(now - prev);
      prev = now;
    }
    deltas.sort((a, b) => a - b);
    const sum = deltas.reduce((acc, v) => acc + v, 0);
    const avg = sum / Math.max(1, deltas.length);
    const p50 = deltas[Math.floor(deltas.length * 0.5)] ?? 0;
    const p95 = deltas[Math.floor(deltas.length * 0.95)] ?? 0;
    const telemetry = window.__VAPOR_SEASIDE_TELEMETRY__ ?? null;
    return {
      avgFrameMs: +avg.toFixed(2),
      p50FrameMs: +p50.toFixed(2),
      p95FrameMs: +p95.toFixed(2),
      approxFps: +(1000 / Math.max(0.1, avg)).toFixed(1),
      telemetry,
    };
  }, frameCount);

  const showcase = page.getByRole("region", {
    name: "Vapor 3D workstation showcase",
    exact: true,
  });

  const phaseCaptures = [];
  if (forceWebGL) assert.equal(frameStats.telemetry?.backend, "webgl2");
  async function capture(name) {
    const sky = await page.evaluate(() => window.__VAPOR_SEASIDE_TELEMETRY__);
    assert.ok(sky?.backend, "Expecting the rendered homepage seascape.");
    phaseCaptures.push({ name, ...sky });
    if (outDir) {
      await showcase.screenshot({
        path: join(outDir, `${name}.png`),
        animations: "disabled",
        timeout: timeoutMs,
      });
    }
  }
  if (outDir) {
    await mkdir(outDir, { recursive: true });
    await showcase.screenshot({
      path: join(outDir, "00-default-hero.png"),
      animations: "disabled",
      timeout: timeoutMs,
    });
    if (posters) {
      const { default: sharp } = await import("sharp");
      const saveStill = async name => {
        const image = await showcase.screenshot({ style: ".seaside-hud { visibility: hidden !important; }" });
        await sharp(image).webp({ quality: 86 }).toFile(join(outDir, name));
      };
      await saveStill("seaside.webp");
      await page.setViewportSize({ width: 390, height: 844 });
      await revealShowcase(page, timeoutMs);
      await saveStill("seaside-phone.webp");
      await page.setViewportSize({ width: 1440, height: 900 });
      await revealShowcase(page, timeoutMs);
    }
  }

  // The six fixed scenes cover both low cloud formations and the two
  // legacy lighting paths. Wait for a matching rendered frame on every jump.
  const sweeps = [
    ["01-dawn-cumulus", "dawn", "calm", "cumulus"],
    ["02-day-cumulus", "day", "breezy", "cumulus"],
    ["03-gold-cumulus", "gold", "calm", "cumulus"],
    ["04-sunset-stratocumulus", "sunset", "calm", "stratocumulus"],
    ["05-night-cumulus", "night", "calm", "cumulus"],
    ["06-gold-stratocumulus", "gold", "breezy", "stratocumulus"],
  ];
  for (const [name, mood, sea, cloud] of sweeps) {
    await page.evaluate(([m, c, s]) => window.__VAPOR_SEASIDE_SET__(m, c, s), [mood, cloud, sea]);
    await page.waitForFunction(([m, c, s]) => {
      const scene = window.__VAPOR_SEASIDE_TELEMETRY__;
      return scene?.moodId === m && scene.cloudPreset === c && scene.seaLabel.toLowerCase() === s;
    }, [mood, cloud, sea]);
    await capture(name);
  }

  const toggle = showcase.locator('[aria-controls="seaside-sky-controls"]');
  const panel = showcase.locator("#seaside-sky-controls");
  const button = name => panel.getByRole("button", { name, exact: true });
  const timeline = panel.getByRole("slider", { name: "Twilight" });
  await toggle.click();
  assert.equal(await button("Warp").count(), 0);
  await button("Cumulus").click();
  await button("Ocean view").click();
  for (const [name, air, time] of [
    ["07-afterglow", "Coastal", 101.2],
    ["08-blue-hour", "Clear", 150],
    ["09-sulfate", "Volcanic", 124],
    ["10-cirrus", "Ice", 229],
    ["11-nacreous", "Pearl", 90],
    ["12-noctilucent", "Polar", 150],
  ]) {
    await toggle.click();
    await button(air).click();
    await timeline.fill(String(time));
    await page.keyboard.press("Escape");
    await page.waitForFunction(([a, t]) => {
      const scene = window.__VAPOR_SEASIDE_TELEMETRY__;
      return scene?.oceanOnly && scene.cloudPreset === "cumulus"
        && scene.atmosphere === a && Math.abs(scene.skySeconds - t) < 1e-6;
    }, [air, time]);
    await capture(name);
    if (motion && air === "Coastal") {
      // A change in motion preference must hold the exact light and
      // keep the timeline paused until the visitor resumes it.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.waitForFunction(t => {
        const sky = window.__VAPOR_SEASIDE_TELEMETRY__;
        return sky?.skySeconds === t && sky.fps === 0;
      }, time);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await toggle.click();
      await button("Play twilight").waitFor();
      assert.equal(await timeline.inputValue(), String(time));
      await button("Play twilight").click();
      await page.waitForFunction(t => window.__VAPOR_SEASIDE_TELEMETRY__?.skySeconds > t, time);
      await button("Pause twilight").click();
      // The polar crossing dips almost five degrees deeper at Blue Hour.
      // A live selection should pass through the intervening light.
      await timeline.fill("145");
      await button("Play twilight").click();
      await button("Polar").click();
      await page.waitForFunction(() => {
        const sky = window.__VAPOR_SEASIDE_TELEMETRY__;
        return sky?.atmosphere === "Polar" && sky.solarElevation < -6 && sky.solarElevation > -9;
      });
      await button("Pause twilight").click();
      const held = Number(await timeline.inputValue());
      const readElevation = async (time, tolerance) => {
        const frame = await page.waitForFunction(([t, tolerance]) => {
          const sky = window.__VAPOR_SEASIDE_TELEMETRY__;
          return sky?.atmosphere === "Polar" && Math.abs(sky.skySeconds - t) <= tolerance && sky;
        }, [time, tolerance]);
        return (await frame.jsonValue()).solarElevation;
      };
      const elevation = await readElevation(held, .051);
      await timeline.press("ArrowRight");
      const stepped = await readElevation(held + .1, 1e-6);
      assert.ok(Math.abs(stepped - elevation) < .2, "One slider step should keep the partial blend.");
      await button("Play twilight").click();
      await page.waitForFunction(() => window.__VAPOR_SEASIDE_TELEMETRY__?.solarElevation < -10);
      await button("Pause twilight").click();
      await page.keyboard.press("Escape");
    }
  }

  const report = {
    mode: softwareWebGL ? "swiftshader-software" : forceWebGL ? "webgl2" : "default-adapter",
    motion,
    dpr,
    canvasReadyMs,
    sceneReadyMs,
    ...frameStats,
    phaseCaptures,
    errors,
    warnings,
  };

  if (outDir) {
    await writeFile(join(outDir, "bench-report.json"), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  assert.equal(errors.length, 0, `Uncaught page errors: ${errors.join("; ")}`);
  assert.deepEqual(warnings.filter(message => /WebGL: INVALID_|GL_INVALID_|WebGPU validation/i.test(message)), [],
    "The renderer rejected a graphics command during a scene change.");
} finally {
  await owned.close();
}
