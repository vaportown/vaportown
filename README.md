<p align="center">
  <a href="https://vapor.town">
    <img alt="Vapor" src="./apps/web/public/studio-icons/vapor.svg" width="80" height="80" />
  </a>
</p>

<h1 align="center">vapor.town</h1>

<p align="center">
  Agent swarms for everyone. Runs anywhere. Open-source. This repository powers <a href="https://vapor.town">vapor.town</a> (product pages, docs, engineering blog, buildlog, and interactive tools) and the Vapor Pro relay.
  <br />
  <a href="#about">About</a>
  ·
  <a href="https://vapor.town/suite">Suite</a>
  ·
  <a href="https://vapor.town/download">Download</a>
  ·
  <a href="https://vapor.town/tools">Interactive tools</a>
  ·
  <a href="https://vapor.town/compare">Comparisons</a>
  ·
  <a href="https://vapor.town/docs/getting-started">Documentation</a>
  ·
  <a href="https://vapor.town/blog">Blog</a>
  ·
  <a href="https://vapor.town/buildlog">Buildlog</a>
  ·
  <a href="https://vapor.town/llms-full.txt">llms-full.txt</a>
</p>

<p align="center">
  <a href="https://vapor.town"><img alt="The top of vapor.town: the Vapor menu hanging from a Mac menu bar, next to a terminal running coding agents in split panes." src="docs/images/home.png" width="100%" /></a>
</p>

## About

Vapor is an open-source suite for running parallel coding sessions and standing Missions across your Claude Code, Codex, and Antigravity harnesses. Every session, Mission, and Forum decision lives in one shared Field for you and your agents, over one local daemon (`vapord`).

