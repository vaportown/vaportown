---
path: /docs
title: Docs
description: Install Vapor, start coding agents from one screen in Rex, answer them, find their work again, and see how much of each subscription is left.
styles: .prose > ul:first-of-type { columns: 2; max-width: 420px; list-style: none; padding: 0; } .prose > ul:first-of-type li { margin: 0; } .prose > ul:first-of-type a { display: inline-block; padding: 4px 0; } td:first-child { min-width: 104px; } .prose li pre { margin: 10px 0 14px; } .prose p code, .prose li code, .prose td code { white-space: nowrap; } .prose pre code { white-space: inherit; } @media (max-width: 620px) { .prose pre:not(:has(.language-text)) { white-space: pre-wrap; } .prose li pre { margin-left: -20px; } #logins ~ table, #logins ~ table tbody, #logins ~ table tr, #logins ~ table td { display: block; } #logins ~ table thead { display: none; } #logins ~ table tr { border-bottom: 1px solid var(--line); padding: 10px 0; } #logins ~ table tr:first-child { border-top: 1px solid var(--line); } #logins ~ table td { border: 0; padding: 0; } #logins ~ table td + td { color: var(--soft); } } @media (max-width: 360px) { .prose pre { font-size: 11.5px; padding: 12px 10px; } }
---
# Docs

Vapor is one terminal screen that runs in [Rex](https://www.superlogical.com/rex). Type what you want done, and a coding agent starts in its own pane. From the same screen you answer agents, find their work again, and see how much of each subscription is left.

- [Install](#install)
- [Start an agent](#prompt)
- [Keys](#keys)
- [Answer an agent](#answers)
- [Sessions](#sessions)
- [Missions](#missions)
- [Usage](#usage)
- [What Vapor does by itself](#automatic)
- [Logins](#logins)
- [OpenCode](#opencode)
- [Fix a problem](#trouble)
- [Update](#update)
- [Remove Vapor](#remove)

## Install {#install}

You need:

- A Mac with Apple silicon, or Linux on x86-64 or ARM64.
- [Rex](https://www.superlogical.com/rex/docs/installation). On Linux it runs as a server, and you open it from Rex on another device.
- A client, which is the program that runs an agent: Claude Code, Codex, Antigravity, or OpenCode.

Then:

1. Run the install script. It checks the download and puts `vapor` in `~/.local/bin`.

   ```sh
   curl -fsSL https://vapor.town/install.sh | sh
   ```

2. Open a pane in Rex and start Vapor. Its screen gets a group of tabs of its own.

   ```sh
   vapor
   ```

3. Press Enter to add the logins it found, or pick a client to sign in to. This starts a small background service, which runs while you are logged in to the computer.

4. Type a prompt and press Enter.

Vapor also asks whether it may write [summaries](#summaries), and whether Cmd+J should open it from anywhere in Rex. Read [what it does by itself](#automatic) before you start.

If your shell can’t find `vapor`, add this line to its settings file, such as `~/.zshrc`, and open a new pane:

```sh
export PATH="$HOME/.local/bin:$PATH"
```

Rex calls a group of tabs a session. On this page, a session is one conversation with an agent.

## Start an agent {#prompt}

Describe the work and press Enter. The line under the prompt names the client, model, effort, and folder that Enter will use:

```text
Fix the flaky upload test
Claude  Opus  high       /src/api
```

The agent starts in its own pane while you stay here. The line says “Started. Enter opens it.” and then shows your default again.

Until you save another default, that is Claude’s Opus at high effort, or the first model of a client that you have. The folder is the one where you ran `vapor`. From your home folder, it’s the one you used last.

### Choose the model, effort, and folder

Press Tab to open a board with every client, model, and effort level. Move with the arrow keys and press Enter to start. Press Tab again for your last choice, or Ctrl+S to make a choice your default.

You can also type names in the prompt:

```text
@sol @max fix the flaky upload test
```

| Type | To use |
| --- | --- |
| `@sol` | A model, in the newest release that your login offers |
| `@max` | An effort level, such as low, high, or max. The board shows what a model has. |
| `@api` | A folder, by its name |
| `@mission` | Your text as the brief of a [mission](#missions) |
| `@` | Your last choice |

One letter is enough for most models: `@s` is Sol. Other text after `@`, such as `@src/main.rs`, stays in the prompt.

| Client | Models, default first |
| --- | --- |
| Claude Code | Opus, Fable, Sonnet |
| Codex | Sol, Astra, Terra |
| Antigravity | Neon, Carbon, Helium |
| OpenCode | DeepSeek, Kimi, Mistral, or a local model |

Vapor starts the model you chose, never another. If that model is used up, the line says when it returns, and Enter starts nothing.

### Start one in this pane

To run a client in the pane you are in, name it. Anything after the name goes to the client:

```sh
vapor claude --model opus
```

`vapor codex` and `vapor agy` work the same way. The second one starts Antigravity.

## Keys {#keys}

| Key | What it does |
| --- | --- |
| Enter | Start an agent, send an answer, or open a row |
| Shift+Enter | Add a line. Alt+Enter and Ctrl+J do the same. |
| Tab | Open the board. On a request, go to the next answer. |
| Shift+Tab | Raise the effort one level |
| Up, Down | Move between rows |
| Left, Right | Change the model or the answer |
| Esc | Close what is open, or go back to the prompt |
| Ctrl+F | Find a session |
| Ctrl+G | Write the prompt in `$EDITOR` |
| Ctrl+S | Make this choice the default |
| Ctrl+Z, Ctrl+Y | Undo, redo |
| Ctrl+C | Clear the prompt. On an empty prompt, press it twice to quit. |

You can also click or tap everything. If Vapor restarts, your unsent prompt comes back.

If you said yes to Cmd+J, it opens Vapor from any pane in Rex. To add it later, run `vapor rex key` and put the lines it prints into Rex’s `init.lua`.

## Answer an agent {#answers}

When an agent needs you, its request appears under the prompt with the answers you can send:

```text
Rotate the signing keys            4m
Run ./scripts/rotate-keys.sh --env
    staging --dry-run

Allow once    Reject    Later    Open
```

1. Press Down to reach the request.
2. Press Left or Right to pick an answer.
3. Press Enter to send it.

Later moves the request to the end of the queue. Open goes to the agent’s pane, which is also where you handle sign-ins, errors, and prompts that Vapor can’t read. If more than one agent waits, “3 more need you” opens the whole list.

A long command or a change to files shows its answers after you have seen all of it. If the request changed, or someone answered first, Vapor sends nothing and says so.

You see fewer requests than your agents make, because [Vapor allows the routine ones](#automatic).

## Sessions {#sessions}

The sessions row counts your agents, such as “9 working / 3 done”. Press Enter on it to open the list, which follows the order of your tabs in Rex.

| In the list | What it does |
| --- | --- |
| Letters | Search titles and summaries |
| Tab | Show all, working, done, or closed sessions |
| Shift+Tab | Sort by Rex’s order or by last update |
| Right | Show the chapters: each part of the work, with a summary |
| Enter | Go to the pane, or open a closed session again |

Agents in another terminal are under “Outside Rex”. Agents that you started without Vapor aren’t in the list. After Rex restarts, Vapor offers to open the sessions that ended with it.

In a window of 100 columns or more, the request or session you point at opens in full at the right. From 150 columns, your sessions stay in view next to it.

Vapor uses at most three groups of tabs in Rex: one for its screen, one for sessions, and one for missions. It moves nothing else. To let it switch between groups, turn on Remote Control in Rex under Settings > General > Client Info.

## Missions {#missions}

A mission is work that goes on until you stop it. Write the brief, name `@mission`, and press Enter:

```text
@mission keep the tests green
```

A chat opens, and a manager takes over. It picks models, starts sessions, and checks their work. In a Git repository, each session gets its own branch. To change anything, say it in the chat, such as “check every day at 9” or “stop after the release”.

A mission’s questions join the others under your prompt, and the rest of its work goes on while you decide.

Press Enter on the missions row to see each brief, its sessions, and its log. From there you can pause, resume, archive, or reopen a mission. The same works in a terminal, with the ID or the title:

```sh
vapor mission list
```

```sh
vapor mission pause "Keep the tests green"
```

If you close the chat’s pane, Vapor archives the mission a minute later. If you close the whole Missions group in Rex, its missions pause, and Vapor asks whether to resume them.

Vapor keeps the computer awake while agents work. Closing a laptop’s lid puts it to sleep, and the work waits until you open it.

## Usage <a id="trail"></a> {#usage}

One line says what to expect from your subscriptions. It is an estimate from your last two days of use.

| The line | What it means |
| --- | --- |
| On pace, resets Mon 7pm | What is left lasts until the reset. |
| Depleted Sat 10pm, resets Mon 1pm | At this speed, every login is empty on Saturday at 10pm. |
| Speed up: 40% expires Mon 1pm | You will lose that much unused at the reset. |
| Empty, resets in 44m | Nothing is left. Sessions wait for the first login with room. |

Under it, each login shows what is left, when it resets, and its speed over the last three hours.

A new session starts on the login that resets first, so less expires unused. If every login is empty, sessions wait, and each goes on by itself when a login has room.

While a mission is active, the last login with room holds back 10% for mission managers. Press Enter in a waiting session to let it use that part.

To see what your sessions would cost at API prices, read them in and then ask:

```sh
vapor trail sync
vapor trail fuel
```

## What Vapor does by itself {#automatic}

Five things happen without a question each time.

### It allows routine requests {#reviews}

Vapor allows routine permission requests, once each. A model on one of your logins reviews the others. It can allow a request but never reject one. What it doesn’t allow comes to you, and so does every request about money, secrets, or a large deletion.

It also turns on the automatic review of Claude Code, Codex, and Antigravity, unless you start them with your own permission options.

To turn this off, put this in `~/.config/vapor/approvals.json`. It applies to sessions that you start after that, and a client’s own settings can still allow some requests.

```json
{ "mode": "off" }
```

For a single session, use the option:

```sh
vapor claude --approvals off
```

### It continues unfinished work {#followups}

An agent that stops before the work is done can get a follow-up from Vapor, at most five in a row. The setting above turns this off, too. To turn off only the follow-ups, write this instead:

```json
{ "auto_followup": false }
```

### It moves work at a usage limit {#limits}

The session goes on in the same pane with another login of that client, or with another client if none has room. The agent gets a summary of what happened so far. Text that you typed and didn’t send stays.

To have sessions wait for their own client instead, press Enter on “At a limit: switch client” under your logins.

### It claims free resets {#resets}

Vapor uses a saved reset from Codex when a login is empty. On a Mac with [Vapor Browser](/browser), it also claims Claude’s free resets before you run out or the offer ends. If it can’t, it asks you.

### It summarizes your sessions {#summaries}

Vapor asks once whether it may write summaries. Claude Sonnet writes them on your Claude login, for at most 20 cents a day at API prices. They count against that subscription. With summaries off, search covers titles.

To change your answer later, use one of these. One fuel is one cent at API prices.

```sh
vapor history auto-summaries on \
  --source all --daily-fuel 20 \
  --turn-fuel 2
```

```sh
vapor history auto-summaries off
```

## Logins {#logins}

A login is one subscription set up on this computer. Commands call it a harness. To add another one for Claude Code, Codex, or Antigravity, name the client:

```sh
vapor harness login claude
```

It opens the client’s own sign-in. Antigravity keeps one login at a time on a computer, and the command says so before it replaces one.

| Command | What it does |
| --- | --- |
| `vapor harness ls` | List your logins and their IDs |
| `vapor harness login <id>` | Sign in again |
| `vapor harness hold <id>` | Start nothing new on it until `vapor harness unhold <id>` |
| `vapor harness claim-reset <id>` | Use a free reset that Codex or Claude offers |
| `vapor harness rm <id>` | Take a login out of Vapor. Its files stay. |

You can do the same on the screen: press Enter on a login in the usage list. Signing in to one subscription twice adds no usage.

On a Mac with [Vapor Browser](/browser), Vapor renews Claude sign-ins before they expire. When it can’t, it asks you.

## OpenCode {#opencode}

OpenCode runs outside your subscriptions. OpenRouter bills each request, or a model on your own computer runs for free with [Ollama](https://ollama.com).

Set it up and start it with one command:

```sh
vapor opencode
```

After that, OpenCode has its own row on the board. When you start one there, open its pane to check the model and folder, and confirm the start. Its permission requests stay in that pane, and it doesn’t move at a limit.

| Command | What it does |
| --- | --- |
| `vapor opencode login` | Connect OpenRouter |
| `vapor opencode models` | List the models you can use |
| `vapor opencode budget 5` | Spend at most $5 a week, counted from Monday 00:00 UTC |
| `vapor opencode usage` | Show what you spent |
| `vapor opencode --local` | Use a local model |

A local model needs tool support and room for at least 16,384 tokens of context.

## Fix a problem {#trouble}

Start with this. It checks the service, Rex, your logins, and your permission settings, and it names the fix for each problem:

```sh
vapor doctor
```

| What you see | What to do |
| --- | --- |
| `command not found: vapor` | Add the folder to your PATH, as in [Install](#install). |
| A login asks you to sign in | Press Enter on it, or run `vapor harness login <id>`. |
| An update made things worse | Run `vapor update --rollback`. |
| A session is missing | Press Ctrl+F and type a word from its title. After a crash, run `vapor sessions resume`. |

On Linux without systemd, run the service yourself in a pane that stays open:

```sh
vapord --state ~/.config/vapor/pool.json
```

Vapor sends usage data and crash reports, and tells you before the first time. The [privacy page](/privacy) lists what they contain. To turn them off:

```sh
vapor telemetry disable
```

## Update {#update}

Vapor installs signed releases by itself, in the background, and your sessions go on. To update at once, run:

```sh
vapor update
```

`vapor update --check` only looks, and `vapor update --rollback` goes back to the release before. If you use Vapor 0.7, read [what 0.8 changes](/docs/mac-app) first.

To be told about a release instead, set the mode in `~/.config/vapor/config.toml`. With `"off"`, Vapor looks for releases only when you run `vapor update`.

```toml
[update]
mode = "notify"
```

Then restart the service, which reads this file when it starts. Your sessions go on.

```sh
vapor daemon restart
```

If you installed Vapor with Homebrew, `vapor update` prints the command that replaces that copy.

## Remove Vapor {#remove}

1. Finish or archive your missions, and close your sessions. Copy anything that you need from `~/.local/state/vapor/worktrees`, where missions keep work that isn’t merged.

2. If you connected OpenRouter, disconnect it. If you added the Cmd+J key or the recovery rule, take those lines out of Rex’s `init.lua`.

   ```sh
   vapor opencode logout
   ```

3. Remove the background service.

   ```sh
   vapor daemon uninstall
   ```

4. Delete the programs and what they stored. This keeps Vapor Browser.

   ```sh
   find ~/.local/bin -type l \
     -lname "*/share/vapor/*" \
     -delete
   rm -rf ~/.local/share/vapor
   rm -rf ~/.local/share/vapor-opencode
   rm -rf ~/.local/state/vapor
   rm -rf ~/.cache/vapor
   rm -f ~/Library/Logs/vapord.log
   ```

5. Delete the settings. **This folder also holds the logins you added with Vapor and their conversations.**

   ```sh
   rm -rf ~/.config/vapor
   ```

Your clients and the sign-ins you made without Vapor stay as they are.

## For agents {#agents}

This page is also Markdown at [/docs.md](/docs.md). An agent in a Vapor session can print its own reference:

```sh
vapor guide
```
