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
      "When you sign in to a Vapor account, the app sends one `$identify` event linking the install id to your opaque Vapor user id, then uses the user id while you stay signed in. Signing out sends `account_signed_out`, replaces the install id, and returns to anonymous events.",
    ],
  },
  {
    id: "crashes",
    heading: "Crash and error reports",
    paragraphs: [
      "A crash or caught error sends an `$exception` event: the exception type, the message, and the module and function names of each stack frame. Before sending, Vapor replaces home directories with `~` and removes emails, bearer tokens, API keys, JWTs, `token=` and `password=` values, AWS keys, and credentials in URLs, then caps the message at 1 KB. vapor.town applies the same scrubbing again before forwarding.",
    ],
  },
  {
    id: "website",
    heading: "Events from vapor.town",
    paragraphs: [
      "The site counts page views, page load timings, and script errors, without cookies. Anonymous visitors get a random id that lasts for one browser tab. When you are signed in, the site uses your Vapor user id. The site sends nothing when your browser has Do Not Track or Global Privacy Control turned on.",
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
      "The request names the product, its version, the release channel, the operating system, the processor architecture, and the install method. It carries no install id, user id, or cookie. vapor.town keeps only a daily count per combination of those values. When vapor.town cannot be reached, Vapor reads the latest release from GitHub instead, and GitHub sees that request.",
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
      "Set `VAPOR_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` in the environment.",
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
      "Deleting your Vapor account on vapor.town/account cancels any subscription, revokes your devices, and deletes your account and synced data from vapor.town. When the deletion service is configured, vapor.town also asks PostHog to delete the person and events for your user id. Stripe keeps billing records for as long as tax and accounting law requires.",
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
