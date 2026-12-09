// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { APP_ICONS, type AppIconId, drawAppIcon } from "./app-icons.js";
import { getPhoneArtwork, getPhoneWallpaper } from "./phone-artwork.js";
import { type Ctx, fill, gradient, lettering, oval, rect } from "./icon-drawing.js";

export interface HomeScreenApp {
  readonly name: string;
  readonly symbol: string;
  readonly color: string;
}

export interface CatalogHomeScreenApp {
  readonly name: string;
  readonly icon: AppIconId;
}

export const HOME_SCREEN_DOCK = ["phone", "safari", "messages", "music"] as const;
export const HOME_SCREEN_PAGES = [
  [
    "facetime",
    "calendar",
    "photos",
    "camera",
    "mail",
    "clock",
    "maps",
    "weather",
    "reminders",
    "notes",
    "app-store",
    "books",
    "vapor",
    "settings",
    "health",
    "wallet",
  ],
  [
    "files",
    "find-my",
    "shortcuts",
    "contacts",
    "home",
    "fitness",
    "podcasts",
    "tv",
    "news",
    "stocks",
    "freeform",
    "journal",
    "tips",
    "watch",
    "translate",
    "passwords",
    "calculator",
    "voice-memos",
    "compass",
    "measure",
    "magnifier",
    "itunes-store",
    "games",
    "preview",
  ],
  ["playground", "pages", "numbers", "keynote", "imovie", "garageband"],
] as const satisfies readonly (readonly AppIconId[])[];

// The Dock, Home Screen and app switcher share the same full-display image.
export function drawHomeWallpaper(c: Ctx): void {
  const image = getPhoneWallpaper();
  if (image?.complete && image.naturalWidth > 0) {
    c.drawImage(image, 0, 0, HOME_SCREEN_WIDTH, HOME_SCREEN_HEIGHT);
    return;
  }
  c.save();
  c.fillStyle = gradient(c, ["#a7e4e9", "#c9e6e7", "#e8e4e7", "#afcbd8", "#538ab7"], 35, 30, 345, 885);
  c.fillRect(0, 0, 402, 874);

  const blue = c.createRadialGradient(186, 285, 0, 294, 171, 348);
  blue.addColorStop(0, "#6eaaed");
  blue.addColorStop(0.38, "#345ab0");
  blue.addColorStop(0.78, "#14294e");
  blue.addColorStop(1, "#06132e");
  fill(c, "M204 -54C146 3 127 62 137 146C151 274 217 381 309 423C344 439 379 444 422 439V-54Z", blue);
  fill(c, "M281 -44C353 40 386 143 383 275C382 343 368 399 348 436Q385 447 424 436V-44Z",
    gradient(c, ["#020d23", "#061336", "#123689", "#3763a3"], 340, 0, 419, 446));

  const sea = c.createRadialGradient(74, 532, 12, 103, 514, 390);
  sea.addColorStop(0, "#c3e8df");
  sea.addColorStop(0.48, "#9cddda");
  sea.addColorStop(0.8, "#44c3cb");
  sea.addColorStop(1, "#097ca1");
  fill(c, "M-40 297C109 321 225 440 284 571C306 616 321 683 330 730L324 900H-40Z", sea);
  fill(c, "M-20 300C120 331 226 441 289 587C228 440 121 325 -20 294Z", "#d6fbf366");
  fill(c, "M-29 820C117 800 214 712 287 601C337 525 370 445 381 369C371 532 337 589 334 699C331 780 340 840 361 903H-29Z",
    gradient(c, ["#bde6e6", "#72d7dc", "#1ab2c1", "#027baf", "#00316c"], 308, 543, 306, 881));
  fill(c, "M-30 820C99 811 208 730 293 594C203 727 102 798 -30 815Z", "#c3ffff47");

  // The falloff behind the Dock keeps the four silhouettes distinct from the glass.
  const shade = c.createLinearGradient(0, 690, 0, 874);
  shade.addColorStop(0, "#02458400");
  shade.addColorStop(1, "#0041927a");
  c.fillStyle = shade;
  c.fillRect(0, 690, 402, 184);
  c.restore();
}

