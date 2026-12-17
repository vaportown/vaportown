// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { FORUM_NAV_ITEMS, type ForumNavItem } from "./forum-nav";
import { checkBrowserHandoff } from "./browser-handoff";

export interface ForumThreadSpec extends ForumNavItem {
  readonly questionHeading: string;
  readonly symptom: string;
  readonly example: string;
  readonly steps: readonly string[];
  readonly codeBlock: { readonly title: string; readonly lang: string; readonly code: string };
  readonly keptDecision: string;
  readonly relatedDocSlug: string;
  readonly relatedToolSlug: string;
  readonly reference: { readonly title: string; readonly url: string };
}

function forumMeta(slug: string): ForumNavItem {
  const found = FORUM_NAV_ITEMS.find((f) => f.slug === slug);
  if (!found) throw new Error(`Missing FORUM_NAV_ITEMS entry for ${slug}`);
  return found;
}

export const FORUM_THREADS: readonly ForumThreadSpec[] = [
  {
    ...forumMeta("claude-code-429-rate-limit-and-5-hour-window-recovery"),
    questionHeading: "Will starting another client lose the failing test?",
    symptom: "HTTP 429 or a usage limit with a reset time",
    example: "A refactor is halfway through. The editor shows local changes, the test runner may be running, and the terminal has stopped producing an answer.",
    steps: [
      "Check the checkout before changing the login. The first three commands below show the branch, staged and unstaged changes, and the names of untracked files. Take note of any test outside version control. Check whether the previous process can write to this directory.",
      "Read the full error. A short request throttle calls for backoff. A subscription limit may include a reset time. Check the status of every applicable window. An HTTP code alone cannot tell you which one applies.",
      "If you launched Claude through Vapor, look for a handoff in the running pane before starting a second writer. An eligible replacement starts a new session in the same directory. If no replacement is available, leave a short note with the failing test, the last result, and any operation whose outcome is unknown.",
    ],
    codeBlock: {
      title: "Inspect local changes and the pool",
      lang: "bash",
      code: `git status --short --branch
git diff --stat
git diff --cached --stat
vapor harness status`,
    },
    keptDecision: "Keep one writer in this checkout. Verify the test and any pending operation before resuming on another subscription.",
    relatedDocSlug: "quota-errors-and-limit-troubleshooting",
    relatedToolSlug: "subscription-pool-planner",
    reference: { title: "Claude API error types", url: "https://platform.claude.com/docs/en/api/errors" },
  },
  {
    ...forumMeta("codex-cli-landlock-seatbelt-eperm-sandbox-fixes"),
    questionHeading: "Why can Cargo build in my terminal but fail in the agent’s worktree?",
    symptom: "Operation not permitted (os error 1)",
    example: "The build reaches the compiler. The first error names a cache directory outside the checkout. A second attempt from a terminal succeeds.",
    steps: [
      "Compare the failure path with the actual working directory and any configured target directory. A linked worktree can also keep Git metadata outside the checkout. The commands below show the Git paths without editing either tree.",
      "Check the sandbox in Codex and the operating system permissions. A path outside the workspace is one possible cause. If the operation also fails outside Codex, inspect ownership, filesystem permissions, and local device policies before changing the client.",
      "For a trusted Rust project in workspace-write mode, try a target directory inside the checkout. This one setting applies to the indicated run. If the next error names another path, investigate that path separately.",
    ],
    codeBlock: {
      title: "Inspect paths and test a local build directory",
      lang: "bash",
      code: `pwd
git rev-parse --git-dir --git-common-dir
printf '%s\\n' "\${CARGO_TARGET_DIR:-no target override}"
CARGO_TARGET_DIR="$PWD/target" cargo check --offline`,
    },
    keptDecision: "Keep build output inside this checkout. Review writes to shared Git directories separately from writes to temporary build products.",
    relatedDocSlug: "coding-agent-sandboxing-and-permissions",
    relatedToolSlug: "agent-sandbox-policy-builder",
    reference: { title: "Codex sandbox settings", url: "https://learn.chatgpt.com/docs/sandboxing" },
  },
  {
    ...forumMeta("macos-wkwebview-webauthn-passkey-notallowederror"),
    questionHeading: "Does NotAllowedError mean the hardware key is broken?",
    symptom: "NotAllowedError from navigator.credentials.get()",
    example: "A site asks for a passkey during a staging check. The prompt closes and the browser reports an error. The agent can see a sign-in page again.",
    steps: [
      "That exception has several possible causes. For example, the user may have canceled the request or the operation may have timed out. Check the exact site, selected account, and method the site offered before trying again.",
      "A hidden Vapor Browser tab can return NotAllowedError when the passkey needs confirmation. Run the example in a Mac terminal. Choose the number beside the staging tab with the expected address. Press Return without a number to stop.",
      "Ask the person to complete the challenge in the native window. The example reads the page only after Return to agent. Check the site, account, and workspace in the snapshot before continuing.",
      "If the site requires a sign-in method unavailable in this browser, stop and use an approved browser for that step. A successful sign-in elsewhere may leave the agent’s profile signed out.",
    ],
    codeBlock: {
      title: "Pause work in the current tab",
      lang: "bash",
      code: `(
  tabs=$(vapor-browser tabs --profile staging) || exit 1
  printf '%s' "$tabs" | plutil -p - || exit 1
  printf 'Staging tab number: '
  IFS= read -r n || exit 1
  [[ "$n" =~ ^[0-9]+$ ]] || exit 1
  tab=$(printf '%s' "$tabs" | plutil -extract "$n.tabId" raw -expect string - |
    awk 'END { if (NR == 1 && /^tab_[0-9]+$/) print }')
  test -n "$tab" || exit 1
${checkBrowserHandoff('vapor-browser show "$tab" --wait --message "Check the site and complete the staging sign-in."')}
  vapor-browser snapshot "$tab"
)`,
    },
    keptDecision: "Keep the challenge in the browser. Resume only after confirming the destination and account.",
    relatedDocSlug: "authenticated-browser-workflows-and-human-handoff",
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    reference: { title: "WebAuthn specification", url: "https://www.w3.org/TR/webauthn-3/" },
  },
  {
    ...forumMeta("git-worktree-index-lock-and-shared-cache-collisions"),
    questionHeading: "Why would two branches contend for the same index?",
    symptom: "Unable to create index.lock: File exists",
    example: "Two agents have different assignments and separate terminal panes. One cannot stage a change. It is unclear which directory either agent actually opened.",
    steps: [
      "Run the commands below in both panes. Compare the absolute worktree and index paths. If the same index appears twice, both panes are editing one checkout or share an explicit index override. Give one writer a separate worktree before retrying.",
      "If the paths differ, check for an active Git operation in the affected worktree, including a commit waiting for an editor. Give the operation time to finish. Removing a lock while a writer is active can interfere with that operation.",
      "A compiler cache lock or a port in use needs a different fix. Give each run its own output directory or port. Moving the Git index won’t move a shared database.",
    ],
    codeBlock: {
      title: "Compare these paths in both terminals",
      lang: "bash",
      code: `git rev-parse --show-toplevel
git rev-parse --path-format=absolute --git-path index
git worktree list`,
    },
    keptDecision: "Assign each writer a checkout and record the path in the brief. Check for shared resources again when the error comes from the build tool.",
    relatedDocSlug: "git-worktrees-for-coding-agents",
    relatedToolSlug: "routing-toml-simulator",
    reference: { title: "Git worktree reference", url: "https://git-scm.com/docs/git-worktree" },
  },
  {
    ...forumMeta("mcp-stdio-jsonrpc-stdout-corruption-and-schema-bloat"),
    questionHeading: "Can a startup message break a working MCP tool?",
    symptom: "Unexpected token while parsing the first message",
    example: "The server works when started by hand. A client using standard input and output refuses the connection before it lists any tools.",
    steps: [
      "Look at the first line of server output using a test process that contains no private data. With MCP over stdio, each line on standard output must be a protocol message. A banner such as “Starting” can cause the parser to stop before it sees the first response.",
      "In an application you control, send diagnostics to standard error. Keep protocol output under the MCP transport’s control. The small Node example writes a diagnostic and verifies that its standard output is empty. Then connect the client to the actual server and request the tool list.",
      "A large tool list is a separate question. Check how much of each definition the client loads before replacing an integration or estimating its context cost.",
    ],
    codeBlock: {
      title: "Route a diagnostic to standard error",
      lang: "bash",
      code: `dir=$(mktemp -d)
node -e 'console.error("Starting")' > "$dir/protocol" 2> "$dir/log"
test ! -s "$dir/protocol" && grep -x Starting "$dir/log"`,
    },
    keptDecision: "Reserve standard output for MCP messages. Verify the initialization exchange before optimizing tool definitions.",
    relatedDocSlug: "cli-skills-and-mcp-setup",
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    reference: { title: "MCP stdio transport", url: "https://modelcontextprotocol.io/specification/2025-11-25/basic/transports" },
  },
  {
    ...forumMeta("claude-code-200k-context-cliff-and-compact-timing"),
    questionHeading: "I’m near 200,000 tokens. Should I compact before the next test?",
    symptom: "A long conversation and a growing context meter",
    example: "The session has explored several files and found one failing command. The next step is to edit a parser. The subscription meter and the conversation’s token count show different numbers.",
    steps: [
      "Check the model, billing method, and the context available in this client. Context length, the price of a request, and subscription usage measure different things. A count of 200,000 or 272,000 tokens is insufficient to infer a price increase.",
      "Before using /compact, record the smallest failing input, the test command, and the exact expected result. If the issue is a single giant input, reduce that input too. If it’s a provider quota, a shorter conversation won’t renew it.",
      "After compaction, ask the agent to explain the next test using the note. Compare the answer with the actual test file. Restore missing details before asking for an edit.",
    ],
    codeBlock: {
      title: "Example note for the next attempt",
      lang: "text",
      code: `Test       npm test -- parse-name
Input      a quoted field with a trailing space
Expected   Preserve spaces inside the quotes
Observed   The last space is missing
Next       Add a test for that case before changing the parser`,
    },
    keptDecision: "Compact when a summary and a reproducible test can replace the search history. Verify the expected result before continuing.",
    relatedDocSlug: "context-engineering-compaction-and-subagents",
    relatedToolSlug: "context-window-and-compaction-simulator",
    reference: { title: "Claude Code context and compaction", url: "https://code.claude.com/docs/en/context-window" },
  },
];

