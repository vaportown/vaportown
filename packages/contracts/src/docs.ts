// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface DocTerminalBlock {
  readonly title: string;
  readonly commands: readonly string[];
}

export interface DocCodeBlock {
  readonly title?: string;
  readonly lang: string;
  readonly code: string;
}

export interface DocDiagramBlock {
  readonly title: string;
  readonly chart: string;
}

export interface DocTable {
  /** Zero-based column of literal shell commands to show with Copy buttons. */
  readonly commandColumn?: number;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface SetupPrompt {
  readonly title: string;
  readonly prompt: string;
}

export interface DocSection {
  readonly setup?: readonly SetupPrompt[];
  readonly bullets?: readonly string[];
  readonly callout?: string;
  readonly diagram?: DocDiagramBlock;
  readonly codeBlocks?: readonly DocCodeBlock[];
  readonly id: string;
  readonly paragraphs: readonly string[];
  readonly heading: string;
  readonly terminal?: DocTerminalBlock;
  readonly table?: DocTable;
  readonly markdown?: string;
}

export interface DocPage {
  readonly group: "Overview" | "Architecture" | "Verification" | "Operations";
  readonly sections: readonly DocSection[];
  readonly navLabel: string;
  readonly title: string;
  readonly path: string;
  readonly eyebrow: string;
  readonly description: string;
  readonly slug: string;
  readonly mdPath: string;
}

export interface SiteMeta {
  readonly domain: string;
  readonly description: string;
  readonly repoUrl: string;
  readonly name: string;
  readonly url: string;
  readonly tagline: string;
  readonly licenseLabel: string;
}
