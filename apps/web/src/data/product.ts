// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Use one verified version for the setup script, its app selection, and the disk image.
export const MAC_VERSION = "0.14.112";

// Wait for curl's exit status before handing any bytes to the interpreter.
// The subshell keeps the script out of the caller's environment.
function installScript(url: string, run = "sh") {
  return `(
  installer=$(curl -fsSL ${url}) &&
  test -n "$installer" &&
  printf '%s\\n' "$installer" | ${run}
)`;
}

const browserInstaller = "https://raw.githubusercontent.com/vaportown/vapor-browser/main/scripts/install.sh";

/** Install commands and shared facts, so every page and guide quotes the same thing. */
export const INSTALL = {
  cumulus: "brew install vaportown/tap/cumulus",
  mac: installScript(
    `https://raw.githubusercontent.com/vaportown/vapor-mac/v${MAC_VERSION}/scripts/install.sh`,
    `sh -s -- --version ${MAC_VERSION} --with-vapor --start-new-host`,
  ),
  cli: installScript("https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh"),
  cliShort: installScript("https://vapor.town/install.sh"),
  cargo: "cargo install --git https://github.com/vaportown/vapor.git vapor vapord",
  browser: installScript(browserInstaller),
  browserWithoutRules: installScript(browserInstaller, "sh -s -- --no-agent-rules"),
  claude: installScript("https://claude.ai/install.sh", "bash"),
  antigravity: installScript("https://antigravity.google/cli/install.sh", "bash"),
} as const;

export const LOCAL_BIN_PATH = 'export PATH="$HOME/.local/bin:$PATH"';

// claim[cli.daemon]
export const LINUX_FOREGROUND = "~/.local/bin/vapord --state ~/.config/vapor/pool.json";

// claim[cli.daemon]
export const IMPORT_SIGN_INS = `vapor daemon status &&
  vapor harness import &&
  vapor harness status`;

// claim[mac.install]
export const MAC_HOST_SETUP = `${INSTALL.mac} &&
${LOCAL_BIN_PATH} &&
${IMPORT_SIGN_INS}`;

// Leave stdin attached to the terminal for Vapor. A failed or empty download
// must stop here, even when an older executable is on PATH.
// claim[cli.quick-install]
export const CLI_QUICK_SETUP = `(setup=$(curl -fsSL https://vapor.town/install.sh) &&
  sh -c "\${setup:?}" sh --open)`;

export const CLI_QUICK_HOSTS = "Apple silicon Mac or Linux";

// claim[cli.cargo]
export const CARGO_NOTE = "With stable Rust, build the CLI and daemon from the default branch. Cargo skips Vapor Trail. Use the CLI installer if you want the matching Trail companion.";

// claim[mac.install]
export const MAC_OPEN_NOTE = "If Vapor is running, finish dictation, save your work, and quit Vapor. Open Vapor from Applications in Finder.";

// claim[browser.install]
export const BROWSER_SETUP = `${INSTALL.browser} &&
${LOCAL_BIN_PATH} &&
vapor-browser service install &&
vapor-browser health`;
export const BROWSER_INSTALL_NOTE = "The installer adds rules for the coding agents it finds. To skip those changes, replace | sh with | sh -s -- --no-agent-rules in the installer.";

// claim[trail.commands]
export const TRAIL_CHECK = `vapor trail --version
vapor trail sync
vapor trail status`;
export const TRAIL_MONTH = 'vapor trail fuel --month "$(date -u +%Y-%m)"';
// claim[trail.install]
export const TRAIL_COMPATIBILITY = "Use the Vapor Trail version bundled with your host. Trail saves its place in each log so the next sync can pick up where it left off. Before updating a standalone Trail job, check the parser revision on every host that shares the index. An older parser may be unable to resume sync.";

