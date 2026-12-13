// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { SUBSCRIPTION_YIELDS_ARTICLE } from "./manifest";
import type { BlogFaqItem, BlogPostDocument } from "./types";

const opening = `A $200 coding subscription buys thousands of dollars of tokens at standard API prices. How close do production coding sessions get to the published ceiling?

On December 3, 2026, [SemiAnalysis](https://newsletter.semianalysis.com/p/anthropic-subscriptions-offer-5x) published modeled monthly ceilings for Claude Ultra, Google AI Ultra, and ChatGPT Pro 200 ([thread](https://x.com/SemiAnalysis_/status/2128294227326926985)). We tested those figures against 1.90 million local model calls across Claude Code, Codex, and Antigravity. Those sessions built Vapor itself, the same workload tracked in the [Vapor Buildlog](/buildlog).

This page is a living field record. We update the tables as we complete full weekly quota cycles on new models, plan tiers, and provider limit changes. Every figure below uses standard API text rates from [Vapor Trail](https://github.com/vaportown/vapor-trail) (one fuel equals one US cent). Fresh input, cache reads, cache writes, output, and context-length pricing tiers are priced separately.`;

const faqs: readonly BlogFaqItem[] = [
  {
    question: "Is Claude Ultra or ChatGPT Pro worth $200 a month for coding?",
    answer:
      "When you hit weekly limits regularly, both plans delivered $7,400 to $9,100 per month in API-equivalent tokens in our local logs, or 37x to 46x the $200 fee. ChatGPT Pro Lite ($100) delivered 48x to 78x on Astra models.",
  },
  {
    question: "How is the 30-day API equivalent calculated from a weekly quota cycle?",
    answer:
      "We price every deduplicated model call inside a completed 0% to 100% weekly quota window at standard API list rates, then multiply the 7-day total by 30/7. No extra-usage billing or synthetic load generation is included.",
  },
  {
    question: "Why can two developers on the same $200 plan measure different API multiples?",
    answer:
      "Prompt cache hit rates, model mix, and turn lengths change API list totals faster than they change provider quota meters. A session with 99% cache reads produces a different dollar total than a session that rewrites its prefix every turn.",
  },
  {
    question: "How often is this field record updated?",
    answer:
      "We refresh the tables whenever a provider changes weekly limits, ships a new flagship coding model, or completes additional 0% to 100% cycles in our local Trail ledger.",
  },
];

