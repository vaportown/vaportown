// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  VOCAB_DISCIPLINES,
  VOCAB_PILLARS,
  vocabComparisonMdPath,
  vocabComparisonPath,
  vocabTermMdPath,
  vocabTermPath,
  type RaCoverageRow,
  type RaCoverageStatus,
  type RaFindingId,
  type VocabComparison,
  type VocabPillarMeta,
  type VocabTerm,
  type VocabValidationError,
} from "@vaportown/contracts";

function joinUrl(origin: string, path: string): string {
  let base = origin;
  while (base.endsWith("/")) {
    base = base.slice(0, -1);
  }
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${base}${clean}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeMdCell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

function pillarMetaById(id: string): VocabPillarMeta | undefined {
  return VOCAB_PILLARS.find((p) => p.id === id);
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validateVocabCatalog(
  terms: readonly VocabTerm[],
  comparisons: readonly VocabComparison[],
): readonly VocabValidationError[] {
  const errors: VocabValidationError[] = [];
  const termBySlug = new Map<string, VocabTerm>();
  const validPillars = new Map(VOCAB_PILLARS.map((p) => [p.id, p]));

  const checkProse = (scope: string, text: string): void => {
    if (text.includes("\u2014")) {
      errors.push({ scope, message: "contains disallowed em dash (U+2014)" });
    }
    if (text.includes("!")) {
      errors.push({ scope, message: "contains disallowed exclamation mark in prose" });
    }
  };

  for (const term of terms) {
    if (!SLUG_RE.test(term.slug)) {
      errors.push({ scope: term.slug, message: "invalid slug format" });
    }
    if (termBySlug.has(term.slug)) {
      errors.push({ scope: term.slug, message: "duplicate term slug" });
    }
    termBySlug.set(term.slug, term);

    const pillar = validPillars.get(term.pillar);
    if (!pillar) {
      errors.push({ scope: term.slug, message: `unknown pillar "${term.pillar}"` });
    } else if (pillar.discipline !== term.discipline) {
      errors.push({
        scope: term.slug,
        message: `pillar "${term.pillar}" belongs to discipline "${pillar.discipline}", not "${term.discipline}"`,
      });
    }

    if (term.summary.trim().length < 40) {
      errors.push({ scope: term.slug, message: "summary is too short for AEO/GEO definition" });
    }
    checkProse(`${term.slug}.summary`, term.summary);
    checkProse(`${term.slug}.agentPrompts.precise`, term.agentPrompts.precise);
    for (const item of term.faq) {
      checkProse(`${term.slug}.faq`, `${item.q} ${item.a}`);
    }

    if (term.whenToUse.length === 0) {
      errors.push({ scope: term.slug, message: "whenToUse must have at least 1 entry" });
    }
    if (term.anatomy.length === 0) {
      errors.push({ scope: term.slug, message: "anatomy must have at least 1 entry" });
    }
    if (term.raRules.length === 0) {
      errors.push({ scope: term.slug, message: "raRules must have at least 1 entry" });
    }
    if (term.faq.length === 0) {
      errors.push({ scope: term.slug, message: "faq must have at least 1 entry" });
    }
  }

  for (const term of terms) {
    for (const ref of term.confusedWith) {
      if (!termBySlug.has(ref.slug)) {
        errors.push({
          scope: term.slug,
          message: `confusedWith references missing slug "${ref.slug}"`,
        });
      }
      if (ref.slug === term.slug) {
        errors.push({ scope: term.slug, message: "confusedWith references itself" });
      }
      checkProse(`${term.slug}.confusedWith.${ref.slug}`, ref.difference);
    }
  }

  const cmpSlugs = new Set<string>();
  for (const cmp of comparisons) {
    if (!SLUG_RE.test(cmp.slug)) {
      errors.push({ scope: `compare/${cmp.slug}`, message: "invalid comparison slug format" });
    }
    if (cmpSlugs.has(cmp.slug)) {
      errors.push({ scope: `compare/${cmp.slug}`, message: "duplicate comparison slug" });
    }
    cmpSlugs.add(cmp.slug);

    if (!termBySlug.has(cmp.leftSlug)) {
      errors.push({ scope: `compare/${cmp.slug}`, message: `missing leftSlug "${cmp.leftSlug}"` });
    }
    if (!termBySlug.has(cmp.rightSlug)) {
      errors.push({ scope: `compare/${cmp.slug}`, message: `missing rightSlug "${cmp.rightSlug}"` });
    }
    if (cmp.matrix.length < 3) {
      errors.push({ scope: `compare/${cmp.slug}`, message: "comparison matrix needs at least 3 rows" });
    }
    checkProse(`compare/${cmp.slug}.summary`, cmp.summary);
    checkProse(`compare/${cmp.slug}.decisionRule`, cmp.decisionRule);
  }

  return errors;
}

export function computeRaCoverageMatrix(terms: readonly VocabTerm[]): readonly RaCoverageRow[] {
  const buckets = new Map<
    RaFindingId,
    { status: RaCoverageStatus; slugs: string[] }
  >();

  const statusRank: Record<RaCoverageStatus, number> = {
    enforced: 3,
    "journey-expect": 2,
    planned: 1,
  };

  for (const term of terms) {
    for (const rule of term.raRules) {
      const existing = buckets.get(rule.finding);
      if (!existing) {
        buckets.set(rule.finding, { status: rule.status, slugs: [term.slug] });
      } else {
        if (statusRank[rule.status] > statusRank[existing.status]) {
          existing.status = rule.status;
        }
        if (!existing.slugs.includes(term.slug)) {
          existing.slugs.push(term.slug);
        }
      }
    }
  }

  return Array.from(buckets.entries())
    .map(([finding, info]) => ({
      finding,
      status: info.status,
      termCount: info.slugs.length,
      sampleSlugs: info.slugs.slice(0, 4),
    }))
    .sort((a, b) => {
      if (a.status !== b.status) return statusRank[b.status] - statusRank[a.status];
      return b.termCount - a.termCount || a.finding.localeCompare(b.finding);
    });
}

export function renderVocabTermMarkdown(
  term: VocabTerm,
  origin: string,
  termMap: ReadonlyMap<string, VocabTerm>,
): string {
  const pillar = pillarMetaById(term.pillar);
  const path = vocabTermPath(term);
  const mdPath = vocabTermMdPath(term);
  const lines: string[] = [
    `# ${term.term}`,
    "",
    `> ${term.summary}`,
    "",
    `- **Canonical URL:** ${joinUrl(origin, path)}`,
    `- **Markdown:** ${joinUrl(origin, mdPath)}`,
    `- **Discipline:** ${term.discipline === "design" ? "Design Engineering" : "Software Engineering"}`,
    `- **Pillar:** ${pillar?.label ?? term.pillar}`,
  ];
  if (term.aka.length > 0) {
    lines.push(`- **Also called:** ${term.aka.join(", ")}`);
  }
  if (term.uiComponent) {
    lines.push(`- **Vapor UI primitive:** \`@vaportown/ui\` (\`${term.uiComponent}\`)`);
  }
  lines.push("", "## How to tell a coding agent", "");
  lines.push(`- **Avoid vague prompt:** "${term.agentPrompts.vague}"`);
  lines.push(`- **Use exact prompt:** "${term.agentPrompts.precise}"`);
  lines.push(`- **Verify with vlint:** \`${term.agentPrompts.verifyCmd}\``, "");

  lines.push("## When to use", "");
  for (const item of term.whenToUse) {
    lines.push(`- ${item}`);
  }
  if (term.whenNotToUse.length > 0) {
    lines.push("", "## When not to use", "");
    for (const item of term.whenNotToUse) {
      lines.push(`- ${item}`);
    }
  }

  lines.push("", "## Anatomy", "", "| Part | Role |", "| --- | --- |");
  for (const part of term.anatomy) {
    lines.push(`| ${escapeMdCell(part.label)} | ${escapeMdCell(part.role)} |`);
  }

  lines.push("", "## Visual lint rules in vlint", "", "| Finding | Coverage | Failure mode | Expected signal |", "| --- | --- | --- | --- |");
  for (const rule of term.raRules) {
    lines.push(
      `| \`${rule.finding}\` | ${rule.status} | ${escapeMdCell(rule.defectLabel)} | ${escapeMdCell(rule.expectedSignal)} |`,
    );
  }

  if (term.confusedWith.length > 0) {
    lines.push("", "## Often confused with", "");
    for (const rel of term.confusedWith) {
      const target = termMap.get(rel.slug);
      const targetName = target?.term ?? rel.slug;
      const targetUrl = target ? joinUrl(origin, vocabTermMdPath(target)) : joinUrl(origin, `/vocab/${rel.slug}.md`);
      lines.push(`- [${targetName}](${targetUrl}): ${rel.difference}`);
    }
  }

  if (term.tokensUsed.length > 0 || (term.cssPrimitives && term.cssPrimitives.length > 0)) {
    lines.push("", "## Tokens and CSS primitives", "");
    if (term.tokensUsed.length > 0) {
      lines.push(`- **Vapor tokens:** ${term.tokensUsed.map((t) => `\`${t}\``).join(", ")}`);
    }
    if (term.cssPrimitives && term.cssPrimitives.length > 0) {
      lines.push(`- **CSS primitives:** ${term.cssPrimitives.map((c) => `\`${c}\``).join(", ")}`);
    }
  }

  lines.push("", "## Questions and answers", "");
  for (const item of term.faq) {
    lines.push(`### ${item.q}`, "", item.a, "");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function renderVocabComparisonMarkdown(
  cmp: VocabComparison,
  origin: string,
  termMap: ReadonlyMap<string, VocabTerm>,
): string {
  const left = termMap.get(cmp.leftSlug);
  const right = termMap.get(cmp.rightSlug);
  const path = vocabComparisonPath(cmp.slug);
  const mdPath = vocabComparisonMdPath(cmp.slug);

  const lines: string[] = [
    `# ${cmp.title}`,
    "",
    `> ${cmp.summary}`,
    "",
    `- **Canonical URL:** ${joinUrl(origin, path)}`,
    `- **Markdown:** ${joinUrl(origin, mdPath)}`,
    `- **Decision rule:** ${cmp.decisionRule}`,
  ];
  if (left) {
    lines.push(`- **${left.term}:** [${left.term}](${joinUrl(origin, vocabTermMdPath(left))})`);
  }
  if (right) {
    lines.push(`- **${right.term}:** [${right.term}](${joinUrl(origin, vocabTermMdPath(right))})`);
  }

  lines.push(
    "",
    "## Comparison matrix",
    "",
    `| Criterion | ${escapeMdCell(left?.term ?? cmp.leftSlug)} | ${escapeMdCell(right?.term ?? cmp.rightSlug)} |`,
    "| --- | --- | --- |",
  );
  for (const row of cmp.matrix) {
    lines.push(`| ${escapeMdCell(row.criterion)} | ${escapeMdCell(row.left)} | ${escapeMdCell(row.right)} |`);
  }

  lines.push("", "## Prompting a coding agent", "");
  lines.push(`- **Avoid vague prompt:** "${cmp.agentPrompt.vague}"`);
  lines.push(`- **Use exact prompt:** "${cmp.agentPrompt.precise}"`);
  lines.push(`- **Verify with vlint:** \`${cmp.agentPrompt.verifyCmd}\``, "");

  lines.push("## Questions and answers", "");
  for (const item of cmp.faq) {
    lines.push(`### ${item.q}`, "", item.a, "");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function renderVocabIndexMarkdown(
  terms: readonly VocabTerm[],
  comparisons: readonly VocabComparison[],
  origin: string,
): string {
  const coverage = computeRaCoverageMatrix(terms);
  const enforced = coverage.filter((c) => c.status === "enforced").length;
  const lines: string[] = [
    "# Vapor Engineering Vocabulary",
    "",
    "> Shared visual and technical vocabulary for humans and coding agents: live @vaportown/ui components, CSS layout geometry, motion physics, exact prompt grammar, and deterministic vlint visual lint rules.",
    "",
    `- **Canonical URL:** ${joinUrl(origin, "/vocab")}`,
    `- **Dedicated llms.txt:** ${joinUrl(origin, "/vocab/llms.txt")}`,
    `- **Installable coding-agent skill:** ${joinUrl(origin, "/vocab/skill.md")}`,
    `- **Entries:** ${terms.length} canonical terms, ${comparisons.length} side-by-side disambiguations, ${enforced} enforced vlint rule classes`,
    "",
  ];

  for (const discipline of VOCAB_DISCIPLINES) {
    const dTerms = terms.filter((t) => t.discipline === discipline.id);
    if (dTerms.length === 0) continue;
    lines.push(`## ${discipline.label}`, "", discipline.description, "");
    for (const pillarId of discipline.pillars) {
      const pTerms = dTerms.filter((t) => t.pillar === pillarId);
      if (pTerms.length === 0) continue;
      const pMeta = pillarMetaById(pillarId);
      lines.push(`### ${pMeta?.label ?? pillarId} (${pTerms.length})`, "");
      for (const term of pTerms) {
        lines.push(`- [${term.term}](${joinUrl(origin, vocabTermMdPath(term))}): ${term.summary}`);
      }
      lines.push("");
    }
  }

  if (comparisons.length > 0) {
    lines.push(`## Side-by-side disambiguations (${comparisons.length})`, "");
    for (const cmp of comparisons) {
      lines.push(`- [${cmp.title}](${joinUrl(origin, vocabComparisonMdPath(cmp.slug))}): ${cmp.decisionRule}`);
    }
    lines.push("");
  }

  lines.push("## vlint Visual Linter coverage", "", "| Finding | Status | Mapped terms |", "| --- | --- | ---: |");
  for (const row of coverage) {
    lines.push(`| \`${row.finding}\` | ${row.status} | ${row.termCount} |`);
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function renderVocabLlmsTxt(
  terms: readonly VocabTerm[],
  comparisons: readonly VocabComparison[],
  origin: string,
): string {
  const lines: string[] = [
    "# Vapor Engineering Vocabulary (vapor.town/vocab)",
    "",
    "> Canonical design engineering and software engineering vocabulary with live @vaportown/ui primitives, exact prompts for Claude Code, Codex, and Antigravity, and deterministic vlint visual lint rules.",
    "",
    `- Hub: ${joinUrl(origin, "/vocab")}`,
    `- Full index (Markdown): ${joinUrl(origin, "/vocab.md")}`,
    `- Coding-agent skill (SKILL.md): ${joinUrl(origin, "/vocab/skill.md")}`,
    `- vlint Visual Linter: ${joinUrl(origin, "/vlint")}`,
    "",
  ];

  for (const pillar of VOCAB_PILLARS) {
    const pTerms = terms.filter((t) => t.pillar === pillar.id);
    if (pTerms.length === 0) continue;
    lines.push(`## ${pillar.label}`, "");
    for (const term of pTerms) {
      lines.push(`- [${term.term}](${joinUrl(origin, vocabTermMdPath(term))}): ${term.summary}`);
    }
    lines.push("");
  }

  if (comparisons.length > 0) {
    lines.push("## Disambiguations (X vs Y)", "");
    for (const cmp of comparisons) {
      lines.push(`- [${cmp.title}](${joinUrl(origin, vocabComparisonMdPath(cmp.slug))}): ${cmp.decisionRule}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function renderVocabSkillMarkdown(
  terms: readonly VocabTerm[],
  comparisons: readonly VocabComparison[],
  origin: string,
): string {
  const componentTerms = terms.filter((t) => t.pillar === "components");
  const layoutTerms = terms.filter((t) => t.pillar === "layout");
  const defectTerms = terms.filter((t) => t.pillar === "defects");

  const lines: string[] = [
    "---",
    "name: vapor-design-vocab",
    "description: Use exact design engineering vocabulary, @vaportown/ui primitives, and deterministic vlint visual lint checks when building or reviewing web UI.",
    "---",
    "",
    "# Vapor Design Engineering Vocabulary Skill",
    "",
    `Canonical reference: ${joinUrl(origin, "/vocab")} (machine index: ${joinUrl(origin, "/vocab/llms.txt")}).`,
    "",
    "## Core operating rules",
    "",
    "1. Translate vague visual requests into exact browser, layout, and component terms before editing code.",
    "2. Prefer zero-dependency WAI-ARIA primitives from `@vaportown/ui` and semantic foundation tokens over ad-hoc divs and hardcoded RGBA ink.",
    "3. Treat overlays as first-class states: check viewport collision, focus trapping, Escape dismissal, and painted contrast.",
    "4. After editing layout or components, verify rendered geometry with `vlint look` or `vlint check` across desktop, phone, dark, and narrow viewports.",
    "",
    "## Fast disambiguation table",
    "",
    "| Confusion | Decision rule | Reference |",
    "| --- | --- | --- |",
  ];

  for (const cmp of comparisons.slice(0, 14)) {
    lines.push(
      `| ${escapeMdCell(cmp.title)} | ${escapeMdCell(cmp.decisionRule)} | ${joinUrl(origin, vocabComparisonMdPath(cmp.slug))} |`,
    );
  }

  lines.push("", "## High-leverage layout invariants", "");
  for (const term of layoutTerms.slice(0, 12)) {
    lines.push(`- **${term.term}** (\`${term.slug}\`): ${term.agentPrompts.precise}`);
  }

  lines.push("", "## Component vocabulary quick index", "");
  lines.push(
    componentTerms
      .map((t) => `\`${t.slug}\` (${t.term}${t.uiComponent ? ` -> ${t.uiComponent}` : ""})`)
      .join(" · "),
  );

  lines.push("", "## Visual defect verification loop with vlint", "", "| Defect | vlint finding | Command |", "| --- | --- | --- |");
  for (const defect of defectTerms) {
    const primary = defect.raRules[0];
    lines.push(
      `| ${escapeMdCell(defect.term)} | \`${primary?.finding ?? "expect"}\` | \`${defect.agentPrompts.verifyCmd}\` |`,
    );
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

function wrapSvgLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const out: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= maxChars) {
      line = next;
    } else {
      if (line) out.push(line);
      line = word;
      if (out.length === maxLines - 1) break;
    }
  }
  if (line && out.length < maxLines) out.push(line);
  if (out.length === maxLines && words.join(" ").length > out.join(" ").length) {
    out[maxLines - 1] = `${out[maxLines - 1]!.slice(0, Math.max(0, maxChars - 3))}...`;
  }
  return out;
}

/**
 * Generates a crisp, self-contained OpenMono editorial SVG card for social embeds
 * and Google Image Pack indexing (no external network fonts required).
 */
export function renderVocabDiagramSvg(term: VocabTerm): string {
  const pillar = pillarMetaById(term.pillar);
  const summaryLines = wrapSvgLines(term.summary, 66, 3);
  const promptLines = wrapSvgLines(term.agentPrompts.precise, 64, 2);
  const primaryRa = term.raRules[0];
  const anatomyBoxes = term.anatomy.slice(0, 4);

  const anatomySvg = anatomyBoxes
    .map((part, idx) => {
      const x = 64 + idx * 272;
      const label = escapeXml(part.label.slice(0, 22));
      const role = escapeXml(part.role.slice(0, 32));
      return [
        `  <rect x="${x}" y="352" width="256" height="86" rx="10" fill="#232323" stroke="rgba(242,242,240,0.18)" />`,
        `  <text x="${x + 16}" y="382" fill="#e85d2a" font-size="13" font-weight="700">${String(idx + 1).padStart(2, "0")} · ${label}</text>`,
        `  <text x="${x + 16}" y="410" fill="#d0d0cc" font-size="12">${role}</text>`,
      ].join("\n");
    })
    .join("\n");

  const summarySvg = summaryLines
    .map(
      (line, idx) =>
        `  <text x="64" y="${214 + idx * 30}" fill="#d6d6d2" font-size="20">${escapeXml(line)}</text>`,
    )
    .join("\n");

  const promptSvg = promptLines
    .map(
      (line, idx) =>
        `  <text x="84" y="${516 + idx * 24}" fill="#f2f2f0" font-size="15">${escapeXml(line)}</text>`,
    )
    .join("\n");

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img">',
    `  <title>${escapeXml(term.term)} · Vapor Engineering Vocabulary</title>`,
    '  <rect width="1200" height="630" fill="#121212" />',
    '  <rect x="24" y="24" width="1152" height="582" rx="16" fill="#181818" stroke="rgba(242,242,240,0.14)" />',
    '  <g font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, monospace">',
    `  <text x="64" y="84" fill="#e85d2a" font-size="16" font-weight="700" letter-spacing="1.2">VAPOR.TOWN/VOCAB · ${escapeXml((pillar?.shortLabel ?? term.pillar).toUpperCase())}</text>`,
    `  <text x="1136" y="84" fill="#a3a39e" font-size="15" text-anchor="end">${escapeXml(primaryRa ? `vlint:${primaryRa.finding} (${primaryRa.status})` : "vlint visual lint")}</text>`,
    '  <line x1="64" y1="104" x2="1136" y2="104" stroke="rgba(242,242,240,0.14)" />',
    `  <text x="64" y="168" fill="#f2f2f0" font-size="46" font-weight="700">${escapeXml(term.term)}</text>`,
    summarySvg,
    '  <text x="64" y="334" fill="#a3a39e" font-size="13" font-weight="700" letter-spacing="1">ANATOMY</text>',
    anatomySvg,
    '  <rect x="64" y="468" width="1072" height="102" rx="10" fill="#121212" stroke="rgba(232,93,42,0.45)" />',
    '  <text x="84" y="492" fill="#2fa36b" font-size="13" font-weight="700">EXACT AGENT PROMPT</text>',
    promptSvg,
    "  </g>",
    "</svg>",
    "",
  ].join("\n");
}

export function renderVocabComparisonDiagramSvg(cmp: VocabComparison): string {
  const summaryLines = wrapSvgLines(cmp.summary, 66, 2);
  const ruleLines = wrapSvgLines(cmp.decisionRule, 64, 2);
  const rows = cmp.matrix.slice(0, 3);

  const rowSvg = rows
    .map((r, idx) => {
      const y = 310 + idx * 54;
      return [
        `  <rect x="64" y="${y}" width="1072" height="44" rx="8" fill="#232323" stroke="rgba(242,242,240,0.12)" />`,
        `  <text x="84" y="${y + 27}" fill="#e85d2a" font-size="14" font-weight="700">${escapeXml(r.criterion.slice(0, 20))}</text>`,
        `  <text x="320" y="${y + 27}" fill="#f2f2f0" font-size="14">${escapeXml(r.left.slice(0, 34))}</text>`,
        `  <text x="730" y="${y + 27}" fill="#d0d0cc" font-size="14">${escapeXml(r.right.slice(0, 34))}</text>`,
      ].join("\n");
    })
    .join("\n");

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img">',
    `  <title>${escapeXml(cmp.title)} · Vapor Engineering Vocabulary</title>`,
    '  <rect width="1200" height="630" fill="#121212" />',
    '  <rect x="24" y="24" width="1152" height="582" rx="16" fill="#181818" stroke="rgba(242,242,240,0.14)" />',
    '  <g font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, monospace">',
    '  <text x="64" y="84" fill="#e85d2a" font-size="16" font-weight="700" letter-spacing="1.2">VAPOR.TOWN/VOCAB · SIDE-BY-SIDE DISAMBIGUATION</text>',
    '  <line x1="64" y1="104" x2="1136" y2="104" stroke="rgba(242,242,240,0.14)" />',
    `  <text x="64" y="168" fill="#f2f2f0" font-size="44" font-weight="700">${escapeXml(cmp.title)}</text>`,
    ...summaryLines.map(
      (line, idx) =>
        `  <text x="64" y="${214 + idx * 30}" fill="#d6d6d2" font-size="20">${escapeXml(line)}</text>`,
    ),
    rowSvg,
    '  <rect x="64" y="486" width="1072" height="84" rx="10" fill="#121212" stroke="rgba(47,163,107,0.45)" />',
    '  <text x="84" y="510" fill="#2fa36b" font-size="13" font-weight="700">DECISION RULE</text>',
    ...ruleLines.map(
      (line, idx) =>
        `  <text x="84" y="${536 + idx * 22}" fill="#f2f2f0" font-size="15">${escapeXml(line)}</text>`,
    ),
    "  </g>",
    "</svg>",
    "",
  ].join("\n");
}
