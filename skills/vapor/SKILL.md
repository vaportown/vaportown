---
name: vapor
description: Start Claude Code, Codex, or Antigravity through Vapor on a Mac or Linux computer, find out why a session waits, check which logins have room, or read a mission. Use when the person asks about the vapor command or an agent session that it runs.
---

# Run coding agents through Vapor

[Vapor](https://vapor.town) starts coding agents in a terminal called Rex, and runs each one on a login that has room. Work on the computer that runs the sessions, and look before you change anything.

```sh
vapor doctor
vapor harness ls
```

`vapor doctor` checks the background service, Rex, the logins, and the permission settings, and it names the fix for each problem. A login is one subscription set up on this computer. Commands call it a harness.

If the command is missing, show the person the [install steps](https://vapor.town/docs#install) and let them decide.

## Start a session

Start the client that the person named, in the project’s folder. Anything after the name goes to the client:

```sh
vapor claude --model opus
```

`vapor codex` works the same way, and so does `vapor agy` for Antigravity.

Vapor allows routine permission requests and sends a follow-up to an agent that stops early. If the person wants to answer every request, add `--approvals off`. The docs list [everything that Vapor does by itself](https://vapor.town/docs#automatic).

## Find out why a session waits

A session at its limit goes on with another login, or waits for the first one with room. `vapor harness ls` shows whether each login is ready. Check whether the agent went on before you send anything again.

Two fixes belong to the person:

- `vapor harness login <id>` opens a client’s sign-in. Never type a password for them.
- `vapor harness claim-reset <id>` uses up a free reset. Ask first.

## Read a mission

A mission is work that goes on until the person stops it. `vapor mission list` shows the active ones, and `vapor mission show <id>` shows a brief and its log. Pause, change, or archive a mission only when the person asks for it.

## Look something up

In a session that Vapor started, `vapor guide` prints a reference for agents. The [docs](https://vapor.town/docs.md) are one page of Markdown.
