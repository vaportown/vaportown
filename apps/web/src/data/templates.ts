// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { TEMPLATE_NAV_ITEMS, type TemplateNavItem } from "./template-nav";

export interface TemplateFileBlock {
  readonly filename: string;
  readonly lang: string;
  readonly content: string;
}

export interface TemplateFaq {
  readonly question: string;
  readonly answer: string;
}

interface TemplateDetail {
  readonly files: readonly TemplateFileBlock[];
  readonly summary: string;
  readonly notes: readonly string[];
  readonly faqs: readonly TemplateFaq[];
  readonly clients: readonly string[];
  readonly relatedToolSlug: string;
  readonly relatedDocSlug: string;
  readonly reference: { readonly title: string; readonly url: string };
  readonly testCommand?: string;
}

export interface TemplatePageSpec extends TemplateNavItem, TemplateDetail {
  readonly estimatedTokens: number;
  readonly reviewedAt: string;
}

const REVIEWED_DATE = "2026-12-13";

function estimateTokens(files: readonly TemplateFileBlock[]): number {
  const chars = files.reduce((sum, f) => sum + f.content.length, 0);
  return Math.ceil(chars / 4);
}

const projectCheck = {
  type: "command",
  command: 'node "$CLAUDE_PROJECT_DIR/.claude/check.mjs"',
};

