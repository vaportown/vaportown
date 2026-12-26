---
path: /privacy
title: Privacy
description: What Vapor sends, what it never sends, how to turn off usage data and crash reports, and what this website records when you open a page.
styles: .prose p code { white-space: nowrap; } td { color: var(--soft); } td:first-child { width: 168px; font-weight: 700; color: var(--ink); } @media (max-width: 620px) { table, tbody, tr, td { display: block; } thead { display: none; } tr { padding: 10px 0; border-bottom: 1px solid var(--line); } tr:first-child { border-top: 1px solid var(--line); } td { border: 0; padding: 0; } td:first-child { width: auto; } } @media (max-width: 400px) { .prose pre { font-size: 12.5px; padding: 12px 10px; } }
---
# What Vapor sends, and how to turn it off

Vapor sends usage data and crash reports to vapor.town until you turn them off. They never contain your prompts, your agents’ answers, or your files.

```sh
vapor telemetry disable
```

This also deletes unsent reports. [Vapor Browser](/browser) follows the same setting.

## What the reports contain {#telemetry}

Vapor shows a notice before the first report.

| Report | Contents |
| --- | --- |
| Commands | The command’s or feature’s name, whether it worked, and roughly how long it took. Never its arguments. |
| Agents | Which one started, or moved to another login. |
| Activity | The first run, and a daily count while Vapor runs. |
| Updates | What a check found, and the versions before and after. |
| Crashes | The function, file, and line in Vapor or a library. A message only if it’s fixed in the code. |
| Your setup | The versions of Vapor and your system, the chip, and how you installed Vapor. |
| An ID | A random one for this computer. |
| Never sent | Prompts, answers, terminal text, your file and project names, email addresses, passwords, and keys. |

vapor.town drops your IP address and passes the rest to PostHog, an analytics service in the US. The source lists [every field](https://github.com/vaportown/vapor/blob/main/crates/vapor-telemetry/src/event.rs). Start a command with `VAPOR_TELEMETRY_DEBUG=1` to read its report instead of sending it.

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
| Updates | To vapor.town every 12 to 24 hours: the version, your system and chip, and how you installed Vapor. No ID. The download comes from GitHub. [Turn this off](/docs#update) separately. |
| Model prices | From models.dev. The request says nothing about you or your work. |

## What this website records {#website}

| Where | What |
| --- | --- |
| Pages | No cookies or tracking scripts. Cloudflare hosts the site and handles requests. |
| Contact form | Your message goes out as one email. The site keeps no copy. |
| Account pages | Visits, the site you came from, your browser and system, load times, copied commands, and errors, with your account ID once you sign in. Do Not Track or Global Privacy Control stops this. |

## Hosted Field {#hosted-field}

The [Field reader](/account) opens your export in the browser. When you save, Vapor stores the board name and selected decisions and notes in your account. Each record includes its topic, text, time, and any relative path or source link. The service can read these records. Review them for secrets before saving.

Vapor doesn’t upload project files, reservations, writer names, or session history with the board. Search runs in the browser. Opening a source link contacts that site.

A saved copy stays in your account until you replace or delete it, even after your subscription ends. Deletion clears the board’s contents and keeps its identifier to prevent a delayed upload from bringing it back. Deleting your account removes those identifiers too. Copies you downloaded stay on your devices.

## Earlier apps and vapor.town accounts {#account}

The Mac app, the iPhone test build, sync, and the relay work until they are switched off. The Mac app follows the setting above, and the iPhone build asks first. The relay carries status and usage, and prompts and titles only if you turned that on. Sync stores the records you approved.

<span id="retention"></span>An account holds your email address, passkeys, devices, and plan. vapor.town reports sign-ins, new devices, and plan changes to PostHog with your account ID, whatever your setting. [Deleting it](/account) ends a paid plan without a refund, and removes your devices and synced data. Stripe keeps payment records.
