---
path: /docs
schema: TechArticle
title: Vapor docs for coding agents and companion tools
description: Set up Vapor in Rex. In the source build, choose a default model for each client and use local API and cloud connections alongside subscriptions.
styles: td:first-child { min-width: 110px; } .prose li pre { margin: 10px 0 14px; } .prose p code, .prose li code, .prose td code { white-space: nowrap; } .prose pre code { white-space: inherit; } @media (max-width: 620px) { .prose p code { white-space: normal; overflow-wrap: anywhere; } .prose pre:not(:has(.language-text)) { white-space: pre-wrap; } .prose li pre { margin-left: -20px; } #automatic ~ table, #automatic ~ table tbody, #automatic ~ table tr, #automatic ~ table td { display: block; } #automatic ~ table thead { display: none; } #automatic ~ table tr { border-bottom: 1px solid var(--line); padding: 10px 0; } #automatic ~ table tr:first-child { border-top: 1px solid var(--line); } #automatic ~ table td { border: 0; padding: 0; } #automatic ~ table td + td { color: var(--soft); } } @media (max-width: 360px) { .prose pre { font-size: 11.5px; padding: 12px 10px; } }
---
# Vapor documentation

Start a coding agent in a [Rex](https://www.superlogical.com/rex) terminal pane. Return to Vapor to answer questions, reopen sessions, or check subscription limits.

## Install {#install}

You need:

- A Mac with Apple silicon, or Linux on x86-64 or ARM64.
- [Rex](https://www.superlogical.com/rex/docs/installation) for the Vapor screen. On Linux it runs as a server, and you open it from Rex on another device.
- A coding client. Use Claude Code, Codex, Antigravity, or [Grok Build](#grok) with a [subscription](#logins). For API or cloud access without a subscription, [check the source build](#connections) before installing. [OpenCode](#opencode) can use a local model.

Already have Vapor in Applications or use it from your phone? [Check your Mac setup before installing](/docs/mac-app#switch). If Finder asks to replace Vapor, cancel and check which copy you have first.

On Apple silicon with macOS 15 or later, [download Vapor for Mac](https://vapor.town/#install). Open the disk image, drag Vapor to Applications, and open it there. Choose **Install Rex** if prompted. Follow the same setup as in the terminal to choose a client, add a login, and start a session. The [Mac app](/docs/mac-app) includes the command line and service.

The Mac app and terminal installer include [Vapor Field](/field#vapor) and [Vapor Trail](/trail#start). For shell commands, use the terminal installer below. The Homebrew formula for Vapor omits Trail. Install [Grid](/grid#install) separately on macOS, Linux, or Windows. [Browser](/browser#install) is a separate Mac app.

### Ask your agent

```text prompt
Use https://vapor.town/docs#install to check for Rex, Vapor,
and my coding client on this machine. Reuse working installations.
Show me what is missing and the next step. Ask before installing
software or starting a service. For API or cloud access, follow
https://vapor.town/docs#connections. Leave sign-in, credentials,
connection changes, and session starts to me.
```

### Install by hand

The [homepage command](https://vapor.town/#install) installs Vapor and opens setup in your terminal. For OpenCode or to install without opening Vapor, use these steps.

1. Run the install script. It checks the download and puts `vapor` in `~/.local/bin`.

   ```sh
   (setup=$(curl -fsSL https://vapor.town/install.sh) && sh -c "${setup:?}" sh)
   ```

2. For [OpenCode](#opencode), run `vapor opencode` and skip the login steps below. If the installer printed a path to Vapor, add `opencode` after that path.

   For a subscription, run the installer’s last command in your project. This works when your shell finds the new copy.

   ```sh
   vapor
   ```

3. Press Enter to add the logins Vapor found. To add one, press Down to choose a client, then Enter. This starts a small background service that runs while you’re logged in to the computer.

4. Choose an effort level and review [what Vapor does by itself](#automatic). Turn off what you don’t want and press Enter on “Keep these”.

5. Try a question about your project. Type “How do I run one test here? Show me the command without running it or editing files.” and press Enter. The agent starts in its own pane. Press Enter on “Started” to see the answer, or press Ctrl+F to [find the session](#sessions) later.

Vapor asks whether Cmd+J should bring you back from any pane. To jump to a session in another Rex group, turn on Remote Control in Rex under Settings > General > Client Info.

### Connect from an iPhone, iPad, or another Mac {#remote}

To reach the desktop app, use Rex on your other device. In Rex on iPhone or iPad, choose [Add Remote Host](https://www.superlogical.com/rex/docs/reference/ios-actions) if the computer isn’t listed. If you use Cloud Relay or Nearby sessions in the Vapor iOS app, [check your setup before switching](/docs/mac-app#switch).

Keep the Mac or Linux server running Vapor awake. Follow the [Rex remote access guide](https://www.superlogical.com/rex/docs/linux/remote-access) to connect to it. Open the Vapor pane in Rex on your other device. You can [answer a request](#answers) there and return to the same session at your desk.

The agents, files, and logins stay on the computer running Vapor. Starting Vapor on a second computer opens that computer’s own sessions.

## Start an agent {#prompt}

In the terminal, describe the work and press Enter to start a subscription session. In the [Mac overview](#mac), choose **Review prompt**. Above the prompt, Vapor shows the client, model, effort, and login with its remaining usage. The folder stands below:

```text
Claude · Opus 5.6 · max  ann 62% ~2d
Fix the flaky upload test
~/src/api
```

The agent starts in its own pane, and you stay at the prompt. When a line below the prompt says “Started”, press Enter to go there.

To keep a different model for each subscription client, [set your defaults](#model-defaults) in the source build.

The folder is the one where you ran `vapor`. From your home folder, it’s the one you used last.

### Choose the model, effort, and folder

Press Tab and use the arrow keys to choose a client, model, and effort for one session. Press Tab again to keep the choice or Esc to undo it. With a draft, Enter starts the session. The picker also shows [local connections](#connections) with their payer labels when available.

You can also type names in the prompt:

```text
@sol @max fix the flaky upload test
```

| Type | To use |
| --- | --- |
| `@sol` | A model, in the newest release that your login offers |
| `@max` | An effort level, such as low, high, or max. The list shows what a model has. |
| `@ultra` | Ultra, on top of xhigh or max. The client can share large work among several agents, and it uses your limits faster. |
| `@api` | A folder, by its name |
| `@mission` | Your text as the brief of a [mission](#missions) |
| `@` | One of your last choices |

One letter and Tab are enough for most models: `@s` is Sol. The list also finds files in the folder. A file, such as `@src/main.rs`, stays in the prompt as its path, and so does any other text after `@`.

A `/` at the start of the prompt lists commands: `/model`, `/effort`, `/mission`, `/resume`, `/default`, `/editor`, and `/clear`. Any other word after it goes to the client, so `/review` works as it does there.

| Client | Models |
| --- | --- |
| Claude Code | Opus, Sonnet, Fable |
| Codex | Astra, Sol, Terra |
| Antigravity | Neon, Carbon, Helium |
| Grok Build | [Grok](#grok) |
| OpenCode | [Local models or paid OpenRouter models](#opencode) |

If only an older release of your chosen model or a lower effort has room, Vapor starts that and says so. If the model is used up, the heading says when it returns and Enter starts nothing. For a default at its limit, Home can offer an equal model and explain why, unless `switch-logins` is off.

### Set a default model for each client {#model-defaults}

Keep Sol for Codex and Sonnet for Claude Code while Home starts with Codex. Use logins that offer those models. Try this without a connection default or folder rule.

On Home, press F4. If Settings lacks **New sessions**, [build Vapor from source](https://github.com/vaportown/vapor/blob/main/README.md#build-from-source). Use the command and service from the same build.

1. Press N for **New sessions**. Choose **Codex** under **Home starts with**. With one client, Vapor skips this question.
2. Choose **Sol** under **Codex** and **Sonnet** under **Claude Code**, in either order.
3. Press Esc until you return to Home. Check for Sol above the prompt.

To try Opus once, press Tab and choose it. To keep Opus for future Claude Code sessions, press Ctrl+S in the picker. Home keeps starting with Codex. Saving never sends your draft.

You can also edit `~/.config/vapor/config.toml`. On Linux, a fresh setup can use `$XDG_CONFIG_HOME/vapor/config.toml` instead. Keep any `[update]` section. Add `[defaults]` once or edit the values already there.

```toml
[defaults]
home = "codex"
codex = "sol"
claude = "sonnet"
```

Remove a client’s line or choose **Automatic** to let Vapor pick its subscription model. See [all model and effort choices](https://github.com/vaportown/vapor/blob/main/docs/settings.md#use-a-file-instead), including Antigravity.

[Preview a fresh start in this folder](#connections). A connection uses its own model. Changing the subscription model in the file keeps any connection default in place.

### Start one in this pane

For a subscription session, use a folder where logins are allowed. In the source build, [check what would start](#connections) first. If Claude Code has a connection default, add `--subscription` after `claude` in both Claude Code commands below.

```sh
vapor claude --model opus
```

The model flag selects Opus once. In the source build, start a subscription session from your own terminal with `vapor claude`, `vapor codex`, or `vapor agy` to use your saved model. The command stops if Vapor can’t verify that model. If `CODEX_HOME` or `CLAUDE_CONFIG_DIR` selects a separate login, that client chooses its own model.

Outside Rex, the session opens in a new Rex tab. Add `--here` to keep it in this terminal.

`vapor claude --continue` opens the last conversation in this folder, whichever login has it.

## Keys {#keys}

| Key | What it does |
| --- | --- |
| Enter | Start an agent, send an answer, or open a row |
| Shift+Enter | Add a line. Alt+Enter and Ctrl+J do the same. |
| Tab | Open or close the list of models. On a request, go to the next answer. |
| Shift+Tab | Raise the effort one level. After the highest, it starts over. |
| Up | On an empty prompt, bring back an earlier one |
| Arrow keys | Move between rows, and change the model or the answer |
| Esc | Close what is open, or go back to the prompt |
| Ctrl+F | Find a session |
| Ctrl+G | Write the prompt in `$VISUAL` or `$EDITOR` |
| Ctrl+S | Save the highlighted choice as a [default](#model-defaults) |
| Ctrl+C | Clear the prompt. On an empty prompt, press it twice to quit. |
| F2 | Speak a prompt or an answer, on a Mac with macOS 26 or later. The sound stays on the Mac. |
| ? | On a row or in an empty prompt, show every key |

You can also click or tap everything. If Vapor restarts, your unsent prompt comes back.

If you said yes to Cmd+J, it opens Vapor from any pane in Rex. To add it later, run `vapor rex key` and put the lines it prints into Rex’s `init.lua`.

## Mac window and menu bar {#mac}

[Download for Mac](https://vapor.town/#install) or [build from source](https://github.com/vaportown/vapor/blob/main/docs/mac-app.md#build-and-install). The app uses its own copy of Vapor. If you use the menu bar companion or Cloud Relay, [check your setup first](/docs/mac-app#switch). To run `vapor` from a shell, follow the [terminal instructions](#install).

The download uses Sparkle to update the app and its service together. In **More options**, choose **Check for updates…** or turn **Automatic updates** off.

Click Vapor in the menu bar to open the window, or Option-click for the smaller view. Cmd+Return switches views and keeps your draft. Press Cmd+Tab to switch back from another app.

In the overview, Return adds a line to the prompt. Choose **Review prompt** to check the text and destination before you [start a session](/docs/mac-app#session).

[Compare both views in the terminal tour](https://vapor.town/#mac-preview).

## Answer an agent {#answers}

When an agent needs you, its request appears under the prompt with the answers you can send:

```text
! Rotate the signing keys    coa · 4m
  Run ./scripts/rotate-keys.sh --env
      staging --dry-run

  Allow once   Reject   Later   Open
```

Press Down to reach the request, Left or Right to pick an answer, and Enter to send it.

On a Mac, if the request comes from the foreground Rex session and you give it no input for six seconds, Vapor can bring its open screen forward. It highlights the request without choosing an answer. To stay in the current pane, run `vapor settings focus-needs off`.

**Open browser** brings the waiting [Vapor Browser window](/browser#example) forward on the Mac running Browser. Choose **Return to agent** after signing in, or **Send selection** after picking an element. The request stays in **Needs you** until you finish or cancel.

Later, or the letter L, moves the request behind the others. Open goes to the agent’s pane, which is also where you handle errors and prompts that Vapor can’t read. A sign-in has an answer that opens it. The heading counts everything that waits, such as “Needs you · 4”. Down leads from one request to the next.

A long command or a change to files shows its answers after you have seen all of it. If the request changed, or someone answered first, Vapor sends nothing and says so.

You see fewer requests than your agents make, because [Vapor allows the routine ones](#reviews).

## Sessions {#sessions}

Tap a live session or press Enter to read and reply. Esc takes you back. Ctrl+R opens its pane in Rex. Ctrl+F searches titles and chapter summaries.

In the [source build](https://github.com/vaportown/vapor#read-the-screen), sessions that need you come first. Titles and updates get up to two lines each. Open a card for the login, model, and effort. Details fill panes under 92 columns, replace the lists at 92 to 218 columns, and sit beside them at 219 or more.

Find the [fuel](#trail) chart below the latest exchange or in **Activity** (**Log** in a narrow pane). It covers up to seven days. Each bar shows what the session and its helpers used in that interval. One fuel is one US cent at reference API prices. A solid line marks a login switch. A dotted line marks a request that needed you.

“At least” means the total may be incomplete. OpenCode has no fuel readings. Sessions using a [saved connection](#connections) have no fuel chart.

In the [0.8.14 release](https://github.com/vaportown/vapor/releases/tag/v0.8.14), Tab filters by status. Shift+Tab switches between Rex tab order and latest update. Right shows chapters. At 92 columns or more, a preview opens on the right.

Vapor lists sessions it started, including those **Outside Rex**. After Rex restarts, Vapor offers to reopen the sessions that ended with it.

Vapor uses at most three groups of tabs in Rex: one for its screen, one for sessions, and one for missions. It moves nothing else. Rex calls such a group a session, but on this page a session is one conversation with an agent.

### Watch GitHub checks {#checks}

After a push, an agent in a Vapor session can watch the current branch’s pull request without asking GitHub to merge it. Use the branch you want to watch and keep the flag. Omitting it on a new watch requests a merge.

```sh
vapor land --no-merge
```

Vapor follows GitHub and GitHub Enterprise pull requests. For another branch or an Enterprise host, [choose the pull request by its full URL](https://github.com/vaportown/vapor/blob/v0.8.7/docs/landing.md).

If someone pushes during review, [check which commit passed](/blog/github-merge-queue-after-a-push) before requesting a merge.

### Wake an open session {#monitors}

For a timer or one workflow run, what should happen when you close this conversation?

- **Stop the reminders.** A monitor wakes this session, once or on a schedule. It survives a login switch and ends when you close the session.
- **Keep checking.** Start a [mission](#mission-wake) if you need a report after the session ends, even when there’s nothing to fix.

[`vapor land --no-merge`](#checks) follows a pull request’s checks across new commits without requesting a merge.

Use the [terminal installer](#install) for the CLI and service. In a Vapor session, ask the agent to run `vapor monitor ls` first. If you need a reminder to check a beta review in this conversation, give the agent a timer.

```sh
vapor monitor add --in 15m --key beta-reminder "Remind me here to check the beta review."
```

A timer sends the prompt to your agent. For recurring reminders, choose `--every 10m` in place of `--in 15m` before adding the timer. Reusing an active key keeps its original settings. To change the timer, cancel it with `vapor monitor rm <id>` first.

For a single GitHub Actions run, sign in to the GitHub CLI (`gh`). Replace `vaportown/vapor#52040951746` with your repository and run ID, or pass a full GitHub or GitHub Enterprise run URL.

```sh
vapor monitor add --github-run vaportown/vapor#52040951746 "Report any failed job."
```

To follow one [GitHub Actions rerun](/blog/github-actions-rerun-attempts), use the CLI and service from the [0.8.18 prerelease](https://github.com/vaportown/vapor/releases/tag/v0.8.18). Give the monitor a target such as `sample/api#42@2` or a run URL ending in `/attempts/2`. Both select attempt 2. Without the attempt number, the monitor follows the latest attempt.

`vapord` polls GitHub through `gh api` every minute by default and spends zero model tokens while waiting. Pass `--every` for a shorter interval down to 30 seconds. If you want the result after this conversation ends, use a [mission with a GitHub trigger](#mission-wake).

`vapor monitor` stores each watch in the local service under `VAPOR_SESSION_ID` and wakes whichever login or client runs the session next. Starting a fresh conversation with `/new` or `/clear` cancels active monitors from the earlier conversation.

Use `--until` to cap lifetime. Lifetime defaults to 24 hours and caps at 7 days. Longer intervals raise that default to the interval plus 1 hour for single-check timers, or twice the interval for recurring timers and GitHub runs.

Manage watches from your session:

- `vapor monitor ls` lists active watches.
- `vapor monitor show <id>` prints status and poll errors.
- `vapor monitor done <id>` marks a watch complete.
- `vapor monitor rm <id>` cancels a watch early.

Use `gh run watch` for a shell exit code, or cloud schedules when your laptop sleeps. Read the [comparison of CI and schedule watches](/blog/watch-ci-and-schedules-across-usage-limits) or the [monitors manual](https://github.com/vaportown/vapor/blob/main/docs/monitors.md).

## Follow a request through a handoff {#work}

An upload timed out. Did it fail, or did the reply get lost? In a session or [mission](#missions), ask your agent to track the request.

> Fix duplicate uploads. Check for a receipt before retrying. Ask another session to review the fix, then stop at a draft.

In your own terminal, list open requests across your sessions and missions. If the command is missing, [update Vapor](#update) or download the [CLI and service](https://github.com/vaportown/vapor/releases/tag/v0.8.14).

```sh
vapor work
```

If the list is empty, you’ll see “No requests to show.” Opening a conversation creates no record. For a handoff, the agent can reuse a request or start one with `vapor work start`.

Open the session or mission to see the first blocker and next step. For the history, use the number in the list. For example, `vapor work show 8` opens request 8.

- **Lost reply.** If the agent recorded an upload as pending, the request can’t finish or be canceled until someone records the outcome. Check the destination before sending again.
- **Independent review.** A verdict applies to one commit. After a fix, the agent records the new commit for another review. Ask the agent to include the request number in the review message.
- **Handoff.** From your terminal, transfer the same request within the project. A pending upload follows it. A mission waits for its open requests before finishing.

Run this to see the transfer command. Use the latest revision to avoid overwriting another edit. You can also put completion on hold or [require a Field check](/field#replay).

```sh
vapor work --help
```

The record grants no permission to push or merge. See the [agent guide](https://github.com/vaportown/vapor/blob/v0.8.14/crates/vapor/src/guide.md#pick-up-a-request-after-a-wait) for the steps your agent can handle.

## Find unfinished work with Vapor Shepherd {#shepherd}

You closed a Rex pane before the agent committed its changes. In a project you trust, run a sweep from the project folder to find the session.

```sh
vapor shepherd sweep --dir .
```

Look for `closed_in_rex_with_work` and the folder to inspect. If another live session works in the same folder, Shepherd leaves those changes out of the closed session’s report. A sweep starts no agent.

The [terminal installer](/docs#install) includes a CLI and service that disable Git file monitors and clean filters during a sweep. If Rex is disconnected, Shepherd reports that it couldn’t check for missing panes.

Omit `--dir .` to check across projects, including tracked pull requests and stalled [landings](#checks). If you know the folder, `git status --short` shows the changes directly.

See [why Git and Shepherd can both report nothing](/blog/git-worktree-prune-agent-cleanup) while a file needs saving.

For recurring checks, keep “Run Vapor Shepherd” selected during setup. For manual sweeps only, turn it off before you confirm setup. The default [mission](#missions) uses your login allowance to check for unfinished work, login problems, and low disk space every two hours. Open its log under Missions. To pause scheduled checks, run this in a terminal outside an agent session.

```sh
vapor settings shepherd off
```

## Decisions in Vapor Field {#field}

When two agents touch the same file, [Vapor Field](/field) shows who reserved it and what the last agent decided. [Look up the file](/field#vapor) in your session.

```sh
vapor field find --file src/upload.rs
```

A [tracked request](#work) can depend on a decision. If another agent replaces it, the request waits for the new decision to be read and cited.

The same project can share decisions across [Git worktrees](/docs/git-worktrees-for-coding-agents). To use the board without starting Vapor, [download Field on its own](/field#install).

## Missions {#missions}

A **mission** can keep working after the session that started it ends. For example, ask an agent to keep tests passing over time. Write the brief, add `@mission`, and press Enter.

```text
@mission keep the tests green
```

A chat opens, and a manager takes over. It picks models, starts sessions, and checks their work. In a Git repository, each session gets its own branch. The manager is told to merge nothing unless your brief or the repository’s rules ask for it. To change anything, say it in the chat, such as “check every day at 9” or “stop after the release”.

A mission’s questions join the others under your prompt, and the rest of its work goes on while you decide.

In the [source build](https://github.com/vaportown/vapor/blob/main/docs/missions.md#see-what-a-mission-used), tap a mission or press Enter for its brief, workers, log, and daily [fuel](#trail) use. Today is on the right. Lines mark login switches and requests that needed you. Choose **Open chat** to talk to the manager. At 80% of its fuel limit, a working mission shows the percentage used on its card.

In the [0.8.14 release](https://github.com/vaportown/vapor/releases/tag/v0.8.14), Enter opens the chat. Press Right for details.

From the details, you can pause, resume, or archive the mission. Run `vapor mission --help` for the commands.

If you close the chat’s pane, Vapor archives the mission a minute later. If you close the whole Missions group in Rex, its missions pause, and Vapor asks whether to resume them.

Vapor keeps the computer awake while agents work. Closing a laptop’s lid puts it to sleep, and the work waits until you open it.

### Choose what wakes a mission {#mission-wake}

Suppose you want a report when a beta review changes, even after you close the original conversation. A [monitor](#monitors) would end with that session. Give the review to a mission.

Use the CLI and matching service from the [0.8.18 prerelease](https://github.com/vaportown/vapor/releases/tag/v0.8.18). In the project folder, run `vapor mission list` to check for the same work. Preview the plan without starting a mission.

In this example, the project provides a read-only command that returns the review status of build 42. Substitute your command and build number.

```sh
vapor mission create \
  --every 6h --for 6d \
  --until-done --preview \
  "Run ./beta-status 42. Report changes or access errors. Finish only when the review says approved. Never submit a build."
```

Look for an interval of 21600 seconds. Every six hours a worker can fetch the status. A successful command can report a pending review. Check the status for approval.

The manager decides when the brief is met. In this release a scheduled worker’s result goes in the log and can wait for the manager’s next review. After six days, an unfinished mission pauses new assignments and [reports progress](#mission-stop).

Verify that the command works in the worker’s folder. If you’re replacing a monitor, use the remaining time and set `--next` to the next check’s future timestamp with its UTC offset. Remove `--preview` to start. Use the returned ID with `vapor mission show ID --json` to check the schedule before canceling the monitor in the original session.

If the evidence is already in a log, the manager can read it before assigning work.

```sh
vapor mission create "Review new test results in the log. Investigate any new failures on a branch. Report the commit and tests. Leave merging to me." \
  --every 2h --judge --for 5d --preview
```

Check the folder and brief in the preview. Look for `"judge": true` and an interval of 7200 seconds. Verify that workers can read the results and run the test in their own folders. Say what they may change, what to do if a service is down, and when to ask you. Keep secrets out of the brief. Remove `--preview` to start.

- **Check on a schedule.** With `--every 2h`, a worker runs the brief every two hours. Use this when it has to fetch fresh results. A busy scheduled worker skips the next run. Missed intervals count as one check.
- **Decide whether to assign work.** Add `--judge` to have the manager assess available evidence first. The check uses Sol or Sonnet at low effort by default. For example, choose `--judge-model sol` and `--judge-effort medium`. Each check uses your login allowance.
- **Wait for a GitHub Actions run.** Replace the schedule and judgment options with `--github-run owner/repo#42`, using your repository and run ID on github.com. Sign in with the GitHub CLI first. The service polls without model calls. The manager can act when the run finishes. Add `--notify-only` to report the result and pause without a manager turn.

To see why a mission is waiting, run `vapor mission show ID --json` with its ID. Look for `check_at` for the next check and `progress.wake.reason` for the last trigger. For retries, inspect `progress.retry_at` for the manager and `progress.worker_retries` for workers. Check `progress.pace` for fuel. Read the latest entries with `vapor mission show ID --log 12`. See [how a manager follows a failed test across a push and a lost connection](/blog/long-running-coding-agents).

The manager uses the brief to resolve routine questions. When a worker fails, the manager can check what finished, change the assignment, or continue independent work. If an action needs permission you haven’t given, or a sign-in needs your help, expect a question. A past answer records your decision for that situation.

### Wait for a rerun while other work continues {#mission-watches}

Suppose you need a second build before you can try an installer. You can review the release notes while it runs. With the CLI and service from the [0.8.18 prerelease](https://github.com/vaportown/vapor/releases/tag/v0.8.18), preview two ways to wake the manager in one mission.

```sh
vapor mission create "Review the notes on schedule. Test the installer only after the build passes. Check the upload when notified. Never publish." \
  --wait 'build=github_run:sample/api#42@2' \
  --watch 'publish=signal' \
  --every 2h --for 5d --preview
```

- **Wait once.** The name `build` points to GitHub Actions run 42, attempt 2. [The first attempt can fail and the second pass](/blog/github-actions-rerun-attempts) on the same commit. Either conclusion wakes the manager. A pending wait keeps the manager from marking the mission done. Other work can continue.
- **Watch for changes.** The name `publish` lets you signal each new upload. The watch stays active after the first signal. A signal tells the manager to check the upload. It grants no permission to publish.

Look for both names under `launch.plan.watches`. The worker schedule lets the review proceed while the build runs. Remove `--every 2h` to wait for an event before the first automatic review. Replace the sample repository and run ID, check access to the run, and remove `--preview` to start.

Use the mission’s ID in place of `ID`. Send this signal after the first upload. If you lose the reply, retry with the same key. Use a new key for each upload. Vapor remembers the last 128 keys per source.

```sh
vapor mission signal publish --mission ID --key upload-1
vapor mission show ID --json
```

Inspect `progress.watches` for the active rules and the manager’s objectives. A completed wait leaves the list of rules. Check the mission log for the result. If the upload reply was lost, the manager can record what it knows and what to verify next. An open objective keeps the mission from finishing.

The manager can set a new wait using a source you named, change what it watches, or cancel a rule. Suppose someone starts attempt 3 of the same run. Reuse the name `build` to replace the earlier wait. The manager gets the result or a wake in 30 minutes, whichever comes first.

```sh
vapor mission wait build --mission ID \
  --any build@3 --after 30m
```

For a long install test, add `--source room=capacity` when creating the mission. This makes spare capacity available as a condition without adding a rule. Include `--all room` in the wait above to require both a result and a login with room. If the timer wins, check both conditions before starting the test.

For a local check, replace the two rules in the preview with `--watch files=file:results.json` to watch the contents of one file. To follow visible names directly inside a folder, use `--watch inputs=directory:inputs`. The first reading sets a baseline. Changing a file in place leaves its name unchanged.

The [mission manual](https://github.com/vaportown/vapor/blob/v0.8.18/docs/missions.md#combine-evidence-and-set-time-bounds) shows how to wait for spare capacity, check an HTTPS response, and detect a missed heartbeat.

### Review a mission edit {#mission-edits}

An agent in a session outside the mission can propose changes to the title, brief, schedule, worker count, or auto-stop settings. Read the changed lines in **Needs you**. **Allow once** accepts that edit. **Reject** leaves the mission as it was.

### Choose when to stop {#mission-stop}

With the CLI and service from the [0.8.18 prerelease](https://github.com/vaportown/vapor/releases/tag/v0.8.18), use `--maintain` to keep checking the upload test after a repair. Choose `--until-done` for a single repair. The CLI rejects combining the two.

Use `--for 5d` to pause new assignments after five days and report the latest status, remaining workers, and required checks. Running turns can finish. This report requires no reply and can include unfinished work. Add `--until-done` if the mission can finish early.

Read the preview’s `review` list before leaving. A five-day report with a six-day interval would come before the first scheduled check. Shorten the interval or choose an earlier start.

By default, a mission keeps going until you stop it. To finish when the brief is met, add `--until-done` when creating the mission. With that option, you can cap the number of checks with `--max-checks` or set a time bound with `--until`. At either bound, Vapor pauses and asks whether to extend the mission or end it as failed. If you leave the question unanswered, it ends as failed.

### Require a test before a mission finishes {#mission-checks}

A test command can succeed after running zero tests. With [Vapor Field](/field#replay), you choose the cases a mission has to pass. Use the [terminal installer](#install) to get a matching CLI and service with Field checks.

From the root of the Vapor repository, inspect the rule that keeps a mission open while a worker has an unread result.

```sh
vapor field checks mission.worker.wait
```

Read the failure example, the control, and the two test names. The control matters because an idle worker with nothing left to report should let the mission finish. Review the test code before running the replay command Field prints.

To [require these cases on a mission](https://github.com/vaportown/vapor/blob/main/docs/missions.md#require-a-passing-test-before-a-mission-finishes), open a terminal outside an agent session. Run `vapor mission create` in the repository with no uncommitted changes. Give `--require-checks` the ID `mission.worker.wait`. Typing the flag into a prompt with `@mission` leaves it in the brief.

Replay in that terminal on the commit you want to accept. A new commit makes the earlier pass stale. If a replay stops halfway through, the mission waits for a complete run.

```sh
vapor field checks mission.worker.wait --history
```

### Set a mission limit {#mission-limit}

A mission starts without a fuel limit. You can give it one in its chat. For example, ask it to stay within 500 [fuel](/trail#fuel) over seven days. That measures $5 of work at reference API prices. At the limit, workers finish their turn. New work waits until enough usage leaves the seven-day window or you raise the limit. Only you can raise it.

To preview a weekly fuel target and a flexible start time, use the CLI and service from the [0.8.17 prerelease](https://github.com/vaportown/vapor/releases/tag/v0.8.17).

```sh
vapor mission create "Improve test coverage. Keep a small example for each new failure." \
  --target 500 --limit 650 --flex 6h --preview
```

The allowance starts at 500 fuel. Near that target, the manager can add up to 50 fuel when it reads a new worker result and assigns follow-up work. This requires complete pricing. Each further increase needs another result and use of the previous allowance. The increases expire seven days after the first one. The manager cannot raise the 650 limit.

Vapor can delay a start by up to six hours if today’s pace would exceed the allowance or logins have little room. A spent allowance, missing usage data, or an unavailable login can keep work waiting longer. The limit controls new assignments. A running turn can take the total over it.

For a health check that should run whenever a login has room, omit the fuel settings. See the [mission manual](https://github.com/vaportown/vapor/blob/v0.8.18/docs/missions.md#choose-what-wakes-the-mission) to change a plan or replace an expired window.

## Usage {#usage}

In the [source build](https://github.com/vaportown/vapor#read-the-screen), **Antigravity 87% left** means those logins have used about 13% of their primary allowance. They can still be busy. Open a login to see separate Claude limits when Antigravity reports them.

The **Agents** column counts who’s working on each login on this computer, including mission workers, managers during calls, and subagents the client reports. One [session](#sessions) with two helpers can count as three. An idle session can count as zero.

**Sessions may pause Sun 12am–1am** means sessions may run out of [logins they can use](#limits) at midnight. Work can resume around 1am when the first usable login has room. The curve shows the quota left across clients. A later rise means more quota becomes available.

| In Usage | What it means |
| --- | --- |
| 80% left, limit in 30m | A five-hour limit can stop work with 80% of the week left. |
| 5h 35% left | Only the five-hour allowance is known. |
| at limit | This login can’t take work, even if the meter still shows room. |
| empty ~Sat 11am | This allowance may run out around 11am on Saturday. |
| ready Sun 5am | This login can take work again at 5am on Sunday. |
| resets Mon | The allowance should last until Monday’s reset. |
| 40% expires Mon 1pm | Vapor expects 40% of a full week’s quota to go unused. |

Below 92 columns, tap the chart or the daily token count to see logins. Esc closes the list. Select a login for its full name and open sessions. “Next up” marks the next login, usually the one that resets first.

**Rate** averages hourly use over three hours. With continuous readings, Vapor can give the last hour more weight when usage and agent counts rise or fall together. It skips this adjustment for Antigravity logins with separate Claude limits. For later days, Vapor uses up to two days of readings.

On older screens, **Codex ~Sat 11am** estimates when Codex may hit a limit. **At its own pace** uses one login’s recent rate. **Quota · 3 clients** combines three clients’ allowances. **Login back** estimates when work can resume. **Refill** marks a later rise in quota.

While a mission is active, the last login with room reserves 10% for managers until an hour before its reset. Press Enter in a waiting session to let it use that part.

## Commands in Vapor Grid {#grid}

When several agents use the same output folder, [Vapor Grid](/grid) can run their commands one at a time. [Install Grid separately](/grid#install). On macOS or Linux, run this in a Node project with a test script.

```sh
vapor grid run --lane web -- npm test
```

Use the same lane in each terminal. On Windows or without Vapor, use `vapor-grid` in place of `vapor grid`. Grid runs locally by default. [Save a check](/docs/grid#checks) to run it by name or let a trusted computer run it over SSH. [Vapor Shepherd](#shepherd) checks disk space separately.

## Fuel in Vapor Trail {#trail}

To see what a session used, read its trail. [Vapor Trail](/trail) indexes exchanges on your computer and prices the model calls it can measure. Use the [complete release](#install) for these commands. The Homebrew formula omits the Trail helper.

```sh
vapor trail sync
vapor trail fuel
```

One [fuel](/trail#fuel) is one US cent at the reference API price. Check how many calls have a price. If the report prices one of two calls, the total covers that one call. For the time left before your login runs out, use [Usage](#usage).

For Grok Build, [check your Trail version](/docs/trail#grok).

## What Vapor does by itself {#automatic}

Setup waits for you to press Enter on “Keep these” before starting summaries or the [Shepherd mission](#shepherd). To change a choice, press F4 on Home, open Settings under Usage, or name the setting in your own terminal.

```sh
vapor settings claim-resets off
```

`vapor settings` lists them all. A change holds at once, also in open sessions. An agent can’t change one.

To let a session switch logins without moving it to another client, run `vapor settings other-clients off` before your first prompt. Summaries have their own switch.

| Setting | What Vapor does |
| --- | --- |
| `claim-resets` | Uses a free reset when a login’s week runs out, or when the offer is about to end. A full five-hour limit alone uses none. For Claude, this needs a Mac with [Vapor Browser](/browser). |
| `approve-permissions` | Allows [routine requests](#reviews), and says yes when a client asks whether you trust the session’s folder. For a whole repository, it does so only if one of that client’s logins trusts it. |
| `focus-needs` | On macOS, returns to [a waiting request](#answers) after six seconds without input in the Rex session that asked. |
| `continue-turns` | Tells an agent to go on after an error or a limit, and up to five times in a row when it leaves work undone. |
| `switch-logins` | Moves a session at its limit to [another login](#limits). Off, the session waits for its own. |
| `other-clients` | Moves it to another client if no login of its own client has room. |
| `shepherd` | Runs [Vapor Shepherd](#shepherd) on your logins. Turning it off pauses scheduled checks and keeps the log. |
| `summarize-sessions` | Has Claude write titles and chapters, for at most 20 cents a day at API prices. If no Claude login can, Codex or Antigravity does, once you accept that on the screen. Off, search covers titles. |
| `renew-sign-ins` | Renews a Claude sign-in about a week before it ends, on a Mac with [Vapor Browser](/browser). |

In the source build, **Default effort** starts at **Best**. That uses persistent on Codex models that offer it and the highest effort otherwise. **Balanced** uses medium where available. A model’s saved effort takes priority. Use its **Reset** row in **New sessions** to follow the default again.

To switch to Balanced, run this command in your terminal. In the source build, it preserves your models and saved efforts. If Settings says **Model quality**, changing it can [clear those choices](https://github.com/vaportown/vapor/blob/v0.8.18/crates/vapord/src/home/models.rs#L791-L802).

```sh
vapor settings model-quality balanced
```

If Vapor can’t claim a reset or renew a sign-in, it asks you.

### Routine requests {#reviews}

Fixed rules allow ordinary work in the project, such as changes to its files. A model on one of your logins reviews the rest. **It can allow pushes, deploys, and publishing that fit the task**, but it never rejects a request. What it doesn’t allow comes to you. So do payments, secrets, large deletions, and force pushes to a branch such as `main`, if Vapor recognizes them.

Vapor also turns on each client’s own review, unless you pass permission options of your own. That review can allow requests that Vapor never sees, and an open session keeps it after you turn `approve-permissions` off.

To review every request in one Claude Code session, use this command where subscriptions are allowed. If Claude Code has a connection default, add `--subscription` after `claude`.

```sh
vapor claude --approvals off
```

In that session, Vapor also doesn’t tell the agent to finish work that it left undone.

### At a usage limit {#limits}

With one login, your session can wait in its pane until usage resets. If you have another login with room and [switching](#automatic) is on, Claude Code and Codex can reopen the conversation there. If reopening fails or the client changes, a new conversation gets your request, recent messages, and the end of the old screen. If you type during a switch, Vapor cancels it and leaves your text where it is. Active [session monitors](#monitors) stay attached to the same session across switches.

A session in plan mode or a read-only sandbox stays there on every login and client, and its requests wait for you.

## Logins {#logins}

A login is one subscription set up on this computer. Commands call it a harness. To add another login, name the client.

```sh
vapor harness login claude
```

It opens the client’s own sign-in. Antigravity keeps one login at a time on a computer, and the command says so before it replaces one.

Each Claude or Codex login that you add has its own folder in `~/.config/vapor/profiles`. It uses the instructions and tools of your first login, such as permission rules, hooks, and skills. If a login has instructions of its own, Vapor asks before it replaces them.

For a Claude Code subscription session, your login pays even if your shell has `ANTHROPIC_API_KEY` set. The commands that the agent runs get the key. If you set `ANTHROPIC_BASE_URL` to another service or use a cloud provider, Vapor changes nothing.

| Command | What it does |
| --- | --- |
| `vapor harness ls` | List your logins, their IDs, and their folders |
| `vapor harness login <id>` | Sign in again |
| `vapor harness hold <id>` | Start nothing new on it until `vapor harness unhold <id>` |
| `vapor harness claim-reset <id>` | Use a free reset that Codex or Claude offers |
| `vapor harness rm <id>` | Take a login out of Vapor. Its files stay. |

You can do the same on the screen: press Enter on a login in the usage list. Signing in to one subscription twice adds no usage.

### Sign in to Grok Build {#grok}

If Vapor says your login doesn’t list Grok 5 Beta, you may have the [release that requires beta access](https://github.com/vaportown/vapor/releases/tag/v0.8.28). For [Grok 4.7](https://docs.grok.com/build/agents-window/help/models-and-usage/grok-4-7), [build the CLI and service from source](https://github.com/vaportown/vapor#build-from-source). In that build, choose **Grok** once. Vapor starts new sessions on 4.7 when available and switches to [Grok 5 Beta](https://docs.grok.com/build/agents-window/models/grok-5-beta) when the login lists it.

Check for the [unified Grok Build CLI](https://docs.grok.com/build/whats-new).

```sh
grok --version
```

Look for `grok 2.` and `[unified]`. Run the login command in your terminal.

```sh
vapor harness login grok
```

Choose **Sign in with Grok** for a Grok subscription or **Sign in with Grok Build** for Cursor or work SSO. A unified login can use either. Both can open a Cursor page.

Run `vapor harness status` to see the last reading. To start a session in your project, run this command.

```sh
vapor grok
```

Vapor starts only if your login offers the model and has room in its weekly or monthly allowance. The linked download requires pay-as-you-go off. The source build also accepts a [monthly limit on additional usage](https://docs.grok.com/x-subscription/spending-caps) of $1 or less.

Check the total monthly limit in [Grok billing](https://grok.com/dashboard/billing). Having $1 left on a larger limit doesn’t qualify. A request that runs past your allowance can use [prepaid credit](https://docs.grok.com/x-subscription/prepaid-balance) even with Auto Top-up off.

After a change, open **Usage**, select the login, and choose **Read again**. With the source build, you or your agent can also refresh Grok from the terminal.

```sh
vapor harness refresh grok
```

## Subscriptions and local connections {#connections}

Use a work API key for your team’s code and your subscription for personal projects. A **local connection** saves a client, model, and payer label under a name you choose. You can start one in your terminal without Rex or a subscription.

Open your project in a terminal outside an agent session. Check which commands your copy of Vapor supports.

```sh
vapor connections --help
```

If `vapor` is missing or you see `unknown subcommand`, [build Vapor from source](https://github.com/vaportown/vapor/blob/main/README.md#build-from-source). Building leaves your installed command in place. Use the full path to `target/debug/vapor` in place of `vapor` below. Setup and inspection work without the service. The screen and subscription availability checks need the service from the same build.

If help shows setup only with flags, [use those flags](https://github.com/vaportown/vapor/blob/main/docs/connections.md#add-a-connection-with-flags). Check folder bindings with `vapor connections list` instead of `vapor connections here`.

If help lacks `default` and `forget`, build from source for per-client defaults, the subscription override, and version 2 team settings.

Preview what a new session would use in this folder.

```sh
vapor connections here
```

A [folder binding](#connection-folders) can come from a parent folder. It blocks other clients, connections, and subscriptions. Check the required connection’s model and payer label. Only your provider or gateway can confirm billing.

With no folder binding, check each client. Codex might use a work connection while Claude Code uses your [saved subscription model](#model-defaults). For “Availability unknown”, check **New sessions** in Settings. A separate client login in your shell can also cause this message. Vapor never switches a subscription session to a connection at a limit.

Look for a name you can reuse.

```sh
vapor connections list
```

If your administrator supplies the list, [start with a team connection](#team-connections). Use `vapor connections show NAME` to check the client, source, model, and payer label.

### Try a new Codex connection

Install Codex if needed. Try a work API key in a folder without a binding. If `work` is taken, pick another name throughout.

1. Run guided setup.

   ```sh
   vapor connections add
   ```

   Choose **Codex with an OpenAI API key** and name it `work`. Enter a model ID your provider offers, such as `gpt-5`. Use `Work` as the payer label. Enter the **variable name** `WORK_API_KEY`, never the key itself.

   Review the settings. Type `y` to save or leave a line blank to cancel. Saving leaves your logins and folder settings alone.

2. Inspect the connection offline.

   ```sh
   vapor connections show work
   ```

   Look for `codex-api`, the model you chose, and the payer label `Work`. Neither step sends a model request.

3. Supply `WORK_API_KEY` to this terminal through your credential manager. Start Codex when you’re ready for API charges.

   ```sh
   vapor codex --connection work
   ```

You can also press Tab at the prompt in Vapor to choose `work` alongside your logins. The Rex pane that starts Codex needs the same variable. Check the model and payer. With a draft, Enter starts the session. Tab closes the list and keeps your choice. Esc restores your previous choice and keeps the draft.

Vapor keeps the session on that connection. It leaves approvals to you and skips automatic summaries and login switching. Missions can’t use a connection. Reopening a session requires the same settings, folder, and saved conversation.

See the [connection guide](https://github.com/vaportown/vapor/blob/main/docs/connections.md) for Claude Code, Antigravity, cloud profiles, gateways, and troubleshooting.

### Remember a connection for one client {#connection-defaults}

You can save or forget a default with a personal list. With a version 2 team list, you can do this only for clients without a team default.

To use `work` for Codex across projects, save it once in your terminal.

```sh
vapor connections default work
```

Check the model and payer label. In folders without a rule, `vapor codex` uses your default. If you include a prompt, Vapor asks before sending it through a default.

On Home, press Tab in a folder without a rule. **Team default** and **Your default** are recommendations. Highlight the connection and, if allowed, press Ctrl+S to remember it. In the source build, review the payer label and press Enter to confirm or Esc to cancel. Saving leaves your draft unsent.

In the source build, use your saved subscription model for one session where logins are allowed. Your default stays in place.

```sh
vapor codex --subscription
```

To switch back from a personal connection default, choose a subscription model in [New sessions](#model-defaults) and confirm. Esc cancels. To remove your preference from a terminal, name the client. The connection stays on your list.

```sh
vapor connections forget codex
```

Use `claude` for Claude Code or `agy` for Antigravity. Without a default or folder binding, Vapor uses a login if allowed.

### Use team connections {#team-connections}

Run `vapor connections here` in your project. A folder rule requires a specific connection. Otherwise, you can override a team default for one session.

If `vapor connections list` shows `dev` for Codex and this folder allows it, inspect the connection.

```sh
vapor connections show dev
```

Check the model and payer label. Ask your administrator which variable or profile to supply. Start when you’re ready for possible charges.

```sh
vapor codex --connection dev
```

Administrators can [set up team connections](https://github.com/vaportown/vapor/blob/main/docs/connections.md#configure-a-managed-computer) in the root-owned file `/etc/vapor/connections.json` with per-client defaults and no folder paths.

A team list replaces your personal list. Version 1 keeps its folder rules. Upgrade the command and service together before installing version 2, which requires `connections_only`.

- Set it to **true** to start only approved connections. Vapor blocks new subscription sessions, missions, and OpenCode starts, including local models. It skips automatic model work on logins. Running sessions stay open.
- Set it to **false** to allow subscriptions outside folders that require a connection.

Your administrator’s default takes priority. If your team requires connections and a client has no default, choose an approved name even if there’s only one. Your provider or gateway enforces access and spending limits.

### Require a connection for a folder {#connection-folders}

To require `work` for new sessions in a project, run this in its folder. For a team list, ask your administrator.

```sh
vapor connections bind work
```

In that folder and its subfolders, `vapor codex` uses `work`. The closest binding wins. A different client or connection stops before launch.

To remove the binding, run this in the folder where you set it.

```sh
vapor connections unbind
```

Check `vapor connections here` for a parent binding or client default.

## OpenCode {#opencode}

Run OpenCode with a model on your computer through [Ollama](https://ollama.com), or pay OpenRouter per request. Reaching a subscription limit won’t switch your OpenCode session.

Before downloading, [compare local coding models on aicharts](https://aicharts.io/models/local). Filter by memory, free disk space, and whether you need to edit files. Vapor checks the installed build for text generation, tool support, and at least 16,384 tokens of context.

With a model installed in Ollama, start from your project folder. You don’t need an OpenRouter login.

```sh
vapor opencode --local
```

For OpenRouter, [compare API prices and benchmark results on aicharts](https://aicharts.io/models). Check which agent ran each test. This command lists the models your version of Vapor suggests, even offline.

```sh
vapor opencode status
```

Run `vapor opencode` to choose Ollama or set up OpenRouter. After setup, press Tab at Vapor’s prompt. A dollar sign marks paid models. Choose **Search OpenRouter** to look beyond the suggestions.

Before confirming a paid session, check the model, folder, and amount Vapor reserves for one request. The final charge can exceed that amount.

On OpenRouter, Muse Glimmer 1.5 and models outside the suggestions ask for tool approval unless you pass `--auto`. Other suggested models follow your approval settings.

OpenRouter requests enable Zero Data Retention by default so upstream providers are asked not to retain prompts (OpenRouter’s safety checks apply). Pass `--no-zdr` to allow other hosts, or use `--local` to keep prompts on your computer.

| Command | What it does |
| --- | --- |
| `vapor opencode login` | Connect OpenRouter |
| `vapor opencode models` | After sign-in, list the suggested models available through OpenRouter |
| `vapor opencode models [query]` | Search OpenRouter models with default ZDR, active-traffic, coding-benchmark, and price filters |
| `vapor opencode models --all` | Show all eligible OpenRouter models without default traffic or price filters |
| `vapor opencode budget 5` | Stop at about $5 a week, counted from Monday 00:00 UTC |
| `vapor opencode usage` | Show what you spent |
| `vapor opencode --local` | Use a local Ollama model |

Narrow or widen `vapor opencode models` with optional flags:

```sh
vapor opencode models glm --max-price 5 --min-bench 40
vapor opencode models --open-weight --no-zdr
```

## Fix a problem {#trouble}

Start with this. It checks the service, Rex, your logins, and your permission settings, and it names the fix for each problem:

```sh
vapor doctor
```

| What you see | What to do |
| --- | --- |
| `command not found: vapor` | Add the line that the install script printed to your shell’s settings, and open a new pane. |
| A login asks you to sign in | Press Enter on it, or run `vapor harness login <id>`. |
| An update made things worse | Run `vapor update --rollback`. |
| A session is missing | Press Ctrl+F and type a word from its title. After a crash, `vapor sessions resume` lists the Claude sessions that you can open again. |

On Linux without systemd, run the service yourself in a pane that stays open:

```sh
vapord --state ~/.config/vapor/pool.json
```

If the problem persists, [open an issue](https://github.com/vaportown/vapor/issues/new) with your Vapor version, what you tried, and what happened. Leave out prompts, private paths, and login details. [Report security problems privately](https://github.com/vaportown/vapor/security/policy).

Vapor sends usage data and crash reports, and tells you before the first time. The [privacy page](/privacy) lists what they contain. To turn them off:

```sh
vapor telemetry disable
```

## Update {#update}

Vapor installs signed releases by itself, in the background, and your sessions go on. It does the same for Codex and Antigravity if their own installers put them on this computer. To update Vapor at once, run:

```sh
vapor update
```

Run `vapor update --check` to look for updates without installing them. To undo an update, run `vapor update --rollback`. This pauses automatic installs until you run `vapor update`.

To be told about a release instead, set the mode in `~/.config/vapor/config.toml`. With `"off"`, Vapor looks for releases only when you run `vapor update`.

```toml
[update]
mode = "notify"
```

Then restart the service, which reads this file when it starts. Your sessions go on.

```sh
vapor daemon restart
```

If you installed Vapor with Homebrew, use `brew upgrade vaportown/tap/vapor`. The formula installs `vapor` and `vapord`. For Vapor Trail, use the [complete release](#install).

## Remove Vapor {#remove}

1. Finish or archive your missions, and close your sessions. Copy anything that you need from `~/.local/state/vapor/worktrees`, where missions keep work that isn’t merged.

2. Take Vapor’s lines out of Rex’s `init.lua`, such as the ones for Cmd+J. If you connected OpenRouter, disconnect it.

   ```sh
   vapor opencode logout
   ```

3. Remove the background service.

   ```sh
   vapor daemon uninstall
   ```

4. Delete the programs and what they stored. This keeps Vapor Browser. If you use Vapor Trail on its own, leave out its two lines.

   ```sh
   find ~/.local/bin -type l \
     -lname "*/share/vapor/*" \
     -delete
   rm -rf ~/.local/share/vapor
   rm -rf ~/.local/share/vapor-opencode
   rm -rf ~/.local/share/vapor-trail
   rm -rf ~/.local/state/vapor
   rm -rf ~/.cache/vapor
   rm -rf ~/.cache/vapor-trail
   rm -f ~/Library/Logs/vapord.log
   ```

5. Delete the settings. **This also deletes the logins you added with Vapor, your personal connections and folder bindings, your saved defaults, and the conversations saved under them.**

   ```sh
   rm -rf ~/.config/vapor
   ```

Your clients and the sign-ins you made without Vapor stay as they are. On a Mac, Claude’s sign-ins for the logins you added stay in the keychain.

## For agents {#agents}

An agent in a Vapor session can print the command reference for the installed version.

```sh
vapor guide
```

If `VAPOR_CONNECTION_CHILD` is set, stop here. Leave connection checks to the person in another terminal.

Use `vapor dispatch` to start a session in another Rex pane. To contact a running session on the same computer, find it with `vapor sessions`, then use `vapor msg` to [send a message or ask for a reply](https://github.com/vaportown/vapor/blob/v0.8.7/docs/session-messaging-and-pr-shepherd.md). To follow a push, [watch GitHub checks](#checks). To keep a workflow run or recurring check alive across switches, register a [session monitor](#monitors).

Check `vapor connections --help` for [local connections](#connections). If it lists `here`, inspect the project without starting a session.

```sh
vapor connections here --json
```

A null top-level `connection` means there’s no folder binding. Read the requested client’s `route` in `clients.codex`, `clients.claude`, or `clients.agy`. Never infer who pays for a running session.

- For `folder`, `admin_default`, or `personal_default`, report the rule or default, model, payer label, and command.
- For `login`, read the client’s `subscription` if present. Report `preferred_model` as the saved choice. Check `reason` before reporting `available_model`. Only `ready` confirms an offer. For `unverified`, availability is unknown. For `unavailable`, leave the alternative for the person to review in Home.
- For `choose`, list the approved connections and leave the choice to the person.
- Explain `blocked` or `unavailable`. For `stale`, ask the person to review the changed connection.

With no folder binding and `connections_only` false, the person can use `--subscription` to override a team or personal default for one start.

To compare options, list the approved connections.

```sh
vapor connections list --json
```

For a connection named `work`, check its settings.

```sh
vapor connections show work --json
```

If inspection fails or the route is missing, stop and report it. Leave credentials, changes, and connection starts to the person. Never send a saved prompt to a different payer.

Read [this guide in Markdown](/docs.md).
