// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Pure, zero-DOM adaptive rendering resource classifier and live frame-budget
 * governor shared across vapor.town's WebGPU, WebGL 2, and Canvas 2D surfaces.
 *
 * Guarantees responsive interaction across high-end desktops, laptops under heavy
 * CPU/GPU load, mobile devices, battery/data-saver modes, software WebGL
 * (SwiftShader/llvmpipe), and WebGL-disabled browsers.
 */

export type RenderTier = "high" | "balanced" | "low" | "static";

export const RENDER_TIER_ORDER: readonly RenderTier[] = [
  "high",
  "balanced",
  "low",
  "static",
];

export interface RenderEnvironment {
  readonly reducedMotion: boolean;
  readonly saveData?: boolean | undefined;
  readonly isSoftwareRenderer?: boolean | undefined;
  readonly hardwareConcurrency?: number | undefined;
  readonly deviceMemoryGb?: number | undefined;
  readonly isCoarsePointer?: boolean | undefined;
  readonly viewportWidth?: number | undefined;
  readonly hasWebGpu?: boolean | undefined;
}

export interface BackdropTierBudget {
  readonly tier: RenderTier;
  readonly pixelDensity: number;
  readonly maxWidth: number;
  readonly maxHeight: number;
  readonly idleFps: number;
  readonly wakeFps: number;
  readonly fallbackFps: number;
  readonly fallbackDensityScale: number;
  readonly fallbackTimeBudgetMs: number;
  readonly fastShader: boolean;
  readonly workBudgetMs: number;
  readonly deltaBudgetMs: number;
}

export interface Stage3dTierBudget {
  readonly tier: RenderTier;
  readonly maxDpr: number;
  readonly targetFps: number;
  readonly cloudScale: number;
  readonly causticIntervalSec: number;
  readonly envRefreshInterval: number;
  readonly cloudQuality: "balanced" | "fast";
  readonly enableReadbacks: boolean;
  readonly workBudgetMs: number;
  readonly deltaBudgetMs: number;
}

const SOFTWARE_RENDERER_TOKENS = [
  "swiftshader",
  "llvmpipe",
  "softpipe",
  "software",
  "microsoft basic render",
  "lavapipe",
  "mesa offscreen",
  "cpu",
] as const;

export function isSoftwareRendererLabel(label: string | null | undefined): boolean {
  if (!label) return false;
  const lower = label.toLowerCase();
  for (const token of SOFTWARE_RENDERER_TOKENS) {
    if (lower.includes(token)) return true;
  }
  const angleIndex = lower.indexOf("angle");
  return angleIndex !== -1 && lower.indexOf("basic", angleIndex + 5) !== -1;
}

function tierRank(tier: RenderTier): number {
  switch (tier) {
    case "high":
      return 0;
    case "balanced":
      return 1;
    case "low":
      return 2;
    case "static":
      return 3;
  }
}

export function demoteRenderTier(tier: RenderTier): RenderTier {
  switch (tier) {
    case "high":
      return "balanced";
    case "balanced":
      return "low";
    case "low":
    case "static":
      return "static";
  }
}

export function promoteRenderTier(tier: RenderTier, ceiling: RenderTier): RenderTier {
  const next: RenderTier =
    tier === "low" ? "balanced" : tier === "balanced" ? "high" : tier;
  return tierRank(next) < tierRank(ceiling) ? ceiling : next;
}

/**
 * Classifies an initial quality tier purely from host capabilities and user
 * preferences. Monotonic in hardware resources: fewer cores/memory, mobile/coarse
 * input, save-data, software GPUs, and reduced-motion never raise the tier.
 */
export function detectInitialRenderTier(env: RenderEnvironment): RenderTier {
  if (env.reducedMotion) return "static";
  if (env.isSoftwareRenderer) return "low";
  if (env.saveData) return "low";

  const cores =
    typeof env.hardwareConcurrency === "number" &&
    Number.isFinite(env.hardwareConcurrency) &&
    env.hardwareConcurrency > 0
      ? env.hardwareConcurrency
      : undefined;
  const memGb =
    typeof env.deviceMemoryGb === "number" &&
    Number.isFinite(env.deviceMemoryGb) &&
    env.deviceMemoryGb > 0
      ? env.deviceMemoryGb
      : undefined;
  const vpW =
    typeof env.viewportWidth === "number" &&
    Number.isFinite(env.viewportWidth) &&
    env.viewportWidth > 0
      ? env.viewportWidth
      : undefined;

  if ((cores !== undefined && cores <= 2) || (memGb !== undefined && memGb <= 2)) {
    return "low";
  }
  if (
    env.isCoarsePointer ||
    (vpW !== undefined && vpW < 768) ||
    (cores !== undefined && cores <= 4) ||
    (memGb !== undefined && memGb <= 4)
  ) {
    return "balanced";
  }
  return "high";
}

