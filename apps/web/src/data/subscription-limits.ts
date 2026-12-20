// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// One page per provider for readers deciding whether a plan covers their work.
// The December study supplies the fixed figures. The per-harness dataset that
// each buildlog run writes supplies the live tables, so a page changes when
// the article does. Keep every sentence true for an empty, partial, and
// qualifying dataset; the tests render all three.

import { parseHarnessWindowsDataset, type HarnessWindow, type HarnessWindowsDataset } from "@vaportown/domain";
import harnessWindows from "./blog/harness-windows.json";
import { fullMeters, latestWeekly, longDate, pct, qualifyingWindows, share, span } from "./blog/harness-report";
import { usageStudy } from "./blog/subscription-study";
import { thirtyDays, usd, weeklyProjection } from "./blog/weekly-meter";
import { SUBSCRIPTION_GUIDES } from "./model-nav";
import { AGENT_RATE_MODELS } from "./tools/rates";

type Nav = typeof SUBSCRIPTION_GUIDES[number];
export type SubscriptionProvider = Nav["provider"];

export interface SubscriptionFaq {
  readonly question: string;
  readonly answer: string;
}

export interface SubscriptionDetail {
  readonly answer: string;
  readonly sections: readonly { readonly id: string; readonly heading: string; readonly body: string }[];
  readonly faqs: readonly SubscriptionFaq[];
  readonly sources: readonly (readonly [label: string, href: string])[];
}

export type SubscriptionGuide = Nav & SubscriptionDetail & {
  /** The study date or the dataset date, whichever is later. */
  readonly checkedAt: string;
  readonly publishedAt: string;
};

const ARTICLE = "/blog/subscription-yield-measured-locally";
const PUBLISHED_AT = "2026-12-20";
const { claude, codex, google, benchmark } = usageStudy;
const times = (api: number, fee: number) => (api / fee).toFixed(1) + "×";
const label = (model: string) => AGENT_RATE_MODELS.find(rate => rate.id === model)?.label ?? model;
const benchmarkRows = (plan: string) => benchmark.rows.filter(row => row.plan.startsWith(plan));
const fable = weeklyProjection(claude.fable);
const meterName = (meter: string) => meter === "weekly" ? "weekly meter for all models" : `weekly ${meter[0]!.toUpperCase()}${meter.slice(1, -" weekly".length)} meter`;
const mixed = weeklyProjection(claude.mixed);

const SOURCES = {
  claudePlans: ["Claude plans", "https://claude.com/pricing"],
  fable: ["Fable models on your plan", "https://support.claude.com/en/articles/15424964-claude-fable-models-on-your-plan"],
  claudeCode: ["Claude Code with a Pro, Max, or Ultra plan", "https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan"],
  proTiers: ["ChatGPT Pro tiers", "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers"],
  codexLimits: ["ChatGPT and Codex usage limits", "https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-usage-limits"],
  agyUsage: ["Antigravity /usage command", "https://antigravity.google/docs/cli/commands/usage/"],
  agyPlans: ["Antigravity plans and rate limits", "https://antigravity.google/docs/plans/"],
  googleUltra: ["Google AI Ultra", "https://support.google.com/googleone/answer/16286513?hl=en"],
  semianalysis: ["SemiAnalysis estimates, December 3, 2026", benchmark.source],
} as const;

function providerWindows(dataset: HarnessWindowsDataset, provider: SubscriptionProvider) {
  return {
    latest: latestWeekly(dataset).filter(w => w.provider === provider)
      .sort((a, b) => a.harness.length - b.harness.length || a.harness.localeCompare(b.harness)),
    full: fullMeters(dataset).filter(w => w.provider === provider),
    qualifying: qualifyingWindows(dataset).filter(w => w.provider === provider),
  };
}

