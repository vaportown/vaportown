// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import { IPHONE, drawAppIcon, drawHomeWallpaper } from "@vaportown/phonemock";
import { COASTAL_TIME } from "../coastal-story.js";
import { paintSystemAppIcon } from "./mac-desktop-artwork.js";
import type { NotificationApp, NotificationDevice, SingularityView } from "./singularity-sim.js";

const TOTAL_BEATS = 48;

const MAC_NOTIF_X = 554;
const MAC_NOTIF_Y = 36;
const MAC_NOTIF_W = 384;
const MAC_NOTIF_H = 92;

function monoFont(size: number, weight: 400 | 500 | 600 | 700 = 400): string {
  return `${weight} ${size}px ${VAPOR_FONT_FAMILY}`;
}

function uiFont(size: number, weight: 400 | 500 | 600 | 700 = 400): string {
  return `${weight} ${size}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", system-ui, sans-serif`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string | CanvasGradient,
): void {
  if (w <= 0 || h <= 0) return;
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  stroke: string,
  lineWidth = 1,
): void {
  if (w <= 0 || h <= 0) return;
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function fitSingleLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = "…";
  const ellW = ctx.measureText(ellipsis).width;
  if (ellW >= maxWidth) return "";
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid)).width + ellW <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return text.slice(0, lo).trimEnd() + ellipsis;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (!text || maxWidth <= 8 || maxLines <= 0) return [];
  const lines: string[] = [];
  const words = text.split(/\s+/).filter(Boolean);
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines) {
          lines[maxLines - 1] = fitSingleLine(ctx, lines[maxLines - 1] ?? "", maxWidth);
          return lines;
        }
      }
      current = ctx.measureText(word).width <= maxWidth ? word : fitSingleLine(ctx, word, maxWidth);
    }
  }
  if (current) {
    lines.push(
      lines.length + 1 >= maxLines ? fitSingleLine(ctx, current, maxWidth) : current,
    );
  }
  return lines.slice(0, maxLines);
}

function drawAppBadge(
  ctx: CanvasRenderingContext2D, app: NotificationApp, device: NotificationDevice,
  x: number, y: number, size: number,
): string {
  const label = app === "iMessage" ? "Messages" : app;
  if (app === "Alert" || app === "Slack") {
    paintSystemAppIcon(ctx, app === "Slack" && device === "iphone" ? "Slack iOS" : app, x, y, size);
  } else if (device === "iphone" || !paintSystemAppIcon(ctx, label, x, y, size)) {
    const icon = app === "iMessage" ? "messages" : app === "Mail" ? "mail" : "calendar";
    drawAppIcon(ctx, icon, x, y, size);
  }
  return label;
}

function drawLayeredShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  peakAlpha: number,
): void {
  fillRoundRect(
    ctx,
    x - 3,
    y + 2,
    w + 6,
    h + 5,
    radius + 3,
    `rgba(0, 0, 0, ${(peakAlpha * 0.20).toFixed(3)})`,
  );
  fillRoundRect(
    ctx,
    x - 1.7,
    y + 1.5,
    w + 3.4,
    h + 2.8,
    radius + 1.7,
    `rgba(0, 0, 0, ${(peakAlpha * 0.35).toFixed(3)})`,
  );
  fillRoundRect(
    ctx,
    x - 1,
    y + 1,
    w + 2,
    h + 1.6,
    radius + 1,
    `rgba(0, 0, 0, ${(peakAlpha * 0.6).toFixed(3)})`,
  );
}

function drawBannerGlass(
  ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number,
): void {
  drawLayeredShadow(ctx, x, y, width, height, radius, 0.28);
  const tint = ctx.createLinearGradient(x, y, x + width * 0.3, y + height);
  tint.addColorStop(0, "rgba(57, 61, 69, .90)");
  tint.addColorStop(1, "rgba(32, 36, 43, .91)");
  fillRoundRect(ctx, x, y, width, height, radius, tint);
  strokeRoundRect(ctx, x + 0.5, y + 0.5, width - 1, height - 1, radius - 0.5, "rgba(255, 255, 255, .23)");
}

function drawPillGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  fillRoundRect(ctx, x - 4, y - 4, w + 8, h + 8, radius + 4, "rgba(246, 196, 106, 0.16)");
  fillRoundRect(ctx, x - 2, y - 2, w + 4, h + 4, radius + 2, "rgba(246, 196, 106, 0.28)");
}

function traceCursorArrow(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(ox, oy + 17);
  ctx.lineTo(ox + 4.2, oy + 13.2);
  ctx.lineTo(ox + 7.4, oy + 19.2);
  ctx.lineTo(ox + 10.0, oy + 17.9);
  ctx.lineTo(ox + 6.9, oy + 11.9);
  ctx.lineTo(ox + 12.2, oy + 11.9);
  ctx.closePath();
}

function drawMacPointerCursor(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(1, 1, 9, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  traceCursorArrow(ctx, 0, 2.2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
  ctx.fill();

  traceCursorArrow(ctx, 0, 1.2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
  ctx.fill();

  traceCursorArrow(ctx, 0, 0);
  ctx.fillStyle = "#0b0f18";
  ctx.fill();

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

/**
 * Paints ONLY the sliding macOS corporate notification banner (with animated
 * cursor click-to-dismiss) on top of the real 4-pane Rex + Vapor Menubar UI.
 */
export function paintMacBookSingularityOverlay(
  ctx: CanvasRenderingContext2D,
  view: SingularityView,
  _elapsedSec: number,
): void {
  const notif = view.beat.notification;
  if (!notif || notif.device !== "macbook" || view.notificationSlide <= 0.01) {
    return;
  }

  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const slide = clamp(view.notificationSlide, 0, 1);
  const slideOffset = (1 - slide) * 410;
  const cardX = MAC_NOTIF_X + slideOffset;
  const cardY = MAC_NOTIF_Y;
  const cardW = MAC_NOTIF_W;
  const cardH = MAC_NOTIF_H;

  ctx.globalAlpha = clamp(slide * 1.25, 0, 1);

  drawBannerGlass(ctx, cardX, cardY, cardW, cardH, 16);
  const appLabel = drawAppBadge(ctx, notif.app, notif.device, cardX + 11, cardY + 24, 44);

  ctx.font = uiFont(11.5, 600);
  const pillLabel = notif.dismissLabel || "Snooze";
  const pillW = clamp(ctx.measureText(pillLabel).width + 22, 74, 112);
  const pillH = 30;
  const pillX = cardX + cardW - pillW - 12;
  const pillY = cardY + Math.round((cardH - pillH) / 2);

  if (view.dismissHighlight) {
    drawPillGlow(ctx, pillX, pillY, pillW, pillH, 9);
    fillRoundRect(ctx, pillX, pillY, pillW, pillH, 9, "#f6c46a");
    strokeRoundRect(ctx, pillX, pillY, pillW, pillH, 9, "#fef3c7", 1.2);
    ctx.fillStyle = "#0f172a";
  } else {
    fillRoundRect(ctx, pillX, pillY, pillW, pillH, 9, "rgba(255, 255, 255, 0.11)");
    strokeRoundRect(ctx, pillX, pillY, pillW, pillH, 9, "rgba(255, 255, 255, 0.22)", 1);
    ctx.fillStyle = "#f1f5f9";
  }

  ctx.font = uiFont(11.5, 700);
  ctx.textAlign = "center";
  ctx.fillText(fitSingleLine(ctx, pillLabel, pillW - 10), pillX + pillW / 2, pillY + 19);
  ctx.textAlign = "left";

  const textX = cardX + 62;
  const textMaxW = pillX - textX - 10;

  const metaSuffix = ` · ${appLabel} · now`;
  ctx.font = uiFont(11, 500);
  const metaW = ctx.measureText(metaSuffix).width;
  ctx.font = uiFont(13, 700);
  ctx.fillStyle = "#f8fafc";
  const senderFitted = fitSingleLine(ctx, notif.sender, Math.max(48, textMaxW - metaW));
  const senderW = ctx.measureText(senderFitted).width;
  ctx.fillText(senderFitted, textX, cardY + 29);

  ctx.font = uiFont(11, 500);
  ctx.fillStyle = "rgba(203, 213, 225, 0.72)";
  ctx.fillText(fitSingleLine(ctx, metaSuffix, Math.max(24, textMaxW - senderW)), textX + senderW, cardY + 29);

  ctx.font = uiFont(12.5, 400);
  ctx.fillStyle = "#e2e8f0";
  const bodyLines = wrapText(ctx, notif.body, textMaxW, 2);
  for (let i = 0; i < bodyLines.length; i += 1) {
    ctx.fillText(bodyLines[i] ?? "", textX, cardY + 50 + i * 17);
  }

  if (view.dismissHighlight) {
    drawMacPointerCursor(ctx, pillX + pillW * 0.62, pillY + pillH * 0.62);
  }

  ctx.restore();
}

function drawLockControls(ctx: CanvasRenderingContext2D, width: number, centerY: number): void {
  const radius = 24;
  for (const [index, centerX] of [48, width - 48].entries()) {
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(29, 37, 48, .60)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, .30)";
    ctx.lineWidth = 1;
    ctx.stroke();
    if (index === 0) {
      fillRoundRect(ctx, -5.5, -10, 11, 3, 1.2, "#fff");
      ctx.beginPath();
      ctx.moveTo(-5.5, -5.8);
      ctx.lineTo(5.5, -5.8);
      ctx.lineTo(3, 0);
      ctx.lineTo(3, 8);
      ctx.quadraticCurveTo(0, 11, -3, 8);
      ctx.lineTo(-3, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      fillRoundRect(ctx, -10.5, -6, 21, 14, 3, "#fff");
      fillRoundRect(ctx, -5, -8.5, 10, 6, 2, "#fff");
      ctx.beginPath();
      ctx.arc(0, 0.5, 4.4, 0, Math.PI * 2);
      ctx.strokeStyle = "#575d66";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Paints an authentic iOS Lock / Focus Screen inside the desk iPhone with a
 * minimal Vapor live-activity widget and stacked real-life notifications.
 */
export function paintPhoneSingularityOverlay(
  ctx: CanvasRenderingContext2D,
  view: SingularityView,
  width: number,
  height: number,
): void {
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  ctx.save();
  ctx.scale(width / IPHONE.width, height / IPHONE.height);
  drawHomeWallpaper(ctx);
  ctx.restore();
  // The active Focus dims the same wallpaper that appears on the Home Screen.
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(8, 17, 34, .37)");
  shade.addColorStop(0.48, "rgba(8, 17, 34, .18)");
  shade.addColorStop(1, "rgba(8, 17, 34, .56)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  const topSafe = Math.max(66, Math.round(height * 0.085));
  const bottomSafe = Math.max(34, Math.round(height * 0.05));
  const padX = Math.round(width * 0.055);
  const contentW = width - padX * 2;

  const dateY = topSafe + 26;
  ctx.font = uiFont(Math.round(width * 0.042), 500);
  ctx.fillStyle = "rgba(226, 232, 240, 0.85)";
  ctx.textAlign = "center";
  ctx.fillText("Friday, December 4", width / 2, dateY);

  const clockSize = Math.round(width * 0.21);
  const clockY = dateY + clockSize * 0.96;
  ctx.font = uiFont(clockSize, 700);
  ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
  ctx.fillText(COASTAL_TIME, width / 2, clockY + 1.5);
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(COASTAL_TIME, width / 2, clockY);

  ctx.font = uiFont(15, 600);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  const focusX = (width - ctx.measureText("Locked In").width - 21) / 2;
  const focusY = height - bottomSafe - 6;
  ctx.beginPath();
  ctx.moveTo(focusX + 8, focusY - 12);
  ctx.bezierCurveTo(focusX - 3, focusY - 10, focusX, focusY + 4, focusX + 10, focusY + 1);
  ctx.quadraticCurveTo(focusX + 13, focusY, focusX + 15, focusY - 3);
  ctx.bezierCurveTo(focusX + 6, focusY - 1, focusX + 4, focusY - 7, focusX + 8, focusY - 12);
  ctx.fill();
  ctx.fillText("Locked In", focusX + 21, focusY);
  drawLockControls(ctx, width, height - bottomSafe - 14);

  // Leave the upper wallpaper open; pin the live activity and incoming stack above the shortcuts.
  const widgetH = 112;
  const widgetY = Math.max(clockY + 30, height - bottomSafe - 386);

  drawLayeredShadow(ctx, padX, widgetY, contentW, widgetH, 22, 0.22);
  fillRoundRect(ctx, padX, widgetY, contentW, widgetH, 22, "rgba(17, 28, 44, 0.84)");
  strokeRoundRect(ctx, padX, widgetY, contentW, widgetH, 22, "rgba(255, 255, 255, 0.14)", 1);

  const telemetry = view.beat.telemetry;
  ctx.font = monoFont(12, 700);
  ctx.fillStyle = "#7ce0b2";
  ctx.fillText("◈ VAPOR · LIVE", padX + 18, widgetY + 28);

  ctx.textAlign = "right";
  ctx.font = monoFont(12.5, 600);
  ctx.fillStyle = "#f6c46a";
  ctx.fillText(`${telemetry.agents} agents`, padX + contentW - 18, widgetY + 28);
  ctx.textAlign = "left";

  ctx.font = uiFont(17.5, 700);
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(fitSingleLine(ctx, view.era.name, contentW - 36), padX + 18, widgetY + 58);

  ctx.font = uiFont(13, 500);
  ctx.fillStyle = "#94a3b8";
  const subText =
    view.state.dismissedCount > 0
      ? `${view.state.dismissedCount} work pings silenced`
      : "4 sessions active · auto-rotating";
  ctx.fillText(fitSingleLine(ctx, subText, contentW - 36), padX + 18, widgetY + 83);

  const barX = padX + 18;
  const barY = widgetY + 95;
  const barW = contentW - 36;
  fillRoundRect(ctx, barX, barY, barW, 5, 2.5, "rgba(255, 255, 255, 0.10)");
  const frac = clamp((view.beatIndex + 1) / Math.max(1, view.totalBeats || TOTAL_BEATS), 0.04, 1);
  const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  barGrad.addColorStop(0, "#f6c46a");
  barGrad.addColorStop(1, "#7ce0b2");
  fillRoundRect(ctx, barX, barY, Math.max(8, barW * frac), 5, 2.5, barGrad);

  // Stacked iPhone Notification Card
  const notifTop = widgetY + widgetH + 22;
  const maxNotifH = Math.max(120, height - bottomSafe - notifTop - 20);
  const notif = view.beat.notification;

  if (notif && notif.device === "iphone" && view.notificationSlide > 0.01) {
    const slide = clamp(view.notificationSlide, 0, 1);
    const isDismissing = view.notificationPhase === "dismissing";
    const slideOffsetX = isDismissing ? (1 - slide) * (width * 1.05) : 0;
    const slideOffsetY = isDismissing ? 0 : (1 - slide) * 28;
    const cardX = padX + slideOffsetX;
    const cardTop = notifTop + slideOffsetY;

    ctx.save();
    ctx.globalAlpha = clamp(slide * 1.2, 0, 1);

    const textInnerW = contentW - 32;
    ctx.font = uiFont(15, 400);
    const bodyLines = wrapText(ctx, notif.body, textInnerW, 4);
    const bodyH = bodyLines.length * 21;
    const cardH = Math.min(maxNotifH, 108 + bodyH);

    fillRoundRect(
      ctx,
      cardX + 12,
      cardTop + cardH - 12,
      contentW - 24,
      24,
      16,
      "rgba(20, 31, 48, 0.56)",
    );

    drawBannerGlass(ctx, cardX, cardTop, contentW, cardH, 22);
    const appLabel = drawAppBadge(ctx, notif.app, notif.device, cardX + 16, cardTop + 16, 36);

    ctx.font = uiFont(12, 600);
    ctx.fillStyle = "rgba(203, 213, 225, 0.72)";
    ctx.fillText(appLabel, cardX + 62, cardTop + 30);

    ctx.textAlign = "right";
    ctx.fillText(notif.timestamp || "now", cardX + contentW - 16, cardTop + 30);
    ctx.textAlign = "left";

    ctx.font = uiFont(15.5, 700);
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(fitSingleLine(ctx, notif.sender, contentW - 80), cardX + 62, cardTop + 49);

    ctx.font = uiFont(15, 400);
    ctx.fillStyle = "#e2e8f0";
    const bodyStartY = cardTop + 74;
    for (let i = 0; i < bodyLines.length; i += 1) {
      ctx.fillText(bodyLines[i] ?? "", cardX + 16, bodyStartY + i * 21);
    }

    const pillLabel = notif.dismissLabel || "Dismiss";
    ctx.font = uiFont(13, 700);
    const pillW = clamp(ctx.measureText(pillLabel).width + 28, 92, contentW - 32);
    const pillH = 30;
    const pillX = cardX + contentW - pillW - 16;
    const pillY = cardTop + cardH - pillH - 14;

    if (view.dismissHighlight) {
      drawPillGlow(ctx, pillX, pillY, pillW, pillH, 15);
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 15, "#f6c46a");
      strokeRoundRect(ctx, pillX, pillY, pillW, pillH, 15, "#fef3c7", 1.2);
      ctx.fillStyle = "#0f172a";
    } else {
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 15, "rgba(255, 255, 255, 0.12)");
      strokeRoundRect(ctx, pillX, pillY, pillW, pillH, 15, "rgba(255, 255, 255, 0.22)", 1);
      ctx.fillStyle = "#f1f5f9";
    }

    ctx.textAlign = "center";
    ctx.fillText(fitSingleLine(ctx, pillLabel, pillW - 14), pillX + pillW / 2, pillY + 20);
    ctx.textAlign = "left";

    if (view.dismissHighlight) {
      ctx.beginPath();
      ctx.arc(pillX + pillW * 0.72, pillY + pillH * 0.5, 13, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  } else {
    ctx.save();
    ctx.globalAlpha = 0.58;
    const stackH = 74;
    fillRoundRect(
      ctx,
      padX + 12,
      notifTop + stackH - 10,
      contentW - 24,
      20,
      14,
      "rgba(18, 29, 45, 0.52)",
    );
    fillRoundRect(ctx, padX, notifTop, contentW, stackH, 20, "rgba(20, 32, 49, 0.78)");
    strokeRoundRect(ctx, padX, notifTop, contentW, stackH, 20, "rgba(255, 255, 255, 0.12)", 1);

    ctx.font = uiFont(13.5, 600);
    ctx.fillStyle = "#cbd5e1";
    const dismissedCount = view.state.dismissedCount;
    const summaryTitle =
      dismissedCount > 0
        ? `Silenced · ${dismissedCount} work ${dismissedCount === 1 ? "ping" : "pings"}`
        : "Focus Active · No Interruptions";
    ctx.fillText(fitSingleLine(ctx, summaryTitle, contentW - 36), padX + 18, notifTop + 31);

    ctx.font = uiFont(12.5, 400);
    ctx.fillStyle = "#94a3b8";
    const summarySub =
      dismissedCount > 0
        ? "Held quietly while agents ship."
        : "Do Not Disturb while locked in.";
    ctx.fillText(fitSingleLine(ctx, summarySub, contentW - 36), padX + 18, notifTop + 53);
    ctx.restore();
  }

  ctx.restore();
}
