// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { TRAIL_FEE_EXAMPLE, TRAIL_PAYER_LOOKUP, TRAIL_PAYER_STEP } from "../product";
import { essay } from "./essay";
import { PRICING_ARTICLE } from "./manifest";
import type { BlogFaqItem, BlogPostDocument } from "./types";

const opening = `You ask Claude Code to review a migration. Then you ask whether the rollback will preserve customer data. Both requests include the schema, the migration, and the tests. How much does it cost to send those files twice?

On a subscription, you can look at the bill to see what you paid that month. To price the same review through the API, you need to know how much of the second request Claude could reuse. The same number of input and output tokens can cost 42 cents or 8.3 cents at the rates below. That cheaper call depends on an earlier one.`;

const faqs: readonly BlogFaqItem[] = [
  {
    question: "Can a short follow-up cost more than the first question?",
    answer:
      "Yes. The tool results and files the agent sends back can grow even if your next message is short. Check the input and output counts for each call.",
  },
  {
    question: "Can I use an API price to predict a subscription reset?",
    answer:
      "No. Check the usage window and reset time shown by your provider. A dollar estimate alone cannot tell you how much quota remains.",
  },
  {
    question: "Why is my local total lower than my invoice?",
    answer:
      "Start with the date range and payer. Check for other machines, missing logs, unpriced calls, and charges outside the model requests. Compare the same billing terms, including any credits or discounts.",
  },
];