function liveSection(dataset: HarnessWindowsDataset, provider: SubscriptionProvider): string {
  const { latest, full, qualifying } = providerWindows(dataset, provider);
  const stamp = dataset.asOf ? `Data as of ${longDate(dataset.asOf)} (UTC).` : "No data yet.";
  if (!dataset.windows.some(w => w.provider === provider)) {
    return `${stamp} No weekly ${provider} windows are published yet. They appear here after a buildlog run reads ${provider} usage meters from Vapor Trail. Until then, use the December readings above.`;
  }
  const top = [...full].sort((a, b) => (b.floorUsd ?? 0) - (a.floorUsd ?? 0))[0];
  const lines = [
    `${stamp} Each buildlog run reads our local logs again and replaces any window that changed. A harness is one subscription signed in on one machine, and each keeps a letter from week to week. **Priced** counts only the calls Vapor Trail can tie to that harness, so it is a lower bound. **Measured** is the share of the meter movement in which every call had a known harness.`,
    ...(latest.length ? [] : [`No overall weekly meter is published for ${provider} yet. Model group meters appear in the estimates below when one qualifies.`]),
    ...latest.length ? ["| Harness | Plan | Dates | Used | Priced | Measured |\n| --- | --- | --- | --- | ---: | ---: |\n" +
      latest.map(w => `| ${w.harness} | ${w.plan} | ${span(w)}${w.open ? " (open)" : ""} | ${pct(w.usedStart)} to ${pct(w.usedEnd)} | ${usd(w.floorUsd ?? 0)} | ${share(w.cleanShare)} |`).join("\n")] : [],
  ];
  if (top && (top.floorUsd ?? 0) > 0) {
    lines.push(`Of all published ${provider} weekly meters, including earlier weeks, ${full.length === 1 ? "one" : full.length} went from 0% to 100%. The largest priced total was **${usd(top.floorUsd!)}**, for ${top.harness} on ${top.plan} from ${span(top)}.`);
  }
  lines.push(qualifying.length
    ? `${qualifying.map(w => `${w.harness}’s ${meterName(w.meter)} (${span(w)}) projects to **${usd(w.estimateUsd!)} for a full meter** from ${w.cleanMovementPp} measured points`).join(". ")}. We publish an estimate only when fully attributed spans cover at least ${dataset.qualifyingMovementPp} points.`
    : `No ${provider} window has ${dataset.qualifyingMovementPp} measured points yet, so this page gives priced totals and no full-meter estimate.`);
  const gap = {
    Claude: "These totals sit below the December readings because they count only the calls Trail ties to a harness through its meter readings, while the December study priced every call in each subscription’s session logs.",
    Codex: "These totals can exceed the December ranges because they charge a subagent’s calls to its parent’s harness, and the December figures left subagents out.",
    Antigravity: "",
  }[provider];
  if (gap) lines.push(gap);
  lines.push(`[How each window is measured](${ARTICLE}#harness-method) · [Why the live totals differ from December](${ARTICLE}#december-reconciliation)`);
  return lines.join("\n\n");
}

function benchmarkSection(plan: string, ours: string): string {
  const rows = benchmarkRows(plan);
  return [
    `[SemiAnalysis](${benchmark.source}) estimated on December 3, 2026 how much one model could do on a $200 plan at full use for a month.`,
    "| Plan | Model | Monthly API estimate | Times the fee |\n| --- | --- | ---: | ---: |\n" +
      rows.map(row => `| ${row.plan} | ${label(row.model)} | ${usd(row.api)} | ${times(row.api, row.fee)} |`).join("\n"),
    ours,
  ].join("\n\n");
}

const measureYourOwn = (provider: string, meter: string) => `Write down the ${meter} percentage used and the reset time before you start. Record the same reading at the end of the session, in the same reset period. With the [Vapor CLI](/download), \`vapor trail sync\` indexes the session logs on that machine, and the [subscription study](${ARTICLE}#measure-your-own) shows how to total the priced calls between two readings. Divide the dollars by the points the meter moved, then multiply by 100 for a full meter. Start over if the meter resets or you switch ${provider === "Antigravity" ? "model groups" : "quota groups"}. Work on a second machine moves the same meter without appearing in these logs.`;

const download = `The page reads two public files. [The December study](/examples/subscription-usage.json) holds the published totals for each client. [The per-harness windows](/examples/harness-windows.json) hold harness letters, plans, dates, meter readings, call counts, and dollar totals. Neither file contains prompts, transcripts, or individual calls.`;