/** Reads safe browser resource hints (SSR-safe). */
export function readBrowserRenderEnvironment(
  overrides: Partial<RenderEnvironment> = {},
): RenderEnvironment {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      reducedMotion: false,
      ...overrides,
    };
  }
  const nav = navigator as Navigator & {
    readonly deviceMemory?: number;
    readonly connection?: { readonly saveData?: boolean };
    readonly gpu?: unknown;
  };
  const reducedMotion =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
  const isCoarsePointer =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(pointer: coarse)").matches
      : false;

  return {
    reducedMotion,
    saveData: Boolean(nav.connection?.saveData),
    hardwareConcurrency: nav.hardwareConcurrency,
    deviceMemoryGb: nav.deviceMemory,
    isCoarsePointer,
    viewportWidth: window.innerWidth,
    hasWebGpu: Boolean(nav.gpu),
    ...overrides,
  };
}

export function getBackdropTierBudget(
  tier: RenderTier,
  isSoftwareRenderer = false,
): BackdropTierBudget {
  if (isSoftwareRenderer) {
    if (tier === "static") {
      return {
        tier: "static",
        pixelDensity: 0.42,
        maxWidth: 512,
        maxHeight: 360,
        idleFps: 0,
        wakeFps: 0,
        fallbackFps: 0,
        fallbackDensityScale: 0.16,
        fallbackTimeBudgetMs: 4,
        fastShader: true,
        workBudgetMs: 65,
        deltaBudgetMs: 320,
      };
    }
    return {
      tier: "low",
      pixelDensity: 0.42,
      maxWidth: 512,
      maxHeight: 360,
      idleFps: 6,
      wakeFps: 15,
      fallbackFps: 4,
      fallbackDensityScale: 0.16,
      fallbackTimeBudgetMs: 4,
      fastShader: true,
      workBudgetMs: 85,
      deltaBudgetMs: 360,
    };
  }

  switch (tier) {
    case "high":
      return {
        tier: "high",
        pixelDensity: 0.68,
        maxWidth: 960,
        maxHeight: 640,
        idleFps: 24,
        wakeFps: 45,
        fallbackFps: 12,
        fallbackDensityScale: 0.28,
        fallbackTimeBudgetMs: 5,
        fastShader: false,
        workBudgetMs: 16,
        deltaBudgetMs: 75,
      };
    case "balanced":
      return {
        tier: "balanced",
        pixelDensity: 0.52,
        maxWidth: 720,
        maxHeight: 480,
        idleFps: 16,
        wakeFps: 30,
        fallbackFps: 8,
        fallbackDensityScale: 0.2,
        fallbackTimeBudgetMs: 4.5,
        fastShader: false,
        workBudgetMs: 22,
        deltaBudgetMs: 110,
      };
    case "low":
      return {
        tier: "low",
        pixelDensity: 0.42,
        maxWidth: 512,
        maxHeight: 360,
        idleFps: 8,
        wakeFps: 15,
        fallbackFps: 4,
        fallbackDensityScale: 0.14,
        fallbackTimeBudgetMs: 4,
        fastShader: true,
        workBudgetMs: 35,
        deltaBudgetMs: 190,
      };
    case "static":
      return {
        tier: "static",
        pixelDensity: 0.52,
        maxWidth: 720,
        maxHeight: 480,
        idleFps: 0,
        wakeFps: 0,
        fallbackFps: 0,
        fallbackDensityScale: 0.18,
        fallbackTimeBudgetMs: 5,
        fastShader: false,
        workBudgetMs: 35,
        deltaBudgetMs: 250,
      };
  }
}