function weatherWidget(c: Ctx) {
  const x = 26, y = 90;
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.roundRect(0, 0, 164, 164, 26);
  c.clip();
  c.fillStyle = gradient(c, ["#083568", "#184f91", "#4679a7"], 30, 0, 59, 164);
  c.fillRect(0, 0, 164, 164);
  c.fillStyle = "#fff";
  c.font = "600 15px system-ui";
  c.fillText("Monterey", 16, 29);
  fill(c, "M86 24L95 20L91 29L90 25Z", "#fff");
  c.font = "300 43px system-ui";
  c.fillText("62°", 15, 71);
  oval(c, 30, 105, 4.8, 4.8, "#ffd34b");
  fill(c, "M18 111C13 111 13 105 16 104C17 99 24 100 25 104C31 103 33 111 27 111Z", "#fff");
  c.font = "550 13px system-ui";
  c.fillText("Partly Cloudy", 16, 130);
  c.font = "500 13px system-ui";
  c.fillText("H:65° L:51°", 16, 148);
  c.restore();
}

function calendarWidget(c: Ctx) {
  const x = 212, y = 90;
  c.save();
  c.translate(x, y);
  rect(c, 0, 0, 164, 164, 26, gradient(c, ["#fffefd", "#f4f3f3"], 0, 0, 150, 164));
  c.fillStyle = "#da3844";
  c.font = "650 14px system-ui";
  c.fillText("December", 15, 28);
  const days = ["S", "M", "T", "W", "T", "F", "S"];
  days.forEach((day, col) => lettering(c, day, 19 + col * 21, 50, "600 9px", "#88888d"));
  for (let date = 1; date <= 31; date++) {
    const col = (date + 1) % 7, row = Math.floor((date + 1) / 7);
    const cx = 19 + col * 21, baseline = 70 + row * 19;
    if (date === 4) oval(c, cx, baseline - 3.4, 8.4, 8.4, "#ee4254");
    lettering(c, String(date), cx, baseline, "550 11px", date === 4 ? "#fff" : col === 0 || col === 6 ? "#737378" : "#23232a");
  }
  c.restore();
}

const HOME_SCREEN_WIDTH = 402;
const HOME_SCREEN_HEIGHT = 874;
const HOME_SCREEN_CACHE_SCALE = 2;
const homePageCache = new Map<number, { canvas: HTMLCanvasElement; time: string }>();

function appLabel(c: Ctx, text: string, x: number, y: number) {
  c.save();
  c.shadowColor = "#11293ea6";
  c.shadowOffsetY = 1;
  lettering(c, text, x, y, "500 12px", "#fff", 85);
  c.restore();
}

function catalogTile(c: Ctx, id: AppIconId, col: number, row: number, yStart: number, time: string) {
  const x = 30 + col * 92.6, y = yStart + row * 100;
  drawAppIcon(c, id, x, y, 64, { time });
  appLabel(c, APP_ICONS[id].label, x + 32, y + 81);
}

function dock(c: Ctx, page: number) {
  const width = 58;
  rect(c, (402 - width) / 2, 706, width, 27, 13.5, "#10507447");
  HOME_SCREEN_PAGES.forEach((_, i) =>
    oval(c, 201 + (i - (HOME_SCREEN_PAGES.length - 1) / 2) * 10.5, 719.5, 3, 3, i === page ? "#fff" : "#ffffff78")
  );

  c.save();
  c.beginPath();
  c.roundRect(16, 756, 370, 102, 38);
  c.clip();
  // Magnify the wallpaper inside the glass, anchored at the center of the shelf.
  // This keeps the actual color variation behind the icons as the backdrop changes.
  c.save();
  c.translate(201, 808);
  c.scale(1.12, 1.45);
  c.translate(-201, -808);
  drawHomeWallpaper(c);
  c.restore();
  c.fillStyle = gradient(c, ["#defaff35", "#9ce6ff31", "#5289eb45"], 135, 756, 145, 858);
  c.fillRect(16, 756, 370, 102);
  c.restore();
  c.beginPath();
  c.roundRect(16.5, 756.5, 369, 101, 37.5);
  c.strokeStyle = gradient(c, ["#e0ffff7a", "#c1ecff22", "#a0e7ff6b"], 68, 756, 309, 858);
  c.lineWidth = 1;
  c.stroke();
  HOME_SCREEN_DOCK.forEach((id, index) => drawAppIcon(c, id, 35 + index * 89.3, 775, 64));
}

