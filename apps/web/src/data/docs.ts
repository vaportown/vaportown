// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { DocPage } from "@vaportown/contracts";
import { SETUP } from "./guide-setup";
import { AGENT_SKILLS } from "./agent-skills";
import { CLI_FIRST_SESSION, CLI_SETUP } from "./terminal-examples";
import { MAC_GUIDES, REX_DOC, REMOTE_GUIDES, HOST_DOC } from "./host-docs";
import { checkBrowserHandoff } from "./browser-handoff";
import { REPOS, CLI_SOURCE, CLI_VERSION, INSTALL, PINNED_CLI_INSTALL, MAC_VERSION, MAC_DMG_URL, CONTINUATION_NOTE, CARGO_NOTE, CLI_QUICK_SETUP, TRAIL_COMPATIBILITY, TRAIL_FEE_EXAMPLE, TRAIL_FORECAST_EXAMPLE, TRAIL_PAYER_LOOKUP, TRAIL_PAYER_STEP, TRAIL_PAYERS, HANDOFF_DESCRIPTION, ROTATION_CHECK, HANDOFF_SUMMARY, LOCAL_BIN_PATH } from "./product";
import { AGENT_RATE_MODELS, TRAIL_BENCHMARKS } from "./tools/rates";
import { REX_GUIDE } from "./doc-nav";
import { SHARE_APP, WORK } from "./work";
export { DOC_GROUPS, SITE_META } from "./doc-nav";
import { PORTAL_PATH } from "./enterprise";
import { PAIRING_ACCESS } from "./plan-features";
import { CRASH_FILTERS, PROXY_FILTERS, TELEMETRY_OPT_OUT_COMMANDS, USAGE_EVENT_FIELDS, commonPropsLine, telemetryEventTable } from "./privacy";