export function getStage3dTierBudget(
  tier: RenderTier,
  isSoftwareRenderer = false,
): Stage3dTierBudget {
  if (isSoftwareRenderer) {
    if (tier === "static") {
      return {
        tier: "static",
        maxDpr: 0.5,
        targetFps: 0,
        cloudScale: 0.3,
        causticIntervalSec: 0.4,
        envRefreshInterval: 8,
        cloudQuality: "fast",
        enableReadbacks: false,
        workBudgetMs: 80,
        deltaBudgetMs: 360,
      };
    }
    return {
      tier: "low",
      maxDpr: 0.5,
      targetFps: 10,
      cloudScale: 0.32,
      causticIntervalSec: 0.25,
      envRefreshInterval: 6,
      cloudQuality: "fast",
      enableReadbacks: false,
      workBudgetMs: 75,
      deltaBudgetMs: 360,
    };
  }

  switch (tier) {
    case "high":
      return {
        tier: "high",
        maxDpr: 1.5,
        targetFps: 60,
        cloudScale: 0.5,
        causticIntervalSec: 0.05,
        envRefreshInterval: 3,
        cloudQuality: "balanced",
        enableReadbacks: true,
        workBudgetMs: 14,
        deltaBudgetMs: 65,
      };
    case "balanced":
      return {
        tier: "balanced",
        maxDpr: 1.0,
        targetFps: 30,
        cloudScale: 0.4,
        causticIntervalSec: 0.1,
        envRefreshInterval: 4,
        cloudQuality: "balanced",
        enableReadbacks: false,
        workBudgetMs: 22,
        deltaBudgetMs: 100,
      };
    case "low":
      return {
        tier: "low",
        maxDpr: 0.75,
        targetFps: 15,
        cloudScale: 0.32,
        causticIntervalSec: 0.2,
        envRefreshInterval: 6,
        cloudQuality: "fast",
        enableReadbacks: false,
        workBudgetMs: 36,
        deltaBudgetMs: 190,
      };
    case "static":
      return {
        tier: "static",
        maxDpr: 0.85,
        targetFps: 0,
        cloudScale: 0.36,
        causticIntervalSec: 0.25,
        envRefreshInterval: 8,
        cloudQuality: "fast",
        enableReadbacks: false,
        workBudgetMs: 40,
        deltaBudgetMs: 250,
      };
  }
}

export interface GovernorOptions {
  readonly initialTier: RenderTier;
  readonly isSoftwareRenderer?: boolean | undefined;
  readonly surface: "backdrop" | "stage3d";
  readonly warmupFrames?: number | undefined;
  readonly slowFramesToDemote?: number | undefined;
  readonly severeStallsToDemote?: number | undefined;
  readonly severeWorkMs?: number | undefined;
  readonly severeDeltaMs?: number | undefined;
  readonly maxTabGapMs?: number | undefined;
  readonly goodFramesToPromote?: number | undefined;
  readonly maxPromotions?: number | undefined;
}

export interface GovernorStepResult {
  readonly tier: RenderTier;
  readonly tierChanged: boolean;
  readonly shouldPause: boolean;
  readonly pausedByWatchdog: boolean;
}

/**
 * Deterministic runtime frame-time governor and anti-freeze circuit breaker.
 *
 * Monitors synchronous main-thread work time (`workMs`) and wall-clock frame
 * intervals (`frameDeltaMs`) after a brief shader-warmup window, ignoring
 * tab-background sleep gaps (`frameDeltaMs > maxTabGapMs`). Sustained budget
 * overruns or severe main-thread stalls monotonically step quality down
 * (`high -> balanced -> low -> static`) and pause continuous animation
 * before the browser can become unresponsive.
 */
export class AdaptiveFrameGovernor {
  readonly initialTier: RenderTier;
  readonly isSoftwareRenderer: boolean;
  readonly surface: "backdrop" | "stage3d";

  private tierValue: RenderTier;
  private warmupRemaining: number;
  private readonly slowFramesToDemote: number;
  private readonly severeStallsToDemote: number;
  private readonly severeWorkMs: number;
  private readonly severeDeltaMs: number;
  private readonly maxTabGapMs: number;
  private readonly goodFramesToPromote: number;
  private readonly maxPromotions: number;

  private consecutiveSlowFrames = 0;
  private consecutiveSevereStalls = 0;
  private consecutiveGoodFrames = 0;
  private promotions = 0;
  private demotionsCount = 0;
  private watchdogPaused = false;
  private emaWork = 0;
  private emaDelta = 16.7;

