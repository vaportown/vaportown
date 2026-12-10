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
  | "components"
  | "layout"
  | "motion"
  | "surface"
  | "interaction"
  | "defects";

export type SoftwarePillarId =
  | "concurrency"
  | "distributed"
  | "verification"
  | "architecture"
  | "performance";

export type VocabPillarId = DesignPillarId | SoftwarePillarId;

export interface VocabDisciplineMeta {
  readonly id: VocabDisciplineId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly pillars: readonly VocabPillarId[];
}

export interface VocabPillarMeta {
  readonly id: VocabPillarId;
  readonly discipline: VocabDisciplineId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
}

/** Real ra v0.5.0 finding kinds plus tracked roadmap checks for coverage accounting. */
export type RaFindingId =
  | "page-scroll"
  | "cut-off"
  | "spill"
  | "overlap"
  | "off-center"
  | "uneven-gutter"
  | "edge-sliver"
  | "covered"
  | "contrast"
  | "small-target"
  | "combobox"
  | "no-name"
  | "image"
  | "blank"
  | "document"
  | "console"
  | "expect"
  | "focus-trap"
  | "focus-ring"
  | "layout-shift"
  | "safe-area"
  | "reduced-motion";

export type RaCoverageStatus = "enforced" | "journey-expect" | "planned";

export interface VocabRaRuleRef {
  readonly finding: RaFindingId;
  readonly status: RaCoverageStatus;
  readonly defectLabel: string;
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
  | "popover"
  | "tooltip"
  | "modal-dialog"
  | "drawer"
  | "bottom-sheet"
  | "command-palette"
  | "segmented-control"
  | "combobox"
  | "accordion"
  | "tabs"
  | "toast"
  | "alert-banner"
  | "skeleton"
  | "empty-state"
  | "breadcrumb"
  | "stepper"
  | "chip"
  | "badge"
  | "split-view"
  | "tree-view"
  | "data-table"
  | "dropdown-menu"
  | "switch"
  | "checkbox-radio"
  | "progress-bar"
  | "pagination"
  | "avatar"
  | "dropzone"
  | "card"
  | "bento-grid"
  | "holy-grail"
  | "masonry"
  | "sticky-fixed"
  | "stacking-context"
  | "subgrid"
  | "container-query"
  | "flex-truncation"
  | "safe-area"
  | "negative-space"
  | "aspect-ratio"
  | "scroll-snap"
  | "baseline-grid"
  | "motion-easing"
  | "motion-spring"
  | "motion-stagger"
  | "motion-shared"
  | "motion-reduced"
  | "surface-tokens"
  | "optical-alignment"
  | "tabular-numerals"
  | "text-wrap"
  | "hairline-border"
  | "elevation"
  | "contrast-surface"
  | "focus-ring"
  | "radius-nesting"
  | "affordance"
  | "touch-target"
  | "focus-trap"
  | "keyboard-roving"
  | "destructive-guard"
  | "defect-page-scroll"
  | "defect-cut-off"
  | "defect-spill"
  | "defect-overlap"
  | "defect-off-center"
  | "defect-uneven-gutter"
  | "defect-edge-sliver"
  | "defect-covered"
  | "defect-contrast"
  | "defect-small-target"
  | "defect-no-name"
  | "defect-image"
  | "defect-combobox"
  | "defect-cls";

export interface VocabTerm {
  readonly slug: string;
  readonly term: string;
  readonly aka: readonly string[];
  readonly discipline: VocabDisciplineId;
  readonly pillar: VocabPillarId;
  readonly summary: string;
  readonly whenToUse: readonly string[];
  readonly whenNotToUse: readonly string[];
  readonly anatomy: readonly VocabAnatomyPart[];
  readonly confusedWith: readonly VocabConfusionLink[];
  readonly agentPrompts: VocabPromptPair;
  readonly raRules: readonly VocabRaRuleRef[];
  readonly specimenKind: VocabSpecimenKind;
  readonly uiComponent?: string;
  readonly tokensUsed: readonly string[];
  readonly cssPrimitives?: readonly string[];
  readonly faq: readonly VocabFaqItem[];
  readonly primaryKeyword: string;
  readonly secondaryKeywords?: readonly string[];
}

export interface VocabComparisonRow {
  readonly criterion: string;
  readonly left: string;
  readonly right: string;
}

export interface VocabComparison {
  readonly slug: string;
  readonly title: string;
  readonly discipline: VocabDisciplineId;
  readonly leftSlug: string;
  readonly rightSlug: string;
  readonly summary: string;
  readonly decisionRule: string;
  readonly matrix: readonly VocabComparisonRow[];
  readonly agentPrompt: VocabPromptPair;
  readonly faq: readonly VocabFaqItem[];
  readonly primaryKeyword: string;
}

export interface VocabValidationError {
  readonly scope: string;
  readonly message: string;
}

export interface RaCoverageRow {
  readonly finding: RaFindingId;
  readonly status: RaCoverageStatus;
  readonly termCount: number;
  readonly sampleSlugs: readonly string[];
}

export const VOCAB_DISCIPLINES: readonly VocabDisciplineMeta[] = [
  {
    id: "design",
    label: "Design Engineering",
    shortLabel: "Design",
    description:
      "UI primitives, layout geometry, motion physics, surface craft, interaction accessibility, and deterministic ra visual defects.",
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
    label: "Visual Defects and ra Lint Taxonomy",
    shortLabel: "Defects & ra",
    description: "Failure modes coding agents introduce in CSS and DOM layout, mapped directly to deterministic ra findings.",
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