export const REPOS = {
  vapor: "https://github.com/vaportown/vapor",
  mac: "https://github.com/vaportown/vapor-mac",
  browser: "https://github.com/vaportown/vapor-browser",
  music: "https://github.com/vaportown/vapor-music",
  forum: "https://github.com/vaportown/vapor-forum",
  trail: "https://github.com/vaportown/vapor-trail",
  cumulus: "https://github.com/vaportown/cumulus",
  spec: "https://github.com/vaportown/vapor-spec",
  vlint: "https://github.com/vaportown/vlint",
  diagrams: "https://github.com/vaportown/vapor-diagrams",
} as const;

// claim[browser.commands]
export const BROWSER_COMMANDS = "Use the CLI or an MCP client to inspect a page, hand a sign-in back to the person, and replay a workflow by name.";

// claim[cli.forum]
export const FORUM_CLAIM_NOTE = "A host accepts one active claim per work item. Only the issuing host can change a timed claim. If two sessions claim work in the same file, the claim receipt can flag the overlap. Both sessions can edit the file.";

// Current CLI citations follow the source used for review. Keep dated examples pinned.
export const CLI_VERSION = "0.7.44";
// OpenCode shipped after the general CLI examples. Check it against its own release.
export const OPENCODE_CLI_VERSION = "0.7.82";

// claim[cli.opencode]
export const OPENCODE = {
  title: "OpenCode with Ollama or OpenRouter",

  summary: `On macOS or Linux, use Vapor CLI ${OPENCODE_CLI_VERSION} to run a model on this computer with Ollama or pay per request through OpenRouter. OpenCode runs outside the subscription pool, so Vapor won’t switch subscriptions at a limit.`,
  status: "vapor opencode status --json",
} as const;
// watch[tools.spec.title]
export const CLI_SPEC_COMMIT = "dc685c7f4b174b7ec11b23c8fcc3be060a9b96a2";
export const MAC_LOGINS_SECTION = "accounts";
export const MAC_LOGINS_PATH = `/docs/mac-app#${MAC_LOGINS_SECTION}`;
export const MAC_DMG_URL = `${REPOS.mac}/releases/download/v${MAC_VERSION}/Vapor-${MAC_VERSION}-macos.dmg`;
export const MAC_CLI_VERSION = "0.7.81";
export const MAC_BROWSER_VERSION = "0.13.9";
export const CLI_SOURCE = `${REPOS.vapor}/blob/v${CLI_VERSION}`;
export const PINNED_CLI_INSTALL = installScript(
  `https://raw.githubusercontent.com/vaportown/vapor/v${CLI_VERSION}/scripts/install.sh`,
  `VAPOR_VERSION=v${CLI_VERSION} sh`,
);
export const CUMULUS_VERSION = "0.18.2";
// claim[tools.cumulus.install]
export const CUMULUS_RUST = "1.90";
// claim[tools.cumulus.install]
export const CUMULUS_RELEASE = `${REPOS.cumulus}/releases/tag/v${CUMULUS_VERSION}`;
export const VLINT_VERSION = "0.10.0";
export const VLINT_RELEASE = `${REPOS.vlint}/releases/download/v${VLINT_VERSION}/vaportown-vlint-${VLINT_VERSION}.tgz`;

// claim[cli.continuation]
export const CONTINUATION_NOTE = "Vapor can ask the agent to continue once per eligible transient API failure. The first wait is 15 seconds. Typing after the failure cancels that attempt.";

export const HANDOFF_DESCRIPTION = "See what happens at a Claude Code, Codex, or Antigravity usage limit, which messages can reach the next session, and when Vapor stays on the original harness.";
// claim[cli.handoff]
export const HANDOFF_SUMMARY = "The local JSON handoff can include terminal output and up to 20 recent messages from you and the agent.";
// claim[cli.claude-reset]
export const CLAIM_RESET_NOTE = "Request a banked Codex reset or an eligible Claude reset. Check your usage after submitting a request.";
// claim[cli.rotation]
export const ROTATION_CHECK = "Vapor checks that the replacement is ready before stopping the original session. If the original resumes work, Vapor cancels the switch.";

