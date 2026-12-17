# Gemini Live Duplex 1 bills open sessions even during silence

> Google also shipped Gemini Live 1 at token rates. Teams moving from Gemini 4 Live should check history seeding and inline media rules.

- Canonical URL: https://vapor.town/news/gemini-live-duplex-session-billing
- Published: 2026-12-16
- Discovery channels: Hacker News
- Reading time: 2 min

---

Google released Gemini Live 1 and Gemini Live Duplex 1 on December 16 on Free and Paid tiers. Duplex 1 streams simultaneous audio and video on v1beta, and paid sessions bill per second from connect to disconnect even during silence.

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · [Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md) · [Gemini Live 1 documentation](https://aistudio.google.com/docs/models/gemini-live-1.md)

## Gemini Live 1 and Gemini Live Duplex 1

| Detail | Gemini Live 1 | Gemini Live Duplex 1 |
| --- | --- | --- |
| Release stage | Stable, rolling out in Gemini app | v1beta only |
| API transport | Live Interactions and Bidi WebSocket | Live Interactions only |
| Languages | 70+ languages | Optimized for English |
| Paid billing | Per token, 95% cache discount | $0.09/min audio ($0.105 with video) plus thinking tokens |
| Session timeout | 1 hour disconnected | 60 seconds idle or detached |

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · [Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md) · [Gemini Live 1 documentation](https://aistudio.google.com/docs/models/gemini-live-1.md)

## Two meters and a WebSocket keepalive on Duplex 1

Gemini Live Duplex 1 (`gemini-live-duplex-1`) listens, watches 1 FPS video, and speaks on one timeline without turn pauses. Background reasoning and function calls bill separately at $1.50 per million input tokens, $7.50 output, and $0.075 implicitly cached input. Until Google ships its planned $0.02 per minute standby rate, open paid sessions bill at full session rates during silence.

WebRTC sessions ending with no conversation incur a 15-second minimum per interaction, while WebSocket sessions bill exact whole seconds. Over direct WebSockets, clients must stream zero-PCM silence chunks every 100 ms to 500 ms to avoid stalling or triggering the 60-second idle timeout.

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · [Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md)

## Upgrading production voice agents to Gemini Live 1

Gemini Live 1 (`gemini-live-1`) keeps Gemini 4 Live’s paid token rates across over 2,000 preset voices, including $3.00 per million audio input tokens and $12.00 audio output. Implicit caching adds a 95% discount on repeated input tokens. Apps on `BidiGenerateContent` WebSockets and partner integrations can upgrade by changing the model name.

Two migration catches apply: media must be sent inline rather than by File API URI, and `BidiGenerateContent` omits `setup.history_config` and model-turn history seeding. Teams needing that seeding can use create-time silent input on the Live Interactions API or stay on `gemini-4-live`, which has no announced shutdown date.

[Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · [Gemini Live 1 documentation](https://aistudio.google.com/docs/models/gemini-live-1.md)

## Limits

Live Interactions sessions require setting `store` to false on both models, disabling cross-session persistence. Google advises against using Duplex 1 in always-on apps because continuous capture can record bystanders, and says voice quality outside English may vary.

## Primary sources

- [Gemini Live 1 and Gemini Live Duplex 1](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1) · Google · 2026-12-16
- [Gemini Live Duplex 1 documentation](https://aistudio.google.com/docs/models/gemini-live-duplex-1.md) · Google AI Studio
- [Gemini Live 1 documentation](https://aistudio.google.com/docs/models/gemini-live-1.md) · Google AI Studio

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50925298) · Hacker News · 2026-12-16

---

Vapor News drafted this brief with Gemini 4 Neon. AI review by an independent Antigravity agent. Primary sources checked on 2026-12-17.