export function getForumThreadBySlug(slug: string): ForumThreadSpec | undefined {
  return FORUM_THREADS.find((t) => t.slug === slug);
}

export function renderForumThreadMarkdown(
  thread: ForumThreadSpec,
  origin: string,
): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    `# ${thread.title}`,
    "",
    `> ${thread.description}`,
    "",
    `- Category: ${thread.category}`,
    `- Published: ${thread.publishedAt}`,
    `- Canonical URL: ${base}${thread.path}`,
    `- Markdown URL: ${base}${thread.mdPath}`,
    "",
    "---",
    "",
    `## ${thread.questionHeading}`,
    "",
    `Example symptom: \`${thread.symptom}\``,
    "",
    thread.example,
    "",
    "## What to check",
    "",
    ...thread.steps.flatMap((p) => [p, ""]),
    `\`\`\`${thread.codeBlock.lang}`,
    thread.codeBlock.code.trim(),
    "```",
    "",
    "## A decision to keep in Forum",
    "",
    `> ${thread.keptDecision}`,
    "",
    `[Source: ${thread.reference.title}](${thread.reference.url}) · [Related guide](${base}/docs/${thread.relatedDocSlug}) · [Related tool](${base}/tools/${thread.relatedToolSlug}) · [Vapor Forum](${base}/forum)`,
    "",
  ];
  return lines.join("\n");
}
