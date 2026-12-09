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

export function commonPropsLine(clientId: "native" | "web"): string {
  const client = TELEMETRY_CLIENTS.find((c) => c.id === clientId) as TelemetryClient;
  return `Every event also carries: ${propList(Object.keys(client.common))}.`;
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
      "Vapor sends anonymous usage events so we can see which commands and features people use, which versions are running, and where Vapor crashes. Events go to vapor.town, which keeps only the events and properties listed on this page, removes your IP address, and forwards them to PostHog, our analytics provider. Your machine never contacts PostHog directly.",
      "Usage telemetry is on by default. Each app shows a one-time notice on its first interactive run and sends nothing before that. Running Vapor without an account needs no sign-up, and turning telemetry off changes nothing else.",
    ],
  },
  {
    id: "never",
    heading: "What Vapor never collects",
    paragraphs: [],
    bullets: [
      "Prompts, model responses, terminal contents, or transcripts.",
      "File paths, repository names, branch names, host names, or command arguments.",
      "Model API keys, OAuth tokens, passwords, or the contents of your harness configuration.",
      "Email addresses or names in usage events. When you are signed in, events carry your opaque Vapor user id instead.",
      "Your IP address or location: the proxy drops the address and turns off PostHog's location lookup.",
    ],
  },
  {
    id: "cli-and-apps",
    heading: "Events from the CLI, vapord, and the apps",
    paragraphs: [
      "The `vapor` CLI, `vapord`, Vapor for Mac, Vapor Browser, and Vapor for iOS send these events. Values are fixed names from a list (a subcommand name, an exit class, a duration range), never free text.",
      commonPropsLine("native"),
    ],
    table: telemetryEventTable("native"),
  },
  {
    id: "identity",
    heading: "Anonymous id and signed-in id",
    paragraphs: [
      "Each installation picks a random install id. Events use that id and create no person profile. A random salt stays on your machine; values that must be grouped without being revealed are sent only as a salted SHA-256 hash.",
      "When you sign in to a Vapor account, the app sends one `$identify` event linking the install id to your opaque Vapor user id, then uses the user id while you stay signed in. That link also attaches the anonymous events this install id sent before you signed in to your user id. Signing out sends `account_signed_out`, replaces the install id, and returns to anonymous events that are not linked to you.",
    ],
  },
  {
    id: "crashes",
    heading: "Crash and error reports",
    paragraphs: [
      "A crash or caught error sends an `$exception` event: the exception type, a fixed message (the message template, never a message composed from your data), a fingerprint, and the module and function names of each stack frame. A module keeps only its file name, never a directory.",
      "Before sending, Vapor replaces every URL with `[url]` and every absolute or `~` path with `[path]`, removes emails, bearer tokens, API keys, JWTs, `token=` and `password=` values, and AWS keys, and caps the message at 1 KB. vapor.town applies the same scrubbing again before forwarding. On the website, script errors keep vapor.town URLs as origin and path so a failed script file can be named.",
    ],
  },
  {
    id: "website",
    heading: "Events from vapor.town",
    paragraphs: [
      "The site counts page views, page load timings, and script errors. It sets no analytics cookie. Anonymous visitors get a random id that lasts for one browser tab. Pages are reported by their published route only: a music score, whose address is the score itself, is reported as `/music/score`, and any other unknown address as `/other`.",
      "When you are signed in, the site reads your session cookie through its own session endpoint to learn your opaque user id, sends one `$identify` event that links the tab's earlier anonymous events to it, and then uses the user id. Signing out starts a new anonymous id. The site sends nothing when your browser has Do Not Track or Global Privacy Control turned on.",
      "The home page's 3D scene reports its renderer, load time, the visitor's local hour (to one decimal), and whether live local weather matched, so we can find slow or broken graphics. It never reports a position.",
      commonPropsLine("web"),
    ],
    table: telemetryEventTable("web"),
  },
  {
    id: "account-events",
    heading: "Account events recorded by vapor.town",
    paragraphs: [
      "If you have a Vapor account, vapor.town records these events itself when they happen on the server. They are keyed by your opaque Vapor user id, never your email, and they are sent whatever your device telemetry settings are, because they describe your account rather than your machine.",
    ],
    table: SERVER_EVENT_TABLE,
  },
  {
    id: "updates",
    heading: "Update checks",
    paragraphs: [
      "Vapor checks vapor.town for a newer release. The check is separate from usage telemetry and still runs when telemetry is off; turn it off with `VAPOR_DISABLE_AUTOUPDATE=1` (no background checks) or `VAPOR_DISABLE_UPDATES=1` (no updates at all).",
      "The request names the product, its version, the release channel, the operating system, the processor architecture, and the install method. It carries no install id, user id, or cookie. When counting is configured, vapor.town writes one row per request to Cloudflare Workers Analytics Engine holding only those six values (a version with an unusual suffix is stored as unknown), and reads daily counts from those rows. The rows hold no IP address or id. When vapor.town cannot be reached, Vapor reads the latest release from GitHub instead, and GitHub sees that request.",
    ],
  },
  {
    id: "relay",
    heading: "Cloud Relay and workspace sync",
    paragraphs: [
      "Vapor Pro's Cloud Relay carries the workspace information you open or send between your paired devices, such as session prompts, session states, and Forum answers. That traffic is how the service works, not telemetry, and it is never sent to PostHog. The Cloud Relay guide lists what it carries.",
    ],
  },
  {
    id: "opt-out",
    heading: "Turn telemetry off",
    paragraphs: [
      "Any one of these turns usage telemetry off. The setting is stored in `~/.config/vapor/telemetry.json` and shared by the CLI, `vapord`, and the apps on that machine.",
    ],
    bullets: [
      "Run `vapor telemetry disable`. `vapor telemetry enable` turns it back on with a new install id.",
      "Set `VAPOR_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` in the environment. These apply only to processes that see the variable; a running `vapord` or an app started elsewhere does not, so use `vapor telemetry disable` to turn telemetry off for everything on the machine.",
      "In Vapor for Mac or Vapor for iOS, turn off usage data in Settings.",
      "On a managed Mac, set `DisableTelemetry` to true in the `town.vapor` preference domain.",
      "CI environments, debug builds, and builds not produced by the official release workflow send nothing.",
      "Set `VAPOR_TELEMETRY_DEBUG=1` to print each event to standard error instead of sending it.",
    ],
    codeBlocks: [{ title: "Turn telemetry off", lang: "bash", code: TELEMETRY_OPT_OUT_COMMANDS }],
  },
  {
    id: "retention",
    heading: "Retention and deletion",
    paragraphs: [
      "PostHog keeps events for the default retention period of our PostHog plan. Anonymous events are not linked to a person.",
      "Delete your Vapor account from account settings on vapor.town or in the Vapor iOS app; both call `DELETE /api/account`. Deletion cancels any Vapor Pro subscription immediately, revokes every paired device, closes its relay connections, and deletes your account, its records, and your synced data from vapor.town. vapor.town records an `account_deleted` event.",
      "When PostHog deletion is configured, vapor.town also asks PostHog to delete the person for your user id. Anonymous events that were never linked to you stay in PostHog until its retention period ends. Stripe keeps its billing records, such as invoices and payments, for as long as tax and accounting law requires.",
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
