// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type {
  VisionDataset,
  VisionDeliveryStatus,
  VisionLineageEraId,
  VisionLineageNode,
  VisionManifestoFile,
  VisionPromptProvider,
  VisionPromptRecord,
  VisionSourceDoc,
  VisionThemeId,
} from "@vaportown/contracts";

const PRIVATE_PATH_RE = /(?:\/Users\/[A-Za-z0-9._-]+|\/home\/[A-Za-z0-9._-]+|[A-Za-z]:\\Users\\[A-Za-z0-9._-]+)/;

/**
 * Banned AI-slop, minimizer, and self-grading words from STYLE.md, plus
 * CamelCase VaporTown. Checked on authored manifesto and editorial prose;
 * verbatim historical owner quotes preserve the founder's spoken words.
 */
const BANNED_PROSE_PATTERN =
  /\b(?:simply|just|easily|effortlessly|cleanly|completely|genuinely|really|truly|actually|delve|delves|delving|tapestry|testament|realm|amid|pivotal|underscore|underscores|showcase|showcases|utilize|utilizes|unlock|unlocks|empower|empowers|elevate|elevates|supercharge|supercharges|seamless|seamlessly|powerful|game-changer|cutting-edge|battle-tested|first-class|honest|calm|thoughtful|VaporTown)\b/;

export function auditVisionAuthoredProse(label: string, text: string): readonly string[] {
  const issues: string[] = [];
  if (!text.trim()) {
    issues.push(`${label}: authored prose must not be empty.`);
    return issues;
  }
  if (text.includes("\u2014")) {
    issues.push(`${label}: contains a banned em dash (U+2014).`);
  }
  if (text.includes(" - ")) {
    issues.push(`${label}: contains a banned spaced hyphen (" - ").`);
  }
  if (text.includes("!")) {
    issues.push(`${label}: contains a banned exclamation mark.`);
  }
  if (PRIVATE_PATH_RE.test(text)) {
    issues.push(`${label}: leaks a private local filesystem path.`);
  }
  const match = BANNED_PROSE_PATTERN.exec(text);
  if (match) {
    issues.push(`${label}: contains banned STYLE.md word "${match[0]}".`);
  }
  return issues;
}

export interface CompileVisionResult {
  readonly dataset: VisionDataset;
  readonly errors: readonly string[];
}

