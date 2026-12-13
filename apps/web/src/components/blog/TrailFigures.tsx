// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { EvidenceSwitch } from "./EvidenceSwitch";

export function MeterExample() {
  return (
    <EvidenceSwitch
      id="fig-transcript-market-map"
      topic="One minute of synthetic activity"
      question="What does the second reading add?"
      instructions="Keep the same four model calls. Change which records you can see."
      options={[
        {
          label: "Local transcript",
          values: [["Modeled cost", "3.92 fuel"], ["Quota left", "Unknown"]],
          finding: "Each call has a price. None identifies a subscription.",
        },
        {
          label: "Two readings",
          values: [["Quota left", "62%"], ["Unattributed change", "3 percentage points"]],
          finding: "The calls took place during this minute. A different subscription could have paid for them.",
        },
        {
          label: "Payer confirmed",
          values: [["Usable intervals", "1"], ["Predictions tested", "0"]],
          finding: "The calls and readings belong together. You need later observations to test a prediction.",
        },
      ]}
      caption={<>The <a href="/examples/quota-window.mjs">example script</a> associates the test file with one invented payer.</>}
    />
  );
}

export function InputExample() {
  return (
    <EvidenceSwitch
      id="fig-token-to-fuel-prism"
      topic="Four calls · Claude Opus 5.5"
      question="How much do the cache hits change the estimate?"
      instructions="Hold input at 41,000 tokens and output at 600. Replace cache hits with fresh input."
      options={[
        {
          label: "As recorded",
          values: [["Fresh / cached", "5,000 / 36,000"], ["Total", "3.92 fuel"]],
          finding: "Most input tokens come from the cache and 0.72 of the 3.92 cents.",
        },
        {
          label: "Half the hits",
          values: [["Fresh / cached", "23,000 / 18,000"], ["Total", "10.76 fuel"]],
          finding: "Pricing 18,000 tokens at $4 instead of $0.20 per million adds 6.84 cents.",
        },
        {
          label: "No hits",
          values: [["Fresh / cached", "41,000 / 0"], ["Total", "17.60 fuel"]],
          finding: "All input costs 16.40 cents. Output costs the same 1.20 cents as before.",
        },
      ]}
      caption={<>The last two cases are calculations at the same rates. Neither includes a cache write. Try another model in the <a href="/tools/agent-cost-calculator">cost calculator</a>.</>}
    />
  );
}

export function QuotaExample() {
  return (
    <EvidenceSwitch
      id="fig-quota-forecast-states"
      topic="Six simulated minutes · 47% remaining"
      question="Will another job fit?"
      instructions="The example estimates 60.11 to 62.72 fuel left. Change the requested amount."
      options={[
        {
          label: "60 fuel",
          values: [["Fit", "Yes"], ["Margin at low end", "0.11 fuel"]],
          finding: "The request fits even at the lower estimate. A change in workload could erase that margin.",
        },
        {
          label: "61 fuel",
          values: [["Fit", "Unknown"], ["Shortfall at low end", "0.89 fuel"]],
          finding: "The request fits at the upper estimate and misses at the lower one. A single midpoint would hide that difference.",
        },
        {
          label: "64 fuel",
          values: [["Fit", "No"], ["Shortfall at high end", "1.28 fuel"]],
          finding: "Even the upper estimate falls short. You could split the job or wait for the reset.",
        },
      ]}
      caption="These three results come from the same weekly window in the sample. The provider makes the admission decision."
    />
  );
}