function claudeGuide(nav: Nav, dataset: HarnessWindowsDataset): SubscriptionDetail {
  const [opusRow, fableRow] = [benchmarkRows("Claude").find(r => r.model === "claude-opus-5-5")!, benchmarkRows("Claude").find(r => r.model === "claude-fable-5-2")!];
  const byFee = claude.pool.apiUsd * claude.mixed.feeUsd / claude.pool.feeUsd;
  return {
    answer: `Compare a month of the Claude Code work you would otherwise buy at API prices with the plan fee. On two $200 Ultra subscriptions, a full weekly meter covered ${usd(claude.fable.apiUsd)} and ${usd(claude.mixed.apiUsd)} of calls at API rates. The difference came from which limit filled first.`,
    sections: [
      {
        id: "which-limit",
        heading: "Which Claude Code limit stops you?",
        body: `In the US, individual Claude Pro, Max, and Ultra plans cost $20, $100, and $200 a month ([pricing](${SOURCES.claudePlans[1]})). Claude Code can sign in with any of them and use that plan’s limits ([Anthropic](${SOURCES.claudeCode[1]})). Max and Ultra have a weekly limit, and their subscribers can spend up to half of that weekly allowance on Fable models ([Fable terms](${SOURCES.fable[1]})).

That gives a Claude Code session two weekly meters to watch: one for all models and one for Fable. On one of our Ultra subscriptions the Fable meter reached 100% while the meter for all models read ${claude.fable.overallEnd}% used. Switching to Opus would have kept the session going. Check which meter the warning names before buying credits or a larger plan.`,
      },
      {
        id: "december-readings",
        heading: "What a full weekly meter covered in December",
        body: `From ${claude.dates}, 2026, we paired Claude Code usage readings with local token counts and priced the calls at [December 13 standard text rates](${usageStudy.rates}). The **API equivalent** is what the same calls would have cost through the API. A 30-day projection assumes the same work every week and a meter that fills each week.

| Work on one $200 Ultra subscription | Meter at 100% | API equivalent | 30 days at full use |
| --- | --- | ---: | ---: |
| Fable 5.2 alone | Fable | ${usd(claude.fable.apiUsd)} | ${usd(fable.monthUsd)} (${times(fable.monthUsd, claude.fable.feeUsd)} the fee) |
| Opus 5.5 and Fable 5.2 | All models | ${usd(claude.mixed.apiUsd)} | ${usd(mixed.monthUsd)} (${times(mixed.monthUsd, claude.mixed.feeUsd)} the fee) |

Input read from cache was ${claude.fable.cachePct}% and ${claude.mixed.cachePct}% of input tokens. A group of three subscriptions (the mixed Ultra, a second Ultra, and one $100 Max 5x) came to ${usd(claude.pool.apiUsd)} for $500 in fees, or ${usd(byFee, 2)} per $200. The group can’t tell us what the Max 5x delivered on its own. [Read the full study](${ARTICLE}#claude-ultra-and-fable-cap).`,
      },
      { id: "live-windows", heading: "Latest weekly windows from our Claude harnesses", body: liveSection(dataset, "Claude") },
      {
        id: "semianalysis",
        heading: "How the readings compare with SemiAnalysis",
        body: benchmarkSection("Claude", `Our Fable-only week projects to ${usd(fable.monthUsd)} over 30 days, ${usd(fableRow.api - fable.monthUsd)} below the ${usd(fableRow.api)} estimate. The mixed week projects to ${usd(mixed.monthUsd)}. Comparing it with the ${usd(opusRow.api)} Opus row would credit the whole allowance to Opus, though Fable accounted for about ${claude.mixed.approximateFableApiPct}% of its API equivalent.`),
      },
      {
        id: "worth-it",
        heading: "Is Max or Ultra worth it for your work?",
        body: `An API equivalent measures the listed value of calls you made on a flat fee. It is a saving only for calls you would have paid for. Suppose eight $15 code reviews a month are the work you need. They add up to $120. A $200 plan needs another $80 of work you value, or a reason such as finishing those reviews on the day you need them.

Use the [agent cost calculator](/tools/agent-cost-calculator) to price one review with your token counts. If a five-hour window on Pro or Max interrupts you more often than the weekly limit, compare the short windows in [Claude Pro vs. Max vs. Ultra](/models/claude-pro-vs-max-5x-20x). If you are choosing between providers, start with [Claude Max vs. ChatGPT Pro vs. Google AI Ultra](/compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra).`,
      },
      { id: "measure", heading: "Measure your own Claude Code week", body: measureYourOwn("Claude", "Claude Code weekly meter") },
      { id: "data", heading: "Download the readings", body: download },
    ],
    faqs: [
      {
        question: "Is Claude Max worth it for Claude Code?",
        answer: `It depends on how much of the work you would otherwise buy. On our $200 Ultra subscriptions a full weekly meter covered ${usd(claude.fable.apiUsd)} to ${usd(claude.mixed.apiUsd)} of calls at API prices. Count only the calls you would have paid for, and compare a month of them with the fee.`,
      },
      {
        question: "How much work does a Claude Code weekly limit cover?",
        answer: `There is no fixed dollar or token amount. The model, cache reads, and which meter fills first all change it. Our two individual Ultra weeks covered ${usd(claude.fable.apiUsd)} on Fable alone and ${usd(claude.mixed.apiUsd)} on a mix of Opus and Fable.`,
      },
      {
        question: "Why does the Fable meter stop Claude Code before the overall meter fills?",
        answer: `Max and Ultra plans can spend up to half of the weekly allowance on Fable. When the Fable meter fills, the meter for all models can read about half. Our Fable meter reached 100% at ${claude.fable.overallEnd}% overall. Another included model can use the rest.`,
      },
      {
        question: "How many tokens does a Claude plan include?",
        answer: "Our readings show no fixed token count. A cache read is priced far below fresh input, and Fable has its own weekly meter, so one meter can cover different token totals. Compare the percentage used with the priced calls instead.",
      },
      {
        question: "How do I check my Claude Code usage?",
        answer: "Run /usage in Claude Code for the percentage used and reset time of each limit on your plan, or open the usage page in Claude settings. Record the percentage before and after a session to see what that work cost the plan.",
      },
    ],
    sources: [SOURCES.claudePlans, SOURCES.fable, SOURCES.claudeCode, SOURCES.semianalysis],
  };
}

