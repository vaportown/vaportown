/**
 * /privacy and its Markdown twin. The event tables are generated from the
 * proxy's allowlist (./telemetry-events.ts), so this page lists exactly what
 * the proxy accepts for each event.
 */

import { PAIRING_ACCESS } from "./plan-features";
import { ROUTE_PAGE_META } from "./route-meta";
import type { DocSection, DocTable } from "@vaportown/contracts";
import { SERVER_TELEMETRY_EVENTS, TELEMETRY_CLIENTS, type TelemetryClient } from "./telemetry-events";

function propList(names: readonly string[]): string {
  return names.length === 0 ? "None" : names.map((name) => `\`${name}\``).join(", ");
}

export function telemetryEventTable(clientId: "native" | "web"): DocTable {
  const client = TELEMETRY_CLIENTS.find((c) => c.id === clientId) as TelemetryClient;
  return {
    headers: ["Event", "What it records", "Event properties"],
    rows: Object.entries(client.events).map(([event, spec]) => [`\`${event}\``, spec.summary, propList(Object.keys(spec.props))]),
  };
}

export function commonPropsLine(clientId: "native" | "web"): string {
  const client = TELEMETRY_CLIENTS.find((c) => c.id === clientId) as TelemetryClient;
  const optional = clientId === "native" ? ["$lib", "$lib_version"] : [];
  const fields = Object.keys(client.common);
  const names = fields.filter((name) => !optional.includes(name));
  const sdk = fields.filter((name) => optional.includes(name));
  const extra = sdk.length ? ` The proxy also accepts ${propList(sdk)} to identify an analytics SDK.` : "";
  return `Depending on the event and the data available, additional fields can include ${propList(names)}.${extra}`;
}

export const SERVER_EVENT_TABLE: DocTable = {
  headers: ["Event", "What it records"],
  rows: SERVER_TELEMETRY_EVENTS.map((e) => [`\`${e.event}\``, e.summary]),
};

export const TELEMETRY_OPT_OUT_COMMANDS = `vapor telemetry disable
# or, for one shell or a service:
export VAPOR_TELEMETRY_DISABLED=1
export DO_NOT_TRACK=1`;

export const USAGE_EVENT_FIELDS =
  "Each usage event includes its name and a `distinct_id` for the installation, browser, or signed-in user. It can also include an ID for that event (`uuid`) and the time it occurred (`timestamp`).";

export const CRASH_FILTERS =
  "The CLI and `vapord` replace URLs with `[url]`. Absolute paths and paths that start with `~` become `[path]`. They filter email addresses, bearer tokens, API keys, JWTs, `token=` and `password=` values, and AWS keys. They limit each filtered panic message to 1,024 bytes.";

export const PROXY_FILTERS =
  "Before forwarding a report, vapor.town filters secrets, email addresses, and paths. The proxy can keep a vapor.town address without the query string or fragment. It groups page addresses as it does for page views. For a website error, it can keep a script name under `/assets/` with its line and column.";

export const CRASH_REPORTS = [
  "If crash reporting is enabled, the CLI and `vapord` can send a panic fingerprint to vapor.town in an `$exception` event. A constant panic message can be included. A message composed at runtime becomes `panic (message withheld)`.",
  "A stack frame can include a module, function, line number, and a scrubbed relative source path or file name. The vapor.town proxy drops the `filename` field before forwarding the event to PostHog. For a module that names a file, the proxy keeps only the base name.",
  "Vapor Browser can send a crash type and fingerprint, the version that crashed (`crash_app_version`), and up to 64 frames. A frame can include a module and an offset. The offset appears as `?` when unavailable. The type can be an Objective-C exception name, a Mach exception, or a signal. The message can include the signal name, Mach exception code, and a constant format string. Vapor Browser omits composed exception messages and termination reasons.",
  "Vapor for Mac and Vapor for iOS collect crash and hang reports through Apple's MetricKit. They can send an exception or signal name, a constant format string, or `AppHang` with a duration range. MetricKit frames can include a module, offset, and binary UUID. A separate marker for an uncaught Objective-C exception can include a module and function name. Vapor omits composed messages, termination reasons, paths, and URLs.",
  CRASH_FILTERS,
  PROXY_FILTERS,
] as const;

export const PRIVACY_TITLE = "Privacy and telemetry";
export const PRIVACY_DESCRIPTION = ROUTE_PAGE_META["/privacy"]!.description;