  constructor(opts: GovernorOptions) {
    this.initialTier = opts.initialTier;
    this.tierValue = opts.initialTier;
    this.isSoftwareRenderer = Boolean(opts.isSoftwareRenderer);
    this.surface = opts.surface;
    this.warmupRemaining = Math.max(0, Math.floor(opts.warmupFrames ?? (this.isSoftwareRenderer ? 1 : 3)));
    this.slowFramesToDemote = Math.max(2, Math.floor(opts.slowFramesToDemote ?? (this.isSoftwareRenderer ? 3 : 6)));
    this.severeStallsToDemote = Math.max(1, Math.floor(opts.severeStallsToDemote ?? (this.isSoftwareRenderer ? 1 : 2)));
    this.severeWorkMs = Math.max(40, opts.severeWorkMs ?? (this.isSoftwareRenderer ? 220 : 140));
    this.severeDeltaMs = Math.max(120, opts.severeDeltaMs ?? (this.isSoftwareRenderer ? 360 : 320));
    this.maxTabGapMs = Math.max(2000, opts.maxTabGapMs ?? 10_000);
    this.goodFramesToPromote = Math.max(30, Math.floor(opts.goodFramesToPromote ?? 120));
    this.maxPromotions = Math.max(0, Math.floor(opts.maxPromotions ?? (this.isSoftwareRenderer ? 0 : 1)));
  }

  get tier(): RenderTier {
    return this.tierValue;
  }

  get pausedByWatchdog(): boolean {
    return this.watchdogPaused;
  }

  get demotions(): number {
    return this.demotionsCount;
  }

  get emaWorkMs(): number {
    return this.emaWork;
  }

  get emaDeltaMs(): number {
    return this.emaDelta;
  }

  private currentBudgets(): { readonly workBudgetMs: number; readonly deltaBudgetMs: number } {
    return this.surface === "backdrop"
      ? getBackdropTierBudget(this.tierValue, this.isSoftwareRenderer)
      : getStage3dTierBudget(this.tierValue, this.isSoftwareRenderer);
  }