function codexGuide(nav: Nav, dataset: HarnessWindowsDataset): SubscriptionDetail {
  const astra = benchmarkRows("ChatGPT").find(r => r.model === "gpt-6.2-astra")!;
  const [low, high] = codex.windows[1].apiUsd;
  const lite = codex.windows[2].apiUsd[0];
  const all = codex.windows.flatMap(w => w.apiUsd);
  const range = (values: readonly number[], format: (v: number) => string) => values.map(format).join(" to ");
  return {
    answer: `Compare a month of the Codex work you would otherwise buy at API prices with the plan fee. In our December windows, a full weekly Codex meter covered ${usd(Math.min(...all))} to ${usd(Math.max(...all))} of calls at API rates per subscription. Those totals leave out subagent sessions, so they likely understate a full meter.`,
    sections: [
      {
        id: "which-limit",
        heading: "How Codex usage limits work on ChatGPT Pro",
        body: `OpenAI lists ChatGPT Pro tiers at $100, $200, and $500 a month ([Pro tiers](${SOURCES.proTiers[1]})). All three tiers include one weekly allowance shared by ChatGPT and Codex, with no five-hour limit on it ([Pro tiers](${SOURCES.proTiers[1]})). Codex signed in with ChatGPT draws on that allowance ([usage limits](${SOURCES.codexLimits[1]})). Work in ChatGPT can move the same meter as a Codex session, and a local transcript shows only the Codex side.`,
      },
      {
        id: "december-readings",
        heading: "What a full weekly meter covered in December",
        body: `From ${codex.dates}, 2026, we saw ${codex.completedWindows} weekly windows go from 0% to 100%. We set six aside because we couldn’t tell how many subscriptions contributed. Each range below runs from the lowest to the highest reading per subscription. One December 10 window shared by three Pro 200 subscriptions counts once, as their average.

| Plan and dates | Weekly windows | API per subscription | 30 days at full use |
| --- | --- | ---: | ---: |
${codex.windows.map(row => `| ${row.plan}, ${row.dates} | ${row.solo} individual${row.shared.length ? " and 1 shared" : ""} | ${range(row.apiUsd, v => usd(v))} | ${range(row.apiUsd, v => usd(thirtyDays(v)))} |`).join("\n")}

The study calls the $100 tier Pro Lite. OpenAI lists it as Pro 100. We have no Pro 500 readings. Cache reads made up ${codex.cachePctRange[0]}% to ${codex.cachePctRange[1]}% of input tokens, and calls labeled \`codex-auto-review\` (${codex.unpriced.replace("codex-auto-review, ", "")}) had no list price, so they count toward calls and not dollars.

**These totals leave out subagents.** The December figures counted a call only when its own session had a billing window, and subagent sessions have none. The live tables below charge a subagent’s calls to its parent’s harness. [The reconciliation](${ARTICLE}#december-reconciliation) shows the subagent share by week.`,
      },
      {
        id: "pro-100-vs-200",
        heading: "Is Pro 100 better value than Pro 200?",
        body: `Take the low end of each GPT-6.2 Astra range. Pro 100’s ${usd(lite)} projects to ${times(thirtyDays(lite), 100)} its $100 fee over 30 days. Pro 200 after November 26, at ${usd(low)}, projects to ${times(thirtyDays(low), 200)} its $200 fee. The ranges overlap: our highest Pro 100 reading (${usd(codex.windows[2].apiUsd[1]!)}) exceeded the low end for Pro 200. We compared prices of the work, not how many reviews each plan finished before a reset.`,
      },
      { id: "live-windows", heading: "Latest weekly windows from our Codex harnesses", body: liveSection(dataset, "Codex") },
      {
        id: "semianalysis",
        heading: "How the readings compare with SemiAnalysis",
        body: benchmarkSection("ChatGPT", `Our Pro 200 windows after November 26 project to ${usd(thirtyDays(low))} to ${usd(thirtyDays(high))} over 30 days, ${(thirtyDays(low) / astra.api).toFixed(1)} to ${(thirtyDays(high) / astra.api).toFixed(1)} times the ${usd(astra.api)} Astra estimate. A cache percentage alone can’t explain the gap. Comparing the two workloads request by request could.`),
      },
      {
        id: "worth-it",
        heading: "Is ChatGPT Pro worth it for your Codex work?",
        body: `Count the Codex calls you would have bought through the API and price a month of them. Cache reads change the answer a lot: in [our synthetic example](${ARTICLE}#cache-example), reading 99.2% of a 100,000-token prompt from cache cut the API price of one Astra request from $0.84 to about $0.09. Price your own request in the [agent cost calculator](/tools/agent-cost-calculator) and compare API rates in [Codex, ChatGPT Pro, and GPT API pricing](/models/openai-codex-and-gpt-api-pricing).`,
      },
      { id: "measure", heading: "Measure your own Codex week", body: measureYourOwn("Codex", "Codex weekly meter") },
      { id: "data", heading: "Download the readings", body: download },
    ],
    faqs: [
      {
        question: "Is ChatGPT Pro worth it for Codex?",
        answer: `It is worth it when a month of the Codex work you would otherwise buy costs more than the fee. Our December windows covered ${usd(Math.min(...all))} to ${usd(Math.max(...all))} per weekly meter at API prices, before counting subagents. Count only work you would have paid for.`,
      },
      {
        question: "Is a Codex weekly limit a fixed number of tokens?",
        answer: "There is no fixed token count. The model, other work on the same plan, and the share of input read from cache all matter. Two calls with the same total token count can have different API prices.",
      },
      {
        question: "Does ChatGPT use the same limit as Codex?",
        answer: "On ChatGPT Pro, yes: OpenAI lists one weekly allowance shared by ChatGPT and Codex on all three tiers. Check the usage page for your plan. Work in ChatGPT can move a meter that a local Codex transcript can’t see.",
      },
    ],
    sources: [SOURCES.proTiers, SOURCES.codexLimits, SOURCES.semianalysis],
  };
}

