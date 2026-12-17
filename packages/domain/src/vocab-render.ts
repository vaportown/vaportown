// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  VLINT_ENFORCED_FINDINGS,
  VOCAB_PILLARS,
  vocabComparisonMdPath,
  vocabComparisonPath,
  vocabTermMdPath,
  vocabTermPath,
  type VlintCoverageRow,
  type VocabSource,
  type VocabFaqItem,
  type VocabPromptPair,
  type VlintFindingId,
  type VocabComparison,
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
      errors.push({ scope: term.slug, message: "give the term a definition and an example" });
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
    checkProse(`${term.slug}.manualCheck`, term.manualCheck);
    if (!term.manualCheck.trim() || !term.whenNotToUse.length) {
      errors.push({ scope: term.slug, message: "include a manual check and a boundary case" });
    }
    const seen = new Set<string>();
    if (!term.sources.length) errors.push({ scope: term.slug, message: "missing sources" });
    for (const { title, href } of term.sources) {
      if (!title.trim() || !href.startsWith("https://") || !URL.canParse(href) || seen.has(href)) {
        errors.push({ scope: term.slug, message: `invalid or duplicate source "${href}"` });
      }
      seen.add(href);
    }
    for (const rule of term.vlintRules) {
      if (!VLINT_ENFORCED_FINDINGS.has(rule.finding)) {
        errors.push({ scope: term.slug, message: `unknown vlint finding "${rule.finding}"` });
      }
      checkProse(`${term.slug}.${rule.finding}`, `${rule.defectLabel} ${rule.expectedSignal}`);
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
    if (cmp.leftSlug === cmp.rightSlug || !cmp.manualCheck.trim() || !cmp.faq.length) {
      errors.push({ scope: cmp.slug, message: "compare two entries and give a test and a follow-up question" });
    }
    for (const item of cmp.faq) checkProse(cmp.slug, `${item.q} ${item.a}`);
    for (const row of cmp.matrix) checkProse(cmp.slug, `${row.criterion} ${row.left} ${row.right}`);
    checkProse(`compare/${cmp.slug}.manualCheck`, cmp.manualCheck);
    checkProse(`compare/${cmp.slug}.prompt`, cmp.agentPrompt.precise);
    checkProse(`compare/${cmp.slug}.summary`, cmp.summary);
    checkProse(`compare/${cmp.slug}.decisionRule`, cmp.decisionRule);
    checkProse(`compare/${cmp.slug}.tryExamples`, cmp.tryExamples);
  }

  return errors;
}

export function computeVlintCoverageMatrix(terms: readonly VocabTerm[]): readonly VlintCoverageRow[] {
  const buckets = new Map<VlintFindingId, Set<string>>();
  for (const term of terms) {
    for (const { finding } of term.vlintRules) {
      const entries = buckets.get(finding) ?? new Set<string>();
      entries.add(term.slug);
      buckets.set(finding, entries);
    }
  }
  return Array.from(buckets, ([finding, entries]) => ({
    finding,
    status: "enforced" as const,
    termCount: entries.size,
    sampleSlugs: [...entries].slice(0, 4),
  })).sort((a, b) => b.termCount - a.termCount || a.finding.localeCompare(b.finding));
}

export const VOCAB_LOOK_COMMAND = "npx vlint look http://127.0.0.1:3000/ --at narrow,phone,desktop";
export const VOCAB_LOOK_NOTE =
  "Replace the example URL with your running page. A look visits the initial state. For a problem that appears after a click or a scroll, reproduce that state in a browser test. Inspect the findings even when the command exits successfully.";

export function vocabSources(...terms: VocabTerm[]): readonly VocabSource[] {
  const sources = new Map<string, VocabSource>();
  for (const term of terms) {
    for (const source of term.sources) sources.set(source.href, source);
  }
  return [...sources.values()];
}

export function vocabExercises(slug: string): readonly VocabSource[] {
  const exercises = [];
  if (["wcag-contrast-ratio", "low-contrast-surface", "oklch-color", "color-semantic-roles",
    "glassmorphism", "dark-mode-inversion", "surface-hierarchy"].includes(slug)) {
    exercises.push(
      { href: "/tools/theme-contrast-checker", title: "Measure two colors or test a whole palette" },
      { href: "/blog/dark-mode-contrast-linting", title: "Find a dark mode regression in a test run" },
      { href: "/vlint/docs/findings#contrast", title: "Try three labels near the 4.5:1 threshold" },
    );
  }
  if (["horizontal-overflow", "flex-blowout", "flex-truncation", "intrinsic-sizing", "text-clipping"].includes(slug)) {
    exercises.push(
      { href: "/vlint/docs/quickstart", title: "Reproduce a receipt that runs off the screen" },
      { href: "/vlint#receipt", title: "Compare the receipt at two phone widths" },
    );
  }
  return exercises;
}

