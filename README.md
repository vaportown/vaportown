<p align="center">
  <a href="https://vapor.town">
    <img alt="Vapor" src="./apps/web/public/studio-icons/vapor.svg" width="80" height="80" />
  </a>
</p>

<h1 align="center">vapor.town</h1>

<p align="center">
  <strong>Run your swarm.</strong><br />
  Start Claude Code, Codex, or Antigravity on a Mac or Linux host.<br />
  Vapor chooses an eligible subscription using the quota readings it has.
</p>

<p align="center">
  <a href="https://vapor.town/download">Download</a> ·
  <a href="https://vapor.town/docs/getting-started">Get started</a> ·
  <a href="https://vapor.town/tools">Tools</a> ·
  <a href="https://vapor.town/compare">Comparisons</a> ·
  <a href="https://vapor.town/blog">Blog</a> ·
  <a href="#local-development">Run the site</a>
</p>

## About

When Claude Code stops halfway through a review, can another subscription take over? Check the pool on the host running Vapor.

```sh
vapor harness status
```

A harness is one subscription configured on that host. Look for another ready harness. The [routing rules](https://vapor.town/docs/pool-and-rex) determine which ones can take over.

At a supported Claude Code, Codex, or Antigravity limit, Vapor can start a fresh session on an eligible subscription in the same terminal pane and working directory. The [handoff](https://vapor.town/docs/in-place-rotation) can include recent messages and terminal output. When Gemini runs out, Vapor can try one turn on [Claude Opus in the same Antigravity conversation](https://vapor.town/docs/quota-errors-and-limit-troubleshooting#one-turn-on-opus) first.

On macOS or Linux, open your project folder in a separate terminal and run `vapor opencode`. [OpenCode with Ollama or OpenRouter](https://vapor.town/docs/opencode-and-oh-my-opencode-setup-with-vapor) runs outside the subscription pool. Choose a local Ollama model or pay per request through OpenRouter. You review tool requests in OpenCode.

<p align="center">
  <a href="https://vapor.town"><img alt="Vapor’s Mac menu beside a terminal running coding agents in split panes" src="docs/images/home.png" width="100%" /></a>
</p>

## Try a review from start to finish

- **Choose where to run it.** Use [your terminal](https://vapor.town/harness) or [Vapor for Mac](https://vapor.town/app). For [Rex panes](https://vapor.town/docs/rex-task-dispatch), try your [`routing.toml` dispatch rules](https://vapor.town/tools/routing-toml-simulator) in the simulator.

- **Check what the agent saw.** Open the same page as a signed-in tester and a visitor in [Vapor Browser](https://vapor.town/browser). Choose between [a vlint journey and a screenshot comparison](https://vapor.town/compare/user-journey-verification-vs-visual-regression).

- **Return after a build.** Give an agent a [Mission](https://vapor.town/docs/missions) to revisit the project. [Answer a Mission question on iPhone](https://vapor.town/app#ios) with Vapor Pro and the iOS test build.

- **Review the result.** A second push can replace the revision that passed. See [which of ten Git forges let Vapor request the merge](https://vapor.town/blog/multi-forge-pr-shepherd-and-btw-messaging).

If a session stops, [identify the limit](https://vapor.town/docs/quota-errors-and-limit-troubleshooting) before [claiming a reset](https://vapor.town/docs/reset-claiming). See [published Forum troubleshooting threads](https://vapor.town/forum#published-threads) for individual cases.

## Explore the examples

- **What did the review cost?** [Price the calls](https://vapor.town/tools/agent-cost-calculator) with and without cached input. Compare the result with [weekly usage limits](https://vapor.town/blog/subscription-yield-measured-locally).

- **Which tool should own the session?** [Above the harness](https://vapor.town/blog/above-the-harness) follows a duplicate order through a retry. Choose a [specification tool](https://vapor.town/blog/spec-driven-development-tools) to describe the rule or a [tracing tool](https://vapor.town/blog/agent-tracing-tools) to investigate a failure.

- **Can you hear a change in the score?** Play [four piano notes](https://vapor.town/music/piano-roll) separately and together in [Vapor Music](https://vapor.town/music). See [how the notes fit in a link](https://vapor.town/blog/music-sequencer-in-a-url).

- **How did Vapor get here?** Read the [first ten days of prompts](https://vapor.town/prompts) or follow a day in the [buildlog](https://vapor.town/buildlog).

## Read the site from a terminal

Request a guide as Markdown. The first lines give its title, summary, and canonical address.

```sh
curl -fsS -H 'Accept: text/markdown' https://vapor.town/docs/getting-started | sed -n '1,12p'
```

Use the [direct address](https://vapor.town/docs/getting-started.md), [index](https://vapor.town/llms.txt), or [combined reference](https://vapor.town/llms-full.txt). Articles also ship in [Atom](https://vapor.town/blog/atom.xml) and [RSS](https://vapor.town/blog/rss.xml).

## Install an agent skill

This repository has two skills. Use [Vapor](skills/vapor/SKILL.md) to check which subscriptions can run a session. Use the [design vocabulary](skills/vapor-design-vocab/SKILL.md) to choose between a popover and a tooltip and test keyboard focus.

List the skills from your project with [Node.js 22.20 or later](https://github.com/vercel-labs/skills#install-a-skill).

```sh
npx skills add vaportown/vaportown --list
```

Look for `vapor` and `vapor-design-vocab`. Run one of the commands below and select your agent. The Vapor skill needs the [CLI](https://vapor.town/download) on the host where you run it.

```sh
npx skills add vaportown/vaportown --skill vapor --project
```

```sh
npx skills add vaportown/vaportown --skill vapor-design-vocab --project
```

[Compare the Vapor skills](https://vapor.town/docs/clawhub-and-agent-skills-browser-automation#choose-a-skill) and check the ClawHub publisher before installing.

### Ask your agent

```text
Choose one skill for this project from the table in
https://vapor.town/docs/clawhub-and-agent-skills-browser-automation.md
If my goal is unclear, ask me first. Check which skills my agent reads.
If it has the right instructions, show me where and stop.
Inspect the matching SKILL.md in the vaportown GitHub repository.
Install only that skill in this project. Preserve my edits.
Verify the installed file and tell me if a required command is missing.
```

## Local development

This repository serves vapor.town and runs Cloud Relay. Use the [pinned Node version](.node-version) from the repository root.

```sh
npm ci --ignore-scripts
test -f apps/web/.dev.vars || cp .env.example apps/web/.dev.vars
npm run dev
```

Open the local URL Vite prints. Visit the getting started guide, append `.md` to its address, and compare the two versions.

## Architecture

The [web app](apps/web/) uses React, TanStack Router, and Vite. A Cloudflare Worker serves pages and handles email sign-in, passkeys, Stripe billing, and device pairing.

| Directory | Responsibility |
| --- | --- |
| [Contracts](packages/contracts/) | TypeScript types, validators, and interfaces without I/O |
| [Domain](packages/domain/) | Decisions with an injected clock, random numbers, and cryptography |
| [Database](packages/db/) | Drizzle schemas, additive D1 migrations, and batches of up to 100 SQL parameters |
| [Adapters](packages/adapters/) | D1, R2, email, and Web Crypto |
| [UI](packages/ui/) | Shared controls and accessibility behavior |
| [Mockups](packages/mockups/) | Repeatable terminal and Rex scenes in 2D and WebGL 2 |

[Getting started](https://vapor.town/docs/getting-started) helps readers choose an app. [Product figures](scripts/product-shots.mjs) combine native Mac views and terminal mockups. The [TLA+ models](specs/tla/) cover protocols. [Lean proofs](specs/lean/) cover algebraic rules and provide results to compare with TypeScript.

## Reviewed Sessions on paired iOS devices

A paired phone needs a locator from the host and a grant for that device. The [request sequence](docs/engineering/relay.md#reviewed-sessions-on-paired-ios-devices) explains what the host checks and what the relay retains.

## Verification

Run the [checks for your change](docs/engineering/verification.md). For the full test suite and production build, run these commands.

```sh
npm run test:all
npm run build
npm run budgets
npm run verify:public
```

For copy changes, follow the [editorial guide](docs/editorial/guide.md), [Cumulus review](docs/engineering/content-review.md), and [browser checks](docs/engineering/journeys.md). Run `npm run content:verify` against the build.

## Related repositories

- [Vapor](https://github.com/vaportown/vapor) runs the CLI and local service. The [Vapor for Mac repository](https://github.com/vaportown/vapor-mac) contains the source for the menu bar app, desktop window, and iOS companion.

- [Vapor Browser](https://github.com/vaportown/vapor-browser) runs WebKit profiles for agents. [Vapor Trail](https://github.com/vaportown/vapor-trail) prices local calls and forecasts how much work fits before a reset.

- [Vapor Forum](https://github.com/vaportown/vapor-forum) documents built-in project threads, claims, and decisions.

- [Vapor Music](https://github.com/vaportown/vapor-music) supplies the score language, synthesizer, and MIDI engine. [Vapor Diagrams](https://github.com/vaportown/vapor-diagrams) renders architecture diagrams as SVG.

## License

Each release uses the [Functional Source License (FSL-1.1-MIT)](LICENSE). The MIT license takes effect for that release two years after publication.
