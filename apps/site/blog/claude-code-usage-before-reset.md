# Will your Claude Code usage last until the reset?

Vapor Trail and fuel

Two usage readings can tell you whether a reset is likely to arrive first. To estimate how much coding fits, you need to know which work moved the meter.

You have 70% left in a Claude Code usage window. It resets in two hours. Can you leave an agent running?

Open [`/usage` in Claude Code](https://code.claude.com/docs/en/commands) and write down the percentage used and the reset time. Suppose an hour ago the same window showed 20% used. You’ve gone from 20% to 30% in an hour. At ten percentage points per hour, it would take seven hours to use the remaining 70%. The reset comes first.

Change the first reading to 20% used *ten minutes ago*. At that pace the remaining allowance lasts 70 minutes. The number on the screen is the same. The decision changes.

## Can a cost report fill in the missing hour? {#cost}

A [ccusage daily report](https://ccusage.com/guide/daily-reports) can show how many tokens you used and the estimated cost each day. Use it to find an expensive day. For an individual exchange, [Vapor Trail](/docs/trail) prices the model’s input, cache activity, and output in **fuel**. One fuel is one US cent at reference API prices. An exchange that used 500 fuel would cost $5 at those rates.

Neither amount tells you how much of a subscription window that exchange used. Two terminals can spend the same allowance. A model call can be missing a price. The agent that did the most work might even have run on a different login.

That’s why Trail can give you a time estimate and decline to say whether another 500 fuel will fit.

## Try two readings with no work attached {#readings}

We used Trail 0.6.19 from [this release of Vapor](https://github.com/vaportown/vapor/releases/tag/v0.8.14). The numbers below are Unix timestamps in seconds. This example writes two invented observations to a new local database. It needs no Claude login.

```sh
db=$(mktemp -d)/demo.db
vapor trail --db "$db" meter --account demo --provider anthropic \
  --bucket five_hour --used 20 --at 1800000000 --reset 1800010800
vapor trail --db "$db" meter --account demo --provider anthropic \
  --bucket five_hour --used 30 --at 1800003600 --reset 1800010800
vapor trail --db "$db" forecast --account demo --as-of 1800003600 --fuel 500
```

Look inside the first entry in `buckets`. These are the values that matter.

```text
"hours_to_exhaustion_at_recent_clock_pace": 7.0
"reset_before_exhaustion_at_recent_pace": true
"unattributed_movement_pp": 10.0
"fit": "unknown"
```

All ten percentage points are unexplained. We gave Trail no record of the calls charged to that login between those readings. Treating the gap as zero cost would teach it that doing nothing consumed a tenth of the allowance.

Run the block again with the first timestamp set to `1800003000`. The reset flag turns false. Leave out the first reading altogether and there’s no pace to project.

## What to check before walking away {#limits}

Read the weekly meter too. A reset in the short window buys you little if the week’s allowance runs out first. Compare readings from the same login and window. Start a new comparison when the reset time changes.

A forecast based on an hour of code review is a poor reason to start ten parallel builds with agents inspecting each failure. For a change in workload, start with a representative run and inspect [which calls Trail could price](/blog/measuring-ai-subscription-subsidies#why-counters-disagree). Check the next meter reading before expanding the run.
