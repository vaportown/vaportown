// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { ICON_CELL, ICON_COLUMNS, ICON_PIXELS } from "./artwork-index.js";

let sheet: HTMLImageElement | undefined;
let wallpaper: HTMLImageElement | undefined;

export function getPhoneWallpaper(): HTMLImageElement | undefined {
  if (!wallpaper && typeof Image !== "undefined") {
    wallpaper = new Image();
    wallpaper.src = new URL("../assets/ios-wallpaper.webp", import.meta.url).href;
  }
  return wallpaper;
}

/** The shared, same-origin icon sheet. Still images can subscribe to load and repaint once. */
export function getPhoneArtwork(): HTMLImageElement | undefined {
  if (!sheet && typeof Image !== "undefined") {
    sheet = new Image();
    sheet.src = new URL("../assets/ios-apps.webp", import.meta.url).href;
  }
  return sheet;
}

/** Drawn inside the caller's continuous-corner clip, on a 64-point tile. */
export function drawCatalogArtwork(ctx: CanvasRenderingContext2D, id: string): boolean {
  if (!Object.hasOwn(ICON_CELL, id)) return false;
  const image = getPhoneArtwork();
  if (!image?.complete || image.naturalWidth === 0) return false;
  const cell = ICON_CELL[id as keyof typeof ICON_CELL];
  ctx.drawImage(image, (cell % ICON_COLUMNS) * ICON_PIXELS, Math.floor(cell / ICON_COLUMNS) * ICON_PIXELS,
    ICON_PIXELS, ICON_PIXELS, 0, 0, 64, 64);
  return true;
}
