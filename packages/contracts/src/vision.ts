// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export type VisionPromptProvider = "antigravity" | "codex" | "claude";

export type VisionThemeId =
  | "symbiosis-and-field"
  | "homebrew-and-harnesses"
  | "malleable-software"
  | "rigor-at-velocity"
  | "missions-and-cities"
  | "workflows-and-p2p"
  | "vapor-town-and-play";

export type VisionDeliveryStatus = "shipped" | "specified" | "horizon";

export type VisionLineageEraId =
  | "pioneers"
  | "homebrew-and-media"
  | "local-first-and-agents"
  | "cities-of-intelligence";

export interface VisionThemeMeta {
  readonly id: VisionThemeId;
  readonly label: string;
  readonly shortLabel: string;
  readonly summary: string;
}

export interface VisionSourceDoc {
  readonly id: string;
  readonly repo: string;
  readonly githubSlug: string;
  readonly path: string;
  readonly url: string;
  readonly title: string;
  readonly theme: VisionThemeId;
  readonly role: "constitution" | "decision" | "architecture" | "simulation" | "editorial";
  readonly summary: string;
  readonly status: VisionDeliveryStatus;
  readonly lastSeenSha?: string;
}

export interface VisionPromptRecord {
  readonly id: string;
  readonly timestamp: string;
  readonly timestampMs: number;
  readonly provider: VisionPromptProvider;
  readonly sessionAlias: string;
  readonly words: number;
  readonly theme: VisionThemeId;
  readonly title: string;
  readonly sourceKind: "prompt" | "conversation";
  readonly verbatimQuote: string;
  readonly agentInterpretation: string;
  readonly shippedOutcome: string;
  readonly linkedSourceIds: readonly string[];
  readonly linkedThesisIds: readonly string[];
}

export interface VisionLineageNode {
  readonly id: string;
  readonly year: number;
  readonly yearLabel: string;
  readonly era: VisionLineageEraId;
  readonly thinker: string;
  readonly work: string;
  readonly url?: string;
  readonly coreIdea: string;
  readonly vaporInheritance: string;
  readonly horizonExtension: string;
  readonly linkedThesisId: string;
}

export interface VisionMarginNote {
  readonly id: string;
  readonly label: string;
  readonly body: string;
}

export interface VisionThesis {
  readonly id: string;
  readonly index: string;
  readonly theme: VisionThemeId;
  readonly title: string;
  readonly claim: string;
  readonly narrative: readonly string[];
  readonly marginNote: VisionMarginNote;
  readonly homebrewBenchNote: string;
  readonly linkedPromptIds: readonly string[];
  readonly linkedSourceIds: readonly string[];
  readonly linkedLineageIds: readonly string[];
}

export interface VisionHorizonRow {
  readonly id: string;
  readonly capability: string;
  readonly surface: string;
  readonly status: VisionDeliveryStatus;
  readonly todayDetail: string;
  readonly horizonDetail: string;
  readonly sourceId: string;
}

export interface VisionMissionStage {
  readonly step: string;
  readonly actor: "daemon" | "agent" | "checker" | "person";
  readonly command: string;
  readonly verification: string;
}

export interface VisionMissionSpec {
  readonly missionId: string;
  readonly targetRoute: "/buildlog" | "/vision";
  readonly title: string;
  readonly workClass: "taste" | "complex" | "routine";
  readonly wakeEventKey: string;
  readonly dailyFuel: number;
  readonly capacityFuel: number;
  readonly estimateFuel: number;
  readonly summary: string;
  readonly briefCommand: string;
  readonly stages: readonly VisionMissionStage[];
  readonly forumEscalation: string;
}

export interface VisionManifestoFile {
  readonly schemaVersion: 1;
  readonly meta: {
    readonly title: string;
    readonly subtitle: string;
    readonly belief: string;
    readonly homebrewPreamble: string;
    readonly interpreterNote: string;
    readonly updatedAt: string;
  };
  readonly themes: readonly VisionThemeMeta[];
  readonly missionSubstrate: readonly VisionMissionSpec[];
  readonly theses: readonly VisionThesis[];
  readonly ledger: readonly VisionHorizonRow[];
}

export interface VisionStats {
  readonly totalTheses: number;
  readonly totalPrompts: number;
  readonly totalPromptWords: number;
  readonly totalSources: number;
  readonly totalRepos: number;
  readonly totalLineageNodes: number;
  readonly lineageSpanYears: number;
  readonly totalMissions: number;
  readonly shippedRows: number;
  readonly specifiedRows: number;
  readonly horizonRows: number;
  readonly earliestPromptAt: string;
  readonly latestPromptAt: string;
}

export interface VisionDataset {
  readonly schemaVersion: 1;
  readonly meta: VisionManifestoFile["meta"];
  readonly stats: VisionStats;
  readonly themes: readonly VisionThemeMeta[];
  readonly missionSubstrate: readonly VisionMissionSpec[];
  readonly theses: readonly VisionThesis[];
  readonly lineage: readonly VisionLineageNode[];
  readonly prompts: readonly VisionPromptRecord[];
  readonly sources: readonly VisionSourceDoc[];
  readonly ledger: readonly VisionHorizonRow[];
}
