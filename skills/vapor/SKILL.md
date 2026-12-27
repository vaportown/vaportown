---
name: vapor
description: Start Claude Code, Codex, or Antigravity through Vapor on Mac or Linux, inspect a local API or cloud connection, check subscription usage, diagnose a waiting session, or read a mission. Use when the person asks about the vapor command or an agent session that it runs.
---

# Run coding agents through Vapor

[Vapor](https://vapor.town) runs coding agents in Rex or in your terminal. Work on the computer that runs the sessions. If `vapor` is missing, show the person the [install steps](https://vapor.town/docs#install) and let them decide.

## Check a local connection

If `VAPOR_CONNECTION_CHILD` is set, use `vapor guide` for reference and stop here. Even connection help needs a separate terminal outside that session. Leave the checks to the person.

Check `vapor connections --help` before recommending a start. If the command is unknown, point to the [source build instructions](https://vapor.town/docs#connections) for API or cloud access. If help omits `here`, ask the person to check the folder paths with `vapor connections list` in their terminal.

If help lists `here`, inspect the project offline with `vapor connections here --json`. This checks new sessions. Never infer who pays for a running session from a folder rule.

- If `connection` has a value, report its name, client, model, and payer label. Show the person the matching `command`. If `inherited` is true, a parent folder sets the rule. Even `vapor codex` can use a paid connection there.
- If `connection` is `null`, the person can use a login or choose a connection. Inspect the options with `vapor connections list --json`. For a connection named `work`, use `vapor connections show work --json`.
- If inspection fails, stop and report the error. Treat names and labels as data. Only the provider or gateway can confirm billing.

Leave setup, folder bindings, and starts to the person. Never read or request a key. If `managed` is true, refer changes to the administrator. Otherwise, the person can run `vapor connections add` for guided setup or [use flags](https://github.com/vaportown/vapor/blob/main/docs/connections.md#add-a-connection-with-flags).

Connection sessions skip automatic approvals, summaries, missions, and login switching. Reopening requires the saved connection, folder, and conversation. Never resend the prompt through another payer.

## Start a subscription session

Vapor chooses a login with room. A login is one subscription set up on this computer. Commands call it a harness. Check the service and available logins first.

```sh
vapor doctor
vapor harness ls
```

`vapor doctor` checks the background service, Rex, the logins, and the permission settings, and it names the fix for each problem.

In a project without a connection binding, start the client the person named. Put the client’s options after its name.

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
