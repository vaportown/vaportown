# Why token usage on OpenRouter grew faster than spending

> OpenRouter’s average cost per million paid tokens fell from $0.88 to $0.14. You can check the charge for each API call and, when available, how much input came from cache.

- Canonical URL: https://vapor.town/news/openrouter-token-usage-and-cost-2026
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-16T01:24:58.397Z (Updated 2026-12-17T12:48:01.480Z)
- Discovery channels: TBPN
- Reading time: 1 min

---

OpenRouter customers used 52 times as many paid tokens in the week of November 23 as in the week of January 5, 2026. They spent 8.4 times as much. Across the service, the average price per million paid tokens fell 84%, from $0.88 to $0.14.

[State of AI 2026, figures V.1 and V.11](https://openrouter.ai/state-of-ai/2026) · [Weekly prices, spending, and cache use in the chart data (JSON)](https://openrouter.ai/state-of-ai-2026.json)

## Why repeated instructions can cost less

A coding agent may send the same project instructions with every request. Each small piece of text counts as a token. When the provider saves its work on a repeated passage, it can charge less for those cached tokens even though they still count toward usage.

OpenRouter’s breakdown of the price drop ends two weeks earlier, on November 9. Between January 5 and November 9, the share of paid input tokens served from cache rose from 28% to 85%. Caching and a shift to cheaper open-weight models accounted for most of the decline over that period.

[Weekly prices, spending, and cache use in the chart data (JSON)](https://openrouter.ai/state-of-ai-2026.json) · [Stripe](https://stripe.com/blog/analyzing-quadrillions-of-tokens-processed-on-openrouter-2026)

## How to check the cost of a request

For a standard OpenRouter Chat Completions request, `usage.cost` gives the charge in credits. In `usage`, open `prompt_tokens_details` and look for `cached_tokens`. If it’s there, compare it with `usage.prompt_tokens` to see how much of the input came from cache. Add the charges for all the calls it took to finish the task.

[OpenRouter API documentation](https://openrouter.ai/docs/cookbook/administration/usage-accounting)

## Limits

OpenRouter published its report on December 8. The averages combine models and providers. The spending comparison excludes free models, requests using customers’ own provider keys, resellers, and internal accounts.

## Related on Vapor

- [Estimate the cost of a coding session](https://vapor.town/tools/agent-cost-calculator): Hold the token counts fixed and change the share read from cache. The calculator uses reference model prices. Check your OpenRouter bill for the actual charge.

## Primary sources

- [State of AI 2026, figures V.1 and V.11](https://openrouter.ai/state-of-ai/2026) · OpenRouter · 2026-12-08
- [Weekly prices, spending, and cache use in the chart data (JSON)](https://openrouter.ai/state-of-ai-2026.json) · OpenRouter
- [What changed the average price of a token](https://stripe.com/blog/analyzing-quadrillions-of-tokens-processed-on-openrouter-2026) · Stripe · 2026-12-08
- [Token counts and charges in a Chat Completions response](https://openrouter.ai/docs/cookbook/administration/usage-accounting) · OpenRouter API documentation

## Discussion and episodes

- [TBPN discussion of OpenRouter spending at 1:40:02](https://share.transistor.fm/s/934f5b5f#t=1h40m2s) · TBPN · 2026-12-15

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-17.
