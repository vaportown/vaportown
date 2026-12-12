/**
 * /privacy and its Markdown twin. The event tables are generated from the
 * proxy's allowlist (./telemetry-events.ts), so this page lists exactly what
 * vapor.town forwards.
 */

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

/** Properties the proxy accepts but no current client of that kind sends. */
const NOT_SENT: Readonly<Record<"native" | "web", readonly string[]>> = { native: ["$lib", "$lib_version"], web: [] };

export function commonPropsLine(clientId: "native" | "web"): string {
  const client = TELEMETRY_CLIENTS.find((c) => c.id === clientId) as TelemetryClient;
  const names = Object.keys(client.common).filter((name) => !NOT_SENT[clientId].includes(name));
  return `Every event also carries: ${propList(names)}.`;
}

export const SERVER_EVENT_TABLE: DocTable = {
  headers: ["Event", "What it records"],
  rows: SERVER_TELEMETRY_EVENTS.map((e) => [`\`${e.event}\``, e.summary]),
};

export const TELEMETRY_OPT_OUT_COMMANDS = `vapor telemetry disable
# or, for one shell or a service:
export VAPOR_TELEMETRY_DISABLED=1
export DO_NOT_TRACK=1`;

export const PRIVACY_TITLE = "Privacy and telemetry";
export const PRIVACY_DESCRIPTION =
  "What vapor.town, the Vapor CLI, vapord, the Vapor apps, and Cloud Relay collect, what they never collect, and how to turn usage telemetry off.";

