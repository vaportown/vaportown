// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  drawAppIcon,
  drawHomeScreen,
  drawHomeWallpaper,
  getPhoneArtwork,
  getPhoneWallpaper,
  drawIPhone,
  drawNotification,
  IPHONE,
  PHONE_HEIGHT,
  PHONE_WIDTH,
} from "@vaportown/phonemock";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import { COASTAL_PROMPT, COASTAL_TIME, coastalNotification, type CoastalStep } from "../coastal-story.js";
import { authenticatorIconUrl } from "../fernhill.js";
import { drawAuthenticatorApp } from "./ios-authenticator.js";

export { PHONE_HEIGHT, PHONE_WIDTH };

type SessionStepId = Exclude<CoastalStep["id"], "dispatch" | "handoff">;

const sessionSteps = {
  verify: { state: "Waiting", status: "Sign in on your Mac to continue." },
  resume: { state: "Working", status: "Opening the staging dashboard." },
  teach: { state: "Working", status: "Following your demonstration." },
  done: { state: "Exited", status: "All four checks passed for #184." },
} as const;

const previousSessionStep: Partial<Record<SessionStepId, SessionStepId>> = {
  resume: "verify",
  teach: "resume",
  done: "teach",
};

const authenticatorWordmarkUrl = new URL("../assets/authenticator-wordmark.webp", import.meta.url).href;
const images = new Map<string, HTMLImageElement>();
const noop = () => {};

