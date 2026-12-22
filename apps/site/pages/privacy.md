---
path: /privacy
title: Privacy
description: What Vapor sends, what it never sends, how to turn off usage data and crash reports, and what this website records when you open a page.
styles: td { color: var(--soft); } td:first-child { width: 168px; font-weight: 700; color: var(--ink); } @media (max-width: 620px) { table, tbody, tr, td { display: block; } thead { display: none; } tr { padding: 10px 0; border-bottom: 1px solid var(--line); } tr:first-child { border-top: 1px solid var(--line); } td { border: 0; padding: 0; } td:first-child { width: auto; } }
---
# What Vapor sends, and how to turn it off

Vapor runs on your computer. It sends usage data and crash reports to vapor.town until you turn them off. They never contain your prompts, your agents’ answers, or your files.

```sh
vapor telemetry disable
```

This also deletes unsent reports. [Vapor Browser](/browser) follows the same setting.

## What the reports contain {#telemetry}

Vapor shows a notice first, and sends nothing before that.

| Report | Contents |
| --- | --- |
| Commands | The name of the command or feature, whether it worked, and roughly how long it took. Never its arguments. |
| Agents | Which one started, or took over at a usage limit. |
| Days | The first run, and a daily count while Vapor runs. |
| Updates | What a check found, and the versions before and after. |
| Crashes | The function, file, and line in Vapor or a library. A message only if it is fixed text in the code. |
| Your setup | The versions of Vapor and your system, the chip, and how you installed Vapor. |
| An ID | A random one for this computer, or your vapor.town account’s if you signed in. |
| Never sent | Prompts, answers, terminal text, your file and project names, email addresses, passwords, and keys. |

vapor.town drops your IP address and passes the rest to PostHog, an analytics service in the US. The source lists [every field](https://github.com/vaportown/vapor/blob/main/crates/vapor-telemetry/src/event.rs). Start a command with `VAPOR_TELEMETRY_DEBUG=1` to read its report instead of sending it.

## What else leaves your computer {#else}

| What | Where it goes |
| --- | --- |
| Prompts and files | To the AI provider of the agent you start, through your own login. |
| Permission requests | To a model on another of your logins, with your prompt and the folder. That can be another provider. [Turn this off](/docs#answers). |
| Summaries | If you allow them, a model on one of your logins reads your conversations. |
| Update checks | To vapor.town every 12 to 24 hours, with the version, your system and chip, and how you installed Vapor. No ID. They run with reports off too. [Stop them](/docs#update). |
| GitHub | Updates, and the pull requests that you ask Vapor to land. |

## What this website records {#website}

| Where | What it records |
| --- | --- |
| Pages | No cookies and no tracking script. Cloudflare hosts the site and handles each request. |
| Contact form | Your message goes out as one email. The site keeps no copy. |
| Account pages | Visits, copied commands, and errors, with your account ID once you sign in. Do Not Track or Global Privacy Control in your browser stops this. |

## Earlier apps and vapor.town accounts {#account}

The Mac app, the iPhone test build, sync, and the relay work until they are switched off. The relay carries your agents’ status and usage, and what you send through it. Your prompts and titles go along only if you turned that on. Sync stores the records you approved.

<span id="retention"></span>An account holds your email address, passkeys, devices, and plan. vapor.town counts its sign-ins, new devices, and plan changes, whatever your setting. When you [delete it](/account), a paid plan ends without a refund, and your devices and synced data are removed. Stripe keeps its payment records.