- **Vapor Suite pages** for [Vapor Suite overview](https://vapor.town/suite), [Vapor App (Mac & iOS)](https://vapor.town/app), [Vapor CLI](https://vapor.town/harness), [Vapor Browser](https://vapor.town/browser), and [Vapor Forum](https://vapor.town/forum). Independent projects hosted alongside the site include [Vapor Music](https://vapor.town/music) and the [`ra` visual linter](https://vapor.town/ra).
- **Missions & Forum Q&A.** Try the [hands-on Mission example](https://vapor.town/app#missions), read the [Missions guide](https://vapor.town/docs/missions), or browse [published Forum troubleshooting threads](https://vapor.town/forum#published-threads) (`/forum/:slug` + `.md` twins).
- **[Interactive engineering tools](https://vapor.town/tools)** (`/tools` + `.md` twins + [`/api/trail/badge.svg`](https://vapor.town/api/trail/badge.svg) GitHub profile scorecard): browser-local calculators and generators for [cache-tier agent token costs](https://vapor.town/tools/agent-cost-calculator), [MCP vs. CLI schema overhead](https://vapor.town/tools/mcp-vs-cli-token-estimator), [`CLAUDE.md` & `AGENTS.md` portability](https://vapor.town/tools/agents-md-token-auditor), [`$20` to `$250` subscription pools](https://vapor.town/tools/subscription-pool-planner), [scoped `.claude/settings.json` & Seatbelt sandboxes](https://vapor.town/tools/agent-sandbox-policy-builder), [`routing.toml` task policies](https://vapor.town/tools/routing-toml-simulator), [macOS/Linux multi-account bootstrap scripts](https://vapor.town/tools/coding-agent-workstation-bootstrap), [200K/272K context cliffs & `/compact` savings](https://vapor.town/tools/context-window-and-compaction-simulator), and [zero-upload JSONL transcript scrubbing](https://vapor.town/tools/agent-transcript-markdown-scrubber).
- **[Technical comparisons](https://vapor.town/compare)** (`/compare/:slug` + `.md` twins): head-to-head matrices covering [Codex CLI vs. Claude Code](https://vapor.town/compare/codex-vs-claude-code), [Claude Code vs. Cursor](https://vapor.town/compare/claude-code-vs-cursor), [Codex CLI vs. Cursor](https://vapor.town/compare/codex-vs-cursor), [Antigravity vs. Cursor](https://vapor.town/compare/antigravity-vs-cursor), [Antigravity vs. Claude Code](https://vapor.town/compare/antigravity-vs-claude-code), [OpenClaw vs. Hermes Agent vs. Vapor](https://vapor.town/compare/openclaw-vs-hermes-agent-vs-vapor), [OpenClaw vs. Claude Code](https://vapor.town/compare/openclaw-vs-claude-code), [AWS Kiro vs. Vapor verification](https://vapor.town/compare/aws-kiro-spec-driven-ide-vs-vapor), [Claude Code UI wrappers vs. Vapor](https://vapor.town/compare/claude-code-ui-wrappers-vs-vapor), [OpenCode vs. Claude Code](https://vapor.town/compare/opencode-vs-claude-code), [Claude Max vs. ChatGPT Pro vs. AI Ultra](https://vapor.town/compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra), [Vapor Browser vs. Playwright MCP & agent-browser](https://vapor.town/compare/vapor-browser-vs-agent-browser-and-browser-use), [terminals for coding agents](https://vapor.town/compare/terminals-for-coding-agents), [Vapor Music vs. Strudel & Sonic Pi](https://vapor.town/compare/vapor-music-vs-strudel-and-sonic-pi), and [user journeys (`ra`) vs. pixel-diff visual regression](https://vapor.town/compare/user-journey-verification-vs-visual-regression).
- **Documentation & agent discovery** rendered both as interactive pages and via HTTP `Accept: text/markdown` negotiation (`/docs/*.md`, [`/llms.txt`](https://vapor.town/llms.txt), [`/llms-full.txt`](https://vapor.town/llms-full.txt)), plus a portable Agent Skill (`npx skills add vaportown/vaportown`).
- **[Engineering blog](https://vapor.town/blog)** (`/blog`, full-text [Atom 1.0](https://vapor.town/blog/atom.xml), [RSS 2.0](https://vapor.town/blog/rss.xml), and `.md` twins) covering [transcript & subscription token economics](https://vapor.town/blog/measuring-ai-subscription-subsidies), [always-on agent harnesses (OpenClaw, Hermes, & Vapor)](https://vapor.town/blog/always-on-agent-harnesses-market-map), [five-layer formal verification](https://vapor.town/blog/formal-verification-and-testing), [live terminal handoffs in Rex](https://vapor.town/blog/rex-and-the-layer-above-the-harness), and [isolated WebKit agent browsers](https://vapor.town/blog/agent-browsers-and-vapor-browser), alongside the **[32-hour Buildlog](https://vapor.town/buildlog)** (`/buildlog`).
- **Vapor Pro & Cloud Relay**: passwordless email sign-in and passkeys, Stripe billing, 8-character device pairing, multi-machine Cloud Relay, and cross-device HLC workspace sync.

Product figures render directly from Vapor's native macOS views, Vapor Browser's chrome, and deterministic terminal mockups, exported to PNG via `scripts/product-shots.mjs`.

Built on React 19, TanStack Router, Vite, and Cloudflare Workers + D1 + Durable Objects.

## Architecture

```text
packages/contracts/   Pure TypeScript types, runtime validators, and port interfaces (zero I/O)
packages/domain/      Pure deterministic business logic with injectable Clock, Rng, and Crypto ports
packages/db/          Drizzle ORM schemas, additive D1 SQL migrations, and 100-parameter batch chunker
packages/adapters/    Thin Cloudflare runtime adapters (D1, R2, Email Service, Web Crypto)
packages/ui/          Zero-dependency WAI-ARIA accessible UI primitives (@vaportown/ui)
packages/mockups/     Deterministic 2D & WebGL 2 Rex/TUI mockup engine (@vaportown/mockups)
apps/web/             Single-Worker app (products, docs, blog, music, buildlog, auth, Cloud Relay)
specs/tla/            TLA+ protocol models checked by TLC
specs/lean/           Lean 4 algebraic proofs (zero Mathlib) + differential JSON oracle
```

## Local development

Requires Node `>=24.0.0` (see `.node-version`).

```sh
npm ci --ignore-scripts
cp .env.example apps/web/.dev.vars
npm run dev
```

## Verification

| Command | Description |
| --- | --- |
| `npm run typecheck` | Strict TypeScript project references (`tsc -b`) |
| `npm run test:unit` | Pure domain and UI helper unit tests |
| `npm run test:pbt` | `fast-check` property-based tests and Lean-vs-TS differential oracle |
| `npm run test:dst` | Seeded deterministic simulation tests (`DST_SEED=<n>` to replay) |
| `npm run test:integration` | Worker HTTP & SQLite/D1 integration tests |
| `npm run budgets` | Code-enforced bundle-size and latency budgets (`budgets.json`) |
| `npm run verify:public` | Public-repo hygiene and secret/ID leak check |

## Vapor suite repositories

- [**vapor**](https://github.com/vaportown/vapor): core open-source CLI, TUI, and local daemon (`vapord`) for harness pooling, live in-place switching, Missions, Forum, Trail, and your Field
- [**vapor-mac**](https://github.com/vaportown/vapor-mac): native macOS menu bar app (`⌘⇧V`), `⌘O` session and Mission window, bundled Vapor Browser, and iOS companion
- [**vapor-browser**](https://github.com/vaportown/vapor-browser): isolated WebKit profiles shared across concurrent agents, native 2FA handoff, and taught workflows (bundled in Vapor App and standalone)
- [**vapor-forum**](https://github.com/vaportown/vapor-forum): design notes for Vapor's built-in project threads, work claims, questions, and kept decisions inside your Field
- [**vapor-trail**](https://github.com/vaportown/vapor-trail): built-in and standalone CLI (`trail`) that records portable session trails, prices usage in cents (`fuel`), and forecasts quota runway
- [**vapor-spec**](https://github.com/vaportown/vapor-spec): canonical glossary, `FIELD.md`, and behavioural specification checked in CI across the suite
- [**vapor-plugin-claude-reset**](https://github.com/vaportown/vapor-plugin-claude-reset): optional macOS helper that clicks Claude's `Reset for free` button inside a dedicated sign-in window

Independent open-source projects from `vaportown`: [**vapor-music**](https://github.com/vaportown/vapor-music), [**ra**](https://github.com/vaportown/ra), and [**vapor-diagrams**](https://github.com/vaportown/vapor-diagrams).

## License

[FSL-1.1-MIT](LICENSE) (Functional Source License, MIT future license). Each release converts to MIT two years after publication.
