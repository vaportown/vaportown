# OpenAI reports 89.6% on a code migration test for GPT-6.3 Astra

> OpenAI’s release puts a price on each benchmark task and describes how one tester used the model to translate graphics code for Apple devices.

- Canonical URL: https://vapor.town/news/gpt-6-3-astra-launch
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-14T16:33:41.694Z (Updated 2026-12-15)
- Discovery channels: TBPN
- Reading time: 1 min

---

OpenAI reports that GPT-6.3 Astra scored 89.6% at $46.77 per task on Vals Code Migration v1.1. The benchmark tests whether a program still behaves the same after a model rewrites it in another language.

[OpenAI](https://openai.com/index/introducing-gpt-6-3-astra) · [OpenAI archive](https://openai.com/index/gpt-6-astra)

[OpenAI Developers on X](https://x.com/OpenAIDevs/status/2131467829304320247) · 2026-12-11\
For migrations that take hours, OpenAI suggests using persistent mode in Codex or the Responses API.

## OpenAI’s comparison on Vals Code Migration v1.1

| Model | Score | Cost per task |
| --- | --- | --- |
| GPT-6.3 Astra | 89.6% | $46.77 |
| Claude Opus 5.5 | 80.5% | $72.30 |
| Claude Fable 5.2 | 85.8% | $68.68 |
| Gemini 4 Neon | 75.8% | $18.09 |

[OpenAI](https://openai.com/index/introducing-gpt-6-3-astra)

## The shader translation example

OpenAI says an early tester used GPT-6.3 Astra to build a tool that translates shaders from DirectX and Vulkan to Metal, Apple’s graphics API. Shaders control visual effects such as reflections on water.

[OpenAI](https://openai.com/index/introducing-gpt-6-3-astra)

## What deadline can you set in the Responses API?

In the Responses API, persistent mode is in beta. The only supported deadline is `24h`. Astra can finish sooner, and you can renew the deadline for another 24 hours. Add the hosted `clock` tool and omit `reasoning.effort`.

[OpenAI API documentation](https://developers.openai.com/api/docs/guides/persistent-reasoning)

## Limits

OpenAI’s table covers programming tasks across languages. Its shader example gives no success rate for porting a particular game or cost for translating its shaders.

## Correction

An earlier version mixed results from the original GPT-6 Astra release with the GPT-6.3 Astra update linked on December 11, 2026. The table uses the GPT-6.3 Astra announcement.

## Primary sources

- [Introducing GPT-6.3 Astra](https://openai.com/index/introducing-gpt-6-3-astra) · OpenAI · 2026-12-11
- [GPT-6 Astra announcement and December update](https://openai.com/index/gpt-6-astra) · OpenAI archive · 2026-09-03
- [Persistent reasoning in the Responses API](https://developers.openai.com/api/docs/guides/persistent-reasoning) · OpenAI API documentation

## Discussion and episodes

- [TBPN at 1:21](https://share.transistor.fm/s/f3a21916#t=1m21s) · TBPN · 2026-12-11

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-15.