export const VOCAB_INDEX_TITLE = "UI design glossary";
export const VOCAB_INDEX_LEAD =
  "A filter needs a date range. Should it open a tooltip, a popover, or a dialog? Start with what someone needs to do, compare the controls, and try the keyboard test.";
export const VOCAB_SKILL_TITLE = "UI design vocabulary for coding agents";
export const VOCAB_SKILL_LEAD =
  "Give a coding agent the words for a UI change and a way to test it. The skill shows how to turn a request for a popup into a decision about focus, dismissal, and what gets saved.";

export const VOCAB_SKILL_SETUP = [
  { name: "Codex", path: ".agents/skills/vapor-design-vocab/SKILL.md", docs: "https://developers.openai.com/codex/skills/" },
  { name: "Claude Code", path: ".claude/skills/vapor-design-vocab/SKILL.md", docs: "https://code.claude.com/docs/en/skills" },
] as const;

function instructions(prompt: VocabPromptPair, manualCheck: string): string[] {
  return [
    "## Write the request", "",
    `“${prompt.vague}”`, "",
    "Include the behavior you want to keep.", "",
    `> ${prompt.precise}`, "",
    "## How to test the requested change", "", manualCheck, "",
  ];
}

function furtherReading(faq: readonly VocabFaqItem[], sources: readonly VocabSource[]): string[] {
  return [
    ...faq.flatMap(({ q, a }) => [`## ${q}`, "", a, ""]),
    "## References", "",
    ...sources.map(({ title, href }) => `- [${title}](${href})`), "",
  ];
}

function entryUrl(origin: string, term: VocabTerm): string {
  return joinUrl(origin, vocabTermMdPath(term));
}

function comparisonUrl(origin: string, slug: string): string {
  return joinUrl(origin, vocabComparisonMdPath(slug));
}

function nav(origin: string, path: string): string[] {
  return [
    [
      `[UI design glossary](${joinUrl(origin, "/vocab.md")})`,
      `[Coding agent skill](${joinUrl(origin, "/vocab/skill.md")})`,
      `[Interactive example](${joinUrl(origin, path)})`,
    ].join(" · "),
    "",
  ];
}

export function renderVocabTermMarkdown(
  term: VocabTerm,
  origin: string,
  termMap: ReadonlyMap<string, VocabTerm>,
  comparisons: readonly VocabComparison[] = [],
): string {
  const problem = term.pillar === "defects";
  const lines = [`# ${term.term}`, "", term.summary, ""];
  if (term.aka.length > 0) lines.push(`Also called ${term.aka.join(", ")}.`, "");
  lines.push(
    problem ? "## Where to look" : "## When to use it", "",
    ...term.whenToUse, "",
    problem ? "## Other explanations" : "## When to choose another approach", "",
    ...term.whenNotToUse, "",
    problem ? "## What to inspect" : "## How it works", "",
    ...term.anatomy.map(({ label, role }) => `- **${label}.** ${role}`), "",
  );
  if (term.cssPrimitives?.length) {
    lines.push("## Implementation details", "", term.cssPrimitives.map((s) => "`" + s + "`").join(", "), "");
  }
  lines.push(...instructions(term.agentPrompts, term.manualCheck));
  if (term.vlintRules.length) {
    lines.push(
      "## What vlint can flag", "",
      ...term.vlintRules.flatMap(({ finding, defectLabel, expectedSignal }) => [
        "### " + defectLabel, "", "`" + finding + "` · " + expectedSignal, "",
      ]),
      `[Set up vlint](${joinUrl(origin, "/vlint/docs/quickstart")}). ${VOCAB_LOOK_NOTE}`, "",
      "```bash", VOCAB_LOOK_COMMAND, "```", "",
      `[Read the findings](${joinUrl(origin, "/vlint/docs/findings")})`, "",
    );
  }
  const related = term.confusedWith.flatMap(({ slug, difference }) => {
    const item = termMap.get(slug);
    return item ? [`- [${item.term}](${entryUrl(origin, item)}). ${difference}`] : [];
  });
  for (const cmp of comparisons) {
    if (cmp.leftSlug === term.slug || cmp.rightSlug === term.slug) {
      related.push(`- [${cmp.title}](${comparisonUrl(origin, cmp.slug)})`);
    }
  }
  if (related.length) lines.push("## Related decisions", "", ...related, "");
  const exercises = vocabExercises(term.slug);
  if (exercises.length) {
    lines.push("## Try it", "", ...exercises.map(({ title, href }) => `- [${title}](${joinUrl(origin, href)})`), "");
  }
  lines.push(...furtherReading(term.faq, term.sources), ...nav(origin, vocabTermPath(term)));
  return lines.join("\n");
}

