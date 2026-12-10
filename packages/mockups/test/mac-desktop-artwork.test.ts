// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { hasMacArtwork, macArtworkRevision, paintMacDesktop, paintPanelStrip, preloadMacArtwork } from "../src/webgl/mac-desktop-artwork.ts";

test("a paused desktop can refresh its exact appearance when shared artwork loads", async t => {
  const images = new Map<string, FixtureImage>();
  class FixtureImage {
    onload?: () => void;
    onerror?: () => void;
    naturalWidth = 1440;
    naturalHeight = 870;
    set src(url: string) { images.set(new URL(url).pathname.split("/").at(-1)!, this); }
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, "Image");
  Object.defineProperty(globalThis, "Image", { configurable: true, value: FixtureImage });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "Image", original);
    else Reflect.deleteProperty(globalThis, "Image");
  });

  const first = preloadMacArtwork("dark");
  const wallpaper = images.get("tahoe-dark.webp")!;
  const second = preloadMacArtwork("dark");
  assert.equal(images.get("tahoe-dark.webp"), wallpaper, "Multiple canvases share one request");
  assert.equal(images.has("tahoe-light.webp"), false);
  assert.equal(macArtworkRevision("dark"), 0);
  wallpaper.onload!();
  assert.equal(macArtworkRevision("dark"), 1);
  images.get("dock-icons.webp")!.onload!();
  assert.equal(hasMacArtwork("dark", false), true);
  assert.equal(hasMacArtwork("dark", true), false);
  images.get("vapor-panel-controls.webp")!.onload!();
  await Promise.all([first, second]);
  assert.equal(hasMacArtwork("dark", true), true);

  const draws: Array<Parameters<CanvasRenderingContext2D["drawImage"]>> = [];
  const ctx = new Proxy({}, {
    get: (_, key) => key === "drawImage" ? (...args: Parameters<CanvasRenderingContext2D["drawImage"]>) => draws.push(args) : () => {},
  }) as CanvasRenderingContext2D;
  paintMacDesktop(ctx, 320, 320, "dark");
  assert.deepEqual(draws[0], [wallpaper, 285, 0, 870, 870, 0, 0, 320, 320], "Square surface crops the wallpaper center");
  assert.deepEqual(draws.slice(1).map(args => args[1]), [0, 96, 192, 288, 384, 480, 576, 672, 768]);
  assert.equal(paintPanelStrip(ctx, "footer", 0, 20, 216), true);
  assert.deepEqual(draws.at(-1)?.slice(1), [0, 54, 432, 54, 0, 6.5, 216, 27]);

  const light = preloadMacArtwork("light");
  images.get("tahoe-light.webp")!.onerror!();
  await light;
  assert.equal(hasMacArtwork("light", false), false, "A failed wallpaper leaves that appearance in fallback");
  assert.equal(hasMacArtwork("dark", true), true);
});