export const POST_SUBSCRIPTION_YIELDS: BlogPostDocument = {
  ...essay(SUBSCRIPTION_YIELDS_ARTICLE, "2026-12-13", opening, [
    {
      id: "benchmark-vs-production",
      label: "Measured yields against the SemiAnalysis ceiling",
      note: {
        term: "Living log",
        anchor:
          "Each row pairs a completed or metered weekly quota cycle from production coding sessions with the December 3, 2026 SemiAnalysis ceiling for the closest plan and model.",
        text: "Current edition: December 13, 2026, priced with Vapor Trail’s December 13 standard-text rate table.",
      },
      body: `Between November 5 and December 13, 2026, our local [Vapor Trail](https://github.com/vaportown/vapor-trail) ledger indexed 1.90 million calls across nine active repositories. That work produced 1,145 commits in the current [Vapor Buildlog](/buildlog) window. Pairing those transcripts with each provider’s live weekly quota meter shows what one subscription delivers under daily engineering traffic.

| Plan and workload | Monthly fee | Measured weekly API value | 30-day API equivalent | Measured multiple | SemiAnalysis model | Cache hit rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Claude Ultra (Opus 5.5 + Fable 5.2 mix) | $200 | $2,076 to $2,124 | $8,898 to $9,101 | 44.5x to 45.5x | $11,726 (58.6x, Opus 5.5) | 96.7% |
| Claude Ultra (Fable 5.2 only, 50% cap) | $200 | $514 | $2,203 | 11.0x | $2,460 (12.3x) | 97.4% |
| ChatGPT Pro 200 (GPT-6.2 Astra, post-Nov 26) | $200 | $1,742 to $2,073 | $7,465 to $8,885 | 37.3x to 44.4x | $3,538 (17.7x) | 99.2% |
| ChatGPT Pro Lite (GPT-6.2 Astra) | $100 | $1,418 to $1,822 | $6,078 to $7,807 | 60.8x to 78.1x | n/a | 99.4% |
| ChatGPT Pro Lite (GPT-6.3 Astra) | $100 | $1,118 | $4,791 | 47.9x | n/a | 99.2% |
| Google AI Ultra via Antigravity (Neon + Carbon) | $200 | $1,975 to $2,001 | $8,465 to $8,577 | 42.3x to 42.9x | $10,436 (52.2x, Neon) | 95.5% |

Three patterns stand out immediately. Claude Ultra tracks the SemiAnalysis numbers closely on both the mixed frontier workload and the Fable cap. Google AI Ultra lands in the same $8,500/month band on its primary quota group. ChatGPT Pro 200 and Pro Lite deliver roughly double the modeled Astra multiplier in long-horizon coding sessions.`,
    },
    {
      id: "claude-ultra-and-fable-cap",
      label: "Claude Code usage limits and the Fable cap",
      note: {
        term: "Deduplication",
        anchor:
          "When Vapor moves a Claude Code session to another harness at a usage limit, Claude can copy prior turns into the replacement profile.",
        text: "Each message ID is counted once under its owning cycle so copied history never inflates a harness’s weekly total.",
      },
      body: `We monitored four Claude Code harnesses from 0% to 100% between December 7 and December 10, 2026: three Ultra harnesses ($200/month each) and one Max 5x harness ($100/month). Two distinct ceilings appeared in the meters.

Three of those harnesses (two Ultra and one Max 5x, totaling $500/month or 2.5 Ultra equivalents) ran a mix of Opus 5.5 and Fable 5.2. Deduplicated spend across that group reached $5,309/week, or **$2,124/week per Ultra equivalent** ($9,101/month annualized, 45.5x). Within that group, the Ultra harness without cross-harness handoff overlap recorded **$2,076/week** ($8,898/month, 44.5x) at a 96.7% cache hit rate. Because roughly 15% of that spend went to Fable 5.2, the mixed yield sits right below SemiAnalysis’s $11,726 pure-Opus ceiling.

The third Ultra harness ran Fable 5.2 exclusively. Its dedicated Fable weekly meter hit 100% at the exact point its overall weekly meter reached 51%. Total spend for that cycle was **$514/week** (**$2,203/month**, 11.0x) at a 97.4% cache hit rate. That confirms the 50% Fable weekly share cap modeled by SemiAnalysis ($2,460/month, 12.3x).`,
    },
    {
      id: "codex-cache-multiplier",
      label: "Codex usage limits and the cache multiplier",
      note: {
        term: "Cache dominance",
        anchor:
          "Production Codex sessions in our ledger reuse 99.1% to 99.4% of input tokens from prompt cache.",
        text: "Context-over-272k tier surcharges accounted for 0.0% to 2.7% of API dollars on single-harness post-November 26 cycles.",
      },
      body: `Codex supplies the longest continuous meter series in our ledger: 16 completed 0% to 100% weekly windows between November 19 and December 13, 2026. The table below isolates the 10 cycles with exact harness counts (9 single-harness cycles plus 1 December 10 reset window shared by 3 Pro 200 harnesses, or 12 harness-weeks total).

| Codex plan and window | Isolated cycles | Weekly API per harness | 30-day equivalent | Primary model |
| --- | ---: | ---: | ---: | --- |
| ChatGPT Pro 200 (pre-Nov 26) | 2 single-harness | $2,253 to $2,882 | $9,657 to $12,351 | GPT-6.2 Astra |
| ChatGPT Pro 200 (post-Nov 26) | 3 single + 1 three-harness | $1,742 to $2,073 | $7,465 to $8,885 | GPT-6.2 Astra |
| ChatGPT Pro Lite (Dec 6 to Dec 11) | 3 single-harness | $1,418 to $1,822 | $6,078 to $7,807 | GPT-6.2 Astra |
| ChatGPT Pro Lite (Dec 12) | 1 single-harness | $1,118 | $4,791 | GPT-6.3 Astra |

Two findings stand out in the weekly series. First, OpenAI’s late-November quota tightening appears directly in the transcripts. Single-harness Pro 200 yields dropped from $2,253 to $2,882/week before November 26 to $1,742 to $2,073/week afterward, a reduction of roughly 23% to 28%.

Second, after that reduction, Pro 200 delivers **$7,465 to $8,885/month** (37.3x to 44.4x) on GPT-6.2 Astra. That is more than double SemiAnalysis’s $3,538/month (17.7x) estimate. Calls above OpenAI’s 272,000-token context tier accounted for under 3% of spend on single-harness cycles, so the gap is not a tier-pricing artifact. Instead, long repository sessions hold **99.1% to 99.4% prompt cache hit rates** across thousands of tool turns. Internal \`codex-auto-review\` calls (10% to 17% of call volume, with no published API list rate) sit on top of those totals. On December 12, the first full Pro Lite cycle on \`gpt-6.3-astra\` yielded **$1,118/week** ($4,791/month, 47.9x) at the same list rates.`,
    },
    {
      id: "antigravity-dual-buckets",
      label: "Antigravity and split quota groups",
      body: `Antigravity (\`agy\`) logged 26,377 calls ($2,259 API equivalent at a 95.5% cache hit rate) between November 15 and December 13, 2026. Basis-point weekly meter readings from Vapor’s daemon show two separate quota groups resetting on independent clocks.

On the primary weekly group, two consecutive windows produced nearly identical full-week slopes:
- **December 9 to December 11 (84.64% to 99.61%, +14.97%):** $299.59 API equivalent, implying **$2,001/week** (**$8,577/month**, 42.9x).
- **December 12 to December 13 (0.08% to 4.28%, +4.20%):** $82.96 API equivalent, implying **$1,975/week** (**$8,465/month**, 42.3x).

When the primary group reached 99.61% on December 11, work shifted to the second quota group. That second bucket moved from 25.46% to 100.00% (+74.54%) across $250.31 of mixed Neon and Carbon calls. We will add full 0% to 100% Antigravity cycles to the headline table as they complete.`,
    },
    {
      id: "measure-your-own",
      label: "Measure your own subscriptions locally",
      body: `Synthetic benchmarks establish a useful baseline, while your repository size, cache lifetime, and model mix decide what a $100 or $200 plan buys you. The [Vapor CLI](/download) bundles [Vapor Trail](https://github.com/vaportown/vapor-trail) so you can measure your own sessions without proxies or cloud uploads:

\`\`\`sh
vapor trail sync
vapor trail status
vapor trail fuel
vapor trail baseline
\`\`\`

To see how cache hit rates and context-length cliffs shift a single turn’s API equivalent before you switch plans, try the [agent cost calculator](/tools/agent-cost-calculator). To see the engineering output produced by these sessions, inspect the [Vapor Buildlog](/buildlog).`,
    },
    {
      id: "faq",
      label: "Questions about subscription yields",
      body: faqs.map(({ question, answer }) => `**${question}**\n\n${answer}`).join("\n\n"),
    },
  ]),
  faqs,
};
