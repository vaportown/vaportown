# Claude Opus 5.6 blocks LLM pretraining research

> Claude apps switch those requests to Opus 5.5. In the API, even if you opt in to fallback, a request to resume a paused turn won’t switch models.

- Canonical URL: https://vapor.town/news/claude-opus-pretraining-api-fallback
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-20T00:33:19.488Z (Updated 2026-12-23T02:25:41.364Z)
- Discovery channels: Hacker News
- Reading time: 2 min

---

If Claude Opus 5.6 blocks a request about pretraining a large language model, Claude apps switch to Opus 5.5 and show a notice. In the API, you have to opt in to fallback. Even an HTTP 200 response can contain a refusal.

[Anthropic release](https://anthropic.com/claude-opus-5-6-and-sonnet-5-6) · [Anthropic report](https://anthropic.com/news/expanding-safeguards-ai-research) · [Refusal responses and Message Batches](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/reference/responses) · [Refusals when a paused turn resumes](https://platform.claude.com/docs/en/build-with-claude/resumption-refusals)

## Which requests the block covers

Anthropic says the block covers pretraining data, tokenizers, architectures, optimizers, and scaling at any model size. It can also catch unrelated work.

Sonnet 5.6 lacks this classifier. Anthropic says it trained both models to limit what they know about pretraining research.

[Anthropic release](https://anthropic.com/claude-opus-5-6-and-sonnet-5-6) · [Anthropic report](https://anthropic.com/news/expanding-safeguards-ai-research)

## How to tell which model answered

In the Messages API, enable the server-side fallback beta and set `fallbacks` to `"default"` to try the model Anthropic recommends. If the refusal category has no recommendation, the request stays refused.

Check `stop_reason` for `refusal`. For a response without streaming, the top-level `model` field identifies the model that answered. A `fallback_message` entry in `usage.iterations` shows that a fallback model ran.

If the model switches partway through a stream, read `to.model` in the last `fallback` block. The initial `message_start` still names the original model.

[Server-side fallback](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/server-side-fallback) · [Refusal responses and Message Batches](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/reference/responses) · [Which model answered](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/server-side-fallback/responses)

## What happens when you resume a turn

In the Resumable Messages beta, keep `model` and `fallbacks` the same when you resume. Whichever model paused continues the turn, even if it was the fallback model.

If Claude refuses when you resume after `max_tokens` or a server timeout, start the turn again. The resuming request can’t switch models. After `pause_turn`, you may be able to retry on a different model.

[Claude Platform Docs release](https://platform.claude.com/docs/en/release-notes/overview) · [Refusals when a paused turn resumes](https://platform.claude.com/docs/en/build-with-claude/resumption-refusals)

## Limits

The Message Batches API doesn’t accept `fallbacks`. With structured outputs or strict tool use, a Messages request can still end in a refusal without a second attempt.

## Primary sources

- [Claude Opus 5.6 and Sonnet 5.6](https://anthropic.com/claude-opus-5-6-and-sonnet-5-6) · Anthropic · 2026-12-21
- [Expanding our safeguards on AI research](https://anthropic.com/news/expanding-safeguards-ai-research) · Anthropic · 2026-12-18
- [Server-side fallback](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/server-side-fallback) · Claude Platform Docs
- [Refusal responses and Message Batches](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/reference/responses) · Claude Platform Docs
- [Which model answered](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/server-side-fallback/responses) · Claude Platform Docs
- [December 22 release of Resumable Messages in beta](https://platform.claude.com/docs/en/release-notes/overview) · Claude Platform Docs
- [Refusals when a paused turn resumes](https://platform.claude.com/docs/en/build-with-claude/resumption-refusals) · Claude Platform Docs

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50960304) · Hacker News · 2026-12-19

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-23.