export function compileVisionDataset(
  manifesto: VisionManifestoFile,
  promptsInput: readonly Omit<VisionPromptRecord, "timestampMs">[],
  sourcesInput: readonly VisionSourceDoc[],
  lineageInput: readonly VisionLineageNode[],
): CompileVisionResult {
  const errors: string[] = [];

  if (manifesto.schemaVersion !== 1) {
    errors.push(`Unsupported manifesto schemaVersion: ${String(manifesto.schemaVersion)}`);
  }

  for (const [key, val] of [
    ["meta.title", manifesto.meta.title],
    ["meta.subtitle", manifesto.meta.subtitle],
    ["meta.belief", manifesto.meta.belief],
    ["meta.homebrewPreamble", manifesto.meta.homebrewPreamble],
    ["meta.interpreterNote", manifesto.meta.interpreterNote],
  ] as const) {
    errors.push(...auditVisionAuthoredProse(key, val));
  }

  if (!Number.isFinite(Date.parse(manifesto.meta.updatedAt))) {
    errors.push(`Invalid meta.updatedAt ISO timestamp: ${manifesto.meta.updatedAt}`);
  }

  const themeIds = new Set<VisionThemeId>();
  for (const theme of manifesto.themes) {
    if (themeIds.has(theme.id)) {
      errors.push(`Duplicate theme id: ${theme.id}`);
    }
    themeIds.add(theme.id);
    errors.push(...auditVisionAuthoredProse(`theme(${theme.id}).label`, theme.label));
    errors.push(...auditVisionAuthoredProse(`theme(${theme.id}).summary`, theme.summary));
  }

  const sources = [...sourcesInput];
  const sourceById = new Map<string, VisionSourceDoc>();
  for (const src of sources) {
    if (sourceById.has(src.id)) {
      errors.push(`Duplicate source id: ${src.id}`);
    }
    sourceById.set(src.id, src);
    if (!themeIds.has(src.theme)) {
      errors.push(`Source ${src.id} references unknown theme ${src.theme}`);
    }
    if (!/^https:\/\/github\.com\/vaportown\//.test(src.url)) {
      errors.push(`Source ${src.id} URL must point to https://github.com/vaportown/*: ${src.url}`);
    }
    if (src.lastSeenSha !== undefined && !/^[0-9a-f]{40}$/.test(src.lastSeenSha)) {
      errors.push(`Source ${src.id} has invalid 40-char lastSeenSha: ${src.lastSeenSha}`);
    }
    errors.push(...auditVisionAuthoredProse(`source(${src.id}).title`, src.title));
    errors.push(...auditVisionAuthoredProse(`source(${src.id}).summary`, src.summary));
  }

  const lineage = [...lineageInput].sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
  const lineageById = new Map<string, VisionLineageNode>();
  for (const node of lineage) {
    if (lineageById.has(node.id)) {
      errors.push(`Duplicate lineage id: ${node.id}`);
    }
    lineageById.set(node.id, node);
    if (!Number.isSafeInteger(node.year) || node.year < 1900 || node.year > 2100) {
      errors.push(`Lineage ${node.id} has out-of-range year: ${node.year}`);
    }
    errors.push(...auditVisionAuthoredProse(`lineage(${node.id}).coreIdea`, node.coreIdea));
    errors.push(...auditVisionAuthoredProse(`lineage(${node.id}).vaporInheritance`, node.vaporInheritance));
    errors.push(...auditVisionAuthoredProse(`lineage(${node.id}).horizonExtension`, node.horizonExtension));
  }

  const prompts: VisionPromptRecord[] = promptsInput
    .map((p) => ({
      ...p,
      timestampMs: Date.parse(p.timestamp),
    }))
    .sort((a, b) => a.timestampMs - b.timestampMs || a.id.localeCompare(b.id));

  const promptById = new Map<string, VisionPromptRecord>();
  for (const p of prompts) {
    if (promptById.has(p.id)) {
      errors.push(`Duplicate prompt id: ${p.id}`);
    }
    promptById.set(p.id, p);
    if (!Number.isFinite(p.timestampMs)) {
      errors.push(`Prompt ${p.id} has invalid ISO timestamp: ${p.timestamp}`);
    }
    if (!themeIds.has(p.theme)) {
      errors.push(`Prompt ${p.id} references unknown theme ${p.theme}`);
    }
    if (!Number.isSafeInteger(p.words) || p.words < 10) {
      errors.push(`Prompt ${p.id} must record positive word count >= 10.`);
    }
    if (!p.verbatimQuote.trim()) {
      errors.push(`Prompt ${p.id} verbatimQuote must not be empty.`);
    }
    if (PRIVATE_PATH_RE.test(p.verbatimQuote)) {
      errors.push(`Prompt ${p.id} verbatimQuote leaks a private local filesystem path.`);
    }
    errors.push(...auditVisionAuthoredProse(`prompt(${p.id}).title`, p.title));
    errors.push(...auditVisionAuthoredProse(`prompt(${p.id}).agentInterpretation`, p.agentInterpretation));
    errors.push(...auditVisionAuthoredProse(`prompt(${p.id}).shippedOutcome`, p.shippedOutcome));
    for (const srcId of p.linkedSourceIds) {
      if (!sourceById.has(srcId)) {
        errors.push(`Prompt ${p.id} links unknown source id ${srcId}`);
      }
    }
  }

  const thesisById = new Map<string, VisionManifestoFile["theses"][number]>();
  for (const thesis of manifesto.theses) {
    if (thesisById.has(thesis.id)) {
      errors.push(`Duplicate thesis id: ${thesis.id}`);
    }
    thesisById.set(thesis.id, thesis);
    if (!themeIds.has(thesis.theme)) {
      errors.push(`Thesis ${thesis.id} references unknown theme ${thesis.theme}`);
    }
    errors.push(...auditVisionAuthoredProse(`thesis(${thesis.id}).title`, thesis.title));
    errors.push(...auditVisionAuthoredProse(`thesis(${thesis.id}).claim`, thesis.claim));
    errors.push(...auditVisionAuthoredProse(`thesis(${thesis.id}).homebrewBenchNote`, thesis.homebrewBenchNote));
    errors.push(...auditVisionAuthoredProse(`thesis(${thesis.id}).marginNote.label`, thesis.marginNote.label));
    errors.push(...auditVisionAuthoredProse(`thesis(${thesis.id}).marginNote.body`, thesis.marginNote.body));
    if (thesis.narrative.length === 0) {
      errors.push(`Thesis ${thesis.id} must have at least one narrative paragraph.`);
    }
    thesis.narrative.forEach((para, idx) => {
      errors.push(...auditVisionAuthoredProse(`thesis(${thesis.id}).narrative[${idx}]`, para));
    });
    if (thesis.linkedPromptIds.length === 0) {
      errors.push(`Thesis ${thesis.id} must link at least one owner prompt.`);
    }
    for (const pid of thesis.linkedPromptIds) {
      if (!promptById.has(pid)) {
        errors.push(`Thesis ${thesis.id} links unknown prompt id ${pid}`);
      }
    }
    if (thesis.linkedSourceIds.length === 0) {
      errors.push(`Thesis ${thesis.id} must link at least one repository source.`);
    }
    for (const sid of thesis.linkedSourceIds) {
      if (!sourceById.has(sid)) {
        errors.push(`Thesis ${thesis.id} links unknown source id ${sid}`);
      }
    }
    if (thesis.linkedLineageIds.length === 0) {
      errors.push(`Thesis ${thesis.id} must link at least one lineage milestone.`);
    }
    for (const lid of thesis.linkedLineageIds) {
      if (!lineageById.has(lid)) {
        errors.push(`Thesis ${thesis.id} links unknown lineage id ${lid}`);
      }
    }
  }

  for (const p of prompts) {
    if (p.linkedThesisIds.length === 0) {
      errors.push(`Prompt ${p.id} must link to at least one thesis.`);
    }
    for (const tid of p.linkedThesisIds) {
      if (!thesisById.has(tid)) {
        errors.push(`Prompt ${p.id} links unknown thesis id ${tid}`);
      }
    }
  }

  for (const node of lineage) {
    if (!thesisById.has(node.linkedThesisId)) {
      errors.push(`Lineage ${node.id} links unknown thesis id ${node.linkedThesisId}`);
    }
  }

  const ledgerIds = new Set<string>();
  for (const row of manifesto.ledger) {
    if (ledgerIds.has(row.id)) {
      errors.push(`Duplicate ledger row id: ${row.id}`);
    }
    ledgerIds.add(row.id);
    if (!sourceById.has(row.sourceId)) {
      errors.push(`Ledger row ${row.id} links unknown source id ${row.sourceId}`);
    }
    errors.push(...auditVisionAuthoredProse(`ledger(${row.id}).capability`, row.capability));
    errors.push(...auditVisionAuthoredProse(`ledger(${row.id}).todayDetail`, row.todayDetail));
    errors.push(...auditVisionAuthoredProse(`ledger(${row.id}).horizonDetail`, row.horizonDetail));
  }

  const missionIds = new Set<string>();
  const coveredTargets = new Set<string>();
  for (const m of manifesto.missionSubstrate) {
    if (missionIds.has(m.missionId)) {
      errors.push(`Duplicate missionSubstrate id: ${m.missionId}`);
    }
    missionIds.add(m.missionId);
    coveredTargets.add(m.targetRoute);
    if (m.dailyFuel <= 0 || m.capacityFuel < m.estimateFuel || m.estimateFuel <= 0) {
      errors.push(`Mission ${m.missionId} has invalid fuel parameters.`);
    }
    if (PRIVATE_PATH_RE.test(m.briefCommand)) {
      errors.push(`Mission ${m.missionId} briefCommand leaks a private path.`);
    }
    errors.push(...auditVisionAuthoredProse(`mission(${m.missionId}).title`, m.title));
    errors.push(...auditVisionAuthoredProse(`mission(${m.missionId}).summary`, m.summary));
    errors.push(...auditVisionAuthoredProse(`mission(${m.missionId}).forumEscalation`, m.forumEscalation));
    for (const st of m.stages) {
      errors.push(...auditVisionAuthoredProse(`mission(${m.missionId}).stage(${st.step})`, st.verification));
    }
  }

  if (!coveredTargets.has("/buildlog") || !coveredTargets.has("/vision")) {
    errors.push("missionSubstrate must define standing Missions for both /buildlog and /vision.");
  }

  const distinctRepos = new Set(sources.map((s) => s.repo));
  const minYear = lineage.length > 0 ? lineage[0]!.year : 0;
  const maxYear = lineage.length > 0 ? lineage[lineage.length - 1]!.year : 0;

  const countStatus = (status: VisionDeliveryStatus) =>
    manifesto.ledger.filter((r) => r.status === status).length;

  const dataset: VisionDataset = {
    schemaVersion: 1,
    meta: manifesto.meta,
    stats: {
      totalTheses: manifesto.theses.length,
      totalPrompts: prompts.length,
      totalPromptWords: prompts.reduce((acc, p) => acc + p.words, 0),
      totalSources: sources.length,
      totalRepos: distinctRepos.size,
      totalLineageNodes: lineage.length,
      lineageSpanYears: Math.max(0, maxYear - minYear),
      totalMissions: manifesto.missionSubstrate.length,
      shippedRows: countStatus("shipped"),
      specifiedRows: countStatus("specified"),
      horizonRows: countStatus("horizon"),
      earliestPromptAt: prompts[0]?.timestamp ?? manifesto.meta.updatedAt,
      latestPromptAt: prompts.at(-1)?.timestamp ?? manifesto.meta.updatedAt,
    },
    themes: manifesto.themes,
    missionSubstrate: manifesto.missionSubstrate,
    theses: manifesto.theses,
    lineage,
    prompts,
    sources,
    ledger: manifesto.ledger,
  };

  return { dataset, errors };
}

