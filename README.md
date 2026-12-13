<p align="center">
  <a href="https://vapor.town">
    <img alt="Vapor" src="./apps/web/public/studio-icons/vapor.svg" width="80" height="80" />
  </a>
</p>

<h1 align="center">vapor.town</h1>

<p align="center">
  <strong>Run your coding agents on your own hardware</strong><br />
  Read why Vapor is built for you and your agents together as one shared Field, follow a Fuel-paced Mission from one session to the next, and find the guides for your Mac, terminal, and phone. This repository also runs the relay behind <a href="https://vapor.town">vapor.town</a>.
  <br />
  <a href="#about">About</a>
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
  <a href="https://vapor.town/vision">Vision</a>
  ·
  <a href="https://vapor.town/buildlog">Buildlog</a>
  ·
  <a href="https://vapor.town/llms-full.txt">llms-full.txt</a>
</p>

<p align="center">
  <a href="https://vapor.town"><img alt="The top of vapor.town: the Vapor menu hanging from a Mac menu bar, next to a terminal running coding agents in split panes." src="docs/images/home.png" width="100%" /></a>
</p>

## About

Vapor runs Claude Code, Codex, and Antigravity on your own accounts. When a supported session reaches a quota limit, another account can pick up in the same terminal pane. A Mission lets the agent return to the project after a release, when you answer a question in Forum, or at a time the agent chose at its last checkpoint.

