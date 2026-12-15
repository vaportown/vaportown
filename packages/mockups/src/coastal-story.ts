// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { MockNotification } from "@vaportown/phonemock";

export const COASTAL_TIME = "4:37";

export const COASTAL_PROMPT =
  "Open Atlas in my work profile. I’ll sign in and show you how to check staging. Did the latest build pass?";

export const COASTAL_STEPS = [
  { id: "dispatch", label: "Dispatch", start: 0, sample: 5450, caption: "Ask your agent to check the latest build from the Vapor menu bar.", phone: "iPhone home screen with the Vapor app" },
  { id: "handoff", label: "Sign in", start: 7000, sample: 7800, caption: "Your iPhone lets you know when Atlas needs you to sign in on your Mac.", phone: "iPhone notification asking you to sign in on the Mac" },
  { id: "verify", label: "Verify", start: 11000, sample: 12900, caption: "Enter the code from your iPhone on your Mac.", phone: "Authenticator code on iPhone while Vapor sign-in is waiting" },
  { id: "resume", label: "Resume", start: 15400, sample: 16300, caption: "Choose Return to agent. Your agent can see the builds in Atlas.", phone: "Vapor for iPhone showing the staging smoke checks in progress" },
  { id: "teach", label: "Teach", start: 19400, sample: 22600, caption: "Choose Staging and open deployment #184 to show your agent where to look.", phone: "Vapor for iPhone showing the running staging session" },
  { id: "done", label: "Review", start: 25200, sample: 26100, caption: "All four checks passed. Read the result on your Mac or iPhone.", phone: "Vapor for iPhone showing the staging smoke checks finished" },
] as const;

export const COASTAL_DURATION = 30800;

export type CoastalStep = (typeof COASTAL_STEPS)[number];

/**
 * Ordered [startMs, endMs] intervals where either the Mac or iPhone has active
 * motion (popover unfold/close, typing, window appear/close, notification slide,
 * iOS app-launch morph, iOS Authenticator home-bar swipe/countdown/copy, OTP
 * per-digit entry, 60fps cursor arcs, click ripples, or sheet transitions).
 * Outside these windows, both devices rest in static reading holds (0% CPU).
 */
export const COASTAL_ACTIVE_WINDOWS: readonly (readonly [startMs: number, endMs: number])[] = [
  [0, 5950],
  [6820, 7720],
  [9100, 14650],
  [15400, 16350],
  [19400, 24700],
  [25020, 25600],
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