export function renderVocabComparisonMarkdown(
  cmp: VocabComparison,
  origin: string,
  termMap: ReadonlyMap<string, VocabTerm>,
): string {
  const left = termMap.get(cmp.leftSlug);
  const right = termMap.get(cmp.rightSlug);
  if (!left || !right) throw new Error(`Unknown term in ${cmp.slug}`);
  const termLink = (term: VocabTerm) => `[${term.term}](${entryUrl(origin, term)})`;
  return [
    `# ${cmp.title}`, "", cmp.summary, "",
    "## How to choose", "", cmp.decisionRule, "",
    `| Question | ${termLink(left)} | ${termLink(right)} |`,
    "| --- | --- | --- |",
    ...cmp.matrix.map(({ criterion, left, right }) =>
      "| " + [criterion, left, right].map(escapeMdCell).join(" | ") + " |"),
    "",
    "## Try both examples", "",
    `[Open the comparison with JavaScript enabled](${joinUrl(origin, vocabComparisonPath(cmp.slug))}#try-both-examples).`, "",
    cmp.tryExamples, "",
    ...instructions(cmp.agentPrompt, cmp.manualCheck),
    ...furtherReading(cmp.faq, vocabSources(left, right)),
    ...nav(origin, vocabComparisonPath(cmp.slug)),
  ].join("\n");
}

function directory(
  terms: readonly VocabTerm[], comparisons: readonly VocabComparison[], origin: string, compact: boolean,
): string {
  const lines = [
    `# ${VOCAB_INDEX_TITLE}`, "",
    compact ? "Find a UI pattern, a comparison, or a symptom. Each entry includes a change request and a manual test." : VOCAB_INDEX_LEAD,
    "",
    `[Coding agent skill](${joinUrl(origin, "/vocab/skill.md")})`, "",
    "## Compare two options", "",
    ...comparisons.map((cmp) => `- [${cmp.title}](${comparisonUrl(origin, cmp.slug)})` + (compact ? "" : `. ${cmp.decisionRule}`)), "",
  ];
  for (const pillar of VOCAB_PILLARS) {
    const entries = terms.filter((term) => term.pillar === pillar.id);
    if (!entries.length) continue;
    lines.push(`## ${pillar.label}`, "");
    if (!compact) lines.push(pillar.description, "");
    lines.push(...entries.map((term) => `- [${term.term}](${entryUrl(origin, term)})` + (compact ? "" : `. ${term.summary}`)), "");
  }
  return lines.join("\n");
}

export function renderVocabIndexMarkdown(
  terms: readonly VocabTerm[], comparisons: readonly VocabComparison[], origin: string,
): string {
  return directory(terms, comparisons, origin, false);
}

export function renderVocabLlmsTxt(
  terms: readonly VocabTerm[], comparisons: readonly VocabComparison[], origin: string,
): string {
  return directory(terms, comparisons, origin, true);
}

export function vocabLlmsSection(origin: string): string {
  return [
    "## UI design glossary", "",
    `- [Terms and comparisons](${joinUrl(origin, "/vocab.md")}) with examples, implementation notes, and manual tests`,
    `- [Short index](${joinUrl(origin, "/vocab/llms.txt")}) with a Markdown link for each entry`,
    `- [Coding agent skill](${joinUrl(origin, "/vocab/skill.md")}) for writing and testing UI changes`,
    "",
  ].join("\n");
}

