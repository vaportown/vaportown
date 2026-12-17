// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { DocPage } from "@vaportown/contracts";
import { IPHONE_BETA_PATH } from "../lib/auth-return";
import { SETUP } from "./guide-setup";
import { CLI_SETUP, HOST_STATUS_EXAMPLES } from "./terminal-examples";
import { checkBrowserHandoff } from "./browser-handoff";
import { CLI_SOURCE, MAC_LOGINS_SECTION, MAC_VERSION, MAC_CLI_VERSION, MAC_BROWSER_VERSION, BROWSER_INSTALL_NOTE, BROWSER_SETUP, MAC_HOST_SETUP, MAC_OPEN_NOTE, TRAIL_CHECK, TRAIL_COMPATIBILITY } from "./product";
import { PAIRING_ACCESS, TRIAL_SUMMARY } from "./plan-features";

export const MAC_GUIDES: readonly DocPage[] = [
  {
    slug: "mac-app",
    path: "/docs/mac-app",
    mdPath: "/docs/mac-app.md",
    navLabel: "Vapor for Mac",
    group: "Overview",
    eyebrow: "Desktop and mobile",
    title: "Vapor for Mac",
    description:
      "Send a prompt from the desktop or menu bar. Return to a session, recover a draft, or choose the Mac that can read your files.",
    sections: [
      {
        setup: [SETUP.mac],
        id: "install-app",
        heading: "Install and launch",
        paragraphs: [
          "On an Apple silicon Mac running macOS 14 or later, use the menu bar to check meters and open the session window to check progress. To start a local session from the menu bar, install Rex on macOS 15 or later.",
          "Sign in to Claude Code, Codex, or Antigravity on this Mac before running the setup commands. The installer puts `Vapor.app` in `/Applications`. The `--with-vapor` option adds the CLI and daemon to `~/.local/bin`. On a new host, `--start-new-host` starts the service.",
          `The Vapor for Mac ${MAC_VERSION} installer selects CLI and daemon ${MAC_CLI_VERSION} when you pass \`--with-vapor\`.`,
          "If the CLI and daemon in `~/.local/bin` match the requested release or a newer stable release, the installer keeps both.",
          "The script installs the app first. If you see `versions differ` or `installation is incomplete`, host setup stops. Use the original installer or package manager to restore `vapor` and `vapord` from the same release.",
        ],
        terminal: {
          title: "Apple silicon, macOS 14+",
          commands: [MAC_HOST_SETUP],
        },
        bullets: [
          MAC_OPEN_NOTE,
          "Click Vapor in the menu bar to open the panel. For keyboard access, open Settings, then General, and find Shortcut. Choose Option-Space, record a shortcut, or use the menu bar alone. If another launcher uses Option-Space, pick a different shortcut.",
          "In the panel footer, choose Open App or press ⌘O to open the full desktop window. You can also Option-click the menu bar icon.",
          "If `vapor daemon status` reports `unreachable`, the commands stop before import. [Start the service and import your sign-ins](/docs/getting-started#start-service), then open Vapor from Applications.",
          "In the app, choose Start Service in setup if the service is stopped. If it’s missing, choose Install in Terminal and follow the instructions.",
          "On macOS 15 or later, choose Install Rex in the menu bar checklist to launch sessions from the panel. Once the service and Rex are ready, choose Find on this Mac if you have no logins yet. The welcome window can show this action earlier.",
          "On macOS 14, use the [terminal commands to import sign-ins](/docs/getting-started#import-sign-ins). Start a session with `vapor claude`, `vapor codex`, or `vapor agy`. You can follow the session from the Mac app.",
        ],
      },
      {
        id: "keep-awake",
        heading: "Keep a Mac working with the screen off",
        paragraphs: [
          // claim[mac.power]
          "In the menu bar panel, turn on Keep awake and leave Keep unlocked off. Vapor asks macOS to prevent idle sleep while the app runs. The display can sleep, and you can lock the screen before walking away.",
          "Keep unlocked appears only when Keep awake is on. It makes a separate request to keep the display on. The default is off. If macOS refuses either request, the panel shows Unavailable beside that control.",
          "Check the computer that runs the session. A Mac showing a session from a Linux host can’t keep the Linux machine awake. For a [Mac mini](/docs/mac-mini-always-on-coding-agent-host#power-and-daemon-setup), test a disconnect with the screen locked before leaving work unattended.",
        ],
      },
      {
        id: "desktop-window",
        // claim[mac.prompts]
        heading: "Find a session in the Mac window",
        paragraphs: [
          "You asked which test covers a duplicate order. Press ⌘O in the menu bar panel, then ⌘K. Search for `duplicate order`. The session grid can match words in the prompt even when the title says “Checkout tests.”",
          "Use the Up and Down arrows to select a session. Press Return to read the answer or review a permission request. If the session has a Rex pane, press ⌘⇧R to work in that terminal.",
          // claim[mac.navigation]
          "Check Pinned, Sessions, and Recent for a match. The grid and menu bar show activity such as “Reading files” alongside the latest turn summary when the local host supplies one.",
          "For older work, choose Archived in the footer. Under Older sessions, choose Show older to read previews from a connected host. Your filter applies to the previews. Only sessions you archived have an Unarchive action.",
        ],
        table: {
          headers: ["Shortcut", "Action"],
          rows: [
            ["Arrow keys or J / K", "Move between cells when the grid has focus"],
            ["Return", "Move into the selected session’s panel"],
            ["⌘K", "Filter by title, prompt, project, or harness"],
            ["⌘P", "Pin or unpin the selected session"],
            ["⌘N", "Focus the prompt above the grid"],
            ["⌘3", "Open Forum"],
            ["⌘,", "Open Settings"],
          ],
        },
        bullets: [
          "While the window is open, the Dock badge counts sessions waiting for you.",
          "In the menu bar panel, click a session to open it in Vapor. Option-click a session with a Rex pane to open it in Rex.",
        ],
      },
      {
        id: "reply",
        // claim[mac.session-input]
        heading: "Continue the same session",
        paragraphs: [
          "For a session running on this Mac, Reply and Queue require the default local connection and a host running 0.7.35 or later. They aren’t available over Cloud Relay or for Mission passes. If the controls are missing, reply in the session’s terminal. **Logins** in Settings shows when an installed update is waiting for active sessions or jobs to finish.",
        ],
        bullets: [
          "Open the session in the window, or choose **Reply…** or **Queue…** in the menu bar to open its editor. The prompt above the grid starts a new session.",
          "Type one line in the session, such as `Which test covers refunds?`. At an empty prompt, choose **Reply** to send it.",
          // claim[browser.session]
          "To show your agent which button you mean, [point to it in Vapor Browser](/docs/vapor-browser#point-to-an-element) and add it to your reply.",
          "While the agent works, choose **Queue** to wait up to one hour for an empty prompt. Choose **Cancel** while the message is queued.",
          "If you see **Checking delivery…**, wait for the result. If it says **Unconfirmed**, choose **Check status** and look in the terminal before sending again.",
          "In the session window, select the question title to answer it. It may appear under **Request in Vapor** or **Requests in Vapor**. Answer terminal questions in the terminal. For **Request unavailable**, check **Requests** in the Vapor menu.",
          "For a single permission, return to the terminal that asked. In the session window, **Vapor Approve** controls automatic approvals for that session. Your coding client keeps its own approval settings.",
        ],
      },
      {
        id: "recent-prompts",
        // claim[mac.prompts]
        heading: "Recover a draft or reuse the last prompt",
        paragraphs: [
          "To ask about duplicate refunds instead of duplicate orders, press ⌘N, open **Recent prompts**, and expand a preview. Choose **Expand prompt** for more room to edit.",
        ],
        bullets: [
          "Under **Unsent draft**, choose **Use draft** to resume writing.",
          "Under **Last sent**, choose **Use a copy** to edit the previous prompt. Check the project, attachments, and destination before sending.",
          "To follow up on the original answer, [continue the same session](/docs/mac-app#reply).",
        ],
        callout:
          "Opening a draft sends nothing. If you lost the reply after pressing ⌘↩, [check whether the session started](/docs/mac-app#check-launch) before sending another copy.",
      },
      {
        id: "send-a-task",
        heading: "Start a session",
        paragraphs: [
          // claim[mac.dispatch]
          "Type or dictate a prompt. For example, `@api Which test covers a duplicate order?` selects the api project. Replace `api` with your project name. Without a project name, Vapor tries to match the prompt to a project.",
          "Choose a model or leave it on Auto. Press ⌘↩ to send. Vapor picks an eligible harness, opens or reuses a pane in Rex, and launches the agent.",
        ],
        bullets: [
          "Starting a pane requires the Vapor service and Rex on macOS 15 or later. Without Rex, you can check quota and start sessions in Terminal with `vapor claude` or `vapor codex`.",
          "Look under **Needs you** in the menu bar panel for sessions waiting on a permission, question, or sign-in.",
        ],
      },
      {
        id: "choose-a-mac",
        // claim[mac.prompts]
        heading: "Which Mac can read the file?",
        paragraphs: [
          "You’re on a laptop. The repository is on a Mac mini. You want the agent to compare a failing test with a log in Downloads on the laptop. The agent needs both the checkout and the log on the machine that runs the test.",
          // claim[mac.attachments]
          "Connect to the service on this Mac. The **+** button adds a local path to the prompt. You can also paste or drop a file, folder, or image. Cloud Relay can route that prompt back to this Mac. Selecting another Mac with the file attached blocks the send.",
        ],
        bullets: [
          "To run on the laptop, open the project there and choose the laptop in the Mac picker.",
          "To run on the mini, remove the laptop attachment. If you can share the log, put a copy on the mini, name its path in the prompt, and select the mini.",
          "With one Mac listed, Vapor selects it automatically. With several Macs connected, choose a Mac before requesting a specific model or Ultra. For a prompt without attachments, use Auto with Ultra off to let Vapor choose.",
          "If you have access to the iOS test build, you can [send a file copy](/docs/cloud-relay#phone-context) from your iPhone to a host paired through Vapor Pro Cloud Relay.",
        ],
      },
      {
        id: "check-launch",
        // claim[mac.recovery]
        heading: "Find out whether a prompt started a session",
        paragraphs: [
          "You press ⌘↩ to run a test, but the Mac never receives a reply. The agent may have started. Look for the session in Vapor and Rex before sending the prompt again.",
          "Open the failed prompt on the Mac that sent it. Check the original destination, then use the action available for that request.",
        ],
        table: {
          headers: ["Action", "What it does", "When to use it"],
          rows: [
            ["Check launch", "Asks the host about the original request without opening another pane.", "Try Check launch first when it appears for a request on this Mac. The host needs a record of the launch."],
            ["Retry", "Sends the same prompt again.", "Fix the reported failure first, such as a stopped service."],
            ["Send again", "Makes a new request. The first one may also start.", "Check the destination and Rex. Continue only if you can accept a second session."],
            ["Edit draft", "Returns the prompt to the composer.", "Finish recording and empty the composer first. Editing cannot cancel a request that reached the host."],
          ],
        },
        callout: "A second session can spend quota and edit the same files. If the first session appears, open it and check the test result there.",
      },
      {
        id: "archive-a-session",
        // claim[mac.archive]
        heading: "Archive a session after the work stops",
        paragraphs: [
          "Archiving can close a Rex pane. To keep a test running, leave the session in the grid. When you’re ready to close the session, select it and press ⌘⌫.",
          "If the session is starting or working, Vapor offers **Stop**. Choose it only if you want to interrupt the work. Wait for the session to stop, then press ⌘⌫ again. If the host asks you to answer a question or close the original pane in Rex, do that before retrying.",
          "Vapor moves the session into **Archived** after the host confirms closure. Choose **Archived** in the footer or press ⌘⇧A. **Unarchive** restores the entry to the grid on this Mac. The process stays closed.",
        ],
      },
      {
        id: MAC_LOGINS_SECTION,
        heading: "Logins and reset times",
        paragraphs: [
          "Click the gear in the session window footer to open Settings. Choose Logins to see the usage windows reported by each provider. Each meter shows the percentage left.",
          // claim[pool.cooldown]
          "After a session hits a limit, Vapor sets the cooldown from reset times across the harness and its models. If an exhausted window has a future reset, Vapor uses the latest such reset. Otherwise, Vapor waits until the next reset or one hour, whichever comes first. A sign-in problem or a manual hold can outlast the cooldown.",
        ],
        table: {
          headers: ["Indicator", "Meaning"],
          rows: [
            ["Ready", "A login can be ready before the first usage reading."],
            ["Limit reached", "A usage window has run out of quota."],
            ["Reset time", "Reset times use your Mac’s time zone. In the menu bar panel, hover over a meter to see when it resets."],
            ["Last reading", "Check the age of the reading. The provider may have reset the limit since then."],
            ["Awaiting new reading", "The previous window ended. Vapor shows Unknown until the next reading."],
            ["Cooldown", "A session hit a limit. The five-hour and weekly windows can have quota left."],
            ["In use", "The managed Codex profile is busy. Vapor shows a count only when it has active sessions."],
            ["Active sessions", "Sessions currently running on this subscription"],
            ["Previous login", "A signed-out Codex login. It does not count toward the number of logins ready to start a session."],
            ["Claim reset", "Ask the host to redeem a banked Codex reset or an eligible Claude reset"],
            ["Check for reset", "Can redeem a Claude offer. Choose it only when you want to use one."],
            ["Sign in to claude.ai", "For Claude reset checks, open Manage in the menu bar panel on the Mac with that login."],
            ["Manage", "Pause routing, Resume routing, or Remove login"],
            ["Use any Claude login", "Choose this under Manage to open your draft with its attachments. Vapor picks an eligible Claude login when you send."],
          ],
        },
      },
      {
        id: "add-account",
        heading: "Add a login",
        paragraphs: [
          "Connect to the host on this Mac. In Settings, choose Logins. Choose Find on this Mac to import your Claude Code, Codex, or Antigravity sign-ins.",
          "For another subscription, choose Add login and select Claude or Codex. You can give the login a name, such as `work`. Choose Sign in and finish in your browser.",
        ],
        callout:
          "Antigravity keeps one login per Mac. Signing in again with `agy` replaces that login. Choose Find on this Mac to use it in Vapor.",
      },
      {
        id: "activity-and-settings",
        heading: "Notifications and diagnostics",
        paragraphs: [
          "In Settings, choose Tools for Apps, browser tabs, and extensions.",
          "Enable macOS notifications in Settings to hear about quota limits, session handoffs, available resets, and sessions waiting on you, or sign in to Vapor Pro to switch between paired Macs and Linux hosts.",
        ],
        bullets: [
          "In Settings, choose General and expand Local connection, model files, and diagnostics. Choose Copy diagnostics to copy a redacted health snapshot.",
          "Run `vapor doctor --json` in Terminal to inspect the CLI report. Check each service’s status in the JSON. The command can exit successfully when a service is offline.",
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
        setup: [SETUP.browser],
        id: "install-browser",
        heading: "Install and launch",
        paragraphs: [
          `Vapor for Mac ${MAC_VERSION} includes Vapor Browser ${MAC_BROWSER_VERSION}. To open it, press ⌘⇧B in the panel or choose Open VaporBrowser in the View menu.`,
          "Vapor Browser runs on Apple silicon Macs with macOS 14 or later. Use the commands below if you want a separate installation.",
          // claim[browser.install]
          "The setup commands replace the background service. Save your work, finish or cancel handoffs, and close Browser tabs and windows first.",
          "The standalone installer puts VaporBrowser.app in ~/Applications and links `vapor-browser` in ~/.local/bin by default.",
          "Open Vapor Browser from ~/Applications to see your browsing history. Choose a request under Needs you to finish a step in the agent’s tab.",
          BROWSER_INSTALL_NOTE,
          "The desktop window has its own website data. Signing in there does not sign an agent into a named profile.",
        ],
        terminal: {
          title: "Apple silicon, macOS 14+",
          commands: [BROWSER_SETUP],
        },
      },
      {
        id: "point-to-an-element",
        // claim[browser.session]
        heading: "Point to an element on your Mac",
        paragraphs: [
          // claim[browser.session]
          "Your page has two Export buttons. To show your agent which one to change, open the session in Vapor’s main window on the Mac running it. Look for **Reply** or **Queue**.",
        ],
        bullets: [
          // claim[browser.session]
          "Choose **Open browser**, paste the address, and choose **Open link**. If a tab is listed, choose **Open tab** to check the page. With several tabs, choose the site name first. Private tabs can’t be attached.",
          // claim[browser.session]
          "Once the page loads, choose **Point to element…** in Vapor. Click the button to highlight it without pressing it. You can also move with the arrow keys and press Space to select. The picker skips text fields and embedded frames.",
          // claim[browser.session]
          "Check the highlight and choose **Use in prompt**. Back in Vapor, type “Make this label easier to read.” Review the selection and choose **Reply**. If the agent is working, choose [Queue](/docs/mac-app#reply). **Remove** drops the selection and keeps your text.",
          // claim[browser.session]
          "To refer to the page as a whole, choose **Use in prompt** in the session. If you’ve already picked an element, remove it from the draft and choose **Use tab**.",
          // claim[browser.session]
          "If the agent asks which button you mean, open the session in **Needs you** on your Mac. Choose **Pick element…**, then point and choose **Send selection**. **Cancel** tells the agent you stopped without sharing an element.",
          // spec[impl session.switch.same-session]
          // claim[browser.session]
          "The tab stays with this session when Vapor switches subscriptions. If the page changes and the selection expires, choose **Remove** in your draft. Use **Point again…** or **Point to element…** to pick a new target.",
        ],
      },
      {
        id: "sign-in",
        heading: "Sign in once per profile",
        paragraphs: [
          "Choose a profile name for each sign-in. The sign-in window shows the profile and site. If the site sends a link by email, choose Open link and paste it in the same window. If a security key or passkey fails, you may see Open externally. It opens the page in another browser with a separate sign-in.",
          "Replace the example address with your own. Verify the site and identity, sign in, and choose Return to agent. Cancel can return exit code zero. The script lists profiles only when the handoff reports `done`.",
        ],
        codeBlocks: [
          {
            title: "sign-in.sh",
            lang: "bash",
            code: `(
${checkBrowserHandoff('vapor-browser login work https://console.example.com --message "Sign in to the work console and choose Return to agent."')}
  vapor-browser profiles
)`,
          },
        ],
      },
      {
        id: "passkeys",
        // claim[browser.commands]
        heading: "Use a passkey in an agent tab",
        paragraphs: [
          // claim[browser.commands]
          "After you enter your password, a site may ask for a passkey. Keep the agent tab visible on your Mac. In [standalone Vapor Browser 0.12.7](https://github.com/vaportown/vapor-browser/releases/tag/v0.12.7), phone passkeys are on by default.",
          // claim[browser.commands]
          "**Use passkey** in the tab means the site sent a [conditional request](https://www.w3.org/TR/credential-management-1/#dom-credentialmediationrequirement-conditional). Choose it to review the sign-in. Even one saved passkey needs your approval here. Returning control cancels the request.",
          // claim[browser.commands]
          "A shop can [embed a sign-in service](https://www.w3.org/TR/webauthn-3/#sctn-iframe-guidance) and give it permission to request a passkey. Check both site names on the prompt. Approve only if you recognize both. Embedded sign-in requires your approval every time.",
          // claim[browser.commands]
          `**Using Vapor for Mac ${MAC_VERSION}?** Its [bundled Browser ${MAC_BROWSER_VERSION}](https://github.com/vaportown/vapor-browser/blob/v${MAC_BROWSER_VERSION}/README.md#passkeys) supports embedded sign-in. The **Use passkey** button needs the standalone service. Opening the desktop app leaves the agent tab on its original service.`,
          // claim[browser.commands]
          "For a passkey on your phone, choose **Use phone** when the prompt appears. Turn on Bluetooth, scan the QR code with your phone, and approve on the phone. Once the site confirms sign-in, choose **Return to agent**. If you turned off phone passkeys, choose **Enable phone passkeys** in desktop Settings.",
          // claim[browser.commands]
          "**No QR code?** A site can check for passkey support without requesting a passkey. Only a request can open the prompt. Try **Back** if available and choose another sign-in method if the site offers one. If the same step repeats, choose **Cancel**.",
          // claim[browser.phone]
          "The **iPhone** button starts [tab sharing](/docs/vapor-browser#iphone-tab) so you can tap and scroll. Stop sharing to use a passkey on your Mac.",
          // claim[browser.install]
          "**Switching from the bundled service?** Save your work, finish or cancel handoffs, and close Browser tabs and windows before you run the [standalone setup](/docs/vapor-browser#install-browser). Waiting for an update won’t switch installations.",
          // claim[browser.install]
          "**Which version runs the tab?** Run `vapor-browser check-updates`. The first line shows the CLI version. For conditional sign-in, look for 0.12.5 or later beside **Running service** before asking your agent to open a new tab.",
          // claim[browser.install]
          "The 0.12.7 CLI lists a pending version beside **Service update waiting to install**. If you see **update status unavailable**, the health check confirmed only the running version.",
          // claim[browser.install]
          "If the standalone service is waiting for an update, save your work, close Browser tabs and windows, and pause requests for at least a minute. Check the running version again before you retry.",
          // claim[browser.commands]
          "When you save a passkey to an agent profile, the main page can reuse it for a regular sign-in without asking if it is the only matching passkey. The page must have the same origin that saved it. Keep sites that require your approval each time out of that profile.",
          // claim[browser.commands]
          "Agent tabs cannot use iCloud Keychain or a hardware security key directly. Signing in through **Open externally** leaves the agent profile signed out.",
        ],
      },
      {
        id: "connect-agents",
        heading: "Connect CLI and MCP agents",
        paragraphs: [
          "If your agent can run shell commands, start with `vapor-browser health`. Run `vapor-browser skill` to see the commands it can use.",
          "For MCP, choose your client below. The command prints a configuration snippet and the location to edit. Merge the configuration snippet with the servers you already use. Leave out the notes that begin with `#`.",
          // watch[mcp.settings]
          "For Claude Code, the printed command adds the server for you alone in the current project. To share it with the project, merge the JSON snippet into [`.mcp.json`](https://code.claude.com/docs/en/mcp).",
          // claim[browser.install]
          "For [Antigravity](https://antigravity.google/docs/mcp/), use `.agents/mcp_config.json` in the workspace root to limit the change to that project. Use `~/.gemini/config/mcp_config.json` to make the server available across projects. [Vapor Browser 0.12.7](https://github.com/vaportown/vapor-browser/releases/tag/v0.12.7) prints both paths and leaves both files untouched.",
        ],
        table: {
          headers: ["Agent", "Configuration command"],
          rows: [
            ["Claude Code", "vapor-browser mcp-config --agent claude"],
            ["Codex CLI", "vapor-browser mcp-config --agent codex"],
            ["Antigravity", "vapor-browser mcp-config --agent antigravity"],
            ["OpenCode", "vapor-browser mcp-config --agent opencode"],
            ["Cursor", "vapor-browser mcp-config --agent cursor"],
            ["Windsurf", "vapor-browser mcp-config --agent windsurf"],
            ["Zed", "vapor-browser mcp-config --agent zed"],
            ["Goose", "vapor-browser mcp-config --agent goose"],
            ["Any HTTP MCP client", "vapor-browser mcp-config --agent generic --url http://127.0.0.1:7846"],
          ],
        },
      },
      {
        id: "commands",
        heading: "Use the CLI and MCP tools",
        paragraphs: [
          "Open tabs, inspect pages, and replay workflows from the CLI or an MCP client. The table lists CLI commands. Replace the example URL with a test site you control.",
          "Run `vapor-browser snapshot <tabId>` with the tab ID returned by `open`. The result gives each control a reference like @e7 and reports the page version. Pass that version with `--epoch` when you click or type. To wait for content, supply a nonempty `--selector` or `--text` that appears on your test page. Use the latest snapshot for each action. Keep the tab open to teach the workflow below.",
          // claim[browser.output]
          "In standalone Vapor Browser 0.12.7, if the JSON from `snapshot <tabId> --json` or `logs <tabId>` exceeds 256 KiB, look for `truncated`. Read the file at `spillPath` to get the full result. The preview contains up to 16 KiB. The file can contain page text and console messages. With `snapshot <tabId> --json --out <file>`, the CLI writes to the file you choose and returns its path and size.",
          // watch[browser.output]
          "If the CLI cannot save the file, the command exits with status 1 and returns `error` in place of `spillPath`. Save a copy of the logs before you run `logs <tabId> --clear`. The daemon clears its buffer before the CLI saves the result.",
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
            title: "Open your test site",
            lang: "bash",
            code: "vapor-browser open https://console.example.com --profile work",
          },
          {
            title: "Wait for a main element if open returned tab_1",
            lang: "bash",
            code: "vapor-browser wait tab_1 --selector main",
          },
          {
            title: "Inspect the tab if open returned tab_1",
            lang: "bash",
            code: "vapor-browser snapshot tab_1",
          },
        ],
      },
      {
        id: "workflows",
        heading: "Handing off prompts and teaching workflows",
        paragraphs: [
          "When the site asks you to sign in, run `vapor-browser show tab_1 --wait` with the ID of your tab. Complete the step and choose Return to agent (⌘↩). The page stays open. Choose Cancel to hide the window and tell the agent you stopped.",
          "Check the site and signed-in identity in the snapshot before teaching. If you cancel or see no snapshot, stop.",
          "Use a persistent profile to record up to 32 clicks and edits on one HTTPS or localhost page. Actions take effect as you demonstrate them. Choose Start teaching and click a harmless control on a test page. Choose Return to agent to save the sequence or Cancel to discard the recording.",
          "A saved recording returns `learned`. Check the listed workflow, profile, and site before replaying it. The replay below assumes a click with no text inputs. Click the indicated control yourself during replay.",
        ],
        codeBlocks: [
          {
            title: "Return to the signed-in tab",
            lang: "bash",
            code: `(
${checkBrowserHandoff('vapor-browser show tab_1 --wait --message "Complete sign-in and choose Return to agent."')}
  vapor-browser snapshot tab_1
)`,
          },
          {
            title: "Teach one click and inspect the saved workflow",
            lang: "bash",
            code: `(
${checkBrowserHandoff("vapor-browser teach tab_1 --as check-staging")}
  vapor-browser capabilities tab_1
)`,
          },
          {
            title: "Replay after checking the saved workflow",
            lang: "bash",
            code: "vapor-browser run tab_1 check-staging",
          },
          {
            title: "Close the test tab when you finish",
            lang: "bash",
            code: "vapor-browser close tab_1",
          },
        ],
      },
      {
        id: "iphone-tab",
        // claim[browser.phone]
        heading: "Share a tab with your iPhone",
        paragraphs: [
          // claim[browser.phone]
          `If your agent needs a meeting time, you can pick one on your iPhone. The page stays open on your Mac. You’ll need macOS 26 or later, Vapor Pro with [Cloud Relay](/docs/cloud-relay), and [separate access to the iPhone test build](${IPHONE_BETA_PATH}) on iOS 26 or later.`,
          // claim[browser.phone]
          `Use Vapor Browser ${MAC_BROWSER_VERSION} and the Vapor service ${MAC_CLI_VERSION} on your Mac. In a handoff window for an HTTPS page in a saved profile, choose **iPhone**.`,
          // claim[browser.phone]
          "On your iPhone, open **Settings → Connected Macs**. Tap **Vapor Browser** under your Mac. The first time, choose **Scan pairing code** and point the camera at your Mac. Tap the code in the preview and confirm it’s you.",
          // claim[browser.phone]
          "Check the site on your Mac and choose **Share tab**. On your iPhone, tap **Open shared tab** and confirm it’s you. After pairing, you can also open the session in **Needs you**. If its tab is shared, tap the row that names your Mac, such as **Open shared tab on Mac Studio**.",
          // claim[browser.phone]
          "Tap or scroll to make your choice. Use your Mac for typing, sign-in forms, and embedded pages.",
          // claim[browser.phone]
          "Choose **Return to agent** and confirm to let the agent continue. **Stop sharing** leaves the agent waiting for you on the Mac. Sharing lasts up to 10 minutes. It ends if you use the Mac window or put the iPhone app in the background. To share again, choose **iPhone** on your Mac.",
        ],
      },
      {
        id: "who-can-call",
        heading: "How local profiles stay protected from other websites",
        paragraphs: [
          "A process that controls a profile can act with that profile’s cookies. Keep the default loopback listener and give access only to processes you trust.",
        ],
        bullets: [
          "Accepts commands only on your Mac at 127.0.0.1:7846 by default.",
          "Blocks requests from open Safari or Chrome tabs by rejecting browser Origin and cross-site Sec-Fetch-Site headers.",
          "Blocks disguised domain names pointing at 127.0.0.1 (DNS rebinding) by rejecting foreign Host headers.",
          "By default, a non-loopback listener requires authentication. For a managed service, use `--auth-token-file`. A foreground `vapor-browser serve` process also accepts `VAPOR_BROWSER_SERVE_TOKEN`.",
        ],
      },
      {
        id: "limits",
        heading: "Engine trade-offs and limits",
        paragraphs: [
          "Vapor Browser uses macOS WebKit (WKWebView). Chromium-only pages, Chrome extensions, and DevTools performance traces are unsupported.",
        ],
        bullets: [
          "The default limit is 16 tabs. At capacity, Vapor Browser picks the least recently used unprotected tab for eviction. Visible, minimized, busy, and handoff tabs stay open.",
          "Unprotected tabs become eligible for cleanup after 30 idle minutes. To change these defaults, set `--max-tabs` and `--idle-ttl` when installing the service.",
          "Pass `--ephemeral` to `open` for a disposable tab.",
        ],
      },
    ],
  },
];

