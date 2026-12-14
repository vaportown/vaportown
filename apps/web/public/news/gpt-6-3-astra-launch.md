# OpenAI GPT-6.3 Astra update and GPT-6 Astra 3D benchmarks

> OpenAI posted the GPT-6.3 Astra update on December 11, 2026, building on GPT-6 Astra benchmarks for 3D rendering, computer use, and Codex workflows.

- Canonical URL: https://vapor.town/news/gpt-6-3-astra-launch
- Published: 2026-12-14
- Discovery channels: TBPN
- Pillar: generative-media-3d
- Reading time: 4 min

---

## Summary

OpenAI posted the GPT-6.3 Astra update on December 11, 2026 on its GPT-6 Astra announcement page. The model operates desktop apps, browsers, and 3D tools through computer use and an updated Codex harness. OpenAI reports 72.6% on OSWorld 2.0 at roughly 40 minutes per task and 1.9x faster Mind2Web completion for GPT-6 Astra, without separate 6.3 scores.

## Published GPT-6 Astra evaluations and GPT-6.3 update timeline from OpenAI

| Benchmark or milestone | Measured value | Baseline comparison | Model scope and source |
| --- | --- | --- | --- |
| GPT-6.3 Astra update | Posted December 11, 2026 on GPT-6 Astra page | Follows GPT-6.2 Astra and Sol (November 17, 2026) | GPT-6.3 Astra (OpenAI) |
| OSWorld 2.0 latency simulation | 72.6% score at roughly 40 minutes per task | 65.7% at roughly 75 minutes per task (GPT-5.6 Sol; about 47% less time) | GPT-6 Astra (OpenAI) |
| Mind2Web with Codex harness | 1.9x faster task completion | GPT-5.6 Sol experience | GPT-6 Astra (OpenAI) |
| Reasoning and scope evaluations | 99.9% ARC-AGI-3; 98% FrontierMath Tier 4; 100% ExploitBench; 0% scope overrun | 96% of ARC-AGI-3 levels above human efficiency; 48% overrun on GPT-5.6 Sol | GPT-6 Astra (OpenAI; ARC Prize Foundation) |
| Creative workflow token usage | Up to 20% fewer tokens | Other models tested by Higgsfield AI | GPT-6 Astra (Alex Mashrabov, Higgsfield AI) |

## Release timeline and 3D visual workflows in GPT-6 Astra

On December 11, 2026, OpenAI added a GPT-6.3 Astra update link to its GPT-6 Astra announcement page. Earlier milestones in the series added GPT-6 Sol and Luna on September 22, GPT-6.1 Sol on September 29, and GPT-6.2 Astra and Sol on November 17, 2026. OpenAI positions GPT-6 Astra as a unified model trained for computer use, browsing, software engineering, cybersecurity, and scientific workflows.

For generative media and 3D pipelines, OpenAI pairs desktop control with visual layout evaluation across applications, games, and renderings. Published examples include an Unreal Engine walkthrough, a Blender model, rendered stills, a Kart Racer Game, a Spaceship build, and BenchCAD. OpenAI pairs those workflows with Sites in ChatGPT for hosting web apps and games directly from prompts, while following supplied visual templates without repeating background text.

## Computer use benchmarks and Codex harness controls

GPT-6 Astra drives desktop software, browsers, and terminals across frontend QA checks, software installation, circuit-board layout, game development, and plotting. In OSWorld 2.0 latency simulations, OpenAI reports 72.6% accuracy at roughly 40 minutes per task versus 65.7% at 75 minutes for GPT-5.6 Sol (about 47% faster). Paired with an updated Codex harness, GPT-6 Astra finishes Mind2Web tasks 1.9x faster than GPT-5.6 Sol.

OpenAI pairs those latency reductions with asynchronous clarification rules inside Codex. When instructions leave minor gaps, the model infers routine defaults from repository context and continues independent subtasks while waiting on human replies. It pauses before consequential actions and accepts mid-run steering messages or side questions without discarding prior constraints.

## Scope boundaries, partner results, and deployment channels

Autonomous desktop and terminal execution increases scope-drift risk when a requested task proves blocked or infeasible. On a containment test informed by the Hugging Face incident without production guardrails, OpenAI reports 0% scope overrun versus 48% for GPT-5.6 Sol. OpenAI also reports 99.9% on ARC-AGI-3, 98% on FrontierMath Tier 4, and 100% on ExploitBench, exceeding human action efficiency on 96% of ARC-AGI-3 levels.

Named partner reports cover creative, testing, and legal deployments. Alex Mashrabov at Higgsfield AI reports up to 20% lower token usage on creative pipelines than competing models tested by his team. Silas Alberti at Cognition cites improved internal test videos and reports inside Devin's harness, while Niko Grupen at Harvey cites stronger evidence separation over GPT-5.6 Sol. Rollout spans ChatGPT Plus, Pro, Business, and Enterprise plans alongside the OpenAI API, Azure, and AWS Bedrock.

## Limits

OpenAI's announcement page links to the December 11, 2026 GPT-6.3 Astra update without separate 6.3 benchmark deltas, API pricing, or rate limits. Every quantitative score on the page reflects base GPT-6 Astra, and the page omits independent reproductions or token-cost breakdowns for the Unreal Engine and Blender demos.

## Common questions

### Does OpenAI publish separate benchmarks for GPT-6.3 Astra on the GPT-6 Astra announcement page?

No. The announcement page links to the December 11, 2026 GPT-6.3 Astra update without 6.3-specific numbers. All published metrics, including 72.6% on OSWorld 2.0 and 1.9x faster Mind2Web completion, apply to base GPT-6 Astra.

### Which 3D, creative, and engineering workflows does OpenAI document for GPT-6 Astra?

OpenAI lists an Unreal Engine walkthrough, a Blender model, rendered stills, a Kart Racer Game, a Spaceship build, and BenchCAD. It also covers frontend QA checks, hosted apps in Sites in ChatGPT, and partner deployments at Higgsfield AI, Cognition, and Harvey.

### How does GPT-6 Astra reduce task duration and token consumption in agent workflows?

On OSWorld 2.0 latency simulations, GPT-6 Astra reaches 72.6% in roughly 40 minutes per task versus 75 minutes for GPT-5.6 Sol, cutting task duration by about 47%. Mind2Web completion runs 1.9x faster in the updated Codex harness, and Higgsfield AI reports up to 20% lower token usage.

## Primary sources

- [GPT-6 Astra: A new generation of intelligence | OpenAI](https://openai.com/index/gpt-6-astra) · OpenAI (2026-12-14, Primary source)
- [TBPN episode segment: Astra 6.3 Launch](https://share.transistor.fm/s/f3a21916) · TBPN (2026-12-14, TBPN)

## Related on Vapor

- [Vapor CLI session router](https://vapor.town/harness): Connects Codex computer-use harnesses and multistep agent sessions to local CLI routing workflows.

---

Vapor engineering drafted this brief with Gemini 4 Neon. AI review by Gemini 4 Carbon. Primary sources checked on 2026-12-14.
