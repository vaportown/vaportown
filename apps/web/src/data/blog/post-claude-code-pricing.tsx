// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { TRAIL_FEE_EXAMPLE } from "../product";
import { essay } from "./essay";
import { PRICING_ARTICLE } from "./manifest";
import type { BlogFaqItem, BlogPostDocument } from "./types";

const opening = `You ask Claude Code to review a migration. Then you ask whether the rollback will preserve customer data. Both requests include the schema, the migration, and the tests. How much does it cost to send those files twice?

On a subscription, you can look at the bill to see what you paid that month. To price the same review through the API, you need to know how much of the second request Claude could reuse. In the example below, that one detail takes the estimate from 42 cents to 8.3 cents.`;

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
  ...essay(PRICING_ARTICLE, opening, [
    {
      id: "pricing-matrix",
      label: "Choose the comparison",
      body: `As of December 12, 2026, [Claude’s US pricing page](https://claude.com/pricing) lists Pro at $20, Max at $100, and Ultra at $200 for monthly billing. If you pay annually, use the monthly share of your annual fee. Include any extra usage charges you paid.

For a plan change, record when you had to stop working and which limit you reached. If the weekly limit ended your review on Friday, check the weekly allowance on the next plan. A larger five-hour allowance alone would leave that Friday unchanged.

For an API estimate, start with a single call. One question can trigger several calls as Claude reads files and runs tools.`,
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
      id: "local-tracking-without-proxies",
      label: "Use a month of your own sessions",
      body: `Multiplying this one follow-up by a month of turns assumes every call looks like it. A new checkout on Monday and a long debugging session on Friday will have different cache histories.

The [Vapor CLI](/download) includes Vapor Trail. Run the first four commands where the sessions ran. Check how many calls Trail could price and which payer aliases it found. Substitute your alias, a completed UTC month, and the monthly fee in the last command.

\`\`\`sh
${TRAIL_FEE_EXAMPLE}
\`\`\`

One unit of fuel represents one US cent at reference rates. Our call uses 8.3 units. If Trail can’t attribute calls to that payer, the estimate leaves out part of the work. Resolve the gap before using the result to choose a plan.

Return to the migration. If your review finished on time, you have a price comparison. If a limit interrupted it, you also have a specific question to ask of the next plan. Would it have let you finish the rollback review that day?`,
    },
    {
      id: "faq",
      label: "Questions about session costs",
      body: faqs.map(({ question, answer }) => `**${question}**\n\n${answer}`).join("\n\n"),
    },
  ]),
  faqs,
};