export const REX_DOC: DocPage = {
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
        "If `vapor claude` cannot reach the service, it can use the local pool. This fallback uses saved readings and the sessions in this process.",
        "If the health line says `ok`, keep that process. A foreground daemon can answer requests on Linux even if the service line says `not installed`. On a new host, [choose one startup method](/docs/getting-started#start-service).",
      ],
    },
    {
      id: "choosing-a-harness",
      heading: "Why did Vapor choose the busier subscription?",
      paragraphs: [
        "Suppose two healthy Claude harnesses have the same priority and qualify for the same model. One has used 35% of its five-hour quota and the other is untouched. By default, `vapord` prefers the first. At 90% usage in that window, it prefers the untouched harness.",
        "The ranking also considers time until reset and active sessions. A missing quota reading alone does not rule out a harness. To spread work across subscriptions, set `VAPOR_DRAIN_STRATEGY=spread` when starting `vapord`.",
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
          ["vapor harness claim-reset <id>", "Request a banked Codex reset or an eligible Claude reset"],
        ],
      },
    },
    {
      id: "probing-and-resets",
      heading: "How usage meters are read",
      paragraphs: [
        `The daemon [queries local clients](${CLI_SOURCE}/crates/vapord/src/probe.rs). A failed probe can leave an older reading. If the percentage looks wrong, confirm the sign-in and reset time in the client before starting more work.`,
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
          code: HOST_STATUS_EXAMPLES[0].command,
        },
        {
          title: "Terminal two, read the remote status",
          lang: "sh",
          code: HOST_STATUS_EXAMPLES[1].command,
        },
      ],
      callout:
        "The CLI checks the connection before it asks for the list. If the tunnel closes between those requests, the CLI can show local data under `vapord (online)`. Confirm the list on the other host before relying on it. Press Ctrl+C in the first terminal when you finish. Each host needs its own sign-ins to start a client there.",
    },
    {
      id: "osc-7501",
      heading: "Terminal tab badges",
      paragraphs: [
        "Vapor emits terminal status updates (working, idle, blocked, done, and error) so Rex displays live agent state on each tab and pane.",
      ],
    },
  ],
};