export const PRIVACY_SECTIONS: readonly DocSection[] = [
  {
    id: "summary",
    heading: "What Vapor collects",
    paragraphs: [
      "Vapor sends usage events so we can see which commands and features people use, which versions are running, and where Vapor crashes. Events go to vapor.town, which keeps only the events and properties listed on this page, removes your IP address, and forwards them to PostHog, our analytics provider. Your machine never contacts PostHog directly.",
      "These events are not anonymous when you are signed in. While you are signed in to a vapor.town account, the `vapor` CLI, `vapord`, Vapor for Mac, Vapor for iOS, and the website link your events to your opaque vapor.town account id, never your email. When you are signed out, events carry a random install id instead.",
      "Usage telemetry is on by default. Nothing is sent before the first-run notice has been shown, and only official release builds send anything. Running Vapor without an account needs no sign-up, and turning telemetry off changes nothing else.",
    ],
  },
  {
    id: "never",
    heading: "What usage telemetry never contains",
    paragraphs: [
      "This list covers usage events and crash reports. Your vapor.town account and Cloud Relay hold more; the next section lists it.",
    ],
    bullets: [
      "Prompts, model responses, terminal contents, or transcripts.",
      "File paths, repository names, branch names, host names, or command arguments.",
      "Model API keys, OAuth tokens, passwords, or the contents of your harness configuration.",
      "Email addresses or names. When you are signed in, events carry your opaque account id instead.",
      "Your IP address, or a location derived from it: the proxy drops the address and turns off PostHog's location lookup.",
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
      "If you request a call about Vapor Enterprise or commercial licensing, the request time, the latest email attempt, and its delivery status. Pending requests expire after seven days. Deleting your account removes the record.",
      "Your passkeys' public keys, if you add passkeys.",
      "Your paired devices and their names. `vapor login` uses the machine's host name, Vapor for Mac uses the computer's name, and Vapor for iOS uses the iPhone's name. Each device also keeps its last-seen time, and an iPhone keeps its push notification token.",
      "Your Vapor Pro subscription. Stripe holds your card and billing details; vapor.town keeps the Stripe customer and subscription ids, the plan, its status, and its dates.",
      "Cloud Relay traffic. With Vapor Pro, Cloud Relay carries the workspace information you open or send between your devices, including prompts, session states, repository names, directory labels, and Forum answers. The Cloud Relay guide lists what it carries and what it stores.",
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
      "Apple delivers push alerts to Vapor for iOS.",
      "MET Norway receives a coarse grid cell, never your address, for the home page's weather (described under Events from vapor.town).",
    ],
  },
  {
    id: "cli-and-apps",
    heading: "Events from the CLI, vapord, and the apps",
    paragraphs: [
      "The `vapor` CLI, `vapord`, Vapor for Mac, Vapor Browser, and Vapor for iOS send these events. Values are fixed names from a list (a subcommand name, an exit class, a duration range), never free text.",
      "Each one asks before it sends anything. The CLI prints a one-time notice on its first interactive run. Vapor for Mac shows a notice in its panel. Vapor for iOS asks on first launch (\"Help improve Vapor\", with Don't share and Share). Only official release builds send: Vapor for Mac and Vapor for iOS send nothing from debug, test, simulator, or locally built copies, or from copies signed by anyone other than Vapor.",
      commonPropsLine("native"),
    ],
    table: telemetryEventTable("native"),
  },
  {
    id: "identity",
    heading: "Install id and account id",
    paragraphs: [
      "Each installation picks a random install id. While you are signed out, events use that id and create no person profile. A random salt stays on your machine; values that must be grouped without being revealed are sent only as a salted SHA-256 hash.",
      "When you sign in to vapor.town with the `vapor` CLI, it sends one `$identify` event linking the install id to your opaque vapor.town account id, then the CLI and `vapord` send events under that account id while you stay signed in. The link also attaches the events this install id sent before you signed in to your account. Signing out sends `account_signed_out`, replaces the install id and salt, and later events are no longer linked to your account.",
      "Vapor for Mac and Vapor for iOS do the same after you sign in to vapor.town in the app: one `$identify` event, then your account id while you stay signed in. Signing out sends `account_signed_out` and replaces the install id. Vapor for iOS keeps its install id and setting on the phone.",
      "Vapor Browser always uses the install id; it never sends your account id.",
    ],
  },
  {
    id: "crashes",
    heading: "Crash and error reports",
    paragraphs: [
      "A crash sends an `$exception` event. From the `vapor` CLI and `vapord`, it carries the type `panic`, a fingerprint, and the panic message only when that message is a constant written in Vapor's source; a message composed at run time becomes `panic (message withheld)`. Each stack frame carries its module, function, and line number, never a file name or path.",
      "From Vapor Browser, it carries the crash type (an Objective-C exception name, a Mach exception, or a signal), a message made of the signal name, the Mach exception code, and the Objective-C exception's constant format string, each frame's module and offset, a fingerprint, and the version that crashed (`crash_app_version`). It never includes a composed exception message or the termination reason.",
      "Vapor for Mac and Vapor for iOS read crash and hang reports from Apple's MetricKit on the next launch, plus a marker an uncaught Objective-C exception leaves. A report carries only constant text: the Objective-C exception name, the Mach exception and signal names, or `AppHang`; for an Objective-C exception its constant format string, and for a hang a duration range. Each frame carries its module, its offset, and the build id of its binary, so the crash can be matched to Vapor's symbols. No composed message, termination reason, path, or URL is sent.",
      "Before sending, Vapor replaces every URL with `[url]` and every absolute or `~` path with `[path]`, removes emails, bearer tokens, API keys, JWTs, `token=` and `password=` values, and AWS keys, and caps the text at 1 KB. vapor.town scrubs secrets, emails, and home paths again before forwarding. On the website, script errors keep vapor.town URLs as origin and path so a failed script file can be named.",
    ],
  },
  {
    id: "website",
    heading: "Events from vapor.town",
    paragraphs: [
      "The site counts page views, install-command copies, download button clicks, page load timings, and script errors. It sets no analytics cookie. Signed-out visitors get a random id that lasts for one browser tab. Pages are reported by their published route only: a music score, whose address is the score itself, is reported as `/music/score`, and any other unknown address as `/other`.",
      "To tell where visits come from, each event also carries the site that linked to vapor.town (its origin only, such as `https://news.ycombinator.com`; a vapor.town page is reported as its published route), the landing page's `utm_source`, `utm_medium`, and `utm_campaign` tags, the browser and operating system with their versions, the device type, and a random id for the tab's visit. The browser's user agent string is never sent; vapor.town uses the request's own header only to drop visits from crawlers.",
      "When you are signed in, the site reads your session cookie through its own session endpoint to learn your opaque account id, sends one `$identify` event that links the tab's earlier events to it, and then uses the account id. Signing out starts a new random id. The site sends nothing when your browser has Do Not Track or Global Privacy Control turned on.",
      "The home page's 3D scene shows the local weather. To get it, the page asks vapor.town, which uses the approximate location Cloudflare derives from your IP address, or a position you chose to share in the browser. vapor.town snaps either to a 0.25° grid cell (about 25 km) and sends only that cell to MET Norway for the forecast. The cell is cached per cell, and nothing is logged or stored per visitor.",
      "The scene also reports its renderer, load time, the visitor's local hour (to one decimal), and whether live local weather matched, so we can find slow or broken graphics. It never reports a position.",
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
      "The request names the product, its version, the release channel, the operating system, the processor architecture, and the install method. It carries no install id, user id, or cookie. When counting is configured, vapor.town writes one row per request to Cloudflare Workers Analytics Engine holding only those six values (a version with an unusual suffix is stored as unknown), and reads daily counts from those rows. The rows hold no IP address or id. When vapor.town cannot be reached, Vapor reads the latest release from GitHub instead, and GitHub sees that request.",
    ],
  },
  {
    id: "relay",
    heading: "Cloud Relay and workspace sync",
    paragraphs: [
      "Cloud Relay carries the workspace information you open or send between your paired devices, such as session prompts, session states, and Forum answers. That traffic is how the service works, not telemetry, and it is never sent to PostHog. The Cloud Relay guide lists what it carries.",
    ],
  },
  {
    id: "phone-context",
    heading: "What you share from your iPhone",
    paragraphs: [
      "In versions of Vapor for iOS with Phone context or attachments, you can review a reading or file before sending it. An iOS permission lets Vapor use that feature. You decide separately whether to share the result.",
      "When you confirm Share and dispatch, Cloud Relay carries your prompt, including any phone context, and the attached copy to the selected host. The session can share this content with Anthropic, OpenAI, or Google when it starts or switches providers. Their retention policies apply. Usage telemetry excludes these readings and files.",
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
      "Any one of these turns usage telemetry off. On a Mac, the setting is stored in `~/.config/vapor/telemetry.json` and shared by the CLI, `vapord`, Vapor for Mac, and Vapor Browser.",
    ],
    bullets: [
      "Run `vapor telemetry disable` (or `vapor-browser telemetry disable`). `vapor telemetry enable` turns it back on with a new install id.",
      "Set `VAPOR_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` in the environment. These apply only to processes that see the variable; a running `vapord` or an app started elsewhere does not, so use `vapor telemetry disable` to turn telemetry off for everything on the machine.",
      "In Vapor for Mac, turn off \"Share usage counts and crash reports\" in Settings. In Vapor for iOS, turn it off in Settings, under Privacy.",
      "On a managed Mac, set `DisableTelemetry` to true in the `town.vapor` preference domain.",
      "Processes that see a `CI` variable, debug builds, and builds not produced by the official release workflow send nothing.",
      "Set `VAPOR_TELEMETRY_DEBUG=1` to print each event to standard error instead of sending it.",
    ],
    codeBlocks: [{ title: "Turn telemetry off", lang: "bash", code: TELEMETRY_OPT_OUT_COMMANDS }],
  },
  {
    // spec[ref telemetry.privacy.deletion]
    id: "retention",
    heading: "Retention and deletion",
    paragraphs: [
      "PostHog keeps events for the default retention period of our PostHog plan. Events sent under an install id that was never linked to an account are not tied to a person.",
      "Delete your vapor.town account from account settings on vapor.town or in Vapor for iOS; both call `DELETE /api/account`. Deletion first cancels any Vapor Pro subscription in Stripe immediately and closes any open checkout. Then it revokes every paired device, closes their relay connections, deletes your synced data (your sync database and stored files), and deletes your account with its sessions, passkeys, sign-in links, billing records, and devices from vapor.town. If any step fails, nothing after it runs, and trying again finishes the deletion.",
      "Deleting your data on vapor.town cannot recall content sent to AI providers. Local drafts, shared items, session history, trails, and files on your devices can outlast deletion.",
      "The selected host saves an imported attachment in Vapor files before starting the session. Other sessions there can read it, even if launch fails. On that host, use `vapor files ls` to find the copy and `vapor files rm <id>` to move it to the trash.",
      "When vapor.town rejects a paired machine's sign-in, `vapord` discards queued usage events. New CLI and daemon events use a fresh install id instead of your former account id.",
      "If a Vapor Pro subscription still starts after your account is deleted (a checkout that completes at that moment), vapor.town cancels it and refunds what it charged.",
      "When PostHog deletion is configured, vapor.town asks PostHog to delete the person for your account id, then records one `account_deleted` event under that id without a person profile. Events never linked to your account stay in PostHog until its retention period ends.",
      "vapor.town does not delete your customer record in Stripe. Stripe keeps it, with your invoices and payments, under its own retention rules; vapor.town marks it as belonging to a deleted account.",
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