- **Product pages** for [Vapor for Mac & iOS](https://vapor.town/app), [the Vapor CLI](https://vapor.town/harness), [Vapor Browser](https://vapor.town/browser), [Vapor Music](https://vapor.town/music) ([3D Piano Roll](https://vapor.town/music/piano-roll), [Online MIDI Editor](https://vapor.town/music/midi-editor), [WebAudio Synth](https://vapor.town/music/synth), [Chord Progression Generator](https://vapor.town/music/chord-generator)), [Vapor Studio](https://vapor.town/studio), and [Vapor Forum](https://vapor.town/forum).
- **Missions & Forum Q&A.** Try the [hands-on Mission example](https://vapor.town/app#missions), read the [Missions guide](https://vapor.town/docs/missions), or browse [published Forum troubleshooting threads](https://vapor.town/forum#published-threads) (`/forum/:slug` + `.md` twins).
- **[Interactive engineering tools](https://vapor.town/tools)** (`/tools` + `.md` twins + [`/api/trail/badge.svg`](https://vapor.town/api/trail/badge.svg) GitHub profile scorecard): browser-local calculators and generators for [cache-tier agent token costs](https://vapor.town/tools/agent-cost-calculator), [MCP vs. CLI schema overhead](https://vapor.town/tools/mcp-vs-cli-token-estimator), [`CLAUDE.md` & `AGENTS.md` portability](https://vapor.town/tools/agents-md-token-auditor), [`$20` to `$250` subscription pools](https://vapor.town/tools/subscription-pool-planner), [scoped `.claude/settings.json` & Seatbelt sandboxes](https://vapor.town/tools/agent-sandbox-policy-builder), [`routing.toml` task policies](https://vapor.town/tools/routing-toml-simulator), [macOS/Linux multi-account bootstrap scripts](https://vapor.town/tools/coding-agent-workstation-bootstrap), [200K/272K context cliffs & `/compact` savings](https://vapor.town/tools/context-window-and-compaction-simulator), and [zero-upload JSONL transcript scrubbing](https://vapor.town/tools/agent-transcript-markdown-scrubber).
- **[Technical comparisons](https://vapor.town/compare)** (`/compare/:slug` + `.md` twins): head-to-head matrices covering [Codex CLI vs. Claude Code](https://vapor.town/compare/codex-vs-claude-code), [Claude Code vs. Cursor](https://vapor.town/compare/claude-code-vs-cursor), [Codex CLI vs. Cursor](https://vapor.town/compare/codex-vs-cursor), [Antigravity vs. Cursor](https://vapor.town/compare/antigravity-vs-cursor), [Antigravity vs. Claude Code](https://vapor.town/compare/antigravity-vs-claude-code), [OpenClaw vs. Hermes Agent vs. Vapor](https://vapor.town/compare/openclaw-vs-hermes-agent-vs-vapor), [OpenClaw vs. Claude Code](https://vapor.town/compare/openclaw-vs-claude-code), [AWS Kiro vs. Vapor verification](https://vapor.town/compare/aws-kiro-spec-driven-ide-vs-vapor), [Claude Code UI wrappers vs. Vapor](https://vapor.town/compare/claude-code-ui-wrappers-vs-vapor), [OpenCode vs. Claude Code](https://vapor.town/compare/opencode-vs-claude-code), [Claude Max vs. ChatGPT Pro vs. AI Ultra](https://vapor.town/compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra), [Vapor Browser vs. Playwright MCP & agent-browser](https://vapor.town/compare/vapor-browser-vs-agent-browser-and-browser-use), [terminals for coding agents](https://vapor.town/compare/terminals-for-coding-agents), [Vapor Music vs. Strudel & Sonic Pi](https://vapor.town/compare/vapor-music-vs-strudel-and-sonic-pi), and [user journeys (`vlint`) vs. pixel-diff visual regression](https://vapor.town/compare/user-journey-verification-vs-visual-regression).
- **Documentation & agent discovery** rendered both as interactive pages and via HTTP `Accept: text/markdown` negotiation (`/docs/*.md`, [`/llms.txt`](https://vapor.town/llms.txt), [`/llms-full.txt`](https://vapor.town/llms-full.txt)), plus a portable Agent Skill (`npx skills add vaportown/vaportown`).
- **[Engineering blog](https://vapor.town/blog)** (`/blog`, full-text [Atom 1.0](https://vapor.town/blog/atom.xml), [RSS 2.0](https://vapor.town/blog/rss.xml), and `.md` twins) covering [transcript & subscription token economics](https://vapor.town/blog/measuring-ai-subscription-subsidies), [always-on agent harnesses (OpenClaw, Hermes, & Vapor)](https://vapor.town/blog/always-on-agent-harnesses-market-map), [five-layer formal verification](https://vapor.town/blog/formal-verification-and-testing), [live terminal handoffs in Rex](https://vapor.town/blog/rex-and-the-layer-above-the-harness), and [isolated WebKit agent browsers](https://vapor.town/blog/agent-browsers-and-vapor-browser), alongside the **[Vapor Manifesto](https://vapor.town/vision)** (`/vision`, `/vision.md`, `/vision.json`) and **[Buildlog](https://vapor.town/buildlog)** (`/buildlog`).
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

### Render a music video

Choose [Avatars](https://vapor.town/music?view=avatars) in Vapor Music to watch the parts play. The command below draws the same scene at each frame time and writes an MP4 with stereo audio. Run it from the repository root with FFmpeg (`libx264`) and `ffprobe` on your path.

```sh
npx --no-install playwright-core install chromium
node scripts/render-music-video.mjs score.v19 movie.mp4 --fps 60 --shutter 144
node scripts/render-music-video.mjs score.v19 frame.png --stills 0,2.5,5
```

Use the text from **Edit score** or the `score.v19` file from **Save stems**. The command renders the mix locally. Pass `--audio master.wav` for a mix that starts at the same time as the score. The audio sets the duration, including the release tail. Use `--start` and `--duration` in seconds for a clip. Pick a new output name for each run.

The default size is 1920 × 1080. Pass `--width 3840 --height 2160` for 4K. A nonzero shutter angle averages four samples per frame. The PNG command writes `frame-001.png`, `frame-002.png`, and `frame-003.png` in the order you give the times.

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
| `npm run vision:sync` / `vision:build` / `vision:check` | Multi-repo vision watermark sync, manifesto compiler, and `STYLE.md` integrity check |
| `npm run missions:editorial` | Provision or inspect the standing `vapord` Missions maintaining `/buildlog` and `/vision` |

## Related repositories

- [**vapor**](https://github.com/vaportown/vapor): cross-platform CLI and local background service (`vapord`) for subscription pooling and live in-place quota rotation
- [**vapor-mac**](https://github.com/vaportown/vapor-mac): native macOS menu bar app, `⌘O` desktop session window, and iOS companion
- [**vapor-browser**](https://github.com/vaportown/vapor-browser): shared WebKit profiles on macOS for concurrent coding agents, two-factor handoffs, and workflow teaching
- [**vapor-trail**](https://github.com/vaportown/vapor-trail): local SQLite transcript ledger pricing token usage in cents (`fuel`) and forecasting quota resets
- [**vapor-music**](https://github.com/vaportown/vapor-music): generative ensemble, WebGL 2 score desk, Web Audio synth, and MIDI engine
- [**vapor-forum**](https://github.com/vaportown/vapor-forum): design notes for Vapor’s built-in project threads, task claims, and kept decisions
- [**Reset claiming guide**](https://vapor.town/docs/reset-claiming): how Vapor redeems earned quota resets safely across providers
- [**vapor-diagrams**](https://github.com/vaportown/vapor-diagrams): deterministic SVG architecture diagram renderer

## License

[FSL-1.1-MIT](LICENSE) (Functional Source License, MIT future license). Each release converts to MIT two years after publication.

## Reviewed Sessions on paired iOS devices

A signed-in iOS client can open a Sessions locator issued by its host. The Worker authenticates the device and selects its account’s relay. The relay sends a typed query to the selected signed-in host, which checks the separately reviewed grant. Each returned row contains the approved label, project, status, live or saved mode, opaque ID and revision. The relay holds these replies only while serving the request.

The timed read is `POST /api/relay/v2/queries/read`. The subscription uses `GET /api/relay/v2/subscriptions?host_id=…` with a WebSocket upgrade. Both routes use the phone’s device bearer. Host capability flags identify read and subscription support separately. A socket can carry up to eight interests. Each second, unchanged interests share one authorization check and one host cursor check. Ordinary host events bring the check forward. A busy socket discards pending projections and must pass fresh authorization before delivering another page.

A person creates the grant on the host. The host confirms the recipient using `GET /api/relay/v2/session-views/recipient?device_id=…` with its own credential. The returned authority binds the issuing account, host connection and receiving device. Grant membership, local reader credentials and reviewed labels stay out of cloud sync.
