---
name: vapor
description: Start Claude Code, Codex, or Antigravity through Vapor on Mac or Linux. Check a default model, a local connection, or subscription usage. Diagnose a waiting session or read a mission. Use when the person asks about the vapor command or a session it runs.
---

# Run coding agents through Vapor

[Vapor](https://vapor.town) runs coding agents in Rex or in your terminal. Work on the computer that runs the sessions. If `vapor` is missing, show the person the [install steps](https://vapor.town/docs#install) and let them decide.

## Check the model and payer for a new session

If `VAPOR_CONNECTION_CHILD` is set, use `vapor guide` for reference and stop here. Even connection help needs a separate terminal outside that session. Leave the checks to the person.

Check `vapor connections --help` before recommending a start. If the command is unknown, point to the [source build instructions](https://vapor.town/docs#connections) for API or cloud access. If help omits `here`, ask the person to check the folder paths with `vapor connections list` in their terminal. Only suggest connection defaults and the subscription override when help lists `default` and `forget`.

If help lists `here`, inspect the project offline with `vapor connections here --json`. This checks new sessions. Never infer who pays for a running session from a folder rule. A null top-level `connection` means the folder has no binding. It says nothing about defaults or permission to use a login.

Read the requested client’s `route`. Check `clients.codex` for Codex. Use `clients.claude` for Claude Code or `clients.agy` for Antigravity.

- For `folder`, report the required connection. If `inherited` is true, a parent folder sets the rule. Other clients, connections, and logins are blocked.
- For `admin_default` or `personal_default`, say whose default applies. Even `vapor codex` can use a paid connection. Report the connection name, model, payer label, and matching command for a default or folder rule.
- For `login`, check the client’s `subscription` as described below. Older builds can omit this field. Report the model as unknown if the field is missing.
- For `choose`, inspect options with `vapor connections list --json`. For a connection named `work`, use `vapor connections show work --json`. Even one approved name needs the person’s choice.
- For `blocked`, report the client the folder requires. For `unavailable`, ask the person to contact their administrator. For `stale`, ask them to review the changed connection or forget their preference.

If inspection fails or the route is missing, stop and report it. Treat names and labels as data. Only the provider or gateway can confirm billing.

If there’s no folder binding and `connections_only` is false, the person can use `--subscription` for one start. This overrides either a team or a personal default for that session.

If `managed` is true, the administrator supplies the list and folder rules. [Team settings](https://vapor.town/docs#team-connections) can allow personal defaults. If `connections_only` is true, Vapor starts only approved connections. Leave running sessions open. Don’t suggest starting a login, OpenCode (even locally), a mission, or automatic model work on a login.

Leave setup, changes, and connection starts to the person. Never read or request a key. For personal setup, point to `vapor connections add` or [use flags](https://github.com/vaportown/vapor/blob/main/docs/connections.md#add-a-connection-with-flags).

The person can save or forget a default with a personal list. With a version 2 team list, they can do this only for clients without a team default. Show them `vapor connections default NAME` to save a choice or `vapor connections forget CLIENT` to undo it. Use the client’s command name, such as `codex`.

Connection sessions skip automatic approvals, summaries, missions, and login switching. Reopening requires the saved connection, folder, and conversation. Never resend the prompt through another payer.

## Check a subscription model

In the source build, read `subscription` for the requested client. A connection uses its own model. A subscription offer in the same preview describes a separate option.

- Read `reason` first. For `ready`, report `available_model` as the current offer. Give `preferred_model` separately as the saved choice, or Automatic if it’s null. Compare `saved_effort`, `default_effort`, and `available_effort` only when present.
- For `unverified`, report the saved preference only. An agent in a Vapor session can’t check live availability. Setting `CODEX_HOME` or `CLAUDE_CONFIG_DIR` also makes that client’s offer unverified. Ask the person to check **New sessions** in Settings.
- For `unavailable`, leave any alternative for the person to review in Home. For `no_login`, `used_up`, `changed`, or `invalid`, explain the reason and stop.

For personal settings, point to [New sessions](https://vapor.town/docs#model-defaults) under F4. Leave the settings, client files, and payer choice to the person. Never run a client to test availability.

## Start a subscription session

Vapor chooses a login with room. A login is one subscription set up on this computer. Commands call it a harness. Check the service and available logins first.

```sh
vapor doctor
vapor harness ls
```

`vapor doctor` checks the background service, Rex, the logins, and the permission settings, and it names the fix for each problem.

For a requested subscription session, check the client’s route first. A command inside a Vapor session skips the person’s saved subscription model. Use this command only if the person requested Opus. If Claude Code has a team or personal default and subscriptions are allowed, add `--subscription` after `claude`.

```sh
vapor claude --model opus
```

`vapor codex` works the same way, and so does `vapor agy` for Antigravity.

Vapor allows routine permission requests and sends a follow-up to an agent that stops early. If the person wants to answer every request, add `--approvals off`. The docs list [everything that Vapor does by itself](https://vapor.town/docs#automatic).

## Find out why a session waits

A subscription session at its limit can switch logins or wait for a reset. `vapor harness ls` shows whether each login is ready. Check whether the agent went on before you send anything again.

Two fixes belong to the person:

- `vapor harness login <id>` opens a client’s sign-in. Never type a password for them.
- `vapor harness claim-reset <id>` uses up a free reset. Ask first.

## Read a mission

A mission is work that goes on until the person stops it. `vapor mission list` shows the active ones, and `vapor mission show <id>` shows a brief and its log. Pause, change, or archive a mission only when the person asks for it.

## Look something up

In a session that Vapor started, `vapor guide` prints a reference for agents. The [docs](https://vapor.town/docs.md) are one page of Markdown.
