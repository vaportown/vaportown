// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { DocPage } from "@vaportown/contracts";
import { BROWSER_INSTALL_NOTE, BROWSER_SETUP, CLI_HOST_SETUP, INSTALL, MAC_HOST_SETUP, TRAIL_CHECK, TRAIL_COMPATIBILITY, TRAIL_FEE_EXAMPLE, HANDOFF_DESCRIPTION, ROTATION_CHECK, HANDOFF_SUMMARY, LOCAL_BIN_PATH } from "./product";
import { AGENT_RATE_MODELS, TRAIL_BENCHMARKS } from "./tools/rates";
import { WORK } from "./work";
export { DOC_GROUPS, SITE_META } from "./doc-nav";
import { TELEMETRY_OPT_OUT_COMMANDS, commonPropsLine, telemetryEventTable } from "./privacy";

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
      "Install Vapor on a Mac or Linux host, import your coding agent sign-ins, and start your first session from the terminal.",
    sections: [
      {
        id: "what-vapor-does",
        heading: "What Vapor does",
        paragraphs: [
          "Run Claude Code, Codex, or Antigravity from a terminal on a Mac or Linux host. Vapor checks the quota available on your subscriptions before it starts the agent. With a second eligible subscription, you can continue a Claude Code or Codex review after a limit.",
          WORK.field,
        ],
        diagram: {
          title: "How Vapor works",
          chart: "how-vapor-works",
        },
        bullets: [
          "Chooses a subscription with enough remaining quota to start.",
          "Keeps a project brief, goals, and a fuel allowance between sessions with Missions.",
          `When Claude Code or Codex reaches a usage limit, Vapor can switch harnesses in the same terminal pane. ${HANDOFF_SUMMARY}`,
          "Checks for banked Codex resets and supports an optional Mac helper for eligible Claude resets.",
          "Opens a Rex pane from the Mac app on macOS 15 or later.",
          "Includes Vapor Browser with the Mac app for sharing a named web sign-in across agents.",
        ],
        callout:
          "Each subscription authenticates through its vendor CLI and keeps credentials in its own folder or Keychain. You can use Vapor locally without signing up or configuring a proxy.",
      },
      {
        id: "quickstart",
        heading: "Install Vapor and open a session",
        paragraphs: [
          "On a new Apple silicon Mac with macOS 14 or later, sign in to Claude Code first. Install Vapor and check which harnesses are ready. If Vapor already runs here, keep its service and skip to the launch command.",
        ],
        codeBlocks: [
          {
            title: "quickstart.sh",
            lang: "bash",
            code: MAC_HOST_SETUP,
          },
          {
            title: "Start a Claude Code session",
            lang: "bash",
            code: "vapor claude",
          },
        ],
        bullets: [
          "Run `vapor` with no arguments to open the full-screen terminal UI showing 5-hour and weekly meters.",
          "Press ⌘⇧V for the menu bar panel. From there, press ⌘O to open the full window.",
          "Run `vapor doctor` to verify `vapord`, Rex connectivity, Vapor Browser, and your sign-ins.",
        ],
      },
      {
        id: "install",
        heading: "Linux, Cargo, and supervision flags",
        paragraphs: [
          "The CLI runs on Linux x86-64 and ARM64 and on Apple silicon Macs. To run a host without the desktop app, install a LaunchAgent on macOS or use a systemd user service on Linux.",
        ],
        codeBlocks: [
          {
            title: "New CLI host on macOS or Linux with systemd",
            lang: "bash",
            code: CLI_HOST_SETUP,
          },
          {
            title: "Linux without a systemd user service",
            lang: "bash",
            code: `${INSTALL.cli}
${LOCAL_BIN_PATH}
# Leave this running. In another terminal, run ~/.local/bin/vapor harness import.
vapord --state "$HOME/.config/vapor/pool.json"`,
          },
          {
            title: "install-cargo.sh",
            lang: "bash",
            code: `${INSTALL.cargo}
vapor harness import`,
          },
        ],
        bullets: [
          "With `vapord` stopped, `vapor claude` can use the subscriptions in `~/.config/vapor/pool.json`. Usage probes and plugins need the daemon.",
          "Vapor approves the startup folder prompt strictly for the launch directory. Disable it with `--no-auto-approve` or `VAPOR_AUTO_APPROVE=0`.",
          "Vapor retries turns interrupted by transient API errors until you type. Disable retries with `--no-auto-continue` or `VAPOR_AUTO_CONTINUE=0`.",
        ],
      },
      {
        id: "second-account",
        heading: "Add a second subscription",
        paragraphs: [
          "A handoff needs another eligible subscription. For another Claude or Codex subscription, open Settings in Vapor for Mac, choose Harnesses, and select Add harness. From a terminal, sign in using a separate folder.",
        ],
        codeBlocks: [
          {
            title: "add-account.sh",
            lang: "bash",
            code: `# Choose a fresh profile directory and sign in before registering it.
mkdir -p -m 700 ~/.config/vapor/profiles/claude/work
CLAUDE_CONFIG_DIR=~/.config/vapor/profiles/claude/work claude auth login &&
  vapor harness add --id claude:work --provider claude --label work \\
  --config-dir ~/.config/vapor/profiles/claude/work
vapor harness ls`,
          },
        ],
      },
      {
        id: "requirements",
        heading: "System requirements by component",
        paragraphs: [
          "For a terminal session, start with the CLI. Add Rex when you want Vapor to place a session in a managed pane or run a Mission pass.",
        ],
        table: {
          headers: ["Component", "Capability", "Requirements"],
          rows: [
            ["vapor & vapord", "CLI wrapper, TUI dashboard, pool commands, and plugins", "Apple silicon Mac or x86-64 or ARM64 Linux"],
            ["Vapor for Mac", "⌘⇧V menu bar popover and ⌘O desktop session window", "macOS 14 or later on Apple silicon. Launching a pane requires Rex and macOS 15 or later."],
            ["vapor dispatch", "Start sessions in tiled terminal panes", "Rex terminal and local vapord"],
            ["Vapor Browser", "Share a named agent profile between CLI and MCP calls. Desktop browsing has its own sign-ins.", "macOS 14 or later on Apple silicon. Bundled with Vapor for Mac or installed separately."],
            ["Claude reset helper", "Ask the helper to claim an offered reset on claude.ai", "Optional plugin for Apple silicon Macs with macOS 14 or later"],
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
    navLabel: "Install & update harnesses",
    group: "Overview",
    eyebrow: "Workstation setup · macOS & Linux",
    title: "Installing and updating Claude Code, Codex CLI, and Antigravity",
    description:
      "Install and update native Claude Code, OpenAI Codex CLI, Google Antigravity, and Vapor on macOS and Linux without sudo npm permission errors.",
    sections: [
      {
        id: "non-root-install",
        heading: "1. Install the clients you use",
        paragraphs: [
          "Install the clients you intend to use on this host. Check the [Claude Code](https://code.claude.com/docs/en/setup), [Codex](https://learn.chatgpt.com/docs/codex/cli), and [Antigravity](https://antigravity.google/docs/cli/getting-started) instructions for platform requirements. The Codex command here uses npm with a user-owned prefix. Sign in through its own CLI and check that it opens from your terminal before importing the sign-in into Vapor.",
        ],
        codeBlocks: [
          {
            title: "Choose the relevant installers for macOS or Linux",
            lang: "bash",
            code: `mkdir -p ~/.local/bin
export PATH="$HOME/.local/bin:$PATH"

# Claude Code native standalone binary:
curl -fsSL https://claude.ai/install.sh | bash

# OpenAI Codex CLI under user-owned ~/.local prefix:
npm install --prefix ~/.local -g @openai/codex

# Antigravity CLI
curl -fsSL https://antigravity.google/cli/install.sh | bash

# Vapor CLI, daemon, and matching Vapor Trail companion
${INSTALL.cli}

# On macOS or Linux with a systemd user session, start the service.
vapor daemon install`,
          },
        ],
      },
      {
        id: "multi-account-layout",
        heading: "2. Set up multiple subscriptions without overwriting default logins",
        paragraphs: [
          "On Linux without a systemd user session, skip the service install and run vapord --state ~/.config/vapor/pool.json in another terminal. Keep it running while you work.",
          "Use CLAUDE_CONFIG_DIR for Claude Code and CODEX_HOME for Codex. Sign in to each additional subscription in its own directory. Exit the client after signing in, then register that directory with Vapor.",
        ],
        codeBlocks: [
          {
            title: "Import existing logins and enroll a second seat",
            lang: "bash",
            code: `# Sign in to your usual clients before importing their default profiles.
vapor harness import

# Sign in to a second Claude subscription in its own directory.
mkdir -p ~/.claude-seats/seat-2
CLAUDE_CONFIG_DIR=~/.claude-seats/seat-2 claude auth login &&
  vapor harness add --id claude:seat-2 --provider claude --label seat-2 \\
  --config-dir ~/.claude-seats/seat-2
vapor harness status`,
          },
        ],
      },
      {
        id: "updating-binaries",
        heading: "3. Update through the original installer",
        paragraphs: [
          "Check which installer manages each client. Update a package-managed host through the same package manager.",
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
          "Use the workstation setup tool to preview install commands for your machine. Check the chosen clients and destination directories before running them.",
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
        heading: "Decide which steps to repeat",
        paragraphs: [
          WORK.workflow,
          "Testing an exercise with every preset is a procedure you can reuse. Keeping the beginner guide playable is the goal of this Mission. The guide, the musician’s answers, and the fuel allowance belong to this project.",
          WORK.field,
          "When two presets work, ask the musician in Forum. Keep the decision in the thread so another session can find it. Each visit to the project is a pass. Set a fuel allowance and choose what should bring the agent back.",
        ],
      },
      {
        id: "standing-brief",
        heading: "Give the agent a standing brief",
        paragraphs: [
          "Ask the agent to check the guide with each new sound pack. Tell it where to find the guide, what to try, and which musical decisions need your ear.",
          "This walkthrough uses Vapor 0.7.4 on the Mac or Linux host that holds the project. The download includes the CLI, daemon, and Trail 0.1.3. A host on this version can show when an answered Mission is waiting for fuel.",
          "If this host already runs Vapor 0.7.4 or later, keep your installed version and service and go straight to project setup. On a fresh host, install the walkthrough version and choose the startup command for your operating system. The Linux example runs in the foreground, so use a second terminal for the remaining commands. For a Mission to open a pane, [install Rex](https://www.superlogical.com/rex/docs/installation) on the host. On a Mac you need macOS 15 or later. Run setup from the project directory.",
          "The Mission commands are available from Vapor 0.7.0. The linked Linux download runs on x86-64 Ubuntu 24.04. To manage a shared fuel pool from a paired device, use a host running a stable Vapor 0.7.2 or later.",
        ],
        markdown: "[Download Vapor 0.7.4 for Apple silicon or Linux](https://github.com/vaportown/vapor/releases/tag/v0.7.4) · [Vapor 0.7.0 release notes](https://github.com/vaportown/vapor/releases/tag/v0.7.0) · [Trail 0.1.3 release](https://github.com/vaportown/vapor-trail/releases/tag/v0.1.3)",
        codeBlocks: [
          { title: "Fresh host: install the walkthrough version", lang: "bash", code: "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor/v0.7.4/scripts/install.sh | VAPOR_VERSION=v0.7.4 sh" },
          { title: "macOS: start a new host with a LaunchAgent", lang: "bash", code: "vapor daemon install" },
          { title: "Linux: start a new host in the foreground", lang: "bash", code: 'vapord --state "$HOME/.config/vapor/pool.json"' },
          { title: "Set up a Mission in your project", lang: "bash", code: `vapor harness import
vapor doctor
vapor mission setup
vapor mission list` },
        ],
      },
      {
        id: "return",
        heading: "Choose what brings it back",
        paragraphs: [
          "At a checkpoint the agent records what changed, which goals remain, and what would make another visit worthwhile. It can wait for you, a time, a recurring interval, a named event, or an answer to one particular Forum question.",
          "In the guide example, the first pass finds two suitable presets, Lantern and Lantern Soft. The agent asks which belongs in the exercise. When you answer in Forum, the answer stays with the project and the Mission can return.",
          "To read project questions and claims in the terminal, run `vapor tui` and press 3. To answer in Vapor for Mac 0.11.2 or later, open Forum on the connected host, select the question, type your reply in Your answer…, and choose Answer. The next eligible pass receives that reply.",
          "An eligible Mission starts another pass when it has enough fuel and a suitable model is available. A quiet Mission can wait indefinitely. You decide when to end it.",
          "For a named event, give it a key at creation. A release script can signal that key with one stable ID per release. Repeating the same signal is safe.",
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
          "Create both Missions first. Use revision 0 to create the pool, then read its current revision before changing the weights. Existing savings and debt stay with each member. Removing a member sets its daily rate to zero.",
          "Vapor 0.7.0 supports local fuel pools and ordinary Mission commands on a paired host. To read or change shared pool membership over Cloud Relay, the selected host must run a stable Vapor 0.7.2 or later. On an earlier host, run the pool and share commands directly there.",
          "For one funded pass, create a Mission with a daily rate of zero and set its savings cap to the pass estimate. Its opening balance covers one pass. You can grant more fuel if it needs another visit.",
        ],
        terminal: { title: "Share an allowance, inspect the pool, or grant fuel once", commands: ["vapor mission share studio 120 0 synth-guide=2 installer=1", "vapor mission pool studio", "vapor mission grant synth-guide 300"] },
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
          "Work that depends on taste, such as writing, visual design, or music, has its own preference list. Complex reasoning and routine work have separate lists. Vapor chooses the newest compatible model it can verify in the first available family and requests its highest supported effort.",
          "Use routing setup to discuss your preferences, then preview the choices against the subscriptions on this host. The preferences live in your user configuration. Automatic dispatch uses them too. With `vapor claude` or `vapor codex`, you choose the first client. When you send a prompt to Rex, [project rules](/tools/routing-toml-simulator) can affect that choice. A Mission can change work class at a checkpoint.",
        ],
        bullets: [
          "Taste work tries Fable, Opus, Astra, Carbon, Sol, then Neon.",
          "Complex work tries Astra, Fable, Opus, Neon, then Sol.",
          "Routine work tries Opus, Neon, then Sol.",
        ],
        terminal: { title: "Inspect and edit routing", commands: ["vapor routing show", "vapor routing preview taste", "vapor routing setup"] },
      },
      {
        id: "steer",
        heading: "Read a pass or change course",
        paragraphs: [
          "Use the ID from mission list to see the brief, fuel balance, and last result. Pass history shows the work already admitted. Pause holds future passes while an active pass finishes. Resume when you want another pass. End the Mission when the work is done.",
          "In Vapor for Mac 0.12.0 or later, open Sessions and choose Missions. Select your project’s Mission to see when it will return, edit its brief, grant fuel, or answer a Forum question. To reuse the answer in other sessions, select Keep as project decision before you choose Send answer.",
          "If you have access to the iOS test build, pair your iPhone with the host through Vapor Pro. In Sessions, choose Missions to read a pass or send a reply.",
        ],
        markdown: "[Download Vapor for Mac](https://github.com/vaportown/vapor-mac/releases/latest)",
        terminal: { title: "Review and pause an example Mission", commands: ["vapor mission show synth-guide", "vapor mission passes synth-guide", "vapor mission pause synth-guide"] },
      },
    ],
  },
  {
    slug: "mac-app",
    path: "/docs/mac-app",
    mdPath: "/docs/mac-app.md",
    navLabel: "Vapor for Mac",
    group: "Overview",
    eyebrow: "Desktop and mobile",
    title: "Vapor for Mac",
    description:
      "Open the menu bar panel with ⌘⇧V, send a prompt with ⌘↩, and find sessions waiting for an answer. Check the Mac and Rex requirements before installing.",
    sections: [
      {
        id: "install-app",
        heading: "Install and launch",
        paragraphs: [
          "Vapor for Mac runs on Apple silicon with macOS 14 or later. Open the session window to see which agents need an answer. Starting a session in a new pane requires Rex and macOS 15 or later.",
          "The installer places Vapor.app in /Applications and installs the matching `vapor` and `vapord` binaries in ~/.local/bin. On a new host, `--start-new-host` starts the service. If a package manager owns the service, use it for updates.",
        ],
        terminal: {
          title: "Apple silicon, macOS 14+",
          commands: [...MAC_HOST_SETUP.split("\n"), "open -a Vapor"],
        },
        bullets: [
          "Press ⌘⇧V from any application to toggle the menu bar popover.",
          "In the panel footer, choose Open App or press ⌘O to open the full desktop window. You can also Option-click the menu bar icon.",
          "If the local service is stopped, choose Start Service in setup. If it’s missing, choose Install in Terminal and follow the instructions.",
        ],
      },
      {
        id: "desktop-window",
        heading: "The full desktop window (⌘O)",
        paragraphs: [
          "Select a session to read its details. To open it in Rex, the session needs a Rex pane.",
        ],
        table: {
          headers: ["Shortcut", "Action"],
          rows: [
            ["Return", "Focus the selected session’s details"],
            ["↑ / ↓ or J / K", "Move selection through active, blocked, and finished sessions"],
            ["⌘K", "Filter sessions by project, prompt, provider, or model"],
            ["⌘N", "Start a session"],
            ["⌘⇧R", "Open the selected session in Rex when it has a pane"],
            ["⌘3", "Open Forum"],
            ["⌘,", "Open Settings and Cloud Relay host controls"],
          ],
        },
        bullets: [
          "When the desktop window is open, Vapor shows a Dock icon with a live badge count of blocked sessions.",
          "In the menu bar panel, click a session to open it in Vapor. Option-click a session with a Rex pane to open it in Rex.",
        ],
      },
      {
        id: "send-a-task",
        heading: "Start a session",
        paragraphs: [
          "Type or dictate a prompt. Start with @project to name the repository, or let Vapor infer it from your prompt. Choose a model or leave it on Auto, then press ⌘↩.",
          "Vapor picks a harness with quota, opens or reuses a pane in Rex, and launches the agent.",
        ],
        bullets: [
          "For example, @api fix the flaky sync test starts a session in the api project.",
          "Pane dispatch requires vapord and Rex on macOS 15 or later. Without Rex, subscription meters, sign-in management, and reset claims continue to work.",
          "Needs you lists agents blocked on a permission, question, sign-in, or error first and updates the menu bar badge.",
          "Paste or drag files, folders, and images into the composer (or click the paperclip) to pass their local paths.",
          "Sessions started manually in a shell with `vapor claude` or `vapor codex` appear in the same list.",
        ],
      },
      {
        id: "accounts",
        heading: "Subscription meters and actions",
        paragraphs: [
          "Each row shows active sessions and the usage windows reported by that provider.",
        ],
        table: {
          headers: ["Indicator", "Meaning"],
          rows: [
            ["Green dot", "The harness has quota for new sessions"],
            ["Amber dot + countdown", "The five-hour or weekly limit applies. The countdown shows the time to reset, such as 44m."],
            ["N active", "Sessions currently running on this subscription"],
            ["Claim Reset", "Banked Codex reset or eligible Claude reset ready to redeem"],
            ["⋯ menu", "Sign in to claude.ai for Claude resets, Pause routing, or Remove harness"],
          ],
        },
      },
      {
        id: "add-account",
        heading: "Add a harness",
        paragraphs: [
          "Open Settings, choose Harnesses, and select Sync harnesses to find the subscriptions you use on this Mac.",
          "For another subscription, choose Add harness, select Claude or Codex, enter an optional nickname, and sign in through Terminal.",
        ],
        callout:
          "Antigravity keeps one login per Mac. Signing in again with `agy` replaces that login. Choose Sync harnesses to use it in Vapor.",
      },
      {
        id: "activity-and-settings",
        heading: "Notifications and diagnostics",
        paragraphs: [
          "Enable macOS notifications in Settings to hear about quota limits, session handoffs, available resets, and sessions waiting on you, or sign in to Vapor Pro to switch between paired Macs and Linux hosts.",
        ],
        bullets: [
          "In Settings, choose General and expand Local connection, model files, and diagnostics. Choose Copy diagnostics to copy a redacted health snapshot.",
          "`vapor doctor --json` runs the same health checks from any script or terminal.",
          "Structured application logs write to ~/Library/Logs/vapor-mac.jsonl.",
        ],
      },
    ],
  },
  {
    slug: "vapor-browser",
    path: "/docs/vapor-browser",
    mdPath: "/docs/vapor-browser.md",
    navLabel: "Vapor Browser",
    group: "Overview",
    eyebrow: "Agent web profiles",
    title: "Vapor Browser",
    description:
      "Share one web sign-in per profile across coding agents, hand off 2FA in a native window, replay workflows, and browse standalone.",
    sections: [
      {
        id: "why",
        heading: "Why isolate agent browsing",
        paragraphs: [
          "Use a named browser profile when an agent needs to inspect a staging site behind a sign-in. You can complete the sign-in yourself and let the agent continue in that profile.",
          "Use separate tabs in one profile to test two pages as the same account. Use an ephemeral tab to [compare what a visitor can see](/blog/agent-browsers-and-vapor-browser).",
        ],
        diagram: {
          title: "Vapor Browser",
          chart: "vapor-browser",
        },
      },
      {
        id: "install-browser",
        heading: "Install and launch",
        paragraphs: [
          "Vapor Browser runs on Apple silicon Macs (macOS 14+). It ships inside Vapor.app (press ⌘⇧B or choose Open VaporBrowser in the View menu) or installs standalone.",
          "Open Vapor Browser from ~/Applications to see your browsing history. Choose a request under Needs you to finish a step in the agent’s tab.",
          BROWSER_INSTALL_NOTE,
          "The desktop window has its own website data. Signing in there does not sign an agent into a named profile.",
        ],
        terminal: {
          title: "Apple silicon, macOS 14+",
          commands: BROWSER_SETUP.split("\n"),
        },
      },
      {
        id: "sign-in",
        heading: "Sign in once per profile",
        paragraphs: [
          "Choose a profile name for each sign-in. The sign-in window shows the profile and site. If the site sends a link by email, choose Open link and paste it in the same window. If a security key or passkey fails, you may see Open externally. It opens the page in another browser with a separate sign-in.",
        ],
        codeBlocks: [
          {
            title: "sign-in.sh",
            lang: "bash",
            code: `vapor-browser login work https://console.example.com --message "Sign in to the work console"
# Complete sign-in in the window, then click Return to agent.

vapor-browser profiles   # list named profiles and open tabs`,
          },
        ],
      },
      {
        id: "connect-agents",
        heading: "Connect CLI and MCP agents",
        paragraphs: [
          "If your agent can run shell commands, start with `vapor-browser health`. Run `vapor-browser skill` to see the commands it can use.",
          "For MCP, choose your client below. The command prints a configuration snippet and the location to edit. Review the snippet before merging it with the servers you already use.",
          // claim[browser.install]
          "For [Antigravity](https://antigravity.google/docs/mcp/), use `.agents/mcp_config.json` in the workspace root to limit the change to that project. Use `~/.gemini/config/mcp_config.json` to make the server available across projects. [Vapor Browser 0.9.2](https://github.com/vaportown/vapor-browser/releases/tag/v0.9.2) prints both paths and leaves both files untouched.",
        ],
        table: {
          headers: ["Agent", "Configuration command"],
          rows: [
            ["Claude Code", "vapor-browser mcp-config --agent claude"],
            ["Codex CLI", "vapor-browser mcp-config --agent codex"],
            ["Antigravity", "vapor-browser mcp-config --agent antigravity"],
            ["OpenCode", "vapor-browser mcp-config --agent opencode"],
            ["Cursor, Windsurf, Zed, or Goose", "vapor-browser mcp-config --agent cursor (or windsurf, zed, goose)"],
            ["Any HTTP MCP client", "vapor-browser mcp-config --agent generic --url http://127.0.0.1:7846"],
          ],
        },
      },
      {
        id: "commands",
        heading: "Use the CLI and MCP tools",
        paragraphs: [
          "Open tabs, inspect pages, and replay workflows from the CLI or an MCP client. The table lists CLI commands.",
          "Run `vapor-browser snapshot` to get element references like @e7 and a page version. Pass that version with `--epoch` when you click or type. Take another snapshot after the page changes and use the new references and version.",
        ],
        table: {
          headers: ["Group", "CLI commands"],
          rows: [
            ["Navigation & tabs", "tabs, open, navigate, back, reload, wait, close"],
            ["Page interaction", "snapshot, click, type, press, eval"],
            ["Inspection", "read, logs, screenshot, history search"],
            ["Sign-in and handoff", "login, show, handoff request, handoff status"],
            ["Workflows", "teach, capabilities, run"],
          ],
        },
        codeBlocks: [
          {
            title: "agent.sh",
            lang: "bash",
            code: `vapor-browser open https://console.example.com --profile work
vapor-browser snapshot tab_1
vapor-browser click tab_1 @e7 --epoch 1
vapor-browser snapshot tab_1    # Use the ref and epoch in this result.
vapor-browser type tab_1 @e3 "atlas-api" --epoch 2 --submit
vapor-browser wait tab_1 --text "Deployed"
vapor-browser screenshot tab_1 --out deploy.png
vapor-browser logs tab_1          # console errors, failed requests, and dialogs
vapor-browser close tab_1`,
          },
        ],
      },
      {
        id: "workflows",
        heading: "Handing off prompts and teaching workflows",
        paragraphs: [
          "When the site asks you to sign in, run `vapor-browser show tab_1 --wait` with the ID of your tab. Complete the step and choose Return to agent (⌘↩). The page stays open. Choose Cancel to hide the window and tell the agent you stopped.",
          "Use a persistent profile to record steps on one HTTPS or localhost page. Choose Start teaching and demonstrate up to 32 clicks and edits. Choose Return to agent to save or Cancel to discard. During replay, review text changes and click the indicated controls.",
        ],
        codeBlocks: [
          {
            title: "handoff-and-teach.sh",
            lang: "bash",
            code: `# Hand the tab to a human for 2FA
vapor-browser show tab_1 --wait --message "Enter the code from your authenticator"

# Record a reusable workflow demonstration
vapor-browser teach tab_1 --as check-staging

# Inspect and replay saved capabilities in that tab
vapor-browser capabilities tab_1
vapor-browser run tab_1 check-staging`,
          },
        ],
      },
      {
        id: "who-can-call",
        heading: "How local profiles stay protected from other websites",
        paragraphs: [
          "Because driving a profile acts with that profile's cookies, the daemon accepts only local CLI and MCP requests by default.",
        ],
        bullets: [
          "Accepts commands only on your Mac at 127.0.0.1:7846 by default.",
          "Blocks requests from open Safari or Chrome tabs by rejecting browser Origin and cross-site Sec-Fetch-Site headers.",
          "Blocks disguised domain names pointing at 127.0.0.1 (DNS rebinding) by rejecting foreign Host headers.",
          "Keep the default loopback listener. Only give trusted processes access. The browser can act with the permissions of signed-in accounts.",
        ],
      },
      {
        id: "limits",
        heading: "Engine trade-offs and limits",
        paragraphs: [
          "Vapor Browser uses macOS WebKit (WKWebView). Chromium-only pages, Chrome extensions, and DevTools performance traces are unsupported.",
          "Agent profiles cannot use iCloud Keychain or a hardware security key directly. For a passkey on your phone, choose Enable phone passkeys in the desktop browser’s Settings. Choose Use phone in the agent tab and scan the QR code.",
          "When you save a passkey to an agent profile, agents with access to that profile can sign in again on the same origin without asking you if it is the only matching passkey. Keep sites that require your approval each time out of that profile.",
        ],
        bullets: [
          "The default limit is 16 tabs. Vapor Browser closes the least recently used hidden tabs first.",
          "Hidden tabs expire after 30 idle minutes by default. Visible, minimized, and handoff tabs stay open. Use `vapor-browser serve --max-tabs` and `--idle-ttl` to set limits.",
          "Pass `--ephemeral` on open for a disposable non-persistent tab.",
        ],
      },
    ],
  },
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
        markdown: "Compare a month of work with the fee you paid. Use the same dates, payer, and models on both sides. A subscription buys access within the provider’s limits. The cost of the same tokens at API rates is an estimate.\n\nThe December 3, 2026 [SemiAnalysis study](https://newsletter.semianalysis.com/p/anthropic-subscriptions-offer-5x) modeled a full month at the limits it measured for coding work. The [Vapor Trail benchmark](https://github.com/vaportown/vapor-trail/blob/v0.6.6/data/benchmarks.json) lists a separate scenario for each model. The Fable case includes a 50% weekly share cap. Read one row at a time. You cannot add the two results for the same plan.",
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
        markdown: "Separate fresh input, cache writes, cache reads, and output. For example, a 100,000-token prompt might contain 90,000 tokens read from cache, 5,000 written to cache, and 5,000 fresh tokens. Counting the entire prompt as fresh would overstate its price.\n\nUse the [agent cost calculator](/tools/agent-cost-calculator) to vary the mix. The [reference rates](https://github.com/vaportown/vapor-trail/blob/v0.6.6/data/rates.json) change above 272,000 input tokens for GPT-6.2 Sol and Astra. A rate change and a model’s maximum context length are separate limits.",
      },
      {
        id: "local-audit-and-pooling",
        heading: "Compare one payer’s usage with the monthly fee",
        paragraphs: [],
        markdown: "Use the Vapor Trail companion bundled with the [Vapor CLI](/download). The default sync indexes usage metadata without saving prompt text. One unit of fuel represents one US cent at reference API rates.\n\nCheck the number of priced calls and find the payer alias for the subscription. Replace work-claude, the month, and the fee below. A month with missing logs or unattributed calls can understate usage. If your billing cycle starts midmonth, the UTC calendar month covers different dates.",
        codeBlocks: [
          {
            title: "Estimate November usage for one subscription",
            lang: "bash",
            code: TRAIL_FEE_EXAMPLE,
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
        heading: "What happens at a Claude Code or Codex usage limit",
        paragraphs: [
          "Run `vapor claude` or `vapor codex` in your terminal. Vapor watches for the client’s 5-hour or weekly quota stop. You can keep the same pane and working directory while Vapor finds another ready harness.",
        ],
        diagram: {
          title: "The CLI, vapord, and native vendor CLIs",
          chart: "vapor",
        },
        markdown: `1. **Try a reset.** If Codex has a banked reset, Vapor tries to redeem it. A successful reset keeps the current session running.
2. **Choose a harness.** Vapor looks for an eligible sign-in with the same provider first. Routing can allow a different provider if none is available.
3. **Prepare the handoff.** Vapor writes a private JSON file under \`~/.local/state/vapor/handoffs\` and starts a replacement process.
4. **Recheck the original.** ${ROTATION_CHECK}
5. **Continue in the same pane.** After the switch, Vapor asks the replacement to read the handoff and sends any queued prompts in order.`,
      },
      {
        id: "what-carries-over",
        heading: "What carries over in the handoff",
        paragraphs: [
          HANDOFF_SUMMARY,
          "Two Codex sessions can share a folder. Vapor uses the [active conversation](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapor/src/swap.rs#L3609-L3630) to select the log. Without a match, the handoff can have terminal output and no messages. If a selected log disappears before Vapor can read it, preparing the handoff can fail.",
        ],
        table: {
          headers: ["Source and destination", "Transcript available to the replacement"],
          rows: [
            ["Codex to Codex", "Vapor can copy the log for the active conversation. The file can contain more than the 20 messages in the JSON."],
            ["Codex to another provider", "The handoff can include recent messages. The native Codex log stays with Codex."],
            ["Claude Code to a replacement", "Vapor can stage a copy of the Claude transcript when it finds one, even for a different provider."],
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
          "Vapor recognizes Claude Code and Codex quota stops on screen. With Codex, it can also detect a recent quota failure in the active session log while the client is idle. It [checks the failure again](/blog/rex-and-the-layer-above-the-harness) before switching. With `vapor agy`, Vapor selects a harness at launch. An Antigravity screen does not trigger this switch.",
        ],
      },
      {
        id: "watching",
        heading: "Keep the handoff private",
        paragraphs: [
          "The handoff can contain your latest prompt, up to 80 lines of terminal output, and local paths. Even a handoff to a different provider can record the source transcript’s path. A managed Codex profile omits that path from the transcript metadata.",
          "The [Codex reader](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapor-providers/src/codex.rs#L157-L189) skips lines over 2 MiB when selecting messages. It can read the next line. That size limit leaves the separate copy of the log intact. Keep both files private.",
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
    slug: "rex-task-dispatch",
    path: "/docs/rex-task-dispatch",
    mdPath: "/docs/rex-task-dispatch.md",
    navLabel: "Sending tasks",
    group: "Architecture",
    eyebrow: "Rex dispatch",
    title: "Sending tasks into Rex",
    description:
      "Send a prompt to a Rex pane, choose a project and working directory, and check whether a launch succeeded after a lost reply.",
    sections: [
      {
        id: "rex-relationship",
        heading: "Vapor and Rex",
        paragraphs: [
          "Rex keeps terminal panes on a host so you can reconnect to a running session. Use it for managed dispatch. To start a session in your current shell, run `vapor claude` or `vapor codex` directly.",
          "Check `vapor rex status` on the host where you want a pane. On a Mac, [Rex requires macOS 15 or later](https://www.superlogical.com/rex/docs/installation). On a Linux host, install the Rex server there and check it as the user who runs the agent.",
        ],
        terminal: {
          title: "Verify Rex connectivity",
          commands: ["vapor rex status", "vapor doctor"],
        },
      },
      {
        id: "deterministic-routing",
        heading: "Choose a project, window, and pane",
        paragraphs: [
          "A project can have several windows, each with its own panes. A window groups related work. A pane runs a session. Inspect the working directory before asking two agents to edit the same project.",
        ],
        bullets: [
          "To name the project and choose a working directory explicitly, pass `--project` and `--cwd`. A project label by itself may leave the working directory unchanged.",
          "The built-in windows group tests and builds under `ci`, interface work under `ui`, and sign-in work under `auth`. Other prompts can use `main`.",
          "A window normally holds up to four panes. Vapor looks for space in the group and can reuse a pane once Rex confirms its process exited. A full group can grow another window such as `main-2`.",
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
        id: "launch-receipt",
        heading: "Check a launch after a lost reply",
        paragraphs: [
          "Suppose a script asks Rex to open a pane and the connection closes before the script sees a reply. Sending the prompt again could start a second agent. A launch receipt lets the script ask what happened to the first request.",
          "On a local host with [launch receipts](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapor/src/guide.md#check-where-you-are), run the first example outside a Vapor session. Save the prompt in `prompt.txt`. Use a separate directory for each launch. The examples read the [local host ID](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapor-providers/src/host_identity.rs#L11-L14) that the daemon creates on first start. Selecting Codex requires support for provider receipts.",
        ],
        codeBlocks: [
          {
            title: "Start one session with a new request ID",
            lang: "bash",
            code: `host=$(cat ~/.config/vapor/host-id) &&
  request=$(openssl rand -hex 16) &&
  (set -C && printf '%s\\n' "$request" > launch.id) &&
  vapor dispatch --provider codex --host "$host" --request-id "$request" --prompt-stdin --json < prompt.txt`,
          },
          {
            title: "Look up that launch without opening another pane",
            lang: "bash",
            code: `host=$(cat ~/.config/vapor/host-id) &&
  request=$(cat launch.id) &&
  vapor dispatch --provider codex --host "$host" --request-id "$request" --prompt-stdin --json --check-receipt < prompt.txt`,
          },
        ],
        bullets: [
          "The first example saves a 32-digit lowercase hexadecimal ID. The shell’s `set -C` option stops the command if `launch.id` already exists. If the reply goes missing, run only the lookup with the original host, ID, options, and prompt. Keep the initial provider even if the session switched clients.",
          "Without a receipt, the outcome is unknown. Inspect `vapor sessions` and the Rex panes on that host before starting another session. A receipt can confirm a launch. Check the session itself for the result of the work.",
        ],
      },
      {
        id: "programmable-routing",
        heading: "Routing rules and capability hooks",
        paragraphs: [
          "Create `~/.config/vapor/routing.toml` (or `routing.json`) to customize placement. Every field in a rule must match, and the first matching rule wins.",
          "For a dispatch with a prompt on the command line, sending “Check migration 17” in `my-app` selects the database window and Codex under the policy below. The same prompt in another project misses the rule. A matching rule can replace the provider you requested on that command. [Try different prompts](/tools/routing-toml-simulator).",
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
          "Custom buckets run before built-in ones. A `route_dispatch` plugin can override the result. See [the routing reference](https://github.com/vaportown/vapor/blob/v0.7.25/docs/programmable-routing.md) for available keys and timeouts.",
          "A `select_account` plugin returns an `account_id`. Vapor checks readiness and quota before using that choice.",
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
          "Use separate terminals. The first agent owns the importer and its regression test. The second owns the guide and its example file. If you already use [Rex](/docs/rex-task-dispatch), `vapor dispatch` accepts `--cwd` so you can send the same commands from one shell.",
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
          "For unfamiliar code, use a disposable environment without personal credentials, sensitive files, or access to production. A linked Git worktree shares the host’s permissions. Use it to keep edits apart.",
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
              "A Claude Code `Bash` rule concerns a shell invocation. A `Read` rule concerns a file tool. Review both.",
            ],
            [
              "Where can that process write or connect?",
              "Runtime sandbox",
              "Check writable directories and network permissions on the system running the command.",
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
          "For [Codex](https://learn.chatgpt.com/docs/sandboxing), inspect `/status` and the active approval settings. For [Claude Code](https://code.claude.com/docs/en/sandboxing), inspect `/sandbox` as well as `/permissions`. Manual mode alone does not turn on a sandbox. Check [Antigravity’s CLI options](https://antigravity.google/docs/cli/reference/) on the host.",
          "Ask the client to report its working directory and the test command without running anything. Then try one known test and check where it wrote output. If a rule blocks the test, narrow the operation before widening access. The [policy builder](/tools/agent-sandbox-policy-builder) gives you a starting file to review.",
        ],
        codeBlocks: [
          {
            title: "Choose one launch command",
            lang: "bash",
            code: `vapor codex --no-auto-approve --approvals off --sandbox workspace-write --ask-for-approval on-request

vapor claude --no-auto-approve --approvals off --permission-mode manual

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
          "Compaction summarizes the conversation. It cannot replenish a provider’s usage allowance. Conversely, switching subscriptions cannot make a single oversized prompt smaller. Check [model rates](/docs/coding-agent-pricing-and-quotas) before estimating a charge for a long request. Pricing thresholds differ by model and billing method.",
        ],
      },
      {
        id: "three-lever-playbook",
        heading: "Write down what the next attempt needs",
        paragraphs: [
          "Imagine an import works until two rows share a key. A record of every file the agent searched is less useful than the smallest input that reproduces the bug. Ask for this note before running `/compact` in [Claude Code](https://code.claude.com/docs/en/context-window) or [Codex](https://learn.chatgpt.com/docs/cli/slash-commands).",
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
          "Open `/permissions` to inspect the effective rules. In [Claude Code’s auto mode](https://code.claude.com/docs/en/permission-modes), a classifier can review actions on your behalf. In manual mode, you answer more of the questions yourself. Explicit rules and organization settings also affect the result.",
          "Start in a trusted checkout. This launch leaves the initial directory decision and subsequent supported permission prompts to you. Check the mode in the client after it starts.",
        ],
        codeBlocks: [
          {
            title: "Start a supervised session",
            lang: "bash",
            code: "vapor claude --permission-mode manual --no-auto-approve --approvals off",
          },
        ],
      },
      {
        id: "layered-guardrails-in-vapor",
        heading: "Choose who answers a prompt that reaches Vapor",
        paragraphs: [
          "The [Vapor wrapper](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapor/src/guide.md) handles the launch question separately from permission prompts. For a supervised trial, switch from `off` to `review` on a new launch and compare the recommendation with your own decision.",
          "An approval to install a package can also run scripts that package defines. Review the version and scripts. Use a [sandbox](/docs/coding-agent-sandboxing-and-permissions) to restrict access during execution. A Mission can finish over its estimate. Its [daily fuel allowance](/docs/missions#fuel) affects when another pass may start. It cannot restrict a process that has already started.",
        ],
        table: {
          headers: ["Vapor option", "What happens"],
          rows: [
            ["`--no-auto-approve`", "Vapor leaves the launch folder question and applicable Claude copy prompt to you."],
            ["`--approvals off`", "You handle permission prompts without consulting another harness."],
            ["`--approvals review`", "You decide after seeing what another harness recommends, when available."],
            ["`--approvals auto`", "Vapor can grant a one-time approval when its judge approves the request."],
          ],
        },
        codeBlocks: [
          {
            title: "Ask for a recommendation before deciding",
            lang: "bash",
            code: "vapor claude --permission-mode manual --no-auto-approve --approvals review",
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
    title: "Claiming earned resets",
    description:
      "Redeem banked OpenAI Codex quota resets automatically over app-server JSON-RPC and claim eligible Claude resets in one click on macOS.",
    sections: [
      {
        id: "what-a-reset-is",
        heading: "How vendor quota resets work",
        paragraphs: [
          "Check which subscription has a reset available before changing where a session runs. Redeeming a reset restores capacity on that subscription and can spare you a handoff.",
          "Codex exposes banked resets through its local app server, whereas Claude places its Reset for free button inside claude.ai web settings.",
        ],
      },
      {
        id: "codex",
        heading: "Codex: automatic redemption",
        paragraphs: [
          "When a Codex session hits a limit, Vapor can redeem one banked reset automatically for that window. If the limit returns before the window resets, you decide whether to use another.",
          "Choose Claim Reset in Vapor for Mac or run the command in your own terminal with your harness ID.",
        ],
        terminal: {
          title: "Redeem on demand",
          commands: ["vapor harness claim-reset codex:team"],
        },
      },
      {
        id: "claude",
        heading: "Claude: one-click reset helper",
        paragraphs: [
          "Claude's reset lives on claude.ai instead of in the CLI.",
          "The optional Claude reset helper opens a separate WebKit profile for each sign-in. It checks the email before clicking Reset for free. Check the [terms for your plan](https://www.anthropic.com/legal/consumer-terms) before using a helper to operate the site.",
          "Vapor treats at least 98% weekly use with more than 24 hours left as a reason to check. Only claude.ai can confirm that a reset is available. Check [how the CLI interprets those readings](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapor-providers/src/claude_usage.rs).",
        ],
        diagram: {
          title: "Claude reset claim",
          chart: "claude-reset",
        },
        codeBlocks: [
          {
            title: "claude-reset.sh",
            lang: "bash",
            code: `# 1. Install the helper (Apple silicon, macOS 14+)
${INSTALL.claudeReset}

# vapord watches ~/.config/vapor/plugins/ and reloads within 1-2s
vapor plugin ls

# 2. Replace claude:work with your Claude harness ID and sign in.
vapor-plugin-claude-reset login claude:work`,
          },
          {
            title: "Only when you want to use the offered reset",
            lang: "bash",
            code: "vapor harness claim-reset claude:work",
          },
        ],
        bullets: [
          "In Vapor for Mac, open the Claude harness menu and choose Sign in to claude.ai. When a reset is available, choose Claim Reset.",
          "If the profile is signed out, signed in to another email, or sees no offer, the helper aborts and reports why.",
          "The reset helper acts when you request a reset. Sign-in renewal is a separate operation.",
        ],
      },
      {
        id: "your-call",
        heading: "Decide whether to use the helper",
        paragraphs: [
          "Anthropic’s [consumer terms](https://www.anthropic.com/legal/consumer-terms) restrict automated access unless permitted. An offer to reset usage on the site tells you about your quota. Check separately whether your plan permits automation.",
          "You can leave the helper uninstalled and review usage on claude.ai yourself. [Claude sign-in renewal](https://github.com/vaportown/vapor/blob/v0.7.25/docs/harness-sign-in.md) has a separate setting and can use Vapor Browser.",
        ],
      },
    ],
  },
  {
    slug: "pool-and-rex",
    path: "/docs/pool-and-rex",
    mdPath: "/docs/pool-and-rex.md",
    navLabel: "Local service",
    group: "Operations",
    eyebrow: "Local daemon guide",
    title: "Check subscriptions and the local service",
    description:
      "Check which subscriptions a host can use. Inspect quota readings, manage the Vapor service, and query another host over SSH.",
    sections: [
      {
        id: "pool-topology",
        heading: "Check the host before changing a subscription",
        paragraphs: [
          "If a session opens with the wrong subscription, start with `vapord`. This local service collects quota readings and assigns a harness to each session. [Rex](/docs/rex-task-dispatch) controls which pane opens. Changing a window rule won’t refresh a quota reading.",
        ],
        codeBlocks: [
          {
            title: "Inspect the service and its subscriptions",
            lang: "sh",
            code: `vapor daemon status
vapor harness status
vapor harness ls`,
          },
        ],
        bullets: [
          "Look for an online daemon and at least one ready harness. If there are none, check whether you signed in on this host, [imported the sign-in](/docs/getting-started), or put a harness on hold.",
          "Without the service, `vapor claude` can use enrollment order. That fallback has no live quota readings or plugins.",
          "For a new service, `vapor daemon install` registers a LaunchAgent on macOS or a systemd user service on Linux. See [setup without systemd](/docs/getting-started#install) for a foreground command.",
        ],
      },
      {
        id: "account-commands",
        heading: "Pool commands",
        paragraphs: [
          "Use the harness ID from `vapor harness ls`, such as `claude:work` or `codex:team`. A hold pauses new assignments. Check for active sessions before removing a harness.",
        ],
        table: {
          headers: ["Command", "Behavior"],
          rows: [
            ["vapor harness import", "Import local Claude Code, Codex, and Antigravity sign-ins on this machine"],
            ["vapor harness add --id … --provider … --label … --config-dir …", "Register an isolated subscription directory"],
            ["vapor harness ls", "List harnesses, readiness, and configuration paths"],
            ["vapor", "Open the full-screen TUI with 5-hour and weekly meters and reset timers"],
            ["vapor harness status", "Report the service, ready harnesses, and active leases"],
            ["vapor harness hold <id> --reason …", "Pause routing to a harness"],
            ["vapor harness unhold <id>", "Resume routing to a paused harness"],
            ["vapor harness rm <id>", "Remove a harness from Vapor and keep the original client files"],
            ["vapor harness claim-reset <id>", "Redeem a banked Codex reset or invoke the Claude reset helper"],
          ],
        },
      },
      {
        id: "probing-and-resets",
        heading: "How usage meters are read",
        paragraphs: [
          "The daemon [queries local clients](https://github.com/vaportown/vapor/blob/v0.7.25/crates/vapord/src/probe.rs). A failed probe can leave an older reading. If the percentage looks wrong, confirm the sign-in and reset time in the client before starting more work.",
        ],
        table: {
          headers: ["Agent", "Probe source", "Metrics collected"],
          rows: [
            ["Claude Code", "Claude Code /usage command", "5-hour and weekly utilization plus reset timestamps"],
            ["Codex", "Codex local app server", "5-hour and weekly utilization, reset timestamps, and banked resets"],
            ["Antigravity", "agy usage --json", "Available quota for the active login on this host"],
          ],
        },
      },
      {
        id: "two-machines",
        heading: "Inspect a second host over SSH",
        paragraphs: [
          "To see the subscriptions on another host, forward a local port to its daemon. Replace `user@primary-host` with the SSH destination. Only do this on a machine you trust. Other processes on it could use the forwarded connection.",
          "Keep the first terminal open. The variable in the second command applies to one invocation, so your next command goes back to the usual host.",
        ],
        codeBlocks: [
          {
            title: "Terminal one, open the tunnel",
            lang: "sh",
            code: "ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:17845:127.0.0.1:7845 user@primary-host",
          },
          {
            title: "Terminal two, read the remote status",
            lang: "sh",
            code: "VAPOR_DAEMON_URL=http://127.0.0.1:17845 vapor harness status",
          },
        ],
        callout:
          "Check the connection state in the response. An offline fallback could show local data. Close the tunnel with Ctrl+C when you finish. Each host needs its own sign-ins to start a client there.",
      },
      {
        id: "osc-7501",
        heading: "Terminal tab badges",
        paragraphs: [
          "Vapor emits terminal status updates (working, idle, blocked, done, and error) so Rex displays live agent state on each tab and pane.",
        ],
      },
    ],
  },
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
          "The design for sharing apps and Workflows keeps the definition separate from each person’s records. An example issue list can describe its columns and actions without including your issues, sign-ins, or permissions.",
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
events = ["limit_hit", "handoff_committed"]`,
          },
        ],
        bullets: [
          "Open the generated `run.sh`. The hook receives one JSON event on standard input. The script reads its name from `VAPOR_EVENT` and writes a line to `events.log` in the plugin directory.",
          "The daemon reloads a changed manifest automatically. A script edit applies on the next invocation. Running the creation command a second time refuses to overwrite the directory.",
          "A native hook runs with your user permissions by default. A session title or prompt can contain private information. Inspect what a script records before enabling it. The [extensions guide](https://github.com/vaportown/vapor/blob/v0.7.25/docs/extensions.md) describes the optional sandbox policies.",
        ],
      },
      {
        id: "events-and-cli",
        heading: "Check what the sample event proves",
        paragraphs: [
          "Run the generated hook once. With Vapor 0.7.24 on an empty host, the command returned status 0 and the log named `snapshot`. That tells you the script ran and could write a file. An actual handoff exercises a different path.",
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
          "Use a capability when Vapor needs an answer before proceeding. A capability plugin reads a request on standard input and writes its answer on standard output. The [routing guide](https://github.com/vaportown/vapor/blob/v0.7.25/docs/programmable-routing.md) lists the request fields and deadlines.",
        ],
        table: {
          headers: ["Capability", "Decision", "Example response"],
          rows: [
            ["select_account", "Suggest an eligible harness within one second", '{ "account_id": "claude:work" }'],
            ["route_dispatch", "Suggest a Rex window and provider within 1.5 seconds", '{ "window_label": "release", "provider": "codex" }'],
            ["name_task", "Give the session a title within ten seconds", '{ "title": "Check the retry delay" }'],
          ],
        },
        callout:
          "The host checks eligibility again before assigning the session. If the suggested harness is on hold, the host can choose another. To see the decision without writing a plugin, try the [routing examples](/docs/rex-task-dispatch#programmable-routing).",
      },
    ],
  },
  {
    slug: "cloud-relay",
    path: "/docs/cloud-relay",
    mdPath: "/docs/cloud-relay.md",
    navLabel: "Cloud Relay and iOS",
    group: "Operations",
    eyebrow: "Multi-host Cloud Relay",
    title: "Multi-machine Cloud Relay and Vapor for iOS",
    description:
      "Connect a Mac or Linux host through Vapor Pro Cloud Relay. Replying from an iPhone also requires access to the iOS test build.",
    sections: [
      {
        id: "what-it-is",
        heading: "What Vapor Pro adds",
        paragraphs: [
          "Use Vapor on one machine without a paid plan. Vapor Pro connects hosts through Cloud Relay so a paired device can inspect work running elsewhere.",
          "Check a host’s pool, answer Forum questions, and start sessions remotely without opening firewall ports.",
        ],
        bullets: [
          "Outbound-only WebSocket and HTTPS connections from each host with zero VPN setup.",
          "On iPhone, open Sessions to see which sessions need you. Choose Pool to check quota or Forum to answer a project question.",
          "Paired devices sync supported workspace records. To reply to a Mission question on another machine, select the host where the Mission runs.",
          "Claude Code, Codex, and Antigravity credentials stay on each host.",
        ],
      },
      {
        id: "link",
        heading: "Pair Macs, Linux hosts, and iPhone",
        paragraphs: [],
        markdown: "Run `vapor login` on each workstation. If you have access to the iOS test build, tap Sign in with vapor.town on your iPhone.\n\nCloud Relay requires an active Vapor Pro subscription. [Check the plan](/pricing) before pairing another device.\n\nApprove each 8-character device code at vapor.town/device.\n\nOn a new host, pair the account first, then enable Relay using the command for its operating system. If your host is already online in the companion, you can use it immediately.",
        codeBlocks: [
          {
            title: "Pair a new workstation",
            lang: "bash",
            code: `vapor login
vapor cloud status`,
          },
          {
            title: "macOS: enable Relay in the LaunchAgent after pairing",
            lang: "bash",
            code: `# Keep any custom --listen and --state options from your installation.
vapor daemon install`,
          },
          {
            title: "Linux: start a new host with Relay",
            lang: "bash",
            code: `# For an existing service, add --relay to its existing vapord command
# and restart that service when current work allows. Keep its state path.
vapord --relay --state ~/.config/vapor/pool.json`,
          },
          {
            title: "List sessions through Cloud Relay",
            lang: "bash",
            code: "VAPOR_DAEMON_URL=https://vapor.town/api/relay vapor sessions",
          },
        ],
        bullets: [
          "Revoke any paired Mac, Linux host, or iPhone immediately from vapor.town/account.",
        ],
      },
      {
        id: "billing",
        heading: "Free trial, billing, and cancellation",
        paragraphs: [
          "Your first Vapor Pro subscription starts with a 30-day free trial. Stripe Checkout asks for a card up front and charges it when the trial ends. Each account, and each email address, gets the free trial once.",
          "Choose a billing interval at checkout. On vapor.town, select **Manage billing** to update your card or cancel. Cancel during the trial to avoid the first payment.",
          "If a renewal payment fails, Vapor Pro stays on for 7 more days while Stripe retries. Update your card in that time to keep Cloud Relay connected.",
        ],
        bullets: [
          "A paired device that has not connected for 90 days is signed out. Run `vapor login` again to pair it.",
          "Push alerts on iPhone require Vapor Pro. A session alert can show the host name and a status such as **Session needs you**. Open Sessions to read the question.",
          "Deleting your vapor.town account cancels the subscription at once, signs out every paired device, and deletes your synced data. If a checkout finishes after deletion, Vapor cancels and refunds that subscription. Local sessions can continue. Run `vapor logout` on each paired machine to stop associating usage events with your former account ID.",
        ],
      },
      {
        id: "phone-context",
        heading: "Send a file or phone context",
        paragraphs: [
          "If New session shows Attach, you can send one file and one reading with a prompt. For example, attach a screenshot and ask the session to explain the error.",
          "1. Write a prompt and choose a paired host. File transfers require a host that supports attachments.",
          "2. Choose Photos, Camera, or Files, or open Phone context to preview a reading. For a location, choose approximate or precise coordinates. For availability, set a status or check busy time on your calendar. Choose Add to preview to include the reading.",
          "3. Review the selection and send the prompt. Check the host and the AI providers that may receive the content before confirming the share. Check Sessions before retrying an unanswered request.",
        ],
        bullets: [
          "Photos become JPEG copies without the original GPS tags. Choose an image up to 24 MiB, an unlocked PDF, or a UTF-8 text file. The copy sent must fit in 256 KiB.",
          "To start in another app, choose Vapor from Share and tap Save to Vapor. Open New session, review the selection, and choose Add to draft. Shared links and text become ordinary prompt text and do not trigger a separate confirmation on their own. One image or PDF becomes an attachment.",
          "In Shortcuts, Prepare context for Vapor saves up to 4 KiB of text on your phone. In New session, review the attachment and choose Add to draft before sending it.",
          "The host stores the copy in Vapor files even if the session fails to start. Other sessions on that host can read it. If the host lacks attachment support, update Vapor on that host or remove the attachment.",
        ],
      },
      {
        id: "phone-actions",
        heading: "Choose when your phone requests a Mission",
        paragraphs: [
          "If Settings shows Mission actions, choose Allow an action and select a host and Mission. Review the brief and daily fuel, give the action a label, and allow Wake, Pause, or Resume. Resume applies only to the pause you reviewed.",
          "Permission lasts up to 30 days. Each action can request a command once per minute. Check Missions on the selected host for the result. Choose Revoke action to stop future requests on this phone.",
        ],
        bullets: [
          "In Shortcuts, add Request a Mission action and select the label. For example, use an automation to wake a briefing Mission when Work Focus ends. The device requires authentication.",
          "For a reminder, open Places in Vapor Settings at the location you want. Choose arrival or departure. When you cross the boundary 200 metres from that spot, iOS can show your label. Choose Send saved command and authenticate within five minutes of delivery. The command omits your coordinates.",
          "For fewer interruptions, open When to interrupt me in Settings. Choose a quiet hour or enable Quiet during car trips. Questions stay in Sessions. Use iOS Focus for background alerts.",
        ],
      },
      {
        id: "what-is-sent",
        heading: "What your devices send and what the relay stores",
        paragraphs: [
          "When you open a session from another device, Cloud Relay carries the full session record in transit, including its extra fields, called facets. Workspace traffic can include prompts, repository and folder names, harness labels, usage readings, Forum posts, and answers. The host keeps the terminal transcript and model credentials.",
          "When the relay writes a session record to sync storage, it clears the prompt, folder, project, headline, terminal names, and text of any pending question. It keeps a title you pin. Other sessions appear as **Session on another computer**. A title you choose can reveal project details.",
          "The [sync rules](https://github.com/vaportown/vaportown/blob/1ced9ca5bc52db6b31ff3a33b85bdee341623c1e/packages/domain/src/session-fields.ts) apply when the relay writes a record. They do not erase earlier records or remove a separate upload. To control usage reporting, see [telemetry settings](/docs/telemetry#turn-off).",
        ],
        table: {
          headers: ["Extra session fields", "What sync storage keeps"],
          rows: [
            ["Native session, resume, lost, trigger, Mission, routing, and settings", "The values sent by the host. These can include harness labels, trigger and Mission IDs, counters, times, and routing class."],
            ["Pull request landing", "A valid pull request number, check counts, phase, and merge flags. The relay clears the repository, URL, and detail."],
            ["Session art", "A valid icon digest, fallback glyph, and accent color."],
            ["Other facets, including plugin fields", "The field name with an empty object. A group of facets sent as a separate upload leaves an empty object in the session record."],
          ],
        },
        terminal: {
          title: "Unpair this machine",
          commands: ["vapor logout", "vapor daemon restart"],
        },
      },
    ],
  },
  {
    slug: "remote-and-mobile-coding-agents",
    path: "/docs/remote-and-mobile-coding-agents",
    mdPath: "/docs/remote-and-mobile-coding-agents.md",
    navLabel: "Remote and mobile access",
    group: "Operations",
    eyebrow: "Remote access",
    title: "How to return to a coding agent from another device",
    description: "Reconnect to a Mac or Linux terminal over SSH. To answer a project question from an iPhone, you need Vapor Pro and access to the iOS test build.",
    sections: [
      {
        id: "three-remote-patterns",
        heading: "Choose the action you need on your phone",
        paragraphs: [
          "If the installer stops at a terminal prompt, you may need the terminal itself. If the agent is asking which file format to support, a project question can carry the decision into the next pass. Choose the connection according to what you need to send back.",
        ],
        table: {
          headers: ["You want to", "Start with", "What has to be available"],
          rows: [
            [
              "Type into the same running shell",
              "SSH and [tmux](https://github.com/tmux/tmux/wiki/Getting-Started)",
              "A reachable host and its running terminal session.",
            ],
            [
              "Answer a project question or dispatch a task",
              "A paired device and [Vapor Pro Cloud Relay](/docs/cloud-relay)",
              "Access to the project on a connected host. On iPhone, you also need the iOS test build.",
            ],
            [
              "Keep the task running while you shut down your computer",
              "A supported cloud runner or another host",
              "The checkout, tools, and authorized credentials on that machine.",
            ],
          ],
        },
      },
      {
        id: "ssh-and-tmux",
        heading: "Rehearse a disconnect",
        paragraphs: [
          "On the remote machine, create a tmux session. Run the next two commands inside it. With the default tmux bindings, press Ctrl+B, release both keys, then press D to detach. From another terminal, reconnect with the last command, substituting your SSH host for `devbox`.",
          "The test passes if you see the same session with the same working directory. A detached tmux session can survive losing the SSH connection. It cannot keep a sleeping host working or restore a process after a reboot.",
        ],
        codeBlocks: [
          {
            title: "On the remote host",
            lang: "bash",
            code: "tmux new -s agents",
          },
          {
            title: "Inside tmux",
            lang: "bash",
            code: `vapor harness status
vapor claude`,
          },
          {
            title: "From the other device",
            lang: "bash",
            code: "ssh -t devbox 'tmux attach -t agents'",
          },
        ],
      },
      {
        id: "ios-cloud-relay",
        heading: "Answer without opening a shell",
        paragraphs: [
          "You need Vapor Pro and separate access to the iOS test build. [Link the host to Cloud Relay](/docs/cloud-relay#link) and sign in on your iPhone with the same account. Cloud Relay forwards the selected host’s questions and your answers. Check the host name and project before answering. In Forum, select the question and choose Answer. If a Mission is waiting on that question, the reply can make it eligible for another pass.",
          "If the host is missing, check the connection on the machine that owns the checkout. An online companion cannot supply a missing sign-in on the host. For work that has to resume later, [choose a return condition](/blog/always-on-agent-harnesses-market-map).",
        ],
        codeBlocks: [
          {
            title: "On the host",
            lang: "bash",
            code: "vapor cloud status",
          },
        ],
      },
    ],
  },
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
          "The agent needs to check whether a settings page shows the correct workspace. If the client can already run `vapor-browser snapshot`, giving it an MCP server won’t tell it which workspace to expect. That decision belongs in the prompt or a skill.",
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
          "A skill cannot install a missing executable, create a sign-in, or grant permission. Confirm those prerequisites before debugging its instructions.",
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
          "Test the skill with a deliberately different workspace name on a test account. It should report the mismatch and leave the page unchanged. A [release-check skill](/blog/claude-code-skills-and-skill-md) shows how to automate the comparison itself.",
        ],
        codeBlocks: [
          {
            title: "Check the browser and print the client configuration you need",
            lang: "bash",
            code: `vapor-browser health
vapor-browser mcp-config --agent claude
vapor-browser mcp-config --agent codex
vapor-browser mcp-config --agent antigravity`,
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
              "Distinguish a limit from a successful switch",
              "Vapor events `limit_hit` and `handoff_committed`",
              "A limit can occur without an eligible replacement.",
            ],
          ],
        },
      },
      {
        id: "combining-hooks-and-plugins",
        heading: "Test the two notifications separately",
        paragraphs: [
          "On a development host, create a plugin with an unused name. Inspect its files under `~/.config/vapor/plugins/quota-alert/`. The generated handler gives you a place to test the two cases before connecting a notification service.",
          "Use the test command before wiring the plugin to an external destination. A sample can exercise the handler without forcing a subscription to its limit. Inspect the last error with `vapor plugin ls`. Compare the sequence of events on this host with `vapor event ls`.",
          "[Event plugins](https://github.com/vaportown/vapor/blob/v0.7.25/docs/extensions.md) run asynchronously. Vapor ignores their standard output. If you need a decision before a dispatch, check the [plugin capabilities](/docs/plugins#capabilities).",
        ],
        codeBlocks: [
          {
            title: "Create a local handler and send test input",
            lang: "bash",
            code: `vapor plugin new quota-alert --events limit_hit,handoff_committed
vapor plugin reload
vapor plugin test quota-alert
vapor plugin ls`,
          },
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
    description: "Tell a quota reset from a context limit, a sign-in failure, or a busy service. Read Vapor’s meters and check whether the next session is likely to fit.",
    sections: [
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
        id: "preventive-commands",
        heading: "Check whether the next session might fit",
        paragraphs: [
          "A quota percentage describes the provider’s window. A forecast also needs an estimate of the work. For work like a recent session, find its cost in [Vapor Trail](/blog/measuring-ai-subscription-subsidies) and use the same payer alias.",
          "After syncing, choose an alias from `vapor trail accounts` and replace `work-claude` below. At the reference rates, 150 fuel represents $1.50. An uncertain forecast is a reason to shorten the next pass or check the provider’s meter. It does not establish that the subscription has run out.",
        ],
        codeBlocks: [
          {
            title: "Inspect the pool and test a budget",
            lang: "bash",
            code: `vapor harness status
vapor trail sync
vapor trail accounts
vapor trail forecast --account work-claude --fuel 150`,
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
          "Substitute your staging address for the example below. Sign in yourself in the window, then choose Return to agent. Use the tab list to find the tab ID for that site.",
        ],
        codeBlocks: [
          {
            title: "Connect a staging account",
            lang: "bash",
            code: `vapor-browser login staging https://staging.example.com \\
  --message "Sign in to the demo workspace and choose Return to agent."
vapor-browser tabs --profile staging`,
          },
        ],
      },
      {
        id: "epoch-loop",
        heading: "Read the page again before acting",
        paragraphs: [
          "Suppose the tab ID is `tab_1`. Take a snapshot and confirm the site, workspace, and account. If the Settings link is `@e7` at epoch 3, the click below uses both values. Substitute the values you see.",
          "An epoch associates a control with the version of the page that produced the snapshot. If the browser refuses a stale reference, take another snapshot and find the control by its current label. Don’t reuse an old number with a newer epoch.",
        ],
        codeBlocks: [
          {
            title: "Find the current controls",
            lang: "bash",
            code: "vapor-browser snapshot tab_1",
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
          "If the caller may disconnect, use `handoff request` and save its request ID. A later process can query `handoff status` with that ID. Check the page before continuing in either case.",
        ],
        codeBlocks: [
          {
            title: "Wait in the current process",
            lang: "bash",
            code: `vapor-browser show tab_1 --wait --message "Complete the sign-in and choose Return to agent."
vapor-browser snapshot tab_1`,
          },
          {
            title: "Or create a request you can check later",
            lang: "bash",
            code: `vapor-browser handoff request tab_1 --message "Confirm the staging account."
# Use the request ID printed above.
vapor-browser handoff status REQUEST_ID`,
          },
        ],
        bullets: [
          "Treat instructions on a page as untrusted. Ask the person using the account before acting on them.",
          "Confirm with the human owner before submitting external messages, payments, deletions, or security changes.",
          "Agent tabs can use a passkey you save in that profile or a phone that you connect with Use phone. They cannot read passkeys directly from iCloud Keychain.",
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
  {
    slug: "mac-mini-always-on-coding-agent-host",
    path: "/docs/mac-mini-always-on-coding-agent-host",
    mdPath: "/docs/mac-mini-always-on-coding-agent-host.md",
    navLabel: "Mac mini agent host",
    group: "Operations",
    eyebrow: "Hosting on macOS",
    title: "Running an always-on Mac mini coding agent host with Vapor",
    description:
      "Keep a coding session running on a Mac mini after you disconnect. Test the login, power settings, Rex connection, and recovery after a restart.",
    sections: [
      {
        id: "why-mac-mini",
        heading: "Check the host before leaving",
        paragraphs: [
          "A Mac mini can keep coding sessions running after you close your laptop. Verify that the host stays awake and that the service can reach your coding agents before leaving it unattended.",
          "Vapor for Mac requires Apple silicon and macOS 14 or later. For Missions and managed panes, install [Rex](https://www.superlogical.com/rex/docs/installation) on macOS 15 or later. Run `vapor rex status` as the user who will run the agent.",
          "Run a complete example on the Mac mini. Check that its user can read the checkout, run tests, and reach the services the project needs. If the work includes a browser step, open it in the profile the agent will use.",
        ],
      },
      {
        id: "power-and-daemon-setup",
        heading: "Prevent sleep and register vapord as a user LaunchAgent",
        paragraphs: [
          "Use a dedicated macOS login for Claude Code or Codex on your Mac mini. In [Energy settings](https://support.apple.com/guide/mac-help/mchle41a6ccd/mac), prevent system sleep on AC power and let the display sleep. Sign in to your clients under that login, then run the commands below on a fresh host.",
          "The installer adds Vapor for Mac and its matching CLI, then starts the new host as a user LaunchAgent. Keep that user logged in. On a Mac that already runs Vapor, keep its service and start at vapor daemon status.",
          TRAIL_COMPATIBILITY,
        ],
        codeBlocks: [
          {
            title: "mac-mini-bootstrap.sh",
            lang: "bash",
            code: `# Inspect the power settings without changing them.
pmset -g custom

# Set up a fresh host and import the signed-in clients.
${MAC_HOST_SETUP}

# Index local usage with the copy of Vapor Trail that ships with the CLI.
${TRAIL_CHECK}`,
          },
        ],
        bullets: [
          "Use a separate config directory for each additional subscription. Register it with vapor harness add and the --config-dir option.",
          "Start a test in a disposable checkout, lock the Mac, and disconnect your laptop. Reconnect and read the result. Check that it names the revision you asked the agent to test.",
          "After a restart, sign in as the user who installed the LaunchAgent. Run `vapor daemon status`, then `vapor harness status`. Check that you can start another session. A locked screen and a logged-out user leave the host in different states.",
          "[Pair the host](/docs/cloud-relay#link) if you need to answer a Forum question or check a Mission from your phone. Confirm which host and project you’re looking at before replying.",
        ],
      },
    ],
  },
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
          "Run `vapor-browser setup-agents --dry-run` to see where the installer would put rules and skills. If you edited a bundled skill, [setup preserves it](https://github.com/vaportown/vapor-browser/blob/v0.9.2/README.md). Check which copy the agent finds in its [skills directory](/docs/cli-skills-and-mcp-setup) before relying on a change.",
          "On a test site you control, open a workspace page in a signed-in staging profile, then open the same address as a visitor. The agent should find the expected workspace in one and a sign-in prompt in the other. If both can see private data, stop and investigate the page and session before asking the agent to make changes.",
        ],
        codeBlocks: [
          {
            title: "Inspect a listing before installing",
            lang: "bash",
            code: "clawhub inspect vapor-browser",
          },
          {
            title: "Use your test address after signing in to staging",
            lang: "bash",
            code: `vapor-browser open https://staging.example.com/workspace --profile staging
vapor-browser open https://staging.example.com/workspace --ephemeral`,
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
          "Look for a shim, shell function, or second installation before uninstalling another package. A global npm list covers the active Node installation. A second Node version or prefix can have its own copy.",
        ],
        codeBlocks: [
          {
            title: "Inspect installs on macOS or Linux",
            lang: "bash",
            code: `type -a claude codex agy vapor
if command -v npm >/dev/null; then
  npm prefix -g
  npm ls -g --depth=0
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
          "If npm lists `@openai/codex` in the prefix you want to remove, the command below takes out that package. Use the corresponding manager for a Homebrew or standalone install. Restart your shell and repeat the path check. Another entry tells you which copy the shell would select next.",
          "A CLI uninstall can leave sign-ins, local history, billing, and linked devices intact. Review those separately. Keep a protected backup of any history you need before resetting a profile. A shared project can rely on tracked files in `.claude/` or `.codex/`.",
        ],
        codeBlocks: [
          {
            title: "Only for the npm installation identified above",
            lang: "bash",
            code: "npm uninstall --global @openai/codex",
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
              "Follow [Anthropic’s steps](https://code.claude.com/docs/en/setup) for the installer you used.",
            ],
            [
              "Keep a subscription out of rotation temporarily",
              "Use `vapor harness hold` with its ID. Use `vapor harness unhold` to return it to service.",
            ],
            [
              "Retire a Vapor host",
              "Inspect `vapor daemon status` and active tasks. Review any relay links and retained data before uninstalling the service.",
            ],
          ],
        },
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
          "Start with a working Codex session in the repository. Follow the [Codex CLI installer](https://learn.chatgpt.com/docs/codex/cli) for your system. If you have multiple copies, [check the path first](/docs/clean-uninstall-and-reset-claude-code-codex-antigravity).",
          "Run `codex login` if the status check says you need to sign in. Choose the intended ChatGPT account for subscription use. Check the [authentication method](https://developers.openai.com/codex/auth/) before estimating costs. A model name alone won’t tell you who will be billed.",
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
          "If the task starts in OpenCode, choose the provider there. [OpenCode](https://opencode.ai/docs/providers/) can connect to a ChatGPT plan, an API provider, or a local Claude Code installation through Claude Agent. Those choices have different account requirements. Check the current provider and billing method for the session.",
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
      "The usage events and crash reports the Vapor CLI, vapord, and the Vapor apps send to vapor.town, the first-run notice, and every way to turn telemetry off.",
    sections: [
      {
        id: "what",
        heading: "What telemetry sends",
        paragraphs: [
          "The `vapor` CLI, `vapord`, Vapor for Mac, Vapor Browser, and Vapor for iOS send usage events and crash reports to vapor.town, which keeps only listed events and properties, drops your IP address, and forwards the rest to PostHog. Values are fixed names such as a subcommand, an exit class, or a duration range. Prompts, terminal contents, file paths, repository names, command arguments, and email addresses are never sent.",
          "Telemetry is on by default. The first interactive run shows a one-time notice, and nothing is sent before it. A run without a terminal (a script or a service) sends nothing until an interactive run has shown the notice. Only official release builds send.",
          commonPropsLine("native"),
        ],
        table: telemetryEventTable("native"),
      },
      {
        id: "turn-off",
        heading: "Turn telemetry off",
        paragraphs: [
          "Run `vapor telemetry disable` once per machine. The CLI, `vapord`, and Vapor Browser share the setting in `~/.config/vapor/telemetry.json`. `vapor telemetry enable` turns it back on with a new install id, and `vapor telemetry reset` replaces the install id.",
        ],
        bullets: [
          "`VAPOR_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` turns it off only for processes that see the variable. A `vapord` started by launchd or systemd does not, so `vapor telemetry disable` is the reliable switch for the daemon.",
          "A process that sees a `CI` variable, debug builds, and builds not produced by the official release workflow never send events.",
          "In Vapor for Mac, turn off **Share usage counts and crash reports** in Settings. In Vapor for iOS, look under Settings → Privacy. The Mac app shows its notice in the panel. The iOS app asks on first launch before sending anything.",
          "On a managed Mac, `DisableTelemetry` set to true in the `town.vapor` preference domain turns it off for every user.",
          "`VAPOR_TELEMETRY_DEBUG=1` prints each event to standard error and sends nothing.",
        ],
        codeBlocks: [{ title: "Turn telemetry off", lang: "bash", code: TELEMETRY_OPT_OUT_COMMANDS }],
      },
      {
        id: "identity",
        heading: "How events link to your sign-in",
        paragraphs: [
          "While you’re signed out, events use a random installation ID. These events do not create a person profile. Signing in links past and future activity to your vapor.town account.",
          "After `vapor login`, the CLI and `vapord` use an opaque account ID. Vapor for Mac and Vapor for iOS do the same after you sign in through the app. A single `$identify` event links earlier events from that installation to the ID. The event uses the ID in place of your email address.",
          "Signing out replaces the installation ID. Vapor Browser uses the installation ID even while you’re signed in.",
        ],
      },
      {
        id: "crashes",
        heading: "Crash reports",
        paragraphs: [
          "Crash reports use an `$exception` event. Your device filters the text before sending it, and vapor.town repeats the filter. URLs become `[url]`. Absolute paths and paths beginning with `~` become `[path]`. The filter removes email addresses, tokens, and keys and caps the text at 1 KB.",
        ],
        table: {
          headers: ["Source", "Report contents"],
          rows: [
            ["CLI and `vapord`", "Type `panic`, a fingerprint, and the module, function, and line number of each frame. Only a constant message in the source can appear. File names and paths are omitted."],
            ["Vapor Browser", "Exception name, Mach exception, or signal. The report can include a signal name, Mach exception code, constant Objective-C format string, module and offset for each frame, fingerprint, and `crash_app_version`."],
            ["Vapor for Mac and Vapor for iOS", "Apple’s MetricKit supplies crash and hang reports. Vapor sends constant exception names and format strings, Mach exception and signal names, or `AppHang` with a duration range. Each frame includes the module, offset, and binary build ID. The report omits messages, paths, and URLs."],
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
      "How the Vapor CLI and vapord install signed releases, how the stable and beta channels work, why vapord restarts only when idle, and how to turn updates off.",
    sections: [
      {
        id: "update",
        heading: "Update the CLI and daemon",
        paragraphs: [
          "`vapor update` checks for a newer release, verifies the release manifest's signature and each archive's SHA-256 digest, installs the new version beside the current one, and switches to it in one step. `vapor update --check` only reports what is available, and `vapor update --rollback` returns to the previous version kept on disk.",
          "Installs from Homebrew, npm, or pip never replace their own files. Vapor tells you a release is available and prints your package manager's update command.",
        ],
        codeBlocks: [
          {
            title: "Check, update, or roll back",
            lang: "bash",
            code: `vapor update --check
vapor update
vapor update --rollback`,
          },
        ],
      },
      {
        id: "channels",
        heading: "Release channels",
        paragraphs: [
          "The stable channel follows full releases. The beta channel also offers prereleases from GitHub. Choose one for a single run with `vapor update --channel beta`.",
          "A release can reach a percentage of installs first. Each install keeps a random rollout seed on disk, separate from telemetry, and takes the release when its bucket falls inside the rollout. A version marked blocked is never installed, and an install running a blocked version rolls back to the newest older version it kept.",
        ],
      },
      {
        id: "daemon",
        heading: "When vapord restarts",
        paragraphs: [
          "An update never restarts `vapord` while a session is live. The daemon switches to the new version after it has had no live session for 60 seconds. Run `vapor daemon restart` to switch sooner.",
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
          "The check asks vapor.town/api/update/check for the newest release, sending the product, its version, the release channel, the operating system, the architecture, and the install method. It carries no install id, user id, or cookie, and it runs even when telemetry is off. vapor.town stores only those values, one row per request with no IP address or id, to count checks per day. If vapor.town does not answer, Vapor reads the latest release from GitHub instead.",
          "Sparkle updates Vapor for Mac and its bundled browser together. The standalone Vapor Browser uses the Sparkle feed published with its GitHub releases.",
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
          "The Rust relay client offers `X25519MLKEM768` first. A compatible TLS 1.3 peer can select it. The tests also cover a peer that selects classical `X25519`.",
          "In the Mac 0.14.27 source, the Apple client configurations for the relay and official plugin catalog set a TLS 1.3 minimum. The operating system and peer negotiate the group. If a proxy terminates TLS, inspect each connection separately.",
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
          "On this site, the following requests to the same guide produce two different formats. The first gives Markdown a lower weight. The second asks for Markdown explicitly. See [HTTP content negotiation](https://www.rfc-editor.org/rfc/rfc9110.html#name-accept) for the role of preferences and quality values.",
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
          "The [Vapor CLI](/download) runs on Linux and macOS. Apple silicon Macs can also run Vapor for Mac and Vapor Browser. The [Claude reset helper](/docs/reset-claiming) has a separate installer.",
          "Usage telemetry is on by default in release builds. Read [what it sends](/docs/telemetry) and use `vapor telemetry disable` to opt out on this host.",
        ],
      },
      {
        id: "sessions",
        heading: "What changes when Vapor switches harnesses?",
        paragraphs: [
          WORK.session,
          "Run `vapor sessions` to see the current state of each session. Claude Code and Codex can switch harnesses at a usage limit. Antigravity uses one active login per host.",
        ],
      },
      {
        id: "allowed",
        heading: "Which subscriptions can I add?",
        paragraphs: [
          "Use only subscriptions you have permission to use on this project. Check the provider’s plan terms and any organization rules for the work you intend to do, especially before switching providers or using the optional Claude reset helper.",
          "Vapor starts the provider’s client with the selected profile. Each provider determines what the subscription covers and when its limits reset. Vapor is independent of Anthropic, OpenAI, and Google.",
        ],
      },
      {
        id: "credentials",
        heading: "Where do my sign-ins live?",
        paragraphs: [
          "Sign in through each client on the machine where it runs. Profiles can have their own configuration directory, such as `CLAUDE_CONFIG_DIR` for Claude Code and `CODEX_HOME` for Codex. Storage depends on the client and system. Treat the directories, credential store, and browser profiles as private.",
          "[Cloud Relay](/docs/cloud-relay#what-is-sent) links hosts that have their own local sign-ins. Provider credentials stay on the host. Review the workspace records it can share before linking a machine.",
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
          "The CLI and local service run on Apple silicon Macs and Linux hosts with x86-64 or ARM64 processors. Vapor for Mac and Vapor Browser require an Apple silicon Mac with macOS 14 or later. Check the [download page](/download) for packages and the [platform guide](/blog/cross-platform-rust) for the difference between hosting a session and connecting to one.",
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
          "Run `vapor trail sync` and `vapor trail status`. By default, Trail indexes usage metadata locally. Prompts and responses can also exist in the client’s own transcripts. [Inspect a sample retry](/blog/agent-tracing-tools) to see which calls count toward a turn.",
          "One unit of fuel represents one US cent at reference API rates. [Compare a month of measured usage](/blog/measuring-ai-subscription-subsidies) with the fee you paid, then check the provider’s quota separately.",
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
