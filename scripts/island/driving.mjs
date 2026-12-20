// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// GPU=metal VAPOR_URL=http://127.0.0.1:4173 node scripts/island/driving.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const url = new URL(process.env.VAPOR_URL || "http://127.0.0.1:4173");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", ...(process.env.GPU ? [`--use-angle=${process.env.GPU}`, "--enable-gpu"] : [])] });
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(new URL("/world/?size=1024&seed=1&hold=1", url).href);
  await page.waitForSelector("body.ready", { timeout: 60000 });
  await page.tap('[data-ride="truck"]');
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
  const pads = async () => {
    const { width, height } = page.viewportSize(), bounds = [];
    for (const id of ["steer", "throttle", "seat", "dash", "facts"]) {
      const b = await page.locator("#" + id).boundingBox();
      if (id === "facts" && !b) continue;
      assert.ok(b && b.width >= 44 && b.height >= 44 && b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height,
        `${width}×${height} ${id} outside viewport: ${JSON.stringify(b)}`);
      for (const a of bounds) assert.ok(b.x + b.width <= a.x || a.x + a.width <= b.x || b.y + b.height <= a.y || a.y + a.height <= b.y,
        `${width}×${height} ${id} overlaps ${a.id}`);
      bounds.push({ id, ...b });
    }
    const [left, right] = bounds;
    assert.ok(left.x < right.x);
    return (x = 0, y = 0, power = 0) => [
      { id: 1, x: left.x + left.width * (.5 + x), y: left.y + left.height * (.5 - y) },
      { id: 2, x: right.x + right.width / 2, y: right.y + right.height * (.5 - power) },
    ];
  };
  // Sample the next frame's inputs while letting the vehicle integrate them.
  const input = () => page.evaluate(async () => {
    const { fleet } = window.island, update = fleet.update;
    let controls;
    fleet.update = (...args) => { controls = args[1]; return update.apply(fleet, args); };
    await new Promise(requestAnimationFrame);
    delete fleet.update;
    return controls;
  });
  const neutral = async () => {
    const { steer, throttle, lift, brake } = await input();
    assert.ok(steer === 0 && throttle === 0 && !lift && !brake, "all axes released and coasting");
    assert.equal(await page.locator("#throttle").getAttribute("aria-valuetext"), "Coast");
  };

  const truck = await pads();
  await touch("touchStart", truck()[0]);
  await touch("touchStart", ...truck());
  assert.ok((await input()).brake, "holding the throttle at center brakes");
  assert.equal(await page.locator("#throttle").getAttribute("aria-valuetext"), "Brake");
  await touch("touchMove", ...truck(.18, 0, .18));
  const half = await input();
  assert.ok(half.steer > 0 && half.steer < 1 && half.throttle > 0 && half.throttle < 1 && !half.brake);
  // Both fingers move beyond their pad edges, then only the accelerator lifts.
  const full = truck(.6, 0, .6);
  await touch("touchMove", ...full);
  const hard = await input();
  assert.ok(hard.steer > half.steer && hard.throttle > half.throttle);
  await page.waitForFunction(() => window.island.fleet.speed > 1);
  await touch("touchEnd", full[1]);
  const coast = await input();
  assert.ok(coast.steer > 0 && coast.throttle === 0 && !coast.brake);
  await touch("touchEnd");
  await neutral();
  await touch("touchStart", ...truck());
  await touch("touchMove", ...truck(-.3, 0, -.3));
  const reverse = await input();
  assert.ok(reverse.steer < 0 && reverse.throttle < 0);
  await touch("touchCancel");
  await neutral();

  // Keep the contacts down across recovery and a change of vehicle.
  await touch("touchStart", ...truck());
  await touch("touchMove", ...truck(.25, 0, .25));
  assert.ok((await input()).throttle > 0);
  await page.click("#recover");
  await neutral();
  await touch("touchEnd");
  await touch("touchStart", truck()[0]);
  await touch("touchMove", truck(-.3)[0]);
  assert.ok((await input()).steer < 0);
  await page.click("#exit");
  assert.equal(await page.evaluate(() => window.island.fleet.mounted), null);
  await page.click('[data-ride="glider"]');
  await neutral();
  await touch("touchEnd");

  await page.setViewportSize({ width: 568, height: 320 });
  const glider = await pads();
  await touch("touchStart", ...glider());
  await touch("touchMove", ...glider(.2, .2, .35));
  const climb = await input();
  assert.ok(climb.steer > 0 && climb.lift > 0 && climb.throttle > 0);
  await touch("touchCancel");
  await neutral();
  await page.locator("#steer").focus();
  await page.keyboard.down("ArrowUp");
  const lift = await input();
  assert.ok(lift.lift === 1 && lift.steer === 0, "up on the glider stick climbs without turning");
  assert.equal(await page.locator("#steer").getAttribute("aria-valuetext"), "Straight, climb 100%");
  await page.keyboard.up("ArrowUp");
  await neutral();
  for (const key of ["w", "a", "f"]) await page.keyboard.down(key);
  const keys = await input();
  assert.ok(keys.steer === -1 && keys.lift === -1 && keys.throttle === 1);
  for (const key of ["w", "a", "f"]) await page.keyboard.up(key);
  await neutral();
  assert.deepEqual(errors, []);
  console.log("Two-thumb steering, throttle, lift, release, cancellation, recovery, exit, and keyboard passed.");
} finally {
  await browser.close();
}