function antigravityGuide(nav: Nav, dataset: HarnessWindowsDataset): SubscriptionDetail {
  const [first, second] = google.primary.map(weeklyProjection) as [ReturnType<typeof weeklyProjection>, ReturnType<typeof weeklyProjection>];
  const other = weeklyProjection(google.other);
  return {
    answer: `Read the weekly quota for the model group you use. In our readings on Google AI Ultra, a point of the primary weekly meter cost about ${usd(first.perPoint, 2)} at API prices and a point of the second group about ${usd(other.perPoint, 2)}. We never saw a full meter, so we don’t rank Antigravity against Claude Code or Codex.`,
    sections: [
      {
        id: "which-limit",
        heading: "How Antigravity reports quota",
        body: `In Antigravity CLI, run [\`/usage\`](${SOURCES.agyUsage[1]}) to see the quota left for each model group. Models in a group share a five-hour limit and a weekly limit. [Antigravity’s plan page](${SOURCES.agyPlans[1]}) lists the limits by plan. This page uses the percentage **consumed**, which is 100 minus the quota left.

Google lists 5× and 20× variants of Google AI Ultra relative to AI Pro ([Google AI Ultra](${SOURCES.googleUltra[1]})). Our readings give a $200 monthly fee and leave the variant unspecified. A multiplier compares a plan with Google’s own baseline. It can’t convert Antigravity quota into Claude Code or Codex usage.`,
      },
      {
        id: "december-readings",
        heading: "What a percentage point cost in December",
        body: `From ${google.dates}, 2026, we recorded ${google.calls.toLocaleString("en-US")} Antigravity calls worth ${usd(google.apiUsd)} at API rates, with ${google.cachePct}% of input read from cache. The sessions used ${google.intervalModels}. Three shorter intervals matched weekly meter readings.

| Weekly group | Start to end | API total | Dollars per point |
| --- | --- | ---: | ---: |
${[...google.primary, google.other].map((row, i) => `| ${i === 2 ? "Second" : "Primary"}, ${row.label} | ${row.start.toFixed(2)}% to ${row.end.toFixed(2)}% | ${usd(row.apiUsd, 2)} | ${usd(weeklyProjection(row).perPoint, 2)} |`).join("\n")}

Work moved to the second group on December 11. A point there cost about a sixth as much as a point on the primary meter, so keep the groups separate.`,
      },
      {
        id: "extrapolation",
        heading: "How far one reading can be stretched",
        body: `If every point cost the same, the December 9 to 11 interval would give ${usd(first.fullUsd)} for a full primary meter and ${usd(first.monthUsd)} over 30 days. The December 12 to 13 interval gives ${usd(second.fullUsd)} and ${usd(second.monthUsd)}. The two agree within ${usd(first.monthUsd - second.monthUsd)}, but the shorter one multiplies its observed ${second.points.toFixed(2)} points by ${second.factor.toFixed(2)} to fill the meter.

Suppose the next 4.20 points cost half as much. The end becomes 8.48% and the total $124.44, and the 30-day projection falls by a quarter, to $6,349. A model change or a different group can move the cost of the next point by more than that. The [interactive meter](${ARTICLE}#antigravity-dual-buckets) lets you try other readings.`,
      },
      { id: "live-windows", heading: "Latest weekly windows from our Antigravity harnesses", body: liveSection(dataset, "Antigravity") },
      {
        id: "semianalysis",
        heading: "How the readings compare with SemiAnalysis",
        body: benchmarkSection("Google", `Our sessions mixed Neon and Carbon, and neither interval covers a whole meter, so we have no Antigravity row to set beside these estimates.`),
      },
      {
        id: "worth-it",
        heading: "Is Google AI Ultra worth it for Antigravity?",
        body: `Measure a whole weekly meter for the group you use before deciding. Price the same calls at Gemini API rates in [Gemini API pricing and Google AI subscriptions](/models/google-gemini-api-and-ai-ultra-pricing), and choose a model for the work in [Which Gemini model should you use in Antigravity?](/models/gemini-models-for-coding). If you are choosing between providers, start with [Claude Max vs. ChatGPT Pro vs. Google AI Ultra](/compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra).`,
      },
      { id: "measure", heading: "Measure your own Antigravity week", body: measureYourOwn("Antigravity", "model group’s weekly quota meter") },
      { id: "data", heading: "Download the readings", body: download },
    ],
    faqs: [
      {
        question: "How do I check my Antigravity quota?",
        answer: "Run /usage in Antigravity CLI. It shows the quota left for each model group, with a five-hour and a weekly limit per group.",
      },
      {
        question: "Is Google AI Ultra worth it for Antigravity?",
        answer: `We can’t say from our readings. A point of the primary weekly meter cost about ${usd(first.perPoint, 2)} at API prices, but no interval covered a whole meter. Measure a full week for the group you use and compare a month of it with the fee.`,
      },
    ],
    sources: [SOURCES.agyUsage, SOURCES.agyPlans, SOURCES.googleUltra, SOURCES.semianalysis],
  };
}

