# Claude 5.6 can return HTTP 200 when a schema check fails

> A failed response can still contain earlier tool calls. Check the stop reason before you run any of them, even if the batch result says it succeeded.

- Canonical URL: https://vapor.town/news/claude-5-6-structured-outputs-schema-enforcement-failed
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-23T02:25:41.364Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

Claude Opus 5.6 and Sonnet 5.6 can return HTTP 200 with `stop_reason` set to `schema_enforcement_failed`. Discard the entire response, including any earlier tool calls. Leave it out of the conversation history.

[Anthropic](https://claude.com/changelog/structured-outputs-v2) · [How to handle a schema failure](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/output-that-never-matches)

## When to run a tool

Structured Outputs v2 changes both JSON responses and strict tool calls. JSON can be incomplete or missing. A batch result can say `succeeded` even when the message failed the schema check.

On a stream, read the stop reason in `message_delta`. Wait for `message_stop` and a stop reason of `tool_use` before running client tools. Even a tool call whose block closed earlier can belong to a failed response.

[Anthropic](https://claude.com/changelog/structured-outputs-v2) · [How to handle a schema failure](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/output-that-never-matches) · [When a streamed tool call is safe to run](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use)

## What a retry can repeat

Server tools may already have run and can run again on a retry. Anthropic bills for the failed response. If you use message threads, start a new one without the failed response.

If the next attempt fails too, compare the prompt with the schema. For example, if the input lacks a required value, route it to a person instead of retrying it again.

[How to handle a schema failure](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/output-that-never-matches) · [Model selection and billing for structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/later-models)

## Limits

Amazon Bedrock returns HTTP 400 for this failure or ends the stream with an error. A streaming error may omit the reason.

## Related on Vapor

- [Check for a refusal in a successful Claude API response](https://vapor.town/news/claude-opus-pretraining-api-fallback): An HTTP 200 response can also contain a `refusal`. With structured outputs, the API can skip a fallback even if you enabled it.

## Primary sources

- [Structured Outputs v2 on Opus and Sonnet 5.6](https://claude.com/changelog/structured-outputs-v2) · Anthropic · 2026-12-21
- [How to handle a schema failure](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/output-that-never-matches) · Claude Platform Docs
- [When a streamed tool call is safe to run](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use) · Claude Platform Docs
- [Model selection and billing for structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/later-models) · Claude Platform Docs

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=51000342) · Hacker News · 2026-12-22

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-23.
