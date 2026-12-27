---
path: /privacy
title: Privacy
description: What Vapor sends, what it never sends, how to turn off usage data and crash reports, and what this website records when you open a page.
styles: .prose li > a:only-child { display: inline-flex; align-items: center; min-height: 44px; } .prose p code, .prose td code { white-space: normal; overflow-wrap: anywhere; } td { color: var(--soft); } td:first-child { width: 168px; font-weight: 700; color: var(--ink); } @media (min-width: 621px) { #event-fields ~ table td:first-child { width: 266px; } } @media (max-width: 620px) { table, tbody, tr, td { display: block; } thead { display: none; } tr { padding: 10px 0; border-bottom: 1px solid var(--line); } tr:first-child { border-top: 1px solid var(--line); } td { border: 0; padding: 0; } td:first-child { width: auto; } } @media (max-width: 400px) { .prose pre { font-size: 12.5px; padding: 12px 10px; } }
---
# What Vapor sends, and how to turn it off

Vapor sends usage data and crash reports to vapor.town until you turn them off. They never contain your prompts, your agents’ answers, or your files.

```sh
vapor telemetry disable
```

This clears the queue of unsent reports that the CLI and background service share. The Mac app and [Vapor Browser](/browser) follow the setting when they share the same consent file. Vapor Browser clears its own queue when it next checks before sending. Run `vapor telemetry status` to see which setting applies.

To turn off reporting for a command, set `DO_NOT_TRACK=1` or `VAPOR_TELEMETRY_DISABLED=1`. This affects only programs that inherit the variable. To stop a service that’s already running from reporting, use the disable command above.

The CLI also skips reporting in unofficial builds and when `CI` is set. On managed Macs, administrators can set `DisableTelemetry` to true in the town.vapor preferences.

## What the reports contain {#telemetry}

Vapor shows a notice before the first report.

| Report | Contents |
| --- | --- |
| Commands | The command name, how it started (interactive, agent, or automation), how it ended, and roughly how long it took. Never its arguments. |
| Features | A name from a fixed list and the result. For example, whether opening a session or pairing a phone worked. |
| Agents | Which kind started or moved to another login, such as Codex. |
| Activity | The first run, and a daily count while Vapor runs. |
| Updates | What a check found, versions before and after, how installation went, and whether the new service started. |
| Crashes | The error type, a filtered message, and where the program failed, including function names and line numbers in Vapor or its libraries. |
| Your setup | The versions of Vapor and your system, the chip, and how you installed Vapor. |
| An ID | A random installation ID. An app that supports sign-in can link it to your account ID and use that ID while signed in. |
| Never sent | Prompts, answers, terminal text, your file and project names, email addresses, passwords, and keys. |

vapor.town filters reports and forwards the [listed fields](https://github.com/vaportown/vaportown/blob/main/apps/web/src/server/telemetry-events.ts) to PostHog, an analytics service in the US. It leaves out your IP address and cookies and turns off location lookup. Reports with only an installation ID don’t create a profile. Start a CLI command with `VAPOR_TELEMETRY_DEBUG=1` to read its report locally instead of sending it.

- [App and CLI fields](#event-fields)
- [Website and download fields](#website-fields)

## What a model on your logins reads {#models}

Some of Vapor’s work needs a model. It runs on one of your own logins, so it counts against that login’s limits, and the text goes to its AI provider. For reviews, follow-ups, and summaries, Vapor first removes what looks like a password, key, or token, which can miss one.

| For | The model reads |
| --- | --- |
| Reviews | A permission request, with your prompt, the folder, the branch, and the last lines on the agent’s screen. |
| Follow-ups | Your prompts, the folder, and the agent’s last answers, or the end of its screen, when it stops. |
| Summaries | Your prompts, the names of attachments, and your agents’ final answers. Claude reads them. If no Claude login can, Codex or Antigravity does, once you accept that on the screen. |
| Missions | The brief, the log, the workers’ last answers, what they committed, and the titles and status of your other work. Claude Code can also open the mission’s files. |

You start a mission yourself. The others are on, and the first run lists them before Vapor writes a summary. To turn them off later:

```sh
vapor settings approve-permissions off
vapor settings continue-turns off
vapor settings summarize-sessions off
```

## What else leaves your computer {#else}

| What | Where |
| --- | --- |
| Prompts and files | To the AI provider of the agent that works on them. At a usage limit, your conversation can move to another of your logins, even at another provider. To keep it at one, run `vapor settings other-clients off`. |
| Usage | To each login’s provider. Vapor asks it how much is left, and can claim a free reset. |
| OpenCode | To OpenRouter and the company that runs the model. Zero Data Retention is on by default (pass `--no-zdr` to allow other hosts), though OpenRouter’s safety checks apply. Model search also reads coding benchmarks from aicharts.io without sending prompts or account data. A local model stays on your computer. |
| Pull requests | To GitHub. After an agent pushes one, Vapor follows its checks there. |
| Model prices | From models.dev. The request says nothing about you or your work. |
| Updates | The background service checks for updates every 12 to 24 hours even with reporting off. It sends the product, release channel, version, system, chip, and install method to vapor.town. The site can count checks by those fields without an ID. If the check fails, Vapor can ask GitHub directly. Downloads come from GitHub. [Turn off update checks](/docs#update) separately. |

Vapor counts requests for the install script and Mac update feed, along with successful and unavailable update checks. It sends daily totals to PostHog without IDs for visitors or devices. These counters skip requests with Do Not Track or Global Privacy Control.

Vapor also reads public download counts from GitHub and package registries. Those totals include repeat downloads and automated requests. They don’t identify who downloaded a file or tell us whether installation succeeded.

## What this website records {#website}

| Where | What |
| --- | --- |
| Pages | No cookies or tracking scripts. Cloudflare hosts the site and handles requests. |
| Contact form | Your message goes out as one email. The site keeps no copy. |
| Account pages | Visits, the referring site, campaign tags, your browser and system, load times, and errors. A random ID identifies the tab. Reports use your account ID after sign-in. Do Not Track or Global Privacy Control stops this. |

## Hosted Field {#hosted-field}

The [Field reader](/account) opens your export in the browser. When you save, Vapor stores the board name and selected decisions and notes in your account. Each record includes its topic, text, time, and any relative path or source link. The service can read these records. Review them for secrets before saving.

Vapor doesn’t upload project files, reservations, writer names, or session history with the board. Search runs in the browser. Opening a source link contacts that site.

A saved copy stays in your account until you replace or delete it, even after your subscription ends. Deletion clears the board’s contents and keeps its identifier to prevent a delayed upload from bringing it back. Deleting your account removes those identifiers too. Copies you downloaded stay on your devices.

## Apps and vapor.town accounts {#account}

The Mac app follows your [telemetry setting](#telemetry). The iPhone test build asks before sending reports. If you use the relay, it carries status and usage. It carries prompts and titles only if you allow it. Sync stores the records you approve.

<span id="retention"></span>An account holds your email address, passkeys, devices, and plan. vapor.town reports sign-ins, new devices, and plan changes to PostHog with your account ID, whatever your setting. [Deleting it](/account) ends a paid plan without a refund, and removes your devices and synced data. Stripe keeps payment records.

When you delete your account, vapor.town asks PostHog to delete your profile and associated events if the project allows deletion. If the request fails, those records can remain. Unlinked reports and a record of the deletion with the account ID can also remain. The deletion event doesn’t recreate the profile.

## App and CLI fields {#event-fields}

Each report can include `event`, `distinct_id`, `uuid`, `timestamp`, and `properties`. Shared properties are `app`, `app_version`, `build`, `channel`, `os`, `os_version`, `arch`, `install_method`, `schema_v`, `$process_person_profile`, and `$geoip_disable`.

| Event | Additional properties |
| --- | --- |
| `install_first_run`, `app_daily_active` | None |
| `command_run` | `command`, `origin`, `exit_class`, `duration_bucket` |
| `feature_used` | `feature`, `result`, `harness` |
| `session_started`, `rotation_performed` | `harness` |
| `update_checked` | `result` |
| `update_applied` | `method`, `from_version`, `to_version` |
| `update_lifecycle` | `method`, `from_version`, `to_version`, `stage`, `result` |
| `account_signed_in`, `account_signed_out` | None |
| `$identify` | `$anon_distinct_id` |
| `$exception` | `$exception_list`, `$exception_fingerprint`, `crash_app_version`, `handled` |

A crash entry can include `type`, `value`, `mechanism` (type and handled), and `stacktrace` (type and frames). A frame can include `module`, `function`, `lineno`, `colno`, `in_app`, `instruction_addr`, `binary_uuid`, and `platform`.

## Website and download fields {#website-fields}

Account pages use the same report format as the apps. Their shared properties are `app`, `$current_url`, `$pathname`, `$host`, `$lib`, `$process_person_profile`, `$geoip_disable`, `site_id`, `surface`, `commit_sha`, `viewport_w`, `viewport_h`, `online`, `$session_id`, `$referrer`, `$referring_domain`, `utm_source`, `utm_medium`, `utm_campaign`, `$browser`, `$browser_version`, `$os`, `$os_version`, and `$device_type`.

| Event | Additional properties |
| --- | --- |
| `$pageview` | None |
| `$identify` | `$anon_distinct_id` |
| `$exception` | `$exception_list` (crash entries as above, plus `filename` on frames), `$exception_type`, `$exception_message`, `$exception_stack_trace_raw`, `$exception_handled`, `$exception_source`, `is_chunk_error`, `asset_url`, `chunk_name`, `resource_tag`, `filename`, `lineno`, `colno`, `component_stack` |
| `chunk_load_error` | `source`, `chunk_name`, `asset_url`, `message` |
| `chunk_load_recovery_reload` | `reason`, `asset_url` |
| `page_load_vitals` | `ttfb_ms`, `dom_content_loaded_ms`, `load_ms`, `fcp_ms`, `lcp_ms`, `cls`, `transfer_kb`, `nav_type` |

The server reports account events separately from page visits. They can include `source`, `schema_v`, `$geoip_disable`, `$lib`, and `$process_person_profile`.

| Server event | Additional properties |
| --- | --- |
| `account_created`, `account_deleted`, `subscription_past_due`, `subscription_canceled` | None |
| `auth_signed_in` | `method` |
| `trial_started`, `subscription_activated` | `interval` |
| `device_paired` | `kind` |

Download reports use a package ID. Shared properties are `source`, `package`, `$geoip_disable`, and `$process_person_profile`.

| Download event | Additional properties |
| --- | --- |
| `dist_downloads` | `version`, `asset`, `artifact`, `count`, `window` |
| `dist_collection` | `required`, `status`, `collected`, `accepted` |
| `dist_requests` | `route`, `count` |
