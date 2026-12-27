---
name: vapor
description: Start Claude Code, Codex, or Antigravity through Vapor on Mac or Linux, inspect a local API or cloud connection, check subscription usage, diagnose a waiting session, or read a mission. Use when the person asks about the vapor command or an agent session that it runs.
---

# Run coding agents through Vapor

[Vapor](https://vapor.town) runs coding agents in a terminal called Rex. Work on the computer that runs the sessions. If `vapor` is missing, show the person the [install steps](https://vapor.town/docs#install) and let them decide.

## Check a local connection

If `VAPOR_CONNECTION_CHILD` is set, use `vapor guide` for reference and stop here. Even connection help needs a separate terminal outside that session. Leave the checks to the person.

For API or cloud access, check `vapor connections --help` first. If the command is unknown, point to the [source build instructions](https://vapor.town/docs#connections). Don’t pass connection options to an older client.

Inspect the configured connections offline with `vapor connections list --json`. If the person names `work`, use `vapor connections show work --json` to read the model and payer label. Only the provider or gateway can confirm billing.

Leave setup, folder bindings, and starts to the person. Never request a key. A folder binding can make even `vapor codex` use a paid connection. The person can see bound folders with `vapor connections list` outside an agent session.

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