export const POST_CLAUDE_CODE_PRICING: BlogPostDocument = {
  ...essay(PRICING_ARTICLE, "2026-12-13", opening, [
    {
      id: "pricing-matrix",
      label: "Which bill are you trying to estimate?",
      note: {
        term: "Estimate",
        anchor: "In Claude Code, enter /usage. Start with the plan limits if you’re deciding whether to upgrade. Use the session counts if you’re pricing an API call.",
        text: "The local dollar figure can use list rates or an organization’s configured rates. Your invoice includes the terms of your subscription.",
      },
      body: `[Claude Code’s usage screen](https://code.claude.com/docs/en/costs) helps distinguish the two. An $80 API estimate on a $20 subscription doesn’t mean another $60 is due. Check how you signed in, which usage the plan includes, and whether you paid for any additional usage.

Here are the individual plans on [Claude’s US pricing page](https://claude.com/pricing) on December 13, 2026. Prices are monthly in USD before tax. The multipliers describe allowances relative to Pro. The number of reviews you can finish depends on the model, the files, and the length of each conversation.

| Plan | Monthly fee | Five-hour allowance | Weekly allowance |
| --- | ---: | --- | --- |
| Pro | $20 | Base | Base |
| Max | $100 | 5 times Pro | 5 times Pro |
| Ultra | $200 | No five-hour limit for verified accounts | 10 times Pro |

Pro also lists $200 paid yearly, about $16.67 per month. Max and Ultra advertise monthly Claude Platform API credits of $100 and $200 respectively. Check your eligibility and actual credit use before assigning those credits a value. A developer who never uses the API has no API bill to offset.

If the weekly limit ended your review on Friday, record that. If a shorter limit stopped one long review on Monday, write down when you could continue. Those are different reasons to upgrade. For an API estimate, start with a single call. One question can trigger several as Claude reads files and runs tools.`,
    },
    {
      id: "prompt-cache-dominance",
      label: "Find the part Claude reused",
      body: `In our migration example, imagine that the schema and tests form an unchanged prefix of 90,000 tokens. Claude can read that prefix from cache. It writes 5,000 more tokens for later reuse and processes 5,000 fresh tokens. The reply adds 1,000 output tokens.

Those three input counts add up to 100,000. Adding the cached prefix to the total input a second time would price 190,000 tokens. Check how your log reports the total before doing the arithmetic.

A change early in the prompt can shorten the reusable prefix. The [prompt caching guide](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) explains how order, breakpoints, and lifetime affect the result.`,
    },
    {
      id: "workload-cost-anatomy",
      label: "Price the second call",
      body: `Take the standard [Claude Opus 5.5 text rates](https://platform.claude.com/docs/en/about-claude/pricing) with a five-minute cache write. Multiply each count by the corresponding rate in US dollars per million tokens, then divide by one million.

| Token class | Tokens | USD per million | USD for this call |
| --- | ---: | ---: | ---: |
| Cache read | 90,000 | $0.20 | $0.018 |
| Cache write | 5,000 | $5.00 | $0.025 |
| Fresh input | 5,000 | $4.00 | $0.020 |
| Output | 1,000 | $20.00 | $0.020 |
| Total | 101,000 | | $0.083 |

With all 100,000 input tokens fresh and no writes, the same output would bring the cost to $0.420. That’s a useful reference case. The first call could cost more if it paid to create a cache entry.

Try it in the [agent cost calculator](/tools/agent-cost-calculator). Choose Opus 5.5, 100,000 input tokens, 1,000 output tokens, 90% cache reads, and 5% cache writes. The calculator uses the [December 6 rate table](https://github.com/vaportown/vapor-trail/blob/v0.6.6/data/rates.json). Move the read percentage down to see what happens if the tests change between requests.`,
    },
    {
      id: "when-a-cache-pays",
      label: "How many times must you reuse the schema?",
      body: `Isolate the 90,000-token prefix. Hold all other inputs and outputs constant so their prices cancel out. A fresh read costs $0.36. Writing the prefix costs $0.45 for five minutes or $0.72 for an hour. Every hit on this model costs $0.018.

| Requests using the same prefix | All fresh | Five-minute write, then hits | One-hour write, then hits |
| --- | ---: | ---: | ---: |
| One | $0.360 | $0.450 | $0.720 |
| Two | $0.720 | $0.468 | $0.738 |
| Three | $1.080 | $0.486 | $0.756 |

On the second request, the short write has paid for itself. The long write needs a third request. But the table assumes every reuse hits. If you take twelve minutes to review each reply, a five-minute entry can expire between every pair of calls. Writing it three times costs $1.35. A one-hour entry can cover both gaps.

Each hit refreshes the lifetime. To choose a duration, inspect the gaps between uses of the same prefix. A two-hour session with a request every minute can keep a short entry alive. One ten-minute pause can break it. For the provider’s rules and per-model exceptions, see [prompt caching prices](https://platform.claude.com/docs/en/build-with-claude/prompt-caching).`,
    },
    {
      id: "local-tracking-without-proxies",
      label: "Use a month of your own sessions",
      body: `Multiplying this one follow-up by a month of turns assumes every call looks like it. A new checkout on Monday and a long debugging session on Friday will have different cache histories.

The [Vapor CLI](/download) includes Vapor Trail. On the machine where you ran the sessions, check how many calls Trail could price and list the quota meters.

\`\`\`sh Find a payer
${TRAIL_PAYER_LOOKUP}
\`\`\`

${TRAIL_PAYER_STEP}

Choose a complete UTC month and enter the fee you paid in dollars.

\`\`\`sh
${TRAIL_FEE_EXAMPLE}
\`\`\`

One unit of fuel represents one US cent at reference rates. Our call uses 8.3 units. If Trail can’t attribute calls to that payer, the estimate leaves out part of the work. Resolve the gap before using the result to choose a plan.

Return to the migration. If your review finished on time, you have a price comparison. If a limit interrupted it, you also have a specific question to ask of the next plan. Would it have let you finish the rollback review that day? Check [which weekly limit you reached](/blog/subscription-yield-measured-locally#claude-ultra-and-fable-cap).`,
    },
    {
      id: "faq",
      label: "Questions about session costs",
      body: faqs.map(({ question, answer }) => `**${question}**\n\n${answer}`).join("\n\n"),
    },
  ]),
  faqs,
};
