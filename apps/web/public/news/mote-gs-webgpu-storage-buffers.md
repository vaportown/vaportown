# mote.gs drops its shader-f16 check and uses fewer WebGPU buffers

> The developer measured shorter GPU frame times and lower memory use on an RTX 3080. The WebGPU demo still requires 64-bit atomics.

- Canonical URL: https://vapor.town/news/mote-gs-webgpu-storage-buffers
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-20T00:33:19.488Z (Updated 2026-12-23T02:25:41.364Z)
- Discovery channels: X feed
- Reading time: 2 min

---

The mote.gs planet demo no longer requires `shader-f16`. It also cut its storage buffer requirement from 13 to eight per shader stage. If either WebGPU check stopped you, try the demo again.

[How mote.gs renders terrain and which GPUs it supports](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/README.md) · [WebGPU features and limits at startup](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/src/gpu/device.ts) · [Interactive planet demo](https://mote.gs/) · [3merillon on GitHub report](https://github.com/3merillon/mote/blob/c0f0807ae263a54abff1e5b329e09b172d4ab2b6/docs/log.md) · [December 22 frame times and memory use](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/docs/performance-pass.md)

[3merillon on X](https://x.com/3merillon/status/2134029486584901721) · 2026-12-18\
In this earlier recording, the camera climbs from rocky ground until the planet’s curve comes into view, then descends toward a snowy ridge.

## What the GTX 1080 Ti test shows

A contributor ran the demo on a GTX 1080 Ti with Chrome 159 on Linux. That patch used 32-bit terrain samples on cards without `shader-f16`.

The maintainer then changed the code to pack two 16-bit terrain values into each 32-bit word on every card. The December 20 test log reports results on an RTX 3080. The maintainer hadn’t tried that version on a card without `shader-f16`.

[mote.gs on GitHub](https://github.com/3merillon/mote/pull/1) · [3merillon on GitHub report](https://github.com/3merillon/mote/blob/c0f0807ae263a54abff1e5b329e09b172d4ab2b6/docs/log.md) · [Packing two terrain values into one word](https://github.com/3merillon/mote/commit/c0f0807ae263a54abff1e5b329e09b172d4ab2b6)

## What changed on the RTX 3080

In the developer’s 20-second flights at 12 meters above the ground and 60 meters per second, median GPU time per frame fell from 15.1 to 6.9 milliseconds. The test compared the December 22 changes with commit `30d4bf3` in Chrome 159 at 2560 × 1440.

At that resolution, the developer reports the card held 4.33 GB of data, down from 5.13 GB. Those figures don’t establish how much memory another card needs.

[December 22 frame times and memory use](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/docs/performance-pass.md) · [Flight conditions and timing method](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/docs/log.md)

## What your graphics card still needs

The demo draws terrain with Gaussian splats generated on the GPU. It still requires four WebGPU features, including 64-bit atomics, and 25,600 bytes of shared memory per compute workgroup.

If you’re short on graphics memory, try the demo with `?room=1`. It requests less memory for terrain, though the demo already caps that allocation to fit your GPU’s buffer limits. The setting can’t add missing features.

[How mote.gs renders terrain and which GPUs it supports](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/README.md) · [WebGPU features and limits at startup](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/src/gpu/device.ts) · [Try the demo with less memory for terrain](https://mote.gs/?room=1) · [How the demo sizes terrain storage](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/src/main.ts)

## Limits

The project requires desktop Chrome or Edge 157 or newer and a compatible graphics card. Firefox, Safari, and phones can’t run the demo yet.

## Primary sources

- [How mote.gs renders terrain and which GPUs it supports](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/README.md) · 3merillon on GitHub
- [WebGPU features and limits at startup](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/src/gpu/device.ts) · 3merillon on GitHub
- [Interactive planet demo](https://mote.gs/) · mote.gs
- [Contributor’s GTX 1080 Ti test and original patch](https://github.com/3merillon/mote/pull/1) · mote.gs on GitHub · 2026-12-19
- [WebGPU buffer counts and hardware test log](https://github.com/3merillon/mote/blob/c0f0807ae263a54abff1e5b329e09b172d4ab2b6/docs/log.md) · 3merillon on GitHub
- [Packing two terrain values into one word](https://github.com/3merillon/mote/commit/c0f0807ae263a54abff1e5b329e09b172d4ab2b6) · 3merillon on GitHub · 2026-12-20
- [Try the demo with less memory for terrain](https://mote.gs/?room=1) · mote.gs
- [How the demo sizes terrain storage](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/src/main.ts) · 3merillon on GitHub
- [December 22 frame times and memory use](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/docs/performance-pass.md) · mote on GitHub
- [Flight conditions and timing method](https://github.com/3merillon/mote/blob/874911a89ce10bebf8ec249afe9793b22275d2b8/docs/log.md) · mote on GitHub

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-23.