export const PRIVACY_SECTIONS: readonly DocSection[] = [
  {
    id: "summary",
    heading: "What Vapor collects",
    paragraphs: [
      "Vapor sends usage events so we can see which commands and features people use, which versions are running, and where Vapor crashes. The site filters events and properties, drops your IP address, and forwards the allowed data to PostHog, our analytics provider. Your machine never contacts PostHog directly.",
      "Signed-in events from the CLI, `vapord`, Vapor for Mac, Vapor for iOS, and the website can be linked to your Vapor account ID. The clients use the ID in place of your email. Signed-out apps use a random installation ID. The site uses a browser ID, described below.",
      "Usage telemetry is on by default. The CLI and `vapord` wait for the first-run notice before recording usage. You can use Vapor locally without signing up or sharing usage data. Website analytics have separate controls.",
    ],
  },
  {
    id: "never",
    heading: "What usage events include and leave out",
    paragraphs: [
      USAGE_EVENT_FIELDS,
      "The CLI can report a command name, how the command ended, and a duration range. Website events can include campaign tags. Tags can contain names, so keep personal details out of campaign links.",
      "Crash reports have separate fields. A CLI crash report can include a relative path to the source file where Vapor failed.",
      "Usage events have no fields for the following data.",
    ],
    bullets: [
      "Prompts, model responses, terminal contents, or transcripts.",
      "File paths, repository names, branch names, local machine names, or command arguments.",
      "Model API keys, OAuth tokens, passwords, or the contents of your harness configuration.",
      "Your name or email address. Events linked to your account use an opaque ID. Vapor Browser uses its installation ID even when you’re signed in.",
      "Your connection’s IP address. The proxy uses it to limit requests, drops it before forwarding events, and asks PostHog to skip location lookup.",
    ],
  },
  {
    id: "account",
    heading: "Your vapor.town account",
    paragraphs: [
      "Using Vapor on one machine needs no account. If you create a vapor.town account, vapor.town keeps what the service needs to run:",
    ],
    bullets: [
      "Your email address, used to sign you in with emailed links and to identify your subscription.",
      "If you request iPhone beta access, Vapor stores your user ID and the time of your request. We may use your verified email for an invitation. Withdrawing your request or deleting your profile removes this record.",
      "If you request a call about Vapor Enterprise or commercial licensing, the request time, the latest email attempt, and its delivery status. Pending requests expire after seven days. Deleting your account removes the record.",
      "Your passkeys' public keys, if you add passkeys.",
      "Your paired devices and their names. `vapor login` uses the machine's host name, Vapor for Mac uses the computer's name, and Vapor for iOS uses the iPhone's name. Each device also keeps its last-seen time, and an iPhone keeps its push notification token.",
      "Your Vapor Pro subscription. Stripe holds your card and billing details; vapor.town keeps the Stripe customer and subscription ids, the plan, its status, and its dates.",
      "Cloud Relay traffic. With Vapor Pro, Cloud Relay carries the workspace information you open or send between your devices, including prompts, session states, repository names, directory labels, and Forum answers. The Cloud Relay guide at `/docs/cloud-relay` lists the fields the relay clears when it writes or returns a synced session row. Reading an older row leaves its stored bytes in place. Separately uploaded files can retain content that a new row omits.",
    ],
  },
  {
    id: "local-history",
    heading: "What stays in local session records?",
    paragraphs: [
      "Your coding client can save a conversation on this machine. For new exchanges, Vapor Trail’s default sync leaves out prompts and final answers. The database can retain text you chose to index earlier.",
      "Vapor’s daemon can also save local approval history in that database, including a command summary, the client’s reason, the working directory, and the reviewer’s rationale. Those fields stay out of usage telemetry. Turning off telemetry leaves local records in place.",
      "[Check what Trail saves](/docs/coding-agent-pricing-and-quotas#trail-privacy) before sharing a report. If you need to explain a delay, the approval timing report leaves out those four fields.",
    ],
  },
  {
    id: "processors",
    heading: "Services that process your data",
    paragraphs: [],
    bullets: [
      "Cloudflare runs the site, its database and file storage, Cloud Relay, sign-in email, and booking email.",
      "Google Calendar handles scheduling when you open a booking link.",
      "Stripe handles Vapor Pro checkout, payments, and billing.",
      "PostHog stores usage events and crash reports, after vapor.town has filtered them.",
      "Apple delivers push alerts to Vapor for iOS. Session notifications include the host label, session status, and identifiers for routing. They omit the prompt, session title, and harness label. Pool alerts can name a provider.",
      "MET Norway receives the coordinates of a grid cell when vapor.town requests a forecast for the 404 page.",
    ],
  },
  {
    id: "cli-and-apps",
    heading: "Events from the CLI, vapord, and the apps",
    paragraphs: [
      "The site accepts these events from the `vapor` CLI, `vapord`, Vapor for Mac, Vapor Browser, and Vapor for iOS. Each client sends a subset. Usage fields include command names, exit categories, and duration ranges.",
      "The CLI prints a notice on an interactive run if its settings file has no notice recorded. Standalone Vapor Browser can use the same record. The official Mac app also displays its own notice. Usage telemetry for these releases is on by default. Vapor for iOS asks on first launch (\"Help improve Vapor\", with Don't share and Share). Vapor for Mac and Vapor for iOS send nothing from debug, test, simulator, or locally built copies, or from copies signed by anyone other than Vapor.",
      commonPropsLine("native"),
    ],
    table: telemetryEventTable("native"),
  },
  {
    id: "identity",
    heading: "Installation ID and user ID",
    paragraphs: [
      "Vapor generates an installation ID and a salt when it creates a telemetry settings file. The CLI, `vapord`, Vapor for Mac, and standalone Vapor Browser share the installation ID when they read the same file. For events sent under that ID, vapor.town asks PostHog to skip person profiles.",
      "With telemetry enabled, signing in through the `vapor` CLI can send an `$identify` event. It links earlier events from this installation to your opaque vapor.town user ID. The CLI and `vapord` use that ID while you’re signed in. Signing out can send `account_signed_out`. The CLI replaces the installation ID and salt in a readable consent file even when a process override blocks reporting.",
      "Signing out of the CLI leaves queued events in place. They can arrive later with the IDs they had when recorded.",
      "When you allow telemetry and sign in to vapor.town in Vapor for Mac or Vapor for iOS, an `$identify` event can link your installation ID to your user ID. Vapor can send the link with a later event. Signing out replaces the installation ID. Vapor for iOS keeps its installation ID and setting on the phone.",
      "Vapor Browser uses the installation ID even while you’re signed in.",
    ],
  },
  {
    id: "crashes",
    heading: "Crash and error reports",
    paragraphs: [
      ...CRASH_REPORTS,
    ],
  },
  {
    id: "spaces",
    heading: "App files and browser backups",
    paragraphs: [
      "Anyone using this browser profile can visit vapor.town/spaces/ to download items the original web app saved locally. Keep the backup private. It includes local items, favorites, app designs, and saved app files. It excludes signing keys and items saved under a sign-in. Clearing site data removes the local items and keys.",
      "An app link contains the signed file after the #. Anyone with the link can read the design and public key. The link can stay in browser history. The recovery page runs without analytics. It does not upload your backup or saved items.",
    ],
  },
  {
    id: "website",
    heading: "Events from vapor.town",
    paragraphs: [
      "The site counts page views, copies of selected commands, download clicks, page load times, and script errors. It sets no analytics cookie. The site can keep a page name such as `/docs/faq` even if the page is missing. It groups score links and other unlisted Music paths under `/music/score`. Paths outside the recognized patterns become `/other`.",
      "When available, events can include a visit ID, the referring site’s origin or a grouped Vapor path, the landing page’s `utm_source`, `utm_medium`, and `utm_campaign` tags, the device type, and browser and operating system versions. The proxy uses the request’s user agent to filter crawlers. It omits that header when forwarding events.",
      "The site checks your sign-in through its session endpoint and can reuse the answer on that page for up to five minutes. A page restored from browser history starts a new visit and checks again. With session storage, the tab keeps a random ID. When the answer expires, the site replaces the tab and visit IDs before sending another event. An `$identify` event can link the tab’s earlier events to your Vapor account. Signing out resets those IDs in that tab. Other tabs may use a cached identity until they refresh. If the site can’t use session storage, its anonymous ID lasts for that page. Do Not Track and Global Privacy Control each turn off website analytics.",
      "The ocean on the 404 page uses an approximate location from Cloudflare for local weather when available. If you select Refine location and allow access, the browser rounds your coordinates to a 0.25° grid before sending them to vapor.town. The server uses the same grid for both sources and caches forecasts from MET Norway by cell.",
      "With analytics on, the home page can report the renderer, load time, cloud formation, and the time shown in the scene. The scene uses a preset time of day. The event marks the weather match as false and omits coordinates.",
      commonPropsLine("web"),
    ],
    table: telemetryEventTable("web"),
  },
  {
    id: "account-events",
    heading: "Account events recorded by vapor.town",
    paragraphs: [
      "If you have a vapor.town account, vapor.town records these events itself when they happen on the server. They are keyed by your opaque account id, never your email, and they are sent whatever your device telemetry settings are, because they describe your account rather than your machine.",
    ],
    table: SERVER_EVENT_TABLE,
  },
  {
    id: "updates",
    heading: "Update checks",
    paragraphs: [
      "The `vapor` CLI and `vapord` check vapor.town for a newer release and install only releases whose signed manifest verifies. The check is separate from usage telemetry and still runs when telemetry is off; turn it off with `VAPOR_DISABLE_AUTOUPDATE=1` (no background checks) or `VAPOR_DISABLE_UPDATES=1` (no update checks or installs at all). Vapor for Mac and Vapor Browser update through Sparkle. Vapor for iOS asks the same endpoint, with the same kind of values and no token or id, for the oldest version that still works with vapor.town. The updates guide has the details.",
      "The request names the product, its version, the release channel, the operating system, the processor architecture, and the install method. It carries no install id, user id, or cookie. When counting is configured, vapor.town writes one row per request to Cloudflare Workers Analytics Engine with those six fields and a count of one. It stores a version with an unusual suffix as unknown and reads daily counts from those rows. The rows hold no IP address or id. When vapor.town cannot be reached, Vapor reads the latest release from GitHub instead, and GitHub sees that request.",
    ],
  },
  {
    id: "relay",
    heading: "Cloud Relay and workspace sync",
    paragraphs: [
      PAIRING_ACCESS + " Keep secrets out of the prompts, files, and Forum answers you send.",
      "Cloud Relay carries the workspace information you open or send between your paired devices, such as session prompts, session states, and Forum answers. That traffic is how the service works, not telemetry, and it is never sent to PostHog. The Cloud Relay guide lists what it carries.",
    ],
  },
  {
    id: "phone-context",
    heading: "What you share from your iPhone",
    paragraphs: [
      "In versions of Vapor for iOS with Phone context or attachments, you can review a reading or file before sending it. An iOS permission lets Vapor use that feature. You decide separately whether to share the result.",
      "When you confirm with Share and send, Cloud Relay sends the prompt, any phone context, and the attached copy to the selected host. The session can share this content with Anthropic, OpenAI, or Google when it starts or switches providers. Their retention policies apply. Usage telemetry excludes these readings and files.",
    ],
    bullets: [
      "Location. Choose a single reading rounded to a tenth of a degree or allow precise coordinates. You can type a place instead.",
      "Contacts and calendars. Vapor uses only the name of the contact you select. Checking busy time requires full calendar access. Vapor checks timed events on the phone and previews availability without titles, attendees, or locations. The event editor saves events directly to your calendar.",
      "Other readings. You can preview your time zone, battery and charging state, network connection type, or a status you choose. The Phone context control keeps readings out of saved drafts.",
      "Photos and files. Choose a photo or document with the system picker, or allow the camera to take a photo. Vapor creates a JPEG and strips the original metadata, including GPS tags. Visible details remain in the picture. PDFs keep their metadata, and text files include the entire file even when the preview shows only the start.",
      "Share. Save to Vapor keeps the selection on the phone until you discard it or add it to a draft. Shared links and text become prompt text. The Prepare context for Vapor shortcut saves text on your phone as an attachment for review. Draft recovery can keep copies of attachments.",
    ],
  },
  {
    id: "phone-automations",
    heading: "Phone reminders and Mission actions",
    paragraphs: [
      "If your version offers Mission actions, you can allow a specific command for one Mission on a paired host. Vapor keeps the permission and a copy of the approved brief on your phone. Shortcuts can see the action label. Cloud Relay carries the command to the host without the phone trigger details. The Mission can use fuel and send work to its configured AI providers.",
    ],
    bullets: [
      "Places. With precise location and notification access, iOS can remind you when you arrive or leave. The region stays on the phone. The lock screen can show your action label. Sending the saved command requires your confirmation.",
      "Quiet during car trips. If you enable motion access, Vapor uses the phone’s activity estimate to silence ordinary banners and sounds while the app is open. The estimate stays on the phone.",
      "In Vapor Settings, revoke a Mission action, remove a place reminder, or turn off Quiet during car trips. You can also withdraw device permissions in iOS Settings. Revocation cannot undo commands already sent.",
    ],
  },
  {
    id: "opt-out",
    heading: "Turn telemetry off",
    paragraphs: [
      "With the default macOS paths, the CLI, `vapord`, Vapor for Mac, and standalone Vapor Browser share `~/.config/vapor/telemetry.json`. When `XDG_CONFIG_HOME` is an absolute path, the Mac and Browser apps use that directory if they see the variable. The CLI and daemon on macOS keep the default path.",
    ],
    bullets: [
      "Use `vapor telemetry status` to find the CLI consent file. On Linux, a process with an absolute `XDG_CONFIG_HOME` reads `$XDG_CONFIG_HOME/vapor/telemetry.json`. Run `vapor telemetry disable` for the CLI. A running `vapord` applies the change when it reads the same file. For standalone Vapor Browser, run `vapor-browser telemetry disable` with the same environment as the app. `vapor telemetry enable` saves consent with a new install ID. Overrides can keep telemetry off.",
      "Set `VAPOR_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` in the environment. Only processes that see the variable honor it. Setting it in a shell leaves a running `vapord` or an app started elsewhere unchanged.",
      "In Vapor for Mac, turn off \"Share usage counts and crash reports\" in Settings. In Vapor for iOS, turn it off in Settings, under Privacy.",
      "On a managed Mac, set `DisableTelemetry` to true in the `town.vapor` preference domain.",
      "The CLI and `vapord` skip telemetry when `CI` is set, even if its value is empty. A build can report only if it was compiled with `VAPOR_OFFICIAL_BUILD=1` and debug assertions off.",
      "Set `VAPOR_TELEMETRY_DEBUG=1` to print each event to standard error instead of sending it.",
    ],
    codeBlocks: [{ title: "Turn telemetry off", lang: "bash", code: TELEMETRY_OPT_OUT_COMMANDS }],
  },
  {
    // spec[ref telemetry.privacy.deletion]
    id: "retention",
    heading: "Retention and deletion",
    paragraphs: [
      "Usage events can outlast your vapor.town account. Vapor sends no separate deletion request for installation IDs you never linked to it.",
      "Delete your vapor.town account in settings on vapor.town or in Vapor for iOS. Both use `DELETE /api/account`. Vapor first marks the Stripe customer for deletion handling, closes the open checkout it has on file, and requests cancellation of the Vapor Pro subscriptions it finds. It then revokes paired devices, closes their relay connections, removes synced files and the sync database, and removes your sign-in and billing records from vapor.town. You can retry an interrupted deletion.",
      "Deleting your data on vapor.town cannot recall content sent to AI providers. Local drafts, shared items, session history, trails, and files on your devices can outlast deletion.",
      "The selected host saves an imported attachment in Vapor files before starting the session. The copy can remain if launch fails. On Vapor 0.7.32 through 0.7.37, the host grants access to the receiving session. Other sessions need separate permission to read the copy through Vapor files. On hosts running Vapor 0.7.29 or 0.7.31, other sessions can read it too. From your own shell on that host, use `vapor files ls` to find the copy and `vapor files rm <id>` to move it to the trash.",
      "When vapor.town rejects a paired machine’s current sign-in, `vapord` tries to clear queued events and replace the installation ID if it can identify the user. A rejection for an older sign-in leaves the new one alone.",
      "If a checkout starts a new Vapor Pro subscription during deletion, our policy is to cancel it and refund that charge. Vapor uses the deletion time on the Stripe customer to distinguish the new subscription from an earlier one. It requests a refund for the latest paid invoice when it can identify the payment. If you see a continuing subscription or a charge that has not been refunded, email security@vapor.town. Deleting your account does not refund earlier subscription periods.",
      "When PostHog deletion is configured, vapor.town looks up your profile by user ID and requests deletion of that profile and its events. With server analytics enabled, vapor.town can then send an `account_deleted` event under your user ID with person profiles turned off.",
      "Stripe retains your customer record, invoices, and payments under its own retention rules. Vapor marks the customer record to indicate deletion.",
    ],
  },
  {
    id: "contact",
    heading: "Contact",
    paragraphs: [
      "Questions or deletion requests: email security@vapor.town or open an issue at github.com/vaportown/vaportown.",
    ],
  },
];

function escapeCell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

/** The Markdown body for /privacy.md, after the shared page header. */
export function renderPrivacyMarkdown(): string {
  const lines: string[] = [];
  for (const section of PRIVACY_SECTIONS) {
    lines.push(`## ${section.heading}`, "");
    for (const paragraph of section.paragraphs) lines.push(paragraph, "");
    if (section.bullets?.length) {
      for (const bullet of section.bullets) lines.push(`- ${bullet}`);
      lines.push("");
    }
    if (section.table) {
      lines.push(`| ${section.table.headers.map(escapeCell).join(" | ")} |`);
      lines.push(`| ${section.table.headers.map(() => "---").join(" | ")} |`);
      for (const row of section.table.rows) lines.push(`| ${row.map(escapeCell).join(" | ")} |`);
      lines.push("");
    }
    for (const block of section.codeBlocks ?? []) lines.push(`\`\`\`${block.lang}`, block.code, "```", "");
  }
  return lines.join("\n");
}