const BUILDERS = { Claude: claudeGuide, Codex: codexGuide, Antigravity: antigravityGuide } as const;

export function subscriptionGuides(dataset: HarnessWindowsDataset): readonly SubscriptionGuide[] {
  const checkedAt = dataset.asOf && dataset.asOf > usageStudy.asOf ? dataset.asOf : usageStudy.asOf;
  return SUBSCRIPTION_GUIDES.map(nav => ({ ...nav, checkedAt, publishedAt: PUBLISHED_AT, ...BUILDERS[nav.provider](nav, dataset) }));
}

export const SUBSCRIPTION_PAGES = subscriptionGuides(parseHarnessWindowsDataset(harnessWindows));

export function getSubscriptionGuide(slug: string): SubscriptionGuide | undefined {
  return SUBSCRIPTION_PAGES.find(page => page.slug === slug);
}

/** The sitemap date for a guide: the later of the study and the dataset. */
export function subscriptionLastModified(path: string): string | undefined {
  return SUBSCRIPTION_PAGES.find(page => page.path === path)?.checkedAt;
}

/** The body shared by the page, its static HTML, and the Markdown download. */
export function subscriptionGuideBody(guide: SubscriptionGuide): string {
  return [
    ...guide.sections.flatMap(({ heading, body }) => [`## ${heading}`, "", body, ""]),
    "## Common questions",
    "",
    ...guide.faqs.flatMap(({ question, answer }) => [`### ${question}`, "", answer, ""]),
    "## Sources",
    "",
    ...guide.sources.map(([text, href]) => `- [${text}](${href})`),
    `- [Measuring Claude Code, Codex, and Antigravity usage limits](${ARTICLE})`,
  ].join("\n").trimEnd();
}