export interface VisionPromptFilter {
  readonly theme?: VisionThemeId | null;
  readonly provider?: VisionPromptProvider | null;
  readonly query?: string;
}

export function filterVisionPrompts(
  prompts: readonly VisionPromptRecord[],
  filter: VisionPromptFilter,
): readonly VisionPromptRecord[] {
  const q = (filter.query ?? "").trim().toLowerCase();
  return prompts.filter((p) => {
    if (filter.theme && p.theme !== filter.theme) return false;
    if (filter.provider && p.provider !== filter.provider) return false;
    if (!q) return true;
    const haystack = [
      p.title,
      p.verbatimQuote,
      p.agentInterpretation,
      p.shippedOutcome,
      p.provider,
      p.theme,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function filterVisionLineage(
  lineage: readonly VisionLineageNode[],
  era: VisionLineageEraId | null,
): readonly VisionLineageNode[] {
  if (!era) return lineage;
  return lineage.filter((node) => node.era === era);
}

export function isVisionDataset(value: unknown): value is VisionDataset {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<VisionDataset>;
  return (
    v.schemaVersion === 1 &&
    Boolean(v.meta && typeof v.meta.title === "string") &&
    Boolean(v.stats && typeof v.stats.totalTheses === "number") &&
    Array.isArray(v.themes) &&
    Array.isArray(v.missionSubstrate) &&
    Array.isArray(v.theses) &&
    Array.isArray(v.lineage) &&
    Array.isArray(v.prompts) &&
    Array.isArray(v.sources) &&
    Array.isArray(v.ledger)
  );
}

export function renderVisionMarkdown(dataset: VisionDataset, origin: string): string {
  let originEnd = origin.length;
  while (originEnd > 0 && origin.charCodeAt(originEnd - 1) === 47) {
    originEnd -= 1;
  }
  const base = origin.slice(0, originEnd);
  const sourceById = new Map(dataset.sources.map((s) => [s.id, s]));
  const promptById = new Map(dataset.prompts.map((p) => [p.id, p]));
  const lineageById = new Map(dataset.lineage.map((l) => [l.id, l]));

  const lines: string[] = [
    `# ${dataset.meta.title}`,
    "",
    `> ${dataset.meta.subtitle}`,
    "",
    `- Canonical URL: ${base}/vision`,
    `- Markdown URL: ${base}/vision.md`,
    `- JSON Feed: ${base}/vision.json`,
    `- Sibling Velocity Chronicle: ${base}/buildlog`,
    `- Updated: ${dataset.meta.updatedAt}`,
    "",
    "---",
    "",
    "## Core belief",
    "",
    dataset.meta.belief,
    "",
    "### Homebrew garage note",
    "",
    dataset.meta.homebrewPreamble,
    "",
    `*${dataset.meta.interpreterNote}*`,
    "",
    "### Corpus snapshot",
    "",
    `- **${dataset.stats.totalTheses} theses** synthesized from **${dataset.stats.totalPrompts} founder prompts** (${dataset.stats.totalPromptWords.toLocaleString("en-US")} words) and **${dataset.stats.totalSources} repository artifacts** across **${dataset.stats.totalRepos} repositories**.`,
    `- **${dataset.stats.totalLineageNodes} computing milestones** spanning **${dataset.stats.lineageSpanYears} years** (${dataset.lineage[0]?.yearLabel ?? "1945"} to ${dataset.lineage.at(-1)?.yearLabel ?? "2035+"}).`,
    `- **${dataset.stats.totalMissions} standing Vapor Missions** maintaining \`/buildlog\` and \`/vision\` (${dataset.stats.shippedRows} shipped capabilities, ${dataset.stats.specifiedRows} specified in \`vapor-spec\`, ${dataset.stats.horizonRows} civilizational horizon targets).`,
    "",
    "---",
    "",
    "## Part I. Seven theses on personal computing, malleable software, and cities of intelligence",
    "",
  ];

  for (const thesis of dataset.theses) {
    lines.push(`### ${thesis.index}. ${thesis.title}`);
    lines.push("");
    lines.push(`**${thesis.claim}**`);
    lines.push("");
    for (const para of thesis.narrative) {
      lines.push(para);
      lines.push("");
    }
    lines.push(`> **${thesis.marginNote.label}:** ${thesis.marginNote.body}`);
    lines.push("");
    lines.push(`- **Homebrew bench note:** ${thesis.homebrewBenchNote}`);
    const pLinks = thesis.linkedPromptIds
      .map((id) => promptById.get(id))
      .filter((x): x is VisionPromptRecord => Boolean(x))
      .map((p) => `\`${p.id}\` (${p.timestamp.slice(0, 10)}, ${p.provider}, ${p.words}w)`);
    const sLinks = thesis.linkedSourceIds
      .map((id) => sourceById.get(id))
      .filter((x): x is VisionSourceDoc => Boolean(x))
      .map((s) => `[${s.repo}/${s.path}](${s.url})`);
    const lLinks = thesis.linkedLineageIds
      .map((id) => lineageById.get(id))
      .filter((x): x is VisionLineageNode => Boolean(x))
      .map((l) => `${l.thinker} (${l.yearLabel})`);
    lines.push(`- **Lineage:** ${lLinks.join("; ")}`);
    lines.push(`- **Owner prompts:** ${pLinks.join(", ")}`);
    lines.push(`- **Repository receipts:** ${sLinks.join(", ")}`);
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push("## Part II. Computing lineage: from Memex and Menlo Park to cities of intelligence");
  lines.push("");
  lines.push("| Year | Thinker & Work | Core idea | In Vapor today | Beyond the human ceiling |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const node of dataset.lineage) {
    const workCell = node.url ? `${node.thinker}, [${node.work}](${node.url})` : `${node.thinker}, *${node.work}*`;
    lines.push(
      `| ${node.yearLabel} | ${workCell} | ${node.coreIdea} | ${node.vaporInheritance} | ${node.horizonExtension} |`,
    );
  }
  lines.push("");

  lines.push("---");
  lines.push("");
  lines.push("## Part III. Verbatim founder prompts and agent interpretations");
  lines.push("");
  for (const p of dataset.prompts) {
    lines.push(`### \`${p.id}\` · ${p.title}`);
    lines.push("");
    lines.push(
      `- **Recorded:** ${p.timestamp} · **Harness family:** ${p.provider} · **Session alias:** \`${p.sessionAlias}\` · **Length:** ${p.words} words`,
    );
    lines.push("");
    lines.push(`> "${p.verbatimQuote.replace(/\n+/g, " ")}"`);
    lines.push("");
    lines.push(`- **How the agents interpreted it:** ${p.agentInterpretation}`);
    lines.push(`- **What shipped or entered the spec:** ${p.shippedOutcome}`);
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push("## Part IV. Constructed on the Vapor Mission substrate");
  lines.push("");
  lines.push(
    "Both `/buildlog` and `/vision` run as standing Missions on `vapord`. Each pass reserves Fuel in cents (`1 fuel = $0.01`), syncs local git watermarks and anonymized session transcripts, verifies every invariant locally, escalates unresolved editorial or philosophical forks to Vapor Forum, and checkpoints its next wake condition.",
  );
  lines.push("");

  for (const m of dataset.missionSubstrate) {
    lines.push(`### Mission \`${m.missionId}\` (${m.targetRoute})`);
    lines.push("");
    lines.push(m.summary);
    lines.push("");
    lines.push(
      `- **Work class:** \`${m.workClass}\` · **Wake event:** \`${m.wakeEventKey}\` · **Pace:** ${m.dailyFuel} daily fuel / ${m.capacityFuel} capacity / ${m.estimateFuel} per-pass estimate`,
    );
    lines.push(`- **Forum decision rule:** ${m.forumEscalation}`);
    lines.push("");
    lines.push("```sh");
    lines.push(m.briefCommand);
    lines.push("```");
    lines.push("");
    lines.push("| Stage | Actor | Command | Verification |");
    lines.push("| --- | --- | --- | --- |");
    for (const st of m.stages) {
      lines.push(`| ${st.step} | ${st.actor} | \`${st.command}\` | ${st.verification} |`);
    }
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push("## Part V. Reality ledger: shipped today, specified in vapor-spec, and horizon");
  lines.push("");
  lines.push("| Capability | Surface | Status | Shipped or specified state | Civilizational horizon |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const row of dataset.ledger) {
    lines.push(
      `| ${row.capability} | ${row.surface} | ${row.status} | ${row.todayDetail} | ${row.horizonDetail} |`,
    );
  }
  lines.push("");

  lines.push("---");
  lines.push("");
  lines.push("## Part VI. Repository vision index");
  lines.push("");
  for (const src of dataset.sources) {
    const shaSuffix = src.lastSeenSha ? ` (\`${src.lastSeenSha.slice(0, 7)}\`)` : "";
    lines.push(`- **[${src.repo}/${src.path}](${src.url})**${shaSuffix} (${src.role}, ${src.status}): ${src.summary}`);
  }
  lines.push("");

  return `${lines.join("\n").trimEnd()}\n`;
}
