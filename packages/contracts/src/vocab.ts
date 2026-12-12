// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Extensible multi-discipline technical vocabulary contracts for vapor.town/vocab.
 *
 * Design Engineering is the first populated discipline. Software Engineering
 * plugs into the same schema, routing, Markdown twin compiler, DefinedTermSet
 * JSON-LD, /llms.txt index, and installable SKILL.md without structural changes.
 */

export type VocabDisciplineId = "design" | "software";

export type DesignPillarId =
  | "surface"
  | "components"
  | "defects"
  | "motion"
  | "layout"
  | "interaction";

export type SoftwarePillarId =
  | "architecture"
  | "distributed"
  | "verification"
  | "concurrency"
  | "performance";

export type VocabPillarId = DesignPillarId | SoftwarePillarId;

export interface VocabDisciplineMeta {
  readonly pillars: readonly VocabPillarId[];
  readonly shortLabel: string;
  readonly label: string;
  readonly description: string;
  readonly id: VocabDisciplineId;
}

export interface VocabPillarMeta {
  readonly discipline: VocabDisciplineId;
  readonly label: string;
  readonly shortLabel: string;
  readonly id: VocabPillarId;
  readonly description: string;
}

/** Real vlint finding kinds plus tracked roadmap checks for coverage accounting. */
export type RaFindingId =
  | "reduced-motion"
  | "small-target"
  | "contrast"
  | "overlap"
  | "edge-sliver"
  | "blank"
  | "cut-off"
  | "page-scroll"
  | "no-name"
  | "covered"
  | "console"
  | "layout-shift"
  | "spill"
  | "document"
  | "focus-trap"
  | "focus-ring"
  | "uneven-gutter"
  | "combobox"
  | "safe-area"
  | "expect"
  | "image"
  | "off-center";

export type RaCoverageStatus = "enforced" | "journey-expect" | "planned";

export interface VocabRaRuleRef {
  readonly status: RaCoverageStatus;
  readonly defectLabel: string;
  readonly finding: RaFindingId;
  readonly expectedSignal: string;
}

export interface VocabAnatomyPart {
  readonly id: string;
  readonly label: string;
  readonly role: string;
}

export interface VocabPromptPair {
  readonly vague: string;
  readonly precise: string;
  readonly verifyCmd: string;
}

export interface VocabFaqItem {
  readonly q: string;
  readonly a: string;
}

export interface VocabConfusionLink {
  readonly slug: string;
  readonly difference: string;
}

export type VocabSpecimenKind =
  | "defect-off-center"
  | "negative-space"
  | "accordion"
  | "drawer"
  | "defect-overlap"
  | "defect-contrast"
  | "defect-covered"
  | "defect-no-name"
  | "defect-cls"
  | "masonry"
  | "focus-trap"
  | "switch"
  | "defect-cut-off"
  | "holy-grail"
  | "radius-nesting"
  | "bottom-sheet"
  | "contrast-surface"
  | "elevation"
  | "defect-combobox"
  | "segmented-control"
  | "avatar"
  | "motion-easing"
  | "dropzone"
  | "focus-ring"
  | "tree-view"
  | "empty-state"
  | "container-query"
  | "dropdown-menu"
  | "modal-dialog"
  | "defect-small-target"
  | "motion-stagger"
  | "data-table"
  | "defect-page-scroll"
  | "toast"
  | "surface-tokens"
  | "split-view"
  | "card"
  | "tabs"
  | "badge"
  | "chip"
  | "defect-image"
  | "combobox"
  | "popover"
  | "stacking-context"
  | "progress-bar"
  | "motion-shared"
  | "sticky-fixed"
  | "destructive-guard"
  | "pagination"
  | "defect-spill"
  | "defect-edge-sliver"
  | "checkbox-radio"
  | "aspect-ratio"
  | "command-palette"
  | "motion-spring"
  | "alert-banner"
  | "stepper"
  | "subgrid"
  | "defect-uneven-gutter"
  | "keyboard-roving"
  | "flex-truncation"
  | "affordance"
  | "breadcrumb"
  | "optical-alignment"
  | "text-wrap"
  | "skeleton"
  | "scroll-snap"
  | "hairline-border"
  | "safe-area"
  | "motion-reduced"
  | "baseline-grid"
  | "bento-grid"
  | "tabular-numerals"
  | "touch-target"
  | "tooltip";

export interface VocabTerm {
  readonly discipline: VocabDisciplineId;
  readonly pillar: VocabPillarId;
  readonly term: string;
  readonly whenNotToUse: readonly string[];
  readonly primaryKeyword: string;
  readonly cssPrimitives?: readonly string[];
  readonly anatomy: readonly VocabAnatomyPart[];
  readonly confusedWith: readonly VocabConfusionLink[];
  readonly raRules: readonly VocabRaRuleRef[];
  readonly uiComponent?: string;
  readonly faq: readonly VocabFaqItem[];
  readonly tokensUsed: readonly string[];
  readonly slug: string;
  readonly agentPrompts: VocabPromptPair;
  readonly summary: string;
  readonly whenToUse: readonly string[];
  readonly secondaryKeywords?: readonly string[];
  readonly specimenKind: VocabSpecimenKind;
  readonly aka: readonly string[];
}