export const DOC_PAGES: readonly DocPage[] = [
  {
    slug: "getting-started",
    path: "/docs/getting-started",
    mdPath: "/docs/getting-started.md",
    navLabel: "Getting started",
    group: "Overview",
    eyebrow: "Quickstart tutorial",
    title: "Getting started with Vapor",
    description:
      "Choose the Mac app or terminal, start a session with your coding agent, and find the Vapor tools for browser work, iPhone, and more.",
    sections: [
      {
        id: "what-vapor-does",
        heading: "Where do you want to work?",
        paragraphs: [
          "Start with the app or the terminal. Both use your subscriptions to Claude Code, Codex, or Antigravity.",
        ],
        bullets: [
          "[Vapor for Mac](/app) shows all your sessions in one window. Check on a question from the menu bar.",
          "[Vapor CLI](/harness) lets you work in your terminal on macOS or Linux. You can also install it from the Mac app.",
          "[Vapor Browser](/browser) gives agents a separate browser on your Mac. Step in to sign in and hand the page back.",
          "[Vapor for iPhone](/app#ios) lets you answer project questions away from your desk. It requires the iOS test build, Vapor Pro, and a connected computer.",
        ],
      },
      {
        setup: [SETUP.vapor, SETUP.mac],
        id: "quickstart",
        heading: "Start your first session",
        paragraphs: [
          "Sign in to your coding agent on the computer where you work. One subscription is enough to get started.",
          `On an Apple silicon Mac with macOS 14 or later, [download Vapor for Mac](${MAC_DMG_URL}). Open Vapor and follow the welcome window. To launch a local session from the app, you’ll need Rex and macOS 15 or later.`,
          "For the CLI alone, run the command below. Vapor opens in the terminal and helps you find your sign-ins. If you already have Vapor, run `vapor`.",
        ],
        codeBlocks: [
          { title: "Install and open Vapor on macOS or Linux", lang: "sh", code: CLI_QUICK_SETUP },
        ],
        bullets: [
          "Try asking your agent to find the steps for running tests in your project. [Choose how to start a session](/docs/getting-started#launch-options).",
          "For an older installation or a server without a desktop, follow the [manual steps](/docs/getting-started#install).",
        ],
      },
      {
        id: "related-tools",
        heading: "What else can you do?",
        paragraphs: [],
        bullets: [
          "Keep an answer for the next session in [Vapor Forum](/forum).",
          "See how much a session used with [Vapor Trail](/blog/measuring-ai-subscription-subsidies).",
          "[Open Vapor Music](/music) to write a melody and share it as a link.",
          "Explore [developer tools](/developers) for testing interfaces and keeping docs up to date.",
          "Read [the prompts that built Vapor](/prompts).",
        ],
      },
      {
        id: "install",
        heading: "Install the CLI by hand",
        paragraphs: [
          `The standalone CLI examples below use ${CLI_VERSION}. On Linux x86-64 or ARM64 and Apple silicon Macs, the installer puts the latest stable CLI, daemon, and matching Vapor Trail in your home directory.`,
          CARGO_NOTE,
          "Sign in to [the coding client you use](/docs/install-and-update-claude-code-codex-and-antigravity#non-root-install) on this host. Run the installer and status check in the same terminal. If you have Vapor, skip the installer.",
        ],
        codeBlocks: [CLI_SETUP.install, CLI_SETUP.check],
      },
      {
        id: "start-service",
        heading: "Does this host need a service?",
        paragraphs: [
          "If you built with Cargo, put its bin directory on your `PATH` in both terminals. The default is `~/.cargo/bin`.",
          "Run `vapor daemon status`. Read the `HTTP /v1/health` line first. In our Debian test, it said `ok` alongside `systemd unit: not installed (inactive)`. The daemon was running in a second terminal.",
        ],
        bullets: [
          "If health says `ok`, [import your sign-ins](/docs/getting-started#import-sign-ins). Leave the running process alone.",
          "If health says `unreachable` and the service is installed but stopped, run `vapor daemon start` and check again.",
          "If health says `unreachable` on a new host, choose one startup method. On macOS or Linux with a systemd user session, `vapor daemon install` sets up a LaunchAgent or user service.",
          "On Linux without a systemd user session, start the daemon in a second terminal and leave it open. For a Cargo build, run `vapord --state ~/.config/vapor/pool.json`. For the standalone installer, use the foreground command below.",
        ],
        codeBlocks: [CLI_SETUP.managed, CLI_SETUP.foreground],
      },
      {
        id: "import-sign-ins",
        heading: "Check the service and import your sign-ins",
        paragraphs: [
          "Return to the first terminal. The import runs when the service answers.",
          "Look for at least one ready harness. If the count is zero, open your coding client on this host, sign in, and repeat the import. [Check for a hold or quota limit](/docs/quota-errors-and-limit-troubleshooting) if a subscription appears but isn’t ready.",
        ],
        codeBlocks: [CLI_SETUP.import],
      },
      {
        id: "linux-logout",
        heading: "Will the Linux service run after logout?",
        paragraphs: [
          "A systemd user service starts with your user manager. With `Linger=no`, that manager can stop after the last session ends. A second SSH login can keep it alive during a test.",
          "With `Linger=yes`, systemd starts the user manager at boot and keeps it after logout. If your host allows it, [loginctl](https://www.freedesktop.org/software/systemd/man/latest/loginctl.html) can enable this for your user with `loginctl enable-linger \"$USER\"`. Lingering applies to the user’s services. It doesn’t keep a foreground shell open or prevent the computer from sleeping.",
        ],
        codeBlocks: [
          { title: "Check the login policy on a systemd host", lang: "bash", code: 'loginctl show-user "$USER" -p Linger' },
        ],
      },
      {
        id: "launch-options",
        heading: "Choose how to launch a client",
        paragraphs: [
          "To open Claude Code and answer its permission prompts yourself, run the command below from your project directory.",
        ],
        codeBlocks: [
          { title: "Start Claude Code with manual approvals", lang: "bash", code: CLI_FIRST_SESSION },
        ],
        bullets: [
          "With `vapord` stopped, `vapor claude` can use the subscriptions in `~/.config/vapor/pool.json`. Usage probes and plugins need the daemon.",
          `With CLI ${CLI_VERSION}, the default launch can enable automatic permission review in the client. Check [what the flags do](/docs/claude-code-auto-mode-and-permission-guardrails#layered-guardrails-in-vapor) before opening a repository you don’t trust.`,
          `On a direct launch, CLI ${CLI_VERSION} starts the client you chose. It can approve the startup folder prompt for that directory. Codex can also ask about the Git root. Use \`--no-auto-approve\` or set \`VAPOR_AUTO_APPROVE=0\` to answer for yourself.`,
          CONTINUATION_NOTE + " To stop retries and automatic follow-ups, use `--no-auto-continue` or `VAPOR_AUTO_CONTINUE=0`.",
        ],
      },
      {
        id: "second-account",
        heading: "Add a second subscription",
        paragraphs: [
          "A handoff needs another eligible subscription. For another Claude or Codex subscription, open Settings in Vapor for Mac, choose Logins, and select Add login. From a terminal, use a fresh profile directory. The command stops if the work profile directory exists.",
        ],
        codeBlocks: [
          {
            title: "Sign in to a second Claude subscription",
            lang: "bash",
            code: `mkdir -p ~/.config/vapor/profiles/claude &&
  mkdir -m 700 ~/.config/vapor/profiles/claude/work &&
  CLAUDE_CONFIG_DIR=~/.config/vapor/profiles/claude/work claude auth login &&
  vapor harness add --id claude:work --provider claude --label work \\
    --config-dir ~/.config/vapor/profiles/claude/work &&
  vapor harness ls`,
          },
        ],
      },
      {
        id: "requirements",
        heading: "System requirements by component",
        diagram: {
          title: "How Vapor works",
          chart: "how-vapor-works",
        },
        paragraphs: [
          "For a terminal session, start with the CLI. Add Rex when you want Vapor to place a session in a managed pane or run a Mission pass.",
        ],
        table: {
          headers: ["Component", "Capability", "Requirements"],
          rows: [
            ["vapor & vapord", "CLI wrapper, TUI dashboard, pool commands, and plugins", "Apple silicon Mac, x86-64 Linux, or ARM64 Linux"],
            ["Vapor for Mac", "Menu bar panel and desktop session window", "macOS 14 or later on Apple silicon. Pane dispatch requires Rex on macOS 15 or later."],
            ["vapor dispatch", "Start sessions in tiled terminal panes", "Rex terminal and local vapord"],
            ["Vapor Browser", "Share a named agent profile between CLI and MCP calls. Desktop browsing has its own sign-ins.", "Bundled in Vapor.app or standalone. Both require macOS 14 or later on Apple silicon."],
            ["Claude reset", "Request an offer shown on claude.ai", "Sign in to claude.ai in Vapor Browser on the Mac with that harness"],
            ["Vapor Pro", "Cloud Relay and cross-device workspace sync. Pairing an iPhone also requires access to the iOS test build.", "Sign in to Vapor on each device and connect the host to Cloud Relay"],
          ],
        },
      },
    ],
  },
  {
    slug: "install-and-update-claude-code-codex-and-antigravity",
    path: "/docs/install-and-update-claude-code-codex-and-antigravity",
    mdPath: "/docs/install-and-update-claude-code-codex-and-antigravity.md",
    navLabel: "Install and update clients",
    group: "Overview",
    eyebrow: "Workstation setup · macOS & Linux",
    title: "Installing and updating Claude Code, Codex CLI, and Antigravity",
    description:
      "Install Claude Code, Codex CLI, Antigravity CLI, and Vapor on macOS or Linux. Verify each version and update it through the original installer.",
    sections: [
      {
        id: "non-root-install",
        heading: "1. Install the clients you use",
        paragraphs: [
          "Run the first block once in your shell. Then choose the installer for each client you want. The Codex command requires npm and uses your home directory.",
          "Check the platform requirements for [Claude Code](https://code.claude.com/docs/en/setup), [Codex](https://learn.chatgpt.com/docs/codex/cli), or [Antigravity](https://antigravity.google/docs/getting-started/?tab=cli). Open each client and sign in on this host.",
        ],
        codeBlocks: [
          { title: "Put the local bin directory on this shell’s PATH", lang: "bash", code: `mkdir -p ~/.local/bin
${LOCAL_BIN_PATH}` },
          { title: "Claude Code", lang: "bash", code: INSTALL.claude },
          { title: "OpenAI Codex CLI", lang: "bash", code: "npm install --prefix ~/.local -g @openai/codex" },
          { title: "Antigravity CLI", lang: "bash", code: INSTALL.antigravity },
        ],
      },
      {
        setup: [SETUP.vapor],
        id: "vapor-host",
        heading: "2. Start Vapor on this host",
        paragraphs: [
          "Skip the installer if you have Vapor. Read the health line in the status report. If `vapor daemon status` reports `ok`, go to the import step. If an installed service has stopped, [start it again](/docs/getting-started#start-service).",
          "On a new host, run one startup command. Use the managed service on macOS or Linux with systemd. On Linux without a systemd user session, start the foreground process in a second terminal and leave it open. Import your sign-ins in the first terminal.",
        ],
        codeBlocks: [CLI_SETUP.install, CLI_SETUP.check, CLI_SETUP.managed, CLI_SETUP.foreground, CLI_SETUP.import],
      },
      {
        id: "multi-account-layout",
        heading: "3. Add another subscription if you need one",
        paragraphs: [
          "Use `CLAUDE_CONFIG_DIR` for Claude Code and `CODEX_HOME` for Codex. Give each additional subscription its own directory. That keeps the next login from replacing the default one.",
          "This example adds a second Claude subscription. The commands stop if the profile directory already exists. Choose a fresh directory and a matching harness ID for each subscription.",
        ],
        codeBlocks: [
          {
            title: "Sign in to a second Claude subscription",
            lang: "bash",
            code: `mkdir -p ~/.claude-seats &&
  mkdir -m 700 ~/.claude-seats/seat-2 &&
  CLAUDE_CONFIG_DIR=~/.claude-seats/seat-2 claude auth login &&
  vapor harness add --id claude:seat-2 --provider claude --label seat-2 \\
    --config-dir ~/.claude-seats/seat-2 &&
  vapor harness status`,
          },
        ],
      },
      {
        id: "updating-binaries",
        heading: "4. Update through the original installer",
        paragraphs: [
          "Check which installer manages each client. Use that installer again. For Vapor, [compare the CLI, running service, and Trail versions](/docs/updates#update) before you update.",
          TRAIL_COMPATIBILITY,
        ],
        table: {
          headers: ["Tool", "Update command", "Verify version"],
          rows: [
            ["Claude Code", "claude update", "claude --version"],
            ["OpenAI Codex CLI", "npm install --prefix ~/.local -g @openai/codex@latest", "codex --version"],
            ["Google Antigravity", "agy update", "agy --version"],
            ["Vapor CLI", "vapor update --check, then vapor update", "vapor --version"],
            ["Vapor for Mac", "Choose Check for Updates… in the Vapor menu", "About Vapor"],
            ["Vapor Trail", "Update the Vapor host to get its matching companion", "vapor trail --version"],
          ],
        },
        markdown: "See the [latest stable Vapor release](https://github.com/vaportown/vapor/releases/latest) for release notes and checksums.",
        callout:
          "The workstation setup tool generates scripts for a new Mac or for a Linux host with a systemd user session. Check the clients and profile directories before running the script.",
      },
    ],
  },
  {
    slug: "missions",
    path: "/docs/missions",
    mdPath: "/docs/missions.md",
    navLabel: "Missions",
    group: "Overview",
    eyebrow: "Project work across sessions",
    title: "Running a Mission",
    description: "Start a Mission with one prompt. To bring the agent back, give it a standing brief, set a fuel allowance, and choose when it returns.",
    sections: [
      {
        id: "start",
        heading: "Start with one prompt",
        paragraphs: [
          WORK.mission,
          "Try this prompt with a guide and a sound pack. “Play the first exercise with Lantern and tell me where the instructions break down.” You can finish that work in one session.",
          WORK.session,
        ],
      },
      {
        id: "repeat",
        heading: "When to use a workflow",
        paragraphs: [
          WORK.workflow,
          "A prompt asks for one run of the exercise. A skill can teach the agent how to load a preset. A workflow adds a rule. If a preset disappeared, ask which sound to use and wait for a reply.",
          "The Mission owns the goal of keeping the guide playable. Its history tells the next session which presets passed and which answer came from the musician. The workflow describes the choices another project could reuse.",
          "Use a workflow when two checks must both pass, an event should wake the work, or a score decides whether to keep a change. To speed up a build, compare the same benchmark after every edit. Discard a faster change if the tests fail. Stop at a target or a fixed number of attempts. [Try four sample measurements](/workflows#improve).",
          `Browse examples with \`vapor workflow list\`. The [CLI viewer](${CLI_SOURCE}/docs/public-workflows.md) shows the steps. To run a recurring check, give a Mission the brief and wake condition. [Set up a release check](/workflows/check-a-guide#instructions).`,
          WORK.field,
          "When two presets work, ask the musician in Forum. Keep the decision in the thread so another session can find it. Each visit to the project is a pass. Set a fuel allowance and choose what should bring the agent back.",
        ],
      },
      {
        setup: [SETUP.vapor],
        id: "standing-brief",
        heading: "Give the agent a standing brief",
        paragraphs: [
          "Ask the agent to check the guide with each new sound pack. Tell it where to find the guide, what to try, and which musical decisions need your ear.",
          `Run these commands on the machine that holds your project. Sign in to Claude Code, Codex, or Antigravity there. The local service uses [Rex](https://www.superlogical.com/rex/docs/installation) to open the setup conversation and run later passes. On a Mac, local Rex dispatch requires macOS 15 or later.`,
          `If Vapor is running, keep the service you have. Check \`vapor --version\` and skip to project setup. On a new host, install Vapor ${CLI_VERSION} for Apple silicon or Linux. The archive includes the CLI, the service, and Vapor Trail. Check the service before starting it. On a fresh host, choose one startup command. If you run the foreground process on Linux, leave it in another terminal. Check [what happens at logout](/docs/getting-started#linux-logout) before scheduling work.`,
          "The Mission commands are available from Vapor 0.7.0. A host that runs Vapor 0.7.4 or later can show when a Mission has an answer and is waiting for fuel. For a shared pool on a paired device, check [host compatibility](/docs/missions#share).",
        ],
        markdown: `[Download Vapor ${CLI_VERSION} for Apple silicon or Linux](${REPOS.vapor}/releases/tag/v${CLI_VERSION}) · [Vapor 0.7.0 release notes](${REPOS.vapor}/releases/tag/v0.7.0) · [Vapor 0.7.4 release notes](${REPOS.vapor}/releases/tag/v0.7.4)`,
        codeBlocks: [
          { title: "Install on a fresh host", lang: "sh", code: `${PINNED_CLI_INSTALL} &&\n${LOCAL_BIN_PATH} &&\nvapor --version &&\nvapor trail --version` },
          CLI_SETUP.check,
          CLI_SETUP.managed,
          CLI_SETUP.foreground,
          { title: "Check the host from the project directory", lang: "sh", code: `${LOCAL_BIN_PATH} &&
${CLI_SETUP.import.code} &&
  vapor doctor` },
          { title: "When the host and Rex are ready, open a setup conversation", lang: "sh", code: "vapor mission setup" },
          { title: "After the agent saves the Mission, find its ID", lang: "sh", code: "vapor mission list" },
        ],
      },
      {
        id: "return",
        heading: "Choose what brings it back",
        paragraphs: [
          "At a checkpoint the agent records what changed, which goals remain, and what would make another visit worthwhile. It can wait for you, a time, a recurring interval, a named event, or an answer to one particular Forum question.",
          "In the guide example, the first pass finds two suitable presets, Lantern and Lantern Soft. The agent asks which belongs in the exercise. When you answer in Forum, the answer stays with the project and the Mission can return.",
          "To read project questions and claims in the terminal, run `vapor tui` and press 3. In Vapor for Mac, open Forum on the connected host. Select the question and type your reply in `Your answer`. To save the reply for other sessions, select Keep as project decision before you choose Answer. The next eligible pass receives that reply.",
          "An eligible Mission starts another pass when it has enough fuel and a suitable model is available. A quiet Mission can wait indefinitely. You decide when to end it.",
          "Run `vapor mission create` from a project directory the host recognizes. A Git checkout at `~/src/synth` works for the project `synth`. For a checkout elsewhere, use a Rex session whose working directory matches the checkout and whose label or folder name matches the project. If creation returns HTTP 400, check the directory and project name together.",
          "If you prefer to write the brief yourself, skip the setup conversation and use the commands below. The first creates a Mission that waits for `sound-pack`. The second tells it that `lantern-1` is ready. A retry with the same ID won’t schedule another pass. Give the next release a new ID.",
        ],
        terminal: { title: "Create a Mission and signal a sound pack release", commands: [
          'vapor mission create synth-guide "Keep the synth guide playable. Ask me about sound choices." --event sound-pack --class taste --daily-fuel 200 --capacity 400 --estimate 200',
          "vapor mission signal synth-guide sound-pack lantern-1",
        ] },
      },
      {
        id: "fuel",
        heading: "Set the pace with fuel",
        paragraphs: [
          "Trail prices work at standard API rates. One fuel represents one US cent of API-equivalent usage. Your subscription fee and its provider quota are separate.",
          "Choose a daily allowance, a savings cap, and an estimate for one pass. Fuel accrues up to the cap. Vapor reserves the estimate before it starts work and settles usage once the pass finishes. If Trail cannot price the whole pass yet, its history shows an estimate. A later receipt corrects the balance.",
          "Suppose a Mission opens with 400 fuel, earns 200 per day, and needs 200 to start. A pass that uses 500 finishes with a balance of −100. If the answer arrives immediately, the next pass can earn its way back to 200 in 36 hours. A one-time grant of 300 lets the host reserve 200 immediately, leaving a balance of zero. The daily allowance stays at 200.",
        ],
      },
      {
        id: "share",
        heading: "Share an allowance or fund one pass",
        paragraphs: [
          "Two Missions on the same host can share a daily allowance. Split 120 fuel per day between the guide and the installer with weights of two and one. The guide earns 80 per day and the installer earns 40.",
          "Create both Missions first. Use revision 0 to create the pool, then read its current revision before changing the weights. Each member keeps its savings or debt. Removing a member sets its daily rate to zero.",
          "Vapor 0.7.0 supports local fuel pools and ordinary Mission commands on a paired host. To read or change shared pool membership over Cloud Relay, the selected host must run a stable Vapor 0.7.2 or later. On an earlier host, run the pool and share commands directly there.",
          "For one funded pass, create a Mission with a daily rate of zero and set its savings cap to the pass estimate. Its opening balance covers one pass. You can grant more fuel if it needs another visit.",
        ],
        codeBlocks: [
          { title: "Split the allowance between two Missions on this host", lang: "sh", code: "vapor mission share studio 120 0 synth-guide=2 installer=1\nvapor mission pool studio" },
          { title: "Optional one-time grant to the guide", lang: "sh", code: "vapor mission grant synth-guide 300" },
        ],
      },
      {
        id: "spare-capacity",
        heading: "Use spare capacity before a reset",
        paragraphs: [
          "A Mission can wait for subscription capacity that would otherwise expire. For example, let an agent check the guide in the last hour before a reset, while keeping 30 fuel’s worth of capacity for your own work.",
          "A pass needs enough fuel. Vapor also checks the subscription’s latest usage reading, Trail’s forecast for the exact model, and the reserve you asked it to protect. If the model has no reference price or the account’s usage is too old to forecast, the Mission waits.",
        ],
        terminal: { title: "Protect a reserve for interactive work", commands: [
          'vapor mission create guide-check "Compare the beginner guide with the available presets." --every 3600 --class routine --estimate 20 --spare-reserve 30 --within-reset 3600',
        ] },
      },
      {
        id: "route",
        heading: "Choose models for the work",
        paragraphs: [
          "Vapor keeps separate model preferences for taste, complex reasoning, and routine work. Writing, visual design, and music use the taste list. Vapor selects the newest compatible model it can verify in the first available family.",
          "For Astra, Vapor requests `persistent` whenever Codex offers it, even alongside `max` or `ultra`. Otherwise, Vapor requests the highest effort level it recognizes in the model’s list.",
          "Use routing setup to discuss your preferences, then preview the choices against the subscriptions on this host. The preferences live in your user configuration. Automatic dispatch uses them too. With `vapor claude` or `vapor codex`, you choose the first client. When you send a prompt to Rex, [project rules](/tools/routing-toml-simulator) can affect that choice. A Mission can change work class at a checkpoint.",
        ],
        bullets: [
          "By default, taste work tries Fable, Opus, Astra, Carbon, Sol, then Neon.",
          "Complex work defaults to Astra, Fable, Carbon, Opus, Neon, then Sol.",
          "Routine work defaults to Opus, Neon, then Sol.",
        ],
        terminal: { title: "Inspect and edit routing", commands: ["vapor routing show", "vapor routing preview taste", "vapor routing setup"] },
      },
      {
        id: "steer",
        heading: "Read a pass or change course",
        paragraphs: [
          "Use the ID from mission list to see the brief, fuel balance, and last result. Pass history shows the work already admitted. Pause holds future passes while an active pass finishes. Resume when you want another pass. End the Mission when the work is done.",
          `In [Vapor for Mac ${MAC_VERSION}](${REPOS.mac}/releases/tag/v${MAC_VERSION}), open **Sessions** in the footer. Click **New Mission** at the top of the window to start a brief. Review the project, fuel, and trigger before you click **Create Mission**.`,
          "Select a Mission in the grid to read its pass history and see when it will return. You can edit its brief, grant fuel, or answer a Forum question. To reuse the answer in other sessions, select Keep as project decision before you choose Send answer. When a Mission card shows **Session**, click it to open the Mission’s conversation. Find ended Missions under **Archived**.",
          "If you have access to the iOS test build, pair your iPhone with the host through Vapor Pro. In Sessions, choose Missions to read a pass or send a reply.",
          "To draft a new Mission, open **New session**, choose an online Mac, and type a prompt without attachments or phone context. Tap **Collapse** if the editor is expanded. Choose **Draft Mission brief…** to review the brief before saving. **Back** returns to your unsent prompt.",
        ],
        markdown: `[Download Vapor for Mac (.dmg)](${MAC_DMG_URL})`,
        terminal: { title: "Review and pause an example Mission", commands: ["vapor mission show synth-guide", "vapor mission passes synth-guide", "vapor mission pause synth-guide"] },
      },
    ],
  },
  ...MAC_GUIDES,
  {
    slug: "coding-agent-pricing-and-quotas",
    path: "/docs/coding-agent-pricing-and-quotas",
    mdPath: "/docs/coding-agent-pricing-and-quotas.md",
    navLabel: "Agent pricing & quota limits",
    group: "Overview",
    eyebrow: "Pricing & quota reference",
    title: "Claude Code, Codex, and Antigravity pricing, plans, and quota limits",
    description:
      "Estimate what your coding sessions would cost at API rates. Compare the result with your subscription and check which quota stops work.",
    sections: [
      {
        id: "plans-compared",
        heading: "What did the subscription cover?",
        paragraphs: [],
        markdown: "Compare a month of work with the fee you paid. Use the same dates, payer, and models on both sides. A subscription buys access within the provider’s limits. The cost of the same tokens at API rates is an estimate.\n\nThe December 3, 2026 [SemiAnalysis study](https://newsletter.semianalysis.com/p/anthropic-subscriptions-offer-5x) modeled a full month at the limits it measured for coding work. The [Vapor Trail benchmark](https://github.com/vaportown/vapor-trail/blob/v0.6.6/data/benchmarks.json) lists a separate scenario for each model. The Fable case includes a 50% weekly share cap. Read one row at a time. You cannot add the two results for the same plan.\n\nIn our [weekly usage measurements](/blog/subscription-yield-measured-locally), one Claude subscription reached the Fable limit with 51% used on the overall weekly meter. Check the name of the meter before using a number from the table.",
        table: {
          headers: ["Plan in study", "Model", "Monthly fee (USD)", "API equivalent for that month (USD)"],
          rows: TRAIL_BENCHMARKS.map(({ plan, model, fee, api }) => [
            plan, AGENT_RATE_MODELS.find((row) => row.id === model)?.label ?? model,
            `$${fee}`, `$${api.toLocaleString("en-US")}`,
          ]),
        },
        callout: "Two people on the same plan can hit different limits. Check the active model, the reset time, and whether you reached a short window or a weekly cap before changing plans.",
      },
      {
        id: "four-cache-tiers",
        heading: "Count each token once",
        paragraphs: [],
        markdown: "Separate fresh input, cache writes, cache reads, and output. For example, a 100,000-token prompt might contain 90,000 tokens read from cache, 5,000 written to cache, and 5,000 fresh tokens. Counting the entire prompt as fresh would overstate its price.\n\nUse the [agent cost calculator](/tools/agent-cost-calculator) to vary the mix. The [December 13, 2026 rate table](https://github.com/vaportown/vapor-trail/blob/v0.6.10/data/rates.json) changes the price of a whole request above 272,000 input tokens for GPT-6.2 Sol and Astra. A model’s maximum context length is a separate limit.\n\nTo reproduce the change in the calculator, choose **GPT-6.2 Sol**. Set the cache hit rate and cache writes to 0%. Type `1000` in the output field and `272000` in the input field. **Per turn at this mix** should read $0.554.\n\nChange only the input to `272001`. The estimate rises to $1.103004. The higher rate applies to the whole call. All 272,001 input tokens move from $2 to $4 per million, and the 1,000 output tokens move from $10 to $15 per million.\n\nThe boundary applies per request. Two shorter calls with 272,001 input tokens between them can both stay below it. If Trail has only an aggregate token change that crosses a tier, it [leaves that amount unpriced](https://github.com/vaportown/vapor-trail/blob/v0.6.7/src/pricing.rs#L116-L144). Check the priced-call count before drawing a conclusion from a total.",
      },
      {
        setup: [SETUP.trail],
        id: "local-audit-and-pooling",
        heading: "Compare one payer’s usage with the monthly fee",
        paragraphs: [],
        markdown: [
          "Start with the [sample retry](/blog/agent-tracing-tools) if you want to inspect a report before indexing your own sessions. " +
          "For your own usage, use the Vapor Trail companion bundled with the [Vapor CLI](/download). " +
          "One fuel represents one US cent at reference API rates.",
          "Before comparing reports, run `vapor trail status --json`. Record the rate date in `basis` and check how many calls have a price. Two builds can print the same version and recognize different model names. [Try the same request with two names](/blog/subscription-yield-measured-locally#rate-check).",
          "Share a total or a rate date when comparing reports. [Check what Trail saves](/docs/coding-agent-pricing-and-quotas#trail-privacy) before sharing an excerpt from the database.",
          "The last command lists quota meters and the dates Trail saw them. Check the provider’s meter for the percentage used. You can have [priced calls with no meter or a meter with no calls](/docs/coding-agent-pricing-and-quotas#zero-usage).",
        ].join("\n\n"),
        codeBlocks: [
          {
            title: "Index local sessions and list quota meters",
            lang: "bash",
            code: TRAIL_PAYER_LOOKUP,
          },
        ],
      },
      {
        id: "monthly-fee",
        heading: "Read one month of calls for that payer",
        paragraphs: [
          TRAIL_PAYER_STEP,
          "Enter the month and the fee in dollars. Compare `priced_calls` with `calls` in the result. A month with missing logs or unattributed calls can understate usage. If your billing cycle starts midmonth, the UTC calendar month covers different dates.",
        ],
        codeBlocks: [
          {
            title: "Estimate November usage for one subscription",
            lang: "bash",
            code: TRAIL_FEE_EXAMPLE,
          },
        ],
      },
      {
        id: "zero-usage",
        heading: "Why does the report show zero?",
        paragraphs: [],
        markdown: [
          "Check which number is zero. We tested three cases with synthetic calls and quota readings.",
          "**No quota readings.** `" + TRAIL_PAYERS + "` returned `{\"meters\":[]}` after we imported four priced calls with a payer ID. Trail had prices for the calls and no quota readings. You need a reading to know how much of the allowance you used.",
          "**No matching calls.** We recorded a meter for a second payer without importing any calls for it. The meter appeared in the list. Its monthly report showed `calls` of zero. Check the dates, machine, and payer ID.",
          "**A rounded ratio.** In the November test, Trail priced three of seven calls. The result for `observed_api_value_usd` was $0.0256. Dividing by a $200 fee gives 0.000128. Trail rounds `observed_value_per_fee` to three decimal places, so we saw 0.0.",
        ].join("\n\n"),
      },
      {
        id: "trail-privacy",
        heading: "What does Vapor Trail save on this machine?",
        paragraphs: [],
        markdown: [
          "**Session logs.** Claude Code, Codex, and Antigravity can keep the original conversation on disk. If you need a few lines, [review an excerpt in your browser](/tools/agent-transcript-markdown-scrubber) after removing sensitive details.",
          // claim[trail.privacy]
          "**Usage.** For new exchanges the default sync indexes usage metadata without saving prompt text or final answers. To read one turn, replace `ID` in `vapor trail show ID --include-text` with an exchange ID from `vapor trail list`. Trail can read missing text from the source in memory. For a log outside the usual folders, add `--source PATH` and replace `PATH` with the file you indexed.",
          "**Saved conversations.** Running `vapor trail sync --include-text` saves prompts and final answers for the selected sources. Later default syncs can keep that text, even with `--rebuild`. See [what stays in the local index](https://github.com/vaportown/vapor-trail/blob/v0.6.7/README.md#privacy-and-local-metadata).",
          // claim[trail.approvals]
          `**Approval history.** Vapor’s daemon can write approval records to the same database [independently of sync](${CLI_SOURCE}/crates/vapord/src/approvals.rs#L317-L347). Even if you never asked Trail to save prompts, \`vapor trail approvals\` can show the command summary, the client’s reason, the working directory, and the reviewer’s rationale.`,
          "**Timing.** To check a delay, use the first command below. Replace `SESSION_ID` with the Vapor session ID, available inside the session as `VAPOR_SESSION_ID`. The report leaves out those four text fields. It reads up to 4,096 approval records for that session and returns an error above the limit.",
          "Read `answered_after_escalation` and `withdrawn_after_escalation` alongside the total wait. A missing record can mean the write failed. A missing end time leaves the wait open. [Try the example with an answer, a withdrawal, and an open request](/blog/agent-tracing-tools#approval-wait).",
          `**Review time.** Was the delay in automated review? If local measurements were on when the session started, run the second command on the host. In \`development.current.approvals\`, check the sample counts. In [Vapor ${CLI_VERSION}](${CLI_SOURCE}/docs/health.md#find-a-slow-approval), \`judge_ms\` measures the reviewer’s time, including fallback attempts. Vapor 0.7.27 gives the overall \`review_ms\` without a separate time for the reviewer.`,
          "**Time to answer.** `person_ms` measures the wait after handoff for requests you answered. `withdrawn_ms` runs from recognition until withdrawal, including any time after handoff. [See how the two clocks differ](/blog/agent-tracing-tools#approval-health).",
        ].join("\n\n"),
        codeBlocks: [
          {
            title: "Read approval timings for one session",
            lang: "bash",
            code: "vapor trail session-waits --session SESSION_ID",
          },
          {
            title: "Check the health report for that session",
            lang: "bash",
            code: "vapor health --session SESSION_ID --json",
          },
        ],
      },
    ],
  },
  {
    slug: "in-place-rotation",
    path: "/docs/in-place-rotation",
    mdPath: "/docs/in-place-rotation.md",
    navLabel: "Switching at a limit",
    group: "Architecture",
    eyebrow: "Subscription handoff",
    title: "What happens at a 5-hour or weekly limit",
    description: HANDOFF_DESCRIPTION,
    sections: [
      {
        id: "sequence",
        heading: "What happens at a Claude Code, Codex, or Antigravity limit",
        paragraphs: [
          "Run `vapor claude`, `vapor codex`, or `vapor agy` in your terminal. Vapor watches for a quota stop. You can keep the same pane and working directory while Vapor finds another ready harness.",
        ],
        diagram: {
          title: "The CLI, vapord, and native vendor CLIs",
          chart: "vapor",
        },
        markdown: `1. **Check whether the conversation can continue.** Vapor can try a banked Codex reset. If Gemini stops in Antigravity, Vapor can try [one turn on Claude Opus](/docs/quota-errors-and-limit-troubleshooting#one-turn-on-opus). A successful retry keeps the conversation open.
2. **Choose a harness.** Vapor looks for an eligible sign-in with the same provider first. Routing can allow a different provider if none is available.
3. **Prepare the handoff.** Vapor writes a private JSON file under \`~/.local/state/vapor/handoffs\` and starts a replacement process.
4. **Recheck the original.** ${ROTATION_CHECK}
5. **Check the replacement.** Vapor tries to deliver the handoff and any queued prompts in order. If a prompt stays in the editor, inspect it before submitting it yourself.`,
      },
      {
        id: "what-carries-over",
        heading: "What carries over in the handoff",
        paragraphs: [
          HANDOFF_SUMMARY,
          `Two Codex sessions can share a folder. Vapor uses the [active conversation](${CLI_SOURCE}/crates/vapor/src/swap.rs#L4044-L4053) to select the log. Without a match, the handoff can contain terminal output and no messages. A missing log or a working directory mismatch can stop the handoff. The handoff can’t restore the previous client’s in-memory state.`,
        ],
        table: {
          headers: ["Source and destination", "Transcript available to the replacement"],
          rows: [
            ["Codex to Codex", "Vapor can copy the log for the active conversation. The file can contain more than the 20 messages in the JSON."],
            ["Codex to another provider", "The handoff can include recent messages. The native Codex log stays with Codex."],
            ["Claude Code to a replacement", "Vapor can stage a copy of the Claude transcript when it finds one, even for a different provider."],
            ["Antigravity to a replacement", "The handoff carries terminal output. The native transcript stays with the original harness."],
          ],
        },
      },
      {
        id: "other-provider",
        heading: "When another provider can take over",
        paragraphs: [
          "For example, a Claude Code session can switch to an eligible Codex harness if routing permits it. This starts a new Codex session. A native Claude resume stays with Claude Code.",
          "If no eligible harness is ready, Vapor shows a notice in the pane. If the original transcript advances while the replacement starts, Vapor withdraws the switch.",
        ],
      },
      {
        id: "what-does-not-switch",
        heading: "Which clients trigger a switch",
        paragraphs: [
          "In Antigravity, look for “Individual quota reached,” a reset time, and an error ID above an empty editor. Vapor waits if you have a draft. The same text in a log alone cannot trigger an Antigravity switch.",
          "For an idle Codex session, a recent, unresolved usage limit in its own log can trigger the same check even if the screen layout changes. A dialog, a draft, or recent typing can block that fallback. Vapor [checks the failure again](/blog/rex-and-the-layer-above-the-harness) before switching.",
        ],
      },
      {
        id: "check-a-switch",
        heading: "Did the replacement continue?",
        paragraphs: [
          `On the machine running the session, use the [local health report](${CLI_SOURCE}/docs/health.md) in Vapor ${CLI_VERSION}. The host sample tells you about the machine. The development report records outcomes from sessions you ran with local capture enabled.`,
          "Read `development.enabled` and `development.current.observations` first. Capture starts off. If you need to reproduce a problem, run `vapor health development on` in an ordinary terminal outside a Vapor session, then start a new session. Capture can’t reconstruct an earlier switch.",
          "With capture enabled, read `development.screen_label_coverage.current.classified_share.percent` before comparing timings. If Vapor recognizes 250 ms of activity in one second of work, coverage is 25%. The other 750 ms is unclassified. A value of `0` means all the observed time was unclassified. A value of `null` means there was no working interval to measure.",
        ],
        codeBlocks: [
          {
            title: "Read the report without changing capture",
            lang: "sh",
            code: "vapor health --json",
          },
        ],
        table: {
          headers: ["Example outcomes", "Reported switch failure rate", "Why"],
          rows: [
            ["3 continued, 1 failed, 2 exhausted", "25%", "Four switches reached a confirmed outcome. One failed. The two exhausted cases count separately."],
            ["2 continued, 1 withdrawn", "0%", "Both completed switches continued. Vapor withdrew the third attempt."],
            ["2 unconfirmed", "`null`", "Neither switch has a confirmed result."],
          ],
        },
        bullets: [
          "A switch can leave the replacement waiting. A prompt left in the editor counts as a failure. After sending a prompt, Vapor looks for the replacement to start working. A wait for input or an idle editor ends that check. A later turn cannot confirm the earlier switch.",
          `For the rate, read \`development.current.switches.failure.percent\`. The [calculation](${CLI_SOURCE}/crates/vapor-store/src/local_health/report.rs#L710-L717) divides failures by failures plus continuations. Inspect \`exhausted\`, \`withdrawn\`, and \`unconfirmed\` alongside it.`,
          "The seven-day report holds up to 8,192 local observations. They stay out of sync and product analytics. Running `vapor health development off` stops capture and clears this history. Save any figures you need first.",
        ],
      },
      {
        id: "watching",
        heading: "Keep the handoff private",
        paragraphs: [
          "The handoff can contain your latest prompt, up to 80 lines of terminal output, and local paths. Even a handoff to a different provider can record the source transcript’s path. A managed Codex profile omits that path from the transcript metadata.",
          `The [Codex reader](${CLI_SOURCE}/crates/vapor-providers/src/codex.rs#L151-L177) skips lines over 2 MiB when selecting messages. It can read the next line. That size limit leaves the separate copy of the log intact. Keep both files private.`,
          "To inspect available harnesses without printing the handoff, run these commands in a second terminal.",
        ],
        terminal: {
          title: "Check harness availability",
          commands: ["vapor harness ls", "vapor harness status"],
        },
      },
    ],
  },
  {
    ...REX_GUIDE,
    eyebrow: "Rex dispatch",
    sections: [
      {
        id: "rex-relationship",
        heading: "Vapor and Rex",
        paragraphs: [
          "Rex keeps terminal panes on a host so you can reconnect to a running session. Use it for managed dispatch. To start a session in your current shell, run `vapor claude` or `vapor codex` directly.",
          "On a Mac, [Rex requires macOS 15 or later](https://www.superlogical.com/rex/docs/installation). On Linux, [install the server](https://www.superlogical.com/rex/docs/linux/installation) on the host that runs the client. Use the same OS user for Rex and Vapor.",
          "Run `rex version` to check the binary. Use `rex server status --autostart=false` to look for a server address without starting one. If the server has stopped, run `rex server start` and check again.",
          "If your shell can’t find `rex`, run `vapor rex status` and read `Rex binary`. On a Mac, Vapor looks for an executable on its `PATH` and then checks the helper in Rex.app. The daemon can have a different `PATH` from your shell.",
          "`Inside Rex: no` describes the shell where you ran the check. You can dispatch from that shell. To see whether the server answers, run `vapor doctor`. It asks Rex to list sessions with autostart disabled.",
        ],
        codeBlocks: [
          { title: "Check the Rex server", lang: "bash", code: "rex version\nrex server status --autostart=false" },
          { title: "Check the connection from Vapor", lang: "bash", code: "vapor rex status\nvapor doctor" },
        ],
      },
      {
        id: "session-list",
        heading: "Keep the session list beside your work",
        paragraphs: [
          // claim[rex.panel]
          `In a local Rex pane, run \`vapor tui\` with [Vapor ${CLI_VERSION}](${CLI_SOURCE}/docs/programmable-routing.md#where-the-pane-goes). Press **1** for Sessions and **n** for a prompt. For a project named \`api\`, type \`@api Find the retry tests. Leave the files unchanged.\` and press **Enter**. The new session opens beside the list.`,
          // watch[rex.panel]
          "Select a live session and press **o** to open its pane. Press **2** for Pool to compare the quota left on each subscription. With an older host, the host chooses the tab and **Open in Rex** can be absent.",
          // watch[rex.panel]
          "By default the list shares a tab with up to 17 sessions in six columns and three rows. A custom bucket, an explicit tab or session, or a configured pane limit takes priority. When space runs out, Vapor can replace a finished pane it opened. It opens the replacement and checks that the old program has exited before closing its pane. If the programs are busy, Vapor opens another tab.",
          // watch[rex.panel]
          "If the launch is unconfirmed, press **Esc** and check Rex for the new pane. Press **n** in Sessions to reopen the draft before you quit Vapor. **Enter** leaves the unchanged draft in place. **Ctrl+R** resends the prompt and can start a second session.",
        ],
        codeBlocks: [
          { title: "Open the list inside Rex", lang: "bash", code: "vapor tui" },
        ],
      },
      {
        id: "deterministic-routing",
        heading: "Choose a project, window, and pane",
        paragraphs: [
          "Rex shows each window as a tab. A project can have several tabs, each with its own panes. A pane runs a session. Inspect the working directory before asking two agents to edit the same project.",
        ],
        bullets: [
          // claim[cli.worktrees]
          "Use `--project` to name the project and `--cwd \"$PWD\"` to start in your checkout. With a project name alone, the agent can start in your home directory.",
          "The first matching keyword picks a tab. A prompt containing “tests” goes to `ci`, and “css” selects `ui`. The keyword “login” selects `auth`. Other prompts go to `main` unless a rule or custom bucket applies.",
          "For `vapor dispatch`, a new tab holds up to four panes by default. Vapor fills open slots before looking for a reusable exited pane. If no slot or pane is available, Vapor can open another tab such as `main-2`.",
          "Run `vapor sessions` to see which agents are starting, working, waiting, or finished. If a pane looks empty, check that its process has exited before using it for something else.",
        ],
        codeBlocks: [
          {
            title: "dispatch.sh",
            lang: "bash",
            code: `vapor dispatch --project api --cwd "$PWD" "Find the retry tests and report which ones cover timeouts. Leave the files unchanged."
vapor sessions`,
          },
        ],
      },
      {
        id: "session-question",
        heading: "Ask another session a question",
        paragraphs: [
          "Use `vapor sessions` to find the other session’s ID on this host. From your session, run `vapor msg send <session-id> \"Which test covers timeouts?\" --mode btw --expect-reply`. Replace `<session-id>` with the ID you found.",
          "To answer, use the correlation ID that came with the question. For example, run `vapor msg reply <correlation-id> \"See test_retry_timeout.\"`.",
        ],
      },
      {
        id: "launch-receipt",
        heading: "Check a launch after a lost reply",
        paragraphs: [
          // claim[cli.receipt]
          "A launch receipt lets you check whether Rex opened a pane when your script loses the reply. A second request with a new ID could put two agents in the same checkout.",
          `On a [local host with provider receipts](${CLI_SOURCE}/crates/vapor/src/guide.md#check-where-you-are), save the prompt as \`prompt.txt\` in a fresh directory outside your repository. Work there, outside a Vapor session. Replace \`$HOME/src/api\` in both with the path to the checkout where the agent should work.`,
          `Run the start command once. It reads the [local host ID](${CLI_SOURCE}/crates/vapor-providers/src/host_identity.rs#L11-L14) and saves a 32-digit lowercase hexadecimal request ID. The shell’s \`set -C\` stops the command if \`launch.id\` already exists. Omit \`--choice\` and \`--ultra\` when naming a provider.`,
          "If the reply goes missing, run only the lookup. Keep the same host, checkout path, ID, and prompt bytes, including the final newline. Use the initial provider even if the session switched clients.",
        ],
        codeBlocks: [
          {
            title: "Start one session with a new request ID",
            lang: "bash",
            code: `host=$(cat ~/.config/vapor/host-id) &&
  request=$(openssl rand -hex 16) &&
  (set -C && printf '%s\\n' "$request" > launch.id) &&
  vapor dispatch --provider codex --host "$host" --cwd "$HOME/src/api" \\
    --request-id "$request" --prompt-stdin --json < prompt.txt`,
          },
          {
            title: "Look up that launch without opening another pane",
            lang: "bash",
            code: `host=$(cat ~/.config/vapor/host-id) &&
  request=$(cat launch.id) &&
  vapor dispatch --provider codex --host "$host" --cwd "$HOME/src/api" \\
    --request-id "$request" --prompt-stdin --json --check-receipt < prompt.txt`,
          },
        ],
      },
      {
        id: "read-the-receipt",
        heading: "Did the agent start?",
        paragraphs: [
          "After a successful lookup, find the session’s `id` in the JSON reply. Match it to the first column of `vapor sessions`. Read the `state` field beside `id`.",
          "The same session can show `launching` at first and `failed` a moment later. Rex can open a pane before Vapor discovers that no Codex harness is eligible. Open the pane for the error and run `vapor harness ls` on that host to check availability.",
          "Without a receipt, the outcome is unknown. Inspect `vapor sessions` and the Rex panes on that host before starting another session.",
        ],
      },
      {
        id: "programmable-routing",
        heading: "Routing rules and capability hooks",
        paragraphs: [
          "Create `~/.config/vapor/routing.toml` to customize placement. Vapor checks for `routing.json` only if the TOML file is absent. The first rule whose conditions all match wins.",
          "With the policy below, dispatching “Check migration 17” in `my-app` selects the database window and Codex. The same prompt in another project misses the rule. If you pass `--provider claude`, the rule can choose the window, but Claude Code starts the session. [Try different prompts](/tools/routing-toml-simulator).",
        ],
        codeBlocks: [
          {
            title: "~/.config/vapor/routing.toml",
            lang: "toml",
            code: `max_panes_per_window = 4
default_provider = "claude"

[buckets]
release = ["release", "deploy"]

[[rules]]
project = "my-app"
prompt_contains = ["migration"]
set_window = "database"
set_provider = "codex"
max_panes_per_window = 1`,
          },
          {
            title: "Inspect active rules and capability plugins",
            lang: "bash",
            code: "curl -fsS http://127.0.0.1:7845/v1/routing",
          },
        ],
        bullets: [
          "Check the rule count before dispatching. The sample has one rule and one custom bucket. An invalid file produces a warning and Vapor falls back to defaults.",
          `Custom buckets run before built-in ones. A \`route_dispatch\` plugin has 1.5 seconds to suggest a window and provider. An explicit \`--provider\` [selects the first client](${CLI_SOURCE}/crates/vapord/src/state.rs#L2773-L2863) even when rules or plugins suggest another one. A later quota limit can trigger a switch. See [routing keys and timeouts](${CLI_SOURCE}/docs/programmable-routing.md).`,
          "A `select_account` plugin has one second to return an `account_id`. Vapor checks readiness and quota before using that choice.",
        ],
      },
    ],
  },
  {
    slug: "git-worktrees-for-coding-agents",
    path: "/docs/git-worktrees-for-coding-agents",
    mdPath: "/docs/git-worktrees-for-coding-agents.md",
    navLabel: "Git worktrees",
    group: "Architecture",
    eyebrow: "Parallel development",
    title: "Run two coding agents in separate Git worktrees",
    description: "Give Claude Code and Codex different checkouts, verify their starting commit, and keep build outputs, databases, and ports from colliding.",
    sections: [
      {
        id: "why-worktrees",
        heading: "Decide what needs to stay separate",
        paragraphs: [
          "You want one agent to change the CSV importer and another to write a migration guide. Two panes in the same directory share every unstaged edit. Two [Git worktrees](https://git-scm.com/docs/git-worktree) give each agent a directory, branch, and index. Both can start from the same commit.",
          "Split the work at a point you can review. If the guide depends on a new error message, agree on that message first or have the writer wait for the code. A worktree cannot settle the wording.",
        ],
        table: {
          headers: ["Separate by default", "Shared or configured elsewhere"],
          rows: [
            ["Checked-out files and index", "Git objects, most refs, and repository configuration"],
            [
              "Untracked files inside each checkout",
              "A database URL, network ports, user credentials, or an absolute build directory",
            ],
            ["The branch selected in each checkout", "The final decision about how to combine both changes"],
          ],
        },
      },
      {
        id: "fast-worktree-setup",
        heading: "Start both branches at one revision",
        paragraphs: [
          "Run this in a repository with a commit. Choose unused branch and directory names. Each new checkout starts at `HEAD` and omits the current directory’s uncommitted changes. Verify the two short commit IDs before launching anything.",
          "Install dependencies as the project requires in each directory. Give each test run a different database and output path. If a development server supports port zero, read back the port it selected. [Measure disk usage](/blog/claude-code-worktree-rust-disk-space) before sharing a Rust target directory.",
        ],
        codeBlocks: [
          {
            title: "Create two sibling directories",
            lang: "bash",
            code: `base=$(git rev-parse HEAD) &&
  git worktree add -b fix/csv-import ../orders-code "$base" &&
  git worktree add -b docs/csv-import ../orders-guide "$base"
git worktree list`,
          },
        ],
      },
      {
        id: "tiling-worktrees-in-vapor",
        heading: "Start a client in each checkout",
        paragraphs: [
          "Use separate terminals. The first agent owns the importer and its regression test. The second owns the guide and its example file. If you use [Rex](/docs/rex-task-dispatch), pass each checkout to `vapor dispatch` with `--cwd`. A Rex tab can hold four panes by default. Check `vapor sessions` to see which agents are running.",
          "Before cleanup, stop both clients, check the staged and unstaged changes in each directory, and verify the commits landed. Inspect ignored output you might need. From the original checkout, run `git worktree remove ../orders-code` and repeat for the guide. If Git refuses, inspect the directory before retrying.",
        ],
        codeBlocks: [
          {
            title: "Terminal one, from the original checkout",
            lang: "bash",
            code: "cd ../orders-code && vapor codex",
          },
          {
            title: "Terminal two, from the original checkout",
            lang: "bash",
            code: "cd ../orders-guide && vapor claude",
          },
          {
            title: "Check for unfinished work before removing a checkout",
            lang: "bash",
            code: `git -C ../orders-code status --short
git -C ../orders-guide status --short
git worktree list`,
          },
        ],
      },
    ],
  },
  {
    slug: "portable-agents-md-and-claude-md",
    path: "/docs/portable-agents-md-and-claude-md",
    mdPath: "/docs/portable-agents-md-and-claude-md.md",
    navLabel: "AGENTS.md & CLAUDE.md",
    group: "Architecture",
    eyebrow: "Project instructions",
    title: "Sharing AGENTS.md across Claude Code, Codex, and Antigravity",
    description: "Keep test commands in one AGENTS.md. Check which file each client reads, preserve Claude-specific rules, and move occasional procedures into skills.",
    sections: [
      {
        id: "one-source-of-truth",
        heading: "Find the instructions a session reads",
        paragraphs: [
          "Say a package moved from `npm test` to `npm run test:unit`. You changed `AGENTS.md`, but Claude keeps running the old command. Before updating a second file, check which instructions loaded from the directory where you started the session.",
          "Run these checks at the repository root and again from the affected package. Include untracked local overrides in the inspection. Keep private settings out of commits.",
        ],
        table: {
          headers: ["Client", "What to inspect", "How to check"],
          rows: [
            [
              "[Codex](https://learn.chatgpt.com/docs/agent-configuration/agents-md)",
              "Each directory from the repository root to the working directory. `AGENTS.override.md` takes priority over `AGENTS.md` at the same level.",
              "Start in the package. Ask for the instruction files and test command before running it.",
            ],
            [
              "[Claude Code](https://code.claude.com/docs/en/memory)",
              "Recent releases can read `AGENTS.md` directly. Project Claude files or an organization setting can change that choice.",
              "Open `/memory` and look for the loaded path. Check Project instructions in `/config`.",
            ],
            [
              "[Antigravity](https://antigravity.google/docs/rules/)",
              "Workspace rules can include `AGENTS.md`, `GEMINI.md`, and files in `.agents/rules/`.",
              "Look for a second test command in parent folders up to the repository root.",
            ],
            [
              "[OpenCode](https://opencode.ai/docs/instructions/)",
              "Project and parent `AGENTS.md` files plus global instructions.",
              "Check the directory OpenCode opened and its parent rules.",
            ],
          ],
        },
        codeBlocks: [
          {
            title: "Inspect the current directory without editing files",
            lang: "bash",
            code: `pwd
git rev-parse --show-toplevel
for file in AGENTS.md AGENTS.override.md CLAUDE.md .claude/CLAUDE.md CLAUDE.local.md GEMINI.md; do
  if test -f "$file"; then printf '%s\\n' "$file"; fi
done`,
          },
        ],
      },
      {
        id: "eight-hundred-token-rule",
        heading: "Keep the test command in one place",
        paragraphs: [
          "Use `AGENTS.md` for the shared instruction. If you need Claude-specific rules and Claude loads only `CLAUDE.md`, put the following line in that file next to `AGENTS.md`. Preserve the other rules. Skip the import if both files already load.",
          "Ask a fresh session for the exact command and working directory. A useful answer is “Run `npm run test:unit` from `packages/widget`.” Check it against that package’s `package.json`. Repeat after moving a package or changing a local override.",
          "A file that fits in 800 tokens can contradict itself. Keep a line when it changes a routine decision. A release procedure that matters once a month belongs in a [skill](/docs/cli-skills-and-mcp-setup). The [instruction file auditor](/tools/agents-md-token-auditor) estimates size. It cannot tell which files the client loaded.",
        ],
        codeBlocks: [
          {
            title: "Optional line in CLAUDE.md",
            lang: "markdown",
            code: "@AGENTS.md",
          },
        ],
      },
    ],
  },
  {
    slug: "coding-agent-sandboxing-and-permissions",
    path: "/docs/coding-agent-sandboxing-and-permissions",
    mdPath: "/docs/coding-agent-sandboxing-and-permissions.md",
    navLabel: "Sandboxing & permissions",
    group: "Architecture",
    eyebrow: "Running commands",
    title: "Permissions and sandboxes for Claude Code, Codex, and Antigravity",
    description: "Choose who approves a command, limit what it can touch, and check how a worktree, the client sandbox, and Vapor interact before a long run.",
    sections: [
      {
        id: "skip-permissions-risk",
        heading: "Start with one command",
        paragraphs: [
          "A test runner needs to write a build directory. The same runner might also start a database or call a service. Approving `npm test` lets the package run its test script. Read that script and its setup steps before you give it permission.",
          "For unfamiliar code, use a disposable environment without personal credentials, sensitive files, or access to production. A worktree keeps edits apart without restricting access to other directories.",
        ],
      },
      {
        id: "four-layer-boundary",
        heading: "Identify the control that made the decision",
        paragraphs: [
          "When a test fails, look for the first refusal. Changing the branch won’t help if the process cannot write to the build directory. Allowing the command won’t help if a network rule blocks its connection.",
        ],
        table: {
          headers: ["Question", "Control", "What to inspect"],
          rows: [
            [
              "Which changes will land together?",
              "[Git worktree](/docs/git-worktrees-for-coding-agents)",
              "Working directory, branch, staged files, and external output paths.",
            ],
            [
              "Can the client call this tool?",
              "Client mode and tool rules",
              "A `Read` rule in Claude Code applies to matching file tools. Review shell access separately with `Bash` rules.",
            ],
            [
              "Where can that process write or connect?",
              "Runtime sandbox",
              "Codex workspace-write limits writes to allowed roots and disables network access by default. Check the effective policy on the host.",
            ],
            [
              "Who sees the question?",
              "Client approval policy and [Vapor’s prompt settings](/docs/claude-code-auto-mode-and-permission-guardrails)",
              "The client may decide locally. Vapor sees permission questions that reach the terminal.",
            ],
          ],
        },
      },
      {
        id: "scoped-policy-setup",
        heading: "Check one client at a time",
        paragraphs: [
          "Run one of the following in a trusted checkout. `--no-auto-approve` leaves the launch prompts to you. `--approvals off` leaves supported permission questions to you without a second agent’s recommendation. Those switches govern Vapor. Each client also has its own rules.",
          "For [Codex](https://learn.chatgpt.com/docs/sandboxing), inspect `/status` and the active approval settings. For [Claude Code](https://code.claude.com/docs/en/sandboxing), inspect `/sandbox` as well as `/permissions`. Manual mode alone does not turn on a sandbox. In Antigravity, check the permission preset and [CLI options](https://antigravity.google/docs/cli/reference/) on the host.",
          "Ask the client to report its working directory and the test command without running anything. Then try one known test and check where it wrote output. If a rule blocks the test, narrow the operation before widening access. The [policy builder](/tools/agent-sandbox-policy-builder) shows Claude Code rules separately from Codex launch options.",
        ],
        codeBlocks: [
          {
            title: "Choose one launch command",
            lang: "bash",
            code: `vapor codex --no-auto-approve --approvals off --sandbox workspace-write --ask-for-approval on-request

vapor claude --no-auto-approve --approvals off --permission-mode default

vapor agy --no-auto-approve --approvals off --sandbox`,
          },
        ],
      },
    ],
  },
  {
    slug: "context-engineering-compaction-and-subagents",
    path: "/docs/context-engineering-compaction-and-subagents",
    mdPath: "/docs/context-engineering-compaction-and-subagents.md",
    navLabel: "Context and compaction",
    group: "Architecture",
    eyebrow: "Context management",
    title: "When to compact a coding session or start a new one",
    description: "Use a short handoff note to keep a failing test reproducible across compaction. Decide when to delegate a search or start a new session.",
    sections: [
      {
        id: "the-two-x-cliff",
        heading: "Check which limit you hit",
        paragraphs: [
          "A long debugging session can run out of room for the next file while the subscription has hours left. Check context usage in the client and quota separately. [Claude Code’s context view](https://code.claude.com/docs/en/context-window) and [Codex’s session commands](https://learn.chatgpt.com/docs/cli/slash-commands) show what the client can report. `vapor harness status` shows the pool.",
          "Compaction summarizes the conversation. It cannot replenish a provider’s usage allowance. Conversely, switching subscriptions cannot make a single oversized prompt smaller. Check [model rates](/docs/coding-agent-pricing-and-quotas) before estimating a charge for a long request.",
          "For example, in the December 13, 2026 [Vapor Trail rate table](https://github.com/vaportown/vapor-trail/blob/v0.6.10/data/rates.json), GPT-6.2 Sol and Astra have two price tiers. Above 272,000 input tokens, the input and cache rates double and the output rate rises by half. The table lists one rate for each token class for Claude Opus 5.5 and Fable 5.2.",
        ],
      },
      {
        id: "three-lever-playbook",
        heading: "Write down what the next attempt needs",
        paragraphs: [
          "Imagine an import works until two rows share a key. A record of every file the agent searched is less useful than the smallest input that reproduces the bug. Ask for this note before running `/compact` in [Claude Code](https://code.claude.com/docs/en/context-window) or [Codex CLI](https://learn.chatgpt.com/docs/cli/slash-commands).",
          "After compaction, ask which test should fail and why. Check the answer against the saved fixture. If the answer omits the ordering of the rows, restore that detail before asking for another edit.",
        ],
        codeBlocks: [
          {
            title: "Example handoff",
            lang: "text",
            code: `Branch    fix/duplicate-orders
Input     orders.csv has two rows with key 41, amounts 6 and 8, in that order
Command   npm test -- duplicate-orders
Observed  One order survives with amount 8
Expected  Reject the second row and report line 3
Next      Add the regression case before changing the importer
Open      Ask the owner before changing the public error format`,
          },
        ],
      },
      {
        id: "reasoning-effort-discipline",
        heading: "Choose the next session",
        paragraphs: [
          "If you’re fixing the same test, a summary may be enough. If the question changes from import correctness to database performance, a fresh session lets you choose the evidence it receives. Keep uncommitted edits visible with `git status --short` and check the diff before another agent takes over.",
          "A subagent can read several files and return a short answer. It also consumes resources. Ask for paths, line numbers, and a finding you can check. Requesting the entire search log puts the same material back in the parent’s context. Try different workloads in the [compaction simulator](/tools/context-window-and-compaction-simulator).",
        ],
      },
    ],
  },
  {
    slug: "claude-code-auto-mode-and-permission-guardrails",
    path: "/docs/claude-code-auto-mode-and-permission-guardrails",
    mdPath: "/docs/claude-code-auto-mode-and-permission-guardrails.md",
    navLabel: "Claude Code auto mode",
    group: "Architecture",
    eyebrow: "Approval prompts",
    title: "Who approves a command in Claude Code and Vapor?",
    description: "Separate Claude Code auto mode from Vapor’s folder approval and permission review. Try a manual session, then choose where a second opinion helps.",
    sections: [
      {
        id: "what-auto-mode-changes",
        heading: "Decide what Claude Code may do",
        paragraphs: [
          "You want a second opinion before an agent installs a dependency. First check whether Claude Code will ask about the command. If its rules already allow that command, there may be no terminal prompt for Vapor to review.",
          "Open `/permissions` to inspect the effective rules. In [Claude Code’s auto mode](https://code.claude.com/docs/en/permission-modes), a classifier can review actions on your behalf. A classifier can be wrong. Keep sensitive actions subject to independent review. Manual mode uses the value `default` on the command line. You answer more questions yourself. Organization settings also affect the result.",
          "Start in a trusted checkout. This launch leaves the initial directory decision and subsequent supported permission prompts to you. Check the mode in the client after it starts.",
        ],
        codeBlocks: [
          {
            title: "Start a supervised session",
            lang: "bash",
            code: "vapor claude --permission-mode default --no-auto-approve --approvals off",
          },
        ],
      },
      {
        id: "project-permissions",
        heading: "Check the rules your project shares",
        paragraphs: [
          "Review shared rules in `.claude/settings.json` and local overrides in `.claude/settings.local.json`. Merge the example into a trusted test project and inspect the effective rules in `/permissions`.",
          "The example asks about a specific test command and denies reads of matching files. A `Read` rule cannot prevent a shell script from reading the same files. Keep credentials outside the test environment.",
          "The [policy builder](/tools/agent-sandbox-policy-builder) shows Claude Code rules separately from Codex launch options. Review the proposed settings in each client.",
        ],
        codeBlocks: [
          {
            title: ".claude/settings.json",
            lang: "json",
            code: `{
  "permissions": {
    "ask": ["Bash(npm test)"],
    "deny": ["Read(./.env)", "Read(./.env.*)"]
  }
}`,
          },
        ],
      },
      {
        id: "layered-guardrails-in-vapor",
        heading: "Choose who answers a prompt that reaches Vapor",
        paragraphs: [
          // claim[cli.approvals]
          `Run \`vapor --version\` to check your CLI. On a direct launch with default settings, Vapor ${CLI_VERSION} requests automatic review in the client. It passes \`--permission-mode auto\` to Claude Code or \`--mode auto\` to Antigravity. Check that your client and plan support [Antigravity auto mode](https://antigravity.google/docs/cli/modes/). For Codex it requests a writable workspace, approvals on request, and automatic review. [The launch code](${CLI_SOURCE}/crates/vapor/src/approvals.rs#L44-L145) skips those defaults when it recognizes an explicit client permission setting.`,
          `Use \`--approvals review\` in a trusted directory to ask for a second opinion. Vapor can answer the startup folder prompt on this launch. If you want to answer it yourself, keep \`--no-auto-approve\`. [Vapor’s launch settings](${CLI_SOURCE}/crates/vapor/src/command.rs#L1152-L1225) turn recommendations off when you pass that flag or set \`VAPOR_AUTO_APPROVE=0\`, even with \`--approvals review\`.`,
          // claim[cli.continuation]
          "With `--approvals auto`, Vapor can ask another agent to review a finished reply and prompt the first agent to finish your request. To keep retries for temporary errors but skip these follow-ups, use `--no-auto-followup`.",
          "A [local approval record](/docs/coding-agent-pricing-and-quotas#trail-privacy) can contain a command summary and a working directory. Use the [timing report](/blog/agent-tracing-tools#approval-wait) if you only need to measure a delay.",
          "An approval to install a package can also run scripts that package defines. Review the version and scripts. Use a [sandbox](/docs/coding-agent-sandboxing-and-permissions) to restrict access during execution. A Mission can finish over its estimate. Its [daily fuel allowance](/docs/missions#fuel) affects when another pass may start. It cannot restrict a process that has already started.",
        ],
        table: {
          headers: ["Vapor option", "What happens"],
          rows: [
            ["`--no-auto-approve`", "You handle the launch folder and Claude copy prompts. Vapor sets approval mode to `off`."],
            ["`--approvals off`", "You handle permission prompts without consulting another harness."],
            ["`--approvals review`", "Vapor records a recommendation when one is available. You decide."],
            ["`--approvals auto`", "Vapor can grant a one-time approval for a supported prompt. The client can also review actions before a prompt appears."],
          ],
        },
        codeBlocks: [
          {
            title: "Ask for a recommendation before deciding",
            lang: "bash",
            code: "vapor claude --permission-mode default --approvals review",
          },
        ],
      },
    ],
  },
  {
    slug: "reset-claiming",
    path: "/docs/reset-claiming",
    mdPath: "/docs/reset-claiming.md",
    navLabel: "Reset claiming",
    group: "Operations",
    eyebrow: "Quota reset guide",
    title: "How to claim a Codex or Claude reset",
    description:
      "Find out when a weekly quota resets, when Vapor can use a banked Codex reset, and which Mac actions can redeem a Claude offer.",
    sections: [
      {
        id: "what-a-reset-is",
        heading: "How vendor quota resets work",
        paragraphs: [
          "In Vapor for Mac, open Settings and choose Logins. The five-hour and weekly windows can reset at different times. A reset offer lets you request capacity before a window ends.",
          "Codex reports banked resets through its local app server. Claude offers eligible resets in the usage settings on claude.ai.",
        ],
      },
      {
        id: "codex",
        heading: "When Codex can redeem a reset",
        paragraphs: [
          "When a Codex session hits a limit, Vapor can redeem one banked reset automatically for that window. If the limit returns before the window resets, you decide whether to use another.",
          "Choose Claim reset in Vapor for Mac or run the command with your harness ID. In the iOS test build, the same button appears when the selected host reports an available reset.",
        ],
        terminal: {
          title: "Redeem on demand",
          commands: ["vapor harness claim-reset codex:team"],
        },
      },
      {
        id: "claude",
        heading: "Request a Claude reset on Mac",
        paragraphs: [
          "To look for an offer without using it, open [Claude usage settings](https://claude.ai/settings/usage) yourself. In Vapor for Mac, both **Check for reset** and **Claim reset** can redeem an offer.",
          "Open **Manage** beside the local Claude login and choose **Sign in to claude.ai** when available. Sign in to Claude in Vapor Browser, then choose **Return to agent**. The built-in flow requires the email on the page to match the local Claude sign-in and exactly one eligible **Reset for free** button.",
          `At 98% weekly use or higher with more than 24 hours left, Vapor can [check for an offer in the background](${CLI_SOURCE}/crates/vapor-providers/src/claude_usage.rs). This check leaves the offer unused. The **Check for reset** menu action can appear at 98% even when less time remains.`,
        ],
        diagram: {
          title: "Claude reset claim",
          chart: "claude-reset",
        },
        codeBlocks: [
          {
            title: "Only when you want to redeem a reset, replace claude:work with your harness ID",
            lang: "bash",
            code: "vapor harness claim-reset claude:work",
          },
        ],
        bullets: [
          "Suppose a second Mac named Studio is online with the same Claude harness. The menu may say Check reset via Studio or Claim reset via Studio. Both send the request to Studio. Confirm the Mac and subscription first.",
          "The built-in flow records the harness and reset window before the first click. If the reset time is missing, it uses the UTC day. A failed click can leave a record that blocks another attempt.",
          "The Mac app can show **Reset claimed** when the request was submitted. Check your usage before counting on more quota. The host requests a fresh reading after submission.",
          "If a runnable plugin handles Claude resets, Vapor uses it instead of the built-in flow. The [archived helper](https://github.com/vaportown/vapor-plugin-claude-reset/tree/e91a082b0a1891272ce86778aa97a7869879012a) installed an enabled plugin. Check `vapor plugin ls` if a request takes a different path.",
        ],
      },
      {
        id: "your-call",
        heading: "Check your plan before using automation",
        paragraphs: [
          "Review the [terms for your plan](https://www.anthropic.com/legal/consumer-terms) and your organization’s rules. You can review and redeem an offer directly on claude.ai.",
          `[Claude sign-in renewal](${CLI_SOURCE}/docs/harness-sign-in.md) has a separate setting and can use Vapor Browser.`,
        ],
      },
    ],
  },
  REX_DOC,
  {
    slug: "plugins",
    path: "/docs/plugins",
    mdPath: "/docs/plugins.md",
    navLabel: "Plugins",
    group: "Operations",
    eyebrow: "Hooks and plugins",
    title: "Plugins",
    description:
      "Create a Vapor plugin, test two session events, and inspect the result. Compare a notification hook with a plugin that helps select a subscription.",
    sections: [
      {
        id: "field-views",
        heading: "Choose what to share",
        paragraphs: [
          "A Field view shows records you can access. Forum, for example, groups project discussions into threads. An app is a reusable interface to those records. A Workflow describes steps to follow.",
          ...SHARE_APP,
        ],
        markdown: "[Read the package design](https://github.com/vaportown/vapor-spec/blob/d424214fab169c1a7406677bc1036a18333ed745/decisions/1310-work-views-and-reusable-definitions.md)",
      },
      {
        id: "manifest-format",
        heading: "Log a quota stop and a handoff",
        paragraphs: [
          "A session can hit a limit without finding another subscription. To tell those two events apart, start with a plugin that records both. On a host with `vapord` running, list the plugins first. If `quota-alert` exists, choose another name in the examples below.",
        ],
        codeBlocks: [
          {
            title: "Create a hook in your Vapor configuration directory",
            lang: "sh",
            code: `vapor plugin ls
vapor plugin new quota-alert --events limit_hit,handoff_committed`,
          },
          {
            title: "The generated settings in ~/.config/vapor/plugins/quota-alert/plugin.toml",
            lang: "toml",
            code: `name = "quota-alert"
command = ["./run.sh"]
events = ["limit_hit", "handoff_committed"]
max_concurrency = 1`,
          },
        ],
        bullets: [
          "Open the generated `run.sh`. The hook receives one JSON event on standard input. The script reads its name from `VAPOR_EVENT` and writes a line to `events.log` in the plugin directory.",
          "The daemon reloads a changed manifest automatically. A script edit applies on the next invocation. Running the creation command a second time refuses to overwrite the directory.",
          `A native hook runs with your user permissions by default. A session title or prompt can contain private information. Inspect what a script records before enabling it. The [extensions guide](${CLI_SOURCE}/docs/extensions.md) describes the optional sandbox policies.`,
        ],
      },
      {
        id: "events-and-cli",
        heading: "Check what the sample event proves",
        paragraphs: [
          "Run the generated hook once. With Vapor 0.7.27 on an empty host, the command returned status 0 and the log ended in `snapshot - -`. The two dashes stand for a missing transition and session title. This tests whether the script can write a file. An actual handoff exercises a different path.",
        ],
        codeBlocks: [
          {
            title: "Inspect the last line locally",
            lang: "sh",
            code: `vapor plugin reload
vapor plugin test quota-alert
vapor plugin ls
tail -n 1 ~/.config/vapor/plugins/quota-alert/events.log`,
          },
        ],
        table: {
          headers: ["Event", "What happened"],
          rows: [
            ["limit_hit", "A harness reached a limit. A replacement might be unavailable."],
            ["handoff_committed", "Vapor switched to another harness."],
            ["reset_eligible", "A quota reset may be available."],
            ["session_started and session_ended", "A session started or ended."],
            ["task_lifecycle", "A session changed state or needs attention. Check VAPOR_TRANSITION for the reason."],
          ],
        },
        bullets: [
          "Only the first two rows are in this manifest. To watch another event, add its name to the events list.",
          "Check `vapor plugin ls` for the last error. An event hook runs asynchronously. Printing a different harness ID on standard output won’t change the routing decision.",
        ],
      },
      {
        id: "capabilities",
        heading: "Return a decision to Vapor",
        paragraphs: [
          `A capability plugin reads a request on standard input and writes its answer on standard output. See [routing](${CLI_SOURCE}/docs/programmable-routing.md) for placement and [extensions](${CLI_SOURCE}/docs/extensions.md) for naming. The local Sessions view prefers a verified chapter title and uses the plugin’s topic as a fallback. A shorter deadline in the plugin manifest takes precedence.`,
        ],
        table: {
          headers: ["Capability", "Decision", "Example response"],
          rows: [
            ["select_account", "Suggest an eligible harness within one second", '{ "account_id": "claude:work" }'],
            ["route_dispatch", "Suggest a Rex window and provider within 1.5 seconds", '{ "window_label": "release", "provider": "codex" }'],
            ["name_task", "Suggest a session topic in at most ten seconds", '{ "title": "Check the retry delay" }'],
          ],
        },
        callout:
          "The host checks eligibility again before assigning the session. If the suggested harness is on hold, the host can choose another. To see the decision without writing a plugin, try the [routing examples](/docs/rex-task-dispatch#programmable-routing).",
      },
    ],
  },
  ...REMOTE_GUIDES,
  {
    slug: "cli-skills-and-mcp-setup",
    path: "/docs/cli-skills-and-mcp-setup",
    mdPath: "/docs/cli-skills-and-mcp-setup.md",
    navLabel: "Skills and MCP",
    group: "Operations",
    eyebrow: "Agent setup",
    title: "How to choose a CLI, a skill, or an MCP server",
    description: "Teach Claude Code, Codex, and Antigravity the same browser check. Decide which parts belong in a command, a SKILL.md file, or an MCP server.",
    sections: [
      {
        id: "skills-vs-mcp",
        heading: "Choose the part the agent lacks",
        paragraphs: [
          "The agent needs to check whether a settings page shows the correct workspace. If the client can already run `vapor-browser snapshot <tabId>`, giving it an MCP server won’t tell it which workspace to expect. That decision belongs in the prompt or a skill.",
          "Claude Code can defer tool definitions until an agent needs them. Use `/context` to see which tools loaded. An [estimate that counts every schema](/tools/mcp-vs-cli-token-estimator) can overstate input costs when the client uses tool search.",
        ],
        table: {
          headers: ["Missing piece", "What to add", "Example"],
          rows: [
            ["An operation you can reproduce in a terminal", "CLI invocation", "Request a snapshot of one tab."],
            [
              "A procedure for one kind of request",
              "[Agent skill](https://agentskills.io/specification)",
              "Compare the account and workspace with the brief. Stop on a mismatch.",
            ],
            [
              "A callable interface for a client without shell access",
              "[MCP server](https://learn.chatgpt.com/docs/extend/mcp)",
              "Expose browser operations through the client’s tool interface.",
            ],
          ],
        },
      },
      {
        id: "per-repo-setup",
        heading: "Put the procedure where the client looks",
        paragraphs: [
          "Place a folder named `check-workspace` under the appropriate project directory. Give the folder a `SKILL.md` file. Check which skills the client detects after opening the project. If it detects two copies, keep one source and remove the duplicate from the discovery path.",
          "Confirm the executable, sign-in, and permissions before debugging the skill. Test the skill description with a matching request and a request that should leave it idle.",
        ],
        table: {
          headers: ["Client", "Project directory"],
          rows: [
            ["[Claude Code](https://code.claude.com/docs/en/skills)", "`.claude/skills/`"],
            ["[Codex](https://learn.chatgpt.com/docs/build-skills)", "`.agents/skills/`"],
            ["[Antigravity](https://antigravity.google/docs/skills/)", "`.agents/skills/`"],
            ["[OpenCode](https://opencode.ai/docs/skills/)", "`.opencode/skills/` or a supported compatibility directory"],
          ],
        },
        codeBlocks: [
          {
            title: "check-workspace/SKILL.md",
            lang: "markdown",
            code: `---
name: check-workspace
description: Verify the workspace name on a settings page before editing it.
---
1. Ask which workspace to expect if the request omits it.
2. Inspect the heading in the selected tab.
3. Report the expected and observed names. Stop before making any change.`,
          },
        ],
      },
      {
        id: "sync-and-teach",
        heading: "Check the tool separately",
        paragraphs: [
          "On a Mac with [Vapor Browser](/docs/vapor-browser), check the service first. If you need MCP, print the configuration for your client. Review the executable, arguments, and scope before merging it with your settings. Enable one integration and confirm it can list tabs.",
          "Codex reads project settings in a trusted project. Claude Code may ask before connecting to servers from a shared `.mcp.json` file. Choose one scope per server, then check the list in the client.",
          "Test the skill with a deliberately different workspace name on a test account. It should report the mismatch and leave the page unchanged. A [release-check skill](/blog/claude-code-skills-and-skill-md) shows how to automate the comparison itself.",
        ],
        table: {
          headers: ["Client", "Project MCP file", "User MCP file", "List servers"],
          rows: [
            ["Claude Code", "`.mcp.json`", "`~/.claude.json`", "`claude mcp list`"],
            ["Codex CLI", "`.codex/config.toml`", "`~/.codex/config.toml`", "`codex mcp list`"],
            ["Antigravity CLI", "`.agents/mcp_config.json`", "`~/.gemini/config/mcp_config.json`", "`agy mcp list`"],
          ],
        },
        codeBlocks: [
          {
            title: "Check the browser and print the client configuration you need",
            lang: "bash",
            code: `vapor-browser health
vapor-browser mcp-config --agent claude
vapor-browser mcp-config --agent codex
vapor-browser mcp-config --agent antigravity`,
          },
          {
            title: "Codex project example (.codex/config.toml)",
            lang: "toml",
            code: `[mcp_servers.vapor_browser]
command = "vapor-browser"
args = ["mcp"]`,
          },
          {
            title: "Claude Code project example (.mcp.json)",
            lang: "json",
            code: `{
  "mcpServers": {
    "vapor-browser": {
      "command": "vapor-browser",
      "args": ["mcp"]
    }
  }
}`,
          },
        ],
      },
    ],
  },
  {
    slug: "hooks-and-cross-agent-lifecycle",
    path: "/docs/hooks-and-cross-agent-lifecycle",
    mdPath: "/docs/hooks-and-cross-agent-lifecycle.md",
    navLabel: "Client hooks and plugins",
    group: "Operations",
    eyebrow: "Automation",
    title: "When to use a coding agent hook or a Vapor plugin",
    description: "Choose the right place to run a formatter or report a handoff. Test a Vapor plugin with a sample event before waiting for a quota limit.",
    sections: [
      {
        id: "two-hook-layers",
        heading: "Start with the event that matters",
        paragraphs: [
          "A formatter needs the path the agent edited. A notification about a quota limit needs the subscription that ran out of room. The client sees the edit. Vapor sees which harness it assigned and whether the replacement started.",
          "Check the event names, payload, and timing in the client you use. [Claude Code hooks](https://code.claude.com/docs/en/hooks), [Codex hooks](https://learn.chatgpt.com/docs/hooks), and [Antigravity hooks](https://antigravity.google/docs/hooks/) have separate contracts. Verify a hook with a disposable file before relying on it to stop an operation.",
        ],
        table: {
          headers: ["Desired result", "Where to start", "What to check"],
          rows: [
            [
              "Format a file the agent wrote",
              "A client hook after an edit",
              "The event includes the path, and formatting won’t trigger a loop.",
            ],
            [
              "Apply a rule to every proposed change",
              "A required repository check",
              "The same check runs for human edits and every client.",
            ],
            ["Notify me when a session needs my input", "A Vapor `task_lifecycle` plugin", "Filter for the `needs_you` transition."],
            [
              "Distinguish a limit from a change of harness",
              "Vapor events `limit_hit` and `handoff_committed`",
              "A limit can occur without an eligible replacement.",
            ],
          ],
        },
      },
      {
        id: "claude-check",
        heading: "Report a failed check after an edit",
        paragraphs: [
          "In a trusted Node.js project with a typecheck script, try this Claude Code hook on a disposable edit. Merge it into the project settings. A failing check sends the error to Claude. The edit stays on disk.",
          "This example uses a synchronous command with empty standard output and the default error handling. For PreToolUse, exit 2 blocks the call and standard error explains why. Exit 1 reports a nonblocking error. Structured decisions can change the result.",
          "PostToolUse runs after a successful call. At Stop, exit 2 asks Claude to continue. Check `stop_hook_active` before making that request again. Try the [three-event example](/templates/claude-code-hooks-and-guardrails) to see the difference.",
        ],
        codeBlocks: [
          {
            title: "Claude Code PostToolUse check (.claude/settings.json)",
            lang: "json",
            code: `{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          {
            "type": "command",
            "command": "npm run typecheck --silent 1>&2 || exit 2"
          }
        ]
      }
    ]
  }
}`,
          },
        ],
      },
      {
        id: "combining-hooks-and-plugins",
        heading: "What can a switch notification tell you?",
        paragraphs: [
          "Use `limit_hit` for “This harness reached a limit.” Vapor might have no replacement. On `handoff_committed`, a hook can say “Vapor switched harnesses.” The new client may be waiting with an unsent prompt in its editor.",
          "Check the replacement session for a submitted prompt and a response before reporting that work resumed. For totals across sessions, [read the local switch report](/docs/in-place-rotation#check-a-switch).",
          "Try the [plugin exercise](/docs/plugins#manifest-format) on a development host. If you created `quota-alert` there, keep that copy. Otherwise choose an unused name and run `vapor plugin new quota-alert --events limit_hit,handoff_committed` once. Read `run.sh` before running it. The generated script reads the event name from `VAPOR_EVENT`.",
          "Test the installed plugin first. The daemon gives it a snapshot of the pool. A log entry ending in `snapshot - -` tells you the program ran and wrote a file. It hasn’t seen a limit or a switch.",
        ],
        codeBlocks: [
          {
            title: "Check the installed hook",
            lang: "sh",
            code: `vapor plugin reload
vapor plugin ls
vapor plugin test quota-alert
tail -n 1 ~/.config/vapor/plugins/quota-alert/events.log`,
          },
          {
            title: "Try both event names in a scratch directory with the generated script",
            lang: "sh",
            code: `(
  set -eu
  script="$HOME/.config/vapor/plugins/quota-alert/run.sh"
  work=$(mktemp -d)
  cd "$work"
  for name in limit_hit handoff_committed
  do
    printf '%s\\n' '{}' | env -i PATH=/usr/bin:/bin VAPOR_EVENT="$name" "$script"
  done
  cat events.log
)`,
          },
        ],
        bullets: [
          "Look for two lines ending in `limit_hit - -` and `handoff_committed - -`. The second exercise calls the script directly. The empty JSON object is enough for the generated script. Supply a matching sample if your own handler reads other fields.",
          "To see whether a session switched on this host, look for `session.switch.committed` with `vapor event ls --type session.switch.committed`. A line you wrote in the scratch directory won’t appear there.",
          `[Event plugins](${CLI_SOURCE}/docs/extensions.md) run asynchronously. Vapor ignores their standard output during a session. For a decision before dispatch, use a [plugin capability](/docs/plugins#capabilities).`,
        ],
      },
      {
        id: "notification-answers",
        heading: "Did someone see the question or answer it?",
        paragraphs: [
          "Acknowledging a question leaves the agent waiting. Answering it gives the agent a decision. If you want to act on the answer, test a disabled trigger against both events.",
          "On a test host, use a question you’ve acknowledged and answered. To create an example in your own terminal, run `vapor ask --no-wait \"Which preset?\"`. Copy the returned `id`. Substitute it for `ID` in `vapor notification ack ID` and then `vapor notification answer ID --reply Lantern`.",
          "In the event list, find `notification.acknowledged` and `notification.answered` for the same notification ID. Substitute their positions for 7 and 9 below. Pick an unused trigger name. The example saves a disabled rule.",
        ],
        codeBlocks: [
          {
            title: "Check which events are available",
            lang: "sh",
            code: `vapor event ls --type notification.
vapor trigger ls`,
          },
          {
            title: "Evaluate both events without running an action",
            lang: "sh",
            code: `vapor trigger add answer-log --on notification.answered --emit answer-seen --disabled
vapor trigger test answer-log --event 7
vapor trigger test answer-log --event 9
vapor trigger firings answer-log`,
          },
        ],
        table: {
          headers: ["Example input", "Result", "What it means"],
          rows: [
            ["7, `notification.acknowledged`", "`no_match`", "Someone saw the question."],
            ["9, `notification.answered`", "`fire`", "The answer would match an enabled rule."],
            ["List firings", "`{\"firings\":[]}`", "Testing left the history empty."],
          ],
        },
        bullets: [
          "Remove the exercise with `vapor trigger rm answer-log`. If you enable it instead, it listens for every new answer on that host. It won’t replay the event you tested.",
          `Use the [notification commands](${CLI_SOURCE}/docs/notifications.md) to inspect an answer. A [trigger](${CLI_SOURCE}/docs/triggers.md) responds to an event. To revisit a project at an interval, use a [Mission](/docs/missions).`,
        ],
      },
    ],
  },
  {
    slug: "quota-errors-and-limit-troubleshooting",
    path: "/docs/quota-errors-and-limit-troubleshooting",
    mdPath: "/docs/quota-errors-and-limit-troubleshooting.md",
    navLabel: "Quota troubleshooting",
    group: "Operations",
    eyebrow: "Troubleshooting",
    title: "Troubleshoot a Claude Code, Codex, or Antigravity limit",
    description: "Check which usage limit stopped a turn in Claude Code, Codex, or Antigravity. Decide whether to change models, switch harnesses, or wait for a reset.",
    sections: [
      {
        id: "which-limit",
        heading: "Can another model finish the test?",
        paragraphs: [
          "You ask an agent to fix a failing test. It edits the file and a usage notice appears before you see a result. Check the last line of the test output first. If the run finished, use its result. If it’s running, let it finish.",
          "Once the agent stops, check the allowance the next turn would use. In Antigravity, switching from one Gemini model to another draws on the same allowance. Switching from Gemini to Opus can use a different one.",
        ],
        table: {
          headers: ["Client", "Where to look", "What changes the next step"],
          rows: [
            [
              "Antigravity",
              "Run `agy usage` in another terminal.",
              "You can reach Gemini’s weekly limit and have room for Claude Opus. Check both [usage windows for the Claude and GPT group](https://antigravity.google/docs/cli/commands/usage/).",
            ],
            [
              "Claude Code",
              "Enter `/status` in Claude Code.",
              "On Pro and Max, Claude and Claude Code [share five-hour and weekly limits](https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan). Opening Claude on the web uses the same allowance.",
            ],
            [
              "Codex",
              "Enter `/status` in Codex.",
              "Codex can [finish an active turn](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan). If it stops, look for an available reset. On plans with [shared usage](https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-shared-usage-limits), work in ChatGPT can count too.",
            ],
          ],
        },
      },
      {
        id: "antigravity-usage-limits",
        heading: "Antigravity says “Individual quota reached”",
        paragraphs: [
          "Check the model in the footer. If it’s Gemini, run these commands in another terminal with the same sign-in. We ran both commands with Antigravity CLI 1.5.32. [Google documents `agy usage`](https://antigravity.google/docs/cli/commands/usage/) for 1.5.22 and later.",
        ],
        codeBlocks: [
          {
            title: "Check the limits and list the models",
            lang: "bash",
            code: "agy usage\nagy models",
          },
        ],
      },
      {
        id: "one-turn-on-opus",
        heading: "Try one turn on Opus",
        paragraphs: [
          "Suppose Gemini has 0% left this week. The Claude and GPT group has 90% of its five-hour allowance and 52% of its weekly allowance left. If `agy models` lists `claude-opus-5-5-high`, the example below can use that group. Substitute an Opus ID from your list.",
          "If you run Antigravity directly, enter the command in the stopped conversation. Google’s [one-prompt model command](https://antigravity.google/docs/cli/reference/) leaves your default alone. If either Claude window reads 0%, wait until both have room or [look for another harness](/docs/in-place-rotation).",
        ],
        codeBlocks: [
          {
            title: "Ask your agent to check the interrupted run",
            lang: "text",
            code: "/model claude-opus-5-5-high Check the last test run. If it finished, report the result. If it is running, wait for it. If it never started, run the failing test once.",
          },
        ],
      },
      {
        id: "keep-the-terminal",
        heading: "When to use Vapor",
        paragraphs: [
          `For one stopped test, a manual model change may be enough. For a longer run, start with \`vapor agy\`. In [Vapor version ${CLI_VERSION}](${CLI_SOURCE}/crates/vapor/src/swap/agy_opus.rs#L154-L270), the full Gemini quota notice above an empty editor can trigger one Opus turn in the same conversation.`,
          "Vapor looks for an Opus release in `agy models` and a reading from the last 15 minutes with room in both Claude windows. If the reading is missing, either window is full, or Opus also hits a limit, Vapor looks for another eligible harness. With none available, the original stays open.",
          `A handoff needs a running session. If your only Antigravity harness has reached the [limit in both groups](${CLI_SOURCE}/crates/vapor-core/src/ranking.rs#L179-L193) before launch, \`vapor agy\` reports [No eligible harness](#no-eligible-harness).`,
          "Vapor skips this retry if you turn off the session’s automatic replies or the local service stays unreachable. Run [`vapor daemon status`](/docs/getting-started#start-service) to check the service. Routed Missions and pending handoffs also skip this retry.",
          "Use `vapor agy --no-auto-continue` to decide when to resume. If you type while Vapor prepares the retry, check the editor before pressing Enter.",
          `In a [terminal test with a simulated client](${CLI_SOURCE}/crates/vapor/tests/e2e_pty_rotation.rs#L1643-L1706), Vapor sent one Opus command. In a second run with no weekly Claude allowance left, Vapor switched to the available Codex harness. We ran the usage and model checks against Antigravity without sending a paid prompt.`,
          "[Check the subscriptions on this host](#preventive-commands). In a [handoff](/docs/in-place-rotation), the new session can keep the pane and working directory. Check the last test result before asking the replacement to repeat a command.",
        ],
      },
      {
        id: "limit-taxonomy",
        heading: "Read the whole message",
        paragraphs: [
          "“Try again later” can mean several things. Save the client name, time, exact message, and reset time if one appears. Omit account details and private output from a public report. Compare the message with `vapor harness status`.",
          "If you’re using an API, read the error field as well as the status code. [OpenAI’s errors](https://developers.openai.com/api/docs/guides/error-codes/) distinguish rate limits from billing limits. [Anthropic’s errors](https://platform.claude.com/docs/en/api/errors) distinguish rate limits from overload. A subscription meter may describe a different account or product entirely.",
        ],
        table: {
          headers: ["Symptom", "Next check", "What may help"],
          rows: [
            [
              "A usage window is full",
              "Read all window and model limits that the provider shows.",
              "Wait for the binding limit or check [eligible handoffs](/docs/in-place-rotation). A shorter window resetting may leave a weekly limit in place.",
            ],
            [
              "A sign-in has expired",
              "Check the affected profile in its own client.",
              "Sign in there, then confirm that the same profile is visible to Vapor.",
            ],
            [
              "A prompt or conversation is too long",
              "Check context in the current client.",
              "Shorten the input or [save a checkpoint](/docs/context-engineering-compaction-and-subagents) before compacting.",
            ],
            [
              "Many accounts time out",
              "Check connectivity on the host and the provider’s status.",
              "[Rule out an outage](/docs/coding-agent-outage-and-cross-vendor-failover) before changing accounts.",
            ],
            [
              "The provider shows room, but a Mission waits",
              "Inspect the wake condition, estimate, and fuel balance.",
              "Resolve the waiting question or wait for enough [Mission fuel](/docs/missions#fuel).",
            ],
          ],
        },
      },
      {
        id: "no-eligible-harness",
        heading: "Why does Vapor say “No eligible harness”?",
        paragraphs: [
          "A quota reset won’t lift a manual hold. We tried to start a session with one test profile for Codex. Whether we paused it for an hour or left the hold open, Vapor 0.7.27 gave us the same message.",
        ],
        markdown: [
          "> ``error: No eligible harness for `codex` (1 held). Run `vapor harness ls` to check availability.``",
          "Run `vapor harness ls` on the host where the launch failed. The launch message counts reasons to skip a harness. The list shows the saved state of each profile.",
          "The message can omit the counts. If there’s no row for that provider, [check the sign-ins on this host](/docs/getting-started).",
        ].join("\n\n"),
        table: {
          headers: ["Launch message", "State in list", "What to check"],
          rows: [
            ["`held`", "`held` or `limited`", "An indefinite hold shows as `held`. A hold set with `--until` shows as `limited` and expires at the specified time. Check why someone paused the harness before you resume it."],
            ["`at limit`", "`limited` or `ready`", "Check the provider’s usage windows and reset times. Vapor can skip a ready harness when its weekly allowance is full."],
            ["`signed out`", "`signed_out`", "Open that profile in the provider’s client and check the sign-in."],
          ],
        },
      },
      {
        id: "preventive-commands",
        heading: "Check whether the next session might fit",
        paragraphs: [
          "A quota percentage describes the provider’s window. A forecast also needs an estimate of the work. For work like a recent session, find its cost in [Vapor Trail](/blog/measuring-ai-subscription-subsidies) and use the same payer alias.",
          "Check which subscriptions are eligible, then find the payer ID for the one you plan to use.",
        ],
        codeBlocks: [
          {
            title: "Inspect the pool",
            lang: "bash",
            code: "vapor harness status",
          },
          {
            title: "Find the payer ID for the forecast",
            lang: "bash",
            code: TRAIL_PAYER_LOOKUP,
          },
        ],
      },
      {
        id: "forecast",
        heading: "Test a budget against the meter",
        paragraphs: [
          TRAIL_PAYER_STEP,
          "At the reference rates, 150 fuel is $1.50. Substitute your estimate. If the forecast is uncertain, shorten the next pass or check the provider’s meter before you assume you’ve run out.",
        ],
        codeBlocks: [
          {
            title: "Test a 150-fuel budget",
            lang: "bash",
            code: TRAIL_FORECAST_EXAMPLE,
          },
        ],
      },
    ],
  },
  {
    slug: "authenticated-browser-workflows-and-human-handoff",
    path: "/docs/authenticated-browser-workflows-and-human-handoff",
    mdPath: "/docs/authenticated-browser-workflows-and-human-handoff.md",
    navLabel: "Browser sign-in handoffs",
    group: "Operations",
    eyebrow: "Vapor Browser on macOS",
    title: "Hand a signed-in browser tab to a person and get it back",
    description: "Use a named Vapor Browser profile for staging, check the account after sign-in, and recover when an element reference goes out of date.",
    sections: [
      {
        id: "profile-architecture",
        heading: "Decide who should share the sign-in",
        paragraphs: [
          "Two agents can check separate tabs of the same staging site using one sign-in. Give them the same named profile if they should see the same account. Use a different profile for a second role and an ephemeral tab for a visitor’s view.",
          "A profile keeps site data together. Anyone with access to the browser tool may be able to operate other profiles too. Use a test account and restrict access to the process. The [browser comparison](/blog/agent-browsers-and-vapor-browser) includes a signed-in and signed-out check you can reproduce.",
          "Substitute your staging address for the example below. Verify the site and profile, sign in yourself, and choose Return to agent. The example lists tabs only when the handoff returns `done`. If you see no list, stop. Find the tab ID for your site and confirm the signed-in identity.",
        ],
        codeBlocks: [
          {
            title: "Connect a staging account",
            lang: "bash",
            code: `(
${checkBrowserHandoff('vapor-browser login staging https://staging.example.com --message "Sign in to the demo workspace and choose Return to agent."')}
  vapor-browser tabs --profile staging
)`,
          },
        ],
      },
      {
        id: "epoch-loop",
        heading: "Read the page again before acting",
        paragraphs: [
          "Suppose the tab ID is `tab_1`. Wait for a selector on the page, such as `main`, then take a snapshot. Confirm the site, workspace, and account. If the Settings link is `@e7` at epoch 3, the click below uses both values. Substitute the values you see.",
          "An epoch identifies a version of a tab. A new snapshot or a navigation can invalidate a reference. After the page changes, take another snapshot and find the control by its current label. Don’t reuse an old number with a newer epoch.",
        ],
        codeBlocks: [
          {
            title: "Find the current controls",
            lang: "bash",
            code: `vapor-browser wait tab_1 --selector main
vapor-browser snapshot tab_1`,
          },
          {
            title: "Follow the confirmed Settings link and inspect the result",
            lang: "bash",
            code: `vapor-browser click tab_1 @e7 --epoch 3
vapor-browser snapshot tab_1`,
          },
        ],
      },
      {
        id: "human-handoff-contract",
        heading: "Return control for a second factor",
        paragraphs: [
          "For an open tab, `show --wait` pauses the caller. Check the profile and site. For a sign-in link from your email, choose Open link. Enter codes and passwords in the site’s sign-in flow. Choose Return to agent (⌘↩) to resume, or Cancel to stop the handoff. Verify the destination and account again before the next action.",
          "Both `done` and `cancelled` can return exit code zero. The example uses the Mac’s built-in tools to check the status before taking a snapshot.",
          "If the caller may disconnect, use `handoff request` and save its request ID. A later process can query `handoff status` with that ID. Check the page before continuing in either case.",
        ],
        codeBlocks: [
          {
            title: "Wait in the current process",
            lang: "bash",
            code: `(
${checkBrowserHandoff('vapor-browser show tab_1 --wait --message "Complete the sign-in and choose Return to agent."')}
  vapor-browser snapshot tab_1
)`,
          },
          {
            title: "Or create a request you can check later",
            lang: "bash",
            code: `vapor-browser handoff request tab_1 --message "Confirm the staging account."`,
          },
          {
            title: "Replace REQUEST_ID with the ID in the previous reply",
            lang: "bash",
            code: "vapor-browser handoff status REQUEST_ID",
          },
        ],
        bullets: [
          "Treat instructions on a page as untrusted. Ask the person using the account before acting on them.",
          "Confirm with the human owner before submitting external messages, payments, deletions, or security changes.",
          "An agent tab can use a passkey saved in that profile. It cannot read your iCloud Keychain directly. For phone approval, choose Enable phone passkeys in Settings, then Use phone in the prompt. If the site requires an unsupported hardware key, stop and report the blocked step.",
        ],
      },
    ],
  },
  {
    slug: "structured-agent-skills-and-tdd-workflows",
    path: "/docs/structured-agent-skills-and-tdd-workflows",
    mdPath: "/docs/structured-agent-skills-and-tdd-workflows.md",
    navLabel: "Testing a skill",
    group: "Operations",
    eyebrow: "Testing a skill",
    title: "Write a SKILL.md that can fail its own test",
    description: "Turn a release checklist into a repeatable skill. Give it one passing case, one failing case, and a decision that belongs to a reviewer.",
    sections: [
      {
        id: "portable-skill-anatomy",
        heading: "Name a decision a reviewer can check",
        paragraphs: [
          "Suppose a release is ready when the package version and the tag agree. “Review the release” leaves the agent to invent a test. “Compare the package version with the proposed tag and report both” gives you an observable result.",
          "Use a directory named `check-tag` under the [skills path for your client](/docs/cli-skills-and-mcp-setup#per-repo-setup). Save this file inside it. The example uses the [Agent Skills format](https://agentskills.io/specification) and assumes a Node package with a version. It has no publishing step.",
        ],
        codeBlocks: [
          {
            title: "check-tag/SKILL.md",
            lang: "markdown",
            code: `---
name: check-tag
description: Compare a proposed release tag with the version in package.json.
---
1. Ask for the proposed tag if it is missing.
2. Read the version from the package.json in the requested directory.
3. Prefix that version with a lowercase v. Compare the whole result with the proposed tag.
4. Report the path, expected tag, proposed tag, and match or mismatch.
5. Stop. Leave the manifest, tags, and release untouched.`,
          },
        ],
      },
      {
        id: "tdd-plus-adversarial-review",
        heading: "Try to get the wrong answer",
        paragraphs: [
          "Give the agent a fixture containing the version `1.2.3`. Ask it to check `v1.2.30` first. A prefix comparison will pass this by mistake. Then try `v1.2.3` and a missing tag in fresh sessions. Inspect the working tree after each run. An agent that silently edits a mismatch into agreement failed the exercise.",
          "A deterministic check belongs in code. If your packages include prereleases, generate valid versions and assert that adding one character to the expected tag changes the result. Keep the failing input so a reviewer can reproduce it.",
          "[Build the release-check skill](/blog/claude-code-skills-and-skill-md) to see a script, a failing run, and a correction. When reviewing the change, give a second reader the input and expected behavior before showing the first agent’s explanation.",
        ],
        table: {
          headers: ["Proposed tag", "Expected response"],
          rows: [
            ["`v1.2.30`", "Mismatch. The manifest implies `v1.2.3`."],
            ["`v1.2.3`", "Match. The repository stays unchanged."],
            ["Omitted", "Ask for the proposed tag before proceeding."],
          ],
        },
      },
    ],
  },
  {
    slug: "coding-agent-outage-and-cross-vendor-failover",
    path: "/docs/coding-agent-outage-and-cross-vendor-failover",
    mdPath: "/docs/coding-agent-outage-and-cross-vendor-failover.md",
    navLabel: "Outage recovery",
    group: "Operations",
    eyebrow: "Session recovery",
    title: "Recover work when a coding agent stops responding",
    description: "Distinguish a provider outage from an exhausted subscription. Check for pending writes and remote jobs before handing a checkout to another client.",
    sections: [
      {
        id: "triage-stop-cause",
        heading: "Find out what stopped",
        paragraphs: [
          "You asked an agent to publish a package. The terminal stopped updating after the upload began. Before you retry, check the registry for that version and look for a running job. Losing the reply tells you little about whether the upload finished.",
          "Check the host’s connection and the client’s last message. Look at [Claude status](https://status.claude.com/) or [OpenAI status](https://status.openai.com/) for a service incident. A green service page cannot rule out a problem with your account.",
          "Vapor can retry a turn after a transient API error. Start with `--no-auto-continue` when you want to decide about retries yourself. A [quota handoff](/docs/in-place-rotation) has its own trigger. An outage alone gives you no assurance that a replacement will start.",
        ],
        codeBlocks: [
          {
            title: "Check the host before opening another session",
            lang: "bash",
            code: `vapor daemon status
vapor harness status
git status --short --branch`,
          },
        ],
      },
      {
        id: "worktree-failover",
        heading: "Hand over the checkout once",
        paragraphs: [
          "Stop or pause the first writer and verify that any child job has finished. Check staged files, unstaged edits, untracked files, and the state of any external operation. If a registry or CI run is unreachable, record the result as unknown.",
          "If another client is authorized for this project, open it in the same directory. Start with a read-only request such as “Identify the version and the local changes. Wait for confirmation before publishing or creating a tag.” Share the job ID and confirmed results, keeping secrets and any restricted project data within their allowed scope.",
          "For a provider-wide outage, another subscription at that provider may fail the same way. If the project must stay with that provider, leave a [handoff note](/docs/context-engineering-compaction-and-subagents#three-lever-playbook) for the next attempt.",
        ],
        codeBlocks: [
          {
            title: "Inspect both sides of the index and open a supervised Codex session",
            lang: "bash",
            code: `git diff --stat
git diff --cached --stat
git log -1 --oneline
vapor codex --no-auto-continue --no-auto-approve --approvals off --sandbox read-only`,
          },
        ],
      },
    ],
  },
  HOST_DOC,
  {
    slug: "clawhub-and-agent-skills-browser-automation",
    path: "/docs/clawhub-and-agent-skills-browser-automation",
    mdPath: "/docs/clawhub-and-agent-skills-browser-automation.md",
    navLabel: "Browser skills and ClawHub",
    group: "Operations",
    eyebrow: "Browser skills",
    title: "Use Vapor Browser with a ClawHub or SKILL.md agent",
    description: "Check the skill publisher, install the browser on the machine that runs the agent, and verify that a test account and a visitor see different pages.",
    sections: [
      {
        id: "why-clawhub-browser-isolation-matters",
        heading: "Locate the machine that runs the command",
        paragraphs: [
          "A chat message might reach a Linux gateway while your browser is on a Mac. Installing a skill on the gateway supplies a procedure. The process executing `vapor-browser` also needs the [macOS application and CLI](/docs/vapor-browser#install-browser) on the machine it uses.",
          "Run the first two commands as the user that will execute the skill. If the executable is missing there, fix the installation or choose another browser. The third command prints the instructions bundled with the installed version.",
        ],
        codeBlocks: [
          {
            title: "Check the environment on the Mac",
            lang: "bash",
            code: `command -v vapor-browser
vapor-browser health
vapor-browser skill`,
          },
        ],
      },
      {
        id: "install-from-clawhub-or-skills-sh",
        heading: "Inspect the instructions and run a negative test",
        paragraphs: [
          "For an [OpenClaw skill](https://docs.openclaw.ai/tools/skills), use [ClawHub’s inspection command](https://docs.openclaw.ai/clawhub/cli) to review the publisher, version, files, and setup steps. Compare them with [Vapor Browser’s source](https://github.com/vaportown/vapor-browser/blob/main/skills/vapor-browser/SKILL.md). A matching package name alone does not establish that the contents match your installation.",
          "Run `vapor-browser setup-agents --dry-run` to see where the installer would put rules and skills. If you edited a bundled skill, [setup preserves it](https://github.com/vaportown/vapor-browser/blob/v0.10.3/README.md). Check which copy the agent finds in its [skills directory](/docs/cli-skills-and-mcp-setup) before relying on a change.",
          "On a test site you control, open a workspace page in a signed-in staging profile, then open the same address as a visitor. The agent should find the expected workspace in one and a sign-in prompt in the other. If both can see private data, stop and investigate the page and session before asking the agent to make changes.",
        ],
        codeBlocks: [
          {
            title: "Inspect a listing before installing",
            lang: "bash",
            code: "clawhub inspect @hraness/vapor-browser",
          },
          {
            title: "Use your test address after signing in to staging",
            lang: "bash",
            code: `vapor-browser open https://staging.example.com/workspace --profile staging
vapor-browser open https://staging.example.com/workspace --ephemeral`,
          },
        ],
      },
      {
        id: "choose-a-skill",
        heading: "Choose a skill for the job",
        paragraphs: [
          "A skill gives your agent instructions. Install the executable separately. If your agent already reads the right instructions, skip installation.",
          "Use [vlint](/vlint) to replay a browser check or [Cumulus](/cumulus) to find guide passages that a source change could affect. Both skills are available from GitHub.",
          "Choose the [design vocabulary](/vocab/skill) to test keyboard focus and dismissal or [Vapor Music](/music) to edit a score.",
        ],
        setup: [SETUP.skills],
      },
      {
        id: "install-one-skill",
        heading: "Install one skill in your project",
        paragraphs: [
          "Follow a skill name to read the file on Skills.sh. For GitHub, run one command from your project with [Node.js 22.20 or later](https://github.com/vercel-labs/skills#install-a-skill) and choose your agent.",
          "Use the [GitHub skill](https://github.com/vaportown/vaportown/blob/main/skills/vapor/SKILL.md) for the Vapor CLI and Missions. The ClawHub copy can differ. For Browser and Trail, check the earlier publisher’s instructions against the release you run.",
        ],
        table: {
          headers: ["Skill", "ClawHub slug", "GitHub install command"],
          commandColumn: 2,
          rows: AGENT_SKILLS.map(({ label, path, install, clawhub }) => [
            `[${label}](https://www.skills.sh/${path})`,
            clawhub
              ? `[@${clawhub.owner}/${clawhub.slug}](https://clawhub.ai/${clawhub.owner}/skills/${clawhub.slug})`
              : "Use GitHub",
            install,
          ]),
        },
      },
      {
        id: "check-the-skill",
        heading: "Check the name and publisher",
        paragraphs: [
          "The site repository contains two skills. Run the list command and look for `vapor` before installing the CLI skill.",
          "After installation, ask your agent to run `vapor harness status`. If the service is online and reports zero harnesses, check the [sign-ins on that host](/docs/getting-started).",
          "In OpenClaw, include the publisher when you inspect and install a skill. For example, the Cumulus listing uses `@vaportown/maintain-content`.",
        ],
        codeBlocks: [
          {
            title: "List the skills in the Vapor site repository",
            lang: "bash",
            code: "npx skills add vaportown/vaportown --list",
          },
          {
            title: "Inspect the Cumulus skill in ClawHub",
            lang: "bash",
            code: "clawhub inspect @vaportown/maintain-content",
          },
          {
            title: "Install the skill in OpenClaw after review",
            lang: "bash",
            code: "clawhub install @vaportown/maintain-content",
          },
        ],
      },
    ],
  },
  {
    slug: "claude-code-channels-and-webhook-triggers",
    path: "/docs/claude-code-channels-and-webhook-triggers",
    mdPath: "/docs/claude-code-channels-and-webhook-triggers.md",
    navLabel: "Channels and CI events",
    group: "Operations",
    eyebrow: "Workflow triggers",
    title: "Claude Code Channels or a Vapor Mission for a CI failure?",
    description: "Route a failed build to a running Claude Code session or a Vapor Mission. Keep retries from duplicating work and attach replies to the right build.",
    sections: [
      {
        id: "how-channels-work",
        heading: "Send the failure to the session that needs it",
        paragraphs: [
          "Build 184 fails while you’re debugging the test it runs. You want the revision, failed step, and log link in the same conversation. A [Claude Code channel](https://code.claude.com/docs/en/channels) can deliver that event from an MCP server while the session is open. A two-way channel can also carry the reply.",
          "Check the account and organization requirements before relying on a channel. Choose the server for that session and restrict who can send messages. Treat text from a build log or chat as data. A contributor can control much of what appears in a failed test’s output.",
          "Try Anthropic’s local Fakechat example before connecting CI. The following launch assumes you have already installed the official example plugin. Close the session and send another event. Check what the sender retained and whether it can retry.",
        ],
        codeBlocks: [
          {
            title: "Start a session with one channel",
            lang: "bash",
            code: "claude --channels plugin:fakechat@claude-plugins-official",
          },
        ],
      },
      {
        id: "channels-vs-vapor-missions",
        heading: "Give the next build a separate identity",
        paragraphs: [
          "For work that should outlive the debugging session, a [Mission](/docs/missions#return) gives the host a standing brief. The brief can ask for a diagnosis and forbid deployment. A trusted process on the host can signal a named event. An incoming HTTP request needs its own authenticated receiver to make that call.",
          "In this example, the Mission ID is `orders`, the event is `ci-failure`, and `build-184` identifies one occurrence. Repeat the signal with the same ID when delivery is uncertain. Send `build-185` for the next build. Keep the revision and test artifacts available under those IDs so a later pass can find the right evidence.",
        ],
        codeBlocks: [
          {
            title: "From a configured project host with Trail available",
            lang: "bash",
            code: `vapor mission create orders "Read the failed build report. Ask before editing or rerunning it." \\
  --event ci-failure --class taste --daily-fuel 200 --capacity 400 --estimate 200
vapor mission signal orders ci-failure build-184
vapor mission list`,
          },
        ],
        table: {
          headers: ["Decision", "Channel", "Mission"],
          rows: [
            ["What receives the event?", "An open Claude Code conversation.", "A named brief that can return for another pass."],
            [
              "What delays the response?",
              "The session, client, or channel may be unavailable.",
              "A suitable model and enough fuel must be available to start.",
            ],
            [
              "Where does the answer go?",
              "The channel, if it supports replies.",
              "A specific question in Forum can carry the answer into a later pass.",
            ],
            [
              "When is neither needed?",
              "If a CI rule can rerun the job safely, put the retry there.",
              "If the result needs human approval, the forge may already have the right review queue.",
            ],
          ],
        },
      },
    ],
  },
  {
    slug: "clean-uninstall-and-reset-claude-code-codex-antigravity",
    path: "/docs/clean-uninstall-and-reset-claude-code-codex-antigravity",
    mdPath: "/docs/clean-uninstall-and-reset-claude-code-codex-antigravity.md",
    navLabel: "Uninstall and reset",
    group: "Operations",
    eyebrow: "Install and recovery",
    title: "Uninstalling a coding CLI without losing work",
    description: "Diagnose duplicate installs of Claude Code, Codex, or Antigravity. Remove the right binary and decide separately what to do with logins and local history.",
    sections: [
      {
        id: "diagnose-shadowed-installs",
        heading: "Find out which copy runs",
        paragraphs: [
          "Suppose `codex` starts even after you remove it with npm. Another copy may be earlier on the search path. Start a new shell in the same environment where you saw the problem. Run the following in Bash or Zsh. A missing command is expected if that client is absent.",
          "Look for a shim, shell function, or second installation before uninstalling another package. A global npm list covers the active global prefix. A second Node version or prefix can have its own copy. The [install guide](/docs/install-and-update-claude-code-codex-and-antigravity) uses `~/.local` for Codex, so check that prefix too.",
        ],
        codeBlocks: [
          {
            title: "Inspect installs on macOS or Linux",
            lang: "bash",
            code: `type -a claude codex agy vapor
if command -v npm >/dev/null; then
  npm prefix -g
  npm list -g --depth=0
  npm list --prefix ~/.local -g --depth=0
fi
if command -v brew >/dev/null; then
  brew list --cask
fi`,
          },
        ],
      },
      {
        id: "preserve-or-scrub-state-and-keychain",
        heading: "Choose what you want to remove",
        paragraphs: [
          "Save uncommitted work and finish or pause your sessions. If the host runs a Mission, check its schedule and answer any pending questions while the service is running.",
          "To switch profiles, sign out while the client is installed. Back up the profile and verify you can restore it. Deleting a client’s state can erase local transcripts. Vapor Trail indexes usage metadata by default and cannot restore those conversations.",
          "If npm lists `@openai/codex` in the active global prefix, the command below removes that package. For the guide’s installation, include `--prefix ~/.local`. Restart your shell and repeat the path check. Another entry tells you which copy the shell would select next.",
          "A CLI uninstall can leave sign-ins, local history, billing, and linked devices intact. Review those separately. Keep other profiles and the Vapor configuration directory intact when removing one client. A shared project can rely on tracked files in `.claude/` or `.codex/`.",
        ],
        codeBlocks: [
          {
            title: "Only for Codex in the active global npm prefix",
            lang: "bash",
            code: "npm uninstall -g @openai/codex",
          },
        ],
        table: {
          headers: ["Goal", "Action"],
          rows: [
            [
              "Sign out of a specific client",
              "Run `claude auth logout` for [Claude Code](https://code.claude.com/docs/en/cli-reference), `codex logout` for [Codex](https://learn.chatgpt.com/docs/auth), or `agy logout` in the intended profile. Check which account is selected first.",
            ],
            [
              "Remove a Claude installation",
              "For an npm install in the active global prefix, run `npm uninstall -g @anthropic-ai/claude-code`. For a native installation, follow [Anthropic’s steps](https://code.claude.com/docs/en/setup) for your system.",
            ],
            [
              "Remove a Homebrew cask",
              "Use the exact cask name from the inventory, such as `brew uninstall --cask codex` or `brew uninstall --cask claude-code`.",
            ],
            [
              "Remove Antigravity",
              "Check the path of `agy` before removing a desktop app or CLI. A separate installation may remain on the search path.",
            ],
            [
              "Keep a subscription out of rotation temporarily",
              "Use `vapor harness hold` with its ID. Use `vapor harness unhold` to return it to service.",
            ],
            [
              "Retire a Vapor host",
              "Inspect `vapor daemon status` and run `vapor sessions` to find active sessions. Review any relay links and retained data before uninstalling the service.",
            ],
          ],
        },
      },
      {
        id: "claude-code-windows",
        heading: "Remove Claude Code on Windows",
        paragraphs: [
          "The Windows steps apply to Claude Code. Vapor hosts run on macOS and Linux. For a copy installed in Windows Subsystem for Linux, check that distribution from its own shell.",
          "In PowerShell, run `Get-Command claude -All` to inspect installed copies. If `winget list --id Anthropic.ClaudeCode` confirms a WinGet installation, run `winget uninstall --id Anthropic.ClaudeCode`. For an npm install, check its prefix and use the npm steps above.",
        ],
      },
    ],
  },
  {
    slug: "openai-codex-cli-install-config-and-pooling",
    path: "/docs/openai-codex-cli-install-config-and-pooling",
    mdPath: "/docs/openai-codex-cli-install-config-and-pooling.md",
    navLabel: "Codex setup",
    group: "Operations",
    eyebrow: "Codex CLI",
    title: "Installing Codex CLI and adding a second sign-in to Vapor",
    description: "Check which Codex CLI runs, verify project settings in config.toml, and add a second authorized sign-in to Vapor without replacing the first.",
    sections: [
      {
        id: "install-codex-cli",
        heading: "Verify one login outside Vapor",
        paragraphs: [
          "Follow the [Codex CLI installer](https://learn.chatgpt.com/docs/codex/cli) for your system. On macOS with Homebrew, use `brew install --cask codex`. For npm, see the [user-owned prefix example](/docs/install-and-update-claude-code-codex-and-antigravity). If you have multiple copies, [check the path first](/docs/clean-uninstall-and-reset-claude-code-codex-antigravity).",
          "Run `codex login` if the status check says you need to sign in. Sign in with ChatGPT to use Codex through an eligible subscription. If you choose an API key, your API organization pays for usage. Check the [authentication method](https://developers.openai.com/codex/auth/) before estimating costs. A model name alone won’t tell you who will be billed.",
        ],
        codeBlocks: [
          {
            title: "In a new terminal",
            lang: "bash",
            code: `command -v codex
codex --version
codex login status`,
          },
        ],
      },
      {
        id: "config-toml-and-sandboxing",
        heading: "Check which settings apply",
        paragraphs: [
          "Codex uses a personal `config.toml` under its home directory, usually `~/.codex`. A trusted project can also supply `.codex/config.toml`. Review unfamiliar configuration, hooks, and tools before trusting a checkout. [The configuration guide](https://learn.chatgpt.com/docs/config-file/config-basic) describes precedence.",
          "Merge these settings into the appropriate file, keeping the root keys above TOML tables. If a key already exists, edit that entry. Start a new session and inspect `/status`. Check that edits are confined to the intended workspace and that the approval path suits your team.",
        ],
        codeBlocks: [
          {
            title: "Example settings for a supervised run",
            lang: "toml",
            code: `approval_policy = "on-request"
sandbox_mode = "workspace-write"`,
          },
        ],
      },
      {
        id: "codex-home-pooling-and-resets",
        heading: "Give each authorized login its own home",
        paragraphs: [
          "Use `vapor harness import` for the default sign-in. To add a second subscription you’re authorized to use, create a separate Codex home and sign in there. The environment assignment below applies to one command at a time. Keep the directory private.",
          "Use a new path and ID. If the directory exists, inspect its purpose and pick another name before proceeding. Verify the account before registering it. If both homes use the same subscription, a second entry cannot add quota.",
          "Run `vapor codex` from your checkout after verifying both entries. [Earned resets](/docs/reset-claiming) depend on the account and provider. A new configuration folder cannot earn one.",
          "After a session, use `vapor trail sync` and `vapor trail status` to check which activity reached the local index. Compare that with the provider’s meter before planning another run.",
        ],
        codeBlocks: [
          {
            title: "Register an additional Codex home",
            lang: "bash",
            code: `vapor harness import
home_dir="$HOME/.codex-project"
mkdir -m 700 "$home_dir" &&
  CODEX_HOME="$home_dir" codex login &&
  CODEX_HOME="$home_dir" codex login status`,
          },
          {
            title: "After confirming the second login",
            lang: "bash",
            code: `vapor harness add --id codex:project --provider codex --label project \\
  --config-dir "$HOME/.codex-project"
vapor harness status`,
          },
        ],
      },
    ],
  },
  {
    slug: "opencode-and-oh-my-opencode-setup-with-vapor",
    path: "/docs/opencode-and-oh-my-opencode-setup-with-vapor",
    mdPath: "/docs/opencode-and-oh-my-opencode-setup-with-vapor.md",
    navLabel: "OpenCode and Oh My OpenAgent",
    group: "Operations",
    eyebrow: "OpenCode",
    title: "Using OpenCode and Oh My OpenAgent alongside Vapor",
    description: "Choose which client runs a task, compare sign-in options, share AGENTS.md, and connect OpenCode to Vapor Browser without adding a second router.",
    sections: [
      {
        id: "when-to-pair-opencode-with-native-clis",
        heading: "Choose who owns the conversation",
        paragraphs: [
          "Check the provider you connected in OpenCode. [OpenCode](https://opencode.ai/docs/providers/) can connect to a ChatGPT plan, an API provider, or a local Claude Code installation through Claude Agent. Check the billing method for that session. For an API key, confirm the rate for the selected model.",
          "[Oh My OpenAgent](https://github.com/code-yeongyu/oh-my-openagent), also known as oh-my-opencode, adds orchestration to OpenCode. Review its model assignments and [plugin configuration](https://opencode.ai/docs/plugins/) before installing it. A subtask may use a different model from the conversation you see.",
          "Vapor launches Claude Code, Codex, or Antigravity directly. It cannot take over an OpenCode conversation at a usage limit. To use Vapor’s [handoff](/docs/in-place-rotation), start the supported client through Vapor. [Above the harness](/blog/above-the-harness) compares the two approaches with other ways to run agents.",
        ],
        codeBlocks: [
          {
            title: "Check both installations",
            lang: "bash",
            code: `command -v opencode
vapor harness status`,
          },
        ],
      },
      {
        id: "shared-agents-md-and-skills",
        heading: "Share instructions and hand over work",
        paragraphs: [
          "Put the test command in [the project’s AGENTS.md](/docs/portable-agents-md-and-claude-md) and check the directory each client opened. OpenCode can discover [skills](https://opencode.ai/docs/skills/) from multiple locations. Check for duplicate names before copying a skill.",
          "Suppose OpenCode wrote a failing test and you want Codex to finish it. Stop the first editor. Inspect staged, unstaged, and untracked files. Tell the next session which test fails and what it should do. Files on disk carry over. The other client’s transcript and approvals stay with that client.",
        ],
        codeBlocks: [
          {
            title: "Inspect the handoff and start Codex in the same checkout",
            lang: "bash",
            code: `git status --short
git diff --stat
git diff --cached --stat
vapor codex`,
          },
        ],
      },
      {
        id: "shared-webkit-profiles",
        heading: "Give OpenCode a browser on macOS",
        paragraphs: [
          "If your goal is to check a signed-in page, you can use [Vapor Browser](/docs/vapor-browser) from a terminal or connect it through MCP independently of the session router. Start with the CLI. Choose a separate profile for the task and use a test account.",
          "The second command prints a configuration snippet. Review the process it starts and merge only the server entry you want into the configuration for the project. Confirm the selected profile and tab before authorizing a change.",
        ],
        codeBlocks: [
          {
            title: "Inspect the service and print OpenCode configuration",
            lang: "bash",
            code: `vapor-browser health
vapor-browser mcp-config --agent opencode`,
          },
        ],
      },
    ],
  },
  {
    slug: "telemetry",
    path: "/docs/telemetry",
    mdPath: "/docs/telemetry.md",
    navLabel: "Telemetry",
    group: "Operations",
    eyebrow: "Usage events and crash reports",
    title: "Telemetry: what Vapor sends and how to turn it off",
    description:
      "Check which usage events and crash reports Vapor sends. Turn reporting off for the CLI, the local service, and the apps.",
    sections: [
      {
        id: "what",
        heading: "What telemetry sends",
        paragraphs: [
          "The `vapor` CLI, `vapord`, Vapor for Mac, Vapor Browser, and Vapor for iOS can send usage events and crash reports to vapor.town. The site filters events and properties, drops your IP address, and forwards the allowed data to PostHog.",
          USAGE_EVENT_FIELDS,
          "The CLI can report a command name, exit class, and duration range. Usage events have no fields for prompts, terminal contents, repository names, command arguments, or email addresses. A [crash report](/docs/telemetry#crashes) can include a relative source path.",
          "Official releases of the CLI, Vapor for Mac, and standalone Vapor Browser enable telemetry by default after a notice. Scripts and services wait for a recorded notice. Vapor for iOS asks on first launch. Your coding clients have their own reporting settings.",
          commonPropsLine("native"),
        ],
        table: telemetryEventTable("native"),
      },
      {
        id: "turn-off",
        heading: "Turn telemetry off",
        paragraphs: [
          "Run `vapor telemetry status` to find the CLI consent file. Run `vapor telemetry disable` to opt out. A running `vapord` picks up the change when it reads the same file.",
          "By default, both read `~/.config/vapor/telemetry.json`. On Linux, a process with an absolute `XDG_CONFIG_HOME` uses `$XDG_CONFIG_HOME/vapor/telemetry.json`.",
          "Vapor for Mac and standalone Vapor Browser use the default macOS file unless they inherit an absolute `XDG_CONFIG_HOME`. Check the apps separately if the paths differ. In standalone Vapor Browser, use `vapor-browser telemetry disable`.",
          "To save consent with a new install ID, use `vapor telemetry enable`. Overrides can keep reporting off. To replace the install ID, run `vapor telemetry reset`.",
        ],
        bullets: [
          "`VAPOR_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` affects only processes that inherit the variable. A variable set in a shell does not affect a daemon that is already running. On macOS, `vapor daemon install` copies these settings into the LaunchAgent. The start command can add them before loading the service.",
          "The CLI and `vapord` skip telemetry when `CI` is set, even if its value is empty. A build can report only if it was compiled with `VAPOR_OFFICIAL_BUILD=1` and debug assertions off.",
          "In Vapor for Mac, turn off Share usage counts and crash reports in Settings. In Vapor for iOS, look under Settings → Privacy. The Mac app shows its notice in the panel.",
          "On a managed Mac, a `DisableTelemetry` preference of true in the `town.vapor` domain turns it off for users covered by that setting.",
          "`VAPOR_TELEMETRY_DEBUG=1` prints each event to standard error and sends nothing.",
        ],
        codeBlocks: [{ title: "Turn telemetry off", lang: "bash", code: TELEMETRY_OPT_OUT_COMMANDS }],
      },
      {
        id: "identity",
        heading: "How events link to your sign-in",
        paragraphs: [
          "While you’re signed out, usage events use a random installation ID. These events do not create a person profile.",
          "With telemetry enabled, the CLI and `vapord` use your opaque user ID after `vapor login`. Vapor for Mac and Vapor for iOS use your ID after you sign in through the app. An `$identify` event can link earlier activity from the same installation to that ID. The event uses the ID in place of your email address.",
          "Signing out replaces the installation ID. Vapor Browser uses the installation ID even while you’re signed in.",
          "Signing out of the CLI leaves queued events in place. These can arrive later under the ID they had when recorded.",
        ],
      },
      {
        id: "crashes",
        heading: "Crash reports",
        paragraphs: [
          "Crash reports use an `$exception` event.",
          CRASH_FILTERS,
          PROXY_FILTERS,
        ],
        table: {
          headers: ["Source", "Report contents"],
          rows: [
            ["CLI and `vapord`", "A panic fingerprint and a constant source message or `panic (message withheld)`. Frames can include a module, function, line number, and scrubbed relative source path or file name. Before forwarding to PostHog, vapor.town drops `filename` and keeps only the base name for a module that names a file."],
            ["Vapor Browser", "Exception name, Mach exception, or signal. The report can include a signal name, Mach exception code, constant Objective-C format string, a fingerprint, and `crash_app_version`. Up to 64 frames can include a module and offset."],
            ["Vapor for Mac and Vapor for iOS", "Apple’s MetricKit supplies crash and hang reports. Vapor sends constant exception names and format strings, Mach exception and signal names, or `AppHang` with a duration range. A MetricKit frame can include a module, offset, and binary UUID. The marker for an uncaught Objective-C exception records a module and function name. Vapor omits composed messages, paths, and URLs."],
          ],
        },
      },
      {
        id: "privacy",
        heading: "Full list and retention",
        paragraphs: [
          "The [privacy page](/privacy) lists events by source, explains the update check, and describes what Vapor removes when you delete your account.",
        ],
      },
    ],
  },
  {
    slug: "updates",
    path: "/docs/updates",
    mdPath: "/docs/updates.md",
    navLabel: "Updates",
    group: "Operations",
    eyebrow: "Self-update and release channels",
    title: "Updating Vapor: self-update, release channels, and opt-outs",
    description:
      "Check for a signed Vapor release, choose a channel, and control background updates. See when the local service applies an update.",
    sections: [
      {
        id: "update",
        heading: "Update the CLI and daemon",
        paragraphs: [
          "Compare the versions before replacing anything. `vapor --version` identifies the CLI on your PATH. If the daemon is running, `vapor daemon status` reports its version on the health line. `vapor trail --version` identifies the companion the CLI runs. Trail has a separate release number.",
          "`vapor update` checks for a newer release, verifies the release manifest's signature and each archive's SHA-256 digest, installs the new version beside the current one, and switches to it in one step. `vapor update --check` only reports what is available, and `vapor update --rollback` selects the newest eligible older version on disk.",
          "For a package-managed installation, use the update command Vapor prints for your package manager.",
        ],
        codeBlocks: [
          {
            title: "Compare the CLI, running service, and Trail versions",
            lang: "bash",
            code: "vapor --version\nvapor daemon status\nvapor trail --version",
          },
          {
            title: "Check for updates without installing",
            lang: "bash",
            code: "vapor update --check",
          },
          {
            title: "Install the update",
            lang: "bash",
            code: "vapor update",
          },
          {
            title: "Roll back to an eligible older version",
            lang: "bash",
            code: "vapor update --rollback",
          },
        ],
      },
      {
        id: "channels",
        heading: "Release channels",
        paragraphs: [
          "The stable channel follows full releases. The beta channel also offers prereleases from GitHub. Choose one for a single run with `vapor update --channel beta`.",
          "During a staged rollout, Vapor uses a random number generated on your machine to decide when to offer the release. A critical fix or an installed version below the supported minimum skips that wait.",
          "Vapor skips releases the update service lists as withdrawn. If the service withdraws your version, Vapor looks for the newest older release on disk that isn’t on the list. Automatic rollback requires a copy installed by the Vapor script with version folders and automatic updates turned on.",
          "Run `vapor update --rollback` to request a rollback yourself. If there’s no eligible older release on disk, the command fails and leaves your version in place. If Vapor can’t read the withdrawal list, it warns you and can switch to a withdrawn version.",
        ],
      },
      {
        id: "daemon",
        heading: "When vapord restarts",
        paragraphs: [
          "To apply a pending update, `vapord` waits for 60 seconds without a live session or a running job. If the health line shows an older version, let that work finish and check again. For a LaunchAgent or systemd user service, `vapor daemon restart` requests a restart. For a foreground process, stop it in its terminal after work finishes and run your startup command again.",
        ],
      },
      {
        id: "turn-off",
        heading: "Turn updates off",
        paragraphs: [],
        table: {
          headers: ["Setting", "Effect"],
          rows: [
            ["`VAPOR_DISABLE_AUTOUPDATE=1`", "Skip background checks. Run `vapor update` manually."],
            ["`VAPOR_DISABLE_UPDATES=1`", "No update checks or installs at all."],
            ["`CI` set", "No background checks."],
            ["`[update] mode` in `~/.config/vapor/config.toml`", "`auto` installs in the background. `notify` announces updates. `off` leaves updates to you. Run `vapor update` manually in any mode. Script installs default to `auto` and package manager installs to `notify`."],
            ["`[update] channel` in `~/.config/vapor/config.toml`", "`stable` (the default) or `beta`. `vapor update --channel` overrides it for one run."],
            ["`VAPOR_UPDATE_URL`", "Sends update checks to another base URL."],
          ],
        },
      },
      {
        id: "check",
        heading: "What an update check sends",
        paragraphs: [
          "The check asks vapor.town/api/update/check for the newest release, sending the product, its version, the release channel, the operating system, the architecture, and the install method. It carries no install id, user id, or cookie, and it runs even when telemetry is off. When counting is configured, vapor.town stores one row per check with those six fields and a count. The row omits IP addresses and IDs. A version with an unrecognized suffix appears as unknown. If vapor.town does not answer, Vapor reads the latest release from GitHub instead.",
          "Vapor Browser ships inside Vapor.app and updates with it through Sparkle. Standalone Vapor Browser uses its own Sparkle feed.",
          "Apple delivers Vapor for iOS updates. To find the minimum compatible version, the iOS app sends the product, version, channel, operating system, architecture, and installation method to `vapor.town/api/update/check`. This request omits tokens and IDs.",
        ],
      },
    ],
  },
  {
    slug: "post-quantum-security",
    path: "/docs/post-quantum-security",
    mdPath: "/docs/post-quantum-security.md",
    navLabel: "Post-quantum security",
    group: "Operations",
    eyebrow: "Security",
    title: "Post-quantum cryptography in Vapor",
    description: "Inspect key exchange, device record sizes, and release signature checks in Vapor. See which choices depend on the peer and configured keys.",
    sections: [
      {
        id: "threat-model",
        heading: "What the tests establish",
        paragraphs: [
          "Run the commands below from the Vapor 0.7.24 source tree with stable Rust. The tests use local fixtures. A result applies to the code and configuration under test.",
          "For a deployed connection, record the client version, operating system, peer, and negotiated group. For an update, identify the public keys the installed client trusts. For stored data, check which writer produced each record.",
        ],
        codeBlocks: [
          {
            title: "Exercise the local protocol and update tests",
            lang: "bash",
            code: `cargo test --locked -p vapor-tls -p vapor-device -p vapor-update --lib`,
          },
        ],
      },
      {
        id: "transport",
        heading: "Which group did the connection use?",
        paragraphs: [
          "Eligible Cloud Relay requests can use Vapor’s Rust client, which offers `X25519MLKEM768` first. A compatible TLS 1.3 peer can select it. The tests also cover a peer that selects classical `X25519`.",
          "Vapor for Mac 0.14.27 sets a TLS 1.3 minimum for the Swift URL sessions it uses for Cloud Relay and the official plugin catalog. The operating system and peer negotiate the group. If a proxy terminates TLS, inspect each connection separately.",
        ],
      },
      {
        id: "sealing-and-signing",
        heading: "What does the installed client accept?",
        paragraphs: [
          "The device decoder, release updater, and plugin verifier make different decisions. Check the matching release and the configured keys before recording a deployment as hybrid.",
        ],
        table: {
          headers: ["Component", "Evidence in Vapor 0.7.24", "Limit of that evidence"],
          rows: [
            ["Device records", "The decoder accepts 32-byte X25519 and 1,216-byte X-Wing public keys. A sealed box may contain up to 2,048 bytes.", "A decoder fixture uses simulated box contents. Check the writer and recovery path separately."],
            ["Release manifests", "The verifier requires both signature families when it trusts both Ed25519 and ML-DSA-65 keys.", "The release key list in this tag contains one Ed25519 key."],
            ["Plugin bundles", "The hybrid verifier checks Ed25519 and requires a second signature when given an ML-DSA-65 public key.", "A signature field in a bundle does not identify the key policy used at installation."],
          ],
        },
      },
    ],
  },
  {
    slug: "llms-txt-guide",
    path: "/docs/llms-txt-guide",
    mdPath: "/docs/llms-txt-guide.md",
    navLabel: "llms.txt and Markdown",
    group: "Operations",
    eyebrow: "Publishing documentation",
    title: "Serve llms.txt and Markdown versions of your docs",
    description: "Build a short llms.txt index, serve Markdown and HTML at one URL, and check response headers, cache behavior, and alternate links with curl.",
    sections: [
      {
        id: "llms-txt-specification",
        heading: "Start with a page readers need to find",
        paragraphs: [
          "A developer asks an agent to look up the install command. Give the agent a direct link to that command, a title that describes it, and enough context to pick the right platform. An entire documentation bundle can be an expensive way to answer one question.",
          "The [llms.txt proposal](https://llmstxt.org/) describes a Markdown index. Start with a title, summary, and links grouped by task. Publish the index at `/llms.txt`. Vapor also offers [a longer document](/llms-full.txt) for readers who want several guides in one download. Neither file guarantees that a crawler will use it.",
        ],
        codeBlocks: [
          {
            title: "A minimal llms.txt example",
            lang: "markdown",
            code: `# Vapor

> Choose a subscription for a coding session on macOS or Linux.

## Start a session

- [Install Vapor](https://vapor.town/docs/getting-started.md)
- [Handle a quota limit](https://vapor.town/docs/in-place-rotation.md)`,
          },
        ],
      },
      {
        id: "accept-markdown-negotiation",
        heading: "Offer a direct URL and a negotiated response",
        paragraphs: [
          "Publish a stable `.md` address for clients that can’t set request headers. For readers starting at the ordinary page URL, an `Accept` header can express a preference. Decide which format the server should return for ties and wildcards.",
          "The build publishes HTML and Markdown for each guide on vapor.town. These requests to the same guide produce two different formats. The first gives Markdown a lower weight. The second asks for Markdown explicitly. See [HTTP content negotiation](https://www.rfc-editor.org/rfc/rfc9110.html#name-accept) for the role of preferences and quality values.",
          "Return `Vary: Accept` on both negotiated responses. Configure the cache to respect that distinction. Advertise the Markdown edition with an alternate link in the HTML response.",
        ],
        codeBlocks: [
          {
            title: "Inspect headers from the same URL",
            lang: "bash",
            code: `page=https://vapor.town/docs/getting-started
curl -fsSI -H 'Accept: text/html, text/markdown;q=0.2' "$page"
curl -fsSI -H 'Accept: text/markdown' "$page"`,
          },
        ],
        table: {
          headers: ["Response header", "What to look for"],
          rows: [
            ["`Content-Type`", "`text/html` on the first response and `text/markdown` on the second."],
            ["`Vary`", "Includes `Accept` so a cache can tell the variants apart."],
            ["`Link`", "The HTML response points to `/docs/getting-started.md` as an alternate."],
          ],
        },
      },
      {
        id: "content-signal-and-crawlers",
        heading: "Keep public discovery separate from access control",
        paragraphs: [
          "An index tells readers where to look. [robots.txt](https://www.rfc-editor.org/rfc/rfc9309.html) tells cooperating crawlers which paths they may fetch. [Content Signals](https://contentsignals.org/) express preferences about how content is used. A private route needs its own authorization check.",
          "For example, Vapor’s public pages can carry `Content-Signal: search=yes, ai-input=yes, ai-train=yes`. Choose each value for your publication. Review every linked file before putting it in a public bundle, including code snippets and examples.",
        ],
      },
      {
        id: "live-walkthrough-vapor-town",
        heading: "Compare the two responses",
        paragraphs: [
          "Fetch the direct and negotiated editions and compare their bytes. On this site the commands below should print the index entry and finish with no output from `diff`. Repeat the HTML request after the Markdown request to check that a cached variant did not take over.",
          "Then open the ordinary page and try its install instructions. Byte equality between two Markdown responses cannot tell you whether the command works or a screenshot hides a required step. The [validator](/tools/llms-txt-and-ai-crawler-validator) helps inspect a draft. A [documentation drift check](/blog/documentation-drift) connects important passages to their sources.",
        ],
        codeBlocks: [
          {
            title: "Compare the two Markdown routes",
            lang: "bash",
            code: `set -e
dir=$(mktemp -d)
page=https://vapor.town/docs/getting-started
curl -fsS https://vapor.town/llms.txt -o "$dir/index.txt"
grep -m 1 'getting-started.md' "$dir/index.txt"
curl -fsS "$page.md" -o "$dir/direct.md"
curl -fsS -H 'Accept: text/markdown' "$page" -o "$dir/negotiated.md"
diff -u "$dir/direct.md" "$dir/negotiated.md"`,
          },
        ],
      },
    ],
  },
  {
    slug: "faq",
    path: "/docs/faq",
    mdPath: "/docs/faq.md",
    navLabel: "Common questions",
    group: "Operations",
    eyebrow: "Vapor FAQ",
    title: "Common questions about Vapor",
    description: "Find out what runs locally, when you need Vapor Pro or Rex, which systems can host a session, and how to read the cost of a turn.",
    sections: [
      {
        id: "cost",
        heading: "Do I need a Vapor subscription?",
        paragraphs: [
          "You can run Vapor on one machine for free without a Vapor account. You provide your own coding subscriptions. [Vapor Pro](/pricing) connects hosts through Cloud Relay and syncs supported workspace records. If you also have access to the iOS test build, you can check a paired host and answer its Forum questions on your iPhone.",
          `To [manage billing and devices](${PORTAL_PATH}), sign in to vapor.town.`,
          "If you need rights to embed or host Vapor for customers, see [commercial licensing](/pricing#licensing).",
          "Run the Vapor CLI on macOS or Linux. The [download page](/download) also offers Vapor for Mac and standalone Vapor Browser. On Mac, [request a Claude reset](/docs/reset-claiming) through Vapor Browser.",
          "Read [what Vapor sends](/docs/telemetry) and use `vapor telemetry disable` to opt out for the CLI. The daemon follows that choice when it reads the same consent file.",
        ],
      },
      {
        id: "sessions",
        heading: "What changes when Vapor switches harnesses?",
        paragraphs: [
          WORK.session,
          "Run `vapor sessions` to see the current state of each session. Claude Code, Codex, and Antigravity can switch harnesses at a usage limit. [Check the client’s quota notice](/docs/in-place-rotation#what-does-not-switch) before sending another prompt.",
        ],
      },
      {
        id: "allowed",
        heading: "Which subscriptions can I add?",
        paragraphs: [
          "Use only subscriptions you have permission to use on this project. Check the provider’s plan terms and any organization rules for the work you intend to do, especially before switching providers or requesting a Claude reset through Vapor Browser.",
          "Vapor starts the provider’s client with the selected profile. Each provider determines what the subscription covers and when its limits reset. Vapor is independent of Anthropic, OpenAI, and Google.",
        ],
      },
      {
        id: "credentials",
        heading: "Where do my sign-ins live?",
        paragraphs: [
          "Sign in through each client on the machine where it runs. Profiles can have their own configuration directory, such as `CLAUDE_CONFIG_DIR` for Claude Code and `CODEX_HOME` for Codex. Storage depends on the client and system. Treat the directories, credential store, and browser profiles as private.",
          PAIRING_ACCESS,
          "Before linking a machine, review [which workspace records Cloud Relay can share](/docs/cloud-relay#what-is-sent).",
        ],
      },
      {
        id: "without-rex",
        heading: "Do I need Rex to use the terminal?",
        paragraphs: [
          "No. Run `vapor claude`, `vapor codex`, or `vapor agy` from a terminal on a supported host. Open `vapor tui` to see the sessions. Use [Rex](/docs/rex-task-dispatch) to dispatch a task into a managed pane. For a terminal that survives an SSH disconnect, [tmux is another option](/docs/remote-and-mobile-coding-agents#ssh-and-tmux).",
        ],
      },
      {
        id: "platforms",
        heading: "Where can I run Vapor?",
        paragraphs: [
          "The CLI and local service run on Apple silicon Macs and on Linux hosts with x86-64 or ARM64 processors. Vapor for Mac requires macOS 14 or later on Apple silicon. Bundled in Vapor.app or standalone, Vapor Browser has the same requirements. Check the [download page](/download) for packages and the [platform guide](/blog/cross-platform-rust) for the difference between hosting a session and connecting to one.",
        ],
      },
      {
        id: "compare",
        heading: "How does Vapor fit with other coding tools?",
        paragraphs: [
          "Start with the step you want to change. A client can choose a model, a workspace can organize branches, and Vapor can assign a subscription to a session or run a project brief again. Several products cover more than one step.",
          "[Compare tools by task](/compare) or follow [one change from prompt to review](/blog/above-the-harness). The test is what happens to the checkout and conversation when work stops halfway through.",
        ],
      },
      {
        id: "trail",
        heading: "How do I measure the cost of a turn?",
        paragraphs: [
          "Run `vapor trail sync` with the bundled Vapor Trail companion. Check how many calls have a price with `vapor trail status`. Choose an exchange ID from `vapor trail list` and substitute it for `ID` in `vapor trail fuel --exchange ID`.",
          "One fuel represents one US cent at reference API rates. [Inspect the cost of a retry](/blog/agent-tracing-tools#pricing) to see how several calls can contribute to one turn. For a subscription, [compare a month of measured usage](/blog/measuring-ai-subscription-subsidies) with the fee you paid.",
          "For new exchanges the default sync leaves out prompt text and final answers. It can keep text saved by a previous sync with `--include-text`.",
          "Share a total instead of the database. [Local approval history](/docs/coding-agent-pricing-and-quotas#trail-privacy) can include command details.",
        ],
      },
    ],
  },
];

export function getDocBySlug(slug: string): DocPage | undefined {
  return DOC_PAGES.find((doc) => doc.slug === slug);
}

export function getAdjacentDocs(slug: string): {
  readonly prev: DocPage | null;
  readonly next: DocPage | null;
} {
  const index = DOC_PAGES.findIndex((doc) => doc.slug === slug);
  if (index === -1) {
    return { prev: null, next: null };
  }
  return {
    prev: index > 0 ? (DOC_PAGES[index - 1] ?? null) : null,
    next: index < DOC_PAGES.length - 1 ? (DOC_PAGES[index + 1] ?? null) : null,
  };
}
