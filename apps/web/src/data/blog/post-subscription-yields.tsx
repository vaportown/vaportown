// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SubscriptionMeter } from "../../components/blog/SubscriptionMeter";
import { TRAIL_FEE_EXAMPLE, TRAIL_PAYER_LOOKUP, TRAIL_PAYER_STEP, TRAIL_PAYER_TOTAL } from "../product";
import { parseHarnessWindowsDataset, type HarnessWindowsDataset } from "@vaportown/domain";
import { AGENT_RATE_MODELS } from "../tools/rates";
import { essay } from "./essay";
import { benchmarkComparison, estimatesSection, harnessOpening, latestSection, weeksSection } from "./harness-report";
import harnessWindows from "./harness-windows.json";
import { SUBSCRIPTION_YIELDS_ARTICLE } from "./manifest";
import { usageStudy } from "./subscription-study";
import type { BlogFaqItem, BlogPostDocument } from "./types";
import { thirtyDays, usd, weeklyProjection } from "./weekly-meter";

const { claude, codex, google, benchmark } = usageStudy;
const mixed = weeklyProjection(claude.mixed);
const fable = weeklyProjection(claude.fable);
const byFee = claude.pool.apiUsd * claude.mixed.feeUsd / claude.pool.feeUsd;
const first = weeklyProjection(google.primary[0]);
const second = weeklyProjection(google.primary[1]);
function benchmarkAmount(model: string) {
  const row = benchmark.rows.find(entry => entry.model === model);
  if (!row) throw new Error(`Missing December 3 benchmark for ${model}`);
  return row.api;
}
const fableEstimate = benchmarkAmount("claude-fable-5-2");
const astra = benchmarkAmount("gpt-6.2-astra");
const [low, high] = codex.windows[1].apiUsd;

// Keep the opening, tables, and downloadable inputs on the same rounding rule.
const multiple = (api: number, fee: number) => (api / fee).toFixed(1) + "×";
const range = (values: readonly number[], format: (v: number) => string) => values.map(v => format(v)).join(" to ");

const benchmarkLabel = (model: string) => AGENT_RATE_MODELS.find(rate => rate.id === model)?.label ?? model;

// The December 7 to 13 field study, kept as a dated record below the live tables.
const december = `From December 7 to 10, Claude Code showed **100% used** on two of our $200 Claude Ultra subscriptions. At API rates, the tokens we recorded would have cost **${usd(claude.fable.apiUsd)}** for one subscription and **${usd(claude.mixed.apiUsd)}** for the other.

On the first subscription, we’d used up our allowance for Fable 5.2. The weekly meter for all models read **51% used**. We could switch to Opus and keep working. On the second, we’d used a mix of Opus and Fable, and the overall meter had reached **100%**. We got different answers on two subscriptions to the same plan.

If you’re deciding whether to pay for a larger plan, start with the warning that interrupted your work. **Which limit did you reach?** We paired usage readings with local token counts from Claude Code, Codex, and Antigravity to see what each allowance covered.`;

const faqs: readonly BlogFaqItem[] = [
  {
    question: "Is a $200 Claude Ultra or ChatGPT Pro subscription worth it for coding?",
    answer:
      "Compare a month of the calls you would buy through the API with the fee you pay. For example, eight $15 reviews add up to $120. You would need another $80 of work or other benefits to cover a $200 fee. Also check whether the plan lets you finish those reviews on the days you need them.",
  },
  {
    question: "Can a Claude Code weekly limit leave half the plan unused?",
    answer:
      "Yes. Our Fable meter reached 100% with 51% used on the overall weekly meter. Another included model could use the remaining allowance. Check which model the warning names before buying credits.",
  },
  {
    question: "How many tokens does a Codex usage limit buy?",
    answer:
      "There is no fixed token count in these results. The model, other work on the same subscription, and the kinds of tokens in a request all matter. Two calls with the same total token count can have different API prices.",
  },
  {
    question: "How often do the per-harness tables change?",
    answer:
      "Each buildlog run reads the local logs again and replaces any window that changed, including one that had not reset at the previous run. Windows older than the run’s look-back period keep their published values.",
  },
  {
    question: "Why leave Antigravity out of a ranking?",
    answer:
      "Our two observations on the primary weekly meter cover 14.97 and 4.20 percentage points. Neither covers the whole meter. A change of model or a different quota group could change the cost of the next point.",
  },
];