export function formatSubscriptionMarkdown(guide: SubscriptionGuide, origin = "https://vapor.town"): string {
  const base = origin.replace(/\/+$/, "");
  const absolute = (text: string) => text.replace(/\]\(\//g, `](${base}/`);
  return `${[
    `# ${guide.title}`,
    "",
    `> ${guide.description}`,
    "",
    `- **Category:** ${guide.category}`,
    `- **Data as of:** ${guide.checkedAt}`,
    `- **Canonical URL:** ${base}${guide.path}`,
    `- **Markdown URL:** ${base}${guide.mdPath}`,
    "",
    "---",
    "",
    guide.answer,
    "",
    absolute(subscriptionGuideBody(guide)),
  ].join("\n")}\n`;
}

/** Dataset entries for structured data and the LLM index. */
export const SUBSCRIPTION_DATASETS = [
  {
    name: "Coding subscription weekly windows by harness",
    description: "Weekly usage meter readings for Claude Code, Codex, and Antigravity subscriptions, with the API price of the calls tied to each harness. Refreshed by each buildlog run.",
    path: "/examples/harness-windows.json",
    schema: "vaportown.harness-windows.v1",
    dateModified: () => (harnessWindows as { asOf: string | null }).asOf ?? usageStudy.asOf,
  },
  {
    name: "December 2026 coding subscription usage study",
    description: "Published aggregates from completed Claude Code and Codex weekly meters, partial Antigravity readings, and SemiAnalysis estimates, November 5 to December 13, 2026.",
    path: "/examples/subscription-usage.json",
    schema: undefined,
    dateModified: () => usageStudy.asOf,
  },
] as const;

export function subscriptionDatasetJsonLd(origin: string) {
  const base = origin.replace(/\/+$/, "");
  return SUBSCRIPTION_DATASETS.map(set => ({
    "@type": "Dataset",
    "@id": `${base}${set.path}#dataset`,
    name: set.name,
    description: set.description,
    url: `${base}${ARTICLE}`,
    dateModified: set.dateModified(),
    isAccessibleForFree: true,
    creator: { "@id": `${base}/#organization` },
    variableMeasured: ["Weekly meter percentage used", "API-equivalent cost in USD", "Model calls"],
    distribution: { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${base}${set.path}` },
  }));
}

export type { HarnessWindow };