export const REMOTE_GUIDES: readonly DocPage[] = [
  {
    slug: "cloud-relay",
    path: "/docs/cloud-relay",
    mdPath: "/docs/cloud-relay.md",
    navLabel: "Cloud Relay and iOS",
    group: "Operations",
    eyebrow: "Multi-host Cloud Relay",
    title: "Multi-machine Cloud Relay and Vapor for iOS",
    description:
      "Connect a Mac or Linux host through Vapor Pro Cloud Relay. Answering a Forum question on iPhone also requires access to the iOS test build.",
    sections: [
      {
        id: "what-it-is",
        heading: "What Vapor Pro adds",
        paragraphs: [
          "Use Vapor on one machine without a paid plan. Vapor Pro connects hosts through Cloud Relay so a paired device can inspect work running elsewhere.",
          "Check a host’s pool, answer Forum questions, and start sessions remotely without opening firewall ports.",
        ],
        bullets: [
          "Each host opens outbound WebSocket and HTTPS connections to the relay.",
          "On iPhone, open Sessions to see which sessions need you. Choose Logins to check quota or Forum to answer a project question.",
          "Paired devices sync supported workspace records. To reply to a Mission question on another machine, select the host where the Mission runs.",
          PAIRING_ACCESS,
        ],
      },
      {
        id: "link",
        heading: "Pair Macs, Linux hosts, and iPhone",
        paragraphs: [
          "Cloud Relay requires an active Vapor Pro subscription. [Check your plan](/pricing) before pairing another device.",
          "Run `vapor login` on each workstation you want to pair. The iOS companion is in testing. If you have access, tap Sign in with vapor.town on your iPhone.",
          "At [vapor.town/device](/device), compare the two groups of four characters with the code on the device you’re pairing. Approve the code for that device.",
          "On the workstation, run `vapor cloud status`. Find the device under `Devices`. A device can be paired while the service that runs your sessions is offline.",
          "To disconnect a paired device immediately, [revoke it in your account](/account). A paired device that has not connected for 90 days needs a new sign-in. On a workstation, run `vapor login` again. On iPhone, tap Sign in with vapor.town.",
        ],
        codeBlocks: [
          { title: "Pair a workstation", lang: "bash", code: "vapor login" },
          { title: "Check the device list after approval", lang: "bash", code: "vapor cloud status" },
        ],
      },
      {
        id: "start-relay",
        heading: "Connect the host that runs your sessions",
        paragraphs: [
          "If the host appears online in the companion, [check the session list](/docs/cloud-relay#check-relay). Otherwise, choose one way to start `vapord` on that host.",
          "With the default settings, `vapor daemon install` writes a LaunchAgent on macOS or a systemd user service on Linux. After pairing, both include `--relay`. A new installation shares status and usage. Installing again replaces the service definition and restarts `vapord`. Wait for work to finish first.",
          "If you manage the service yourself, add `--relay` to your own startup command and restart the service when work allows. Keep your `--listen` and `--state` settings.",
          "On Linux without a systemd user session, run the foreground command in a second terminal and leave it open. If a foreground process is running, wait for work to finish and stop it before starting another.",
        ],
        codeBlocks: [
          { title: "Start a managed service after pairing", lang: "bash", code: CLI_SETUP.managed.code },
          { title: "Start a paired Linux host in the foreground", lang: "bash", code: "~/.local/bin/vapord --relay --state ~/.config/vapor/pool.json" },
        ],
      },
      {
        id: "check-relay",
        heading: "Check the session list from another device",
        paragraphs: [
          "Leave a session open on the host. On a paired iPhone, choose the host and open Sessions. From another paired workstation, run the command below. The relay address applies to this command only.",
          "A host sharing status shows “Session on another computer” and declines remote actions. To let a paired device start sessions or read their content, run `vapor daemon install --relay-content` on the host when it’s idle. The service restarts. Run `vapor daemon install --no-relay-content` to return to status only.",
          "With content sharing on, [choose the host that can read the files](/docs/mac-app#choose-a-mac) to start another session from a Mac. To reopen the original conversation, select its entry in Sessions.",
          "Look for the session you left open. If the host is offline, run `vapor daemon status` on that host. A healthy local service can answer while the relay is disconnected. Check that the service started with `--relay` and that the host is awake.",
        ],
        codeBlocks: [
          {
            title: "Read the session list through Cloud Relay after pairing",
            lang: "bash",
            code: "VAPOR_DAEMON_URL=https://vapor.town/api/relay vapor sessions",
          },
        ],
      },
      {
        id: "billing",
        heading: "Free trial, billing, and cancellation",
        paragraphs: [
          TRIAL_SUMMARY,
          "A prior subscription tied to your sign-in or email address can rule out a trial. If Vapor can’t confirm eligibility, you can review the price before starting a paid plan.",
          // claim[mac.plan]
          "On your Mac, open Settings and choose General. Sign in to vapor.town to see the price or a trial offer. If you have Pro, choose **Manage plan** to open billing and devices in your browser.",
          "Choose a billing interval at checkout. On vapor.town, select Manage billing to update your payment method or cancel.",
          "If a renewal payment fails, Vapor Pro stays on for 7 more days while Stripe retries. Update your card in that time to keep Cloud Relay connected.",
        ],
        bullets: [
          "Push alerts on iPhone require Vapor Pro. Session alerts on iPhone can show the host name and whether a session needs you, failed, or ended. They omit the prompt, session title, and harness label. Pool alerts can name a provider. Open Sessions to read the question.",
          "Deleting your vapor.town account starts cancellation of Vapor Pro, signs out paired devices, and removes synced data. If a checkout finishes during deletion, [check how refunds work](/privacy#retention). Local sessions can continue. Run `vapor logout` on each paired machine to clear its sign-in.",
        ],
      },
      {
        id: "phone-context",
        heading: "Send a file or phone context from an iPhone",
        paragraphs: [
          "In the iOS test build, you can share one file and one reading with a paired host. For example, send a screenshot of a failed test and ask the agent to find the failing line. The phone sends a copy of the file. [Vapor for Mac passes a local path](/docs/mac-app#choose-a-mac).",
          "1. In **New session**, choose the Mac that has your project. File transfers require a host that supports attachments. After selecting the host, write the prompt and tap **+** (Add attachment).",
          "2. Choose Photos, Camera, or Files. To include a reading, open **Phone context**, choose the information you want to share, and tap **Add to preview**. You can share an approximate or precise location, set your availability, or check busy time on your calendar.",
          "3. Tap Send. In the confirmation, check the paired host and the AI providers that may receive the content. Choose Share and send to confirm or Cancel to return to the draft.",
          "If Vapor closes before your iPhone receives a launch reply, reopen **New session** to find your draft. If you see **Launch unconfirmed**, check Sessions before retrying. Another send can start a second session. When Vapor asks “Send this prompt again?”, **Check Sessions** opens the list and keeps your draft.",
        ],
        bullets: [
          "Vapor converts photos to JPEG without the original GPS tags. Choose an image up to 24 MiB, an unlocked PDF, or a UTF-8 text file. The copy sent to the host must fit in 256 KiB.",
          "To start in another app, choose Vapor from Share and tap Save to Vapor. Open New session, review the selection, and choose Add to draft. Shared links and text become ordinary prompt text and do not trigger a separate confirmation on their own. One image or PDF becomes an attachment.",
          "In Shortcuts, Prepare context for Vapor saves up to 4 KiB of text on your phone. In New session, review the attachment and choose Add to draft before sending it.",
          "The host stores the copy in Vapor files before launch. The copy can remain if the session fails to start. On Vapor 0.7.32 through 0.7.44, the host grants access to the receiving session. Other sessions need separate permission to read the copy through Vapor files. On hosts running Vapor 0.7.29 or 0.7.31, other sessions can read it too. If the host lacks attachment support, update Vapor on that host or remove the attachment.",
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
          // claim[browser.phone]
          "When you [share a Vapor Browser tab](/docs/vapor-browser#iphone-tab), your Mac sends images of that tab to your iPhone. Taps and scrolls travel back to your Mac. The devices encrypt the images and controls. Cloud Relay uses the host and device IDs to route them.",
          "With `--relay` alone, Cloud Relay carries IDs, status, and usage. With `--relay-content`, Cloud Relay can carry the full record and its facets in transit. A facet adds details to a session. Workspace traffic can include prompts, repository and folder names, harness labels, usage readings, Forum posts, and answers.",
          `The local Sessions view prefers a verified chapter title. The [Vapor host](${CLI_SOURCE}/crates/vapor-store/src/scrub.rs#L131-L164) replaces the title with “Session on another computer” and clears the pin before sync. The relay uses the same title even if an older app pinned a title.`,
          "The [sync rules](https://github.com/vaportown/vaportown/blob/2689f4efc1a5b6e89b50cb11df58e1d3aa9a42e3/packages/domain/src/session-fields.ts) clear the prompt, working directory, project, headline, terminal names, and text of a pending question when the relay saves or returns a session row. Reading an older row leaves its stored bytes in place. A separate upload can retain a long prompt or a collection of facets after the row drops the reference. See [telemetry settings](/docs/telemetry#turn-off) to control usage reporting.",
        ],
        table: {
          headers: ["Extra session fields", "What sync storage keeps"],
          rows: [
            ["Native session, resume, lost, trigger, Mission, routing, and settings", "The values sent by the host. These can include harness labels, trigger and Mission IDs, counters, times, and routing class."],
            ["Pull request landing", "A valid pull request number, check counts, phase, and merge flags. The relay clears the repository, URL, and detail."],
            ["Session art", "A valid icon digest, fallback glyph, and accent color."],
            ["Other facet namespaces", "The namespace with an empty object. A group of facets sent as a separate upload leaves an empty object in the session record."],
          ],
        },
      },
      {
        id: "unpair",
        heading: "Unpair a workstation and keep using it locally",
        paragraphs: [
          "Wait for work to finish. Run `vapor logout` on the workstation and read the result before changing the service. If revocation fails, retry when you can reach the relay. If a newer sign-in remains linked, check `vapor cloud status` before deciding whether to disconnect it.",
          "After logout removes the pairing file, `vapord` can’t start with `--relay` under the default settings. Restarting the old service would reuse that flag. Choose the path that matches how you started the host. After starting the local service, look for `ok` on the health line.",
        ],
        bullets: [
          "For the default LaunchAgent or systemd user service, run `vapor daemon install` again. It writes a fresh definition and starts the service without Relay.",
          "If you manage the service yourself, remove `--relay` and any separate Relay settings from your startup command and environment. Keep your local settings and restart through your service manager.",
          "On Linux, stop a foreground process in the second terminal, then start it there without `--relay`. Leave that terminal open.",
          "If you used this workstation only to connect to another host, logout is enough.",
        ],
        codeBlocks: [
          { title: "Unpair this workstation", lang: "bash", code: "vapor logout" },
          { title: "Regenerate the default service without Relay", lang: "bash", code: CLI_SETUP.managed.code },
          { title: "For a foreground Linux host instead, restart in the second terminal", lang: "bash", code: CLI_SETUP.foreground.code },
          { title: "Check the host from the first terminal", lang: "bash", code: CLI_SETUP.check.code },
        ],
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
              "Answer the Claude Code session at your desk",
              "[Claude Code Remote Control](https://code.claude.com/docs/en/remote-control)",
              "The local session and an awake, connected host.",
            ],
            [
              "Continue Codex work on a computer from an iPhone",
              "[Codex in ChatGPT](https://learn.chatgpt.com/docs/mobile)",
              "Access to mobile Codex and a connected Mac or Windows PC that stays awake.",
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
        heading: "Answer a Forum question on iPhone",
        paragraphs: [
          "You need Vapor Pro and separate access to the iOS test build. [Link the host to Cloud Relay](/docs/cloud-relay#link) and sign in on your iPhone with the same account. For a permission request in a terminal, return to that terminal.",
          PAIRING_ACCESS,
          "Check the host and project. In Forum, select the question and choose **Answer**. Your iPhone can save the answer locally until it syncs. If you see **Waiting to sync**, check Forum on the host to confirm delivery.",
          "You can also open a Mission session and look for **Forum question**. Choose **Read answer** to see a reply. If you see **Answer in Mission**, review the question, type your answer, and choose **Send answer**. If Vapor can’t confirm delivery, choose **Check answer** and compare any saved answer with your draft. The editor clears your draft only after the host confirms an answer to that question. A reply can make the Mission eligible for another pass.",
          "If the host is missing, check its Cloud Relay connection on the machine with the checkout. Pairing your iPhone does not sign that host in to a coding provider.",
          "For work that has to resume later, [choose a return condition](/blog/always-on-agent-harnesses-market-map).",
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
];

export const HOST_DOC: DocPage = {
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
      setup: [SETUP.mac],
      id: "power-and-daemon-setup",
      heading: "Prevent sleep and register vapord as a user LaunchAgent",
      paragraphs: [
        "Use a dedicated macOS login for Claude Code or Codex on your Mac mini. In [Energy settings](https://support.apple.com/guide/mac-help/mchle41a6ccd/mac), prevent system sleep on AC power and let the display sleep. Sign in to your clients under that login, then run the commands below on a fresh host.",
        "The installer adds Vapor for Mac and its matching CLI, then starts the new host as a user LaunchAgent. Keep that user logged in. On a Mac that runs Vapor, skip the installer and check the running service. Open Vapor from Applications in Finder. In the menu bar panel, [leave Keep unlocked off](/docs/mac-app#keep-awake) so the display can sleep.",
        TRAIL_COMPATIBILITY,
      ],
      codeBlocks: [
        { title: "Read the power settings", lang: "bash", code: "pmset -g custom" },
        { title: "Install on a new Mac only", lang: "bash", code: MAC_HOST_SETUP },
        CLI_SETUP.check,
        { title: "Check local usage with the bundled Trail", lang: "bash", code: TRAIL_CHECK },
      ],
      bullets: [
        "Use a separate config directory for each additional subscription. Follow [the second subscription example](/docs/getting-started#second-account) to register it with `vapor harness add` and `--config-dir`.",
        "Start a test in a disposable checkout, lock the Mac, and disconnect your laptop. Reconnect and read the result. Check that it names the revision you asked the agent to test.",
        "After a restart, sign in as the user who installed the LaunchAgent. Run `vapor daemon status`, then `vapor harness status`. Check that you can start another session. A locked screen and a logged-out user leave the host in different states.",
        "To answer a Forum question from your iPhone, you need Vapor Pro and access to the iOS test build. [Pair the host](/docs/cloud-relay#link) and confirm the host and project before replying.",
      ],
    },
  ],
};