const methodBody = (dataset: HarnessWindowsDataset) => `[Vapor Trail](https://github.com/vaportown/vapor-trail) reads the session logs on the machine that ran them. Vapor records each harness’s usage meter readings in Trail as it runs sessions. A **window** is the series of readings of one meter that share a reset time.

For each window, the \`quota-windows\` command adds up the API price of the calls tied to the harness between the first and last reading. The command comes from a Trail source build ([vapor-trail#84](https://github.com/vaportown/vapor-trail/pull/84)); the Trail in the Vapor download doesn’t include it yet. Trail prices fresh input, cache reads, cache writes, and output at the standard text rates named in each row of the download. A call to a model without a list price counts as unpriced.

Trail ties a call to a harness through the meter readings of its session, and a worker session through its parent. It also reports the spans between two readings in which every call to that provider has a known harness. Only those spans feed a full-window estimate, because the meter movement and the dollars in them belong to the same harness.

Each harness has a letter assigned in the order Trail first saw it. The table that maps Trail’s harness key to the letter stays on the machine that runs the buildlog. The published file holds letters, plans, dates, meter readings, call counts, and dollar totals. ${dataset.asOf ? `[Download the per-harness windows (JSON)](/examples/harness-windows.json) to repeat the arithmetic.` : ""}`;

const limitsBody = `- **Calls without a known harness.** Many calls in the same weeks belong to sessions Trail can’t tie to a harness yet. The **At least** figures leave them out, so they understate the work on each meter. The **Measured** share rises as Trail attributes more calls.
- **Unpriced models.** Calls labeled \`codex-auto-review\` and calls without a model name have no list price. They count toward calls and not toward dollars.
- **Other machines.** Work on a second machine moves the same meter without appearing in these logs. Inside a measured span, that lowers the estimate.
- **Usage past 100%.** Trail counts every priced call between the first and last reading. If a plan allows paid usage after the meter fills, those calls count too.
- **Five-hour meters** stay out of the published file. Weekly meters give one row per harness and week.
- **Rates.** A row keeps the rate date it was priced with. Compare two rows with different dates with care.`;

// The December subscriptions by harness letter. A partial match on 2026-12-20 of
// Claude profile folders to a copy of our Trail index: Claude C's sessions ran
// under its own login only, while Claude A's shared a folder with Claude D. The
// December study named the mixed subscription as the Ultra without cross-harness
// handoff overlap, which makes it Claude C.
const DECEMBER_LETTERS = { fable: "Claude B", mixed: "Claude C", secondUltra: "Claude A", max5x: "Claude D" } as const;

// A one-off query of a copy of our Trail index on 2026-12-20. Share of GPT Astra
// API dollars carried by subagent sessions, by calendar week, and the parent-only
// total of one window. Pinned to that window so a later run can't pair the
// parent total with a new window total.
const SUBAGENT_SHARE = [["Nov 9", 58], ["Nov 16", 51], ["Nov 23", 49], ["Nov 30", 60], ["Dec 7", 39]] as const;
const CODEX_D_WINDOW = { harness: "Codex D", end: "December 19 at 21:57 UTC", totalUsd: 5252.42, parentsUsd: 2405 } as const;
const AFTER_FULL = { harness: "Codex C", calls: 266, of: 55748 } as const;

