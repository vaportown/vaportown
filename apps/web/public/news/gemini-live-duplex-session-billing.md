# Gemini Live Duplex 1 cuts the cost of silence on WebRTC

> Standby costs $0.02 per minute on the paid tier. You have to turn it on, and WebSocket sessions still pay the full rate.

- Canonical URL: https://vapor.town/news/gemini-live-duplex-session-billing
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-17T05:18:59.643Z (Updated 2026-12-22T04:24:54.296Z)
- Discovery channels: Hacker News
- Reading time: 2 min

---

Paid WebSocket sessions on Gemini Live Duplex 1 still cost full price during silence. On paid WebRTC sessions, you can turn on standby to pay $0.02 a minute after a quiet period. The active audio rate is $0.09 a minute.

[Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md)

## Gemini Live 1 and Gemini Live Duplex 1

| Detail | Gemini Live 1 | Gemini Live Duplex 1 |
| --- | --- | --- |
| Release stage | Stable, rolling out in Gemini app | v1beta only |
| API transport | Live Interactions and Bidi WebSocket | Live Interactions only |
| Languages | 70+ languages | Optimized for English |
| Paid billing | Per token, 95% off cached input | Active audio $0.09/min, with video $0.105/min. WebRTC standby $0.02/min. Thinking tokens cost extra. |
| Session timeout | 1 hour disconnected | 60 seconds idle or detached |

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · [Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md) · [Gemini Live 1 documentation](https://aistudio.google.com/docs/models/gemini-live-1.md)

## When the lower rate starts

Set `idle_timeout_seconds` under `generation_config.audio_config.standby_config` to a value from 5 to 60 seconds. After that much quiet, the session sends `media.standby`. Speech or input from your app wakes it and triggers `media.active`.

Without standby, 10 minutes of audio alone cost $0.90 on the paid tier, even in silence. Google bills background reasoning and tool calls separately. The free tier has no session fee.

End the session with `interaction.complete` or detach with `interaction.disconnect` to stop session charges. If a WebRTC session ends without a conversation, Google charges at least 15 seconds per `interaction.id`. WebSocket sessions have no minimum.

[Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md)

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

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-22.
