// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Frozen contracts for @vaportown/mockups — deterministic 2D + WebGL 3D
 * Rex terminal & AI coding agent TUI mockups.
 *
 * Pure data & types only. Zero DOM, zero Three.js, zero I/O.
 */

export type ThemeMode = "dark" | "light";

export interface TerminalTheme {
  readonly id: string;
  readonly name: string;
  readonly family: string;
  readonly mode: ThemeMode;
  /** Outer Rex window chrome & tab bar */
  readonly chromeBg: string;
  readonly chromeBorder: string;
  /** Pane canvas & elevated sub-panels */
  readonly bg: string;
  readonly surface: string;
  readonly selection: string;
  readonly border: string;
  /** Typography */
  readonly fg: string;
  readonly muted: string;
  readonly cursor: string;
  /** Semantic & OSC 7501 status colors */
  readonly accent: string;
  readonly ok: string;
  readonly warn: string;
  readonly err: string;
  readonly info: string;
  /** Provider identity colors */
  readonly claude: string;
  readonly codex: string;
  readonly agy: string;
  /** 3D stage backdrop & hardware bezel tint */
  readonly stageBg: string;
  readonly bezel: string;
}

export type Osc7501State = "error" | "done" | "blocked" | "working" | "idle";

export type TuiKind = "agy" | "codex" | "vapor" | "claude";

export interface ClaudeMessage {
  readonly tone?: "default" | "ok" | "warn" | "err" | "accent" | undefined;
  readonly label?: string | undefined;
  readonly text: string;
  readonly role: "user" | "assistant" | "tool" | "system";
}

export interface ClaudeTuiState {
  readonly statusBanner?:
    | {
        readonly tone: "accent" | "ok" | "warn" | "err";
        readonly text: string;
      }
    | undefined;
  readonly inputDraft: string;
  readonly model: string;
  readonly contextPct: number;
  readonly account: string;
  readonly branch: string;
  readonly kind: "claude";
  readonly costUsd: string;
  readonly messages: readonly ClaudeMessage[];
  readonly cursorVisible: boolean;
}

export interface CodexDiffLine {
  readonly kind: "ctx" | "add" | "del" | "hunk";
  readonly text: string;
}

export interface CodexTuiState {
  readonly prompt: string;
  /** A read-only turn shows the agent's reply in place of an edit and test run. */
  readonly reply?: string;
  readonly account: string;
  readonly resetBanner?:
    | {
        readonly tone: "accent" | "ok" | "warn";
        readonly text: string;
      }
    | undefined;
  readonly resetCreditAvailable: boolean;
  readonly filePath: string;
  readonly model: string;
  readonly quota5hPct: number;
  readonly diff: readonly CodexDiffLine[];
  readonly kind: "codex";
  readonly turnLabel: string;
}

export interface AgyStep {
  readonly title: string;
  readonly status: "done" | "active" | "pending";
}

export interface AgyTuiState {
  readonly kind: "agy";
  readonly account: string;
  readonly model: string;
  readonly quotaPct: number;
  readonly logLines: readonly string[];
  readonly steps: readonly AgyStep[];
  readonly activeTool: string;
}

export interface VaporPoolRow {
  readonly lease: string;
  readonly accountId: string;
  readonly readiness: "READY" | "ACTIVE" | "LIMITED" | "RESETTING";
  readonly used5hPct: number;
  readonly used7dPct: number;
  readonly provider: "claude" | "codex" | "agy";
  readonly selected?: boolean | undefined;
}

export interface VaporTuiState {
  readonly kind: "vapor";
  readonly daemonAddr: string;
  readonly pooledUsedPct: number;
  readonly totalAccounts: number;
  readonly activeSessions: number;
  readonly swapEpoch: number;
  readonly rows: readonly VaporPoolRow[];
  readonly readyAccounts: number;
  readonly lastEvent: string;
}

