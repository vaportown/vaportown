# Gemini Decision 2 weighs the gap between ratings

> Google’s API can now return a probability below 1% for a yes or no question.

- Canonical URL: https://vapor.town/news/gemini-decision-2-confidence-thresholds
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-16T02:29:52.786Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

If your app flags uncertain ratings for human review, retest the cutoff. Gemini Decision 2 now considers how close the likely ratings are when it reports confidence.

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-decision-2) · [Google AI Studio](https://aistudio.google.com/docs/decisions-api.md)

## What happens in a tie

Google released Gemini Decision 2 through the Decisions API in Google AI Studio on December 15. Its migration guide compares two predictions on a scale from 0 to 5.

One splits the probability evenly between 2 and 3. The other splits it evenly between 0 and 5. Gemini Decision 1 reported 0.5 confidence in both cases because it used the highest probability for any one rating. Decision 2 gives the first prediction higher confidence.

If you still need the old measure for a `score` answer, take the largest value in `probabilities`. Google recommends testing each question type on labeled examples from your own traffic before choosing a cutoff.

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-decision-2) · [Google AI Studio](https://aistudio.google.com/docs/decisions-api.md)

## When a parser rejects a valid answer

For a yes or no question, `noul` gives the probability of yes. Decision 1 kept that value between 0.01 and 0.99. Decision 2 allows the full range from 0 to 1. A check for the old bounds would reject valid results such as 0.004 or 0.997.

[Google AI Studio](https://aistudio.google.com/docs/decisions-api.md) · [Google Cloud](https://docs.cloud.google.com/gemini/platform/models/capabilities/decisions)

## Limits

For multiple-choice questions, `confidence` still means the probability of the winning option.

## Primary sources

- [Gemini Decision 2 release](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-decision-2) · Google · 2026-12-15
- [Decisions API calibration and migration guide](https://aistudio.google.com/docs/decisions-api.md) · Google AI Studio
- [Decisions API answer types](https://docs.cloud.google.com/gemini/platform/models/capabilities/decisions) · Google Cloud

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50911482) · Hacker News · 2026-12-15

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-15.
