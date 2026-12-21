// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { drawMacWindowButtons, MAC_SYSTEM_FONT } from "../macos-chrome.js";
import { deployments } from "../staging.js";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import { COASTAL_CHECKS, COASTAL_RETURN_MS, COASTAL_SAMPLE_CODE, COASTAL_STEPS, type CoastalStep } from "../coastal-story.js";

type Context = CanvasRenderingContext2D;
export type BrowserStep = Exclude<CoastalStep["id"], "dispatch" | "done">;

// The WKWebView handoff is a titled Mac window with its own footer below the website.
const LEFT = 112;
const TOP = 89;
const WIDTH = 808;
const HEIGHT = 448;
const FOOTER = 394;
const ink = "#151921";
const muted = "#596475";
const green = "#1f5f4a";
const greenHover = "#184d3b";
const rule = "#d8dee6";
const formX = 276;
const formWidth = 256;
const codeGap = 6;
const codeWidth = (formWidth - codeGap * 5) / 6;

const OTP_CODE = COASTAL_SAMPLE_CODE.replaceAll(" ", "");
const OTP_TIMES = [12050, 12260, 12480, 12700, 12940, 13160] as const;
const FILTER_STAGING_MS = 20100;
const OPEN_CHECKS_MS = 21600;
const HIDE_MS = 24870;

interface ClickRippleSpec {
  readonly x: number;
  readonly atMs: number;
  readonly y: number;
  readonly color: string;
}

const CLICK_RIPPLES: readonly ClickRippleSpec[] = [
  { atMs: 10050, x: 404, y: 284, color: green },
  { atMs: 11850, x: 295, y: 221, color: green },
  { atMs: 14300, x: 404, y: 270, color: green },
  { atMs: 16080, x: 726, y: 420, color: "#cf5123" },
  { atMs: FILTER_STAGING_MS, x: 222, y: 177, color: green },
  { atMs: OPEN_CHECKS_MS, x: 106, y: 257, color: green },
  { atMs: HIDE_MS, x: 614, y: 421, color: "#d9dadd" },
];

export interface BrowserCursorState {
  readonly x: number;
  readonly y: number;
  readonly pressed: boolean;
}

