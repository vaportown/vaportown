// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Use one verified version for the setup script, its app selection, and the disk image.
export const MAC_VERSION = "0.14.44";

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

// claim[cli.quick-install]
export const HOST_FIRST_RUN = `${LOCAL_BIN_PATH} &&
vapor --version &&
vapor daemon install &&
${IMPORT_SIGN_INS}`;

// claim[cli.commands]
export const CLI_HOST_SETUP = `${INSTALL.cli} &&
${HOST_FIRST_RUN}`;

// claim[cli.daemon]
export const CLI_QUICK_SETUP = `${INSTALL.cliShort} &&
${HOST_FIRST_RUN}`;

export const CLI_QUICK_HOSTS = "macOS or Linux with a systemd user session";
export const CLI_QUICK_NOTE = "Sign in to your coding client first. On a new host, this command installs Vapor, starts the service, and imports your sign-ins.";
export const CLI_RECOVERY = "If the health check fails, follow the service setup guide.";
export const CARGO_NEXT = "Start the service and import your sign-ins";

// claim[cli.cargo]
export const CARGO_NOTE = "With stable Rust, build the CLI and daemon from the default branch. Cargo skips Vapor Trail. Use the CLI installer if you want the matching Trail companion.";

// claim[mac.install]
export const MAC_INSTALL_NOTE = "On a new Mac, sign in to your coding agent first. This command installs the app and CLI, starts the local service, and imports your sign-ins. Vapor for Mac includes Vapor Browser.";

// claim[mac.install]
export const MAC_OPEN_NOTE = "If Vapor is running, finish dictation, save your work, and quit Vapor. Open Vapor from Applications in Finder.";

// claim[mac.install]
export const MAC_FIRST_RUN = "Open the disk image and drag Vapor.app to Applications. Open Vapor from there and choose Install in Terminal if the service is missing. In the welcome window, choose Find on this Mac if your harness list is empty.";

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
export const CLI_VERSION = "0.7.34";
export const MAC_LOGINS_SECTION = "accounts";
export const MAC_LOGINS_PATH = `/docs/mac-app#${MAC_LOGINS_SECTION}`;
export const MAC_DMG_URL = `${REPOS.mac}/releases/download/v${MAC_VERSION}/Vapor-${MAC_VERSION}-macos.dmg`;
export const MAC_CLI_VERSION = "0.7.34";
export const MAC_BROWSER_VERSION = "0.9.2";
export const CLI_SOURCE = `${REPOS.vapor}/blob/v${CLI_VERSION}`;
export const PINNED_CLI_INSTALL = installScript(
  `https://raw.githubusercontent.com/vaportown/vapor/v${CLI_VERSION}/scripts/install.sh`,
  `VAPOR_VERSION=v${CLI_VERSION} sh`,
);
export const CUMULUS_VERSION = "0.16.0";
// claim[tools.cumulus.install]
export const CUMULUS_RUST = "1.90";
// claim[tools.cumulus.install]
export const CUMULUS_RELEASE = `${REPOS.cumulus}/releases/tag/v${CUMULUS_VERSION}`;
export const VLINT_VERSION = "0.9.4";
export const VLINT_RELEASE = `${REPOS.vlint}/releases/download/v${VLINT_VERSION}/vaportown-vlint-${VLINT_VERSION}.tgz`;

// claim[cli.continuation]
export const CONTINUATION_NOTE = "Vapor can ask the agent to continue once per eligible transient API failure. The first wait is 15 seconds. Typing after the failure cancels that attempt.";

export const HANDOFF_DESCRIPTION = "See what happens at a Claude Code or Codex usage limit, which messages can reach the next session, and when Vapor stays on the original harness.";
// claim[cli.handoff]
export const HANDOFF_SUMMARY = "The local JSON handoff can include terminal output and up to 20 recent messages from you and the agent.";
// claim[cli.claude-reset]
export const CLAIM_RESET_NOTE = "Request a banked Codex reset or an eligible Claude reset. Check your usage after submitting a request.";
// claim[cli.rotation]
export const ROTATION_CHECK = "Vapor checks that the replacement is ready before stopping the original session. If the original resumes work, Vapor cancels the switch.";

export const HOME = {
  title: "Run your swarm.",
  summary: "Run Claude Code, Codex, and Antigravity across your subscriptions. When Claude Code or Codex hits a usage limit, Vapor can start a fresh session in the same terminal pane.",
  terms: "Free on macOS 14+ (Apple silicon) and Linux · Source available under FSL-1.1-MIT",
} as const;

export const CLI = {
  title: "Keep working in the same terminal pane",
  summary: "Vapor starts Claude Code, Codex, or Antigravity on an eligible subscription. At a Claude Code or Codex limit, a replacement session can pick up the work in your terminal.",
} as const;

export const BROWSER = {
  title: "Share a staging sign-in across coding agents",
  summary: "Sign in to a named WebKit profile on your Mac. Agents can share that sign-in across tabs, and you can take over for two-factor authentication.",
} as const;

export const DOWNLOAD = {
  title: "Install Vapor and import your sign-ins",
  // claim[cli.platforms]
  summary: "Install Vapor on the machine that will run Claude Code, Codex, or Antigravity. Sign in to the agent on that machine first. If Vapor runs there, keep its service and update through your original installer.",
  // claim[cli.platforms]
  windows: `Vapor ${CLI_VERSION} has no native Windows installer. From Windows, connect over SSH to an Apple silicon Mac or a Linux host and run the CLI commands there.`,
  // claim[ios.access]
  phone: "To answer a Forum question from an iPhone, you need access to the iOS test build and Vapor Pro. Leave the paired host awake and connected.",
  // claim[cli.doctor]
  doctor: "Read the service status and harness counts in the report. The command can exit successfully when a service is offline.",
  // claim[mac.browser]
  browser: "Vapor for Mac includes Vapor Browser. Use these commands to install the standalone app and start its service on an Apple silicon Mac with macOS 14 or later.",
  // claim[mac.install]
  mac: "On a new host, this command installs the app and CLI, starts the local service, and imports your sign-ins.",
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
