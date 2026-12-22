// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { BROWSER_SITE_NAV } from "./browser-site-nav";
import type { DocPage } from "@vaportown/contracts";
import { IPHONE_BETA_PATH } from "../lib/auth-return";
import { SETUP } from "./guide-setup";
import { checkBrowserHandoff } from "./browser-handoff";
import { BROWSER_SITES, BROWSER_SITES_CATALOG, BROWSER_SITES_TRADEMARKS, BROWSER_SITES_VERSION, BROWSER_SITE_TOTALS } from "./browser-sites";
import { MAC_VERSION, MAC_CLI_VERSION, MAC_BROWSER_VERSION, BROWSER_INSTALL_NOTE, BROWSER_SETUP } from "./product";

export const BROWSER_DOC: DocPage = {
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
        "If a tab is listed, choose **Open tab**. With several tabs, choose the site name first. If there’s no tab, choose **History** if shown. Under **Session details**, choose **New browser tab for this session**. Paste the address and choose **Open link**. Private tabs can’t be attached.",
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
        `**Using Vapor for Mac ${MAC_VERSION}?** Its [bundled Browser ${MAC_BROWSER_VERSION}](https://github.com/vaportown/vapor-browser/blob/v${MAC_BROWSER_VERSION}/README.md#passkeys) supports embedded sign-in. It also offers **Use passkey** for conditional requests. Opening the desktop app leaves the agent tab on its original service.`,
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
        // claim[browser.commands]
        "For a persistent tab, add `--reason` to `vapor-browser open` or set `reason` in `browser_open`. Keep personal details out of the reason. Press ⌘Y in Vapor Browser and choose **Agents** to see why a page was opened. Scroll for older visits.",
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
          code: "vapor-browser open https://console.example.com --profile work --reason 'Check deployment status'",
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
      id: "direct-mode",
      heading: `Read and change ${BROWSER_SITES.length} sites in Direct mode`,
      paragraphs: [
        // claim[browser.sites]
        `Vapor Browser works on any site: your agent reads each page, then clicks and types the way you would. On ${BROWSER_SITES.length} sites, Direct mode also reads feeds, inboxes, and analytics as JSON in one step, and makes approved changes through site actions. There is nothing to switch on. The Vapor Browser skill tells your agent to look up a site’s actions with \`op list\` and run them.`,
        `Standalone [Vapor Browser ${BROWSER_SITES_VERSION}](https://github.com/vaportown/vapor-browser/releases/tag/v${BROWSER_SITES_VERSION}) bundles ${BROWSER_SITE_TOTALS.reads + BROWSER_SITE_TOTALS.writes} site actions on ${BROWSER_SITES.length} sites: ${BROWSER_SITE_TOTALS.reads} reads and ${BROWSER_SITE_TOTALS.writes} writes. Each action is a versioned package that runs in a named profile with that profile’s sign-in, so it needs no API key or OAuth app. The Browser ${MAC_BROWSER_VERSION} bundled with Vapor for Mac has fewer actions. Install the standalone app for the full set.`,
        // claim[browser.sites]
        "A read opens the page and returns JSON from the site’s own responses or the rendered page. It never posts, likes, follows, or sends. Sign in once with `vapor-browser login <profile> <url>`, then run the read with `op run`. Run `op list --domain <site>` for the installed actions and `op inspect <id>` for an action’s parameters.",
        // claim[browser.sites]
        "A write takes two commands. `op prepare` checks who is signed in, finds the target, and returns a plan that names the signed-in user, the target, and the text. `op confirm <planId>` shows that plan in the Browser window, or pass `--no-prompt` when you approved it in your chat. After you approve it, Browser checks the signed-in user and the site again before it writes, then reads the site back.",
        // claim[browser.sites]
        "The result is `applied`, `absent`, or `unknown`, and Browser never retries a write on its own. For `unknown`, check the site, then run `op confirm <planId> --reconcile applied` or `--reconcile absent`. The plan expires after 15 minutes.",
        // claim[browser.sites]
        "Actions use the site’s own pages, so the site sees the same activity as a person browsing. Opening an Instagram thread marks it seen, a Telegram or WhatsApp send marks the chat read, and TikTok counts videos a feed read plays as views. Reading notifications can clear the badge. Browser runs one action at a time per site and profile. A read that reaches a sign-in page returns `needs_sign_in`, and you take over the tab to sign in. Each site’s terms of service apply to automated use of your sign-in.",
        `The [site action catalog](${BROWSER_SITES_CATALOG}) lists every action with what it reads or changes and the trace it leaves. ${BROWSER_SITES_TRADEMARKS}`,
        `Each site also has a page with its actions, setup, and a comparison with the site’s own API: ${BROWSER_SITE_NAV.map(item => `[${item.name}](${item.path})`).join(", ")}.`,
      ],
      table: {
        headers: ["Site", "Read", "Write after you approve"],
        rows: BROWSER_SITES.map(site => [site.name, site.reads.join(", "), site.writes.join(", ") || "None"]),
      },
      codeBlocks: [
        {
          title: "Read the Hacker News front page",
          lang: "bash",
          code: "vapor-browser op run hn.feed.read@1 --profile hn --params '{\"tab\":\"news\",\"maxItems\":30}'",
        },
        {
          title: "Prepare a reply, then show it for approval",
          lang: "bash",
          code: "vapor-browser op prepare hn.comment.create@1 --profile hn --params '{\"id\":\"8863\",\"text\":\"Thanks for the write-up.\"}'\nvapor-browser op confirm <planId>",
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
        "On your iPhone, open **Settings → Computers**. Tap **Vapor Browser** under your Mac. The first time, choose **Scan pairing code** and point the camera at your Mac. Tap the code in the preview and confirm it’s you.",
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
};