  /**
   * Records a completed frame's synchronous main-thread cost (`workMs`),
   * inter-frame interval (`frameDeltaMs`), and optional active target cadence
   * (`targetIntervalMs`, e.g. `1000 / targetFps`) so deliberately throttled
   * modes such as Canvas 2D fallback or idle pacing are measured relative to
   * their intended frame spacing rather than false-triggering demotions.
   * Negative or NaN readings sanitize to 0; `+Infinity` clamps to 60 s;
   * tab-resume gaps (`> maxTabGapMs`) are excluded from GPU-lag detection
   * while still counting genuine main-thread `workMs` stalls.
   */
  recordFrame(
    workMs: number,
    frameDeltaMs: number,
    targetIntervalMs?: number,
  ): GovernorStepResult {
    if (this.tierValue === "static") {
      return {
        tier: "static",
        tierChanged: false,
        shouldPause: true,
        pausedByWatchdog: this.watchdogPaused,
      };
    }

    const safeWork =
      workMs === Infinity
        ? 60_000
        : Number.isFinite(workMs) && workMs > 0
          ? Math.min(workMs, 60_000)
          : 0;
    const rawDelta = Number.isFinite(frameDeltaMs) && frameDeltaMs > 0 ? frameDeltaMs : 0;
    const isTabGap = rawDelta > this.maxTabGapMs;
    const safeDelta = isTabGap ? 0 : rawDelta;
    const expectedInterval =
      Number.isFinite(targetIntervalMs) && (targetIntervalMs as number) > 0
        ? Math.min(targetIntervalMs as number, this.maxTabGapMs * 0.5)
        : 0;

    this.emaWork = this.emaWork === 0 ? safeWork : this.emaWork * 0.8 + safeWork * 0.2;
    if (safeDelta > 0) {
      this.emaDelta = this.emaDelta * 0.8 + safeDelta * 0.2;
    }

    const { workBudgetMs, deltaBudgetMs } = this.currentBudgets();
    const effectiveDeltaBudget = Math.max(deltaBudgetMs, expectedInterval * 1.45 + 16);
    const effectiveSevereDelta = Math.max(this.severeDeltaMs, expectedInterval * 2.5 + 80);

    // Even during warmup, an extreme main-thread or GPU-process freeze is a real stall.
    const catastrophicWarmupFreeze =
      safeWork >= this.severeWorkMs * 2 ||
      (!isTabGap && safeDelta >= effectiveSevereDelta * 1.5);
    if (this.warmupRemaining > 0 && !catastrophicWarmupFreeze) {
      this.warmupRemaining -= 1;
      return {
        tier: this.tierValue,
        tierChanged: false,
        shouldPause: false,
        pausedByWatchdog: false,
      };
    }

    const isSevere =
      safeWork >= this.severeWorkMs ||
      (!isTabGap && safeDelta >= effectiveSevereDelta);
    const isSlow =
      isSevere ||
      safeWork > workBudgetMs ||
      (!isTabGap && safeDelta > effectiveDeltaBudget);

    if (isSevere) {
      this.consecutiveSevereStalls += 1;
      this.consecutiveSlowFrames += 1;
      this.consecutiveGoodFrames = 0;
    } else if (isSlow) {
      this.consecutiveSevereStalls = 0;
      this.consecutiveSlowFrames += 1;
      this.consecutiveGoodFrames = 0;
    } else {
      this.consecutiveSevereStalls = 0;
      this.consecutiveSlowFrames = 0;
      const goodDeltaCap = Math.max(deltaBudgetMs * 0.6, expectedInterval * 1.15 + 8);
      if (safeWork <= workBudgetMs * 0.55 && (!safeDelta || safeDelta <= goodDeltaCap)) {
        this.consecutiveGoodFrames += 1;
      } else {
        this.consecutiveGoodFrames = 0;
      }
    }

    if (
      this.consecutiveSevereStalls >= this.severeStallsToDemote ||
      this.consecutiveSlowFrames >= this.slowFramesToDemote
    ) {
      const prev = this.tierValue;
      this.tierValue = demoteRenderTier(prev);
      this.consecutiveSlowFrames = 0;
      this.consecutiveSevereStalls = 0;
      this.consecutiveGoodFrames = 0;
      this.demotionsCount += 1;
      if (this.tierValue === "static") {
        this.watchdogPaused = true;
      }
      return {
        tier: this.tierValue,
        tierChanged: this.tierValue !== prev,
        shouldPause: this.tierValue === "static",
        pausedByWatchdog: this.watchdogPaused,
      };
    }

    if (
      this.promotions < this.maxPromotions &&
      this.consecutiveGoodFrames >= this.goodFramesToPromote &&
      tierRank(this.tierValue) > tierRank(this.initialTier)
    ) {
      const prev = this.tierValue;
      const next = promoteRenderTier(prev, this.initialTier);
      if (next !== prev) {
        this.tierValue = next;
        this.promotions += 1;
        this.consecutiveGoodFrames = 0;
        return {
          tier: this.tierValue,
          tierChanged: true,
          shouldPause: false,
          pausedByWatchdog: false,
        };
      }
    }

    return {
      tier: this.tierValue,
      tierChanged: false,
      shouldPause: false,
      pausedByWatchdog: false,
    };
  }

  /**
   * Escalates immediately to `"static"` on unrecoverable GPU device loss,
   * repeated context loss, or render exceptions.
   */
  reportFatalGpuEvent(): GovernorStepResult {
    const changed = this.tierValue !== "static";
    this.tierValue = "static";
    this.watchdogPaused = true;
    this.consecutiveSlowFrames = 0;
    this.consecutiveSevereStalls = 0;
    this.consecutiveGoodFrames = 0;
    if (changed) this.demotionsCount += 1;
    return {
      tier: "static",
      tierChanged: changed,
      shouldPause: true,
      pausedByWatchdog: true,
    };
  }
}

/**
 * Yields back to the browser event loop between heavy startup steps so user
 * clicks, scrolling, and paint frames stay responsive while 3D stages boot.
 * Returns `false` if the caller cancelled while yielded.
 */
export function yieldToMain(guard?: { readonly cancelled: boolean }): Promise<boolean> {
  if (guard?.cancelled) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const finish = () => resolve(!guard?.cancelled);
    if (typeof MessageChannel !== "undefined") {
      try {
        const ch = new MessageChannel();
        ch.port1.onmessage = finish;
        ch.port2.postMessage(0);
        return;
      } catch {
        // fall through to setTimeout
      }
    }
    setTimeout(finish, 0);
  });
}
