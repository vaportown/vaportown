# GPT-Live-1.2 bills for voice after video stops

> The OpenAI API adds $0.02 a minute while a caller shares video. Muting the microphone still leaves the voice session active.

- Canonical URL: https://vapor.town/news/gpt-live-1-2-api-video-pricing
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-19T00:35:15.403Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

Turning off video in a GPT-Live-1.2 API call stops only the video charge. OpenAI still bills $0.05 per active minute for voice, even with the microphone muted.

[How GPT-Live session charges work](https://developers.openai.com/api/docs/guides/voice-latency-cost?api=live) · [GPT-Live-1.2 model and rates](https://developers.openai.com/api/docs/models/gpt-live-1.2) · [OpenAI release](https://openai.com/index/introducing-gpt-live-1-2)

## What a two-minute call costs

OpenAI bills by the second. The $0.07 rate per active minute with video already includes $0.05 for voice.

Two active minutes with one minute of video cost $0.12 before charges for backend models and tools. With the default WebRTC settings, the 15 seconds billed at startup count toward those two minutes.

[How GPT-Live session charges work](https://developers.openai.com/api/docs/guides/voice-latency-cost?api=live) · [GPT-Live-1.2 model and rates](https://developers.openai.com/api/docs/models/gpt-live-1.2) · [API pricing for live sessions](https://developers.openai.com/api/docs/pricing)

## How to finish a call

Finish any pending work you need. Start listening for `session.closed` before you send `session.close`. Record the final `usage.seconds` once, then disconnect.

If the connection drops before that event arrives, mark the final usage as unconfirmed.

[How GPT-Live session charges work](https://developers.openai.com/api/docs/guides/voice-latency-cost?api=live) · [Managing GPT-Live sessions](https://developers.openai.com/api/docs/guides/live-conversations)

## How ChatGPT Voice differs

OpenAI says turning on video in ChatGPT Voice doesn’t use up the allowance any faster for Plus, Pro, or Business users.

[ChatGPT release notes](https://help.openai.com/en/articles/6825453-chatgpt-release-notes)

## Limits

Silence before the idle timeout still counts as active time. The standby rate of $0.02 per minute applies when inference pauses in a WebRTC session configured for standby.

## Primary sources

- [How GPT-Live session charges work](https://developers.openai.com/api/docs/guides/voice-latency-cost?api=live) · OpenAI
- [GPT-Live-1.2 model and rates](https://developers.openai.com/api/docs/models/gpt-live-1.2) · OpenAI
- [Introducing GPT-Live-1.2 with full-duplex video](https://openai.com/index/introducing-gpt-live-1-2) · OpenAI · 2026-12-18
- [API pricing for live sessions](https://developers.openai.com/api/docs/pricing) · OpenAI
- [Live 1.2 and video in ChatGPT Voice](https://help.openai.com/en/articles/6825453-chatgpt-release-notes) · ChatGPT release notes · 2026-12-18
- [Managing GPT-Live sessions](https://developers.openai.com/api/docs/guides/live-conversations) · OpenAI

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50953208) · Hacker News · 2026-12-18

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-19.
