// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { MockNotification } from "@vaportown/phonemock";

export const COASTAL_TIME = "4:37";

export const COASTAL_PROMPT =
  "Open Atlas in Fernhill with my work profile. I’ll sign in. Did the latest staging build pass?";

// The website can finish signing in while the person still owns the tab.
// The footer, the waiting session and the phone all change on mouse-up.
export const COASTAL_RETURN_MS = 16230;
export const COASTAL_SAMPLE_CODE = "419 728";
export const COASTAL_CHECKS = ["Dashboard opens", "Work profile signed in", "API responds", "Export completes"] as const;

export const COASTAL_STEPS = [
  { id: "dispatch", label: "Dispatch", start: 0, sample: 5450, caption: "Ask your agent to check the latest build from the Vapor menu bar.", phone: "iPhone home screen with the Vapor app" },
  { id: "handoff", label: "Sign in", start: 7000, sample: 7800, caption: "Your iPhone lets you know when Fernhill needs you to sign in on your Mac.", phone: "iPhone notification asking you to sign in on the Mac" },
  { id: "verify", label: "Verify", start: 11000, sample: 12900, caption: "On your Mac, enter the code from your iPhone’s authenticator app.", phone: "Authenticator code on iPhone while Fernhill sign-in is waiting" },
  { id: "resume", label: "Resume", start: 15400, sample: 17000, caption: "Once you see your deployments, choose Return to agent.", phone: "Vapor for iPhone showing the staging smoke checks in progress" },
  { id: "inspect", label: "Inspect", start: 19400, sample: 22600, caption: "Your agent opens staging deployment #184 and checks the results.", phone: "Vapor for iPhone showing the running staging session" },
  { id: "done", label: "Review", start: 25200, sample: 26100, caption: "All four checks passed. Read the result on your Mac or iPhone.", phone: "Vapor for iPhone showing the staging smoke checks finished" },
] as const;

export const COASTAL_DURATION = 30800;

export type CoastalStep = (typeof COASTAL_STEPS)[number];

/**
 * Ordered [startMs, endMs] intervals where either the Mac or iPhone has active
 * motion (popover unfold/close, typing, window appear/close, notification slide,
 * iOS app-launch morph, iOS Authenticator home-bar swipe/countdown, OTP
 * per-digit entry, cursor arcs, click ripples, or deployment transitions).
 * Outside these windows, both devices rest in static reading holds (0% CPU).
 */
export const COASTAL_ACTIVE_WINDOWS: readonly (readonly [startMs: number, endMs: number])[] = [
  [0, 5950],
  [6820, 7720],
  [9100, 14650],
  [15400, 16600],
  [19400, 22000],
  [24200, 25600],
  [30500, COASTAL_DURATION],
];

export function coastalStepAt(timeMs: number): CoastalStep {
  return COASTAL_STEPS.findLast((step) => timeMs >= step.start) ?? COASTAL_STEPS[0];
}

export function coastalNotification(step: CoastalStep): MockNotification | undefined {
  if (step.id === "handoff") {
    return { app: "Vapor", title: "Session needs you", body: "Open Sessions to check the sign-in request." };
  }
  if (step.id === "done") {
    return { app: "Vapor", title: "Session ended", body: "Open Sessions to review the result." };
  }
}

export function isCoastalAnimatingAt(rawTimeMs: number): boolean {
  const t = Number.isFinite(rawTimeMs)
    ? ((rawTimeMs % COASTAL_DURATION) + COASTAL_DURATION) % COASTAL_DURATION
    : 0;
  for (const [start, end] of COASTAL_ACTIVE_WINDOWS) {
    if (t >= start && t < end) return true;
  }
  return false;
}

/**
 * Returns `0` when `timeMs` is inside (or within 16ms of entering) an active
 * animation window so the caller schedules via `requestAnimationFrame` at
 * native 60–120fps. During settled reading holds, returns the exact millisecond
 * delay `> 16` until the next active animation window begins.
 */
export function nextCoastalWakeDelayMs(rawTimeMs: number): number {
  const t = Number.isFinite(rawTimeMs)
    ? ((rawTimeMs % COASTAL_DURATION) + COASTAL_DURATION) % COASTAL_DURATION
    : 0;
  for (const [start, end] of COASTAL_ACTIVE_WINDOWS) {
    if (t < start) {
      const delay = start - t;
      return delay <= 16 ? 0 : delay;
    }
    if (t < end) {
      return 0;
    }
  }
  const wrapDelay = COASTAL_DURATION - t;
  return wrapDelay <= 16 ? 0 : wrapDelay;
}