const TEMPLATE_DETAILS: Record<string, TemplateDetail> = {
  "karpathy-minimal-claude-md-and-agents-md": {
    summary: "Use this when a new contributor can build the project but can’t tell which test counts as proof. The example assumes an npm project with a test script. Replace the command with the one your team actually runs.",
    clients: ["Claude Code", "Codex", "Antigravity"],
    reference: { title: "Claude Code project instructions", url: "https://code.claude.com/docs/en/memory" },
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Working in this repository

Read the nearest package README and check the current diff before editing.
If a requirement has two plausible meanings, give a small input that would produce different results under each.

For a bug, reproduce it with a test before changing the implementation.
Run \`npm test\` from the package directory. Report which case failed before the fix and what happened after it.
Leave unrelated changes alone. Ask before publishing a package or pushing a tag.`,
      },
      {
        filename: "CLAUDE.md",
        lang: "markdown",
        content: `@AGENTS.md`,
      },
    ],
    notes: [
      "Ask a fresh session for its working directory and test command. If it names the wrong package, add the directory to the instruction.",
      "Use the import line only if your Claude Code configuration needs it. Preserve any Claude-specific rules in that file.",
    ],
    faqs: [
      {
        question: "Can Claude Code read AGENTS.md directly?",
        answer: "Supported versions can. Check the files shown by /memory and the Project instructions setting. If both files load already, avoid importing the same rules twice.",
      },
      {
        question: "How short should the file be?",
        answer: "Remove one instruction and test whether a fresh session makes a different decision. Move occasional procedures such as publishing to a separate skill.",
      },
    ],
    relatedToolSlug: "agents-md-token-auditor",
    relatedDocSlug: "portable-agents-md-and-claude-md",
  },
  "best-claude-code-skills-and-mcp-servers": {
    summary: "A pull request can turn green while you’re reading it, or change revisions after it turns green. This skill asks for a named pull request, collects the evidence for one revision, and stops before taking action.",
    clients: ["Claude Code", "Codex", "Antigravity", "OpenCode"],
    reference: { title: "GitHub CLI check statuses", url: "https://cli.github.com/manual/gh_pr_checks" },
    files: [
      {
        filename: ".agents/skills/check-pull/SKILL.md",
        lang: "markdown",
        content: `---
name: check-pull
description: Report the current revision and checks for a GitHub pull request without merging it.
---
Ask for the repository and pull request number if either is missing.
Use the GitHub CLI in the intended repository. Substitute the pull request number for NUMBER.

1. Run \`gh pr view NUMBER --json url,headRefOid,isDraft\` and record the commit.
2. Run \`gh pr checks NUMBER\`. Report pending checks separately from failures. Treat absent checks or access errors as unknown.
3. Run the first command again. If the commit changed, discard the previous result and report the change.
4. Return the URL, commit, draft state, and unresolved checks. Do not approve or merge.`,
      },
    ],
    notes: [
      "For Claude Code, use .claude/skills/check-pull/SKILL.md. Confirm the skill is available in the intended project. The example needs the GitHub CLI and read access to the repository.",
      "Verify a known pull request first. Then test the case where the server returns no checks or your account cannot read them.",
    ],
    faqs: [
      {
        question: "Does the skill need MCP?",
        answer: "A client with shell access and an authorized gh installation can run these commands. A client that uses an MCP connection can request the same fields through its available tools.",
      },
      {
        question: "Does a passing result authorize a merge?",
        answer: "No. Reviews, branch protections, and permission to merge are separate. Include the commit so the reader can see when the result goes stale.",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "cli-skills-and-mcp-setup",
  },
  "claude-code-hooks-and-guardrails": {
    summary: "Test a Claude Code hook that blocks the literal command npm publish in a disposable Node.js project. Two related hooks check package.json after edits and before Claude stops. Enforce release access separately through registry permissions.",
    clients: ["Claude Code"],
    reference: { title: "Claude Code hooks reference", url: "https://code.claude.com/docs/en/hooks" },
    testCommand: String.raw`for command in 'npm publish' 'npm test'; do
  status=0
  printf '{"hook_event_name":"PreToolUse","tool_input":{"command":"%s"}}\n' "$command" |
    node .claude/check.mjs || status=$?
  printf '%s returned %s\n' "$command" "$status"
done`,
    files: [
      {
        filename: ".claude/settings.json",
        lang: "json",
        content: JSON.stringify({
          hooks: {
            PreToolUse: [{ matcher: "Bash", hooks: [projectCheck] }],
            PostToolUse: [{ matcher: "Edit|Write", hooks: [projectCheck] }],
            Stop: [{ hooks: [projectCheck] }],
          },
        }, null, 2),
      },
      {
        filename: ".claude/check.mjs",
        lang: "javascript",
        content: `import { readFileSync } from "node:fs";

const event = JSON.parse(readFileSync(0, "utf8"));
const type = event.hook_event_name;

function report(message) {
  console.error(message);
  process.exitCode = 2;
}

if (type === "PreToolUse") {
  const command = event.tool_input?.command;
  if (typeof command !== "string") {
    report("Expected a Bash command.");
  } else if (command.trim() === "npm publish") {
    report("Ask the release engineer to publish this package.");
  }
} else if (type === "PostToolUse" || (type === "Stop" && !event.stop_hook_active)) {
  try {
    JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  } catch {
    report("Check that package.json exists and contains valid JSON.");
  }
}`,
      },
    ],
    notes: [
      "Save both files under .claude in a disposable Node.js project. The example needs a package.json file and a shell that expands $CLAUDE_PROJECT_DIR.",
      "Run the sample from the project root. Expect status 2 for npm publish and 0 for npm test. The script reads the proposed commands as data and executes neither.",
      "PostToolUse checks package.json after Edit or Write. It reports invalid JSON to Claude and leaves the edit in place.",
      "At Stop, a failed check asks Claude to continue. The stop_hook_active flag lets the next stop finish even if the file needs more work.",
      "Review the script before merging these hooks with your project settings. Inspect /hooks in a trusted Claude Code session.",
    ],
    faqs: [
      {
        question: "Why return 2?",
        answer: "This synchronous PreToolUse hook leaves stdout empty. Exit 2 blocks the call and passes the stderr message to Claude. Exit 1 reports an error without blocking by default. Structured JSON decisions have separate rules.",
      },
      {
        question: "Can this control who publishes?",
        answer: "No. The example matches one string in one client. Use registry roles and release checks for authorization. A post-tool hook also runs too late to prevent the original action.",
      },
    ],
    relatedToolSlug: "agent-sandbox-policy-builder",
    relatedDocSlug: "hooks-and-cross-agent-lifecycle",
  },
  "typescript-nextjs-and-react": {
    summary: "Adapt this to an npm project with typecheck and test scripts and a Playwright test for submitting a form. Check the names in package.json first. Keep the common commands in AGENTS.md and the browser procedure in a skill.",
    clients: ["Claude Code", "Codex", "Antigravity"],
    reference: { title: "Next.js and Playwright", url: "https://nextjs.org/docs/app/guides/testing/playwright" },
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Web changes

Run \`npm run typecheck\` and \`npm test\` from the web package.
Preserve the public component props unless the request calls for a breaking change.
When changing a form, exercise the pending, failed, and completed states.
Report the route, browser, and test you used. Call out anything you could not run.`,
      },
      {
        filename: ".agents/skills/check-submit/SKILL.md",
        lang: "markdown",
        content: `---
name: check-submit
description: Verify form retries in the browser when a React submission handler changes.
---
Use the test server and a fake order endpoint.
Make the first request fail. Confirm the form preserves the draft and exposes an error.
Retry with the keyboard. Confirm one successful request and one saved order.
Run the same flow with a deliberately delayed response and a second click.
Report the request count and the stored order count separately.`,
      },
    ],
    notes: [
      "A disabled button might hide a server that accepts duplicate orders. Check what the server saved as well as what the screen showed.",
      "Use .claude/skills/check-submit for Claude Code. Adapt the assertions to the retry policy of the actual endpoint.",
    ],
    faqs: [
      {
        question: "Is a snapshot enough?",
        answer: "A snapshot can verify layout in one state. A submission test also needs to observe requests, focus after an error, and the stored result.",
      },
      {
        question: "What if only a type changed?",
        answer: "Run the type check and the affected tests. Add a browser case when the type change affects validation, serialization, or a state the user can reach.",
      },
    ],
    relatedToolSlug: "agents-md-token-auditor",
    relatedDocSlug: "structured-agent-skills-and-tdd-workflows",
  },
  "rust-cargo-and-workspace": {
    summary: "A crate can pass its own tests and break another member of the workspace. Give the agent a short edit loop and a second check that covers consumers. Adapt the feature flags to match your CI matrix.",
    clients: ["Claude Code", "Codex", "Antigravity"],
    reference: { title: "Cargo test options", url: "https://doc.rust-lang.org/cargo/commands/cargo-test.html" },
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Rust workspace

Start at the workspace root. Read the affected crate’s Cargo.toml before changing features or dependencies.
Reproduce the bug with a named test. Run it with \`cargo test -p PACKAGE TEST_NAME\` and confirm the filter ran the intended test.
Use \`cargo check -p PACKAGE\` between edits. Replace PACKAGE with the manifest’s package name.

Before review, check the whole workspace.
- \`cargo check --workspace --all-targets\`
- \`cargo fmt --all -- --check\`
- \`cargo clippy --workspace --all-targets -- -D warnings\`
- \`cargo test --workspace\`

Report features and target triples you exercised. Identify any platform or ignored test that needs a separate run.`,
      },
    ],
    notes: [
      "Replace the placeholders before sharing these instructions with the team. A filter that runs zero tests can exit successfully.",
      "For parallel builds, choose a target directory per worktree if contention matters more than the extra build space.",
    ],
    faqs: [
      {
        question: "Should the checks include every feature?",
        answer: "Some projects have mutually exclusive features. Copy the supported combinations from CI and name the one that reproduces the failure.",
      },
      {
        question: "What should a concurrency regression test show?",
        answer: "Identify which operations interleave and which result would violate the contract. Keep an input, schedule, or seed that reproduces the failure where possible.",
      },
    ],
    relatedToolSlug: "routing-toml-simulator",
    relatedDocSlug: "git-worktrees-for-coding-agents",
  },
  "swift-macos-and-appkit": {
    summary: "The example assumes an AppKit app with a Swift package for document logic. Replace the window name and test fixture with ones from your project. Record the scheme and destination used by CI if you build through Xcode.",
    clients: ["Claude Code", "Codex", "Antigravity"],
    reference: { title: "XCTest", url: "https://developer.apple.com/documentation/xctest" },
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Document editor

Run \`swift test\` from the directory containing Package.swift for changes to document parsing.
Keep the original sample file intact. Exercise save and reopen on a disposable copy.
For window changes, use the macOS UI test scheme in a dedicated login session.

Test the same document with keyboard navigation and a pointer.
Open the inspector, edit a field, close the inspector, and check where focus returns.
After saving, reopen the file and compare the edited value and an untouched field.
Report the macOS version and which parts required a graphical session.`,
      },
    ],
    notes: [
      "A parser test can compare exact values. A window test can detect focus moving to the wrong control after a sheet closes.",
      "If a CI runner lacks a window session, report the missing interaction explicitly. Keep it separate from passing package tests.",
    ],
    faqs: [
      {
        question: "Can I use this for an Xcode-only project?",
        answer: "Replace swift test with the test command for the project’s scheme and destination. Confirm the scheme includes the test target you want.",
      },
      {
        question: "Why use a copy of the file?",
        answer: "A test that modifies its fixture can make the next run start with the expected answer. Check two consecutive runs against the original input.",
      },
    ],
    relatedToolSlug: "coding-agent-workstation-bootstrap",
    relatedDocSlug: "mac-mini-always-on-coding-agent-host",
  },
  "python-uv-and-fastapi": {
    summary: "Use this for a service with a committed uv.lock and development dependencies for pytest and Ruff. The skill covers a regression that can pass in isolation and fail in a suite when a test leaves behind a dependency override.",
    clients: ["Claude Code", "Codex", "Antigravity"],
    reference: { title: "FastAPI dependency overrides", url: "https://fastapi.tiangolo.com/advanced/testing-dependencies/" },
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Python service

Run from the directory containing pyproject.toml.
Use \`uv run --locked pytest\` for tests and \`uv run --locked ruff check .\` for lint.
If the lock is out of date, explain why before changing dependencies.
Test route changes through the application with a local fake for external services.
Include a case that checks the status and response body for invalid input.`,
      },
      {
        filename: ".agents/skills/check-overrides/SKILL.md",
        lang: "markdown",
        content: `---
name: check-overrides
description: Test a FastAPI dependency override for leaks between requests in different tests.
---
Prepare a fresh app or preserve the original dependency overrides.
Use a local fake that returns a distinctive account ID. Request the test route.
Restore the original overrides in fixture teardown even when the assertion fails.
Run a second case with a different fake. Assert that the first account ID is absent.
Run both cases together and in the reverse order.`,
      },
    ],
    notes: [
      "Keep the fake accounts distinct. Two fixtures returning the same user can mask a leak.",
      "If the client looks in .claude/skills, put the skill there and keep its folder name consistent with the name field.",
    ],
    faqs: [
      {
        question: "Why run with --locked?",
        answer: "A stale lock should surface as a setup problem during a test. It should not silently change the dependency set used to investigate a failure.",
      },
      {
        question: "Is resetting the override enough?",
        answer: "Check other shared resources too. If the app writes to a database or cache, give the test a separate namespace and verify its cleanup.",
      },
    ],
    relatedToolSlug: "agents-md-token-auditor",
    relatedDocSlug: "git-worktrees-for-coding-agents",
  },
  "cloudflare-workers-d1-and-r2": {
    summary: "Imagine an upload reached object storage and the metadata write failed. A retry could leave an extra object or create a second row. Replace the example’s request ID and expected response with the contract for your service.",
    clients: ["Claude Code", "Codex", "Antigravity"],
    reference: { title: "Testing Workers with Vitest", url: "https://developers.cloudflare.com/workers/testing/vitest-integration/" },
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Worker changes

Read the Worker configuration and the test bindings before starting a test.
Use a disposable local D1 database and R2 bucket. Check for remote bindings before sending requests.
Apply migrations to the local database from an empty state.

For upload changes, run the integration suite in the Workers runtime.
Submit the same request ID twice. Read back the row count and the stored bytes.
Simulate a failed metadata write. Repeat the request and check the resulting object keys.
Record the response when a row refers to a missing object.
Keep deployment and production migrations out of the test run.`,
      },
    ],
    notes: [
      "An HTTP success response alone cannot tell you how many rows or objects the handler wrote. Assert both results.",
      "For a Durable Object, include its identity and lifecycle in the fixture. Two requests hitting different objects cannot demonstrate serialization on one object.",
    ],
    faqs: [
      {
        question: "What if a binding only exists remotely?",
        answer: "Name the missing operation. Use a local fake to exercise the handler and schedule a separate integration test against an authorized test resource.",
      },
      {
        question: "Should a missing JavaScript asset return the home page?",
        answer: "For a script URL, test the response status and content type. A success response containing the application shell can conceal an asset that was never deployed.",
      },
    ],
    relatedToolSlug: "llms-txt-and-ai-crawler-validator",
    relatedDocSlug: "cloud-relay",
  },
  "playwright-and-vapor-browser-testing": {
    summary: "An authenticated settings page should show a member the workspace name and keep it hidden from a visitor. Give the agent both cases. Playwright can use two test contexts. On macOS, Vapor Browser can use a named profile and an ephemeral tab.",
    clients: ["Claude Code", "Codex", "Antigravity"],
    reference: { title: "Playwright browser contexts", url: "https://playwright.dev/docs/browser-contexts" },
    files: [
      {
        filename: ".agents/skills/browser-verify/SKILL.md",
        lang: "markdown",
        content: `---
name: browser-verify
description: Verify what a member and a signed-out visitor can see on the same test page.
---
Ask for a test URL, a test account, and the label that should remain private.
Use separate browser contexts for the two roles.

In Playwright, start one context with the test sign-in and one without it.
In Vapor Browser, open the URL with \`--profile staging\`, then with \`--ephemeral\`.
Hand sign-in to the person if needed. Confirm the workspace again after they return.

Check that the member can see the label and that the visitor cannot.
Verify the visitor reached the intended page or sign-in prompt. A blank page is a failed test.
Report the two outcomes without including cookies, tokens, or private page text.`,
      },
    ],
    notes: [
      "Use a synthetic label that cannot occur in the public footer. Confirm the member case before interpreting an absence in the visitor case.",
      "For Claude Code, place the file under .claude/skills/browser-verify/. Run the procedure with a deliberately wrong expectation once to see whether it fails.",
    ],
    faqs: [
      {
        question: "What if an element reference expires?",
        answer: "Take a fresh snapshot and identify the control again. In Vapor Browser, use the reference and epoch from the same snapshot.",
      },
      {
        question: "Does this prove access is restricted?",
        answer: "It verifies what two browser sessions displayed. Test authorization directly on the service that returns the underlying data as well.",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "authenticated-browser-workflows-and-human-handoff",
  },
  "monorepo-git-worktrees-and-swarms": {
    summary: "Two agents are changing the importer. One owns the parser and tests. The other owns a migration guide and sample files. Decide which commit they share, where the examples live, and who runs the combined test before starting either one.",
    clients: ["Claude Code", "Codex", "Antigravity"],
    reference: { title: "Git worktree reference", url: "https://git-scm.com/docs/git-worktree" },
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Parallel work

Record the starting commit, checkout path, branch, and files you intend to change.
Inspect \`git status --short --branch\` in your checkout before editing.
Coordinate changes to shared manifests, generated clients, lockfiles, and migrations before writing them.
Use a separate test database and output directory for each checkout.

For changes to the CSV importer, give the guide writer a failing input and the expected error text.
The integration owner runs the example against the combined branch and compares the message.
Keep each worktree until its commits are accounted for and its untracked files have been inspected.`,
      },
    ],
    notes: [
      "If the shared fixture is untracked, the other worktree won’t contain it. Commit it to the common base or transfer the test input explicitly.",
      "Ask each session to report its database name and port before launching tests. Separate directories can connect to the same process.",
    ],
    faqs: [
      {
        question: "How many worktrees can I run?",
        answer: "Start with two. Measure build time, disk use, and how long review takes. Add a third only if there is independent work and enough capacity to verify the combined change.",
      },
      {
        question: "What if both changes update the lockfile?",
        answer: "Assign dependency changes to one owner. Incorporate both manifests and regenerate the lockfile with the repository’s package manager before rerunning the combined tests.",
      },
    ],
    relatedToolSlug: "routing-toml-simulator",
    relatedDocSlug: "git-worktrees-for-coding-agents",
  },
};

