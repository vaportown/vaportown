// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { preloadMacArtwork } from "../src/webgl/mac-desktop-artwork.ts";
import { paintMacBookSingularityOverlay, paintPhoneSingularityOverlay } from "../src/webgl/singularity-screen.ts";
import { createInitialSingularityState, evaluateSingularityView, jumpSingularityBeat } from "../src/webgl/singularity-sim.ts";

test("Singularity banners draw each platform’s artwork over the live simulation", async t => {
  class FixtureImage {
    complete = true;
    naturalWidth = 1248;
    onload?: () => void;
    name = "";
    set src(url: string) {
      this.name = new URL(url).pathname.split("/").at(-1)!;
      this.onload?.();
    }
  }
  for (const [key, value] of [["Image", FixtureImage], ["Path2D", class {}]] as const) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  await preloadMacArtwork("dark");
  const draws: { file: string, sx: number }[] = [];
  const texts: string[] = [];
  const ctx = new Proxy({
    drawImage(image: FixtureImage, sx: number) { draws.push({ file: image.name, sx }); },
    fillText(text: string) { texts.push(text); },
    measureText(text: string) { return { width: text.length * 6 }; },
    createLinearGradient() { return { addColorStop() {} }; },
  }, {
    get: (object, key) => Reflect.get(object, key) ?? (() => {}),
  }) as unknown as CanvasRenderingContext2D;
  const render = (beatIndex: number, progress = 0.55) => {
    draws.length = 0;
    texts.length = 0;
    const view = evaluateSingularityView(jumpSingularityBeat(createInitialSingularityState(), beatIndex, progress));
    if (view.beat.notification?.device === "macbook") paintMacBookSingularityOverlay(ctx, view, 0);
    else paintPhoneSingularityOverlay(ctx, view, 402, 874);
  };
  render(0);
  assert.deepEqual(draws, [{ file: "dock-icons.webp", sx: 10 * 96 }], "Calendar uses the native Mac glyph");
  render(1);
  assert.deepEqual(draws, [{ file: "dock-icons.webp", sx: 9 * 96 }], "Mac Slack has the native icon gutter");
  assert.ok(texts.some(text => text.includes("Slack")));
  render(4);
  assert.deepEqual(draws, [{ file: "ios-wallpaper.webp", sx: 0 }, { file: "dock-icons.webp", sx: 11 * 96 }]);
  assert.ok(texts.includes("4:37") && texts.includes("Slack"));
  render(2);
  assert.ok(draws.some(draw => draw.file === "ios-apps.webp"), "Messages shares the home screen catalog");
  assert.ok(texts.includes("Messages"));
  render(1, 0);
  assert.deepEqual(draws, [], "A hidden banner does not paint its icon");
});
