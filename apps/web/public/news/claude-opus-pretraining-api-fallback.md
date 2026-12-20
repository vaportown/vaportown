# The next Claude Opus will block LLM pretraining research

> The restriction applies even to small models. Claude apps will switch to an earlier model automatically, while API fallback requires opting in.

- Canonical URL: https://vapor.town/news/claude-opus-pretraining-api-fallback
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-20T00:33:19.488Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

Anthropic plans to block research on pretraining large language models in the next Claude Opus. Claude apps will automatically switch blocked requests to an earlier model. API developers must opt in to that fallback.

[Anthropic](https://anthropic.com/news/expanding-safeguards-ai-research)

## Which requests the policy covers

The policy covers pretraining data, tokenizers, model architectures, optimizers and scaling at every model size. Anthropic says users will see when a block applies.

Anthropic says most reinforcement learning and kernel work will fall outside the initial blocks. The policy also leaves out work on other types of models, such as fraud detectors.

[Anthropic](https://anthropic.com/news/expanding-safeguards-ai-research)

## How to tell which model answered

In the current Claude API, a refusal can arrive with HTTP 200. Check `stop_reason` for `refusal` before counting the request as answered.

In the server-side fallback beta, check the top-level `model` field to see which model answered a non-streaming request. The `usage.iterations` field records each attempt.

If the model switches midstream, `message_start` still names the original model. Read `to.model` in the `fallback` block to see which model continued.

[Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback)

## Limits

Anthropic says the blocks may also catch unrelated work. Its current Message Batches API doesn’t support the `fallbacks` parameter.

## Primary sources

- [Expanding our safeguards on AI research](https://anthropic.com/news/expanding-safeguards-ai-research) · Anthropic · 2026-12-18
- [Refusals and fallback](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback) · Claude Platform Docs

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50960304) · Hacker News · 2026-12-19

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-20.