export type PaneTuiState =
  | ClaudeTuiState
  | CodexTuiState
  | AgyTuiState
  | VaporTuiState;

export interface RexPane {
  readonly osc7501: Osc7501State;
  readonly command: string;
  readonly title: string;
  readonly tui: PaneTuiState;
  readonly id: string;
  readonly oscDetail?: string | undefined;
  readonly focused?: boolean | undefined;
}

export interface RexTab {
  readonly osc7501: Osc7501State;
  readonly id: string;
  readonly label: string;
  readonly active?: boolean | undefined;
}

export type RexLayout = "split-3" | "single" | "grid-2x2" | "split-v";

export interface MenubarUsageBar {
  readonly provider: "claude" | "codex" | "agy";
  /** Remaining quota 0..100 (drains down and snaps back on account rotation). */
  readonly remainingPct: number;
  readonly rotating?: boolean | undefined;
}

export interface VaporMenubarTask {
  readonly repo: string;
  readonly age: string;
  readonly justArrived?: boolean | undefined;
  readonly provider: "claude" | "codex" | "agy";
  readonly model: string;
  readonly slug: string;
}

export interface VaporMenubarAccount {
  readonly used7dPct?: number | undefined;
  readonly statusTone: "ok" | "warn";
  readonly activeLabel?: string | undefined;
  readonly used5hPct?: number | undefined;
  readonly claimReset?: boolean | undefined;
  readonly provider: "claude" | "codex" | "agy";
  readonly name: string;
  readonly used5hWarn?: string | undefined;
}

export interface VaporMenubarState {
  readonly promptDraft: string;
  readonly promptPlaceholder: string;
  readonly cursorVisible: boolean;
  readonly repo: string;
  readonly provider: "claude" | "codex" | "agy";
  readonly sendPressed: boolean;
  readonly needsYou?:
    | {
        readonly slug: string;
        readonly detail: string;
        readonly age: string;
      }
    | undefined;
  readonly working: readonly VaporMenubarTask[];
  readonly accounts: readonly VaporMenubarAccount[];
  readonly readyCount: number;
  readonly syncedAgo: string;
  readonly homeBadgeCount: number;
  /** Optional 0..1 macOS popover open/close animation progress (defaults to 1). */
  readonly openProgress?: number | undefined;
}

export interface EvaluatedScene {
  readonly scenarioId: string;
  readonly timeMs: number;
  readonly durationMs: number;
  readonly progress: number;
  readonly phaseLabel: string;
  readonly hostLabel: string;
  readonly layout: RexLayout;
  readonly tabs: readonly RexTab[];
  readonly panes: readonly RexPane[];
  readonly coastalStep?: import("./coastal-story.js").CoastalStep | undefined;
  /** Optional open Vapor macOS menubar popover hovering over Rex */
  readonly menubar?: VaporMenubarState | undefined;
  /** Optional live-draining subscription quota bars in the macOS menu bar */
  readonly menubarUsageBars?: readonly MenubarUsageBar[] | undefined;
  /** Optional exaggerated account-pool badge next to the menu bar usage bars (e.g. "×18") */
  readonly menubarPoolBadge?: string | undefined;
  /** Optional floating annotation pill (rendered in Z-depth in 3D, overlay in 2D) */
  readonly callout?:
    | {
        readonly tone: "accent" | "ok" | "warn";
        readonly title: string;
        readonly detail: string;
      }
    | undefined;
  /** Monotonic hash/key that changes only when visual state changes (for WebGL dirty uploads) */
  readonly revisionKey: string;
}

export interface ScenarioMetadata {
  readonly subtitle: string;
  readonly durationMs: number;
  readonly id: string;
  readonly title: string;
}

export interface ScenarioDefinition extends ScenarioMetadata {
  readonly evaluate: (timeMs: number) => EvaluatedScene;
}

export type CameraPreset = "hero" | "front" | "side" | "isometric";
export type RenderMode = "2d" | "3d";