export interface VocabComparisonRow {
  readonly criterion: string;
  readonly left: string;
  readonly right: string;
}

export interface VocabComparison {
  readonly faq: readonly VocabFaqItem[];
  readonly decisionRule: string;
  readonly discipline: VocabDisciplineId;
  readonly agentPrompt: VocabPromptPair;
  readonly slug: string;
  readonly summary: string;
  readonly primaryKeyword: string;
  readonly title: string;
  readonly leftSlug: string;
  readonly matrix: readonly VocabComparisonRow[];
  readonly rightSlug: string;
}

export interface VocabValidationError {
  readonly scope: string;
  readonly message: string;
}

export interface RaCoverageRow {
  readonly status: RaCoverageStatus;
  readonly finding: RaFindingId;
  readonly termCount: number;
  readonly sampleSlugs: readonly string[];
}

export const VOCAB_DISCIPLINES: readonly VocabDisciplineMeta[] = [
  {
    id: "design",
    label: "Design Engineering",
    shortLabel: "Design",
    description:
      "UI primitives, layout geometry, motion physics, surface craft, interaction accessibility, and deterministic vlint visual defects.",
    pillars: ["components", "layout", "motion", "surface", "interaction", "defects"],
  },
  {
    id: "software",
    label: "Software Engineering",
    shortLabel: "Software",
    description:
      "Extensible vocabulary track for concurrency, distributed systems, formal verification, architecture, and systems performance.",
    pillars: ["concurrency", "distributed", "verification", "architecture", "performance"],
  },
];

export const VOCAB_PILLARS: readonly VocabPillarMeta[] = [
  {
    id: "components",
    discipline: "design",
    label: "Components and Primitives",
    shortLabel: "Components",
    description: "Interactive UI controls, overlays, navigation structures, and feedback surfaces backed by @vaportown/ui.",
  },
  {
    id: "layout",
    discipline: "design",
    label: "Layout, Geometry, and Positioning",
    shortLabel: "Layout",
    description: "Spatial grids, CSS positioning contexts, truncation, safe areas, and responsive collapse rules.",
  },
  {
    id: "motion",
    discipline: "design",
    label: "Motion and Microinteractions",
    shortLabel: "Motion",
    description: "Easing curves, spring physics, shared transitions, choreography, and reduced-motion discipline.",
  },
  {
    id: "surface",
    discipline: "design",
    label: "Typography, Surface, and Color",
    shortLabel: "Surface",
    description: "Design tokens, optical alignment, tabular numerals, elevation, hairline borders, and painted contrast.",
  },
  {
    id: "interaction",
    discipline: "design",
    label: "Interaction, Affordance, and Accessibility",
    shortLabel: "Interaction",
    description: "Affordances, signifiers, focus management, keyboard roving, touch targets, and destructive guards.",
  },
  {
    id: "defects",
    discipline: "design",
    label: "Visual Defects and vlint Lint Taxonomy",
    shortLabel: "Defects & vlint",
    description: "Failure modes coding agents introduce in CSS and DOM layout, mapped directly to deterministic vlint findings.",
  },
  {
    id: "concurrency",
    discipline: "software",
    label: "Concurrency and Scheduling",
    shortLabel: "Concurrency",
    description: "Locks, leases, backpressure, structured concurrency, and race-condition terminology.",
  },
  {
    id: "distributed",
    discipline: "software",
    label: "Distributed Systems",
    shortLabel: "Distributed",
    description: "Consistency models, idempotency, causal clocks, consensus, and partition behavior.",
  },
  {
    id: "verification",
    discipline: "software",
    label: "Verification and Testing",
    shortLabel: "Verification",
    description: "Property-based testing, deterministic simulation, model checking, and machine-checked proofs.",
  },
  {
    id: "architecture",
    discipline: "software",
    label: "Architecture and Boundaries",
    shortLabel: "Architecture",
    description: "Hexagonal ports, state machines, schema evolution, and failure isolation.",
  },
  {
    id: "performance",
    discipline: "software",
    label: "Performance and Budgets",
    shortLabel: "Performance",
    description: "Tail latency, memory layout, bundle budgets, and rendering throughput.",
  },
];

export const RA_ENFORCED_FINDINGS: ReadonlySet<RaFindingId> = new Set([
  "page-scroll",
  "cut-off",
  "spill",
  "overlap",
  "off-center",
  "uneven-gutter",
  "edge-sliver",
  "covered",
  "contrast",
  "small-target",
  "combobox",
  "no-name",
  "image",
  "blank",
  "document",
  "console",
  "expect",
]);

export function vocabTermPath(term: Pick<VocabTerm, "slug" | "pillar">): string {
  return term.pillar === "defects" ? `/vocab/defects/${term.slug}` : `/vocab/${term.slug}`;
}

export function vocabTermMdPath(term: Pick<VocabTerm, "slug" | "pillar">): string {
  return `${vocabTermPath(term)}.md`;
}

export function vocabComparisonPath(slug: string): string {
  return `/vocab/compare/${slug}`;
}

export function vocabComparisonMdPath(slug: string): string {
  return `/vocab/compare/${slug}.md`;
}
