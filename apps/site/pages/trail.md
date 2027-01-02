---
path: /trail
title: Vapor Trail, Claude Code and Codex usage
description: Inspect a past exchange, see which model calls have a price, and read fuel alongside token counts. Compare that with the limits left on your subscription.
example: trail
---
# Vapor Trail

See token usage and API costs for each exchange in Claude Code, Codex, Antigravity, or Grok Build.

[Install Vapor](/docs#install) [Check for Trail](#start)

Included with the full Vapor download. [Windows and standalone](#standalone)

## Check for Trail in Vapor {#start}

[Install Vapor](/docs#install) on an Apple silicon Mac or Linux. The full release includes Trail. Check which version you have.

```sh
vapor trail --version
```

Look for `vapor-trail` followed by the version number. The Homebrew formula for Vapor omits Trail. If the command can’t find it, use the [full installer](/docs#install) or [install Trail separately](#standalone).

### Ask your agent

```text prompt
Check for Vapor Trail with vapor trail --version. If it’s missing, check for the standalone trail command. If neither works, use https://vapor.town/trail#start to choose the install for this computer. Ask before installing or replacing anything. Leave my logs and database alone.
```

For Grok Build, [check your Trail version](/docs/trail#grok).

## Read your first trail {#read}

A session is one conversation with an agent. Its trail records the exchanges in that conversation. Each exchange starts with a prompt and can include several model calls and tools.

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

Take a two-call exchange about a failed upload. The total stays at 0.45 fuel because the second model has no known price, and Trail reports 1 of 2 calls priced.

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

## Install Trail on its own {#standalone}

For Windows on x86-64, macOS on Apple silicon, or Linux, [download and verify the standalone binary](https://github.com/vaportown/vapor-trail#install). Use `trail` in place of `vapor trail`.

```sh
trail --version
```

If you also use Vapor, keep its bundled reader for your regular index. [Try a separate database](/docs/trail#ask-your-agent) before sharing data between versions.

[Read the usage guide](/docs/trail) or [explore Vapor Trail on GitHub](https://github.com/vaportown/vapor-trail).