export interface CoastalBrowserVisualState {
  readonly continueHovered: boolean;
  readonly windowAlpha: number;
  readonly dashboardRevealProgress: number;
  readonly stagingHovered: boolean;
  readonly row184Hovered: boolean;
  readonly windowScale: number;
  readonly stagingSelected: boolean;
  readonly verifySubmitting: boolean;
  readonly passwordDots: number;
  readonly cursor: BrowserCursorState;
  readonly detailProgress: number;
  readonly verifyHovered: boolean;
  readonly continueSubmitting: boolean;
  readonly otpFocusX: number;
  readonly otpCaretVisible: boolean;
  readonly authRevealProgress: number;
  readonly returned: boolean;
  readonly otpDigits: readonly { readonly char: string; readonly progress: number }[];
  readonly returnHovered: boolean;
  readonly hideHovered: boolean;
  readonly otpFocused: boolean;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInCubic(t: number): number {
  const u = clamp01(t);
  return u * u * u;
}

function smootherstep(t: number): number {
  const u = clamp01(t);
  return u * u * u * (u * (u * 6 - 15) + 10);
}

function arcPoint(
  t: number,
  t0: number,
  t1: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  arcX: number,
  arcY: number,
): { readonly x: number; readonly y: number } {
  const u = smootherstep((t - t0) / (t1 - t0));
  const inv = 1 - u;
  const cx = (x0 + x1) * 0.5 + arcX;
  const cy = (y0 + y1) * 0.5 + arcY;
  return {
    x: inv * inv * x0 + 2 * inv * u * cx + u * u * x1,
    y: inv * inv * y0 + 2 * inv * u * cy + u * u * y1,
  };
}

function evaluateCursor(t: number): BrowserCursorState {
  const pressed =
    (t >= 10050 && t < 10220) ||
    (t >= 11840 && t < 11970) ||
    (t >= 14300 && t < 14470) ||
    (t >= 16080 && t < COASTAL_RETURN_MS) ||
    (t >= HIDE_MS && t < 25020);

  let pt: { readonly x: number; readonly y: number };
  if (t < 9100) {
    pt = { x: 345, y: 237 };
  } else if (t < 9950) {
    pt = arcPoint(t, 9100, 9950, 345, 237, 404, 284, 14, -12);
  } else if (t < 11050) {
    pt = { x: 404, y: 284 };
  } else if (t < 11800) {
    pt = arcPoint(t, 11050, 11800, 404, 284, 295, 221, -24, 18);
  } else if (t < 11920) {
    pt = { x: 295, y: 221 };
  } else if (t < 12220) {
    pt = arcPoint(t, 11920, 12220, 295, 221, 317, 226, 2, 4);
  } else if (t < 13400) {
    pt = { x: 317, y: 226 };
  } else if (t < 14250) {
    pt = arcPoint(t, 13400, 14250, 317, 226, 404, 270, 18, -14);
  } else if (t < 15450) {
    pt = { x: 404, y: 270 };
  } else if (t < 16050) {
    pt = arcPoint(t, 15450, 16050, 404, 270, 726, 420, 28, -18);
  } else if (t < COASTAL_RETURN_MS) {
    pt = { x: 726, y: 420 };
  } else if (t < 16550) {
    pt = arcPoint(t, COASTAL_RETURN_MS, 16550, 726, 420, 684, 368, 5, -8);
  } else if (t < 24200) {
    // The agent's clicks inside WebKit leave the person's Mac pointer alone.
    pt = { x: 684, y: 368 };
  } else if (t < 24800) {
    pt = arcPoint(t, 24200, 24800, 684, 368, 614, 421, -9, -4);
  } else {
    pt = { x: 614, y: 421 };
  }

  return { x: pt.x, y: pt.y, pressed };
}

function resolveTimeMs(stage: BrowserStep, timeOrBeat?: number): number {
  if (timeOrBeat === undefined || !Number.isFinite(timeOrBeat)) {
    return COASTAL_STEPS.find(step => step.id === stage)!.sample;
  }
  // Backwards-compatible quantized 0..3 beat fallback
  if (timeOrBeat >= 0 && timeOrBeat <= 4 && stage !== "handoff") {
    if (stage === "verify") return 11400 + timeOrBeat * 800;
    if (stage === "resume") return 17000;
    return [19600, 20800, 22600, 24500][Math.min(3, Math.floor(timeOrBeat))] ?? 22600;
  }
  if (timeOrBeat >= 0 && timeOrBeat <= 4 && stage === "handoff") {
    return 7800;
  }
  return timeOrBeat;
}

export function evaluateCoastalBrowserState(timeMs: number): CoastalBrowserVisualState {
  const t = Number.isFinite(timeMs) ? timeMs : 7800;

  let windowScale = 1;
  let windowAlpha = 1;
  if (t >= 7000 && t < 7180) {
    const p = easeOutCubic((t - 7000) / 180);
    windowScale = 0.968 + 0.032 * p;
    windowAlpha = p;
  } else if (t >= 25020 && t <= 25200) {
    const p = easeInCubic((t - 25020) / 180);
    windowScale = 1 - 0.025 * p;
    windowAlpha = 1 - p;
  }

  const passwordDots =
    t < 7040 ? 3 : Math.min(11, 3 + Math.floor(clamp01((t - 7040) / 620) * 8.99));

  const otpDigits = OTP_TIMES.map((at, idx) => ({
    char: OTP_CODE[idx]!,
    progress: t < at ? 0 : easeOutCubic((t - at) / 110),
  }));

  // Smoothly glide focus box X from box i to box i+1 as each digit enters
  let otpFocusIndex = 0;
  for (let i = 0; i < OTP_TIMES.length; i++) {
    const at = OTP_TIMES[i]!;
    if (t >= at) {
      const slide = easeOutCubic((t - at) / 115);
      otpFocusIndex = Math.min(5, i + slide);
    }
  }
  const otpFocusX = formX + otpFocusIndex * (codeWidth + codeGap);
  const enteredCount = OTP_TIMES.filter((at) => t >= at).length;
  const otpFocused = t >= 11850 && t < 14300;
  const otpCaretVisible =
    otpFocused && enteredCount < 6 && Math.floor(Math.max(0, t - 11850) / 420) % 2 === 0;

  return {
    windowScale,
    windowAlpha,
    cursor: evaluateCursor(t),
    passwordDots,
    continueHovered: t >= 9800 && t < 10280,
    continueSubmitting: t >= 10260 && t < 11000,
    otpDigits,
    otpFocusX,
    otpFocused,
    otpCaretVisible,
    verifyHovered: t >= 14120 && t < 14560,
    verifySubmitting: t >= 14540 && t < 15400,
    authRevealProgress: t >= 11000 && t < 15400 ? easeOutCubic((t - 11000) / 260) : 1,
    dashboardRevealProgress: t >= 15400 && t < 15640 ? easeOutCubic((t - 15400) / 220) : 1,
    stagingSelected: t >= FILTER_STAGING_MS,
    stagingHovered: t >= FILTER_STAGING_MS - 270 && t < FILTER_STAGING_MS,
    row184Hovered: t >= OPEN_CHECKS_MS - 360 && t < OPEN_CHECKS_MS,
    detailProgress: easeOutCubic((t - OPEN_CHECKS_MS) / 250),
    returnHovered: t >= 15950 && t < COASTAL_RETURN_MS,
    hideHovered: t >= 24680,
    returned: t >= COASTAL_RETURN_MS,
  };
}

function box(
  ctx: Context,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  border?: string,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function text(
  ctx: Context,
  value: string,
  x: number,
  y: number,
  size: number,
  color = ink,
  weight = 400,
  mono = false,
): void {
  // Fernhill is the third-party site. The native handoff uses Vapor's own face.
  ctx.font = `${weight} ${size}px ${mono ? VAPOR_FONT_FAMILY : `system-ui, ${VAPOR_FONT_FAMILY}`}`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function button(
  ctx: Context,
  title: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  color: string,
  border?: string,
  mono = false,
  pressed = false,
): void {
  if (pressed) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(0.982, 0.968);
    ctx.translate(-(x + w / 2), -(y + h / 2));
  }
  box(ctx, x, y, w, h, 6, fill, border);
  ctx.textAlign = "center";
  text(ctx, title, x + w / 2, y + h / 2, mono ? 11.5 : 13, color, 600, mono);
  ctx.textAlign = "left";
  if (pressed) {
    ctx.restore();
  }
}

function dot(ctx: Context, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function stagingHeader(ctx: Context, signedIn = false): void {
  box(ctx, 0, 37, WIDTH, 39, 0, "#fff");
  box(ctx, 0, 75, WIDTH, 1, 0, rule);
  box(ctx, 20, 49, 16, 16, 4, green);
  dot(ctx, 28, 57, 3.1, "#fff");
  text(ctx, "Fernhill", 43, 57, 12, ink, 650);
  text(ctx, signedIn ? "Console / atlas" : "Console", 101, 57, 12, muted);
  if (signedIn) {
    ctx.textAlign = "right";
    text(ctx, "dev@atlas-team.example", WIDTH - 20, 57, 10.5, muted);
    ctx.textAlign = "left";
  }
}

function authPage(ctx: Context, verify: boolean, state: CoastalBrowserVisualState): void {
  box(ctx, 0, 37, WIDTH, FOOTER - 37, 0, "#f6f6f4");
  stagingHeader(ctx);
  ctx.save();
  const reveal = verify ? state.authRevealProgress : 1;
  ctx.globalAlpha *= 0.25 + 0.75 * reveal;
  ctx.translate(0, (1 - reveal) * 6);
  const x = formX;
  const w = formWidth;
  if (verify) {
    box(ctx, x - 22, 100, w + 44, 235, 9, "#fff", rule);
    text(ctx, "Two-step verification", x, 128, 19, ink, 650);
    text(ctx, "Enter the 6-digit code from your authenticator", x, 152, 11.5, muted);
    text(ctx, "app for dev@atlas-team.example.", x, 170, 11.5, muted);

    const enteredCount = state.otpDigits.filter((d) => d.progress > 0).length;
    if (state.otpFocused) {
      box(ctx, state.otpFocusX - 2, 200, codeWidth + 4, 42, 7, "#cfdfd9");
    }
    for (const [i, digit] of state.otpDigits.entries()) {
      const fieldX = x + i * (codeWidth + codeGap);
      const isActive = state.otpFocused && i === Math.min(5, enteredCount);
      const hasDigit = digit.progress > 0;
      box(ctx, fieldX, 202, codeWidth, 38, 5, "#fff", isActive || hasDigit ? green : rule);
      if (hasDigit) {
        ctx.save();
        const scale = 0.75 + 0.25 * digit.progress;
        ctx.globalAlpha *= digit.progress;
        ctx.translate(fieldX + codeWidth / 2, 221);
        ctx.scale(scale, scale);
        ctx.textAlign = "center";
        text(ctx, digit.char, 0, 0, 19, ink, 600);
        ctx.restore();
      } else if (isActive && state.otpCaretVisible) {
        box(ctx, fieldX + codeWidth / 2, 212, 1.5, 18, 0, green);
      }
    }
    const verifyFill = state.verifySubmitting ? "#2a6f59" : state.verifyHovered ? greenHover : green;
    button(ctx, state.verifySubmitting ? "Verifying…" : "Verify", x, 255, w, 30,
      verifyFill, "#fff", undefined, false, state.cursor.pressed && state.verifyHovered);
    button(ctx, "Use a recovery code", x, 294, w, 29, "#fff", ink, rule);
  } else {
    box(ctx, x - 22, 84, w + 44, 279, 9, "#fff", rule);
    text(ctx, "Sign in to Fernhill", x, 105, 19, ink, 650);
    text(ctx, "Use your work account to open the", x, 126, 11.5, muted);
    text(ctx, "deployment console.", x, 141, 11.5, muted);
    text(ctx, "Work email", x, 159, 11.5, ink, 600);
    box(ctx, x, 170, w, 28, 5, "#fff", rule);
    text(ctx, "dev@atlas-team.example", x + 11, 184, 12);
    text(ctx, "Password", x, 212, 11.5, ink, 600);
    box(ctx, x - 2, 223, w + 4, 32, 7, "#cfdfd9");
    box(ctx, x, 225, w, 28, 5, "#fff", green);
    for (let i = 0; i < state.passwordDots; i++) dot(ctx, x + 12 + i * 6, 239, 1.9, ink);
    const continueFill = state.continueSubmitting ? "#2a6f59" : state.continueHovered ? greenHover : green;
    button(ctx, state.continueSubmitting ? "Signing in…" : "Continue", x, 269, w, 30,
      continueFill, "#fff", undefined, false, state.cursor.pressed && state.continueHovered);
    box(ctx, x, 313, w / 2 - 14, 1, 0, rule);
    box(ctx, x + w / 2 + 14, 313, w / 2 - 14, 1, 0, rule);
    text(ctx, "or", x + w / 2 - 5, 314, 10.5, muted);
    button(ctx, "Sign in with a passkey", x, 326, w, 28, "#fff", ink, rule);
  }
  ctx.textAlign = "center";
  text(ctx, verify ? "Keep this device signed in for 30 days." : "Single sign-on is managed by your workspace admin.",
    WIDTH / 2, verify ? 355 : 378, 10, muted);
  ctx.restore();
}

let pointerArrow: Path2D | null = null;

function pointer(ctx: Context, x: number, y: number, pressed = false): void {
  ctx.save();
  ctx.translate(x, y);
  if (pressed) {
    ctx.scale(0.91, 0.91);
  }
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.3;
  ctx.fillStyle = "#17201c";
  ctx.strokeStyle = "#fff";
  if (typeof Path2D !== "undefined") {
    pointerArrow ??= new Path2D("M0 0 L1 21 L6.7 16.2 L10.9 25 L15.3 22.6 L11 14.7 L19.5 13.8 Z");
    ctx.stroke(pointerArrow);
    ctx.fill(pointerArrow);
  } else {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 21);
    ctx.lineTo(6.7, 16.2);
    ctx.lineTo(10.9, 25);
    ctx.lineTo(15.3, 22.6);
    ctx.lineTo(11, 14.7);
    ctx.lineTo(19.5, 13.8);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}

function drawClickRipples(ctx: Context, timeMs: number): void {
  for (const ripple of CLICK_RIPPLES) {
    const dt = timeMs - ripple.atMs;
    if (dt < 0 || dt > 250) continue;
    const p = dt / 250;
    const radius = 5 + easeOutCubic(p) * 20;

    ctx.save();
    ctx.globalAlpha *= (1 - p) * 0.45;
    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = ripple.color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }
}

function drawSmokeChecksCard(ctx: Context): void {
  box(ctx, 35, 210, 738, 155, 9, "#fff", rule);
  text(ctx, "atlas-web / main", 54, 234, 17, ink, 650);
  text(ctx, "Deployment #184", 54, 258, 12, muted, 450, true);
  text(ctx, "Smoke checks", 54, 296, 14, ink, 650);
  dot(ctx, 61, 327, 4, "#36976a");
  text(ctx, "4 of 4 passed", 74, 327, 13, green, 600);
  box(ctx, 346, 225, 1, 125, 0, rule);
  for (const [i, title] of COASTAL_CHECKS.entries()) {
    const y = 242 + i * 28;
    dot(ctx, 370, y, 6.4, "#d9eee1");
    ctx.strokeStyle = green;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(367, y);
    ctx.lineTo(369.3, y + 2.1);
    ctx.lineTo(373, y - 2.8);
    ctx.stroke();
    text(ctx, title, 385, y, 13);
  }
}

function drawDeploymentsTable(
  ctx: Context,
  selected: boolean,
  row184Hovered: boolean,
): void {
  const visibleRows = selected
    ? deployments.filter((row) => row.target === "Staging")
    : deployments;
  box(ctx, 35, 206, 738, 31 + visibleRows.length * 40, 8, "#fff", rule);
  for (const [title, x] of [
    ["Deployment", 52],
    ["Branch", 245],
    ["Environment", 438],
    ["Updated", 628],
  ] as const) {
    text(ctx, title, x, 223, 12, muted, 600);
  }
  for (const [index, row] of visibleRows.entries()) {
    const y = 237 + index * 40;
    if (index === 0 && row184Hovered) {
      box(ctx, 36, y + 1, 736, 38, 4, "#eef5f0");
    }
    box(ctx, 36, y, 736, 1, 0, rule);
    dot(ctx, 53, y + 20, 3.6, "#428561");
    text(ctx, `atlas-${row.project}`, 66, y + 20, 14, ink, 650);
    text(ctx, `#${row.id}`, 150, y + 20, 11.5, muted, 400, true);
    text(ctx, row.branch, 245, y + 20, 12.5, ink, 450, true);
    text(ctx, row.target, 438, y + 20, 13);
    text(ctx, row.age, 628, y + 20, 12, muted);
    text(ctx, "›", 748, y + 19, 18, muted);
  }
}

function dashboard(ctx: Context, state: CoastalBrowserVisualState): void {
  box(ctx, 0, 37, WIDTH, FOOTER - 37, 0, "#f6f6f3");

  ctx.save();
  if (state.dashboardRevealProgress < 0.999) {
    const p = state.dashboardRevealProgress;
    ctx.globalAlpha *= p;
    ctx.translate(0, (1 - p) * 6);
  }

  stagingHeader(ctx, true);

  const selected = state.stagingSelected;
  text(ctx, "Deployments", 35, 114, 26, ink, 650);
  text(ctx, "View recent releases and inspect deployment checks.", 35, 143, 13, muted);
  button(
    ctx,
    "All environments",
    35,
    163,
    136,
    28,
    selected ? "#fff" : "#e0eae3",
    selected ? muted : green,
    rule,
  );
  const stagingFill = selected ? "#d8e9df" : state.stagingHovered ? "#eff5f1" : "#fff";
  button(
    ctx,
    "Staging",
    179,
    163,
    86,
    28,
    stagingFill,
    selected || state.stagingHovered ? green : muted,
    selected ? "#9bbfab" : rule,
  );

  const detailP = state.detailProgress;
  if (detailP <= 0.001) {
    drawDeploymentsTable(ctx, selected, state.row184Hovered);
  } else if (detailP >= 0.999) {
    drawSmokeChecksCard(ctx);
  } else {
    ctx.save();
    ctx.globalAlpha *= 1 - detailP;
    drawDeploymentsTable(ctx, selected, false);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha *= detailP;
    ctx.translate(404, 287);
    const s = 0.965 + 0.035 * detailP;
    ctx.scale(s, s);
    ctx.translate(-404, -287);
    drawSmokeChecksCard(ctx);
    ctx.restore();
  }

  ctx.restore();
}

function footer(ctx: Context, state: CoastalBrowserVisualState): void {
  const { returned } = state;
  const instruction = returned
    ? "Control returned. Page stays open."
    : "Sign in to Fernhill, then choose Return to agent.";
  box(ctx, 0, FOOTER, WIDTH, HEIGHT - FOOTER, 0, "#1e1f22");
  dot(ctx, 17, FOOTER + 27, 3.4, returned ? "#8e9198" : "#e85d2a");
  text(ctx, instruction, 30, FOOTER + 19, 12.5, "#f1f1ef", 600, true);
  text(ctx, "profile: work · console.fernhill.example", 30, FOOTER + 37, 10.5, "#b4b7bc", 400, true);
  button(ctx, returned ? "Hide" : "Cancel", 581, FOOTER + 12, 67, 30,
    state.hideHovered ? "#454649" : "#313235", "#d9dadd", "#515254", true, state.cursor.pressed && state.hideHovered);
  const returnFill = returned
    ? "#393b3b"
    : state.returnHovered
      ? "#de5a29"
      : "#cf5123";
  button(
    ctx,
    returned ? "Returned" : "Return to agent",
    659,
    FOOTER + 12,
    135,
    30,
    returnFill,
    returned ? "#babcb9" : "#fff",
    undefined,
    true,
    state.cursor.pressed && state.returnHovered,
  );
}

export function drawCoastalBrowser(ctx: Context, stage: BrowserStep, timeOrBeat?: number): void {
  const timeMs = resolveTimeMs(stage, timeOrBeat);
  const state = evaluateCoastalBrowserState(timeMs);
  if (state.windowAlpha <= 0.002) return;

  ctx.save();
  if (state.windowAlpha < 0.999) {
    ctx.globalAlpha *= state.windowAlpha;
  }
  if (state.windowScale < 0.9995) {
    const cx = LEFT + WIDTH / 2;
    const cy = TOP + HEIGHT / 2;
    ctx.translate(cx, cy);
    ctx.scale(state.windowScale, state.windowScale);
    ctx.translate(-cx, -cy);
  }

  ctx.save();
  ctx.translate(LEFT, TOP);
  box(ctx, -8, 3, WIDTH + 16, HEIGHT + 16, 18, "#070c1426");
  box(ctx, -4, 2, WIDTH + 8, HEIGHT + 10, 14, "#070c143d");
  box(ctx, -1.5, 1, WIDTH + 3, HEIGHT + 5, 12, "#070c1459");
  box(ctx, 0, 0, WIDTH, HEIGHT, 11, "#242526");
  ctx.clip();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const titlebar = ctx.createLinearGradient(0, 0, 0, 37);
  titlebar.addColorStop(0, "#39393b");
  titlebar.addColorStop(1, "#303032");
  box(ctx, 0, 0, WIDTH, 37, 0, titlebar);
  drawMacWindowButtons(ctx, 18, 18, 11.5);
  ctx.textAlign = "center";
  ctx.font = `600 13px ${MAC_SYSTEM_FONT}`;
  ctx.fillStyle = "#e0e0e1";
  const title = stage === "handoff" ? "Sign in to Fernhill" : stage === "verify" ? "Two-step verification" : "Deployments";
  ctx.fillText(`${title} — work [tab_1]`, WIDTH / 2, 18);
  ctx.textAlign = "left";

  if (stage === "handoff" || stage === "verify") {
    authPage(ctx, stage === "verify", state);
  } else {
    dashboard(ctx, state);
  }
  footer(ctx, state);

  drawClickRipples(ctx, timeMs);
  pointer(ctx, state.cursor.x, state.cursor.y, state.cursor.pressed);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(LEFT, TOP, WIDTH, HEIGHT, 11);
  ctx.strokeStyle = "#80837f";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}
