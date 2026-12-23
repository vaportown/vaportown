---
path: /privacy
title: Privacy
description: What Vapor sends, what it never sends, how to turn off usage data and crash reports, and what this website records when you open a page.
styles: .prose p code { white-space: nowrap; } td { color: var(--soft); } td:first-child { width: 168px; font-weight: 700; color: var(--ink); } @media (max-width: 620px) { table, tbody, tr, td { display: block; } thead { display: none; } tr { padding: 10px 0; border-bottom: 1px solid var(--line); } tr:first-child { border-top: 1px solid var(--line); } td { border: 0; padding: 0; } td:first-child { width: auto; } }
---
# What Vapor sends, and how to turn it off

Vapor sends usage data and crash reports to vapor.town until you turn them off. They never contain your prompts, your agents’ answers, or your files.

```sh
vapor telemetry disable
```

This also deletes unsent reports. [Vapor Browser](/browser) follows the same setting.

## What the reports contain {#telemetry}

Vapor sends nothing before it shows a notice.

| Report | Contents |
| --- | --- |
| Commands | The command’s or feature’s name, whether it worked, and roughly how long it took. Never its arguments. |
| Agents | Which one started, or moved to another login. |
| Activity | The first run, and a daily count while Vapor runs. |
| Updates | What a check found, and the versions before and after. |
| Crashes | The function, file, and line in Vapor or a library. A message only if it’s fixed in the code. |
| Your setup | The versions of Vapor and your system, the chip, and how you installed Vapor. |
| An ID | A random one for this computer, or your vapor.town account’s if you signed in. |
| Never sent | Prompts, answers, terminal text, your file and project names, email addresses, passwords, and keys. |

vapor.town drops your IP address and passes the rest to PostHog, an analytics service in the US. The source lists [every field](https://github.com/vaportown/vapor/blob/main/crates/vapor-telemetry/src/event.rs). Start a command with `VAPOR_TELEMETRY_DEBUG=1` to read its report instead of sending it.

## What else leaves your computer {#else}

| What | Where |
| --- | --- |
| Prompts and files | To the AI provider of the agent that works on them. At a usage limit, your conversation can move to another of your logins, even at another provider. |
| Reviews | To one of your models, even at another provider: permission requests and finished answers, with your prompts. [Turn this off](/docs#answers). |
| Summaries | To one of your models: your conversations, if you allow it. |
| Missions | To one of your models: the mission’s folder, and what its agents did. |
| Pull requests | To GitHub, when you ask Vapor to land one. Updates come from there. |
| Update checks | To vapor.town every 12 to 24 hours: the version, your system and chip, and how you installed Vapor. No ID. [Turn these off](/docs#update) separately. |

## What this website records {#website}

| Where | What |
| --- | --- |
| Pages | No cookies or tracking scripts. Cloudflare hosts the site and handles requests. |
| Contact form | Your message goes out as one email. The site keeps no copy. |
| Account pages | Visits, the site you came from, your browser and system, load times, copied commands, and errors, with your account ID once you sign in. Do Not Track or Global Privacy Control stops this. |

## Earlier apps and vapor.town accounts {#account}

The Mac app, the iPhone test build, sync, and the relay work until they are switched off. The Mac app follows the setting above, and the iPhone build asks first. The relay carries status and usage, and prompts and titles only if you turned that on. Sync stores the records you approved.

<span id="retention"></span>An account holds your email address, passkeys, devices, and plan. vapor.town counts sign-ins, new devices, and plan changes, whatever your setting. [Deleting it](/account) ends a paid plan without a refund, and removes your devices and synced data. Stripe keeps payment records.
