---
path: /trail
title: Vapor Trail, Claude Code and Codex usage
description: Inspect a past exchange, see which model calls have a price, and read fuel alongside token counts. Compare that with the limits left on your subscription.
example: trail
---
# Vapor Trail

See what a coding agent did and what the work would cost at API prices. Vapor Trail reads local session records from Claude Code, Codex, and Antigravity.

Take a two-call exchange about a failed upload. The total stays at 0.45 fuel because the second model has no known price, and Trail reports 1 of 2 calls priced.

[Read your first trail](#start) [Usage guide](/docs/trail)

## Read a session {#start}

A session is one conversation with an agent. Its trail records the exchanges in that conversation. Each exchange starts with a prompt and can include several model calls and tools.

Use the [complete Vapor release](/docs#install) for the commands below. [Vapor 0.8.7](https://github.com/vaportown/vapor/releases/tag/v0.8.7) includes [Vapor Trail 0.6.17](https://github.com/vaportown/vapor-trail/releases/tag/v0.6.17). The Homebrew formula for Vapor omits Trail. You can [install Trail on its own](https://github.com/vaportown/vapor-trail/tree/v0.6.17#readme) and use `trail` in place of `vapor trail`.

[Ask your agent](/docs/trail#ask-your-agent) to check Trail with an empty database, or use the local index.

Read up to five indexed exchanges.

```sh
vapor trail list --limit 5
```

If the list is empty or misses recent work, index the clients’ local records and try again. Here `sync` reads files on this computer. It stores metadata for new exchanges by default.

```sh
vapor trail sync
vapor trail list --limit 5
```

Pick the `id` of one exchange. Replace `EXCHANGE_ID` in both lines.

```sh
vapor trail show EXCHANGE_ID
vapor trail fuel --exchange EXCHANGE_ID
```

The first command shows the model calls and tool timing. The second prices that exchange. To inspect the prompt and final answer where available, add `--include-text` to `show` in a private terminal. Adding that option to `sync` saves text locally. A later sync without it can keep the saved text.

## What fuel measures {#fuel}

**One fuel is one US cent at the model’s reference API price.** Fuel lets you compare work across models. Your provider sets the subscription fee and the limits you can use.

```sh
vapor trail fuel
```

Look for `calls` and `priced_calls` beside `priced_fuel`. This excerpt is from the two-call example.

```text
"priced_fuel": 0.45,
"calls": 2,
"priced_calls": 1
```

The priced call used 1,000 fresh input tokens and 100 output tokens. The [rates bundled with Trail 0.6.17](https://github.com/vaportown/vapor-trail/tree/v0.6.17#readme) give 0.30 fuel for the input and 0.15 for the output (1 of 1 call priced on its own). The second call had usage data but no rate, leaving the total at 0.45 fuel with 1 of 2 calls priced. You know the cost of the priced part. You can’t infer that the other call was free.

The example uses `claude-sonnet-4-6` and Trail’s December 13, 2026 catalog from [models.dev](https://models.dev/). Your model, cached input, and price catalog can change the result.

## Which number do you need? {#limits}

- **What did an exchange use?** Look at fuel and the number of calls priced. For daily and monthly reports, [ccusage](https://ccusage.com/) also reads local usage data.
- **How long until a login runs out?** Open [Usage in Vapor](/docs#usage) for the forecast and reset time.
- **How much work can a mission do?** Give the [mission](/docs#missions) a fuel limit. A higher limit won’t add to a subscription.

To find a conversation by its title or chapter summaries, [search sessions](/docs#sessions). To pass a decision to the next agent who touches the file, use [Vapor Field](/field).
