# Paid Gemini Live Duplex 1 sessions bill for silence

> Ten minutes of audio cost $0.90 on the paid tier. Ending or detaching the session stops the clock.

- Canonical URL: https://vapor.town/news/gemini-live-duplex-session-billing
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-17T05:18:59.643Z (Updated 2026-12-17T12:48:01.480Z)
- Discovery channels: Hacker News
- Reading time: 2 min

---

Google charges for every second a paid Gemini Live Duplex 1 session stays connected, even when nobody speaks. At $0.09 a minute, 10 minutes of audio alone cost $0.90 before any reasoning charges. The free tier has no session fee.

[Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md)

## Gemini Live 1 and Gemini Live Duplex 1

| Detail | Gemini Live 1 | Gemini Live Duplex 1 |
| --- | --- | --- |
| Release stage | Stable, rolling out in Gemini app | v1beta only |
| API transport | Live Interactions and Bidi WebSocket | Live Interactions only |
| Languages | 70+ languages | Optimized for English |
| Paid billing | Per token, 95% off cached input | $0.09/min audio ($0.105 with video) plus thinking tokens |
| Session timeout | 1 hour disconnected | 60 seconds idle or detached |

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · [Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md) · [Gemini Live 1 documentation](https://aistudio.google.com/docs/models/gemini-live-1.md)

## When the clock stops

Google released Gemini Live 1 and Gemini Live Duplex 1 on December 16. Duplex 1 can listen and speak at the same time. End the session with `interaction.complete` or detach with `interaction.disconnect` to stop session charges. Google lists a $0.02 per minute standby rate as a future option.

On WebRTC, Google charges for at least 15 seconds per `interaction.id` if the session ends without a conversation. WebSocket sessions use whole seconds with no minimum. To keep a direct WebSocket connection open, send silent audio every 100 to 500 milliseconds. The session clock keeps running.

On the paid tier, Google bills background reasoning and tool calls separately. A million text input tokens cost $1.50, or $0.075 for implicitly cached input. A million output tokens cost $7.50.

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · [Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md)

## Upgrading production voice agents to Gemini Live 1

Gemini Live 1 keeps Gemini 4 Live’s paid token rates, including $3 per million audio input tokens and $12 per million audio output tokens. Apps using `BidiGenerateContent` can change the model name if they already send media inline and need no model history.

Gemini Live 1 rejects File API links. Its `BidiGenerateContent` interface omits `setup.history_config` and cannot seed prior model turns. To supply earlier context, pass silent input when creating a Live Interactions session or stay on `gemini-4-live`. Google has announced no shutdown date for that model.

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · [Gemini Live 1 documentation](https://aistudio.google.com/docs/models/gemini-live-1.md)

## Limits

Both models require `store` to be false on Live Interactions, so history doesn’t persist across sessions. Google advises against always-on Duplex apps because they can capture bystanders. Voice quality may vary outside English.

## Primary sources

- [Gemini Live 1 and Gemini Live Duplex 1](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · Google · 2026-12-16
- [Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md) · Google AI Studio
- [Gemini Live 1 documentation](https://aistudio.google.com/docs/models/gemini-live-1.md) · Google AI Studio

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50925298) · Hacker News · 2026-12-16

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Antigravity agent. Primary sources checked on 2026-12-17.
