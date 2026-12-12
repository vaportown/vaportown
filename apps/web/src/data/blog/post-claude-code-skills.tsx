// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Fragment } from "react";
import { MarkdownView } from "../../components/MarkdownView";
import {
  MarginNote,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
} from "../../components/blog/TuftePrimitives";
import type { BlogFaqItem, BlogPostDocument } from "./types";

const opening = `A Claude Code skill is a modular instruction package stored in a \`SKILL.md\` file that loads on demand when a prompt matches its YAML frontmatter description. Instead of stuffing deployment checklists, browser recipes, and linting rules into a root \`CLAUDE.md\` file that burns tokens on every turn, skills keep idle overhead near 60 tokens per entry and load full procedures only for matching work.

Every coding agent hits context bloat once a repository grows past a few services. Teams paste SQL conventions, release tagging steps, browser login flows, and CI workarounds into \`CLAUDE.md\`. Every parent turn and every spawned subagent re-reads that file from byte zero, crowding the 200,000-token context cliff and draining 5-hour subscription quotas.

Moving domain procedures into portable \`SKILL.md\` directories fixes both token burn and cross-harness drift. Claude Code, OpenAI Codex CLI, and Google Antigravity all discover Markdown skill folders with identical YAML frontmatter, letting one instruction package serve every terminal agent on your workstation.`;

const takeawayTitle = "Progressive SKILL.md design across Claude Code, Codex, and Antigravity";
const takeaways = [
  "Keep root AGENTS.md under 800 tokens (bridged to Claude Code with a one-line @AGENTS.md inside CLAUDE.md) and move workflow-specific runbooks into SKILL.md folders.",
  "Each SKILL.md exposes a short YAML frontmatter block (~55 to 70 tokens) in the system prompt; the full Markdown body, scripts, and reference files load only when triggered.",
  "Install audited skills from github.com/vaportown/product-skills or skills.sh/hraness/skillpack, or author custom project skills for PR preflight, vlint visual linting, and vapor-browser.",
];

const faqs: readonly BlogFaqItem[] = [
  {
    question: "What is a SKILL.md file in Claude Code?",
    answer:
      "A SKILL.md file is a Markdown document with a required YAML frontmatter header (name and description) placed inside a named skill directory such as .claude/skills/pr-preflight/SKILL.md. Claude Code indexes the short frontmatter at session start and reads the full Markdown instructions only when the current request matches that description or you invoke the skill explicitly.",
  },
  {
    question: "When should instructions live in CLAUDE.md versus a custom SKILL.md?",
    answer:
      "Put repository invariants needed on 90% of commits inside AGENTS.md (imported via @AGENTS.md in CLAUDE.md): build commands, test runners, package boundaries, and commit rules, kept under 800 tokens total. Put occasional workflows such as release tagging, visual UI linting, database migrations, or authenticated browser checks inside dedicated SKILL.md packages.",
  },
  {
    question: "How do I create custom Claude Code skills that also work in Codex CLI and Antigravity?",
    answer:
      "Author each skill using standard YAML frontmatter (name and description) and standard shell commands without harness-specific tool names. Store the skill directory in .agents/skills/<name>/SKILL.md or symlink it into .claude/skills/<name>/SKILL.md and .gemini/antigravity/skills/<name>/SKILL.md so all three harnesses discover the exact same instructions.",
  },
  {
    question: "How many tokens do agent skills save compared with MCP servers or a large CLAUDE.md?",
    answer:
      "A 3,500-token CLAUDE.md adds roughly 13.86 million input tokens per month across 180 daily turns on 22 workdays. Five active MCP servers typically add 15,000 to 25,000 JSON-Schema tokens on every turn. Replacing specialized runbooks and CLI wrappers with SKILL.md packages cuts idle context overhead to roughly 60 tokens per registered skill.",
  },
  {
    question: "Can a SKILL.md bundle helper scripts and reference files alongside Markdown?",
    answer:
      "Yes. A skill folder can contain scripts/ for deterministic shell or Python helpers and references/ for detailed checklists or API schemas. Keeping heavy examples in references/ lets the agent read only the exact sub-file it needs rather than loading 500 lines of prose into context on every invocation.",
  },
  {
    question: "Where can I install ready-to-use agent skills for engineering workflows?",
    answer:
      "Browse open-source Vapor skills at github.com/vaportown/product-skills and install community skill packs from skills.sh/hraness/skillpack. Pair those packs with Vapor Browser (vapor-browser setup-agents) to register isolated web browsing across Claude Code, Codex CLI, and Antigravity in one command.",
  },
];

