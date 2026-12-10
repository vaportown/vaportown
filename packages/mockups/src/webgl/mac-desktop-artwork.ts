// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const MAC_WALLPAPER_URLS = {
  light: new URL("../assets/mac/tahoe-light.webp", import.meta.url).href,
  dark: new URL("../assets/mac/tahoe-dark.webp", import.meta.url).href,
};

const urls = {
  ...MAC_WALLPAPER_URLS,
  panel: new URL("../assets/mac/vapor-panel-controls.webp", import.meta.url).href,
  dock: new URL("../assets/mac/dock-icons.webp", import.meta.url).href,
};
type Art = keyof typeof urls;
const loaded: Partial<Record<Art, HTMLImageElement>> = {};
const requests = new Map<Art, Promise<void>>();
type Appearance = keyof typeof MAC_WALLPAPER_URLS;

function load(key: Art): Promise<void> {
  const existing = requests.get(key);
  if (existing) return existing;
  const request = new Promise<void>(resolve => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      loaded[key] = image;
      resolve();
    };
    image.onerror = () => resolve();
    image.src = urls[key];
  });
  requests.set(key, request);
  return request;
}

/** Layers are shared across canvases. Flat previews request just their current wallpaper. */
export async function preloadMacArtwork(mode?: Appearance): Promise<void> {
  if (typeof Image === "undefined") return;
  const keys: Art[] = mode ? [mode, "dock", "panel"] : ["light", "dark", "dock", "panel"];
  await Promise.all(keys.map(load));
}

export function macArtworkRevision(mode: Appearance): number {
  return Number(Boolean(loaded[mode])) + 2 * Number(Boolean(loaded.dock));
}

export function hasMacArtwork(mode: Appearance, panelVisible: boolean): boolean {
  return Boolean(loaded[mode] && loaded.dock && (!panelVisible || loaded.panel));
}

// Each row is a crop from the shipping panel at 2×. The caller chooses the
// rendered width, preserving the source aspect ratio and native glyph spacing.
const PANEL_STRIPS = {
  compose: { y: 0, width: 128, height: 54 },
  footer: { y: 54, width: 432, height: 54 },
  accounts: { y: 108, width: 752, height: 60 },
} as const;

export function paintPanelStrip(
  ctx: CanvasRenderingContext2D, name: keyof typeof PANEL_STRIPS, x: number, centerY: number, width: number,
): boolean {
  if (!loaded.panel) return false;
  const strip = PANEL_STRIPS[name];
  const height = width * strip.height / strip.width;
  ctx.drawImage(loaded.panel, 0, strip.y, strip.width, strip.height, x, centerY - height / 2, width, height);
  return true;
}

export const MAC_DOCK_HEIGHT = 44;
const CELL = 96;
const ICON_SIZE = 34;
const ICONS = ["Finder", "Safari", "Messages", "Mail", "Notes", "System Settings", "Rex", "Vapor", "Trash"] as const;
const APP_CELLS = [...ICONS, "Slack", "Calendar", "Slack iOS", "Alert"] as const;

/** Native bundle and App Store art for the simulated Dock and notification banners. */
export function paintSystemAppIcon(
  ctx: CanvasRenderingContext2D, app: typeof APP_CELLS[number], x: number, y: number, size: number,
): boolean {
  if (!loaded.dock) return false;
  ctx.drawImage(loaded.dock, APP_CELLS.indexOf(app) * CELL, 0, CELL, CELL, x, y, size, size);
  return true;
}

function paintDock(ctx: CanvasRenderingContext2D, w: number, h: number, mode: "light" | "dark"): void {
  const atlas = loaded.dock;
  if (!atlas) return;
  const padding = 4;
  const gap = 7;
  const dockWidth = ICON_SIZE * ICONS.length + gap + 2 * padding;
  const left = (w - dockWidth) / 2;
  const top = h - MAC_DOCK_HEIGHT - 3;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(left, top, dockWidth, MAC_DOCK_HEIGHT, 12);
  ctx.fillStyle = mode === "dark" ? "rgba(40,47,64,.62)" : "rgba(235,242,255,.42)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.46)";
  ctx.lineWidth = 0.65;
  ctx.stroke();
  let x = left + padding;
  for (const app of ICONS) {
    if (app === "Trash") {
      ctx.fillStyle = mode === "dark" ? "#ffffff45" : "#26344748";
      ctx.fillRect(x + gap / 2 - 0.35, top + 7, 0.7, MAC_DOCK_HEIGHT - 14);
      x += gap;
    }
    paintSystemAppIcon(ctx, app, x, top + 3, ICON_SIZE);
    if (app === "Finder" || app === "Rex" || app === "Vapor") {
      ctx.beginPath();
      ctx.arc(x + ICON_SIZE / 2, top + MAC_DOCK_HEIGHT - 4, 1.35, 0, Math.PI * 2);
      ctx.fillStyle = mode === "dark" ? "#e9edf7" : "#262d38";
      ctx.fill();
    }
    x += ICON_SIZE;
  }
  ctx.restore();
}

/** The wallpaper remains visible through the menu bar and Dock and around the window. */
export function paintMacDesktop(ctx: CanvasRenderingContext2D, w: number, h: number, mode: "light" | "dark"): void {
  const wallpaper = loaded[mode];
  if (wallpaper) {
    const scale = Math.max(w / wallpaper.naturalWidth, h / wallpaper.naturalHeight);
    const sw = w / scale, sh = h / scale;
    ctx.drawImage(wallpaper, (wallpaper.naturalWidth - sw) / 2, (wallpaper.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, mode === "dark" ? "#17253d" : "#a3c8de");
    gradient.addColorStop(1, mode === "dark" ? "#06334a" : "#366fa1");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }
  paintDock(ctx, w, h, mode);
}
