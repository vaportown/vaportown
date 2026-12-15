// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CLI_VERSION, INSTALL, IMPORT_SIGN_INS, LINUX_FOREGROUND, LOCAL_BIN_PATH } from "./product";

// One copy button or Markdown fence per step. Later steps need a result from
// the person or the previous command, sometimes in a different terminal.
export const BROWSER_HANDOFF_NOTE = "Replace TAB_ID with the ID you inspected. Choose Return to agent to finish or Cancel to stop the handoff. Continue only if the status is done. Take a fresh snapshot and verify the site and signed-in identity.";

export const BROWSER_EXAMPLES = [
  {
    id: "open",
    label: "Open a tab",
    title: "Open your staging site",
    note: "Replace the example URL with a site you control. Keep the tabId from the response.",
    command: "vapor-browser open https://console.example.com --profile work",
    copyEventTarget: "browser_agent",
  },
  {
    id: "inspect",
    label: "Inspect",
    title: "Check the site before signing in",
    note: "Replace TAB_ID with the tabId from open. Check the URL and the sign-in prompt in the snapshot.",
    command: "vapor-browser snapshot TAB_ID",
    copyEventTarget: "browser_agent",
  },
  {
    id: "handoff",
    label: "Sign in",
    title: "Hand the tab to the person",
    note: BROWSER_HANDOFF_NOTE,
    command: 'vapor-browser show TAB_ID --wait --message "Sign in and choose Return to agent."',
    copyEventTarget: "browser_handoff",
  },
] as const;

export const HOST_STATUS_EXAMPLES = [
  {
    title: "Terminal one, open the tunnel",
    note: "Replace user@primary-host with the SSH destination running vapord. Use a trusted machine. Other local processes can reach the host through this tunnel.",
    command: "ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:17845:127.0.0.1:7845 user@primary-host",
  },
  {
    title: "Terminal two, read the remote status",
    note: "Leave the first terminal open. The second command selects the remote host for one status check.",
    command: "VAPOR_DAEMON_URL=http://127.0.0.1:17845 vapor harness status",
  },
] as const;

// claim[cli.daemon]
// Keep alternatives in separate copy buttons. The foreground process occupies its terminal.
export const CLI_SETUP = {
  install: {
    title: "Install the CLI",
    lang: "bash",
    code: `${INSTALL.cliShort} &&
${LOCAL_BIN_PATH} &&
vapor --version`,
  },
  check: {
    title: "Check for a running service",
    lang: "bash",
    code: "vapor daemon status",
  },
  managed: {
    title: "Start the service on macOS or Linux with systemd",
    lang: "bash",
    code: "vapor daemon install",
  },
  foreground: {
    title: "Start the service in the foreground on Linux",
    lang: "bash",
    code: LINUX_FOREGROUND,
  },
  import: {
    title: "Import sign-ins in the first terminal",
    lang: "bash",
    code: IMPORT_SIGN_INS,
  },
} as const;

export const CLI_FIRST_SESSION = "vapor claude --no-auto-approve --approvals off --permission-mode default";
export const CLI_LAUNCH_NOTE = `On a direct launch with CLI and host ${CLI_VERSION}, the client you name starts first. Default settings can approve the working directory and enable automatic permission review.`;
