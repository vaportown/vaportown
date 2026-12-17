// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CLI_SOURCE, MAC_HOST_SETUP, MAC_VERSION, REPOS, TRAIL_FEE_EXAMPLE, TRAIL_PAYER_LOOKUP, TRAIL_PAYER_STEP, VLINT_RELEASE } from "./product";
import { COMPARE_NAV_ITEMS, type CompareNavItem } from "./compare-nav";
import { type ComparisonTable, tableMarkdown } from "./compare-groups";
import browserArchive from "./browser-archive.json";
import { checkBrowserHandoff } from "./browser-handoff";

// claim[browser.archive]
const browserFootprint = `Vapor Browser ${browserArchive.version}, ${(browserArchive.unpackedBytes / 1_000_000).toFixed(1)} MB unpacked`;

// The two amounts use the same hypothetical increase. Count only stops the plan avoids.
const monthlyIncrease = 100;
const costPerStop = (avoided: number) => monthlyIncrease / avoided;

type Link = readonly [label: string, href: string];

interface ComparisonSection {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly references?: readonly Link[];
  readonly codeBlock?: { title: string; lang: string; code: string };
}

export interface ComparisonPageSpec extends CompareNavItem {
  readonly reviewedAt: string;
  readonly summary: string;
  readonly table: ComparisonTable;
  readonly sections: readonly ComparisonSection[];
  readonly faqs: readonly { question: string; answer: string }[];
  readonly related: readonly Link[];
}

function navMeta(slug: string): CompareNavItem {
  const found = COMPARE_NAV_ITEMS.find((c) => c.slug === slug);
  if (!found) throw new Error(`Missing COMPARE_NAV_ITEMS entry for ${slug}`);
  return found;
}