function clamp01(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

/** Evaluates a CSS `cubic-bezier(x1, y1, x2, y2)` timing curve at progress `t` in [0, 1]. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
  const target = clamp01(t);
  if (target === 0 || target === 1) return target;

  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;

  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (s: number) => ((ax * s + bx) * s + cx) * s;
  const sampleDerivX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  const sampleY = (s: number) => ((ay * s + by) * s + cy) * s;

  let s = target;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(s) - target;
    if (Math.abs(err) < 1e-6) break;
    const d = sampleDerivX(s);
    if (Math.abs(d) < 1e-6) break;
    s = clamp01(s - err / d);
  }
  if (Math.abs(sampleX(s) - target) > 1e-4) {
    let lo = 0;
    let hi = 1;
    s = target;
    for (let i = 0; i < 10; i++) {
      const x = sampleX(s);
      if (Math.abs(x - target) < 1e-6) break;
      if (target > x) lo = s;
      else hi = s;
      s = 0.5 * (lo + hi);
    }
  }
  return sampleY(s);
}

/** Damped iOS push-banner spring with ~4px overshoot settling cleanly to 1 at u = 1. */
export function iosBannerSpring(t: number): number {
  const u = clamp01(t);
  if (u === 0 || u === 1) return u;
  const raw = 1 - Math.exp(-7.4 * u) * Math.cos(5.0 * u);
  const endRaw = 1 - Math.exp(-7.4) * Math.cos(5.0);
  return raw + (1 - endRaw) * u;
}

export interface CoastalPhoneVisualState {
  readonly stepCrossfade: number;
  readonly remainingSec: number;
  readonly bannerY: number;
  readonly homeBarY: number;
  readonly authCardX: number;
  readonly launchProgress: number;
  readonly switcherScale: number;
  readonly bannerTapScale: number;
  readonly copiedProgress: number;
  readonly mode:
    | "home"
    | "handoff-banner"
    | "handoff-launch"
    | "verify-vapor"
    | "switcher-to-auth"
    | "authenticator"
    | "switcher-to-vapor"
    | "task-transition"
    | "task-settled";
  readonly vaporCardX: number;
}

export function evaluateCoastalPhoneState(
  step: CoastalStep,
  timeMs: number = step.sample,
): CoastalPhoneVisualState {
  const t = Number.isFinite(timeMs) ? timeMs : step.sample;
  const base: CoastalPhoneVisualState = {
    mode: "home",
    bannerY: 70,
    bannerTapScale: 1,
    launchProgress: 0,
    homeBarY: IPHONE.height - 14,
    vaporCardX: 0,
    authCardX: -426,
    switcherScale: 1,
    remainingSec: 21,
    copiedProgress: 0,
    stepCrossfade: 1,
  };

  if (step.id === "dispatch") {
    return base;
  }

  if (step.id === "handoff") {
    if (t < 10300) {
      const dropU = clamp01((t - 7000) / 420);
      const spring = iosBannerSpring(dropU);
      return {
        ...base,
        mode: "handoff-banner",
        bannerY: -95 + (70 - -95) * spring,
      };
    }
    const tapPulse = t < 10520 ? Math.sin(Math.PI * clamp01((t - 10300) / 220)) : 0;
    const morphU = clamp01((t - 10420) / 580);
    const launchProgress = cubicBezier(0.32, 0.72, 0, 1, morphU);
    return {
      ...base,
      mode: "handoff-launch",
      bannerY: 70,
      bannerTapScale: 1 - 0.032 * tapPulse,
      launchProgress,
    };
  }

  if (step.id === "verify") {
    const remainingSec = Math.max(1, 21 - (t - 11000) / 1000);
    const copiedProgress = t < 12050 ? 0 : clamp01((t - 12050) / 380);

    if (t < 11220) {
      const lift = easeOutCubic((t - 11000) / 220);
      return {
        ...base,
        mode: "verify-vapor",
        homeBarY: 860 - 10 * lift,
        remainingSec,
      };
    }
    if (t < 11780) {
      const u = clamp01((t - 11220) / 560);
      const slide = cubicBezier(0.28, 0.88, 0.22, 1, u);
      const switcherScale = 1 - 0.20 * Math.sin(Math.PI * u);
      return {
        ...base,
        mode: "switcher-to-auth",
        homeBarY: 850 + 10 * slide,
        vaporCardX: 426 * slide,
        authCardX: -426 * (1 - slide),
        switcherScale,
        remainingSec,
        copiedProgress,
      };
    }
    if (t < 13650) {
      return {
        ...base,
        mode: "authenticator",
        vaporCardX: 426,
        authCardX: 0,
        remainingSec,
        copiedProgress,
      };
    }
    if (t < 14220) {
      const u = clamp01((t - 13650) / 570);
      const slide = cubicBezier(0.28, 0.88, 0.22, 1, u);
      const switcherScale = 1 - 0.20 * Math.sin(Math.PI * u);
      return {
        ...base,
        mode: "switcher-to-vapor",
        homeBarY: 852 + 8 * slide,
        vaporCardX: 426 * (1 - slide),
        authCardX: -426 * slide,
        switcherScale,
        remainingSec,
        copiedProgress,
      };
    }
    return {
      ...base,
      mode: "verify-vapor",
      vaporCardX: 0,
      authCardX: -426,
      remainingSec,
      copiedProgress,
    };
  }

  const elapsed = t - step.start;
  if (elapsed >= 0 && elapsed < 340) {
    return {
      ...base,
      mode: "task-transition",
      stepCrossfade: easeOutCubic(elapsed / 340),
    };
  }
  return {
    ...base,
    mode: "task-settled",
    stepCrossfade: 1,
  };
}

/**
 * Stable visual revision key for the coastal iPhone canvas so callers skip
 * redundant 2x canvas repaints when pixels are unchanged (e.g. static holds).
 */
export function coastalPhoneRevisionKey(
  step: CoastalStep,
  homePage = 0,
  timeMs: number = step.sample,
): string {
  const s = evaluateCoastalPhoneState(step, timeMs);
  if (s.mode === "home") return `home:${homePage}`;
  if (s.mode === "task-settled") return `settled:${step.id}`;
  if (s.mode === "handoff-banner") {
    return `hb:${homePage}:${Math.round(s.bannerY * 2)}`;
  }
  if (s.mode === "handoff-launch") {
    return `hl:${homePage}:${Math.round(s.bannerTapScale * 200)}:${Math.round(s.launchProgress * 200)}`;
  }
  if (s.mode === "task-transition") {
    return `tt:${step.id}:${Math.round(s.stepCrossfade * 100)}`;
  }
  if (s.mode === "verify-vapor") {
    return `vv:${Math.round(s.homeBarY)}`;
  }
  return [
    s.mode,
    Math.round(s.homeBarY),
    Math.round(s.vaporCardX),
    Math.round(s.authCardX),
    Math.round(s.switcherScale * 200),
    Math.round(s.remainingSec * 10),
    Math.round(s.copiedProgress * 100),
  ].join(":");
}

function screenImage(url: string): HTMLImageElement | undefined {
  if (typeof Image === "undefined") return undefined;
  let image = images.get(url);
  if (!image) {
    image = new Image();
    images.set(url, image);
    image.src = url;
  }
  return image;
}

function isImageLoaded(img: HTMLImageElement | undefined): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

// Draw the same session sheet at every step. The overlay paints the status
// bar and home indicator, so the illustration needs no bitmap by device size.
function drawSession(ctx: CanvasRenderingContext2D, step: SessionStepId): void {
  const { width, height } = IPHONE;
  const { state, status } = sessionSteps[step];
  const ink = "#f2f2f0";
  const muted = "#b4b3ae";
  const group = "#211f1d";
  const left = 16;
  const content = width - 2 * left;
  const center = width / 2;
  const label = (text: string, x: number, y: number, size = 14, color = ink, bold = false, centered = false) => {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 700 : 400} ${size}px ${VAPOR_FONT_FAMILY}`;
    ctx.textAlign = centered ? "center" : "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  };
  const box = (x: number, y: number, w: number, h: number, color: string, radius = 8) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const paragraph = (text: string, top: number, heading: string) => {
    label(heading, left + 4, top, 11.5, muted);
    ctx.font = `400 14px ${VAPOR_FONT_FAMILY}`;
    const columns = Math.floor((content - 28) / ctx.measureText("M").width);
    const lines: string[] = [];
    for (const word of text.split(" ")) {
      const previous = lines.at(-1);
      if (previous && previous.length + word.length + 1 <= columns) lines[lines.length - 1] += " " + word;
      else lines.push(word);
    }
    const h = lines.length * 20 + 28;
    box(left, top + 14, content, h, group);
    lines.forEach((line, i) => label(line, left + 14, top + 38 + i * 20));
    return top + h + 40;
  };

  ctx.save();
  ctx.fillStyle = "#141312";
  ctx.fillRect(0, 0, width, height);
  label("‹", 20, 82, 24);
  label("Session", center, 82, 15, ink, true, true);
  ctx.fillStyle = "#363432";
  ctx.fillRect(0, 108, width, 1);
  box(left, 135, 24, 24, "#1f3540", 6);
  label(">_", left + 12, 147, 12, "#82ccff", true, true);
  label("Staging smoke checks", 52, 134, 15, ink, true);
  let x = 52;
  for (const chip of ["web", state, "Mac Studio"]) {
    ctx.font = `400 12px ${VAPOR_FONT_FAMILY}`;
    const w = Math.ceil(ctx.measureText(chip).width) + 16;
    box(x, 149, w, 22, "#2b2927", 6);
    label(chip, x + 8, 160, 12, chip === state ? ink : muted);
    x += w + 6;
  }
  const prompt = paragraph(status, 199, "STATUS");
  const rex = paragraph(COASTAL_PROMPT, prompt, "PROMPT");
  label("REX SESSION", left + 4, rex, 11.5, muted);
  box(left, rex + 14, content, 92, group);
  label("web / staging", left + 14, rex + 38);
  ctx.fillStyle = "#383633";
  ctx.fillRect(left + 14, rex + 62, content - 14, 1);
  label("Copy session info", left + 14, rex + 84, 14, ink, true);
  label("In Rex, connect to Mac Studio and select", left + 4, rex + 126, 12.5, muted);
  label("this session.", left + 4, rex + 144, 12.5, muted);
  ["Make this a Mission", "Archive session"].forEach((action, index) => {
    const y = rex + 168 + index * 54;
    box(left, y, content, 44, "#302d2a");
    label(action, center, y + 22, 14, ink, true, true);
  });
  ctx.restore();
}

function drawSwitcherCard(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  scale: number,
  title: string,
  drawIcon: (x: number, y: number) => void,
  drawBody: (cardCtx: CanvasRenderingContext2D) => void,
): void {
  const { width, height } = IPHONE;
  if (offsetX <= -width - 30 || offsetX >= width + 30) return;

  const cardRadius = 44;
  ctx.save();
  ctx.translate(width / 2 + offsetX, height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-width / 2, -height / 2);

  if (scale < 0.92) {
    ctx.save();
    ctx.globalAlpha *= Math.min(1, (0.92 - scale) * 18);
    drawIcon(13, -38);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = "600 17px -apple-system, BlinkMacSystemFont, system-ui";
    ctx.fillStyle = "#fff";
    ctx.fillText(title, 50, -23);
    ctx.restore();
  }

  if (scale < 0.996) {
    // Layered card elevation against darkened switcher backdrop (zero shadowBlur)
    ctx.beginPath();
    ctx.roundRect(-4, 4, width + 8, height + 8, cardRadius + 4);
    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, cardRadius);
  ctx.clip();
  drawBody(ctx);
  ctx.restore();

  if (scale < 0.996) {
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, width - 1, height - 1, cardRadius - 0.5);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

/** Paint immediately and again when visible artwork loads. Release the paint subscription on step change or unmount. */
export function paintCoastalPhone(
  canvas: HTMLCanvasElement,
  step: CoastalStep,
  homePage = 0,
  onPaint?: () => void,
  timeMs: number = step.sample,
): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return noop;

  const state = evaluateCoastalPhoneState(step, timeMs);
  const notification = step.id === "handoff" ? coastalNotification(step) : undefined;

  let sessionStep: SessionStepId | undefined;
  if (step.id === "handoff" && state.mode === "handoff-launch") {
    sessionStep = "verify";
  } else if (step.id !== "dispatch" && step.id !== "handoff") {
    sessionStep = step.id;
  }

  const priorStep =
    sessionStep && state.mode === "task-transition" ? previousSessionStep[sessionStep] : undefined;

  const switching = state.mode === "switcher-to-auth" || state.mode === "switcher-to-vapor";
  const showsHome = step.id === "dispatch" || step.id === "handoff";
  const showsAuthenticator = state.mode === "authenticator" || switching;
  const homeArtwork = showsHome ? getPhoneArtwork() : undefined;
  const wallpaper = showsHome || switching ? getPhoneWallpaper() : undefined;
  const wordmark = showsAuthenticator ? screenImage(authenticatorWordmarkUrl) : undefined;
  const authIcon = switching ? screenImage(authenticatorIconUrl) : undefined;
  const visibleImages = [homeArtwork, wallpaper, wordmark, authIcon]
    .filter((img): img is HTMLImageElement => img !== undefined);
  const drawAuth = (appCtx: CanvasRenderingContext2D) => drawAuthenticatorApp(appCtx, {
    remainingSec: state.remainingSec,
    copiedProgress: state.copiedProgress,
    wordmark,
  });

  const paint = () => {
    ctx.save();
    ctx.setTransform(canvas.width / PHONE_WIDTH, 0, 0, canvas.height / PHONE_HEIGHT, 0, 0);
    ctx.clearRect(0, 0, PHONE_WIDTH, PHONE_HEIGHT);

    if (step.id === "dispatch") {
      drawIPhone(ctx, { homePage, time: COASTAL_TIME });
    } else if (step.id === "handoff") {
      drawIPhone(ctx, {
        homePage, time: COASTAL_TIME,
        homeIndicatorY: state.launchProgress > 0.85 ? IPHONE.height - 14 : null,
        drawApp(appCtx) {
          if (state.mode === "handoff-banner") {
            drawHomeScreen(appCtx, undefined, homePage, COASTAL_TIME);
            if (notification) {
              drawNotification(appCtx, notification, 14, state.bannerY, IPHONE.width - 28);
            }
            return;
          }

          // Real iOS App-Launch Morph: Home Screen recedes & dims while Vapor expands
          const p = state.launchProgress;
          appCtx.fillStyle = "#080c14";
          appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);

          const homeScale = 1 - 0.08 * p;
          appCtx.save();
          appCtx.translate(IPHONE.width / 2, IPHONE.height / 2);
          appCtx.scale(homeScale, homeScale);
          appCtx.translate(-IPHONE.width / 2, -IPHONE.height / 2);
          drawHomeScreen(appCtx, undefined, homePage, COASTAL_TIME);
          if (notification && p < 0.42) {
            appCtx.save();
            appCtx.globalAlpha = 1 - p / 0.42;
            const tapS = state.bannerTapScale;
            appCtx.translate(IPHONE.width / 2, 108);
            appCtx.scale(tapS, tapS);
            appCtx.translate(-IPHONE.width / 2, -108);
            drawNotification(appCtx, notification, 14, 70, IPHONE.width - 28);
            if (tapS < 0.998) {
              appCtx.beginPath();
              appCtx.roundRect(14, 70, IPHONE.width - 28, 76, 20);
              appCtx.fillStyle = "rgba(255, 255, 255, 0.16)";
              appCtx.fill();
            }
            appCtx.restore();
          }
          appCtx.restore();

          if (p > 0.005) {
            appCtx.fillStyle = `rgba(7, 11, 18, ${(0.55 * p).toFixed(3)})`;
            appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);

            const appScale = 0.25 + 0.75 * p;
            const centerY = 112 + (IPHONE.height / 2 - 112) * p;
            const cornerR = 44 + (IPHONE.radius - 44) * p;
            const alpha = clamp01(p * 2.6);

            appCtx.save();
            appCtx.globalAlpha = alpha;
            appCtx.translate(IPHONE.width / 2, centerY);
            appCtx.scale(appScale, appScale);
            appCtx.translate(-IPHONE.width / 2, -IPHONE.height / 2);
            appCtx.beginPath();
            appCtx.roundRect(0, 0, IPHONE.width, IPHONE.height, cornerR);
            appCtx.clip();
            drawSession(appCtx, "verify");
            appCtx.restore();
          }
        },
      });
    } else if (step.id === "verify") {
      drawIPhone(ctx, {
        homePage, time: COASTAL_TIME,
        homeIndicatorY: state.homeBarY,
        drawApp(appCtx) {
          if (state.mode === "authenticator") {
            drawAuth(appCtx);
            return;
          }
          if (state.mode === "verify-vapor") {
            drawSession(appCtx, "verify");
            return;
          }
          // Both application snapshots lift off the same wallpaper as the Home Screen.
          drawHomeWallpaper(appCtx);
          appCtx.fillStyle = "rgba(17,21,30,0.56)";
          appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);
          drawSwitcherCard(appCtx, state.vaporCardX, state.switcherScale, "Vapor", (x, y) => {
            drawAppIcon(appCtx, "vapor", x, y, 29);
          }, (cardCtx) => drawSession(cardCtx, "verify"));
          drawSwitcherCard(appCtx, state.authCardX, state.switcherScale, "Authenticator", (x, y) => {
            appCtx.save();
            appCtx.beginPath();
            appCtx.roundRect(x, y, 29, 29, 6.5);
            appCtx.clip();
            if (isImageLoaded(authIcon)) appCtx.drawImage(authIcon, x, y, 29, 29);
            appCtx.restore();
          }, drawAuth);
        },
      });
    } else if (sessionStep) {
      drawIPhone(ctx, {
        homePage, time: COASTAL_TIME,
        drawApp(appCtx) {
          if (state.mode === "task-transition" && priorStep) {
            const p = state.stepCrossfade;
            appCtx.fillStyle = "#141414";
            appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);
            appCtx.save();
            appCtx.translate(0, -6 * p);
            drawSession(appCtx, priorStep);
            appCtx.restore();

            appCtx.save();
            appCtx.globalAlpha = p;
            appCtx.translate(0, (1 - p) * 14);
            drawSession(appCtx, sessionStep);
            appCtx.restore();
            return;
          }
          drawSession(appCtx, sessionStep);
        },
      });
    }

    ctx.restore();

    canvas.dataset.phoneScreen = visibleImages.every(isImageLoaded) ? "ready" : "fallback";
    onPaint?.();
  };

  paint();

  const pending = visibleImages.filter((img) => !img.complete);
  if (pending.length === 0) return noop;

  // A failed image keeps its vector/text fallback. Release that image's
  // listener independently; the other images may still finish on this frame.
  function settled(event: Event) {
    const img = event.currentTarget as HTMLImageElement;
    img.removeEventListener("load", settled);
    img.removeEventListener("error", settled);
    if (event.type === "load") paint();
  }
  for (const img of pending) {
    img.addEventListener("load", settled);
    img.addEventListener("error", settled);
  }
  return () => {
    for (const img of pending) {
      img.removeEventListener("load", settled);
      img.removeEventListener("error", settled);
    }
  };
}
