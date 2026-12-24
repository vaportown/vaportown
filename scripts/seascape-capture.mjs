#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Captures the 3D seascape at chosen moments for visual review.
 *
 * Each shot selects the lab lighting preset for an hour, a sea state,
 * and a cloud formation, then waits for the matching frame.
 *
 *   node scripts/seascape-capture.mjs --out=DIR [--shots=SPECS] [--width=1440]
 *     [--height=900] [--dpr=1] [--clip=x,y,w,h] [--wait=1200] [--software-webgl]
 *     [--habitat-days=N] [--journal] [--touch] [--town]
 *
 * SPECS is a comma-separated list of name@hour[:sea[:sky]], for example
 *   --shots=sunset@19.68:moderate:clear,dawn@7.2:calm:stratocumulus
 * Use --touch for a phone. The desk is on /lab. Use --town, --journal,
 * or --habitat-days=N for the island on /lab/town.
 * Serves apps/web/dist/client itself unless VAPOR_URL names a running server.
 */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { moodFromClockHour } from "../packages/mockups/src/webgl/seascape-sim.ts";
import { openBrowser } from "@vaportown/vlint";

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

/** The showcase sits below the fold and starts only once it is on screen. */
async function revealShowcase(page, stage, timeout) {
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

const arg = (name, fallback) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ??
  fallback;

const base = process.env.VAPOR_URL || "http://vaportown.local";
const useLocalDiskRoute = !process.env.VAPOR_URL;
const origin = new URL(base).origin;
const outDir = arg("out", process.env.OUT_DIR || "");
assert.ok(outDir, "Pass --out=DIR (or OUT_DIR) for the captured PNGs.");

const width = Number(arg("width", "1440"));
const height = Number(arg("height", "900"));
const softwareWebGL =
  process.platform === "linux" || process.argv.includes("--software-webgl");
const dpr = Number(arg("dpr", softwareWebGL ? "0.5" : "1"));
const waitMs = Number(arg("wait", "1200"));
const habitatDays = Number(arg("habitat-days", "0"));
const openJournal = process.argv.includes("--journal");
const townView = process.argv.includes("--town") || openJournal || habitatDays > 0;
const touch = process.argv.includes("--touch");
for (const name of ["place", "weather", "date"]) {
  assert.ok(!arg(name, ""), `The lab uses fixed lighting presets and cannot apply --${name}.`);
}

const clipArg = arg("clip", "");
const clip = clipArg
  ? (() => {
      const [x, y, w, h] = clipArg.split(",").map(Number);
      return { x, y, width: w, height: h };
    })()
  : null;

const DEFAULT_SHOTS =
  "dawn@6.15:calm:clear,noon@13.15:moderate:clear,gold@18.5:calm:clear," +
  "sunset@19.95:moderate:stratocumulus,night@2.33:calm:clear,clouds@7.2:fresh:stratocumulus";

const shots = arg("shots", DEFAULT_SHOTS)
  .split(",")
  .map((spec) => {
    const [name, rest = ""] = spec.split("@");
    const [when = "12", sea = "moderate", sky = "clear"] = rest.split(":");
    const hour = Number(when);
    assert.ok(/^[\w-]+$/.test(name) && Number.isFinite(hour), `Invalid shot: ${spec}`);
    assert.ok(["calm", "moderate", "fresh"].includes(sea), `Unknown sea state: ${sea}`);
    assert.ok(["clear", "cumulus", "stratocumulus"].includes(sky), `Unknown cloud preset: ${sky}`);
    return {
      name, hour, sea, sky,
      mood: moodFromClockHour(hour),
      cloud: sky === "clear" ? "cumulus" : sky,
      waves: townView ? sea : { calm: "calm", moderate: "breezy", fresh: "rough" }[sea],
    };
  });

const timeoutMs = softwareWebGL ? 90_000 : 45_000;
const owned = await openBrowser({
  args: softwareWebGL
    ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    : [],
});
const errors = [];
const warnings = [];
console.log(JSON.stringify({ browser: owned.receipt, softwareWebGL }));

try {
  const context = await owned.browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    hasTouch: touch,
    isMobile: touch,
  });
  if (habitatDays > 0) {
    await context.addInitScript((days) => {
      // Island time is the visitor's wall clock read as UTC.
      const now = Date.now() - new Date().getTimezoneOffset() * 60_000;
      const day = 86_400_000;
      localStorage.setItem(
        "vapor.habitat",
        JSON.stringify({
          v: 1,
          createdMs: now - days * day,
          lastSeenMs: now - day,
          visits: days * 2,
          daysSeen: days,
          lastDay: Math.floor((now - day) / day),
          traits: {},
          sightings: {
            whale: { count: 2, firstMs: now - 3 * day, lastMs: now - day },
            aurora: { count: 1, firstMs: now - 2 * day, lastMs: now - 2 * day },
          },
          log: [],
        }),
      );
    }, habitatDays);
  }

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
      return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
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
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      warnings.push(`${msg.type()}: ${msg.text().slice(0, 400)}`);
    }
  });

  await page.goto(origin + (townView ? "/lab/town" : "/lab#seascape"));
  const showcase = page.getByRole("region", {
    name: townView ? "Vapor Town 3D coastal settlement" : "Vapor 3D workstation showcase",
    exact: true,
  });
  await revealShowcase(page, showcase, timeoutMs);
  try {
    await page.waitForFunction(
      (town) => {
        const c = document.querySelector(town
          ? 'canvas[aria-label="Vapor Town procedural 3D coastal town"]'
          : 'canvas[aria-label^="3D MacBook Air terminal mockup"]');
        const set = town ? window.__VAPOR_SEASCAPE_SET__ : window.__VAPOR_SEASIDE_SET__;
        return c?.closest("[aria-busy]")?.getAttribute("aria-busy") === "false" && !!set;
      },
      townView,
      { timeout: timeoutMs },
    );
  } catch (error) {
    // Say what the page reported before giving up: a scene that never draws has usually thrown.
    console.error(`The scene never finished its first frame.\nerrors:\n  ${errors.join("\n  ")}\nwarnings:\n  ${warnings.slice(0, 12).join("\n  ")}`);
    throw error;
  }

  await mkdir(outDir, { recursive: true });

  if (openJournal) {
    await showcase.getByRole("button", { name: /^Island journal/ }).click();
    const journal = showcase.getByRole("region", { name: "Island journal", exact: true });
    await journal.waitFor({ timeout: timeoutMs });
    const box = await journal.boundingBox();
    const canvas = await showcase.locator("canvas[aria-label]").first().boundingBox();
    assert.ok(box && canvas && box.x >= canvas.x && box.x + box.width <= canvas.x + canvas.width,
      "The journal must fit inside the town scene.");
  }

  const report = [];
  for (const shot of shots) {
    const settings = { ...shot, town: townView };
    await page.evaluate(({ town, mood, waves, cloud }) => {
      if (town) window.__VAPOR_SEASCAPE_SET__(mood, waves, cloud);
      else window.__VAPOR_SEASIDE_SET__(mood, cloud, waves);
    }, settings);
    await page.waitForFunction(({ town, mood, waves, cloud }) => {
      const frame = town ? window.__VAPOR_SEASCAPE_TELEMETRY__ : window.__VAPOR_SEASIDE_TELEMETRY__;
      return frame?.moodId === mood && frame.cloudPreset === cloud &&
        (town || frame.seaLabel.toLowerCase() === waves);
    }, settings, { timeout: timeoutMs });
    await page.waitForTimeout(waitMs);
    const telemetry = await page.evaluate((town) => town
      ? { ...window.__VAPOR_SEASCAPE_TELEMETRY__, town: window.__VAPOR_SEASCAPE_DEBUG__.town() }
      : window.__VAPOR_SEASIDE_TELEMETRY__, townView);
    report.push({ ...shot, telemetry });
    const file = join(outDir, `${shot.name}.png`);
    if (clip) {
      const box = await showcase.boundingBox();
      await page.screenshot({
        path: file,
        clip: {
          x: (box?.x ?? 0) + clip.x,
          y: (box?.y ?? 0) + clip.y,
          width: clip.width,
          height: clip.height,
        },
        animations: "disabled",
        timeout: timeoutMs,
      });
    } else {
      await showcase.screenshot({ path: file, animations: "disabled", timeout: timeoutMs });
    }
  }

  await writeFile(
    join(outDir, "capture-report.json"),
    JSON.stringify({ width, height, dpr, softwareWebGL, shots: report, errors, warnings }, null, 2),
  );
  for (const r of report) {
    const t = r.telemetry;
    console.log(
      `${r.name.padEnd(14)} ${t.moodId} ${t.cloudPreset} ${t.seaLabel ?? r.sea} ` +
        `sun ${t.solarElevation ?? t.sunElevationDeg}°` +
        (t?.town
          ? ` · town ${t.town.outdoors}/${t.town.villagers} out, ${t.town.boatsOut} boats, ` +
            `${t.town.lampsLit} lamps, ${t.town.windowsLit} lit houses` +
            `${t.town.marketDay ? ", market" : ""}${t.town.festival ? ", festival" : ""}`
          : ""),
    );
  }
  if (warnings.length) console.log(`warnings:\n  ${warnings.slice(0, 12).join("\n  ")}`);
  assert.equal(errors.length, 0, `Uncaught page errors: ${errors.join("; ")}`);
} finally {
  await owned.close();
}