function reconciliationBody(dataset: HarnessWindowsDataset) {
  const week = dataset.weeks.find(w => w.week === "2026-12-07" && w.provider === "Claude");
  const coverage = week ? ` In the week of December 7, the ${week.harnesses} Claude meters moved ${week.movementPp} points, and fully attributed spans cover ${week.cleanMovementPp} of them.` : "";
  const group = [DECEMBER_LETTERS.mixed, DECEMBER_LETTERS.secondUltra, DECEMBER_LETTERS.max5x];
  const groupRows = dataset.windows.filter(w => group.includes(w.harness as never) && w.meter === "weekly" && !w.superseded && w.start >= "2026-12-07" && w.end <= "2026-12-13");
  const groupUsd = groupRows.reduce((sum, w) => sum + (w.floorUsd ?? 0), 0);
  const [lateLow, lateHigh] = codex.windows[1].apiUsd;
  const above = Math.round((CODEX_D_WINDOW.parentsUsd / lateHigh - 1) * 100);
  return `The [December 2026 study](#benchmark-vs-production) below covers some of the same harnesses and weeks. ${DECEMBER_LETTERS.fable} is the Fable-only subscription, ${DECEMBER_LETTERS.mixed} the mixed one, ${DECEMBER_LETTERS.secondUltra} the second Ultra, and ${DECEMBER_LETTERS.max5x} the Max 5x. We matched the December subscriptions to Claude profile folders in a copy of our Trail index on December 20. ${DECEMBER_LETTERS.mixed}’s sessions ran under its own login only; ${DECEMBER_LETTERS.secondUltra}’s shared a folder with ${DECEMBER_LETTERS.max5x}. The December study identified the mixed subscription as the Ultra without cross-harness handoff overlap, which makes it ${DECEMBER_LETTERS.mixed}. This partial match recovers about a quarter of each subscription’s December dollars, and in that part ${DECEMBER_LETTERS.mixed}’s calls were about half Fable by API dollars, not the 15% the December study reported.

**Claude totals are lower in the live tables.** The December study priced the calls in each subscription’s session logs for those days. The live tables count only the calls Trail ties to a harness through its meter readings.${coverage} That is why ${DECEMBER_LETTERS.mixed} shows far less than the ${usd(claude.mixed.apiUsd)} measured in December.${groupRows.length ? ` The December group of the mixed subscription, the second Ultra, and the Max 5x came to ${usd(claude.pool.apiUsd)}; ${group.slice(0, -1).join(", ")}, and ${group[group.length - 1]} show ${usd(groupUsd)} that week.` : ""} The full-meter estimate for ${DECEMBER_LETTERS.fable}’s Fable meter extrapolates the fully attributed part of that week; the December study measured the whole meter at ${usd(claude.fable.apiUsd)}.

**Codex totals are higher in the live tables.** The December Codex figures came from \`trail fuel\` per provider login, which counts a call only when its own session has a billing window. Subagent (worker) sessions have none, so those totals left them out. The live tables charge a subagent’s calls to its parent session’s harness. Subagents carried ${SUBAGENT_SHARE.map(([w, pct]) => `${pct}% (week of ${w})`).join(", ").replace(/, ([^,]*)$/, ", and $1")} of GPT Astra API dollars. These shares come from a one-off query of a copy of our Trail index on December 20, over all Codex calls in the index at approximate Astra list prices. The calendar weeks from November 9 to December 13 don’t line up with the December windows, and the published file can’t reproduce them.

In ${CODEX_D_WINDOW.harness}’s window as of its ${CODEX_D_WINDOW.end} reading, parent sessions alone come to ${usd(CODEX_D_WINDOW.parentsUsd)}, and subagents bring it to ${usd(CODEX_D_WINDOW.totalUsd)}. The parent-only figure is about ${above}% above the top of the ${usd(lateLow)} to ${usd(lateHigh)} range the December study measured for Pro 200 after November 26, when its totals fell. So the December Codex figures likely understate a full meter of our work by roughly the subagent share.

What we checked: no call is counted under both a parent and a subagent, parent token totals exclude subagent tokens, and forked subagent transcripts replay no parent history. GPT-6.3 Astra and GPT-6.2 Astra have the same rates. The window with the most calls after its meter reached 100% was ${AFTER_FULL.harness}’s, with ${AFTER_FULL.calls} of ${AFTER_FULL.of.toLocaleString("en-US")}. This compares two measurements of our own workload; it doesn’t test the SemiAnalysis method.`;
}

