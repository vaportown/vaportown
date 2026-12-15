// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const COMPARE_INDEX_TITLE = "Compare coding tools";

// Both readers use the same scope, evidence links, and recommendations.
type Row = readonly [name: string, href: string, state: string, behavior: string, advantage: string];

export interface ComparisonTable {
  readonly title: string;
  readonly columns: readonly [string, string, string];
  readonly rows: readonly Row[];
}

export interface ComparisonGroup extends ComparisonTable {
  readonly id: string;
  readonly label: string;
  readonly scope: string;
  readonly article: readonly [string, string];
}

export const COMPARISON_GROUPS: readonly ComparisonGroup[] = [
  {
    id: "limits",
    label: "Usage limits",
    title: "Which login takes the next turn?",
    scope: "Suppose a review stops midway through a test. Check whether the tool changes a login, resumes a conversation, or starts a new one. A reset on the current plan can also let you finish.",
    columns: ["What it manages", "What happens at a limit", "Better than Vapor at"],
    rows: [
      ["Vapor", "/docs/in-place-rotation", "Subscriptions configured on the host", "Tries a banked Codex reset when available. Can hand recent context to a fresh Claude Code or Codex session in the same pane.", "A handoff starts a new conversation."],
      ["CodexBar", "https://github.com/steipete/CodexBar", "Provider usage windows", "Shows the time left until a reset", "Comparing limits across providers in the Mac menu bar"],
      ["claude-swap", "https://github.com/realiti4/claude-swap", "Claude Code logins", "Automatic mode can change the active login before a quota stop", "Changing the login a running Claude client can pick up"],
      ["ccswap", "https://github.com/errhythm/ccswap", "Active CLI logins", "Polls quota and selects another login by policy. Codex needs a restart.", "Choosing a login by a schedule or an upcoming reset"],
      ["cux", "https://github.com/inulute/cux", "Claude Code sessions", "In wrapper mode, relaunches Claude with the session ID", "Resuming a particular Claude conversation after switching"],
      ["AgentsRoom", "https://agentsroom.dev/features/account-auto-switch", "Quota rules for running agents", "A threshold triggers a move to another subscription", "Applying rules to selected agents, including Grok Build"],
      ["Auto", "https://auto.sh/subscriptions", "Connected plans", "Switches plans when one runs out. A streaming reply can stop midway.", "Choosing a rotation mode across apps that connect to Auto"],
    ],
    article: ["/blog/rex-and-the-layer-above-the-harness", "Follow a terminal handoff"],
  },
  {
    id: "routing",
    label: "Model selection",
    title: "Which program chooses the model?",
    scope: "A client can choose a model before a call. A gateway can choose an endpoint when the request arrives. Check which program receives the prompt and which service bills for that call.",
    columns: ["Where you configure it", "What you choose", "Better than Vapor at"],
    rows: [
      ["Vapor", "/docs/getting-started", "On the host", "An eligible subscription for a vendor CLI at launch", "The vendor client controls the model call."],
      ["OpenCode", "https://opencode.ai/docs/providers/", "In the coding agent", "Model providers available to the agent", "Working in one agent across model endpoints"],
      ["CC Switch", "https://github.com/farion1231/cc-switch", "In a desktop application", "Provider configurations for several coding clients", "Managing API settings, prompts, and tools together"],
      ["Claude Code Router", "https://github.com/musistudio/claude-code-router", "In a local gateway", "Models and fallback routes for compatible clients", "Changing how a request reaches a provider"],
      ["LiteLLM", "https://docs.litellm.ai/docs/proxy/quick_start", "In a proxy you operate", "Model deployments exposed to callers", "Offering a shared API to multiple applications"],
      ["OpenRouter", "https://openrouter.ai/docs/features/provider-routing", "In a hosted service or the request", "Provider order and fallback policy", "Selecting among providers serving a particular model"],
    ],
    article: ["/compare/local-subscription-routing-vs-api-gateways", "Compare subscriptions and API gateways"],
  },
  {
    id: "tasks",
    label: "Parallel changes",
    title: "Run two attempts at the same fix",
    scope: "Start at the same commit and inspect both diffs. A worktree gives a branch its own checkout. Processes in separate worktrees can share a database, network ports, and build caches.",
    columns: ["Where you work", "What you can return to", "Better than Vapor at"],
    rows: [
      ["Vapor", "/docs/rex-task-dispatch", "Your own terminal or a managed Rex pane", "A session on the host and its project in Forum", "Separate panes can write to the same files. Use worktrees to isolate edits."],
      ["Claude Code agent view", "https://code.claude.com/docs/en/agent-view", "Terminal", "A local Claude session waiting for input", "Attaching to parallel sessions from Claude Code"],
      ["Codex", "https://developers.openai.com/codex/app/worktrees", "Desktop or connected phone", "A chat in its own Git worktree", "Moving a chat between a local checkout and a worktree"],
      ["T3 Code", "https://github.com/pingdotgg/t3code", "Desktop, web, or phone", "A shared thread in which you can change agents", "Handing the next turn in a thread to another agent"],
      ["Paseo", "https://github.com/getpaseo/paseo", "Desktop, web, phone, or CLI", "A workspace with agents, terminals, and diffs", "Letting agents create worktrees and direct other agents across providers"],
      ["Claude Squad", "https://github.com/smtg-ai/claude-squad", "Terminal", "An agent in its own Git workspace", "Managing local agents such as Aider and Claude Code together"],
      ["Agent of Empires", "https://github.com/agent-of-empires/agent-of-empires", "Terminal or browser", "A persistent session with optional branch and container", "Adding a container to a local agent’s environment"],
      ["workmux", "https://github.com/raine/workmux", "Terminal multiplexer", "A window associated with a Git worktree", "Opening a development environment for each branch"],
      ["cmux", "https://github.com/manaflow-ai/cmux", "Mac terminal", "Terminal and browser panes with notifications", "Finding the pane that needs attention on a remote machine"],
      ["Paradev", "https://paradev.com/", "Local or cloud workspace", "A terminal, branch, and diff for each attempt", "Reviewing and merging parallel changes inside the workspace"],
      ["Vibe Kanban", "https://github.com/BloopAI/vibe-kanban", "Issue board and workspaces", "An issue, its branch, and feedback on the diff", "Planning on a board and sending inline feedback to the agent"],
    ],
    article: ["/blog/above-the-harness", "Follow one review through these choices"],
  },
  {
    id: "hosts",
    label: "Remote work",
    title: "Where does work continue after you disconnect?",
    scope: "Try closing the viewing client, then ask where the repository and the running process live. Connecting a phone to a workstation requires the workstation to stay awake.",
    columns: ["Where the work runs", "What to inspect", "Better than Vapor at"],
    rows: [
      ["Vapor", "/docs/missions", "Your Mac or Linux host", "A Mission brief, pass history, fuel budget, and Forum replies", "The host must be awake when a pass runs."],
      ["Claude Code Remote Control", "https://code.claude.com/docs/en/remote-control", "Your computer", "A Claude session from the web or phone", "Joining a running CLI session from the Claude app"],
      ["Happy", "https://github.com/slopus/happy", "Your computer", "A session from an encrypted mobile client", "Reaching local agents from its Android app"],
      ["Rex", "https://www.superlogical.com/rex/docs/installation", "A Rex server", "A terminal pane after reconnecting", "Hosting a terminal for arbitrary programs, including Vapor"],
      ["Conductor Cloud", "https://www.conductor.build/", "A cloud sandbox", "A project with dependencies prepared in a virtual machine", "Provisioning separate machines for parallel runs"],
      ["GitHub Copilot", "https://docs.github.com/en/copilot/how-tos/use-copilot-agents/cloud-agent/use-cloud-agent-on-github", "A cloud sandbox in this workflow", "A session and resulting pull request on GitHub", "Delegating and steering work directly from GitHub"],
      ["Grok Build (Cursor)", "https://docs.grok.com/build/agents-window/cloud-agent/capabilities", "A cloud environment", "Videos, screenshots, and logs from the run", "Attaching a recording of a remote run to a pull request"],
      ["Devin", "https://docs.devin.ai/onboard-devin/environment", "A configured development environment", "The repositories, tools, and dependencies available at startup", "Preparing a reusable environment for hosted sessions"],
      ["OpenHands", "https://github.com/OpenHands/OpenHands", "Local, remote, or cloud backend", "Conversations and automations in Agent Canvas", "Selecting among execution backends for different jobs"],
    ],
    article: ["/blog/always-on-agent-harnesses-market-map", "Decide what starts the next run"],
  },
  {
    id: "trail",
    label: "Session history",
    title: "Find out what happened during a run",
    scope: "Start with the question you need to answer. A history search can recover instructions. A usage report can estimate cost. A service trace can explain a slow request when the service records it.",
    columns: ["Input", "What you inspect", "Better than Vapor Trail at"],
    rows: [
      ["Vapor Trail", "https://github.com/vaportown/vapor-trail", "Local Claude Code, Codex, and Antigravity histories", "Priced exchanges and quota forecasts. For new exchanges the default sync leaves out prompts and final answers.", "A transcript alone cannot identify which subscription paid."],
      ["ccusage", "https://ccusage.com/guide/", "Local usage logs", "Cost and token totals by day or session", "Producing a daily report on demand"],
      ["Claude Code Usage Monitor", "https://github.com/Maciek-roboblog/Claude-Code-Usage-Monitor", "Claude usage and limits", "A live terminal display", "Watching a Claude quota window while you work"],
      ["Atuin Threads", "https://docs.atuin.sh/latest/ai/threads/", "Agent sessions alongside shell history", "An earlier conversation by search", "Resuming a synced agent session on a second machine"],
      ["Letta Trajectory", "https://github.com/letta-ai/trajectory", "Transcripts from different runtimes", "Normalized records with messages and tool calls", "Feeding a common format to a downstream model"],
      ["Entire", "https://github.com/entireio/cli", "A repository and agent sessions", "Checkpoints linked to commits", "Finding the conversation behind a Git change"],
      ["SpecStory", "https://docs.specstory.com/", "Agent conversations", "Markdown files in your project", "Saving readable instructions and decisions alongside code"],
      ["claude-code-transcripts", "https://github.com/simonw/claude-code-transcripts", "Claude Code sessions", "An HTML transcript with a timeline", "Preparing a paginated conversation for a reviewer"],
    ],
    article: ["/blog/agent-tracing-tools", "Compare transcript readers and service tracing"],
  },
];

export function tableMarkdown({ columns, rows }: Pick<ComparisonTable, "columns" | "rows">, origin: string): string[] {
  return [
    `| Tool | ${columns.join(" | ")} |`,
    "| --- | --- | --- | --- |",
    ...rows.map(([name, href, ...cells]) =>
      `| [${name}](${href.startsWith("/") ? origin + href : href}) | ${cells.join(" | ")} |`,
    ),
  ];
}

export function comparisonTablesMarkdown(origin: string): string {
  return COMPARISON_GROUPS.map(({ title, scope, columns, rows, article }) => [
    `### ${title}`,
    "",
    scope,
    "",
    ...tableMarkdown({ columns, rows }, origin),
    "",
    `[${article[1]}](${origin}${article[0]}.md)`,
  ].join("\n")).join("\n\n");
}