export const COMPARE_PAGES: readonly ComparisonPageSpec[] = [
  {
    ...navMeta("codex-vs-claude-code"),
    reviewedAt: "2026-12-13",
    summary: "Choose Codex CLI if your first priority is a separate review of the working tree. Start with Claude Code if your team relies on rules for individual tools. Both can edit a repository and run tests. You can compare them without changing your main checkout.",
    table: {
      title: "Where to look during a trial",
      columns: ["Start here", "What to observe", "When to choose it"],
      rows: [
        ["Codex CLI", "https://learn.chatgpt.com/docs/codex/cli", "Run /permissions before editing", "Use /review to inspect the edits afterward", "You want an explicit review step at the terminal"],
        ["Claude Code", "https://code.claude.com/docs/en/permissions", "Inspect tool rules with /permissions", "Check which commands run and which need a decision", "You maintain permission rules for particular tools and commands"],
        ["Both through Vapor", "/docs/in-place-rotation", "Select a configured subscription for each client", "Watch which session takes over if an eligible handoff occurs", "You regularly lose time to usage limits on a single subscription"],
        ["Git alone", "https://git-scm.com/docs/git-diff", "Read the patch and rerun the test", "Check for changes outside the requested files", "You have both patches and want to judge them without the agents’ summaries"],
      ],
    },
    sections: [
      {
        id: "where-codex-wins",
        heading: "Start both agents at the failing commit",
        paragraphs: [
          "Pick a small bug with a test you can run offline. For example, an empty search returns the first page of results. The test should expect an empty list. Put that test in the starting commit so both agents get it.",
          "In a repository with a commit, run the block on macOS or Linux. The two new directories start at the same revision. Each has its own files. Give them separate test databases if the project writes outside the checkout.",
        ],
        codeBlock: {
          title: "Create two checkouts and print their locations",
          lang: "sh",
          code: `(
  set -e
  root=$(mktemp -d)
  start=$(git rev-parse HEAD)
  git worktree add --detach "$root/codex" "$start"
  git worktree add --detach "$root/claude" "$start"
  printf '%s\\n' "$root/codex" "$root/claude"
)`,
        },
        references: [
          ["How Git worktrees share repository state", "https://git-scm.com/docs/git-worktree"],
        ],
      },
      {
        id: "where-claude-code-wins",
        heading: "Keep the instructions and permissions comparable",
        paragraphs: [
          "Open Codex in the first directory and Claude Code in the second. Give both the exact test command and ask for the smallest fix that preserves nonempty searches. Ask them to leave the changes uncommitted. Record the selected model, permission settings, and any extra instructions each agent loaded.",
          "If AGENTS.md tells Codex which fixture to use and CLAUDE.md leaves Claude to find it, you’re comparing two setups. That may be the comparison you want. To isolate the effect, repeat the trial with the same instruction in both places.",
        ],
        references: [
          ["How Codex reads AGENTS.md", "https://learn.chatgpt.com/docs/agent-configuration/agents-md"],
          ["How Claude Code loads project instructions", "https://code.claude.com/docs/en/memory"],
        ],
      },
      {
        id: "pooling-both",
        heading: "Read the patches before the explanations",
        paragraphs: [
          "Run the same search tests yourself in each directory. Add one case the prompt omitted, such as a query containing only spaces. Check the product’s intended behavior before scoring it.",
          "A useful result might be that both repairs pass but one also changes pagination. Count the review and cleanup that change requires. For repeated work, that can matter more than who answered first.",
        ],
        codeBlock: {
          title: "Find edits and new files in each checkout",
          lang: "sh",
          code: `git status --short --untracked-files=all
git diff HEAD --stat
git diff --check HEAD`,
        },
      },
    ],
    faqs: [
      {
        question: "Is this a model benchmark?",
        answer: "It compares two configured terminal agents on one change. Models, context, permissions, and retries affect the outcome. Repeat it on representative changes before standardizing.",
      },
      {
        question: "Can I keep one patch?",
        answer: "Yes. Create a branch in that checkout before committing. Use git worktree list to find both directories. Remove a worktree with Git only after saving any work you want.",
      },
    ],
    related: [
      ["Compare usage costs", "/tools/agent-cost-calculator"],
      ["Which weekly limit did you reach?", "/blog/subscription-yield-measured-locally"],
      ["Worktree setup", "/docs/git-worktrees-for-coding-agents"],
      ["Compare ways to coordinate agents", "/blog/above-the-harness"],
    ],
  },
  {
    ...navMeta("claude-code-vs-cursor"),
    reviewedAt: "2026-12-13",
    summary: "Keep Claude Code in your editor if the job starts with a highlighted function and ends in the terminal. Choose Cursor’s successor, Grok Build, if you want to follow the change in its Agents Window and inspect the patch there. With two repositories, first decide how you’ll test the boundary between them.",
    table: {
      title: "Where the change starts",
      columns: ["Give it context", "Read the result", "Reason to choose it"],
      rows: [
        ["Claude Code in VS Code", "https://code.claude.com/docs/en/vs-code", "Point the extension at a file or selection", "Review the plan and edits beside the source", "Keep your editor, debugger, and project settings"],
        ["Grok Build desktop", "https://docs.grok.com/build/agents-window/help/getting-started/first-project", "Mention a file or folder with @", "Inspect the diff and reject unwanted edits", "Keep agent work and review together in the desktop app"],
        ["Claude Code CLI", "https://code.claude.com/docs/en/common-workflows", "Open the checkout and describe the change", "Run the project’s test command and inspect Git", "Work over an ordinary terminal connection"],
        ["Zed", "https://zed.dev/docs/ai/agent-panel", "Open a thread in the Agent Panel", "Inspect proposed changes in the editor", "Use agents alongside Zed’s editing tools"],
      ],
    },
    sections: [
      {
        id: "where-cursor-wins",
        heading: "What changed for Cursor users",
        paragraphs: [
          "Cursor became the Grok Build desktop app. Its companion terminal client runs as grok. The familiar choice between an editor and a terminal doesn’t tell you much here. Claude Code also has editor extensions. Start by identifying the view where you want to inspect the work.",
        ],
        references: [
          ["Cursor’s announcement about Grok Build", "https://forum.cursor.com/t/cursor-is-now-grok-build/179623"],
          ["Grok Build terminal client", "https://docs.grok.com/build/overview"],
        ],
      },
      {
        id: "where-claude-code-wins",
        heading: "Rename a field without breaking an older client",
        paragraphs: [
          "Suppose the API returns display_name and a new web client expects name. The user’s selected line is in the web client. A change there can pass local tests and break against the deployed API.",
          "Give the agent one response from the old API and one from the proposed API. Ask it to show which client versions each response supports. If the old client must work during rollout, a compatible server change may need to ship before the new client. Neither editor selection nor a longer prompt supplies that deployment policy.",
        ],
      },
      {
        id: "hybrid-workflow",
        heading: "Review each repository on its own",
        paragraphs: [
          "Ask for two patches and a deployment order. Before accepting either, check the changed paths in both roots. Then run the old client against the new response and the new client against the old one. A missed combination is a more useful finding than a preference for one chat panel.",
        ],
        codeBlock: {
          title: "Inspect two sibling checkouts from their parent directory",
          lang: "sh",
          code: `git -C api status --short
git -C web status --short`,
        },
      },
    ],
    faqs: [
      {
        question: "Do I need to move both repositories into one workspace?",
        answer: "No. A versioned response fixture can travel between projects. Separate the sessions when reviewers, access rights, or release dates differ.",
      },
      {
        question: "Does Vapor launch Grok Build?",
        answer: "Vapor launches Claude Code, Codex, and Antigravity. You can open the checkout in another editor and review the changes there.",
      },
    ],
    related: [
      ["Compare Codex and Cursor", "/compare/codex-vs-cursor"],
      ["Separate two checkouts", "/docs/git-worktrees-for-coding-agents"],
    ],
  },
  {
    ...navMeta("antigravity-vs-claude-code"),
    reviewedAt: "2026-12-13",
    summary: "Choose Antigravity to ask for a browser walkthrough and comment on what the agent saw. Choose Claude Code with your project’s browser tests for a repeatable failure. Cursor’s successor, Grok Build, can also drive a browser and show edits in its agent workspace.",
    table: {
      title: "What the reviewer gets",
      columns: ["Start with", "Review", "Good reason to use it"],
      rows: [
        ["Antigravity", "https://antigravity.google/docs/commands/browser/", "A /browser request with a URL and viewport", "A screenshot or page observation from the browser agent", "Keep visual feedback in the conversation"],
        ["Claude Code", "https://code.claude.com/docs/en/common-workflows", "The command that reproduces the failure", "A change to the application and its regression test", "Use the repository’s own test runner"],
        ["Grok Build", "https://docs.grok.com/build/agents-window/agent/overview", "A prompt with browser access and relevant files", "The browser result alongside the agent’s file changes", "Inspect or restore a file checkpoint while iterating"],
        ["Playwright Test", "https://playwright.dev/docs/emulation", "A scripted interaction at a fixed viewport", "An assertion a teammate can rerun in CI", "Keep the regression test independent of any agent"],
      ],
    },
    sections: [
      {
        id: "where-antigravity-wins",
        heading: "Give the browser a specific failure",
        paragraphs: [
          "A customer opens the cart on a phone. The order total looks right, but a fixed footer covers the button for continuing to payment. A screenshot can show the overlap. An action on the button can tell you whether the browser will deliver a click.",
          "Run the site locally with a test order and a payment stub. Replace the address below with the test server. Ask for the state immediately before the click, then the heading on the next screen.",
        ],
        codeBlock: {
          title: "In Antigravity",
          lang: "text",
          code: "/browser Open http://localhost:3000/cart at 320 by 700. Capture the bottom of the cart. Click Continue once. Report the next heading and stop before payment.",
        },
        references: [
          ["Review artifacts in Antigravity CLI", "https://antigravity.google/docs/cli/artifacts/"],
          ["How Antigravity reports shared limits", "/blog/subscription-yield-measured-locally#antigravity-dual-buckets"],
        ],
      },
      {
        id: "where-claude-and-cursor-win",
        heading: "Keep the action in the repository",
        paragraphs: [
          "If a test covers the cart on desktop, ask Claude Code to run it at 320 pixels and preserve the failing case before editing CSS. In Grok Build, supply the same viewport and inspect the browser result next to the diff.",
          "Repeat at desktop width as a control. If both widths fail before the click, check the cart fixture. A missing item can disable Continue at every width.",
        ],
        references: [
          ["Cursor’s announcement about Grok Build", "https://forum.cursor.com/t/cursor-is-now-grok-build/179623"],
          ["Playwright’s checks before a click", "https://playwright.dev/docs/actionability"],
        ],
      },
      {
        id: "three-provider-stack",
        heading: "Decide what belongs in every review",
        paragraphs: [
          "Use the screenshot to discuss spacing and the test to guard the transition. Save both if the bug is a button that works while obscuring the total. A passing click alone would let that design through.",
          "Vapor can start Antigravity or Claude Code from the terminal. If your workflow already runs one test under a single subscription, adding subscription routing won’t make the assertion stronger.",
        ],
      },
    ],
    faqs: [
      {
        question: "Does a screenshot prove the button works?",
        answer: "No. The browser might paint the button under a transparent element that intercepts the click. Assert the next visible state.",
      },
      {
        question: "Can I reuse my normal session for the test?",
        answer: "Use a dedicated test account. A saved cart or an earlier sign-in in your usual profile can skip the very screen you need to test.",
      },
    ],
    related: [
      ["Check a browser sign-in", "/blog/agent-browsers-and-vapor-browser"],
      ["Compare visual tests", "/compare/user-journey-verification-vs-visual-regression"],
    ],
  },
  {
    ...navMeta("opencode-vs-claude-code"),
    reviewedAt: "2026-12-13",
    summary: "Choose OpenCode when you want to select among providers inside one coding client. Choose Claude Code directly when your team already maintains Claude settings and permissions. You can also connect OpenCode to a local Claude Code installation. That option changes the interface while keeping Claude Code involved in execution.",
    table: {
      title: "Who handles the next request?",
      columns: ["Where you choose", "Who receives the work", "What to verify"],
      rows: [
        ["OpenCode", "https://opencode.ai/docs/providers/", "Use /connect and /models", "The provider behind the selected model", "Whether the connection uses plan access or a metered API key"],
        ["OpenCode with Claude Agent", "https://opencode.ai/docs/providers/", "Connect Claude Agent after signing in to Claude Code", "A local Claude Code process", "The compatible Claude Code version and the identity signed in there"],
        ["Claude Code", "https://code.claude.com/docs/en/overview", "Choose a Claude Code sign-in and model", "The configured Claude service or supported provider", "Your organization’s required settings and permission policy"],
        ["OpenRouter", "https://openrouter.ai/docs/features/provider-routing", "Choose a model and provider policy for an API request", "A provider selected by the gateway", "Which providers may process the request and how fallback works"],
        ["Vapor", "/docs/in-place-rotation", "Launch a supported vendor CLI on the host", "A session using an eligible subscription", "What context the next session receives if a limit interrupts work"],
      ],
    },
    sections: [
      {
        id: "where-opencode-wins",
        heading: "Try two connections that show the same model",
        paragraphs: [
          "Suppose you have a ChatGPT subscription and a separate API billing arrangement. OpenCode documents a ChatGPT sign-in alongside other provider connections. The displayed model name alone cannot identify the payer.",
          "For each approved connection, record the selected provider, the login method, and where you expect usage to appear. Run a short prompt with synthetic data. Inspect the appropriate usage screen. A client showing zero API cost on a plan says little about how much quota remains.",
        ],
        references: [
          ["OpenCode providers and sign-in methods", "https://opencode.ai/docs/providers/"],
          ["OpenCode permission rules", "https://opencode.ai/docs/permissions/"],
        ],
      },
      {
        id: "subscription-subsidy-gap",
        heading: "What if you reach a limit halfway through?",
        paragraphs: [
          "Changing a model inside a client, choosing another endpoint for an API call, and starting a new session on a different subscription have different consequences. Ask which process keeps the conversation and which subscription pays for the next call.",
          "Vapor can start a fresh Claude Code or Codex session in the same terminal pane and pass along recent context when a suitable replacement is available. It doesn’t launch OpenCode. Keep OpenCode if its integrated model selection solves your problem.",
        ],
        references: [
          ["Follow an in-place handoff", "/blog/rex-and-the-layer-above-the-harness"],
        ],
      },
    ],
    faqs: [
      {
        question: "Can I use a Claude plan with OpenCode?",
        answer: "OpenCode documents a Claude Agent connection that uses Claude Code running locally. Check the version and sign-in requirements in the provider guide. This is a separate connection from an Anthropic API key.",
      },
      {
        question: "Will the two clients enforce identical permissions?",
        answer: "Check the actions each client requests and the policies applied where the tools run. A successful model sign-in establishes neither file access nor permission to run arbitrary commands.",
      },
    ],
    related: [
      ["Compare routing methods", "/compare/local-subscription-routing-vs-api-gateways"],
      ["Check a permission policy", "/tools/agent-sandbox-policy-builder"],
    ],
  },
  {
    ...navMeta("vapor-browser-vs-playwright-mcp"),
    reviewedAt: "2026-12-13",
    summary: "Use Playwright MCP if your agent already speaks MCP and you need to choose a browser engine. Use a browser CLI if the agent can run shell commands. Vapor Browser runs on Apple silicon Macs with macOS 14 or later. Agents can share one sign-in across separate tabs in a named WebKit profile.",
    table: {
      title: "Where the sign-in lives",
      columns: ["Interface", "How to isolate a visitor", "Better than Vapor Browser at"],
      rows: [
        ["Vapor Browser", "/docs/vapor-browser", "CLI and MCP server on an Apple silicon Mac", "Open an ephemeral tab outside the named profile", "Testing a Chromium extension needs a different browser."],
        ["Playwright MCP", "https://github.com/microsoft/playwright-mcp", "A browser server for MCP clients", "Start an isolated session without saved storage", "Choosing Chromium, Firefox, or WebKit from the same MCP client"],
        ["Playwright CLI", "https://github.com/microsoft/playwright-cli", "Commands and snapshot references", "Use a separate session for the second identity", "Adding browser commands to a Playwright workflow"],
        ["agent-browser", "https://github.com/vercel-labs/agent-browser", "Browser commands with compact snapshots", "Use independent sessions for the two identities", "Running an agent browser CLI on Linux"],
        ["Playwright Test", "https://playwright.dev/docs/browser-contexts", "Test code", "Create two browser contexts in one test", "Repeating the check in CI with assertions"],
      ],
    },
    sections: [
      {
        id: "token-overhead-math",
        heading: "Compare the cost of one completed check",
        paragraphs: [
          "Ask each agent to open an invitation as a member and as a signed-out visitor. A useful result includes the response for each identity and an assertion that the visitor didn’t receive private notes.",
          "Record model calls, tool definitions sent, page data returned, retries, and whether both assertions passed. A large accessibility tree or a full screenshot can outweigh the initial tool description. Count what the client sent to the model, including cached input. Comparisons based on one assumed schema size miss this.",
        ],
        references: [
          ["Inspect one transcript’s cost", "/blog/measuring-ai-subscription-subsidies"],
        ],
      },
      {
        id: "wkwebsitedatastore-and-auth-handoff",
        heading: "Make the sign-in difference visible",
        paragraphs: [
          "Replace the example origin with your staging site. Sign in yourself, check the site and identity, and choose Return to agent. If you cancel, the example stops before opening the invitation. The first open should show the member view. The second should show only what you intend a visitor to see.",
          `The Mac release measured here is ${browserFootprint}. That figure covers the unpacked files. It excludes macOS WebKit, profile data, and memory while running.`,
        ],
        codeBlock: {
          title: "Compare one URL with two identities",
          lang: "sh",
          code: `(
  site=https://staging.example.com
${checkBrowserHandoff('vapor-browser login staging "$site" --message "Sign in with the staging account and choose Return to agent."')}
  vapor-browser open "$site/invite" --profile staging || exit 1
  vapor-browser open "$site/invite" --ephemeral
)`,
        },
        references: [
          ["Run a two-context example in Chromium", "/blog/agent-browsers-and-vapor-browser"],
        ],
      },
      {
        id: "where-chromium-tools-win",
        heading: "When the browser engine matters",
        paragraphs: [
          "If the defect affects a Chrome extension or only reproduces in Firefox, start with the affected browser. Playwright MCP supports an isolated mode and distinct profile directories. Its documentation warns that two instances cannot use the same persistent profile at once.",
          "In CI, create the identities in the test. A developer’s interactive login should be unnecessary for every rerun.",
        ],
        references: [
          ["Playwright authentication and saved state", "https://playwright.dev/docs/auth"],
        ],
      },
    ],
    faqs: [
      {
        question: "Is a second tab a separate identity?",
        answer: "Tabs in one profile can share cookies. Use a separate context or profile for a different identity and verify the account on screen.",
      },
      {
        question: "Can an agent keep my password out of its prompt?",
        answer: "Complete the sign-in in the browser yourself. The resulting session can act with your permissions. Give the test user only the permissions the check needs.",
      },
    ],
    related: [
      ["Set up Vapor Browser", "/docs/vapor-browser"],
      ["Compare browser agents", "/compare/vapor-browser-vs-agent-browser-and-browser-use"],
      ["Estimate tool overhead", "/tools/mcp-vs-cli-token-estimator"],
    ],
  },
  {
    ...navMeta("terminals-for-coding-agents"),
    reviewedAt: "2026-12-13",
    summary: "If you lose track of which agent needs you, look for a terminal with notifications. If closing your laptop ends a remote build, put the process in a persistent session on the remote host. Those two changes work together.",
    table: {
      title: "What survives a disconnect?",
      columns: ["What you connect to", "What you can return to", "Better than Vapor at"],
      rows: [
        ["Your usual terminal", "/docs/getting-started", "The local shell", "The current job while the shell and process stay alive", "Keeping the configuration and shortcuts you know"],
        ["Ghostty", "https://ghostty.org/docs/features", "A terminal emulator", "A terminal with keyboard and graphics protocol support", "Choosing how the terminal draws and handles keys"],
        ["cmux", "https://github.com/manaflow-ai/cmux", "A Mac terminal with vertical tabs", "Workspaces and notifications for agent activity", "Finding a waiting agent among many local tabs"],
        ["tmux", "https://github.com/tmux/tmux/wiki/Getting-Started", "A server on the execution host", "The same live terminal after detaching", "Keeping arbitrary shell programs running behind SSH"],
        ["WezTerm", "https://wezterm.org/multiplexing.html", "A local or remote multiplexer", "Panes in a multiplexing domain", "Managing remote and local terminal domains in one application"],
        ["Zellij", "https://zellij.dev/documentation/session-resurrection", "A terminal workspace", "A live session or a saved layout with commands to restart", "Recreating a workspace after the session exits"],
        ["Mosh", "https://mosh.org/", "A roaming remote shell", "The connection after an IP address change", "Handling intermittent connectivity while typing"],
        ["Rex", "https://www.superlogical.com/rex/docs/installation", "A terminal server with addressable panes", "A managed pane on the host", "Supplying the terminal infrastructure Vapor can dispatch into"],
        ["Vapor", "/docs/in-place-rotation", "A vendor CLI running inside your terminal", "A handoff in the same pane at a supported usage limit", "You supply the terminal and the host."],
      ],
    },
    sections: [
      {
        id: "what-agents-stress",
        heading: "Disconnect without killing the test",
        paragraphs: [
          "On a host with tmux, start a named session in the background. The example runs cat, which waits for input. Check its process ID. Close the connecting terminal, reconnect to the same host as the same user, and repeat the last two commands.",
          "The number should match. Attach with tmux attach -t review and press Ctrl+D on an empty line to finish cat. Use an unused session name. A reboot is a different test. Restoring a window arrangement after reboot doesn’t bring the previous process back.",
        ],
        codeBlock: {
          title: "Check a detached process",
          lang: "sh",
          code: `tmux new-session -d -s review 'cat'
tmux has-session -t review
tmux list-panes -t review -F '#{pane_pid}'`,
        },
      },
      {
        id: "choosing-your-stack",
        heading: "Choose what else the terminal needs to do",
        paragraphs: [
          "For a long build, start with a multiplexer on the machine doing the work. For interruptions caused by a subscription limit, look at the CLI and its usage meter. Reattaching to a pane will show the same limit.",
          "Vapor runs in your terminal on macOS or Linux. Add Rex when you want the daemon to launch work in a pane it can address later. On a Mac, Rex requires macOS 15 or later. Linux supports the Rex server. For an interactive session you start yourself, Rex is optional.",
        ],
        references: [
          ["Dispatch a session to a Rex pane", "/docs/rex-task-dispatch"],
        ],
      },
    ],
    faqs: [
      {
        question: "Will a worktree preserve a running process?",
        answer: "A worktree preserves files and a Git checkout. It doesn’t keep the process or connection alive.",
      },
      {
        question: "What should I test before leaving a long job?",
        answer: "Use a disposable command, reconnect from a second window, and check its output. Make sure the host will remain awake.",
      },
    ],
    related: [
      ["Trace a handoff in one pane", "/blog/rex-and-the-layer-above-the-harness"],
      ["Check platform support", "/blog/cross-platform-rust"],
    ],
  },
  {
    ...navMeta("coding-agent-memory-and-coordination"),
    reviewedAt: "2026-12-13",
    summary: "Put a lasting project rule in version control. Choose memory when an agent should recall earlier work, a checkpoint when you need the conversation behind a commit, and a task record when two agents might start the same repair.",
    table: {
      title: "Which record will the next agent need?",
      columns: ["Record", "What it answers", "Better than Vapor at"],
      rows: [
        ["CLAUDE.md", "https://code.claude.com/docs/en/memory", "Reviewed project instructions", "Which command tests a migration here?", "Loading a Claude-specific rule at session start"],
        ["AGENTS.md", "https://learn.chatgpt.com/docs/agent-configuration/agents-md", "Instructions scoped to directories", "What conventions apply inside this package?", "Carrying project guidance in Git for compatible clients"],
        ["Letta", "https://docs.letta.com/v1-sdk/concepts/stateful-agents", "An agent’s state and memory", "What did this agent learn earlier?", "Designing the persistent memory of an agent you build"],
        ["Entire", "https://github.com/entireio/cli", "Checkpoints tied to Git history", "Which conversation led to this change?", "Tracing a commit back to the work that produced it"],
        ["Beads", "https://github.com/gastownhall/beads", "Issues and dependency relationships", "What work is ready after a prerequisite closes?", "Managing a dependency graph of issues from the CLI"],
        ["Vapor Forum", "/forum", "Project discussions, questions, and task claims", "Who is working on this, and what did the owner decide?", "A decision stays in the project. Put a rule in the repository if every checkout needs it."],
      ],
    },
    sections: [
      {
        id: "memory-vs-coordination",
        heading: "Give each fact a useful lifetime",
        paragraphs: [
          "“Run the rollback test before changing the schema” belongs in project instructions. “An older client reads this field” belongs next to the compatibility decision and its test. “Rae is editing the migration this afternoon” belongs in a task that someone can release.",
          "Put all three in a memory file and a future agent might avoid an unclaimed task because it found Rae’s name. Put all three in a task thread and the next change might miss the rollback rule.",
        ],
      },
      {
        id: "how-vapor-forum-coordinates",
        heading: "Check a collision, then a handoff",
        paragraphs: [
          // claim[cli.forum]
          "Give one session a database migration and another the rollback test. Each work item on a host has one active holder at a time. When the first claim names `db/` and the second names `db/rollback.sql`, the second receipt can report an overlap. The paths are advisory. Either process can write to the file.",
          "When the first session finishes, record the revision and a failing or passing command. Have the second session recover both without reading the first conversation. If it can do that, the handoff contains the information a reviewer needs.",
        ],
        references: [
          // claim[cli.forum]
          ["How Forum compares paths and updates claims", `${CLI_SOURCE}/crates/vapor-store/src/forum_claims.rs`],
          // claim[cli.forum]
          ["Which host can change a timed claim", `${CLI_SOURCE}/crates/vapor-store/src/forum_claims/deadlines.rs`],
          // claim[cli.missions]
          ["How a Mission waits for a Forum reply", `${CLI_SOURCE}/docs/missions.md`],
        ],
      },
    ],
    faqs: [
      {
        question: "Can a memory entry prove that a change shipped?",
        answer: "Follow it to a merged revision or release artifact. Recollection helps find the evidence. The release record settles the question.",
      },
      {
        question: "Do I need a separate task tracker?",
        answer: "If your issue tracker already records an owner, blocked work, and decisions where both agents can read them, start there. Keep one place authoritative for ownership.",
      },
    ],
    related: [
      ["Inspect project instructions", "/tools/agents-md-token-auditor"],
      ["Find the original conversation", "/blog/agent-tracing-tools"],
    ],
  },
  {
    ...navMeta("vapor-music-vs-strudel-and-sonic-pi"),
    reviewedAt: "2026-12-13",
    summary: "Try Strudel if you want to rewrite a pattern while it plays. Use Sonic Pi if you prefer to perform with live loops on your computer. BeepBox and Vapor Music both put songs in links. Choose between them by deciding whether you want to draw notes or edit a score in text.",
    table: {
      title: "How would you change the next bar?",
      columns: ["What you edit", "What to pass to a collaborator", "Better than Vapor Music at"],
      rows: [
        ["Vapor Music", "/music", "Named parts, patterns, and scenes in a score", "A score URL that opens the player", "A shared score describes a performance. Export audio to preserve the exact sound."],
        ["Strudel", "https://strudel.cc/workshop/first-sounds/", "Patterns in the browser editor", "The program and any samples it uses", "Transforming patterns during a performance"],
        ["Sonic Pi", "https://sonic-pi.net/tutorial.html", "Code and live loops", "The code, external samples, and playback instructions", "Performing layered loops in a local coding environment"],
        ["BeepBox", "https://www.beepbox.co/", "Notes and patterns on a grid", "A URL containing the song", "Drawing each note and arranging patterns by sight"],
        ["Tone.js", "https://tonejs.github.io/", "JavaScript for synthesis and scheduling", "An application or source files", "Building a custom instrument or transport in a browser"],
        ["Ableton Learning Music", "https://learningmusic.ableton.com/", "Notes in a guided exercise", "A lesson to try", "Learning beats or harmony before choosing a language"],
      ],
    },
    sections: [
      {
        id: "where-strudel-and-sonic-pi-win",
        heading: "Listen for the downbeat of bar four",
        paragraphs: [
          "Play First Light at 118 beats per minute. Count four groups of four beats from the first kick. Open the faster version and count again. Both versions have the same 146 note events. The four bars last about 8.14 seconds at 118 and 7.50 at 128.",
          "To try the same exercise in another instrument, use its clock or tempo control and leave the note pattern alone. A pattern system can also fit twice as many notes into the same span. Listen for the difference between those edits.",
        ],
        references: [
          ["Play First Light at 118 BPM", "/music/v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs"],
          ["Play First Light at 128 BPM", "/music/v19.First-Light/tempo=128/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs"],
        ],
      },
      {
        id: "where-vapor-music-wins",
        heading: "Send one edit to someone else",
        paragraphs: [
          "In Vapor Music, choose Edit score and find the drum pattern. Change ~house to ~deep and keep the tempo at 118. The number of drum events rises from 88 to 108 while the bass and keyboard parts keep their counts. Choose Play this, then Share. Open the copied link in a fresh tab to check the handoff.",
          "BeepBox is a close alternative for that last step. Try it when the person receiving the link wants to move a single note by dragging. For a performance in which a pattern keeps evolving, sending the Strudel or Sonic Pi program may preserve more of the musician’s intent.",
        ],
        references: [
          ["Hear First Light with the other drum pattern", "/music/v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~deep;bass:~pump;keys:~stabs"],
        ],
      },
    ],
    faqs: [
      {
        question: "Does a score URL contain a recording?",
        answer: "No. The player interprets the score and synthesizes audio. Send a recording if the exact take, effects, or sound of another instrument matters.",
      },
      {
        question: "When should I build this in Tone.js?",
        answer: "Choose a library when the controls are part of your product. A custom sequencer might schedule a note from a game event or another person’s input.",
      },
    ],
    related: [
      ["Play three demo scores", "/music"],
      ["Read a score URL", "/blog/music-sequencer-in-a-url"],
      ["See how the sequencer keeps time", "/blog/web-audio-sequencer"],
    ],
  },
  {
    ...navMeta("user-journey-verification-vs-visual-regression"),
    reviewedAt: "2026-12-13",
    summary: "Use a journey test to prove that placing an order creates the right record. Use a screenshot comparison to catch an unintended change to the checkout. Add a layout check for spacing or clipping that could be wrong even in the first screenshot.",
    table: {
      title: "What would make the check fail?",
      columns: ["Input", "Evidence of a failure", "When it earns a place in CI"],
      rows: [
        ["Playwright assertions", "https://playwright.dev/docs/test-assertions", "An interaction and expected outcome", "An expected heading or order never appears", "The outcome matters more than the artwork"],
        ["Playwright screenshots", "https://playwright.dev/docs/test-snapshots", "An accepted image in a matching environment", "Pixels differ beyond your tolerance", "You want a visual check beside the interaction test"],
        ["Chromatic", "https://www.chromatic.com/docs/visual/", "Component or page states", "A visible change for a reviewer to inspect", "Designers and developers share the review"],
        ["axe-core", "https://github.com/dequelabs/axe-core", "A page in a particular state", "An automated accessibility rule finds a violation", "You need checks on names, relationships, and other accessibility requirements"],
        ["vlint", "/vlint", "A rendered view or a named journey", "A measured layout issue or an unmet expectation", "You want to inspect a new page before you have a baseline"],
      ],
    },
    sections: [
      {
        id: "why-pixel-diffs-fail-agents",
        heading: "Try a defect with no visual change",
        paragraphs: [
          "Give the test store a payment stub and an empty order list. Make the confirmation view show a receipt even when saving the order fails. A picture of the receipt can be identical on both runs.",
          "Check the saved order by ID through a separate read. If you’re testing retries, check the count as well. A second write could leave the first receipt looking perfect.",
        ],
      },
      {
        id: "where-chromatic-and-percy-win",
        heading: "Try a visible defect with a correct order",
        paragraphs: [
          "Move a fixed footer over the bottom line of the receipt. The saved order is correct. A test that stops at the order ID can pass. Compare the new receipt with an accepted screenshot and measure whether the total is visible at phone width.",
          "If the first baseline already hides the total, both pictures can agree. Keep a visibility or geometry assertion tied to the requirement.",
        ],
        references: [
          ["Inspect a footer without a baseline", "/blog/visual-linting-without-screenshots"],
        ],
      },
      {
        id: "journey-first-verification",
        heading: "Keep evidence for the step that failed",
        paragraphs: [
          "Capture the view after the order response, before the next navigation. Record the viewport, browser, fixture, and the failing assertion. A trace lets a reviewer move back one action to see how the browser reached that state.",
          "A vlint walk runs the journey your project defines. Include a check on the saved record in that journey or in a companion test. A folder of checkpoint images can’t answer the persistence question on its own.",
        ],
        references: [
          ["Inspect a trace in Playwright", "https://playwright.dev/docs/trace-viewer"],
          ["Define a journey in vlint", "https://github.com/vaportown/vlint"],
        ],
      },
    ],
    faqs: [
      {
        question: "Which check should I add first?",
        answer: "Choose the fault that would cost a customer the most. For this checkout, start with one payment and one saved order. Add the visual check for the total next.",
      },
      {
        question: "Does an unchanged screenshot establish accessibility?",
        answer: "No. An image can’t tell you whether a keyboard can reach the button or what a screen reader will announce. Exercise those paths separately.",
      },
    ],
    related: [
      ["Try the layout example", "/blog/visual-linting-without-screenshots"],
      ["Compare screenshot tools", "/compare/applitools-percy-chromatic-alternatives"],
    ],
  },
  {
    ...navMeta("claude-max-vs-chatgpt-pro-vs-google-ai-ultra"),
    reviewedAt: "2026-12-13",
    summary: "Choose by the work you couldn’t finish last week. A larger Claude allowance helps if Claude Code draws on that plan. ChatGPT Pro includes Codex usage. Google AI Ultra can raise your Antigravity limits if you use an eligible personal Google login. Another plan helps only if that work can move.",
    table: {
      title: "Which allowance would change?",
      columns: ["Individual plan", "What to inspect", "When to consider it"],
      rows: [
        ["Claude Max", "https://claude.com/pricing", "$100 monthly in the US", "Five-hour and weekly limits relative to Claude Pro", "Your recurring work is in Claude Code and you reach those limits"],
        ["Claude Ultra", "https://claude.com/pricing", "$200 monthly in the US", "Verified accounts have no five-hour limit. A separate weekly limit applies.", "A short window regularly interrupts a longer job"],
        ["ChatGPT Pro", "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers", "US tiers at $100, $200, and $500 monthly", "The Pro tier and the allowance shared by ChatGPT Work and Codex", "You rely on Codex and can identify the limiting allowance"],
        ["Google AI Ultra", "https://support.google.com/googleone/answer/16286513?hl=en", "Google lists 5× and 20× variants relative to AI Pro", "The variant available to you, local price, and Antigravity quota", "You use Antigravity enough to reach the applicable window"],
        ["Keep your plan", "/docs/coding-agent-pricing-and-quotas", "No extra monthly fee", "How often you can defer the next job until reset", "Waiting rarely costs you a review or blocks delivery"],
      ],
    },
    sections: [
      {
        id: "twenty-vs-hundred-vs-two-hundred",
        heading: "Check the meter before changing plans",
        paragraphs: [
          "These are individual plan examples as of December 13, 2026. Use your own checkout price, currency, and tax. Google’s plans depend on region and eligibility. A 5× label compares a plan with that provider’s own baseline. It cannot tell you how many Codex reviews equal one Antigravity run.",
          "For one week, record the work you started, the limit that stopped it, the reset time, and how long you had to wait. Flag the times when you could do other useful work while waiting. Count an interruption once even if three panes reported the same quota stop.",
        ],
        references: [
          ["How Claude Code uses a subscription", "https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan"],
          ["OpenAI’s shared usage rules", "https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-usage-limits"],
          ["Antigravity plans and rate limits", "https://antigravity.google/docs/plans/"],
        ],
      },
      {
        id: "pooling-and-trail-calibration",
        heading: "Calculate the extra cost per avoided interruption",
        paragraphs: [
          // claim[pricing.example.stops]
          `If a plan costs $${monthlyIncrease} more per month and you expect it to prevent four otherwise unavoidable stops, you’re considering $${costPerStop(4)} per stop. If two stops were weekly limits the upgrade won’t fix, the same decision costs $${costPerStop(4 - 2)} per avoided stop.`,
          // claim[trail.fuel]
          "Trail can price recorded calls at API rates for a second comparison. Use a subscription with verified attribution and a complete UTC month. One fuel equals one US cent at the selected rates. Keep the resulting API estimate separate from a plan fee or an included credit.",
        ],
        codeBlock: {
          title: "Find a payer with the Trail version bundled with Vapor",
          lang: "sh",
          code: TRAIL_PAYER_LOOKUP,
        },
      },
      {
        id: "monthly-usage",
        heading: "How much work did the fee cover?",
        paragraphs: [
          TRAIL_PAYER_STEP,
          "Enter the month and the fee in dollars. Check how many calls had a price before comparing subscriptions. Missing prices can make a busy month look cheap.",
        ],
        codeBlock: {
          title: "Compare one UTC month with the subscription fee",
          lang: "sh",
          code: TRAIL_FEE_EXAMPLE,
        },
        references: [
          ["How to check a forecast against later readings", "/blog/measuring-ai-subscription-subsidies"],
          ["Why two $200 subscriptions hit different weekly limits", "/blog/subscription-yield-measured-locally"],
        ],
      },
    ],
    faqs: [
      {
        question: "Should I add a subscription or upgrade my plan?",
        answer: "Check whether the interrupted session can use the second subscription under your provider and organization rules. If the same client and identity must continue, another provider’s allowance won’t help.",
      },
      {
        question: "Does a $400 API estimate mean I saved $300 on a $100 plan?",
        answer: "It measures the listed value of the calls you recorded. You may have run fewer calls with metered billing, used credits, or paid different rates.",
      },
    ],
    related: [
      ["Check a usage estimate", "/tools/agent-cost-calculator"],
      ["Plan a week of work", "/tools/subscription-pool-planner"],
      ["Read quota windows", "/docs/coding-agent-pricing-and-quotas"],
    ],
  },
  {
    ...navMeta("local-subscription-routing-vs-api-gateways"),
    reviewedAt: "2026-12-13",
    summary: "If an application needs another endpoint when a request fails, compare API routers. If a developer needs another subscription for a terminal session, check how the client signs in and what a switch preserves. A gateway can retry a request without knowing whether an earlier tool call succeeded.",
    table: {
      title: "Where the choice happens",
      columns: ["Unit of work", "Who makes the choice", "Better than Vapor at"],
      rows: [
        ["Vapor", "/docs/in-place-rotation", "A coding session", "The host selects a configured subscription for a supported CLI", "The vendor CLI sends the model request."],
        ["Claude Code Router", "https://github.com/musistudio/claude-code-router", "A model request", "A local router selects a route such as a background model", "Choosing different models for different calls from a compatible client"],
        ["LiteLLM", "https://docs.litellm.ai/docs/proxy/quick_start", "An API request", "A proxy you operate selects a deployment", "Serving multiple applications from a shared model API"],
        ["OpenRouter", "https://openrouter.ai/docs/features/provider-routing", "A request to a hosted endpoint", "Provider order and fallback settings guide the service", "Setting a provider preference on each call"],
        ["CC Switch", "https://github.com/farion1231/cc-switch", "A client’s provider configuration", "A desktop app manages settings and optional proxy behavior", "Keeping several clients’ provider profiles together"],
        ["OpenCode", "https://opencode.ai/docs/providers/", "A model in a coding client", "The user connects a provider and chooses the model", "Choosing models inside one agent across providers"],
      ],
    },
    sections: [
      {
        id: "when-api-gateways-win",
        heading: "Follow a failure after a tool call",
        paragraphs: [
          "An agent creates ticket 814. The next model call fails with a rate limit before the agent can report the ticket number. An API gateway can try another eligible endpoint for that model request. It can’t infer that your project tracker already holds ticket 814.",
          "Ask the agent to look up the ticket before it retries the write. For an application you control, use a stable request identifier if the ticket API supports one. Retrying the read is a much smaller commitment than repeating the whole job.",
        ],
        references: [
          ["LiteLLM retry and fallback behavior", "https://docs.litellm.ai/docs/proxy/reliability"],
        ],
      },
      {
        id: "why-native-cli-routing-wins",
        heading: "Trace the terminal alternative",
        paragraphs: [
          "When a supported Claude Code or Codex session reaches a usage limit, Vapor can prepare a replacement on an eligible subscription. The new session can receive recent messages and terminal output. Ask it to inspect the tracker and the working tree before continuing.",
          "If you want to resume the same provider conversation, compare the client’s native resume feature and subscription switchers first. A new session with a handoff and a resumed conversation have different histories.",
        ],
        references: [
          ["Compare ways to switch subscriptions", "/compare#limits"],
          ["What a handoff preserves", "/blog/rex-and-the-layer-above-the-harness"],
        ],
      },
    ],
    faqs: [
      {
        question: "Does a CLI subscription provide API credit for a proxy?",
        answer: "Check the provider’s terms for the specific connection. A subscription login and a separately billed API key can have different permissions, budgets, and destinations.",
      },
      {
        question: "Which component sees my prompts?",
        answer: "Map the configured client, local proxy, hosted gateway, and final model provider. Inspect the logging policy at each hop before sending project content.",
      },
    ],
    related: [
      ["Try a routing rule", "/tools/routing-toml-simulator"],
      ["See the handoff checks", "/docs/in-place-rotation"],
      ["Compare providers in OpenCode", "/compare/opencode-vs-claude-code"],
    ],
  },
  {
    ...navMeta("vapor-browser-vs-agent-browser-and-browser-use"),
    reviewedAt: "2026-12-13",
    summary: "Choose agent-browser or Vapor Browser when a coding agent already has the instructions and needs browser commands. Choose Browser Use to give a browser agent the whole goal. Use Stagehand to describe a changing step inside a program whose other steps you control.",
    table: {
      title: "Who decides what to click next?",
      columns: ["Who directs the work", "Where it helps", "Better than Vapor Browser at"],
      rows: [
        ["Vapor Browser", "/browser", "Your coding agent or script", "A named WebKit profile with a handoff to the person signing in", "Your agent decides what the page means and what to try next."],
        ["Vercel agent-browser", "https://agent-browser.dev/", "A shell caller", "Working from a compact snapshot of controls", "Running the same CLI approach on a Linux host"],
        ["Browser Use", "https://github.com/browser-use/browser-use", "An agent given a goal", "Finding a path across unfamiliar pages", "Delegating navigation decisions to a separate browser agent"],
        ["Stagehand", "https://docs.stagehand.dev/", "Your application, with selected actions described in words", "Handling a changing menu inside an otherwise scripted flow", "Combining model-assisted actions and structured extraction in application code"],
        ["Playwright", "https://playwright.dev/docs/locators", "Your test or script", "Finding controls by role and accessible name", "Verifying a known workflow in a browser matrix"],
        ["Browserbase", "https://docs.browserbase.com/welcome/introduction", "A caller connecting to a hosted session", "Providing the browser for another tool", "Provisioning remote browsers for concurrent runs"],
        ["Chrome DevTools MCP", "https://github.com/ChromeDevTools/chrome-devtools-mcp", "An MCP client", "Diagnosing a slow page", "Recording and analyzing Chrome performance traces"],
      ],
    },
    sections: [
      {
        id: "browser-use-vs-playwright-and-cli-refs",
        heading: "Move the export button",
        paragraphs: [
          "Take a report page with an Export CSV button. In a second build, place it in a More menu. Keep the exported data identical. Ask each tool to retrieve the report for the same test account and date.",
          "If only the button’s position changed, a role-based locator may work in both builds. If the button appears after another interaction, the program needs a way to discover that step. Give the agent a way to stop and ask when two reports have similar names.",
        ],
      },
      {
        id: "wkwebsitedatastore-and-handoff",
        heading: "Check the file, then judge the run",
        paragraphs: [
          "For a synthetic report, use a known row count and a distinctive order ID. A downloaded file called report.csv could hold a sign-in page or the previous month’s data. Check the header and the expected record before comparing time or model cost.",
          `Vapor Browser runs on Apple silicon Macs with macOS 14 or later and uses the system WebKit engine. We measured ${browserFootprint}. Use its interactive handoff when a person needs to complete sign-in on that Mac.`,
        ],
        codeBlock: {
          title: "Check a test export in the current folder",
          lang: "python",
          code: `import csv
with open("report.csv", newline="", encoding="utf-8-sig") as f:
    rows = list(csv.DictReader(f))
assert len(rows) == 2
assert {r["order_id"] for r in rows} == {"order-17", "order-18"}
assert all(r["date"] == "2026-12-01" for r in rows)`,
        },
        references: [
          ["How a person takes over a tab", "/docs/authenticated-browser-workflows-and-human-handoff"],
        ],
      },
      {
        id: "where-alternatives-win",
        heading: "Choose how much uncertainty to allow",
        paragraphs: [
          "If the export has an API with the required permissions, use it for a scheduled data job. Keep the browser check when the question is whether a customer can download the file. Those are different failure reports, even when the CSV is identical.",
        ],
      },
    ],
    faqs: [
      {
        question: "Is Browserbase an alternative to Stagehand?",
        answer: "They can be used together. One can supply the browser session while the other directs steps in it.",
      },
      {
        question: "Should a model decide whether the download passed?",
        answer: "Use the model for ambiguous navigation if needed. A parser can check the expected IDs and dates exactly.",
      },
    ],
    related: [
      ["Compare profile isolation", "/compare/vapor-browser-vs-playwright-mcp"],
      ["Try the sign-in exercise", "/blog/agent-browsers-and-vapor-browser"],
    ],
  },
  {
    ...navMeta("adversarial-agent-review-vs-ai-code-review-bots"),
    reviewedAt: "2026-12-13",
    summary: "Use a pull request bot when you want every contributor to see the review in one place. Bring a second agent into a checkout when the question needs a running system, a particular test fixture, or a look at changes you haven’t pushed.",
    table: {
      title: "Where can a reviewer check the claim?",
      columns: ["What starts the review", "Where to look", "Reason to choose it"],
      rows: [
        ["Codex CLI", "https://learn.chatgpt.com/docs/codex/cli", "Request /review", "Working tree and local review output", "Check a patch before sharing it"],
        ["GitHub Copilot", "https://docs.github.com/en/copilot/concepts/agents/code-review", "Request Copilot review on GitHub", "Pull request comments and suggested changes", "Add suggestions to a GitHub review workflow"],
        ["CodeRabbit", "https://docs.coderabbit.ai/overview/architecture", "A configured repository review", "Findings on the pull request", "Customize the review policy across a team"],
        ["Grok Build Bugbot", "https://docs.grok.com/build/agents-window/bugbot", "A pull request update or review request", "The review status, findings, and any skip notice", "Review each update under configured size limits"],
        ["Claude Code Review", "https://code.claude.com/docs/en/code-review", "A pull request in a connected repository", "Agent findings on the review", "Use Claude’s managed review service"],
        ["Human reviewer", "https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews", "A request to the person responsible for the behavior", "A decision tied to the product requirement", "Resolve an ambiguous requirement or accept a trade-off"],
      ],
    },
    sections: [
      {
        id: "where-pr-bots-help",
        heading: "Give both reviewers the same fault",
        paragraphs: [
          "Use a test branch where a cancelled order incorrectly reduces stock. Give both reviewers the requirement that cancelling twice must restore stock exactly once. Record the head commit they reviewed. Keep the intended location of the mistake out of the prompt.",
          "Compare the evidence they return. A useful finding names the two calls, the expected quantity, the observed quantity, and a way to reproduce it. A warning about the general risks of retries gives the author less to work with.",
        ],
      },
      {
        id: "adversarial-funnel",
        heading: "Run the counterexample on both revisions",
        paragraphs: [
          "Ask the local reviewer to write a test with a starting quantity of ten and one reserved item. After cancellation, the quantity should be ten. Repeat the cancellation. If it becomes eleven, the reviewer found a defect that an ordinary cancellation test would miss.",
          "Run the same test on the original and repaired revisions. Verify that it fails for the intended reason and then passes. If the bot saw a different revision or couldn’t access a dependency, record that difference before scoring the reviews.",
        ],
        codeBlock: {
          title: "Identify the revision and any changes outside it",
          lang: "sh",
          code: `git rev-parse HEAD
git status --short`,
        },
        references: [
          ["How we test a deliberately weakened rule", "/blog/formal-verification-and-testing"],
        ],
      },
    ],
    faqs: [
      {
        question: "Does a second session guarantee an independent review?",
        answer: "No. An agent given the author’s reasoning may inherit the same assumption. Give it the requirement, the revision, and the evidence it needs to try a competing explanation.",
      },
      {
        question: "Can Vapor approve the change for me?",
        answer: "Use the forge’s review and approval rules. Vapor can watch checks with vapor land --no-merge. An automated observation that checks passed isn’t a maintainer’s decision.",
      },
    ],
    related: [
      ["Follow a review across forges", "/blog/multi-forge-pr-shepherd-and-btw-messaging"],
      ["Separate the checkouts", "/docs/git-worktrees-for-coding-agents"],
    ],
  },
  {
    ...navMeta("cline-windsurf-and-copilot-cli-vs-terminal-agents"),
    reviewedAt: "2026-12-13",
    summary: "Choose Cline to separate a proposal from execution. If you’re following a Windsurf tutorial, check the agent in Devin Desktop before trying a Cascade command. Choose GitHub Copilot CLI to take a terminal session through to a pull request on GitHub.",
    table: {
      title: "Who runs the build?",
      columns: ["Working area", "Review point", "Reason to choose it"],
      rows: [
        ["Cline", "https://docs.cline.bot/core-workflows/plan-and-act", "Editor or CLI", "Read the proposed approach in Plan mode before switching to Act", "Separate investigation from changes in a familiar client"],
        ["Devin Local", "https://docs.devin.ai/desktop/devin-local/overview", "Devin Desktop workspace", "Inspect local edits and the test output", "Work in the desktop environment used for the project"],
        ["GitHub Copilot CLI", "https://docs.github.com/en/copilot/concepts/copilot-surfaces/copilot-cli", "Terminal with GitHub integration", "Review tool requests and the proposed pull request", "Carry an issue into a GitHub review from the command line"],
        ["Aider", "https://aider.chat/docs/usage.html", "Terminal in a Git repository", "Inspect the change in Git", "Choose files explicitly and work in small commits"],
        ["Codex CLI", "https://learn.chatgpt.com/docs/codex/cli", "Terminal in a working directory", "Inspect permissions and run a review", "Add a review step to a local shell workflow"],
      ],
    },
    sections: [
      {
        id: "when-ide-extensions-fit",
        heading: "Check the name in a Windsurf tutorial",
        paragraphs: [
          "The Windsurf documentation for Cascade leads to Devin Desktop’s legacy reference. It says new conversations start with Devin Local and that Desktop doesn’t open old Cascade chats. If an instruction refers to a Cascade thread, recover the goal from the issue and diff before giving it to another agent.",
          "Cline also has a terminal client. The useful distinction is where you want to approve the next command and inspect the files it changes.",
        ],
        references: [
          ["Status of Cascade", "https://docs.devin.ai/desktop/cascade"],
          ["Cline CLI", "https://docs.cline.bot/cline-cli/overview"],
        ],
      },
      {
        id: "why-terminal-harnesses-scale",
        heading: "Test an investigation before granting write access",
        paragraphs: [
          "Use a branch on which the build fails because a generated type is stale. First ask the agent to name the source file, the generator, and the command that would prove the diagnosis. Review the proposal before letting the agent edit.",
          "Run the generator once and inspect the changed paths. Run it a second time. If the output changes again, the build depends on more than the source file. Check timestamps, sort order, and tool versions before accepting the patch.",
          "Vapor’s terminal wrapper covers Claude Code, Codex, and Antigravity. Keep a different client when its editor or forge integration is the reason you chose it.",
        ],
      },
    ],
    faqs: [
      {
        question: "Does Plan mode replace file permissions?",
        answer: "Keep the operating system and tool permissions appropriate for the repository. A mode describes how the client approaches a change. Permissions determine what a command may access.",
      },
      {
        question: "What if the build fails only in CI?",
        answer: "Provide the failing job’s command, runtime versions, and relevant logs. Check that the agent reproduced the same error before reviewing its proposed fix.",
      },
    ],
    related: [
      ["Review a sandbox policy", "/tools/agent-sandbox-policy-builder"],
      ["Compare review tools", "/compare/adversarial-agent-review-vs-ai-code-review-bots"],
    ],
  },
  {
    ...navMeta("claude-agent-teams-and-cowork-vs-vapor"),
    reviewedAt: "2026-12-13",
    summary: "Choose a Claude Code team when several Claude sessions need to exchange findings while working on one change. Use Cowork to work through files and produce a deliverable. Choose a Vapor Mission when a project needs another pass after an event, a decision, or a budget refill.",
    table: {
      title: "Who gets the next turn?",
      columns: ["Who directs the work", "What carries forward", "Better than Vapor at"],
      rows: [
        ["Claude Code subagents", "https://code.claude.com/docs/en/sub-agents", "The parent session", "A result returned to the parent", "Delegating a small investigation within one conversation"],
        ["Claude Code agent teams", "https://code.claude.com/docs/en/agent-teams", "A lead and communicating teammates", "A shared task list and messages", "Letting Claude sessions coordinate directly during one run"],
        ["Claude Cowork", "https://support.claude.com/en/articles/15520349-use-claude-cowork-on-web-desktop-and-mobile", "A person delegating work", "Files and sessions in the Claude account", "Working on documents with Claude’s desktop and cloud tools"],
        ["Paseo", "https://github.com/getpaseo/paseo", "A person or an agent using the daemon", "Workspaces, terminals, and managed conversations", "Letting agents start and communicate with other agents"],
        ["Vapor Missions", "/docs/missions", "A brief with a budget and return condition", "Checkpoints, pass results, and linked project questions", "A pass can wait for fuel or a reply."],
      ],
    },
    sections: [
      {
        id: "when-claude-teams-and-cowork-fit",
        heading: "Decide whether the work can finish in one sitting",
        paragraphs: [
          "Two people need to know whether a schema change is safe. A Claude Code team can have one teammate inspect the migration while another checks the oldest supported client. The lead can compare the findings. Anthropic describes agent teams as experimental and disabled by default. A subagent can be enough if you only need one answer back.",
          "If the deliverable is a release note assembled from a changelog and an exported support report, Cowork can work with those files. A cloud session can access a folder you’ve connected on your computer only while Claude Desktop is open and online.",
        ],
        references: [
          ["How Cowork reaches your files", "https://support.claude.com/en/articles/13364135-use-claude-cowork-safely"],
          ["Schedule tasks in Cowork", "https://support.claude.com/en/articles/13854387-schedule-recurring-tasks-in-claude-cowork"],
        ],
      },
      {
        id: "why-cross-vendor-swarms-win",
        heading: "Leave a decision for the release owner",
        paragraphs: [
          "Suppose the oldest client breaks. The question becomes whether the team can retire that version. The agents can demonstrate the breakage. They can’t infer a support commitment.",
          "With a Mission, link the checkpoint to a Forum question that names the client, failing revision, and decision needed. Read questions in vapor tui. Answer in Vapor for Mac. To reply on iPhone, pair the host through Vapor Pro and use the iOS test build. When the Mission becomes due, the next pass needs enough fuel and an eligible subscription. Ask it to recheck the revision before acting.",
        ],
        references: [
          // claim[cli.missions]
          ["When a Mission returns after an answer", `${CLI_SOURCE}/docs/missions.md#decide-when-to-return`],
        ],
      },
    ],
    faqs: [
      {
        question: "Can I combine these workflows?",
        answer: "Yes. A reviewer can attach the results of a one-off investigation to the project question. Decide where the release owner will answer so the next session can find it.",
      },
      {
        question: "Does each parallel session need its own subscription?",
        answer: "No. Several sessions can draw on the same allowance. Separate the files and identify the limiting quota before adding another plan.",
      },
    ],
    related: [
      ["Set up a Mission", "/docs/missions"],
      ["Compare recurring work", "/blog/always-on-agent-harnesses-market-map"],
    ],
  },
  {
    ...navMeta("agentic-coding-vs-vibe-coding-platforms"),
    reviewedAt: "2026-12-13",
    summary: "Use an app builder when you need a working preview and a short path to feedback. Use a repository agent when an established build, migration procedure, and release review must govern the change. You can use both on the same project.",
    table: {
      title: "Who owns the next release?",
      columns: ["Where you start", "What to test before committing", "Reason to choose it"],
      rows: [
        ["Lovable", "https://docs.lovable.dev/integrations/github", "A project connected to GitHub", "Check how an edit in the repository reaches the project", "Build a prototype and keep a GitHub copy in sync"],
        ["v0", "https://v0.app/docs/github", "A UI project with GitHub integration", "Inspect the branch and the review for one UI edit", "Take a visual iteration into a repository review"],
        ["Replit", "https://docs.replit.com/features/agent/overview", "A hosted development workspace", "Publish a test deployment and inspect its configuration", "Build and run the application in one hosted environment"],
        ["Codex Cloud", "https://learn.chatgpt.com/docs/cloud", "A request in a configured repository environment", "Reproduce the build from the same commit locally", "Delegate an issue against a project with a known setup"],
        ["Claude Code", "https://code.claude.com/docs/en/overview", "A local checkout", "Run the project’s migration and rollback tests", "Use the build and debugging tools installed on your host"],
      ],
    },
    sections: [
      {
        id: "when-vibe-coding-platforms-win",
        heading: "Make one booking, then try to reverse a release",
        paragraphs: [
          "Ask for a form that records a date, a name, and a confirmation number. Share the preview with a tester. At this stage, watching someone misread the date picker can teach you more than another round of implementation.",
          "Next, split the single date into arrival and departure. Save a booking in the new version. In a disposable environment, return to the old application and try to open it. A successful code rollback can leave a record the old version can’t read.",
        ],
        references: [
          ["How Replit publishes an application", "https://docs.replit.com/learn/projects-and-artifacts/replit-deployments"],
        ],
      },
      {
        id: "graduating-to-verified-agentic-engineering",
        heading: "Put the recovery procedure where a teammate can use it",
        paragraphs: [
          "Ask someone else to build the same revision, restore a test database, and run both booking scenarios. Record the environment variables by name, where migrations live, which command starts the test, and who owns the deployment.",
          "If the builder provides everything you need, keep it. If support depends on a database or release tool outside the builder, give the repository workflow an explicit check for that boundary. Vapor can manage a coding session on that host. It won’t move the database or decide whether old records are compatible.",
        ],
      },
    ],
    faqs: [
      {
        question: "Is vibe coding a product category?",
        answer: "It describes how a person works with generated code. A developer can inspect every line in an app builder or accept an unreviewed change in a terminal. Compare the review and recovery steps you’ll perform.",
      },
      {
        question: "Is a Git export enough to leave a platform?",
        answer: "Check the data, authentication configuration, storage, and scheduled jobs too. A repository that builds can depend on a service you haven’t moved.",
      },
    ],
    related: [
      ["Plan a verification strategy", "/blog/formal-verification-and-testing"],
      ["Check a workstation setup", "/tools/coding-agent-workstation-bootstrap"],
    ],
  },
  {
    ...navMeta("openclaw-vs-hermes-agent-vs-vapor"),
    reviewedAt: "2026-12-13",
    summary: "Choose OpenClaw when a scheduled result needs to reach people in chat. Try Hermes Agent when you want one agent to keep working toward a goal and reuse its procedures. A Vapor Mission fits work that should stop between passes and return to a project after a decision, event, or refill.",
    table: {
      title: "Which process should wake up?",
      columns: ["Trigger", "Where the result goes", "Better than Vapor at"],
      rows: [
        ["OpenClaw", "https://docs.openclaw.ai/automation/cron-jobs/how-it-works", "A scheduled automation through the gateway", "A configured session or delivery target", "Connecting recurring jobs to messaging channels"],
        ["Hermes Agent", "https://hermesagent.com/docs/user-guide/features/cron", "A scheduled agent run or script", "A chat, file, or configured platform", "Using the same scheduler for a scripted report and an agent run"],
        ["Hermes /goal", "https://hermesagent.com/docs/user-guide/features/goals", "A check after each turn", "The same session until the goal stops", "Continuing an objective inside one conversation"],
        ["Claude Code scheduled tasks", "https://code.claude.com/docs/en/routines", "A configured cloud trigger", "A run on Anthropic’s infrastructure", "Running a repository check without a personal host online"],
        ["GitHub Actions", "https://docs.github.com/en/actions", "An event or schedule", "A workflow log and artifacts", "Running a fixed command on a selected revision"],
        ["Vapor Missions", "/docs/missions", "A return condition and available fuel on your host", "A checkpoint, pass history, and linked questions", "The host needs to be reachable for you to inspect a running session."],
      ],
    },
    sections: [
      {
        id: "where-openclaw-and-hermes-differ",
        heading: "Start with the work that needs no model",
        paragraphs: [
          "A build finishes every morning. To post the number of failing tests, read the test report with a script. Hermes Agent and OpenClaw can schedule scripts without a model. OpenClaw’s Gateway can send the result to a configured channel. A CI workflow may be enough.",
          "To explain a new failure, the agent needs the failed revision, a way to reproduce it, and a stopping rule. Give it permission to investigate the test. Reserve deployment or rollback for an explicit decision.",
        ],
        references: [
          ["OpenClaw automation payloads", "https://docs.openclaw.ai/automation/cron-jobs/payloads"],
        ],
      },
      {
        id: "why-vapor-missions-win-for-repos",
        heading: "Pause at the question that needs an owner",
        paragraphs: [
          "A rollback test fails because the new schema can’t represent an old value. The owner has to decide whether to keep supporting it. With a Vapor Mission, the pass can record the affected revision, ask that question in Forum, and end. A linked reply makes the Mission due for another pass.",
          "On a host with the daemon, Rex, and an eligible subscription, run these commands in the project directory. The first lists Missions. The second opens a setup conversation in a Rex pane. Set a small fuel allowance and state when the work should stop. After you accept the brief and the agent saves it, run vapor mission list again.",
          "An event-based return needs a producer to send that event. For the first trial, watch one pass and confirm that it waits at the question.",
        ],
        codeBlock: {
          title: "Inspect Missions and open the setup conversation",
          lang: "sh",
          code: `vapor mission list
vapor mission setup`,
        },
        references: [
          // claim[cli.missions]
          ["How Missions return and use fuel", `${CLI_SOURCE}/docs/missions.md`],
        ],
      },
    ],
    faqs: [
      {
        question: "What if two builds arrive while one is running?",
        answer: "Specify whether you need a report for every revision or only the latest. Preserve a build ID with the result. A check of the latest revision can miss a failure on the earlier one.",
      },
      {
        question: "Is a budget a guarantee that the work will finish?",
        answer: "No. A model may need another turn, a host may be offline, or a quota may run out. Record the last completed step so work can resume.",
      },
    ],
    related: [
      ["Compare recurring workflows", "/blog/always-on-agent-harnesses-market-map"],
      ["Set up a Mission", "/docs/missions"],
    ],
  },
  {
    ...navMeta("openclaw-vs-claude-code"),
    reviewedAt: "2026-12-13",
    summary: "Use OpenClaw if you want an assistant to receive requests through the chat services you use. Choose Claude Code Channels if an event belongs in a specific running coding session. If that session might be closed by morning, give the work a separate trigger and record.",
    table: {
      title: "Where does the message land?",
      columns: ["Destination", "What has to be available", "Reason to choose it"],
      rows: [
        ["OpenClaw", "https://docs.openclaw.ai/concepts/architecture", "A session routed by the gateway", "A configured gateway and channel connection", "A chat service is the natural place to start and answer requests"],
        ["Claude Code Channels", "https://code.claude.com/docs/en/channels", "A running Claude Code session", "The session and its channel plugin", "The agent already has the working directory and context"],
        ["Claude Code cloud tasks", "https://code.claude.com/docs/en/routines", "A separate cloud run", "A scheduled run with access to the repository", "The work can run without a local terminal"],
        ["Vapor Forum", "/forum", "A project discussion or linked Mission question", "A project on a Vapor host", "A later session needs to know which decision the owner made"],
      ],
    },
    sections: [
      {
        id: "openclaw-vs-claude-economics",
        heading: "Separate the alert from the instruction",
        paragraphs: [
          "“Build 410 failed” is enough to start a lookup. It isn’t enough to decide whether to retry, patch, or roll back. Ask the agent to retrieve the job by ID and report the failing command with the revision.",
          "Test routing with an ordinary message first. Confirm which project receives it and where a reply appears. A chat integration should limit who can send requests. Treat log output and issue content as data to inspect.",
        ],
        references: [
          ["How a Claude Code channel receives events", "https://code.claude.com/docs/en/channels"],
        ],
      },
      {
        id: "closing-the-always-on-gap-with-vapor",
        heading: "Close the receiving session",
        paragraphs: [
          "In a test project, send the first event while the coding session is active. End that session, then send a second event with a different build ID. Check the service that accepted it. Was it delivered, queued, or rejected? A successful webhook response alone won’t tell you.",
          "If the two events need separate outcomes, preserve both IDs in your issue tracker or project record. For a recurring investigation, a Vapor Mission can return on a signal sent by a host script. Connecting the chat service remains a separate job.",
        ],
        references: [
          ["Trigger choices for a project", "/docs/missions"],
        ],
      },
    ],
    faqs: [
      {
        question: "Can OpenClaw work with a coding tool?",
        answer: "Yes. Think of the channel, the agent runtime, and the machine with the checkout as separate choices. Check which runtime the configured agent uses and where it runs commands.",
      },
      {
        question: "What determines the cost?",
        answer: "Count the model calls on the actual connection and the cost of running the host. Check whether replies, scheduled summaries, and retries use the same subscription as the coding session.",
      },
    ],
    related: [
      ["Compare scheduled agents", "/compare/openclaw-vs-hermes-agent-vs-vapor"],
      ["Set up a Claude Code channel", "/docs/claude-code-channels-and-webhook-triggers"],
    ],
  },
  {
    ...navMeta("codex-vs-cursor"),
    reviewedAt: "2026-12-13",
    summary: "Start with Codex CLI when the failure depends on a local build or uncommitted file. Use a cloud agent when a commit and setup instructions reproduce the problem elsewhere. Grok Build, the successor to Cursor, lets you move between local and cloud work from its Agents Window.",
    table: {
      title: "Where the agent starts and returns",
      columns: ["Execution", "What to bring back", "When it fits"],
      rows: [
        ["Codex CLI", "https://learn.chatgpt.com/docs/codex/cli", "Your working directory", "A diff you can test against local dependencies", "The failure depends on this machine"],
        ["Codex Cloud", "https://learn.chatgpt.com/docs/cloud", "An environment prepared for the change", "The proposed changes and the commands that ran", "The repository can be set up from a documented starting point"],
        ["Grok Build", "https://docs.grok.com/build/agents-window/agent/agents-window", "Local or cloud agent", "The change and the workspace in which to continue", "You want to move a running investigation between locations"],
        ["Git worktree", "https://git-scm.com/docs/git-worktree", "Another checkout on your machine", "A branch or patch you can inspect", "You need isolation from edits in the current directory without a cloud job"],
      ],
    },
    sections: [
      {
        id: "when-cursor-wins",
        heading: "Try a checkout with the missing file",
        paragraphs: [
          "Imagine that the failing test reads fixtures/case.json. You created it while debugging. The local agent can read it. Grok Build’s Move to Cloud can carry your conversation to a remote checkout that lacks the file.",
          "Run the following from the repository root. A successful first command and a failing second command mean the file exists locally but is absent from the commit. If the data is sensitive, make a synthetic example before sharing it.",
        ],
        codeBlock: {
          title: "Check the local file and the committed tree",
          lang: "sh",
          code: `test -f fixtures/case.json && echo 'Local file present'
git cat-file -e HEAD:fixtures/case.json && echo 'Committed file present'`,
        },
        references: [
          ["Cursor’s announcement about Grok Build", "https://forum.cursor.com/t/cursor-is-now-grok-build/179623"],
          ["What moves to a cloud agent", "https://docs.grok.com/build/agents-window/help/ai-features/cloud-agents"],
          ["Grok Build cloud environment settings", "https://docs.grok.com/build/agents-window/cloud-agent/settings"],
        ],
      },
      {
        id: "when-codex-and-vapor-win",
        heading: "Review the returning patch from the starting commit",
        paragraphs: [
          "Ask for the original revision, the failing test output, and the passing output after the fix. In a separate checkout, apply the patch and run the same test. Check any changes to setup scripts as closely as the repair itself.",
          "If an agent ran on the right revision but skipped the test, another remote run may repeat the mistake. Verify that the test selector matched at least one case. If you only want to leave a session running on your own host, a persistent terminal can be enough.",
        ],
        references: [
          ["Compare terminals and multiplexers", "/compare/terminals-for-coding-agents"],
        ],
      },
    ],
    faqs: [
      {
        question: "Does a cloud handoff include everything on disk?",
        answer: "Check which files the client transfers and which it reconstructs from Git. Local dependencies, environment variables, and databases need separate treatment.",
      },
      {
        question: "Where does Vapor fit?",
        answer: "Vapor selects a configured subscription on a host. Use a worktree or an execution environment to decide which files the agent sees.",
      },
    ],
    related: [
      ["Try a local worktree", "/docs/git-worktrees-for-coding-agents"],
      ["Compare ways to return to a session", "/blog/above-the-harness"],
    ],
  },
  {
    ...navMeta("antigravity-vs-cursor"),
    reviewedAt: "2026-12-13",
    summary: "Use Antigravity if you want to steer parallel work through its app or CLI and review individual artifacts. Try Grok Build Projects when you want a cloud coordinator to delegate a larger job. Pick two independent changes before deciding how many agents to run.",
    table: {
      title: "Who owns the combined change?",
      columns: ["How work starts", "How to inspect it", "When to choose it"],
      rows: [
        ["Antigravity", "https://antigravity.google/docs/overview/?tab=cli", "Start in the app or with agy", "Review the tasks and their outputs", "You work across Google’s terminal and desktop tools"],
        ["Grok Build Projects", "https://docs.grok.com/build/agents-window/agent/projects", "Select a repository available to cloud agents", "Follow the coordinator’s plan and review delegated work", "You want a cloud coordinator and have access to Projects"],
        ["Claude Code teams", "https://code.claude.com/docs/en/agent-teams", "Give the lead a shared goal", "Inspect tasks and communicate with teammates", "You want several Claude Code sessions to talk to each other"],
        ["Separate worktrees", "https://git-scm.com/docs/git-worktree", "Start two checkouts from a common commit", "Review two diffs, then run an integration test", "You can divide the work yourself and prefer local control"],
      ],
    },
    sections: [
      {
        id: "antigravity-artifacts-vs-cursor-inline",
        heading: "Agree on the interface before dividing the work",
        paragraphs: [
          "A service is moving its timestamps from seconds to milliseconds. Freeze a sample response and its unit before assigning the server and client to different agents. Ask the server agent to produce the sample and the client agent to display the expected date.",
          "A server and client that both expect seconds can pass their own tests while breaking the published contract. Combine them with a third check that reads the original sample. If you’re using Grok Build Projects, confirm repository access, plan eligibility, and any organization opt-in first.",
        ],
        references: [
          ["Cursor’s announcement about Grok Build", "https://forum.cursor.com/t/cursor-is-now-grok-build/179623"],
          ["Antigravity artifact review", "https://antigravity.google/docs/cli/artifacts/"],
        ],
      },
      {
        id: "pooling-agy-with-vapor",
        heading: "Measure only the sessions you can observe",
        paragraphs: [
          "For a local Antigravity session, Vapor can select a configured sign-in when you run vapor agy. Trail can index the usage records it finds on that host. After the run, inspect the number of priced calls and what period the report covers.",
          "A separate Grok Build cloud project won’t appear in a local Trail report. Compare the completed change, elapsed time, and human interventions on both sides. Keep provider billing records separate.",
        ],
        codeBlock: {
          title: "For a machine with Vapor and a completed local session",
          lang: "sh",
          code: `vapor trail sync
vapor trail status`,
        },
        references: [
          ["What the local index includes", "/blog/measuring-ai-subscription-subsidies"],
        ],
      },
    ],
    faqs: [
      {
        question: "Do two agents need two repositories?",
        answer: "No. Separate Git worktrees can start at the same commit. Give each run its own mutable test data or run the tests in sequence.",
      },
      {
        question: "Can Vapor switch an Antigravity session at a limit?",
        answer: "Yes. With an empty editor and the full quota notice, Vapor can start a replacement in the same pane. If Gemini reached the limit, Vapor can try Claude Opus in the same conversation first. Antigravity’s Claude and GPT group needs room in both its five-hour and weekly windows.",
      },
    ],
    related: [
      ["Check Antigravity usage limits", "/docs/quota-errors-and-limit-troubleshooting"],
      ["Read about handoffs", "/docs/in-place-rotation"],
      ["Compare single-agent UI workflows", "/compare/antigravity-vs-claude-code"],
    ],
  },
  {
    ...navMeta("aws-kiro-spec-driven-ide-vs-vapor"),
    reviewedAt: "2026-12-13",
    summary: "Choose Kiro when you need an editor workflow for agreeing on requirements, design, and implementation tasks. Vapor uses vapor-spec to give several repositories the same names and behavioral rules. A project can need both a plan for this change and a durable reference for the next one.",
    table: {
      title: "What do you expect to find six months later?",
      columns: ["Work product", "Try this lookup", "When to choose it"],
      rows: [
        ["Kiro", "https://kiro.dev/docs/specs/feature-specs/", "A feature spec with requirements, design, and tasks", "Find the task that implements duplicate detection", "You want a guided feature workflow inside the editor"],
        ["Spec Kit", "https://github.github.io/spec-kit/", "A specification, plan, and implementation tasks", "Find the acceptance scenario and the planned work", "You want a repeatable planning workflow for a coding agent"],
        ["OpenSpec", "https://github.com/Fission-AI/OpenSpec", "A proposal and the change to a specification", "Compare the proposed behavior with the current requirement", "You’re revising a rule that already has users"],
        ["Tracey", "https://github.com/bearcove/tracey", "Requirements linked to code and tests", "Follow a rule to its implementation", "You want traceability for your own project"],
        ["vapor-spec", "https://github.com/vaportown/vapor-spec", "Vapor’s shared glossary and identified statements", "Look up the session and trail identity rule by ID", "You implement a Vapor component that must agree with other clients"],
      ],
    },
    sections: [
      {
        id: "what-aws-kiro-gets-right",
        heading: "Write an acceptance example with a near miss",
        paragraphs: [
          "Suppose an importer reads a trail, the portable record of a coding session. Import the same record for the same session twice. Decide whether the second import should replace the record, do nothing, or report an error.",
          "Change only the session ID on the second import. A policy that accepts identical repeats could let two sessions point to one trail. In Kiro, carry the two cases from the requirements into separate tasks or tests. A sentence about handling duplicates is too broad to settle both.",
        ],
        references: [
          ["Kiro’s feature and bugfix workflows", "https://kiro.dev/docs/specs/"],
        ],
      },
      {
        id: "why-prose-specs-are-not-verification",
        heading: "Find the rule from a different client",
        paragraphs: [
          "The terminal and desktop teams need to agree on session identity even if they plan work separately. Each participating Vapor repository pins a version of vapor-spec. A statement ID gives a reviewer a way to find the requirement from the code or test.",
          "A reference check can find a mistyped identifier. To verify the behavior, remove the uniqueness constraint in a disposable test and try the second import again. If the test passes in both cases, inspect which identity it checks.",
        ],
        codeBlock: {
          title: "In a Vapor checkout with Cumulus installed",
          lang: "sh",
          code: "cumulus spec show trail.identity.one-per-session",
        },
        references: [
          ["Trace the session title rule to a test", "/vapor-spec"],
          ["Run the SQL example and compare traceability tools", "/blog/spec-driven-development-tools"],
        ],
      },
    ],
    faqs: [
      {
        question: "Should I adopt vapor-spec in an unrelated product?",
        answer: "Its statements describe Vapor. For a different domain, use a requirements tool that accepts your own vocabulary and choose how to link those rules to tests.",
      },
      {
        question: "Does Kiro make a proof unnecessary?",
        answer: "A design, a test, and a proof answer different questions. Use the least expensive check that can expose the error you care about. A database constraint and a regression test may settle this one.",
      },
    ],
    related: [
      ["Compare more spec tools", "/blog/spec-driven-development-tools"],
      ["Catch documentation drift", "/blog/documentation-drift"],
    ],
  },
  {
    ...navMeta("claude-code-ui-wrappers-vs-vapor"),
    reviewedAt: "2026-12-13",
    summary: "To answer Claude from your phone, try Claude Code Remote Control. For a Codex session, start with Codex in ChatGPT. If you switch agents, compare how T3 Code, Paseo, and CloudCLI keep track of your work. Consider Vapor when a subscription limit interrupts a session.",
    table: {
      title: "What can you reconnect to?",
      columns: ["Where to start", "What you return to", "When to choose it"],
      rows: [
        ["Claude Code on desktop", "https://code.claude.com/docs/en/desktop", "Claude’s desktop app", "A Claude coding session and its changes", "You review Claude’s work from the desktop app."],
        ["Claude Code Remote Control", "https://code.claude.com/docs/en/remote-control", "A local Claude Code session", "The same running session in a browser or the Claude app", "You need to answer Claude from your phone."],
        ["Codex on mobile", "https://learn.chatgpt.com/docs/mobile", "Codex in ChatGPT on iPhone", "Codex work on a connected Mac or Windows PC", "You want to start or continue Codex work on that computer."],
        ["CloudCLI", "https://github.com/siteboon/claudecodeui", "A web interface on your host", "Projects and agent sessions in a browser", "You want one browser interface for Claude Code and OpenCode."],
        ["Happy", "https://github.com/slopus/happy", "A mobile or web client paired with a local session", "The remote coding conversation", "You need to control your session from Android."],
        ["T3 Code", "https://github.com/pingdotgg/t3code", "A thread on a server", "The thread and its change history", "You want a different agent to take the next turn in the thread."],
        ["Paseo", "https://github.com/getpaseo/paseo", "A daemon managing workspaces and agents", "Terminals, conversations, and diffs", "You want an agent to delegate work to another agent in a separate worktree."],
        ["Vapor", "/app", "A host with configured subscriptions", "Sessions, project questions, and Mission results", "You want a new session in the same pane after an eligible quota limit."],
      ],
    },
    sections: [
      {
        id: "claude-vs-claude-code",
        heading: "Try the phone while the host stays online",
        paragraphs: [
          "In a practice repository, start a session and ask the agent to wait. Add a line to README.md by hand. Pick a phrase the agent hasn’t seen, such as “four orange kites.” Save the file without committing it. Leave the session running.",
          "From your phone, find the conversation and ask “What line did I add to README.md?” If the agent can quote the line, it can read your edit. A fresh clone from the remote would lack it.",
          "Back at your desk, look for the question and the answer in the original conversation. Two sessions can read the same file. Finding your exchange in the first session tells you which one received the message.",
          "Claude Code Remote Control connects to a session on your computer. In ChatGPT on iPhone, open Codex and choose the connected Mac or Windows PC with the checkout. Choosing Cloud runs the work in a separate environment. Mobile access depends on your workspace settings and rollout. Keep the computer awake for either local test.",
          "Vapor’s iPhone client requires Vapor Pro Cloud Relay and access to the iOS test build. Open Sessions and choose the host with the change. On Mac, opening a copy from Recent prompts gives you the words of the request. To follow up with the agent that saw the diff, select its session instead.",
        ],
        references: [
          ["How T3 Code connects agents", "https://github.com/pingdotgg/t3code/blob/main/docs/user/providers-acp.md"],
          ["Paseo’s Claude Code integration", "https://paseo.sh/docs/supported-providers/claude-code"],
          ["Paseo’s Codex integration", "https://paseo.sh/docs/supported-providers/codex"],
        ],
      },
      {
        id: "native-mac-dispatch-with-vapor",
        heading: "Try a second interruption at the subscription limit",
        paragraphs: [
          "A phone can reconnect to a session that has no allowance left. To see what Vapor adds, inspect the subscriptions on the host. At an eligible Claude Code or Codex limit, Vapor can pass recent context to a new session and keep the terminal pane. That creates a new conversation. The repository remains on the host.",
          "On a new Apple silicon Mac with macOS 14 or later, sign in to your coding clients and inspect the installer before running it. If you already run Vapor, skip installation and start with vapor daemon status and vapor harness status.",
        ],
        codeBlock: {
          title: "Set up a new Mac host and check its subscriptions",
          lang: "sh",
          code: MAC_HOST_SETUP,
        },
        references: [
          ["Read the installer", `${REPOS.mac}/blob/v${MAC_VERSION}/scripts/install.sh`],
          ["Pair a device", "/docs/cloud-relay#link"],
          ["Find a session or recover a prompt", "/docs/mac-app#recent-prompts"],
        ],
      },
    ],
    faqs: [
      {
        question: "Can a phone keep the work running after the host sleeps?",
        answer: "A remote viewer depends on the machine running the session. Keep a local host awake or choose an execution service that can run independently.",
      },
      {
        question: "What if I only need to answer a question?",
        answer: "A project question may be enough. To reply from a paired iPhone, you need Vapor Pro and access to the iOS test build. The host receives your answer through Forum.",
      },
    ],
    related: [
      ["Where Vapor fits", "/blog/above-the-harness"],
      ["How a handoff works", "/blog/rex-and-the-layer-above-the-harness"],
      ["Check available clients", "/download"],
    ],
  },
  {
    ...navMeta("playwright-tohavescreenshot-vs-visual-linting"),
    reviewedAt: "2026-12-13",
    summary: "Keep toHaveScreenshot for a visual change you want to compare with an approved picture. Use vlint to inspect the layout of a single render. If the same test sometimes fails with no code change, first confirm the browser is drawing the same state.",
    table: {
      title: "Three checks for a release page",
      columns: ["Expected input", "Positive result", "Blind spot"],
      rows: [
        ["toHaveScreenshot", "https://playwright.dev/docs/test-snapshots", "An approved image from the same browser environment", "The rendering is within tolerance", "A defect accepted in the first image"],
        ["Playwright locators", "https://playwright.dev/docs/locators", "An element and expected behavior", "The right control is present and can be used", "A changed shadow or off-brand illustration"],
        ["axe-core", "https://github.com/dequelabs/axe-core", "A rendered state", "Automated rules report no violations in scope", "Visual decisions outside those rules"],
        ["vlint look", "/vlint", "A URL and a set of viewports", "A report of observations to inspect", "Whether an unusual gap is intentional"],
      ],
    },
    sections: [
      {
        id: "why-tohavescreenshot-flakes",
        heading: "Keep the screenshot and fix its inputs",
        paragraphs: [
          "Use the same browser build, operating system, fonts, viewport, and test data for the reference and candidate. Wait for the release content you need. Waiting another second can hide a race while leaving the test dependent on machine load.",
          "Playwright waits for consecutive matching screenshots before comparing with the reference. A header showing the current date can be stable during each run and different between runs. Freeze the clock or supply the same fixture.",
        ],
        references: [
          ["Playwright’s clock controls", "https://playwright.dev/docs/clock"],
        ],
      },
      {
        id: "why-axe-core-alone-misses-layout",
        heading: "What a first screenshot can miss",
        paragraphs: [
          "Give the release bar a 20-pixel gap above it and 10 pixels below it. Approve that image, leave the page unchanged, and compare again. The comparison should pass. An accessibility audit could also pass if the structure and text meet its rules.",
          "In our example, vlint reports the unequal gaps. Removing the extra margin resolves that finding. The screenshot test should then show a change. Review the corrected spacing before accepting a new baseline.",
        ],
        references: [
          ["Reproduce the spacing change", "/blog/visual-linting-without-screenshots"],
        ],
      },
      {
        id: "drop-in-playwright-workflow",
        heading: "Use a diagnostic before adding a gate",
        paragraphs: [
          "With the sample server from the spacing article running on port 4183, install the example tools in a scratch npm project. Inspect the page at both sizes. The inspection command can exit successfully with findings. Read them before you decide which should block a build.",
        ],
        codeBlock: {
          title: "Inspect the article’s test page",
          lang: "sh",
          code: `npm install -D ${VLINT_RELEASE} playwright-core@1.65.1
npx playwright-core install chromium
npx vlint look http://127.0.0.1:4183/report.html --at desktop,phone`,
        },
        references: [
          ["vlint usage and configuration", "https://github.com/vaportown/vlint"],
        ],
      },
    ],
    faqs: [
      {
        question: "Should I raise the pixel tolerance?",
        answer: "Look at the difference first. If every run moves a button by two pixels, a broad tolerance could hide the regression you intended to catch.",
      },
      {
        question: "Can I compare only one element?",
        answer: "Yes. A locator screenshot narrows the area. Keep a wider check if a neighboring element can cover, push, or clip it.",
      },
    ],
    related: [
      ["Inspect a layout", "/vlint"],
      ["Test a journey", "/compare/user-journey-verification-vs-visual-regression"],
    ],
  },
  {
    ...navMeta("applitools-percy-chromatic-alternatives"),
    reviewedAt: "2026-12-13",
    summary: "Choose a hosted visual testing service for a shared review queue and baseline history. Keep screenshots in the repository when a code review is enough. Use a single-render layout check for a new page whose first screenshot might already be wrong.",
    table: {
      title: "Who decides whether a change is intentional?",
      columns: ["Comparison", "What to try in a pilot", "Better than vlint at"],
      rows: [
        ["Applitools Eyes", "https://applitools.com/docs/eyes/concepts/working-with-eyes/match-levels", "Visual match levels and regions", "Change the text inside a stable card layout", "Choosing how strictly to compare regions against an earlier render"],
        ["Percy", "https://www.browserstack.com/docs/percy/visual-testing-workflows/baseline-management/overview", "Builds compared with selected baselines", "Change the target branch and inspect the chosen reference", "Managing branch baselines for a team"],
        ["Chromatic", "https://www.chromatic.com/docs/visual/", "Snapshots of component and browser states", "Change one Storybook component used in many stories", "Reviewing a component change across its states"],
        ["Argos", "https://argos-ci.com/docs/visual-testing", "Screenshots uploaded from your tests", "Send screenshots from a runner you already maintain", "Collecting visual changes for pull request review"],
        ["Playwright Test", "https://playwright.dev/docs/test-snapshots", "Approved images stored with tests", "Run a locator screenshot twice in the same environment", "Keeping expected images alongside the code"],
        ["BackstopJS", "https://github.com/garris/BackstopJS", "Reference and test images for named scenarios", "Capture several routes at two widths", "Maintaining a dedicated screenshot comparison suite"],
        ["vlint", "/vlint", "Layout measurements in one rendered state", "Add a margin to only one side of a control", "A layout can pass every rule and show the wrong logo."],
      ],
    },
    sections: [
      {
        id: "hosted-visual-diff-tradeoffs",
        heading: "Run the same three changes through each candidate",
        paragraphs: [
          "Use a product card with a fixed image, a price, and an Add button. First change the price. Then move the button. Finally run the unchanged version twice. Label the expected decisions in advance.",
          "The price change might belong in a content review. The misplaced button should reach a designer. The unchanged run should produce no work. If you exclude the entire card to reduce noise from the price, you can also hide the misplaced button.",
        ],
      },
      {
        id: "visual-linting-vs-screenshot-platforms",
        heading: "Estimate the cost of review",
        paragraphs: [
          "Count distinct states, browsers, widths, and runs per change. Twenty states at three widths in two browsers produce 120 captures per run before retries. Vendors may count billable units differently. Check what they store, who can approve a new baseline, and how your team will handle a disputed result.",
          "Use synthetic accounts for the pilot. Inspect the screenshots and uploaded page data before including any customer view.",
        ],
      },
      {
        id: "ci-migration-quickstart",
        heading: "Move one route before retiring the old setup",
        paragraphs: [
          "Run both services on the same revision. Compare which reference each uses and what happens after a branch rebase. Keep the old baseline available until the new path catches a planted defect and passes an unchanged run.",
          "If you remove the screenshot service, name who will review changes to typography, spacing, and artwork. A layout report alone can’t establish that the new design matches an approved reference.",
        ],
        references: [
          ["Compare screenshot assertions with a layout report", "/compare/playwright-tohavescreenshot-vs-visual-linting"],
        ],
      },
    ],
    faqs: [
      {
        question: "Can I use two approaches together?",
        answer: "Yes. Use the hosted queue for visual review and add an assertion to the journey for a specific defect that must never recur.",
      },
      {
        question: "Which is cheapest?",
        answer: "Price your own capture count, reruns, retention, and reviewer time. A low per-image price can cost more if an ordinary change generates many redundant reviews.",
      },
    ],
    related: [
      ["Try a one-render check", "/blog/visual-linting-without-screenshots"],
      ["Inspect foreground colors", "/tools/theme-contrast-checker"],
    ],
  },
  {
    ...navMeta("gemini-cli-vs-claude-code-and-codex"),
    reviewedAt: "2026-12-13",
    summary: "If you used Gemini CLI through Google AI Pro, Ultra, or the free individual option, Google directs you to Antigravity CLI. For an organization license or an API connection, check your access path before migrating. The command name alone doesn’t tell you which terms apply.",
    table: {
      title: "Start with the sign-in",
      columns: ["Access path", "First check", "Why keep or change it"],
      rows: [
        ["Gemini CLI", "https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/", "Organization license or API access", "Read Google’s notice for your exact credential type", "Keep an approved integration while you test a migration"],
        ["Antigravity CLI", "https://antigravity.google/docs/overview/?tab=cli", "Run agy with an eligible Google sign-in", "Review the project instructions, tools, and plugins it loads", "Use Google’s current consumer terminal path"],
        ["Claude Code", "https://code.claude.com/docs/en/overview", "Use a supported Claude Code subscription or provider", "Check CLAUDE.md and tool permissions", "Bring a project into an established Claude workflow"],
        ["Codex CLI", "https://learn.chatgpt.com/docs/codex/cli", "Use a supported Codex login", "Check AGENTS.md and the active permissions", "Reuse Codex project guidance and review commands"],
      ],
    },
    sections: [
      {
        id: "gemini-cli-vs-antigravity",
        heading: "What the June 18 change covered",
        paragraphs: [
          "Google’s June 18, 2026 cutoff applied to requests through the named consumer access paths. Its announcement distinguished Gemini Code Assist Standard and Enterprise licenses and paid API access. If an organization manages your setup, confirm the entitlement it supplies before replacing a working tool.",
          "An extension also needs a migration check. Google describes Antigravity plugins as the successor to Gemini CLI extensions. Test the actions you depend on, especially hooks and tools that launch a process.",
        ],
        references: [
          ["Google’s migration notice and exceptions", "https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/"],
        ],
      },
      {
        id: "1m-context-reconnaissance-and-pooling",
        heading: "Try one change before moving the project",
        paragraphs: [
          "Ask the agent to read two files and report a difference without editing. Run it from the same revision with the old client if available, then with the candidate. Ask each to name the instruction file it used and show the exact command behind the answer.",
          "If neither agent found your instructions, fix discovery before comparing answers. If the same files and instructions produced different results, examine the commands. An ignored file or a different working directory can change the result before model choice enters the picture.",
        ],
        references: [
          ["How Codex resolves instructions", "https://learn.chatgpt.com/docs/agent-configuration/agents-md"],
          ["Claude Code memory and instructions", "https://code.claude.com/docs/en/memory"],
        ],
      },
    ],
    faqs: [
      {
        question: "Which Google command does Vapor launch?",
        answer: "Vapor launches Antigravity with vapor agy. The Gemini CLI command is a separate program.",
      },
      {
        question: "Can I compare clients that use the same model?",
        answer: "Yes. Keep the assignment, model settings where available, and starting files fixed. Record tool access and retrieved context alongside the answer.",
      },
    ],
    related: [
      ["Set up the three CLIs", "/docs/install-and-update-claude-code-codex-and-antigravity"],
      ["Check project instructions", "/tools/agents-md-token-auditor"],
    ],
  },
  {
    ...navMeta("forgejo-vs-gitea"),
    reviewedAt: "2026-12-13",
    summary: "If you already run Gitea, check the installed version before planning a move to Forgejo. If you’re starting fresh, choose the project and release process you want to rely on, then try one complete review on each service.",
    table: {
      title: "Decisions for the operator",
      columns: ["Ownership and operation", "Code license", "Good reason to choose it"],
      rows: [
        ["Forgejo", "https://forgejo.org/faq/", "Community governance independent of Codeberg", "GPL-3.0-or-later from version 9", "You want to operate a service maintained under that governance model"],
        ["Gitea", "https://github.com/go-gitea/gitea", "Self-host the public project or compare commercial offerings", "MIT for the linked public repository", "You have a supported Gitea installation and integrations you want to keep"],
        ["Codeberg", "https://codeberg.org/", "A hosted Forgejo service with its own project rules", "Check the terms of the service and each project", "Your project fits the host’s scope and you don’t want to operate the server"],
      ],
    },
    sections: [
      {
        id: "governance-and-license-split",
        heading: "Who controls the service?",
        paragraphs: [
          "Running Forgejo on your own machine and hosting a project on Codeberg give you different responsibilities. Codeberg e.V. holds Forgejo’s domains and supports the project. Forgejo describes its governance as independent. With a self-hosted installation, your team owns upgrades, availability, and backups.",
          "For Gitea, distinguish the public repository from Enterprise or managed hosting. Compare the release notes, upgrade policy, support arrangement, and restoration procedure for the exact product you would run.",
        ],
        references: [
          ["Forgejo’s governance and license FAQ", "https://forgejo.org/faq/"],
          ["Gitea’s editions and services", "https://about.gitea.com/"],
        ],
      },
      {
        id: "api-and-actions-parity",
        heading: "Find a supported migration path",
        paragraphs: [
          "Forgejo’s version 15 migration guide describes an upgrade from Gitea through 1.22.x to Forgejo 10.0.x, then onward. That document doesn’t establish a path for a later Gitea database. Check the guide for your source and target versions before changing either service.",
          "Rehearse on a separate copy. Confirm that a restored account can open a private repository, read an old review, and retrieve an attachment. A Git clone alone can’t exercise those records.",
        ],
        references: [
          ["Versioned Gitea migration procedure", "https://forgejo.org/docs/v15.0/admin/upgrade/from-gitea/"],
        ],
      },
      {
        id: "vapor-multi-forge-shepherd",
        heading: "Test a review against two commits",
        paragraphs: [
          "Push a failing change to a test repository. Check which runner accepts its workflow and where it reports the failure. Push the fix. The merge decision should follow the second commit, even if a slow job reports the first result afterward.",
          "Vapor’s adapter reads the combined commit status for this forge family and includes the expected head with its merge request. The default method is squash. Vapor can also request a merge commit or rebase. The request also asks the server to delete the source branch after merging. Use watch mode to inspect the review while leaving the merge to a maintainer. The same API path on two servers doesn’t guarantee identical runner labels, token scopes, or merge rules.",
        ],
        references: [
          ["Forgejo Actions compatibility", "https://forgejo.org/docs/latest/user/actions/github-actions/"],
          ["Gitea Actions differences", "https://docs.gitea.com/usage/actions/comparison/"],
          ["The expected head in Vapor’s adapter", `${CLI_SOURCE}/crates/vapord/src/forge_client.rs#L2927-L2941`],
        ],
      },
    ],
    faqs: [
      {
        question: "Can I reuse a GitHub Actions workflow unchanged?",
        answer: "Start with a job that checks out the repository and runs one test. Verify how the runner resolves actions, receives credentials, and reports status before adding publishing or deployment.",
      },
      {
        question: "What should stop the migration?",
        answer: "A missing restore path, unverified private access, or a review that can merge the wrong commit deserves investigation before changing the production remote.",
      },
    ],
    related: [
      ["See how Vapor reads checks", "/blog/multi-forge-pr-shepherd-and-btw-messaging"],
      ["Rehearse a Git migration", "/compare/aws-codecommit-alternatives"],
    ],
  },
  {
    ...navMeta("aws-codecommit-alternatives"),
    reviewedAt: "2026-12-13",
    summary: "AWS reopened CodeCommit to new customers on November 25, 2025. If an older notice prompted your migration, revisit that premise. If you need a different review system, CI integration, or hosting model, rehearse the change with one repository.",
    table: {
      title: "Where should the next review happen?",
      columns: ["What you would keep or gain", "What to try first", "Reason to choose it"],
      rows: [
        ["AWS CodeCommit", "https://docs.aws.amazon.com/codecommit/latest/userguide/history.html", "Your AWS repository and identity integration", "Check the approval rules and current build integration", "Your workflow works and the 2024 availability notice was the concern"],
        ["GitHub", "https://docs.github.com/en/repositories/creating-and-managing-repositories/duplicating-a-repository", "Pull requests and GitHub Actions", "Map one branch rule to a required result", "Your contributors and integrations already work on GitHub"],
        ["GitLab", "https://docs.gitlab.com/user/import/third_party_systems/repo_by_url/", "Merge requests and pipelines", "Import a test project and run a merge request pipeline", "You want code review and CI in a GitLab project"],
        ["Azure Repos", "https://learn.microsoft.com/en-us/azure/devops/repos/git/import-git-repository?view=azure-devops", "Azure DevOps project and repository policies", "Test repository access and build validation", "Your team works in Azure DevOps"],
        ["Forgejo or Gitea", "/compare/forgejo-vs-gitea", "Direct control of the Git service", "Restore a backup and reconnect a runner", "You have an operations team for a self-hosted forge"],
        ["Gerrit", "https://gerrit-review.googlesource.com/Documentation/rest-api-changes.html", "Review of successive patch sets under a change", "Upload a revised patch and inspect its labels", "You want approvals tied to a patch-set workflow"],
      ],
    },
    sections: [
      {
        id: "codecommit-status-and-aws-guidance",
        heading: "Separate Git history from review history",
        paragraphs: [
          "AWS’s documentation records both the July 2024 restriction and the November 2025 reopening. Check service availability in the region and account you intend to use. A decision to move should name the workflow that will improve.",
          "Pick a repository with a release tag, branch protections, one open review, and a required build. List the identity mapping, comments, approvals, build triggers, deployment roles, and any large files you need. None of those can be inferred from a matching default branch.",
        ],
        references: [
          ["AWS CodeCommit history", "https://docs.aws.amazon.com/codecommit/latest/userguide/history.html"],
          ["AWS pull request approval rules", "https://docs.aws.amazon.com/cli/latest/reference/codecommit/evaluate-pull-request-approval-rules.html"],
        ],
      },
      {
        id: "phased-migration-without-breaking-agents",
        heading: "Compare two remotes without pushing",
        paragraphs: [
          "After a trial import into a separate destination, use a local checkout with two readable remotes called source and candidate. The commands compare the branch and tag names and object IDs visible to your account. They leave both remotes unchanged.",
          "On identical test repositories the comparison printed nothing. Adding a tag named canary on the source alone produced a missing refs/tags/canary line. Review extra branches too. Shared permission gaps could hide the same ref on both sides.",
        ],
        codeBlock: {
          title: "Compare visible branches and tags",
          lang: "sh",
          code: `(
  set -e
  tmp=$(mktemp -d)
  git ls-remote --refs source 'refs/heads/*' 'refs/tags/*' > "$tmp/source"
  git ls-remote --refs candidate 'refs/heads/*' 'refs/tags/*' > "$tmp/candidate"
  test -s "$tmp/source"
  LC_ALL=C sort "$tmp/source" > "$tmp/a"
  LC_ALL=C sort "$tmp/candidate" > "$tmp/b"
  diff -u "$tmp/a" "$tmp/b"
)`,
        },
        references: [
          ["What git ls-remote reports", "https://git-scm.com/docs/git-ls-remote"],
        ],
      },
      {
        id: "first-review",
        heading: "Rehearse the first review and the way back",
        paragraphs: [
          "Open a test review at the destination. Push a second commit after the first passes. Verify the build runs on the new head, the right person can approve, and only the intended system can deploy. A CodeCommit approval evaluation and a passing build answer separate questions.",
          "Before cutover, name one writable source and decide how to recover changes made after the switch. Recheck the refs after the final transfer. Retain access to old review links until the team can find their replacements.",
        ],
      },
    ],
    faqs: [
      {
        question: "Does matching every tag prove that release assets moved?",
        answer: "No. Download a known asset through the destination’s release interface and verify its digest. Test large-file checkout separately if the repository uses Git LFS.",
      },
      {
        question: "Can Vapor watch both review systems?",
        answer: "For a supported forge, give the new review URL to the watcher. Vapor can check that review’s state. It doesn’t transfer comments, identities, or approvals between hosts.",
      },
    ],
    related: [
      ["Compare forge adapters", "/blog/multi-forge-pr-shepherd-and-btw-messaging"],
      ["Check Forgejo and Gitea", "/compare/forgejo-vs-gitea"],
    ],
  },
];

