// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Source: https://github.com/vaportown/vapor-diagrams (src/types.ts)
import type { IconMode, IconName } from "./icons";
import type { ToneName, VaporThemeName } from "./tokens";

export interface DiagramSubcard {
  readonly tone?: ToneName;
  readonly lines: readonly string[];
  readonly icon?: IconName;
  readonly title: string;
  readonly badge?: string;
}

export interface DiagramRow {
  readonly tone?: ToneName;
  readonly icon?: IconName;
  readonly label: string;
  readonly meta?: string;
}

export interface DiagramCard {
  readonly icon?: IconName;
  readonly rows?: readonly DiagramRow[];
  readonly accent?: boolean;
  readonly subtitle?: string;
  readonly eyebrow?: string;
  readonly id: string;
  readonly subcards?: readonly DiagramSubcard[];
  readonly title: string;
  readonly tone?: ToneName;
}

export interface DiagramColumn {
  readonly id: string;
  /** Optional relative width weight (default: 1). */
  readonly flex?: number;
  /** Optional explicit pixel width override. */
  readonly width?: number;
  readonly cards: readonly DiagramCard[];
}

export type AnchorSide = "top" | "bottom" | "right" | "left";

export interface DiagramArrow {
  /** Card ID or Column ID of source. */
  readonly from: string;
  /** Card ID or Column ID of destination. */
  readonly to: string;
  readonly label?: string;
  readonly sublabel?: string;
  readonly tone?: ToneName;
  readonly dashed?: boolean;
  readonly bidirectional?: boolean;
  readonly fromSide?: AnchorSide;
  readonly toSide?: AnchorSide;
}

export interface DiagramFooterItem {
  readonly label: string;
  readonly tone?: ToneName;
  readonly icon?: IconName;
  readonly detail?: string;
}

export interface DiagramFooter {
  readonly eyebrow?: string;
  readonly items: readonly DiagramFooterItem[];
}

export interface DiagramSpec {
  readonly id: string;
  readonly eyebrow: string;
  readonly headerBadge?: string;
  readonly ariaLabel: string;
  /** Target SVG width in px (default: 960). */
  readonly width?: number;
  /** Minimum SVG height in px (default: 440; auto-expands if content requires more). */
  readonly height?: number;
  readonly columns: readonly DiagramColumn[];
  readonly arrows?: readonly DiagramArrow[];
  readonly footer?: DiagramFooter;
}

export interface RenderDiagramOptions {
  readonly theme?: VaporThemeName;
  readonly iconMode?: IconMode;
}
