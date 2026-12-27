# Watch CI and schedules across usage limits

Session monitors

Compare gh run watch, Claude Code /loop, the Monitor tool, cloud schedules, ChatGPT schedules, and codex exec, then keep a CI watch alive across switches.

Suppose your coding agent starts a 20-minute CI workflow and hits a usage limit. You want the result in the same conversation, even if another login finishes the work.

To keep a watch alive across logins or clients, move the clock out of the coding client into a local daemon. [Vapor](/) runs Claude Code, Codex, Antigravity, and OpenCode inside [Rex](https://www.superlogical.com/rex). Vapor’s local service (`vapord`) tracks each watch by `VAPOR_SESSION_ID` and wakes whichever client runs the session next.

A session monitor survives a login switch. Closing the session ends the monitor. If the result matters after you close it, [give the run to a mission](/blog/long-running-coding-agents#wake).

## Compare what you already have {#compare-options}

Hold one workflow fixed across every option. You pushed a release tag, a GitHub Actions workflow is running, and you want your active session to verify the assets when it finishes. For a second case, suppose you want a reminder every 10 minutes while you test the build in that session.

Vendor details below come from official documentation checked on December 27, 2026. We tested the `vapor monitor` commands locally with [this build of Vapor](https://github.com/vaportown/vapor/releases/tag/v0.8.13).

| Approach | Idle calls | Wakes next client |
| --- | --- | --- |
| [`gh run watch`](https://cli.github.com/manual/gh_run_watch) | None (3s poll) | No |
| [Claude Code `/loop`](https://code.claude.com/docs/en/scheduled-tasks) | One turn per tick | No (same login on `--resume`) |
| [Claude Code `Monitor`](https://code.claude.com/docs/en/tools-reference#monitor-tool) | On output or deadline | No |
| [Claude `/schedule`](https://code.claude.com/docs/en/routines) | Per cloud trigger | Cloud only |
| [ChatGPT schedules](https://developers.openai.com/codex/app/automations) | Per scheduled run | No (one app login) |
| `cron` + [`codex exec`](https://developers.openai.com/codex/noninteractive) | Per scheduled run | No (fresh or resumed CLI run) |
| `vapor monitor` | None for GitHub runs; per tick for timers | Yes |

Every alternative wins in a distinct situation:

| Approach | Better than Vapor at |
| --- | --- |
| `gh run watch` | Working in any shell script with `--exit-status` and zero extra setup |
| Claude Code `/loop` | Quick recurring prompts inside one Claude Code session (1-minute minimum; 30-day expiry on v2.1.330+, 7 days on earlier versions) |
| Claude Code `Monitor` | Streaming arbitrary local logs, file watchers, or WebSockets |
| Claude `/schedule` | Running on cloud infrastructure while your laptop is closed (1-hour minimum, API, or GitHub events) |
| ChatGPT schedules | Running local project schedules in the ChatGPT desktop app without Rex |
| `cron` + `codex exec` | Running scripted non-interactive Codex jobs or resuming a saved run from OS cron or CI |
| `vapor monitor` | Baseline |

## Why polling inside the agent breaks {#why-in-session-breaks}

In-session watches break in two ways.

First, prompt-based loops spend usage when nothing has changed. Running `/loop 5m` sends your session context back to the model every five minutes while a build sits queued. Claude Code’s [schedule reference](https://code.claude.com/docs/en/scheduled-tasks) runs `*/5 * * * *` every 4 minutes 45 seconds to stay inside the five-minute prompt cache. Every tick still produces a model turn.

Second, background watches and client timers do not cross a handoff. Running `gh run watch` in a separate terminal survives a switch, but it prints to that shell instead of waking the replacement agent. Running `gh run watch` or Claude Code’s `Monitor` tool inside a session avoids idle calls while waiting. However, the Monitor tool stops at a five-minute default deadline, with a 30-minute maximum or 10 minutes in single-prompt `-p` runs. Claude Code’s [limitations section](https://code.claude.com/docs/en/scheduled-tasks#limitations) notes that `claude --resume` and `claude --continue` restore eligible scheduled runs within the same login. They do not restart background Bash commands or `Monitor` watches. If you move to a second `CLAUDE_CONFIG_DIR` or continue in Codex, an in-session watch stops with the old process.

## When built-in tools are enough {#when-built-in-tools-fit}

Use a built-in command whenever it solves the job directly.

- **One terminal wait with a pass/fail exit code.** Run `gh run watch` in a shell and chain your follow-up command:

```sh
gh run watch 52040951746 --repo vaportown/vapor --exit-status
```

- **A short loop inside one Claude Code login.** If your subscription has room and you stay in Claude Code, `/loop 10m check whether the deploy finished` needs nothing else.
- **Unattended checks while your laptop sleeps.** Every local daemon pauses when your Mac or Linux machine sleeps. Use [Claude cloud schedules](https://code.claude.com/docs/en/routines) or GitHub Actions for offline runs.

## Keep the watch in a local daemon {#keep-the-watch-outside-the-client}

The `vapor monitor` command moves the timer and GitHub poller into `vapord`, Vapor’s local background service. `vapord` stores each monitor in SQLite under `VAPOR_SESSION_ID`. That ID stays unchanged across login switches and cross-client handoffs.

### Watch a GitHub Actions run with zero idle tokens

Start inside a live Vapor session with `vapord` running and `gh` signed in. Check for the same watch with `vapor monitor ls`. Substitute your run’s HTTPS URL (including GitHub Enterprise) or `owner/repo#id`. You can add a prompt for the agent.

```sh
vapor monitor add --github-run vaportown/vapor#52040951746 \
  --label "Release build" \
  --key release-build-52040951746 \
  "Verify the published assets and report any failed job."
```

Vapor prints the monitor ID and polling interval. The IDs below are examples.

```text
Watching Release build (mon-example, polling every 1m, session example).
```

`vapord` polls `gh api repos/vaportown/vapor/actions/runs/52040951746` every minute by default. Pass `--every` to adjust the cadence down to 30 seconds. The agent stays idle and uses zero tokens while the build runs. Poll errors back off exponentially up to 5 minutes, or the configured interval if longer. Run `vapor monitor show <id>` to inspect the latest error. When GitHub reports a completed run, `vapord` queues one `Vapor:` wake prompt with the conclusion and your next step.

### Schedule reminders in this conversation {#schedule-a-recurring-check-for-external-pages}

While you test a build, you want a reminder to check the beta review every ten minutes. Use `--every` for recurring reminders or `--in` for one.

```sh
vapor monitor add \
  --every 10m \
  --max-checks 3 \
  --until 40m \
  --key beta-reminder-loop \
  "Remind me here to check the beta review."
```

The reminders end when you close the session. If the agent should keep checking for approval after you leave, [schedule a mission](/docs#mission-wake). A successful workflow can mean the status check ran while the review is pending.

Pass `--key` to make registration idempotent. If a reply is lost or a replacement client retries the command, `vapord` returns the active monitor instead of creating a duplicate. Run `vapor monitor done <id>` once the watched work finishes.

### What changes when a session is busy, switches, or resets

Three everyday cases change what happens next:

- **The session is mid-turn when a timer fires.** Wakes use `main` delivery mode, so Vapor waits for an empty prompt and never interrupts typing or an approval. While an earlier timer wake is queued or claimed in the inbox, `vapord` skips duplicates and keeps the remaining check count.
- **The session switches logins or clients mid-watch.** If Claude Code hits its limit and Vapor moves the pane to another login or Codex, `VAPOR_SESSION_ID` stays unchanged. When the GitHub run completes, `vapord` resolves the live wrapper and wakes whichever client runs the session.
- **You reset the conversation or close the session.** Running `/new` in Codex or Antigravity, or `/clear` in Claude Code, cancels active monitors so old prompts never wake unrelated work. Closing the session ends its monitors. After a `vapord` restart, once a due monitor first sees its session missing, `vapord` waits 120 seconds for the wrapper to reconnect before closing the monitor.

## Limits {#limits}

- **Local machine required.** `vapord` runs on your computer. Use cloud schedules or GitHub Actions if the watch must run after you close your laptop.
- **No arbitrary shell commands in `vapord`.** The daemon runs only `gh api` against a validated GitHub host, repository, and run ID with a 20-second timeout per poll. Arbitrary local watchers belong in a script or inside the session.
- **Intervals and caps.** Intervals run from 30 seconds to 7 days, or strictly under 7 days for recurring timers with more than one check. Recurring timers allow 1 to 200 checks (default 24) and up to 16 active monitors per session. Default lifetime is 24 hours and caps at 7 days. Longer intervals raise that default to the interval plus 1 hour for single-check timers, or twice the interval for recurring timers and GitHub runs.
- **When another Vapor command fits better.** Use [`vapor land --no-merge`](/docs#checks) to watch required pull request checks and commit updates without requesting a merge. Request a merge only with permission and review.

See the [session monitors reference](/docs#monitors) for every subcommand. If a session stopped at a limit before you set a watch, see how to [resume a Claude Code session after a usage limit](/blog/rex-and-the-layer-above-the-harness).