export function subscriptionYieldsPost(dataset: HarnessWindowsDataset): BlogPostDocument {
  const checkedAt = dataset.asOf && dataset.asOf > usageStudy.asOf ? dataset.asOf : usageStudy.asOf;
  return {
  ...essay(SUBSCRIPTION_YIELDS_ARTICLE, checkedAt, harnessOpening(dataset), [
    {
      id: "harness-latest",
      label: "Latest weekly window for each harness",
      body: latestSection(dataset),
    },
    {
      id: "harness-weeks",
      label: "Weekly totals by provider",
      body: weeksSection(dataset),
    },
    {
      id: "full-window-estimates",
      label: "Full-window estimates",
      body: estimatesSection(dataset),
    },
    {
      id: "harness-method",
      label: "How each window is measured",
      body: methodBody(dataset),
    },
    {
      id: "harness-limits",
      label: "Limits of the per-harness data",
      body: limitsBody,
    },
    {
      id: "december-reconciliation",
      label: "How the live tables compare with the December study",
      body: reconciliationBody(dataset),
    },
    {
      id: "benchmark-vs-production",
      label: "The December 2026 study",
      body: `${december}

From November 5 to December 13, 2026, [Vapor Trail](https://github.com/vaportown/vapor-trail) indexed about 1.90 million model calls across nine repositories where we build Vapor. Only some of those calls fall inside the windows below. A complete window means we saw the same weekly meter move from 0% to 100%. That can take less than seven days.

| Client | What we matched | What we can report |
| --- | --- | --- |
| [Claude Code](#claude-ultra-and-fable-cap) | Four subscriptions from 0% to 100% | Two individual totals and a group that includes one of them |
| [Codex](#codex-cache-multiplier) | 10 of 16 completed windows had known subscription counts | Ranges per subscription, including one group average |
| [Antigravity](#antigravity-dual-buckets) | Parts of two weekly meters | Dollars per percentage point |

We applied [December 13 standard text prices](${usageStudy.rates}) to fresh input, cache reads, cache writes, and output, including higher rates for long requests where applicable. We call the result the **API equivalent**. You can compare it with your subscription fee. To estimate savings, count only the calls you would have paid for individually.

[Download the aggregate readings (JSON)](/examples/subscription-usage.json) to repeat the calculations. The file contains the published totals, without transcripts or individual calls. We don’t have a count of calls matched to these windows. The [Vapor buildlog](/buildlog) covers a separate selection of conversations and code changes.`,
    },
    {
      id: "claude-ultra-and-fable-cap",
      label: "Which Claude Code usage limit did we hit?",
      body: `From December 7 to 10, three Ultra subscriptions and one Max 5x subscription filled a weekly meter. Start with the two Ultra subscriptions we can describe individually.

| Work on one $200 subscription | Meter at 100% | API equivalent | Input read from cache |
| --- | --- | ---: | ---: |
| Fable 5.2 alone | Fable | ${usd(claude.fable.apiUsd)} | ${claude.fable.cachePct}% |
| Opus 5.5 and Fable 5.2 | All models | ${usd(claude.mixed.apiUsd)} | ${claude.mixed.cachePct}% |

[Anthropic’s Fable terms](https://support.claude.com/en/articles/15424964-claude-fable-models-on-your-plan) let Max and Ultra users spend up to half their weekly allowance on Fable. The first subscription had room for more coding with Opus. Doubling the $514 to estimate a full week of Fable would assume we could keep using Fable on the remaining allowance.

Fable accounted for about 15% of the mixed subscription’s API equivalent. Its message history was unique to that subscription. In other sessions, switching subscriptions could copy earlier messages into the next profile. We counted each Claude message ID once, even if it appeared in both logs.

**How do we compare a group with a single plan?** We added up the mixed subscription, a second Ultra, and the $100 Max 5x. The three used ${usd(claude.pool.apiUsd)} at API prices for $500 in monthly fees. Scaling by the fees gives ${usd(claude.pool.apiUsd)} × $200 ÷ $500 = **${usd(byFee, 2)} per $200 of fees**. At full use for 30 days that projects to ${usd(thirtyDays(byFee))} per $200. The group includes the ${usd(claude.mixed.apiUsd)} above. It cannot tell us how much the Max subscription delivered on its own.`,
    },
    {
      id: "codex-cache-multiplier",
      label: "Codex usage limits across ten weekly windows",
      body: `We saw 16 weekly windows go from 0% to 100% between November 19 and December 13. We set six aside because we couldn’t tell how many subscriptions contributed. Nine of the remaining windows covered one subscription each. On December 10, three Pro 200 subscriptions shared a reset window. We divided that total by three.

That gives us **ten windows covering twelve subscription cycles**. The shared window contributes one average. We can’t tell from the published range whether that average set the high or low value.

To compare a weekly meter with a monthly fee, suppose you use the same allowance every week for 30 days. Multiply the weekly API amount by **30 ÷ 7**. For the ${usd(claude.fable.apiUsd)} Fable example, that gives ${usd(fable.monthUsd)}, or ${multiple(fable.monthUsd, claude.fable.feeUsd)} the subscription fee. It assumes you keep using only Fable.

| Plan and dates | Weekly windows | API per subscription | Projected over 30 days |
| --- | --- | ---: | ---: |
${codex.windows.map(row => `| ${row.plan}, ${row.dates} | ${row.solo} individual${row.shared.length ? " and 1 shared" : ""} | ${range(row.apiUsd, usd)} | ${range(row.apiUsd, api => usd(thirtyDays(api)))} (${range(row.apiUsd, api => multiple(thirtyDays(api), row.feeUsd))}) |`).join("\n")}

The main model was GPT-6.2 Astra for the first three rows. We measured one GPT-6.3 Astra window, on December 12. The original report calls the $100 plan Pro Lite. [OpenAI lists the $100 tier as Pro 100](https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers). The study has no Pro 500 observations.

Which plan gave us more for each dollar? Take the low end of each GPT-6.2 Astra range. Pro Lite’s $1,418 projects to 60.8 times its $100 fee. For Pro 200 after November 26, $1,742 projects to 37.3 times its $200 fee.

The ranges overlap. Our highest Pro Lite reading ($1,822) exceeded the low end for Pro 200 ($1,742). We can compare those prices, but we didn’t measure how many reviews each plan could finish before a reset.

**Why did the Pro 200 range fall?** We can’t isolate a cause. November 26 separates two groups of observations. We didn’t run identical jobs on either side of that date. [OpenAI describes a gradual rollout of shared ChatGPT and Codex usage](https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-usage-limits). A local transcript can miss other work that drew on the same allowance.`,
    },
    {
      id: "cache-example",
      label: "What 99.2% cached input does to a token bill",
      body: `Try one synthetic GPT-6.2 Astra request. Keep 100,000 input tokens and 1,000 output tokens in both cases. Change how much of the input the model reads from cache.

| Fresh input | Cache reads | Output | API equivalent |
| ---: | ---: | ---: | ---: |
| 100,000 | 0 | 1,000 | $0.84000 |
| 800 | 99,200 | 1,000 | $0.08608 |

The [standard short-context rates](https://developers.openai.com/api/docs/models/gpt-6.2-astra) are $8 per million fresh input tokens, $0.40 per million cache reads, and $40 per million output tokens. The second request costs $0.00640 for fresh input, $0.03968 for reads, and $0.04000 for output. Both examples have zero cache writes.

With the [Vapor CLI](/download), you can price the second request without opening any session logs.

\`\`\`sh Astra with 99.2% cached input
vapor trail helper-receipt <<'JSON'
{
  "provider": "openai",
  "model": "gpt-6.2-astra",
  "input": 800,
  "cache_read": 99200,
  "cache_write": 0,
  "output": 1000
}
JSON
\`\`\`

Look for \`"microfuel":8608000\`. One million microfuel equals one fuel, or one US cent. To price the first row, set \`input\` to 100000 and \`cache_read\` to 0. The result is 84,000,000 microfuel.

**Try a boundary case.** With zero cache reads, change the input to 272000 and then 272001. The first receipt gives 221,600,000 microfuel ($2.216). The second gives \`"microfuel":null\`. The helper accepts totals that may cover several calls. It can’t tell whether a single call crossed the price threshold. For [one request](/tools/agent-cost-calculator) with 272,001 fresh input tokens and 1,000 output tokens, Astra costs $4.412016.

Cache reads made up 99.1% to 99.4% of input tokens in our Codex sessions. The later Pro 200 group reported 99.2%. The $100 group reported 99.4% for GPT-6.2 and 99.2% for GPT-6.3. In the later individual Pro 200 windows, surcharges for requests above 272,000 input tokens accounted for 0% to 2.7% of API dollars.

One category is missing from the totals. Calls labeled \`codex-auto-review\` made up 10% to 17% of the calls we counted. We had no list price for them.

The example shows why cache reads lower the API price for a fixed number of tokens. It can’t tell us how much OpenAI debited from the weekly meter for either request.`,
    },
    {
      id: "antigravity-dual-buckets",
      label: "How far can we extrapolate from an Antigravity quota reading?",
      body: `In Antigravity CLI, run [\`/usage\`](https://antigravity.google/docs/cli/commands/usage/) to see the quota left for each model group. Models in a group share a five-hour limit and a weekly limit. Below we use the percentage **consumed** on the weekly meter.

From November 15 to December 13, we recorded ${google.calls.toLocaleString("en-US")} Antigravity calls worth ${usd(google.apiUsd)} at API rates. Cache reads accounted for ${google.cachePct}% of input.

We could match three shorter intervals to weekly meter readings. The sessions used ${google.intervalModels} on [${google.plan}](https://support.google.com/googleone/answer/16286513?hl=en). The published readings give a monthly fee of ${usd(google.primary[0].feeUsd)} and leave the Ultra variant unspecified.

| Weekly group | Start to end | API total | Dollars per point |
| --- | --- | ---: | ---: |
${[...google.primary, google.other].map((row, i) => `| ${i === 2 ? "Second" : "Primary"}, ${row.label} | ${row.start.toFixed(2)}% to ${row.end.toFixed(2)}% | ${usd(row.apiUsd, 2)} | ${usd(weeklyProjection(row).perPoint, 2)} |`).join("\n")}

Work shifted to the second group on December 11. Its meter advanced ${weeklyProjection(google.other).points.toFixed(2)} percentage points for ${usd(google.other.apiUsd, 2)}. A point there represented about a sixth of the API cost of a point on the primary meter. Keep the groups separate.

Look at the short December 12 to 13 interval. Divide **${usd(google.primary[1].apiUsd, 2)} by ${second.points.toFixed(2)} points** to get about ${usd(second.perPoint, 2)} per point. If all 100 points cost the same on average, that would mean ${usd(second.fullUsd)} for a full meter. Repeating that every week for 30 days gives ${usd(second.monthUsd)}. The December 9 to 11 interval gives ${usd(first.fullUsd)} for a full meter and ${usd(first.monthUsd)} over 30 days.

The projections differ by only ${usd(first.monthUsd - second.monthUsd)}. Yet the shorter one requires multiplying the observed amount by **${second.factor.toFixed(2)}** to fill the meter. Imagine the next 4.20 points cost half as much. Change the end to 8.48% and the total to $124.44. The 30-day projection falls by a quarter, to $6,349.`,
      figure: SubscriptionMeter,
    },
    {
      id: "semianalysis",
      label: "How the results compare with SemiAnalysis",
      body: `[SemiAnalysis](${benchmark.source}) reported these six monthly estimates on December 3, 2026. For each row, the study used a [mix of coding requests](https://newsletter.semianalysis.com/p/anthropic-subscriptions-offer-5x) to estimate how much one model could do on a $200 plan at full use. You can [check the figures](${benchmark.snapshot}) or run \`vapor trail baseline\`.

| Plan | Model | Monthly API estimate | Times the fee |
| --- | --- | ---: | ---: |
${benchmark.rows.map(row => `| ${row.plan} | ${AGENT_RATE_MODELS.find(rate => rate.id === row.model)?.label ?? row.model} | ${usd(row.api)} | ${multiple(row.api, row.fee)} |`).join("\n")}

Start with **Fable 5.2**. We used that model alone until its weekly meter reached 100%. Repeating the same work every week gives ${usd(claude.fable.apiUsd)} × 30 ÷ 7, or **${usd(fable.monthUsd)} over 30 days**. SemiAnalysis estimates ${usd(fableEstimate)} for a month. Our projection comes in ${usd(fableEstimate - fable.monthUsd)} lower, a difference of about ${Math.round(100 * (1 - fable.monthUsd / fableEstimate))}%.

The mixed Claude subscription projects to ${usd(mixed.monthUsd)}. Comparing it with the Opus row would attribute the whole allowance to Opus even though Fable accounted for about 15% of the API equivalent. Our mix of Neon and Carbon poses the same problem.

**Why is the GPT-6.2 Astra projection more than twice the study’s estimate?** At full use, the Pro 200 windows after November 26 project to ${usd(thirtyDays(low))} to ${usd(thirtyDays(high))} over 30 days. That’s ${(thirtyDays(low) / astra).toFixed(1)} to ${(thirtyDays(high) / astra).toFixed(1)} times the ${usd(astra)} estimate. We can’t explain the gap from a cache percentage alone. We’d need to compare the two workloads request by request and see how each affected the meter.

The study has no corresponding row for the $100 Codex tier. We have no separate result for GPT-6.2 Sol or either Gemini model on its own.

${benchmarkComparison(dataset, benchmark.rows, benchmarkLabel)}`,
    },
    {
      id: "measure-your-own",
      label: "Measure usage for one subscription",
      body: `Start with the decision you need to make. For a bill, use the billing period. For a [plan comparison](/compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra), write down the provider, subscription, quota group, reset time, and percentage used before starting work.

[Vapor Trail](/blog/measuring-ai-subscription-subsidies) reads the logs on the machine that ran the sessions. The default sync leaves out prompts and final answers for new exchanges. [Earlier imports and local approval history](/docs/coding-agent-pricing-and-quotas#trail-privacy) can put text in the same database. Share the totals you need and keep the database private.

On that machine, check how many calls Trail priced and list the quota meters.

\`\`\`sh Find a payer
${TRAIL_PAYER_LOOKUP}
\`\`\`

${TRAIL_PAYER_STEP}

For a complete UTC month, enter the month and the fee you paid in dollars. If your billing cycle starts midmonth, skip this command and compare two \`priced_fuel\` totals as described below.

\`\`\`sh One UTC month for one payer
${TRAIL_FEE_EXAMPLE}
\`\`\`

Check \`calls\` and \`priced_calls\` before you use the result. A zero can mean [no matching calls or a ratio too small to display](/docs/coding-agent-pricing-and-quotas#zero-usage).

**For your own billing dates**, run \`vapor trail sync\` and \`${TRAIL_PAYER_TOTAL}\` at the start and end of the cycle, using your payer ID. Without a month filter, the second command totals the payer’s indexed calls. Subtract the earlier \`priced_fuel\` from the later one and divide by 100 for dollars. Record the change in \`calls\` and \`priced_calls\` too.

In our [four-call example](/blog/agent-tracing-tools), two calls cost 1.96 fuel and all four cost 3.92 fuel. The last two added $0.0196.

Use the same rate table for both totals. Importing older calls between the two runs can inflate the difference.

**To measure a quota window**, take the two totals within one reset period. At each end, record the percentage used from the provider’s meter. Start over if the meter resets or you change quota groups. Activity on a second machine can move the meter without appearing in these logs.`,
    },
    {
      id: "rate-check",
      label: "Check the rate date when a model goes unpriced",
      body: `Try this synthetic Antigravity request with 1,000 input tokens and 100 output tokens.

\`\`\`sh Neon with an effort suffix
vapor trail helper-receipt <<'JSON'
{
  "provider": "google",
  "model": "gemini-4-neon-xhigh",
  "input": 1000,
  "cache_read": 0,
  "cache_write": 0,
  "output": 100
}
JSON
\`\`\`

With [Vapor 0.7.29](https://github.com/vaportown/vapor/releases/tag/v0.7.29), the result included \`"microfuel":null\`. Count it as unpriced. Treating a missing price as zero would understate the cost of the session.

Change only the model name to \`gemini-4-neon\` and run it again. We got 450,000 microfuel, or **$0.0045**. The tokens were identical. The extra \`-xhigh\` in the first name kept the price lookup from finding a match.

The [December 13 build](https://github.com/vaportown/vapor-trail/blob/ab87c8680d4747eb1aa5c0a8e2b70d15999bb105/src/pricing.rs) recognized the effort suffix and priced both names at $0.0045. It also recognized \`gemini-4-carbon-tiered-high\`. With the same token counts, that request cost $0.006 at reference rates.

**Which prices did Trail use?** Run \`vapor trail status --json\` and read the date in \`basis\`. The December 13 build and the Trail downloads in Vapor [0.7.27](https://github.com/vaportown/vapor/releases/tag/v0.7.27), [0.7.28](https://github.com/vaportown/vapor/releases/tag/v0.7.28), and 0.7.29 all report version 0.6.7. We saw \`2026-12-06\` in the downloads and \`2026-12-13\` in the source build. Save the rate date and the build you ran.

[Standalone Trail 0.6.7](https://github.com/vaportown/vapor-trail/releases/tag/v0.6.7) and the older Trail 0.6.6 in [Vapor 0.7.26](https://github.com/vaportown/vapor/releases/tag/v0.7.26) also priced the base name and left the suffixed name unpriced.

**Calculation note.** We separated the Antigravity projections from completed windows and recalculated each 30-day projection from the published amounts. Rounding at the end changes some totals by a dollar or two from the [first edition](${usageStudy.observations}).`,
    },
    {
      id: "faq",
      label: "Questions about coding subscription limits",
      body: "For one provider at a time, read [Claude Code usage limits](/models/claude-code-usage-limits-max-and-ultra), [Codex usage limits](/models/codex-usage-limits-chatgpt-pro), or [Antigravity quota](/models/antigravity-quota-google-ai-ultra).\n\n" +
        faqs.map(({ question, answer }) => `**${question}**\n\n${answer}`).join("\n\n"),
    },
  ]),
  faqs,
  };
}

export const POST_SUBSCRIPTION_YIELDS = subscriptionYieldsPost(parseHarnessWindowsDataset(harnessWindows));