export function renderVocabSkillMarkdown(
  terms: readonly VocabTerm[], comparisons: readonly VocabComparison[], origin: string,
): string {
  const example = comparisons.find((cmp) => cmp.slug === "popover-vs-tooltip");
  return [
    "---",
    "name: vapor-design-vocab",
    "description: Choose a UI pattern, explain its behavior, and test a change when a request about a control, interaction, or layout is ambiguous.",
    "---", "",
    "# " + VOCAB_SKILL_TITLE, "",
    "1. Name the action the person wants to take. Read the affected view, the project’s instructions, and its tests. Find the closest component the project already uses.",
    "2. Describe who takes the action, what opens or moves, what persists on dismissal, and where focus belongs. Resolve any ambiguity that would change the outcome.",
    `3. If useful, look up the term in the [index of ${terms.length} entries and ${comparisons.length} comparisons](${joinUrl(origin, "/vocab/llms.txt")}). Keep private text, paths, and screenshots local.`,
    "4. State a test that would fail before the edit. Reproduce the problem, make the change, and repeat the same actions. Also try a neighboring case that should keep working.", "",
    ...(example ? [
      `## [${example.title}](${comparisonUrl(origin, example.slug)})`, "",
      `A reviewer asks, “${example.agentPrompt.vague}”`, "",
      example.decisionRule, "",
      "If the reviewer wants controls inside the panel, use this request.", "",
      `> ${example.agentPrompt.precise}`, "",
      example.manualCheck, "",
    ] : []),
    "## Test the result", "",
    "- Use the project’s browser tests. Include a narrow window and a wide one. For keyboard changes, check entry, traversal, dismissal, and focus after dismissal. For motion, include the reduced-motion preference.",
    `- If the project uses [vlint](${joinUrl(origin, "/vlint/docs/quickstart")}), inspect the rendered page. ${VOCAB_LOOK_NOTE}`,
    "", "```bash", VOCAB_LOOK_COMMAND, "```", "",
    "In a configured project, `npx vlint check` exits 1 for unaccepted findings. A screenshot cannot tell you what a screen reader announced or which control received a keystroke.", "",
    "Report the steps you ran, the observed result, the comparison case, and anything you could not test.", "",
  ].join("\n");
}

// Keep whole words and balance the final line. Longer copy must fit the
// available lines before publication. The renderer never shortens a claim.
function cardLines(text: string, width: number): string[] {
  function wrap(limit: number) {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/u)) {
      if (line && line.length + word.length + 1 > limit) {
        lines.push(line);
        line = "";
      }
      line += (line ? " " : "") + word;
    }
    return [...lines, line];
  }
  const maxLines = wrap(width).length;
  let limit = Math.ceil(text.length / maxLines);
  while (limit < width && wrap(limit).length > maxLines) limit++;
  return wrap(limit);
}

function renderVocabCard(
  label: string, title: string, summary: string, instruction: string, task: string,
): string {
  function paragraph(copy: string, width: number, y: number, step: number) {
    return cardLines(copy, width)
      .map((line, i) => `<tspan x="64" y="${y + step * i}">${escapeXml(line)}</tspan>`)
      .join("\n");
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="name">
<title id="name">${escapeXml(title)}</title>
<rect width="1200" height="630" fill="#151515"/>
<rect y="378" width="1200" height="252" fill="#f7f6f1"/>
<g font-family="Helvetica, Arial, DejaVu Sans, sans-serif">
  <circle cx="76" cy="67" r="12" fill="#ff7644"/>
  <text x="104" y="76" font-size="25" font-weight="bold" fill="#ff865d">Vapor / ${escapeXml(label)}</text>
  <text x="1136" y="76" text-anchor="end" font-size="24" fill="#c1c1bb">vapor.town/vocab</text>
  <text x="62" y="158" font-size="${title.length > 32 ? 46 : title.length > 25 ? 54 : 62}" font-weight="bold" fill="#fff">${escapeXml(title)}</text>
  <text font-size="26" fill="#e6e4de">${paragraph(summary, 69, 217, 36)}</text>
  <text x="64" y="443" font-size="25" font-weight="bold" fill="#a1320b">${escapeXml(instruction)}</text>
  <text font-size="25" fill="#202020">${paragraph(task, 74, 493, 36)}</text>
</g>
</svg>`;
}

export function renderVocabDiagramSvg(term: VocabTerm): string {
  const label = VOCAB_PILLARS.find((pillar) => pillar.id === term.pillar)?.shortLabel ?? "UI design";
  return renderVocabCard(label, term.term, term.summary, "How to test it", term.manualCheck);
}

export function renderVocabComparisonDiagramSvg(cmp: VocabComparison): string {
  return renderVocabCard("UI design", cmp.title, cmp.summary, "How to choose", cmp.decisionRule);
}
