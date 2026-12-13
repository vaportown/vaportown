// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CLI_VERSION, MAC_CLI_VERSION, MAC_VERSION } from "./product";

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

export const CLI_DOCTOR_NOTE = "Check vapord, Rex, and Vapor Browser. Read the service statuses in the JSON. The command can exit successfully even if a service is offline.";

export const HOST_STATUS_NOTE = "If the tunnel closes, the list can come from this machine even when the status says online. Confirm the list on the other host before relying on it. Press Ctrl+C in the first terminal to close the tunnel. Sign in separately on each host where you start clients.";

export const CLI_STATUS_COMMANDS = ["vapor --version", "vapor daemon status"] as const;
export const CLI_VERSION_NOTE = `These examples use CLI and host ${CLI_VERSION}. The Vapor for Mac ${MAC_VERSION} installer selects ${MAC_CLI_VERSION} for both when you pass --with-vapor.`;
export const CLI_FIRST_SESSION = "vapor claude --no-auto-approve --approvals off --permission-mode default";
export const CLI_LAUNCH_NOTE = `On a direct launch with CLI and host ${CLI_VERSION}, the client you name starts first. Default settings can approve the working directory and enable automatic permission review.`;

export const LAND_WATCH = "After pushing, start the watch from your Vapor session.";
export const LAND_MERGE = `With CLI and host ${CLI_VERSION}, you can authorize that watch to merge. Pass the reviewed change’s full URL to`;
export const LAND_MERGE_COMMAND = "vapor land --merge <url>";
export const LAND_TARGET_NOTE = "Without a target, Vapor asks GitHub for the pull request on the current branch. If two forges share a repository path and change number, manage those reviews on the forges. They can share one local watch.";
export const REX_DISPATCH = 'vapor dispatch --provider codex "Check migration 17"';
