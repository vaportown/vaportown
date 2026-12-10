// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { MAC_MENU_GLYPHS } from "./mac-menu-glyphs.js";

export { MAC_MENU_GLYPHS };
export const MAC_SYSTEM_FONT = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';
export const MAC_APPLICATION_MENUS = ["File", "Edit", "View", "Window", "Help"] as const;
export const MAC_WINDOW_BUTTON_COLORS = ["#ff5f57", "#febc2e", "#28c840"] as const;

const templates = new Map<keyof typeof MAC_MENU_GLYPHS, Path2D>();

function drawTemplate(ctx: CanvasRenderingContext2D, name: keyof typeof MAC_MENU_GLYPHS, x: number, cy: number, size: number): void {
  let path = templates.get(name);
  if (!path) {
    path = new Path2D(MAC_MENU_GLYPHS[name]);
    templates.set(name, path);
  }
  ctx.save();
  ctx.translate(x - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.fill(path, "evenodd");
  ctx.restore();
}

export function drawMacWindowButtons(
  ctx: CanvasRenderingContext2D, firstCenterX: number, centerY: number, diameter: number, active = true,
): void {
  ctx.save();
  for (const [index, color] of MAC_WINDOW_BUTTON_COLORS.entries()) {
    ctx.beginPath();
    ctx.arc(firstCenterX + index * diameter * 5 / 3, centerY, diameter / 2, 0, Math.PI * 2);
    ctx.fillStyle = active ? color : "#858589";
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.18)";
    ctx.lineWidth = diameter / 24;
    ctx.stroke();
  }
  ctx.restore();
}

interface StatusArea {
  /** Coordinates in the menu's native 26-point drawing space. */
  readonly left: number;
  readonly right: number;
  readonly midY: number;
}

export interface MacMenuBarOptions {
  readonly clock?: string;
  readonly height: number;
  readonly activeVapor?: boolean;
  readonly width: number;
  readonly notch?: boolean;
  readonly app: string;
  readonly statusText?: string;
  readonly compactClock?: string;
  readonly status?: (ctx: CanvasRenderingContext2D, area: StatusArea) => void;
  readonly dark?: boolean;
}

function cameraHousing(ctx: CanvasRenderingContext2D, mid: number): void {
  const left = mid - 42, right = mid + 42;
  ctx.fillStyle = "#050608";
  ctx.beginPath();
  ctx.moveTo(left - 3, 0);
  ctx.quadraticCurveTo(left, 0, left, 3);
  ctx.lineTo(left, 15);
  ctx.quadraticCurveTo(left, 22, left + 7, 22);
  ctx.lineTo(right - 7, 22);
  ctx.quadraticCurveTo(right, 22, right, 15);
  ctx.lineTo(right, 3);
  ctx.quadraticCurveTo(right, 0, right + 3, 0);
  ctx.closePath();
  ctx.fill();
}

/** Paint over the desktop material and return the selected status item's center in caller coordinates. */
export function drawMacMenuBar(ctx: CanvasRenderingContext2D, options: MacMenuBarOptions): number {
  const { width, height, app, notch = false, dark = true } = options;
  if (width <= 0 || height <= 0) return 0;
  const scale = height / 26;
  const w = width / scale;
  const midY = 13;
  const ink = dark ? "#fbfbfd" : "#17171b";
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = dark ? "rgba(20,24,34,.35)" : "rgba(245,246,250,.56)";
  ctx.fillRect(0, 0, w, 26);
  ctx.fillStyle = ink;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = `400 12.6px ${MAC_SYSTEM_FONT}`;
  const clock = w < 580 ? options.compactClock ?? options.clock ?? "4:37 PM" : options.clock ?? "Fri Dec 4  4:37 PM";
  let right = w - 12;
  ctx.fillText(clock, right, midY + 0.5);
  right -= ctx.measureText(clock).width + 12;

  function statusGlyph(name: keyof typeof MAC_MENU_GLYPHS, size: number, spacing: number): void {
    drawTemplate(ctx, name, right - size / 2, midY, size);
    right -= size + spacing;
  }
  statusGlyph("controlCenter", 15.5, 12);
  if (w >= 490) statusGlyph("spotlight", 14.5, 12);
  if (w >= 360) statusGlyph("wifi", 17.5, 11);
  if (w >= 430) statusGlyph("battery", 24, 8);

  const trayX = right - 10;
  if (options.activeVapor) {
    ctx.beginPath();
    ctx.roundRect(trayX - 13, 2, 26, 22, 5);
    ctx.fillStyle = dark ? "rgba(255,255,255,.24)" : "rgba(0,0,0,.14)";
    ctx.fill();
  }
  ctx.fillStyle = ink;
  drawTemplate(ctx, "vapor", trayX, midY, 16);

  const hasNotch = notch && w >= 660;
  const leftLimit = hasNotch ? w / 2 - 52 : trayX - 19;
  const leftInset = Math.min(18, w * 0.05);
  drawTemplate(ctx, "apple", leftInset, midY - 0.4, 16);
  let left = leftInset + 17;
  ctx.textAlign = "left";
  ctx.font = `650 13px ${MAC_SYSTEM_FONT}`;
  if (leftLimit > left) ctx.fillText(app, left, midY + 0.5, leftLimit - left);
  left += ctx.measureText(app).width + 17;
  // Preserve the app status when a compact illustration has room for it by
  // dropping the trailing application menus first, as the desktop does.
  ctx.font = `500 11px ${MAC_SYSTEM_FONT}`;
  const statusWidth = options.statusText ? ctx.measureText(options.statusText).width + 12 : 0;
  const menuLimit = !hasNotch && statusWidth <= leftLimit - left ? leftLimit - statusWidth : leftLimit;
  ctx.font = `400 12.6px ${MAC_SYSTEM_FONT}`;
  for (const item of MAC_APPLICATION_MENUS) {
    const labelWidth = ctx.measureText(item).width;
    if (left + labelWidth + 17 > menuLimit) break;
    ctx.fillText(item, left, midY + 0.5);
    left += labelWidth + 17;
  }

  if (hasNotch) cameraHousing(ctx, w / 2);
  const availableLeft = hasNotch ? w / 2 + 52 : left;
  const availableRight = trayX - 19;
  if (options.statusText && statusWidth <= availableRight - availableLeft) {
    ctx.fillStyle = ink;
    ctx.font = `500 11px ${MAC_SYSTEM_FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(options.statusText, availableRight - 4, midY);
  } else if (availableRight > availableLeft && options.status) {
    ctx.fillStyle = ink;
    options.status(ctx, { left: availableLeft, right: availableRight, midY });
  }
  ctx.restore();
  return trayX * scale;
}