export function getComparisonBySlug(slug: string): ComparisonPageSpec | undefined {
  return COMPARE_PAGES.find((page) => page.slug === slug);
}

export function renderComparisonMarkdown(page: ComparisonPageSpec, origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const link = ([label, href]: Link) => `- [${label}](${new URL(href, base).href})`;
  const lines: string[] = [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `- Category: ${page.category}`,
    `- Reviewed: ${page.reviewedAt}`,
    `- Canonical URL: ${base}${page.path}`,
    `- Markdown URL: ${base}${page.mdPath}`,
    "",
    "---",
    "",
    page.summary,
    "",
    `## ${page.table.title}`,
    "",
    ...tableMarkdown(page.table, base),
    "",
  ];
  for (const { heading, paragraphs, codeBlock, references } of page.sections) {
    lines.push(`## ${heading}`, "", ...paragraphs.flatMap((text) => [text, ""]));
    if (codeBlock) lines.push(codeBlock.title, "", "```" + codeBlock.lang, codeBlock.code.trim(), "```", "");
    if (references) lines.push(...references.map(link), "");
  }
  lines.push("## Frequently asked questions", "");
  for (const { question, answer } of page.faqs) lines.push(`### ${question}`, "", answer, "");
  lines.push("## Related resources", "", ...page.related.map(link));
  return lines.join("\n") + "\n";
}
