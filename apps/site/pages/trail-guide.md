---
path: /docs/trail
title: Check Claude Code and Codex usage with Vapor Trail
description: Find a Claude Code, Codex, Antigravity, or Grok Build exchange, compare token counts with estimated API costs, and see which calls Vapor Trail could price.
schema: TechArticle
---
# Check an agent’s token usage

[Vapor Trail](/trail) reads local session logs from Claude Code, Codex, Antigravity, and Grok Build. It estimates the API cost of recorded calls. Your subscription bill and remaining quota are different measurements.

## Find an exchange {#list}

Use [Vapor with Trail included](/trail#start). For a [standalone installation](/trail#standalone), replace `vapor trail` with `trail`. Start with the local index.

```sh
vapor trail list --limit 5
```

If an exchange is missing, refresh the index on the machine where the agent ran. The default sync records metadata for new exchanges. Text you saved earlier can stay in the index.

```sh
vapor trail sync
```

Run the list command again. Copy the exchange ID and replace `EXCHANGE_ID` in the next command.

```sh
vapor trail show EXCHANGE_ID
```

## Check a Grok Build session {#grok}

Grok Build sessions need [Trail 0.6.27](https://github.com/vaportown/vapor-trail/releases/tag/v0.6.27) or later. Run `vapor trail --version` to check the copy included with Vapor.

Run the default sync to include Grok logins you added in Vapor. It also checks other supported clients on this computer.

If Vapor reports **0.6.27 or later**, use its bundled copy of Trail.

```sh
vapor trail sync
vapor trail list --limit 5
```

If it reports an earlier version or the command is missing, [install standalone Trail 0.6.27](/trail#standalone) and use `trail`.

```sh
trail --version
trail sync
trail list --limit 5
```

To sync one Grok Build login, add `--grok` and the sessions folder to `vapor trail sync` or `trail sync`. Replace `$HOME/.grok` with the folder from `vapor harness ls` or your `GROK_HOME` if it differs. This example uses standalone Trail.

```sh
trail sync --grok "$HOME/.grok/agent-host/sessions"
```

A request can appear before Grok writes its usage. Run the sync command again when the request finishes.

Preview a badge with `vapor trail badge --markdown` or, for standalone Trail, `trail badge --markdown`. Check the link before sharing. It includes client names, totals, and a monthly plan fee. Set your fee with `--fee` or Trail uses $200. With only Grok sessions, `h=grok` shows **Grok Build**.

The badge adds up priced calls. With one call, $0.00 can mean it cost less than half a cent or had no price. [Check the call count](#cost) before comparing the subtotal with your plan fee.

## Read the cost estimate {#cost}

Use the exchange ID from `list` with the same copy of Trail you used to sync. For standalone Trail, run `trail fuel --exchange EXCHANGE_ID`. With Vapor’s copy, run the following command.

```sh
vapor trail fuel --exchange EXCHANGE_ID
```

Compare `priced_calls` with `calls` before using the total. One fuel means one US cent at reference API rates. In the [two-call example](/trail#fuel), only one call has a known price. The reported 0.45 fuel covers that call alone.

## Check a subscription limit {#limits}

For the next reset and the usage left on a login, open [Usage in Vapor](/docs#usage). To investigate how much a past exchange used, stay in Trail and compare the input, cache, and output counts.

Use [two readings from the same window](/blog/claude-code-usage-before-reset) to estimate whether the reset will arrive before you run out.

See the [Trail command reference](https://github.com/vaportown/vapor-trail#readme) for local storage, exports, and the standalone installation.

## Ask your agent {#ask-your-agent}

```text prompt
Check for vapor trail or the standalone trail on this machine.
Use https://github.com/vaportown/vapor-trail as the reference.
If neither works, show me the install steps for my platform and stop.
Show me the version. Run vapor trail --db FILE status or
trail --db FILE status with a new temporary database in place of
FILE. Check for zero exchanges.
Leave my session logs, regular database, and background jobs alone.
```
