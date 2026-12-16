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
      const prompt = promptById.get(pid);
      if (!prompt) {
        errors.push(`Thesis ${thesis.id} links unknown prompt id ${pid}`);
      } else if (!prompt.linkedThesisIds.includes(thesis.id)) {
        errors.push(`Prompt ${pid} needs a link back to thesis ${thesis.id}`);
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
      const thesis = thesisById.get(tid);
      if (!thesis) {
        errors.push(`Prompt ${p.id} links unknown thesis id ${tid}`);
      } else if (!thesis.linkedPromptIds.includes(p.id)) {
        errors.push(`Thesis ${tid} needs a link back to prompt ${p.id}`);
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

// The lending desk repeats its schedule every week. A loan can start
// elsewhere, including on a day when the return desk is closed.
export const loanDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export type LoanDay = typeof loanDays[number];

export interface LoanWeek {
  readonly start: LoanDay;
  readonly closed: ReadonlySet<LoanDay>;
}

export function defaultLoanWeek(): LoanWeek {
  return { start: "Wednesday", closed: new Set(["Wednesday"]) };
}

export function hasLoanWeek(params: URLSearchParams) {
  return params.has("borrowed") || params.has("closed");
}

// A shared week carries just the two inputs. Recompute the answer at the desk.
export function loanWeekFromSearch(search: string): LoanWeek | undefined {
  const params = new URLSearchParams(search);
  if (!hasLoanWeek(params)) return defaultLoanWeek();
  if (params.getAll("borrowed").length !== 1 || params.getAll("closed").length !== 1) return;
  const start = loanDays.find(day => day === params.get("borrowed"));
  const list = params.get("closed");
  if (!start || list === null) return;
  const names = list ? list.split(".") : [];
  const closed = new Set(loanDays.filter(day => names.includes(day)));
  if (closed.size !== names.length) return;
  return { start, closed };
}

export function loanWeekParams({ start, closed }: LoanWeek) {
  return new URLSearchParams({ borrowed: start, closed: loanDays.filter(day => closed.has(day)).join(".") });
}

export function loanWeekPath(week: LoanWeek): string {
  return `/vision?${loanWeekParams(week)}#loan-test-title`;
}

export function loanReturn(start: LoanDay, closed: ReadonlySet<LoanDay>) {
  const day = (days: number) => loanDays[(loanDays.indexOf(start) + days) % loanDays.length]!;
  const original = day(8);
  for (let days = 7; days < 14; days++) {
    const due = day(days);
    if (!closed.has(due)) return { original, due, days };
  }
  return { original, due: null, days: null };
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

// Check the fields the reader dereferences before mounting the archive. A
// partial record should offer the same retry as a failed download.
function hasText<T>(row: T, ...keys: (keyof T)[]) {
  return row != null && keys.every(key => typeof row[key] === "string");
}

function hasStrings(values: unknown): values is readonly string[] {
  return Array.isArray(values) && values.every(value => typeof value === "string");
}

function hasRecords<T>(rows: readonly T[] | undefined, expected?: number): rows is readonly T[] {
  return Array.isArray(rows) && rows.length > 0 && (expected === undefined || rows.length === expected);
}

export function isVisionDataset(value: unknown): value is VisionDataset {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<VisionDataset>;
  return (
    v.schemaVersion === 1 &&
    !!v.meta && hasText(v.meta, "title", "updatedAt") && !!v.stats &&
    [v.stats.totalTheses, v.stats.totalMissions, v.stats.totalPrompts, v.stats.totalLineageNodes,
      v.stats.totalSources, v.stats.shippedRows, v.stats.specifiedRows, v.stats.horizonRows]
      .every(count => Number.isSafeInteger(count) && count >= 0) &&
    hasRecords(v.themes) && v.themes.every(t => hasText(t, "id", "shortLabel")) &&
    hasRecords(v.theses, v.stats.totalTheses) &&
    v.theses.every(t => hasText(t, "id", "title")) &&
    hasRecords(v.missionSubstrate, v.stats.totalMissions) &&
    v.missionSubstrate.every(m =>
      hasText(m, "missionId", "title", "briefCommand", "summary", "workClass", "targetRoute", "wakeEventKey", "forumEscalation") &&
      [m.dailyFuel, m.capacityFuel, m.estimateFuel].every(Number.isSafeInteger) &&
      hasRecords(m.stages) && m.stages.every(stage => hasText(stage, "step", "actor", "command", "verification"))) &&
    hasRecords(v.lineage, v.stats.totalLineageNodes) &&
    v.lineage.every(n =>
      hasText(n, "id", "yearLabel", "work", "thinker", "era", "linkedThesisId", "coreIdea", "vaporInheritance", "horizonExtension") &&
      (n.url === undefined || typeof n.url === "string")) &&
    hasRecords(v.prompts, v.stats.totalPrompts) &&
    v.prompts.every(p =>
      hasText(p, "id", "title", "timestamp", "theme", "provider", "verbatimQuote", "agentInterpretation", "shippedOutcome") &&
      Number.isSafeInteger(p.words) && hasStrings(p.linkedSourceIds) && hasStrings(p.linkedThesisIds)) &&
    hasRecords(v.sources, v.stats.totalSources) &&
    v.sources.every(s => hasText(s, "id", "title", "url", "repo", "summary") &&
      (s.lastSeenSha === undefined || typeof s.lastSeenSha === "string")) &&
    hasRecords(v.ledger, v.stats.shippedRows + v.stats.specifiedRows + v.stats.horizonRows) &&
    v.ledger.every(r => hasText(r, "id", "sourceId", "capability", "surface", "todayDetail", "horizonDetail") &&
      (r.status === "shipped" || r.status === "specified" || r.status === "horizon"))
  );
}

export function visionStatus(status: VisionDeliveryStatus): string {
  return { shipped: "Released", specified: "Specified", horizon: "Proposed" }[status];
}

export const visionExamples: Readonly<Record<string, { label: string; href: string }>> = {
  "thesis-01-field": { label: "How Field memory works", href: "https://github.com/vaportown/vapor/blob/main/docs/field-memory.md" },
  "thesis-02-homebrew": { label: "How a handoff works", href: "/harness" },
  "thesis-03-malleable": { label: "Share a design on Mac", href: "https://github.com/vaportown/vapor-mac#share-an-app-with-a-friend" },
  "thesis-04-rigor": { label: "Try the return calendar", href: "/vision#loan-test-title" },
  "thesis-05-cities": { label: "Try four attempts", href: "/workflows#improve" },
  "thesis-06-republic": {
    label: "Open First Light",
    href: "/music/v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs",
  },
};

export const visionMissionPreface = "We tried a daily Mission for this essay. It compared new requests with what we’d built. We’ve since archived it. We’ll take our chances with yesterday’s convictions. The two examples here start a pass on a matching event if the host has enough fuel.";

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
    `- JSON: ${base}/vision.json`,
    `- Buildlog: ${base}/buildlog`,
    `- Updated: ${dataset.meta.updatedAt}`,
    "",
    "---",
    "",
    dataset.meta.homebrewPreamble,
    ...(lineageById.get("homebrew-1975")?.url
      ? ["", `[Read the March 1975 newsletter](${lineageById.get("homebrew-1975")?.url}).`] : []),
    "",
    dataset.meta.belief,
    "",
    `[Try the lending rule](${base}/vision#loan-test-title) or [save the Python example](${base}/examples/loan_dates.py).`,
    "",
  ];

  for (const thesis of dataset.theses) {
    lines.push(`## ${thesis.title}`);
    lines.push("");
    lines.push(thesis.claim);
    lines.push("");
    for (const para of thesis.narrative) {
      lines.push(para);
      lines.push("");
    }
    if (thesis.id === "thesis-04-rigor") {
      lines.push(
        "### When is the drill due?",
        "",
        "The school stall can lend a tool even when the return desk is closed. The same hours repeat each week.",
        "",
        "| Loan | Closed for returns | Add eight days | First open day after a week |",
        "| --- | --- | --- | --- |",
        "| Wednesday | Wednesday | Thursday | Thursday (+8 days) |",
        "| Monday | Wednesday | Tuesday | Monday (+7 days) |",
        "| Wednesday | Wednesday and Thursday | Thursday (closed) | Friday (+9 days) |",
        "| Wednesday | Every day | Thursday (closed) | No open day |",
        "",
        `[Save loan_dates.py](${base}/examples/loan_dates.py) and run \`python3 loan_dates.py\` for all seven loans. The file starts with Wednesday closed. Edit \`CLOSED\` to try your own week, or use \`CLOSED = set()\` to open every day.`,
        "",
      );
    }
  }

  lines.push("---", "", "## Notes on the essay", "", dataset.meta.interpreterNote, "");
  for (const thesis of dataset.theses) {
    lines.push(`### ${thesis.marginNote.label}`, "", thesis.marginNote.body, "");
    const example = visionExamples[thesis.id];
    if (example) lines.push(`[${example.label}](${example.href.startsWith("/") ? base : ""}${example.href})`);
    lines.push("");
    lines.push(`- **Try this** ${thesis.homebrewBenchNote}`);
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
    lines.push(`- **Computing history** ${lLinks.join(" · ")}`);
    lines.push(`- **Founder prompts** ${pLinks.join(", ")}`);
    lines.push(`- **Project sources** ${sLinks.join(", ")}`);
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push("## Where the ideas came from");
  lines.push("");
  lines.push("| Year | Author and work | The idea | Where it shows up | An open question |");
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
  lines.push("## The founder’s prompts");
  lines.push("");
  lines.push("These are excerpts. The word counts refer to the full prompts.", "");
  for (const p of dataset.prompts) {
    lines.push(`### \`${p.id}\` · ${p.title}`);
    lines.push("");
    lines.push(
      `- **Recorded:** ${p.timestamp} · **Harness family:** ${p.provider} · **Session alias:** \`${p.sessionAlias}\` · **Length:** ${p.words} words`,
    );
    lines.push("");
    lines.push(`> "${p.verbatimQuote.replace(/\n+/g, " ")}"`);
    lines.push("");
    lines.push(`- **How the agents interpreted it** ${p.agentInterpretation}`);
    lines.push(`- **What shipped or entered the spec** ${p.shippedOutcome}`);
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push(
    "## Two example Missions",
    "",
    visionMissionPreface,
    "",
    `[Check the public files without starting a Mission](${base}/workflows/editorial-missions).`,
    "",
  );

  for (const m of dataset.missionSubstrate) {
    lines.push(`### Mission \`${m.missionId}\` (${m.targetRoute})`);
    lines.push("");
    lines.push(m.summary);
    lines.push("");
    lines.push(
      `- **Work class:** \`${m.workClass}\` · **Wake event:** \`${m.wakeEventKey}\` · **Pace:** ${m.dailyFuel} daily fuel / ${m.capacityFuel} capacity / ${m.estimateFuel} per-pass estimate`,
    );
    lines.push(`- **When to ask** ${m.forumEscalation}`);
    lines.push("");
    lines.push("This example needs an unused Mission ID in the vaportown project. Read the setup notes before running it.", "");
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
  lines.push("## What you can use");
  lines.push("");
  lines.push("| Capability | Where to look | Status | What you can verify | What we would like to try |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const row of dataset.ledger) {
    lines.push(
      `| ${row.capability} | ${row.surface} | ${visionStatus(row.status)} | ${row.todayDetail} | ${row.horizonDetail} |`,
    );
  }
  lines.push("");

  lines.push("---");
  lines.push("");
  lines.push("## Project sources");
  lines.push("");
  for (const src of dataset.sources) {
    const shaSuffix = src.lastSeenSha ? ` (\`${src.lastSeenSha.slice(0, 7)}\`)` : "";
    lines.push(`- **[${src.repo}/${src.path}](${src.url})**${shaSuffix} (${src.role}, ${src.status}): ${src.summary}`);
  }
  lines.push("");

  return `${lines.join("\n").trimEnd()}\n`;
}
