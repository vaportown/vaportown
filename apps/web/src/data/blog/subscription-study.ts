// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { TRAIL_BENCHMARKS } from "../tools/rates";

// Keep the published input precision. Windows with several subscriptions
// count once. The Claude pool includes the individual mixed observation.
export const usageStudy = {
  asOf: "2026-12-13",
  observations: "https://github.com/vaportown/vaportown/blob/9506aaa66e99d825ac7466f0fce758b1eb33f020/apps/web/src/data/blog/post-subscription-yields.tsx",
  rates: "https://github.com/vaportown/vapor-trail/blob/ab87c8680d4747eb1aa5c0a8e2b70d15999bb105/data/rates.json",
  scope: "Published aggregates from nine repositories, November 5 to December 13, 2026. About 1.90 million calls in the wider index. The matched subset has no published call count.",
  units: "USD at standard text rates. Fees are monthly. Meter readings give the percentage used. Cache shares are percentages of input tokens read from cache.",
  projection: "Divide the API amount by the fraction of the weekly meter used. Multiply by 30/7 for a 30-day projection at full use. Divide by the fee for the multiple. Assume a constant workload, one meter, and no reset in the sample. Do not add the examples.",
  claude: {
    dates: "December 7 to 10",
    mixed: {
      label: "Ultra, Opus 5.5 and Fable 5.2", meter: "Overall weekly",
      start: 0, end: 100, apiUsd: 2076, feeUsd: 200, cachePct: 96.7, approximateFableApiPct: 15,
    },
    fable: {
      label: "Ultra, Fable 5.2 alone", meter: "Weekly Fable",
      start: 0, end: 100, apiUsd: 514, feeUsd: 200, cachePct: 97.4, overallEnd: 51,
    },
    pool: {
      includes: "The mixed Ultra above, a second Ultra, and one Max 5x. Each used a full weekly allowance.",
      apiUsd: 5309, feeUsd: 500,
    },
  },
  codex: {
    dates: "November 19 to December 13",
    completedWindows: 16,
    excluded: "Six windows lacked an exact subscription count.",
    range: "API amounts per subscription for a full weekly meter. Each endpoint of a range is an observation or a group average. Individual readings within the shared window are unavailable.",
    unpriced: "codex-auto-review, 10% to 17% of calls",
    cachePctRange: [99.1, 99.4],
    priceTier: "Surcharges for requests above 272,000 input tokens accounted for 0% to 2.7% of API dollars in the later individual Pro 200 windows.",
    windows: [
      { plan: "Pro 200", dates: "before Nov 26", model: "GPT-6.2 Astra", feeUsd: 200,
        solo: 2, shared: [], apiUsd: [2253, 2882], cachePct: null },
      { plan: "Pro 200", dates: "after Nov 26", model: "GPT-6.2 Astra", feeUsd: 200,
        solo: 3, shared: [{ date: "Dec 10", subscriptions: 3 }], apiUsd: [1742, 2073], cachePct: 99.2 },
      { plan: "Pro Lite", dates: "Dec 6 to 11", model: "GPT-6.2 Astra", feeUsd: 100,
        solo: 3, shared: [], apiUsd: [1418, 1822], cachePct: 99.4 },
      { plan: "Pro Lite", dates: "Dec 12", model: "GPT-6.3 Astra", feeUsd: 100,
        solo: 1, shared: [], apiUsd: [1118], cachePct: 99.2 },
    ],
  },
  google: {
    plan: "Google AI Ultra", variant: null, intervalModels: "Gemini 4 Neon and Carbon",
    scope: "Calls, API dollars, and cache share cover all Antigravity activity in the sample. The three intervals cover part of it. The published readings leave the Ultra variant unspecified.",
    dates: "November 15 to December 13", calls: 26377, apiUsd: 2259, cachePct: 95.5,
    primary: [
      { label: "Dec 9 to 11", start: 84.64, end: 99.61, apiUsd: 299.59, feeUsd: 200 },
      { label: "Dec 12 to 13", start: 0.08, end: 4.28, apiUsd: 82.96, feeUsd: 200 },
    ],
    other: { label: "from Dec 11", start: 25.46, end: 100, apiUsd: 250.31, feeUsd: 200 },
  },
  benchmark: {
    asOf: "2026-12-03",
    source: "https://x.com/SemiAnalysis_/status/2128294227326926985",
    snapshot: "https://github.com/vaportown/vapor-trail/blob/v0.6.7/data/benchmarks.json",
    units: "SemiAnalysis estimates at full use. Each fee and API estimate covers one month in USD.",
    rows: TRAIL_BENCHMARKS,
  },
} as const;