const sections = [
  {
    id: "skill-md-anatomy",
    label: "Anatomy of a SKILL.md package and frontmatter specification",
    note: {
      term: "Three-tier progressive loading",
      anchor: `A well-structured \`SKILL.md\` package separates discovery metadata from execution instructions and static reference artifacts. The harness reads those three tiers in strict order only as the work requires them.`,
      text: "Tier 1 (frontmatter name + description) costs ~55 to 70 tokens on every turn. Tier 2 (SKILL.md body) loads on trigger. Tier 3 (scripts/ and references/) loads only when the skill body points to a specific file.",
    },
    body: `Every portable skill lives in its own directory named with lowercase ASCII letters, digits, and hyphens:

\`\`\`text
.claude/skills/pr-preflight/
├── SKILL.md            # Tier 1 frontmatter + Tier 2 operational steps (< 250 lines)
├── scripts/
│   └── check-diff.sh   # Deterministic check executed without pasting code into context
└── references/
    └── merge-rules.md  # Tier 3 deep reference opened only for edge cases
\`\`\`

### Frontmatter fields that control triggering

The YAML header at the top of \`SKILL.md\` determines whether an agent loads the skill automatically or skips it. Write the \`description\` field as a trigger rule naming concrete inputs, tools, and conditions rather than a vague summary:

\`\`\`yaml
---
name: pr-preflight
description: Run local typecheck, tests, hygiene checks, and mergeability verification before pushing a pull request branch or handing it to vapor land.
---
\`\`\`

| Field | Required | Token budget | Purpose |
| --- | --- | --- | --- |
| \`name\` | Yes | 2 to 5 tokens | Lowercase slug matching the parent directory name and slash-command handle |
| \`description\` | Yes | 35 to 60 tokens | Trigger condition stating when the agent must open \`SKILL.md\` |
| \`allowed-tools\` | Optional (Claude Code) | 5 to 15 tokens | Optional tool scope list when restricting a skill to read-only or specific shell commands |
| Body (Markdown) | Yes | 400 to 1,800 tokens (on demand) | Numbered steps, exact CLI commands, exit-code branches, and verification checks |

Avoid repeating repository-wide rules inside individual skills. Keep shared build and architecture invariants in your root \`AGENTS.md\` (see [sharing one portable AGENTS.md across Claude Code, Codex, and Antigravity](/docs/portable-agents-md-and-claude-md)) so each skill stays focused on one job.`,
  },
  {
    id: "progressive-disclosure-vs-claude-md",
    label: "Progressive disclosure versus a bloated CLAUDE.md",
    note: {
      term: "Per-turn context multiplication",
      anchor: `Every line inside \`CLAUDE.md\` or \`AGENTS.md\` rides along on turn 1, turn 20, and every spawned subagent turn. Prompt caching lowers the dollar rate on cached reads to 0.1x fresh input, yet cached tokens still consume 5-hour subscription capacity and push long sessions past the 200,000-token pricing cliff.`,
      text: "Check your current root instruction footprint locally at /tools/agents-md-token-auditor or compare MCP schema tax against CLI skills at /tools/mcp-vs-cli-token-estimator.",
    },
    body: `Compare a typical 180-turn daily workflow across 22 workdays (3,960 turns per month) when five specialized runbooks live inline in \`CLAUDE.md\` versus extracted into five \`SKILL.md\` directories:

| Instruction layout | Always-on tokens / turn | Monthly always-on volume (3,960 turns) | On-demand load (when triggered) | Subagent inheritance tax |
| --- | ---: | ---: | --- | --- |
| **Kitchen-sink \`CLAUDE.md\`** (5 runbooks inline) | 3,500 tokens | 13.86M tokens | Everything loaded on every turn | Paid again by every spawned subagent |
| **Lean \`AGENTS.md\` + 5 \`SKILL.md\` folders** | 650 + 300 = 950 tokens | 3.76M tokens | 700 to 1,200 tokens only on matching turns | Subagents inherit only the lean root + frontmatter |
| **Raw MCP servers (5 servers, 95 tools)** | 18,500+ tokens | 73.26M tokens | Full JSON schemas pinned on every turn | Paid on every turn unless server is disabled |

### Four rules for splitting \`CLAUDE.md\` into skills

1. **Keep root \`AGENTS.md\` between 300 and 800 tokens.** Include only repository layout, exact typecheck and test commands, and branch delivery rules needed on almost every edit.
2. **Bridge \`CLAUDE.md\` in one line.** Write \`@AGENTS.md\` inside \`CLAUDE.md\` so Claude Code reads the exact same root instructions as Codex CLI and Antigravity with zero duplication.
3. **Extract domain procedures into \`SKILL.md\`.** Move visual testing, browser logins, database migrations, release packaging, and infrastructure runbooks into skill directories.
4. **Prefer CLI binaries plus \`SKILL.md\` over persistent MCP servers.** When a tool already exposes a fast CLI binary (\`gh\`, \`glab\`, \`vlint\`, \`vapor-browser\`, \`trail\`), a 60-token skill costs up to 80x less idle context than exporting 30 JSON-Schema tools over MCP.`,
  },
  {
    id: "cross-harness-discovery",
    label: "Cross-harness skill discovery across Claude Code, Codex, and Antigravity",
    note: {
      term: "Shared skill packs",
      anchor: `Teams running pooled subscriptions across Claude Code, OpenAI Codex CLI, and Google Antigravity need one skill authoring format that every CLI discovers automatically without maintaining three diverging forks.`,
      text: "Vapor publishes open-source skills at github.com/vaportown/product-skills and packages installable collections on skills.sh/hraness/skillpack.",
    },
    body: `| Harness | Project skill directory | User-global skill directory | Root instruction file | Invocation behavior |
| --- | --- | --- | --- | --- |
| **Claude Code** | \`.claude/skills/<name>/SKILL.md\` | \`~/.claude/skills/<name>/SKILL.md\` | \`CLAUDE.md\` (\`@AGENTS.md\`) | Automatic description match or \`/<name>\` slash command |
| **OpenAI Codex CLI** | \`.agents/skills/<name>/SKILL.md\` | \`~/.agents/skills/<name>/SKILL.md\` | \`AGENTS.md\` | Automatic description match or \`$<name>\` mention |
| **Google Antigravity** | \`.gemini/antigravity/skills/<name>/SKILL.md\` | \`~/.gemini/antigravity-cli/skills/<name>/SKILL.md\` | \`AGENTS.md\` | Automatic description match on session start |

### Sharing one project skill directory without drift

Keep the single source of truth in \`.agents/skills/\` and expose it to Claude Code and Antigravity with repository-relative symlinks, or install maintained packs from [vaportown/product-skills](https://github.com/vaportown/product-skills) and [skills.sh/hraness/skillpack](https://skills.sh/hraness/skillpack):

\`\`\`sh
# Keep one shared root file across all three harnesses
printf '@AGENTS.md\\n' > CLAUDE.md

# Mirror .agents/skills into Claude Code and Antigravity skill paths
mkdir -p .claude .gemini/antigravity
ln -s ../.agents/skills .claude/skills
ln -s ../../.agents/skills .gemini/antigravity/skills

# Install Vapor Browser's SKILL.md across all detected harnesses at once
vapor-browser setup-agents
\`\`\`

For per-repository MCP configuration alongside CLI skills, see [configuring CLI skills and MCP servers](/docs/cli-skills-and-mcp-setup).`,
  },
  {
    id: "three-copyable-recipes",
    label: "Three copyable SKILL.md recipes for daily engineering",
    note: {
      term: "Deterministic exit checks",
      anchor: `Effective skills replace vague prose ("make sure the UI looks good") with exact commands, explicit exit-code conditions, and concrete stopping criteria. Each recipe below runs unmodified across Claude Code, Codex CLI, and Antigravity.`,
      text: "Every command inside these recipes strips shell prompts ($ or %) so agents and engineers can copy and execute them directly.",
    },
    body: `### Recipe 1: Pull request preflight (\`pr-preflight/SKILL.md\`)

Use this skill before pushing any branch so type errors, failing tests, and bundle regressions fail locally in seconds instead of burning a 12-minute CI round-trip:

\`\`\`\`markdown
---
name: pr-preflight
description: Run local typecheck, test suites, hygiene checks, and mergeability validation before pushing a PR or queuing auto-merge.
---

# Pull request preflight

Run these steps in order before opening or updating a pull request.

1. Reconcile against the latest remote default branch:
   \`\`\`sh
   git fetch origin main
   git rebase origin/main
   \`\`\`

2. Run fast local verification checks and stop on the first non-zero exit:
   \`\`\`sh
   npm run typecheck
   npm run test:unit
   npm run test:pbt
   npm run verify:public
   npm run build
   npm run budgets
   \`\`\`

3. Push the branch, inspect mergeability, and verify CI started on the exact head SHA:
   \`\`\`sh
   git push -u origin HEAD
   gh pr view --json mergeable,mergeStateStatus,headRefOid
   \`\`\`
   If \`mergeable\` is \`CONFLICTING\` or \`mergeStateStatus\` is \`DIRTY\`, rebase and push again before watching checks.

4. Hand CI landing to \`vapor land\` (or queue squash auto-merge pinned to the pushed SHA):
   \`\`\`sh
   vapor land
   \`\`\`
\`\`\`\`

### Recipe 2: Visual UI linting with \`vlint\` (\`visual-lint-vlint/SKILL.md\`)

Use this skill whenever an edit modifies CSS, layout templates, dark mode tokens, or interactive components. Rather than comparing flaky baseline screenshots, [\`vlint\`](/vlint) checks rendered Chromium layout, uneven-gutter, edge-sliver, hit-target, and painted WCAG contrast rules directly:

\`\`\`\`markdown
---
name: visual-lint-vlint
description: Audit rendered web pages in headless Chromium with vlint for CSS overflow, clipped text, uneven gutters, covered controls, and painted WCAG contrast defects.
---

# Visual UI linting with vlint

Run after editing layouts, stylesheets, SVG graphics, or dark-mode themes.

1. Start the local preview server on loopback (for example \`http://127.0.0.1:4173\`).

2. Run \`vlint\` across desktop and phone viewports in both light and dark modes:
   \`\`\`sh
   npx vlint look http://127.0.0.1:4173 --at desktop,desktop.dark,phone,phone.dark
   # Or, when vlint.config.ts is present in the repository:
   npx vlint check --url http://127.0.0.1:4173
   \`\`\`

3. Inspect any reported rule violations (horizontal overflow, text clipping, edge slivers, overlapping controls, or contrast below 4.5:1).

4. Fix the CSS or markup cause, re-run the same \`vlint\` command until zero errors remain, and include the audited routes in the PR description.
\`\`\`\`

### Recipe 3: Isolated web browsing with \`vapor-browser\` (\`vapor-browser/SKILL.md\`)

Use this skill for localhost verification, staging dashboards, and authenticated SaaS workflows on macOS without touching personal Chrome cookies or loading 5,000 tokens of Playwright MCP schemas:

\`\`\`\`markdown
---
name: vapor-browser
description: Drive persistent isolated macOS WebKit profiles with vapor-browser CLI snapshots, --epoch click guards, console/network diagnostics, and native 2FA handoff.
---

# Isolated browsing with vapor-browser

Follow this loop for every web verification step on macOS.

1. Open the target URL in a named isolated profile (or \`--ephemeral\` for unauthenticated pages) and wait for load:
   \`\`\`sh
   vapor-browser open https://staging.example.com --profile work
   vapor-browser wait tab_1
   \`\`\`

2. If the site requires sign-in, SSO, or 2FA, hand the visible window to the user instead of typing credentials:
   \`\`\`sh
   vapor-browser login work https://staging.example.com --message "Sign in to staging, then click Return to agent."
   \`\`\`

3. Read compact accessibility refs and pass \`--epoch\` on every click or input so stale DOM updates fail closed:
   \`\`\`sh
   vapor-browser snapshot tab_1
   vapor-browser click tab_1 @e7 --epoch 4
   vapor-browser logs tab_1
   \`\`\`

4. Use \`screenshot tab_1 --annotate\` only for canvas or custom graphics. Close every tab you opened when finished:
   \`\`\`sh
   vapor-browser close tab_1
   \`\`\`
\`\`\`\``,
  },
  {
    id: "testing-and-maintaining-skills",
    label: "Auditing and maintaining custom skills over time",
    note: {
      term: "Skill decay signals",
      anchor: `Skills go stale the same way READMEs go stale: flags change, scripts move, and teams forget to prune overlapping trigger descriptions. Three concrete checks keep a skill library accurate.`,
      text: "Avoid putting private tokens, workstation paths (/Users/<name>/...), or unverified external commands inside committed SKILL.md files.",
    },
    body: `1. **Test trigger precision with competing descriptions.** If two skills both describe "running tests and checking PRs," agents will load the wrong one or load both. Give each skill a distinct verb, file pattern, or CLI name in its \`description\` line.
2. **Keep every \`SKILL.md\` under 250 lines.** Once a skill grows past 250 lines, split large reference tables or payload schemas into \`references/*.md\` and link them from the main steps.
3. **Validate commands in CI.** Whenever a skill references a repository script or CLI subcommand, run that command in CI or lint it against \`package.json\` so broken commands fail before merge.

Start with the maintained templates in [vaportown/product-skills](https://github.com/vaportown/product-skills), explore community bundles on [skills.sh/hraness/skillpack](https://skills.sh/hraness/skillpack), and review [portable AGENTS.md and CLAUDE.md conventions](/docs/portable-agents-md-and-claude-md) to keep root context under 800 tokens.`,
  },
  {
    id: "faq",
    label: "Common questions",
    note: {
      term: "Quick reference",
      anchor: `Direct answers covering \`SKILL.md\` structure, \`CLAUDE.md\` token savings, cross-harness discovery across Claude Code, Codex CLI, and Antigravity, and public skill registries.`,
      text: "All three recipes above use publicly installable CLI binaries with zero proprietary wrappers.",
    },
    body: faqs
      .map((item) => `### ${item.question}\n\n${item.answer}`)
      .join("\n\n"),
  },
];

