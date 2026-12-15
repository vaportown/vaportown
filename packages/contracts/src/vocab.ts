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

/** Keep these names in sync with the findings in the installed vlint reference. */
const findingIds = [
  "page-scroll", "cut-off", "spill", "overlap", "off-center", "uneven-gutter", "edge-sliver",
  "band-alignment", "floating-footer", "detached-heading", "sticky-gap", "covered",
  "contrast", "small-target", "combobox", "panel", "no-name", "image", "blank", "document",
  "error-overlay", "console", "request", "outside", "load", "busy", "expect", "steps",
] as const;

export type VlintFindingId = (typeof findingIds)[number];
export const VLINT_ENFORCED_FINDINGS: ReadonlySet<VlintFindingId> = new Set(findingIds);
export type VlintCoverageStatus = "enforced";

export interface VocabSource {
  readonly title: string;
  readonly href: string;
}

export interface VocabVlintRuleRef {
  readonly status: VlintCoverageStatus;
  readonly defectLabel: string;
  readonly finding: VlintFindingId;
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
  readonly vlintRules: readonly VocabVlintRuleRef[];
  readonly sources: readonly VocabSource[];
  readonly faq: readonly VocabFaqItem[];
  readonly manualCheck: string;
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
  readonly tryExamples: string;
  readonly faq: readonly VocabFaqItem[];
  readonly decisionRule: string;
  readonly manualCheck: string;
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

export interface VlintCoverageRow {
  readonly status: VlintCoverageStatus;
  readonly finding: VlintFindingId;
  readonly termCount: number;
  readonly sampleSlugs: readonly string[];
}

export const VOCAB_DISCIPLINES: readonly VocabDisciplineMeta[] = [
  {
    id: "design",
    label: "Design engineering",
    shortLabel: "Design",
    description:
      "Learn how a control behaves, what to ask for in a review, and how to test the result.",
    pillars: ["components", "layout", "motion", "surface", "interaction", "defects"],
  },
  {
    id: "software",
    label: "Software engineering",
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
    label: "Components and controls",
    shortLabel: "Components",
    description: "Choose a control for a particular task. Trace what happens when someone opens it, changes a value, or leaves.",
  },
  {
    id: "layout",
    discipline: "design",
    label: "Layout and positioning",
    shortLabel: "Layout",
    description: "Follow the space from a grid down to the longest word in a row. See what moves when the page scrolls.",
  },
  {
    id: "motion",
    discipline: "design",
    label: "Motion and animation",
    shortLabel: "Motion",
    description: "Plan a transition, interrupt it halfway through, and check the result with reduced motion.",
  },
  {
    id: "surface",
    discipline: "design",
    label: "Type and color",
    shortLabel: "Type and color",
    description: "See how the background changes a label’s contrast and why a column of prices can move as you read it.",
  },
  {
    id: "interaction",
    discipline: "design",
    label: "Interaction and accessibility",
    shortLabel: "Interaction",
    description: "Try a task with a keyboard or a finger. Decide where focus should go and how someone could undo a mistake.",
  },
  {
    id: "defects",
    discipline: "design",
    label: "Diagnose a UI defect",
    shortLabel: "Defects",
    description: "Start from a symptom such as missing text or a blocked button. Measure the cause and test a repair.",
  },
  {
    id: "concurrency",
    discipline: "software",
    label: "Concurrency and scheduling",
    shortLabel: "Concurrency",
    description: "Locks, leases, backpressure, structured concurrency, and race-condition terminology.",
  },
  {
    id: "distributed",
    discipline: "software",
    label: "Distributed systems",
    shortLabel: "Distributed",
    description: "Consistency models, idempotency, causal clocks, consensus, and partition behavior.",
  },
  {
    id: "verification",
    discipline: "software",
    label: "Verification and testing",
    shortLabel: "Verification",
    description: "Property-based testing, deterministic simulation, model checking, and machine-checked proofs.",
  },
  {
    id: "architecture",
    discipline: "software",
    label: "Architecture and boundaries",
    shortLabel: "Architecture",
    description: "Hexagonal ports, state machines, schema evolution, and failure isolation.",
  },
  {
    id: "performance",
    discipline: "software",
    label: "Performance and budgets",
    shortLabel: "Performance",
    description: "Tail latency, memory layout, bundle budgets, and rendering throughput.",
  },
];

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