export const HOME = {
  title: "Run Claude Code, Codex, and Antigravity from one screen",
  preview: {
    label: "Vapor 0.8 preview",
    summary: "Vapor runs in the Rex terminal and shows which agents need you. Follow a flaky upload test from the first prompt to the fix.",
    action: "See prereleases",
    url: "https://github.com/vaportown/vapor/releases",
    stable: "Install the stable release",
  },
  summary: "Work with Claude Code, Codex, Antigravity, and OpenCode side by side.",
  terms: "Free Mac app and CLI. The CLI also runs on Linux.",
  // spec[ref platform.tier.one-table]
  // claim[platform.plans]
  planned: "We plan to bring the desktop app to Windows and Linux and the mobile app to Android.",
} as const;

export const CLI = {
  title: "Keep working in your terminal",
  start: "When Vapor asks, choose Find and import to add your sign-ins. Then start your agent from your project folder.",
  summary: "Start Claude Code, Codex, Antigravity, or OpenCode right from your project folder.",
  switching: "With Claude Code, Codex, or Antigravity, Vapor can switch subscriptions at a usage limit in the same terminal.",
} as const;

export const BROWSER = {
  title: "Give your agents their own browser",
  // claim[browser.session]
  point: "Two buttons say Export. In a session on your Mac, point to the one you mean and add it to your reply.",
  summary: "Ask an agent to check a site on your Mac. Take over the tab to sign in or enter a verification code, then hand it back.",
} as const;

export const DOWNLOAD = {
  title: "Download Vapor",
  // claim[cli.platforms]
  summary: "The Mac app includes Vapor Browser and can install the CLI for you. You can also get the CLI on its own for macOS or Linux.",
  // claim[pro.local]
  local: "Use Vapor for free on one computer. You pay for your AI plan separately.",
  // claim[pro.sync]
  hosting: "Vapor Pro helps cover the cost of hosting Cloud Relay. Paired devices use it for remote access and to sync supported workspace records.",
  // claim[mac.install,mac.browser]
  mac: "Drag Vapor.app from the disk image to Applications and open it. Vapor Browser comes with the app. If you need the CLI, choose Install in Terminal.",
  cliHosts: "Apple silicon Mac · Linux x86-64 or ARM64",
  // claim[cli.quick-install,trail.install]
  cli: "Run the command in your terminal to install and open Vapor. The CLI includes Vapor Trail to track session usage.",
  // claim[trail.install]
  trail: "See how much a session used and compare it with your subscription.",
  // claim[cli.platforms]
  windows: "From Windows, connect over SSH to a Mac or Linux computer running Vapor. Run the CLI on that computer.",
  // claim[access.iphone-beta]
  betaLabel: "Request iPhone beta access",
  // claim[access.iphone-beta]
  beta: "Testing is free on any plan. Sign in to submit or withdraw your request. Invitations aren’t guaranteed.",
  // claim[ios.access]
  phone: "The iOS test build uses Vapor Pro for remote access. Keep your paired computer awake and online.",
  // claim[rex.placement]
  macRex: "Opening a pane from the menu bar also requires Rex on macOS 15 or later.",
} as const;

// claim[trail.commands]
export const TRAIL_PAYERS = "vapor trail accounts";
// claim[trail.commands]
export const TRAIL_PAYER_TOTAL = "vapor trail fuel --account work-claude";
// claim[trail.commands]
export const TRAIL_PAYER_LOOKUP = `${TRAIL_CHECK}
${TRAIL_PAYERS}`;
// claim[trail.commands]
export const TRAIL_PAYER_STEP = "Find your subscription in `meters`. Replace `work-claude` with its `account` value. If the list is empty or the ID is missing, continue only if you can verify the payer another way.";
// claim[trail.commands]
export const TRAIL_FORECAST_EXAMPLE = "vapor trail forecast --account work-claude --fuel 150";
// claim[trail.commands]
export const TRAIL_FEE_EXAMPLE = `${TRAIL_PAYER_TOTAL} --month 2026-11 --fee 200`;