export const POST_CLAUDE_CODE_SKILLS: BlogPostDocument = {
  slug: "claude-code-skills-and-skill-md",
  title: "Claude Code skills and SKILL.md: progressive context",
  dek: "Replace bloated CLAUDE.md files with progressive SKILL.md modules across Claude Code, Codex, and Antigravity using 3 recipes.",
  category: "Agent architecture",
  publishedAt: "2026-12-11",
  readingMinutes: 13,
  indexable: true,
  headings: sections.map(({ id, label }) => ({ id, label })),
  faqs,
  highlights: [
    "Progressive three-tier SKILL.md anatomy keeps idle overhead near 60 tokens per skill instead of pinning 3,500+ tokens in CLAUDE.md on every turn.",
    "Cross-harness discovery table and symlink pattern sharing one .agents/skills/ folder across Claude Code, OpenAI Codex CLI, and Google Antigravity.",
    "Three copyable SKILL.md recipes for PR preflight, vlint Chromium visual linting, and isolated vapor-browser workflows.",
  ],
  review: {
    author: "Vapor engineering",
    reviewer: "Independent agent review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-11",
  },
  markdownBody: [
    opening,
    [`> **${takeawayTitle}**`, ...takeaways.map((item) => `> - ${item}`)].join("\n"),
    ...sections.map(({ label, body, note }) =>
      [
        `## ${label}`,
        ...(note ? [note.anchor, `> **Note (${note.term}):** ${note.text}`] : []),
        body,
      ].join("\n\n"),
    ),
  ].join("\n\n"),
  renderBody: () => (
    <>
      <MarkdownView markdown={opening} />
      <TakeawayCard title={takeawayTitle} items={takeaways} />
      {sections.map(({ id, label, body, note }) => (
        <Fragment key={id}>
          <SectionHeading id={id}>{label}</SectionHeading>
          {note && (
            <ProseWithNote
              note={
                <MarginNote id={`${id}-note`} term={note.term}>
                  {note.text}
                </MarginNote>
              }
            >
              <MarkdownView markdown={note.anchor} />
            </ProseWithNote>
          )}
          <MarkdownView markdown={body} />
        </Fragment>
      ))}
    </>
  ),
};