export const TEMPLATE_PAGES: readonly TemplatePageSpec[] = TEMPLATE_NAV_ITEMS.map(
  (nav) => {
    const detail = TEMPLATE_DETAILS[nav.slug];
    if (!detail) {
      throw new Error(`Missing TEMPLATE_DETAILS entry for ${nav.slug}`);
    }
    return {
      ...nav,
      ...detail,
      reviewedAt: REVIEWED_DATE,
      estimatedTokens: estimateTokens(detail.files),
    };
  },
);

const TEMPLATE_BY_SLUG = new Map<string, TemplatePageSpec>(
  TEMPLATE_PAGES.map((t) => [t.slug, t]),
);

export function getTemplatePageBySlug(slug: string): TemplatePageSpec | undefined {
  return TEMPLATE_BY_SLUG.get(slug);
}

export function formatTemplatesIndexMarkdown(origin = "https://vapor.town"): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    "# AGENTS.md, CLAUDE.md, and SKILL.md templates",
    "",
    "> Choose an example, check its assumptions, and merge the relevant instructions into your project. Each template includes a way to test it.",
    "",
    `- Canonical URL: ${base}/templates`,
    `- Markdown URL: ${base}/templates.md`,
    `- Reviewed: ${REVIEWED_DATE}`,
    "",
    "---",
    "",
    "## Templates",
    "",
  ];
  for (const page of TEMPLATE_PAGES) {
    lines.push(`### [${page.title}](${base}${page.path})`);
    lines.push(`- **Category:** ${page.category} · **Token footprint:** ~${page.estimatedTokens} tokens`);
    lines.push(`- **Raw Markdown:** ${base}${page.mdPath}`);
    lines.push(`- **Summary:** ${page.description}`);
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export function formatTemplatePageMarkdown(
  page: TemplatePageSpec,
  origin = "https://vapor.town",
): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `- **Category:** ${page.category}`,
    `- **Estimated size at four characters per token:** ~${page.estimatedTokens} tokens`,
    `- **Example clients:** ${page.clients.join(", ")}`,
    `- **Reviewed:** ${page.reviewedAt}`,
    `- **Canonical URL:** ${base}${page.path}`,
    `- **Markdown URL:** ${base}${page.mdPath}`,
    "",
    "---",
    "",
    page.summary,
    "",
    "## Files to adapt",
    "",
  ];
  for (const file of page.files) {
    lines.push(`### \`${file.filename}\``);
    lines.push("");
    lines.push(`\`\`\`${file.lang}`);
    lines.push(file.content);
    lines.push("```");
    lines.push("");
  }
  if (page.testCommand) {
    lines.push("## Test the example", "", "```bash", page.testCommand, "```", "");
  }
  lines.push("## What to check", "");
  lines.push(`[${page.reference.title}](${page.reference.url})`, "");
  for (const bullet of page.notes) {
    lines.push(`- ${bullet}`);
  }
  lines.push("", "## Common questions", "");
  for (const faq of page.faqs) {
    lines.push(`### ${faq.question}`, "", faq.answer, "");
  }
  lines.push(
    "## Related tools and guides",
    "",
    `- [Related tool](${base}/tools/${page.relatedToolSlug})`,
    `- [Related guide](${base}/docs/${page.relatedDocSlug})`,
    `- [All templates](${base}/templates)`,
    "",
  );
  return `${lines.join("\n").trimEnd()}\n`;
}