function paintStockHomeScreenPage(c: Ctx, page: number, time: string): void {
  c.save();
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  drawHomeWallpaper(c);
  if (page === 0) {
    weatherWidget(c);
    calendarWidget(c);
    appLabel(c, "Weather", 108, 272);
    appLabel(c, "Calendar", 294, 272);
  }
  HOME_SCREEN_PAGES[page]!.forEach((id, i) =>
    catalogTile(c, id, i % 4, Math.floor(i / 4), page === 0 ? 291 : 91, time)
  );
  dock(c, page);
  c.restore();
}

function getCachedStockHomeScreenPage(page: number, time: string): HTMLCanvasElement | undefined {
  if (typeof document === "undefined") return undefined;
  // The first draw can precede decoding. Reuse the stock-page cache only after
  // both images have settled, so a fallback is never retained over the real art.
  const atlas = getPhoneArtwork();
  const wallpaper = getPhoneWallpaper();
  if ((atlas && !atlas.complete) || (wallpaper && !wallpaper.complete)) return undefined;
  const cached = homePageCache.get(page);
  if (cached?.time === time) return cached.canvas;
  const offscreen = cached?.canvas ?? document.createElement("canvas");
  offscreen.width = HOME_SCREEN_WIDTH * HOME_SCREEN_CACHE_SCALE;
  offscreen.height = HOME_SCREEN_HEIGHT * HOME_SCREEN_CACHE_SCALE;
  const offCtx = offscreen.getContext("2d");
  if (!offCtx) return undefined;
  offCtx.setTransform(HOME_SCREEN_CACHE_SCALE, 0, 0, HOME_SCREEN_CACHE_SCALE, 0, 0);
  paintStockHomeScreenPage(offCtx, page, time);
  homePageCache.set(page, { canvas: offscreen, time });
  return offscreen;
}

export function drawHomeScreen(
  c: Ctx,
  apps?: readonly (HomeScreenApp | CatalogHomeScreenApp)[],
  homePage = 0,
  time = "9:41",
): void {
  const requestedPage = Number.isFinite(homePage) ? Math.trunc(homePage) : 0;
  const page = Math.max(0, Math.min(requestedPage, HOME_SCREEN_PAGES.length - 1));
  if (!apps) {
    const cached = typeof c.drawImage === "function" ? getCachedStockHomeScreenPage(page, page === 0 ? time : "") : undefined;
    if (cached) {
      c.drawImage(cached, 0, 0, HOME_SCREEN_WIDTH, HOME_SCREEN_HEIGHT);
      return;
    }
    paintStockHomeScreenPage(c, page, time);
    return;
  }
  c.save();
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  drawHomeWallpaper(c);
  apps.slice(0, 24).forEach((app, index) => {
    const x = 30 + (index % 4) * 92.6, y = 91 + Math.floor(index / 4) * 100;
    if ("icon" in app) drawAppIcon(c, app.icon, x, y, 64, { time });
    else {
      rect(c, x, y, 64, 64, 15, app.color);
      lettering(c, app.symbol, x + 32, y + 43, "600 28px", "#fff", 54);
    }
    appLabel(c, app.name, x + 32, y + 81);
  });
  c.restore();
}
