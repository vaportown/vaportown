// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { IPHONE } from "@vaportown/phonemock";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

export interface AuthenticatorRenderOptions {
  readonly remainingSec: number;
  readonly copiedProgress: number;
  readonly wordmark?: HTMLImageElement | undefined;
}

interface TotpEntry {
  readonly issuer: string;
  readonly account: string;
  readonly code: string;
}

export const AUTHENTICATOR_PRIMARY: TotpEntry = {
  issuer: "Fernhill Console",
  account: "dev@atlas-team.example",
  code: "419 728",
};

const entries: readonly TotpEntry[] = [
  AUTHENTICATOR_PRIMARY,
  { issuer: "GitHub", account: "dev@atlas-team.example", code: "802 441" },
  { issuer: "Cloudflare", account: "prod-edge", code: "195 063" },
  { issuer: "AWS", account: "atlas-staging", code: "634 819" },
  { issuer: "Stripe", account: "atlas-inc", code: "510 294" },
];

const UI_FONT = `-apple-system, BlinkMacSystemFont, system-ui, ${VAPOR_FONT_FAMILY}`;
const surface = "#131314";
const codeInk = "#a8c7fa";

function fillRoundRect(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, fill: string,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawCountdown(ctx: CanvasRenderingContext2D, x: number, y: number, seconds: number): void {
  const fraction = Math.min(30, Math.max(0, seconds)) / 30;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, 11, -Math.PI / 2, -Math.PI / 2 + fraction * 2 * Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = codeInk;
  ctx.fill();
}

/** The dark account list is measured from Google's iPhone App Store capture (see assets/README.md). */
export function drawAuthenticatorApp(ctx: CanvasRenderingContext2D, opts: AuthenticatorRenderOptions): void {
  const { width, height } = IPHONE;
  const copied = Math.max(0, Math.min(1, opts.copiedProgress));
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = surface;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#c4c7c5";
  for (const y of [74, 78, 82]) ctx.fillRect(17, y, 15, 1.5);
  if (opts.wordmark?.complete && opts.wordmark.naturalWidth) {
    ctx.drawImage(opts.wordmark, 45, 65, 184, 28);
  } else {
    ctx.font = `500 20px ${UI_FONT}`;
    ctx.fillStyle = "#f1f3f4";
    ctx.fillText("Google Authenticator", 46, 79);
  }
  fillRoundRect(ctx, width - 46, 65, 28, 28, 14, "#85017f");
  ctx.fillStyle = "#fff";
  ctx.font = `500 14px ${UI_FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("D", width - 32, 80);
  ctx.textAlign = "left";

  fillRoundRect(ctx, 16, 109, width - 32, 52, 26, "#29292b");
  ctx.font = `400 15px ${UI_FONT}`;
  ctx.fillStyle = "#c4c7c5";
  ctx.fillText("Search...", 31, 136);

  for (const [index, entry] of entries.entries()) {
    const y = 167 + index * 96;
    if (index === 0 && copied > 0 && copied < 1) {
      fillRoundRect(ctx, 14, y, width - 28, 92, 6, `rgba(168,199,250,${0.15 * Math.sin(copied * Math.PI)})`);
    }
    ctx.font = `500 15px ${UI_FONT}`;
    ctx.fillStyle = "#e8eaed";
    ctx.fillText(`${entry.issuer}: ${entry.account}`, 24, y + 18, width - 52);
    ctx.font = `400 40px ${UI_FONT}`;
    ctx.fillStyle = codeInk;
    ctx.fillText(entry.code, 23, y + 60);
    drawCountdown(ctx, width - 40, y + 59, opts.remainingSec);
    ctx.fillStyle = "#414143";
    ctx.fillRect(24, y + 93, width - 48, 1);
  }

  const fabX = width - 69;
  const fabY = height - 104;
  fillRoundRect(ctx, fabX, fabY + 2, 56, 53, 15, "#101011");
  fillRoundRect(ctx, fabX, fabY, 56, 53, 15, "#29292b");
  const cx = fabX + 28;
  const cy = fabY + 26;
  for (const [x, y, w, h, color] of [
    [cx - 1.75, cy - 11, 3.5, 11, "#ea4335"],
    [cx - 11, cy - 1.75, 11, 3.5, "#fbbc04"],
    [cx - 1.75, cy, 3.5, 11, "#34a853"],
    [cx - 1.75, cy - 1.75, 12.75, 3.5, "#4285f4"],
  ] as const) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  if (copied > 0) {
    // A short-lived snackbar keeps the demo's cross-device copy legible.
    ctx.globalAlpha *= Math.min(1, copied * 3);
    const toastY = height - 96 + 10 * (1 - copied);
    fillRoundRect(ctx, 16, toastY, width - 105, 42, 7, "#e3e3e3");
    ctx.font = `500 13px ${UI_FONT}`;
    ctx.fillStyle = "#252526";
    ctx.fillText("Copied 419 728 · Universal Clipboard", 29, toastY + 21);
  }
  ctx.restore();
}
