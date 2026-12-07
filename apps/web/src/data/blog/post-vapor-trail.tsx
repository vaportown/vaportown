import { CodeBlock } from "../../components/CodeBlock";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
  TufteScrollTable,
} from "../../components/blog/TuftePrimitives";
import {
  AgentTranscriptMarketMapFigure,
  QuotaForecastStatesFigure,
  TokenToFuelPrismFigure,
} from "../../components/blog/TrailFigures";
import type { BlogPostDocument, BlogPostMeta } from "./types";

const CODE_SYNC_COMMANDS = `trail sync
trail status
trail list --limit 5`;

const CODE_STATUS_OUTPUT = `Vapor Trail  ·  since 2026-11-29
184 exchanges in 19 sessions · 11.4 hours covered by exchange spans
3,420.50 fuel · 612/612 metered calls priced · 548 bound to a payer
1,290 tool calls · 1,284 timed · 9 reported failures
  anthropic / claude-opus-5-5: 2,180.00 fuel (340/340 priced)
  openai / gpt-6.2-sol: 1,240.50 fuel (272/272 priced)`;

const CODE_PRICING_PY = `# trail/pricing.py (vaportown/vapor-trail@v0.1.3, long-TTL overrides shortened)
BASIS = "models.dev/2026-12-06/standard-text-v1"
SCALE = 1_000_000  # 1 fuel = $0.01 USD = 1,000_000 microfuel

def price_call(row):
    """Return integer microfuel for one request, or None for incomplete evidence."""
    data = dict(row)
    provider, model = data.get("provider"), data.get("model")
    if provider == "google" and model in ("gemini-4-neon-medium", "gemini-4-carbon-medium"):
        model = model.removesuffix("-medium")
    base = catalog().get(provider, {}).get(model)
    if not base:
        return None
    counts = {}
    for key in ("input", "cache_read", "cache_write", "output"):
        n = data.get(key)
        if not isinstance(n, int) or n < 0:
            return None
        counts[key] = n
    rates = dict(base)
    context = sum(counts[key] for key in ("input", "cache_read", "cache_write"))
    for tier in sorted(base.get("tiers", []), key=lambda t: t["tier"].get("size", 0)):
        threshold = tier["tier"]
        if threshold.get("type") == "context" and context > threshold["size"]:
            if data.get("method") == "total_delta":
                return None  # cumulative multi-call delta cannot prove per-call size
            rates.update(tier)
    cost = sum(n * Decimal(rates.get(key, 0)) for key, n in counts.items())
    return int((100 * cost).to_integral_value(rounding=ROUND_HALF_UP))`;

const CODE_TASK_AND_FORECAST = `# Group turns into a named task and compare monthly API output against your plan fee
trail task auth-refactor --kind feature --budget 400 --exchange EXCHANGE_ID
trail task auth-refactor --outcome accepted --evidence https://github.com/org/repo/pull/42
trail estimate --kind feature --budget 400
trail fuel --account work-claude --month 2026-12 --fee 200

# Record a verified quota observation and test whether a 100-fuel ($1.00) task fits
trail meter --account work-codex --provider openai --bucket weekly --used 74 --at 1796560000 --reset 1796740000 --plan pro
trail plan --account work-codex --provider openai --sku 'ChatGPT Pro 200' --at 1796560000
trail forecast --account work-codex --model gpt-6.2-sol --fuel 100 --as-of 1796560060`;

const CODE_QUICKSTART = `gh release download v0.1.3 --repo vaportown/vapor-trail --pattern vapor-trail.pyz
gh release verify-asset v0.1.3 vapor-trail.pyz --repo vaportown/vapor-trail
python3 -I vapor-trail.pyz sync
python3 -I vapor-trail.pyz status
python3 -I vapor-trail.pyz sync --claude ~/.claude/projects --account work-claude
python3 -I vapor-trail.pyz fuel --account work-claude --month 2026-12 --fee 200`;

interface MarketMapRow {
  readonly category: string;
  readonly tools: string;
  readonly storage: string;
  readonly economics: string;
  readonly beatsTrail: string;
}

const MARKET_MAP_ROWS: readonly MarketMapRow[] = [
  {
    category: "1. Shell & session sync",
    tools: "Atuin Threads (MIT)",
    storage: "Local SQLite + optional E2EE cloud sync",
    economics: "Turn & command history; no cache pricing",
    beatsTrail:
      "Resuming or forking agent sessions across hosts, unified shell history, and MCP search",
  },
  {
    category: "2. Trajectory schemas",
    tools: "Letta Trajectory (Apache-2.0)",
    storage: "Normalized trajectory-v1 JSON records",
    economics: "Strips billing noise for LLM consumption",
    beatsTrail:
      "12+ harness adapters for agent memory reflection, evaluations, and offline fine-tuning",
  },
  {
    category: "3. Git & repo provenance",
    tools: "Entire, SpecStory",
    storage: "Git shadow refs or .specstory/history/*.md",
    economics: "Commit-to-prompt provenance; no USD pricing",
    beatsTrail:
      "Linking Git commits to prompts, rewinding working trees, and reviewing transcripts in PRs",
  },
  {
    category: "4. HTML publishers",
    tools: "claude-code-transcripts",
    storage: "Static multi-page HTML & GitHub Gists",
    economics: "Human reading view; no multi-CLI ledger",
    beatsTrail:
      "Publishing readable, linkable HTML session transcripts or GitHub Gists in one command",
  },
  {
    category: "5. Cost CLIs & menu bars",
    tools: "ccusage, CodexBar",
    storage: "On-demand local JSONL / meter reads",
    economics: "USD tables (ccusage) or live % bars (CodexBar)",
    beatsTrail:
      "Zero-sync npx cost tables across 6+ CLIs (ccusage) and Cursor/Copilot menu meters (CodexBar)",
  },
  {
    category: "6. OTLP & cloud tracing",
    tools: "Langfuse, Helicone, OpenLIT",
    storage: "OTel collector or cloud trace database",
    economics: "Live OTLP cost counters & gateway invoices",
    beatsTrail:
      "Centralized org-wide dashboards, API gateway routing, and security trace alerts",
  },
  {
    category: "Target architecture",
    tools: "Vapor Trail v0.1.3 (MIT)",
    storage: "Owner-only local SQLite (0 B prompt text)",
    economics: "4-tier cents (fuel) + P10 to P90 runway",
    beatsTrail: "Baseline",
  },
];

interface SemiAnalysisTableRow {
  readonly plan: string;
  readonly model: string;
  readonly monthlyUsd: string;
  readonly fuelEquiv: string;
  readonly multiple: string;
  readonly note: string;
}

const SEMIANALYSIS_TABLE_ROWS: readonly SemiAnalysisTableRow[] = [
  {
    plan: "Claude Ultra",
    model: "claude-opus-5-5",
    monthlyUsd: "$11,726",
    fuelEquiv: "1,172,600 fuel",
    multiple: "58.63x",
    note: "Full 5h and weekly utilization",
  },
  {
    plan: "Claude Ultra",
    model: "claude-fable-5-2",
    monthlyUsd: "$2,460",
    fuelEquiv: "246,000 fuel",
    multiple: "12.30x",
    note: "Separate 0.50 weekly share cap",
  },
  {
    plan: "Google AI Ultra 20x",
    model: "gemini-4-neon",
    monthlyUsd: "$10,436",
    fuelEquiv: "1,043,600 fuel",
    multiple: "52.18x",
    note: "Full-utilization Neon ceiling",
  },
  {
    plan: "Google AI Ultra 20x",
    model: "gemini-4-carbon",
    monthlyUsd: "$3,477",
    fuelEquiv: "347,700 fuel",
    multiple: "17.39x",
    note: "3.0x lower dollar ceiling than Neon",
  },
  {
    plan: "ChatGPT Pro 200",
    model: "gpt-6.2-sol",
    monthlyUsd: "$4,484",
    fuelEquiv: "448,400 fuel",
    multiple: "22.42x",
    note: "Cut ~25% from $5,980 on Nov 26",
  },
  {
    plan: "ChatGPT Pro 200",
    model: "gpt-6.2-astra",
    monthlyUsd: "$3,538",
    fuelEquiv: "353,800 fuel",
    multiple: "17.69x",
    note: "Higher rate exhausts weekly bar faster",
  },
];

export const VAPOR_TRAIL_MARKDOWN_BODY = `Thursday afternoon arrives, and your active coding agent stops on a \`100% weekly limit\` banner. On disk, \`~/.claude/projects\`, \`~/.codex/sessions\`, and \`~/.gemini/antigravity-cli\` hold gigabytes of raw JSONL logs totaling hundreds of millions of tokens. Multiplied by fresh API list prices, that folder looks like a four-thousand-dollar bill.

Both numbers mislead in opposite directions. Roughly \`95%\` to \`99%\` of input tokens in coding loops are cached prefix reads billed at \`2.5%\` to \`10%\` of fresh input. Those logs also repeat streaming snapshots and copy parent histories into subagent files. Meanwhile, flat-rate \`$200\` plans hide dollar capacity behind a \`0\` to \`100%\` bar that vendors re-meter without UI changes.

Across 2026, an active open-source ecosystem grew around those local session folders. Tools such as **Atuin Threads**, **Letta's \`@letta-ai/trajectory\`**, **Entire**, **SpecStory**, **\`claude-code-transcripts\`**, **\`ccusage\`**, and **CodexBar** each serve a distinct job. They span cross-machine session resumption, memory formation, Git provenance, and daily cost tables.

We built [Vapor Trail](https://github.com/vaportown/vapor-trail) (\`vaportown/vapor-trail\`, MIT) for the missing operational slice: a zero-dependency Python 3.9+ ledger (\`trail\`). By default, Trail indexes Claude Code, Codex, and Antigravity logs into local SQLite with **zero prompt bytes stored on disk**. It prices four cache classes in cents (\`1 fuel = $0.01\`) and calibrates quota bars into remaining hours inside [Vapor](https://github.com/vaportown/vapor) and [Vapor.app](https://github.com/vaportown/vapor-mac).

> **Why this matters if you ship with AI:** Raw token totals and percentage bars hide agent spend and remaining capacity.
> - **Six categories:** Know when to pick Atuin Threads, Letta Trajectory, Entire, \`ccusage\`, or Vapor Trail.
> - **12.7x cache spread:** One \`110k\`-token coding step costs \`$0.11\` warm versus \`$1.40\` seeding cache.
> - **Zero-text runway:** Price local sessions in cents and forecast hours left with \`0\` prompt bytes stored.

## Why raw token counters and percentage bars mislead

Summing \`input_tokens + output_tokens\` across local agent folders fails before any rate card enters the picture. Anthropic, OpenAI, and Google do not define \`input_tokens\` with the same algebra.

OpenAI's Codex CLI logs report **inclusive** \`input_tokens\` that already contain \`cached_input_tokens\`, alongside **inclusive** \`output_tokens\` containing \`reasoning_output_tokens\`. Anthropic's Claude Code logs report **disjoint** \`input_tokens\` covering uncached fresh input alone, with \`cache_read_input_tokens\` and \`cache_creation_input_tokens\` in separate fields. Adding OpenAI's \`input_tokens\` and \`cached_input_tokens\` double-counts every cache hit; ignoring Anthropic's \`cache_read_input_tokens\` drops up to \`99%\` of the context window.

> **Note (Prompt cache economics):** Providers bill cached prefix reads at 2.5% to 10% of fresh input rates while charging a write premium to seed the cache. Anthropic splits cache writes into 5-minute (1.25x fresh input) and 1-hour (2.0x fresh input) time-to-live tiers.

Once every request is normalized into four disjoint buckets (\`input\`, \`cache_read\`, \`cache_write\`, and \`output\`), cache state dominates coding cost. In web chat, most input tokens are fresh. In multi-turn coding sessions over one repository, \`95%\` to \`99%\` of input tokens re-read the cached conversation prefix and tool definitions.

Because cache reads cost \`2.5%\` to \`10%\` of fresh input while output tokens cost \`5x\` fresh input, identical token totals carry very different bills. Using Anomaly's open-source [\`models.dev\`](https://models.dev) catalog (\`models.dev/2026-12-06/standard-text-v1\`), one \`110,000\`-token turn (\`100k\` in plus \`10k\` out) costs **\`$0.11\` (\`11 fuel\`)** warm on \`gpt-6.2-sol\` and **\`$0.22\` (\`22 fuel\`)** warm on \`claude-opus-5-5\`. Cold uncached input raises \`claude-opus-5-5\` to **\`$0.60\` (\`60 fuel\`)**, and seeding a 5-minute cache on \`claude-fable-5-2\` or \`gpt-6.2-astra\` reaches **\`$1.40\` (\`140 fuel\`)**.

Vendor percentage bars obscure the subscription side of the equation as well. On December 3, 2026, semiconductor and AI research firm [SemiAnalysis](https://x.com/SemiAnalysis_/status/2128294227326926985) measured full-utilization monthly API ceilings across \`$200\` individual plans:

| Subscription tier ($200/mo) | Model | Monthly API ceiling | Fuel equivalent | Fee multiple | Constraint note |
| --- | --- | ---: | ---: | ---: | --- |
| \`Claude Ultra\` | \`claude-opus-5-5\` | \`$11,726\` | \`1,172,600 fuel\` | \`58.63x\` | Full 5h and weekly utilization |
| \`Claude Ultra\` | \`claude-fable-5-2\` | \`$2,460\` | \`246,000 fuel\` | \`12.30x\` | Separate \`0.50\` weekly share cap |
| \`Google AI Ultra 20x\` | \`gemini-4-neon\` | \`$10,436\` | \`1,043,600 fuel\` | \`52.18x\` | Full-utilization Neon ceiling |
| \`Google AI Ultra 20x\` | \`gemini-4-carbon\` | \`$3,477\` | \`347,700 fuel\` | \`17.39x\` | 3.0x lower dollar ceiling than Neon |
| \`ChatGPT Pro 200\` | \`gpt-6.2-sol\` | \`$4,484\` | \`448,400 fuel\` | \`22.42x\` | Cut ~25% from \`$5,980\` on Nov 26 |
| \`ChatGPT Pro 200\` | \`gpt-6.2-astra\` | \`$3,538\` | \`353,800 fuel\` | \`17.69x\` | Higher rate exhausts weekly bar faster |

Depending on model choice, one \`$200\` subscription delivered \`$2,460\` (\`12.30x\`) to \`$11,726\` (\`58.63x\`) in API list value. On November 26, 2026, OpenAI cut \`ChatGPT Pro 200\` capacity on \`gpt-6.2-sol\` from \`$5,980\` to \`$4,484\`. In December, it merged web, mobile, and Codex CLI limits behind the same \`0\` to \`100%\` bar. Without local dollar accounting, you cannot tell whether your workflow burned more tokens or the bar shrank underneath you.

## Six coding agent transcript and usage architectures

Local agent logs mix **conversational context** (prompts, reasoning, diffs, and commands) with **economic telemetry** (cache receipts, tool timings, and quota readings). Across 2026, tools parsing coding-agent transcripts split into six architectural categories along two axes: **where prompt text lives** versus **how deeply token costs and quotas are modeled**.

| Category | Representative tools | Storage & privacy | Economic & quota model | Where it beats Vapor Trail |
| --- | --- | --- | --- | --- |
| 1. Shell & session sync | \`Atuin Threads\` (MIT) | Local SQLite + optional E2EE cloud sync | Turn & command history; no cache pricing | Resuming or forking agent sessions across hosts, unified shell history, and MCP search |
| 2. Trajectory schemas | \`Letta Trajectory\` (Apache-2.0) | Normalized \`trajectory-v1\` JSON records | Strips billing noise for LLM consumption | 12+ harness adapters for agent memory reflection, evaluations, and offline fine-tuning |
| 3. Git & repo provenance | \`Entire\`, \`SpecStory\` | Git shadow refs or \`.specstory/history/*.md\` | Commit-to-prompt provenance; no USD pricing | Linking Git commits to prompts, rewinding working trees, and reviewing transcripts in PRs |
| 4. HTML publishers | \`claude-code-transcripts\` | Static multi-page HTML & GitHub Gists | Human reading view; no multi-CLI ledger | Publishing readable, linkable HTML session transcripts or GitHub Gists in one command |
| 5. Cost CLIs & menu bars | \`ccusage\`, \`CodexBar\` | On-demand local JSONL / meter reads | USD tables (\`ccusage\`) or live % bars (\`CodexBar\`) | Zero-sync \`npx\` cost tables across 6+ CLIs (\`ccusage\`) and Cursor/Copilot menu meters (\`CodexBar\`) |
| 6. OTLP & cloud tracing | \`Langfuse\`, \`Helicone\`, \`OpenLIT\` | OTel collector or cloud trace database | Live OTLP cost counters & gateway invoices | Centralized org-wide dashboards, API gateway routing, and security trace alerts |
| Target architecture | \`Vapor Trail\` \`v0.1.3\` (MIT) | Owner-only local SQLite (0 B prompt text) | 4-tier cents (\`fuel\`) + P10 to P90 runway | Baseline |

### 1. Portable shell and session sync (Atuin Threads)

[Atuin](https://github.com/atuinsh/atuin) (\`atuinsh/atuin\`, MIT) replaced flat \`.zsh_history\` files with a local SQLite database recording exit codes, durations, directories, and hostnames, plus optional end-to-end encrypted sync. **Atuin Threads** extends that history model to conversational coding agents across Claude Code, Codex, and OpenCode.

> **Note (E2EE session portability):** End-to-end encryption encrypts shell commands and agent threads on your machine before upload. \`atuin resume\` decrypts that state on a second workstation so you can continue or fork an agent conversation across hosts or harnesses.

Atuin's strength is **continuity and recall**. You can start an investigation on a laptop, run \`atuin resume\` on a Linux server, or fork a thread into another harness. Its built-in MCP server also lets active agents query past shell commands and threads. Because resumption requires storing full prompt and tool text, Atuin optimizes for portable context rather than zero-text storage or quota runway.

### 2. Cross-harness trajectory normalizers (Letta Trajectory)

Every coding runtime invents its own log format: Claude Code nests message blocks, Codex logs rollout transitions, and IDE agents write SQLite or JSON arrays. Letta AI's [\`@letta-ai/trajectory\`](https://github.com/letta-ai/trajectory) (published on PyPI as \`agent-trajectory\`, Apache-2.0) solves that Babel problem for downstream models.

\`normalizeTranscript\` parses logs from over a dozen harnesses (including Claude Code, Codex, Cursor, OpenHands, Gemini CLI, and Letta Code) into \`trajectory-v1\` JSON records. Each sequence orders \`meta\`, \`user\`, \`assistant\`, \`reasoning\`, \`tool\`, and \`observation\` entries while dropping UI streaming frames and truncating multi-megabyte outputs. That compression fits agent memory formation, background reflection, and offline fine-tuning datasets.

Auditing \`@letta-ai/trajectory\` while designing Vapor Trail clarified an irreversible boundary: **normalized trajectories cannot reconstruct API bills**. Once a normalizer strips \`AGENTS.md\` preambles, collapses retries, drops encrypted reasoning tokens, or truncates a \`4 MB\` test log, tokenizing the remaining text undercounts billed usage by an order of magnitude.

### 3. Git-linked checkpoints and repository Markdown (Entire and SpecStory)

Traditional Git history records *what* lines changed in a commit, while discarding *why* the agent wrote them and which dead ends failed along the way. Two popular workflows close that provenance gap inside the repository itself:

- **[Entire](https://github.com/entireio/cli) (\`entireio/cli\`):** Founded by former GitHub CEO Thomas Dohmke, Entire captures agent prompts, tool calls, and file states as versioned **Checkpoints**. It adds a checkpoint trailer to Git commits while keeping session payloads on separate refs (\`entire/checkpoints/v1\`), enabling \`entire explain\` and \`entire rewind\` across Claude Code, Cursor, and Gemini CLI.
- **[SpecStory](https://github.com/specstoryai) (\`specstoryai\`):** Wraps terminal agents (\`specstory run claude\`, \`specstory run codex\`) or IDE chats. It writes chronological Markdown transcripts into \`.specstory/history/\` inside your working tree for pull-request review.

Both tools shine when a team wants shared code provenance and human auditability attached to commits. By design, both persist full prompts and repository diffs rather than pricing cross-account token spend or forecasting personal quota windows.

### 4. Readable HTML transcript publishers (claude-code-transcripts)

Raw JSONL logs are miserable to read in a text editor or paste into an engineering postmortem. Simon Willison's [\`claude-code-transcripts\`](https://github.com/simonw/claude-code-transcripts) (\`uvx claude-code-transcripts\`) converts local Claude Code sessions into paginated HTML pages with formatted tool calls and a \`--gist\` flag for one-step GitHub Gist sharing. When your goal is showing a colleague how an agent solved a bug, static HTML beats every dashboard; it is not meant to be a multi-vendor cost database.

### 5. Local JSONL cost tables and menu bar meters (ccusage and CodexBar)

Developers asking *"How much did Claude Code spend today?"* usually reach for two fast local utilities:

- **[\`ccusage\`](https://github.com/ryoppippi/ccusage) (\`ryoppippi/ccusage\`):** Running \`npx ccusage\` scans local JSONL folders across Claude Code, Codex, OpenCode, Gemini CLI, and Cline. It prints daily, monthly, and 5-hour block USD tables plus statusline hooks with zero daemon.
- **[CodexBar](https://github.com/steipete/CodexBar) (\`steipete/CodexBar\`):** A native macOS menu bar utility displaying live utilization percentages and reset countdowns across Claude, Codex, Cursor, Gemini, and Copilot without manual re-authentication.

Each covers half of the local economics puzzle. \`ccusage\` prices JSONL logs on demand without connecting them to live \`0\` to \`100%\` quota bars or task outcomes. \`CodexBar\` shows your current percentage bar and reset timer, while leaving historical burn calibration, subagent fork deduplication, and task-level dollar budgets out of scope.

### 6. OpenTelemetry and cloud observability (Langfuse, Helicone, and OTLP)

Claude Code includes opt-in OpenTelemetry export (\`CLAUDE_CODE_ENABLE_TELEMETRY=1\`), streaming \`claude_code.token.usage\` and \`claude_code.cost.usage\` over OTLP to platforms such as **Langfuse**, **Helicone**, **OpenLIT**, or Grafana. For engineering organizations managing API-billed fleets or central gateways, OTLP pipelines provide unified team dashboards and trace search.

> **Note (OTLP forward-only collection):** OpenTelemetry exporters stream events live as an agent runs. If telemetry was disabled last month, an OTLP collector cannot retroactively index the gigabytes of historical \`.jsonl\` transcripts already sitting on your disk.

For individual builders on flat-rate plans, cloud tracing carries three trade-offs. It cannot backfill existing local JSONL folders, OTLP support varies across vendor CLIs, and running an external collector adds setup to inspect one laptop.

## Indexing local agent logs with zero prompt text on disk

Comparing \`@letta-ai/trajectory\`, Atuin Threads, and \`ccusage\` settled Vapor Trail's ingestion order. **Extract native per-call token receipts first, deduplicate harness replay rows second, and discard prompt and tool text before writing to disk.**

Scanning \`~/.claude/projects\`, \`~/.codex\`, \`~/.gemini/antigravity-cli/brain\`, and isolated multi-account profile folders without following symlinks, \`trail sync\` resolves three structural traps in raw vendor JSONL files:

1. **Streaming partial rows versus final receipts:** Harnesses write incremental JSONL snapshots while a response streams. Trail keys every model call by \`(source, call_id)\` and updates token counters monotonically in place, preferring per-response \`receipt\` records over cumulative session deltas whenever both appear.
2. **Subagent fork-history inflation:** Multi-agent runs copy parent context into child logs. Codex child rollouts inherit pre-fork parent events with new timestamps, while Claude Code parent files log \`isSidechain\` rows beside \`subagents/agent-*.jsonl\`. Trail skips copied pre-fork prefixes and attributes sidechain work once to its worker file, preventing 3x to 10x token inflation.
3. **Wrapper stripping and zero-text default storage:** Harness-injected system preambles, compaction summaries, and synthetic status pings are excluded from human prompt counts. By default, \`prompt\` and \`final\` columns remain \`NULL\` inside \`~/.local/share/vapor-trail/trail.sqlite3\` (owner-only mode \`0600\`), storing **zero bytes of prompt text, file diffs, or tool outputs**.

> **Note (Ephemeral text inspection):** \`trail show <exchange-id> --include-text\` locates the original JSONL transcript on disk and parses that single exchange into an in-memory SQLite database (\`:memory:\`). It prints the prompt and final answer, then discards both on exit.

Incremental \`trail sync\` runs store per-file byte offsets paired with 256-byte SHA-256 content anchors so rotated or copied session files re-index inside one SQLite transaction. On-demand text inspection reads the source transcript in memory without writing prompts to disk:

\`\`\`sh
${CODE_SYNC_COMMANDS}
\`\`\`

Representative output from \`trail status\`:

\`\`\`text
${CODE_STATUS_OUTPUT}
\`\`\`

For parallel tool executions inside an exchange, \`trail_tools\` stores each call's start and end timestamps. \`trail show\` then computes both summed worker duration (\`summed_tool_ms\`) and sweep-line wall-clock union (\`overlapping_tool_union_ms\`) so five concurrent one-second \`grep\` calls report \`1.0s\` of wall time alongside \`5.0s\` of tool work.

## Pricing cache tiers in cents and measuring your plan multiple

Dollar figures stay reproducible across months only when vendor price cuts do not silently rewrite past sessions. Trail stores raw disjoint token counts alongside a pinned, SHA-256-verified snapshot of Anomaly's \`models.dev\` catalog (\`models.dev/2026-12-06/standard-text-v1\`).

Trail expresses cost in **fuel**, where **\`1 fuel = $0.01 USD\`** (one cent), stored internally as exact 64-bit integer **microfuel** (\`1 fuel = 1,000,000 microfuel\`, or \`10^-8 USD\`).

> **Note (Why integer microfuel):** Binary IEEE-754 floating-point numbers cannot represent \`$0.01\` or \`$0.10\` exactly, accumulating rounding drift across hundreds of thousands of API calls. Integer microfuel keeps SQLite \`SUM()\` queries associative and exact to the millionth of a cent.

In [\`trail/pricing.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.3/trail/pricing.py), \`price_call(row)\` prices all four mutually exclusive token buckets using \`decimal.Decimal\` and returns \`None\` whenever a log lacks sufficient evidence for an exact list-rate figure:

\`\`\`python
${CODE_PRICING_PY}
\`\`\`

Refusing to guess matters on two production edge cases. First, several frontier models double input and cache-read prices once a single request exceeds \`200K\` or \`272K\` context tokens. When an older log records only a multi-call cumulative \`total_delta\` across that threshold, single-request size is unrecoverable, so \`price_call\` returns \`None\`. Second, unverified model suffixes stay unpriced rather than mapped to an arbitrary sibling model, and every \`trail status\` or \`trail fuel\` report prints \`priced_calls / calls\` beside totals.

> **Note (Task-level fuel budgets):** Grouping parent turns, subagent runs, and retries under \`trail task <name> --kind feature\` measures total cents per merged pull request. \`trail estimate --kind feature\` then reports P50 and P90 fuel and wall-clock time across accepted tasks.

Once calls are priced in cents and bound to the account that paid for them, you can audit both **task-level budgets** and **realized subscription value**:

\`\`\`sh
${CODE_TASK_AND_FORECAST}
\`\`\`

Running \`trail fuel --account work-claude --month 2026-12 --fee 200\` divides your priced API-equivalent output for the month by the subscription fee you paid (\`observed_value_per_fee\`). Recording a dated tier such as \`'ChatGPT Pro 200'\`, \`'Claude Ultra'\`, or \`'Google AI Ultra 20x'\` via \`trail plan\` lets \`trail forecast\` compare your pace against published ceilings and retire superseded confirmations if a plan changes.

## Turning percentage bars into hours of remaining work

Historical cost accounting tells you what yesterday's refactors cost, whereas live multi-account routing needs to know whether your current subscription will survive the next two hours. Because vendors adjust quota burn multipliers without notice, [\`trail/quota.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.3/trail/quota.py) calibrates each account's \`0\` to \`100%\` meter empirically from timestamped readings over a rolling 28-day window.

When paired with \`vapord\`, Vapor writes verified 5-hour and weekly meter observations into Trail automatically (Codex CLI transcripts also embed native quota snapshots that \`trail sync\` imports directly). Within each reset window, Trail groups consecutive readings until a meter advances by at least \`2\` percentage points, pairing each span with priced fuel under walk-forward calibration.

> **Note (Walk-forward calibration):** Before \`trail forecast\` answers whether a planned fuel budget fits before reset, it replays prior spans in chronological order, testing each prediction strictly on spans observed earlier. Uncalibrated or noisy windows return \`fit: "unknown"\` instead of a false promise.

Inside \`Vapor.app\` and \`vapor tui\`, calibrated forecasts map to three operational states:

1. **Hours range before reset:** When projected exhaustion arrives before reset, Vapor displays the P10 to P90 pace band, such as \`"Trail · Weekly quota had 1–4.5h left at the last observed pace."\`
2. **Reset arrives first:** When even the fast-burn P90 pace outlasts the countdown clock, Vapor reports \`"Trail · Primary quota should reset before it runs out."\`
3. **Estimate unavailable:** When an account has fewer than three \`>= 2\` percentage-point spans across its rolling 28-day plan history, or its latest meter is stale, Vapor shows \`"Trail estimate unavailable"\` (\`"runway unknown"\` in \`vapor tui\`).

## Where Vapor Trail stops and other tools win

Vapor Trail does one narrow job well, and several sibling open-source tools are the right choice when your goal differs:

- **Cross-machine thread resumption and shell recall:** Choose [Atuin Threads](https://github.com/atuinsh/atuin) for end-to-end encrypted sync, \`atuin resume\` across hosts, or MCP search over shell and agent history.
- **Agent memory, evaluations, and fine-tuning corpora:** Choose Letta's [\`@letta-ai/trajectory\`](https://github.com/letta-ai/trajectory) when you need normalized \`trajectory-v1\` prompt, reasoning, and tool records across a dozen+ harnesses.
- **Git commit provenance and HTML sharing:** Choose [Entire](https://github.com/entireio/cli) or [SpecStory](https://github.com/specstoryai) to bind sessions to commits and PRs, or [\`claude-code-transcripts\`](https://github.com/simonw/claude-code-transcripts) to publish HTML sessions to GitHub Gists.
- **Zero-index CLI tables and broad IDE meters:** Run [\`npx ccusage\`](https://github.com/ryoppippi/ccusage) for instant ad-hoc cost tables without a local SQLite database, or [CodexBar](https://github.com/steipete/CodexBar) for Cursor and Copilot menu bar timers.
- **Trail's three measurement boundaries:** Fuel uses standard \`models.dev\` text list rates rather than enterprise discounts. Ambiguous cumulative deltas stay unpriced in \`calls - priced_calls\`, and unlogged web or mobile chats surface as unattributed meter movement.

Download and verify the single-file \`vapor-trail.pyz\` release (Python 3.9+, zero third-party packages, MIT) to index and price your own local transcripts with zero prompt bytes written to disk:

\`\`\`sh
${CODE_QUICKSTART}
\`\`\``;

const VAPOR_TRAIL_META: BlogPostMeta = {
  slug: "measuring-ai-subscription-subsidies",
  title: "What coding agent transcripts hide about token costs and quotas",
  dek: "Atuin Threads, Letta Trajectory, and ccusage parse agent logs for different jobs. Vapor Trail prices local sessions in cents and forecasts quota runway.",
  category: "Token economics",
  publishedAt: "2026-12-06",
  readingMinutes: 14,
  indexable: true,
  headings: [
    {
      id: "why-counters-disagree",
      label: "Why raw token counters and percentage bars mislead",
    },
    {
      id: "six-architectures",
      label: "Six coding agent transcript and usage architectures",
    },
    {
      id: "deduplicating-logs",
      label: "Indexing local agent logs with zero prompt text on disk",
    },
    {
      id: "pricing-in-cents",
      label: "Pricing cache tiers in cents and measuring your plan multiple",
    },
    {
      id: "forecasting-runway",
      label: "Turning percentage bars into hours of remaining work",
    },
    {
      id: "limits-and-quickstart",
      label: "Where Vapor Trail stops and other tools win",
    },
  ],
  highlights: [
    "Six-category market map across Atuin Threads, Letta Trajectory, Entire, SpecStory, ccusage, and OTel",
    "$0.11 warm vs. $1.40 cache-seed across identical 110k-token coding turns (95 to 99% cache reads)",
    "$2,460 to $11,726/mo API value measured across $200 plans behind opaque 0 to 100% quota bars",
    "Local SQLite ledger storing 0 bytes of prompt text by default, with calibrated quota runway",
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "Gemini 4 Carbon adversarial market-map & token-economics review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-06",
  },
};

export const POST_VAPOR_TRAIL: BlogPostDocument = {
  ...VAPOR_TRAIL_META,
  markdownBody: VAPOR_TRAIL_MARKDOWN_BODY,
  renderBody: () => (
    <>
      <p>
        Thursday afternoon arrives, and your active coding agent stops on a{" "}
        <code>100% weekly limit</code> banner. On disk,{" "}
        <code>~/.claude/projects</code>, <code>~/.codex/sessions</code>, and{" "}
        <code>~/.gemini/antigravity-cli</code> hold gigabytes of raw JSONL logs
        totaling hundreds of millions of tokens. Multiplied by fresh API list
        prices, that folder looks like a four-thousand-dollar bill.
      </p>

      <p>
        Both numbers mislead in opposite directions. Roughly <code>95%</code> to{" "}
        <code>99%</code> of input tokens in coding loops are cached prefix reads
        billed at <code>2.5%</code> to <code>10%</code> of fresh input. Those
        logs also repeat streaming snapshots and copy parent histories into
        subagent files. Meanwhile, flat-rate <code>$200</code> plans hide dollar
        capacity behind a <code>0</code> to <code>100%</code> bar that vendors
        re-meter without UI changes.
      </p>

      <p>
        Across 2026, an active open-source ecosystem grew around those local
        session folders. Tools such as <strong>Atuin Threads</strong>,{" "}
        <strong>
          Letta&apos;s <code>@letta-ai/trajectory</code>
        </strong>
        , <strong>Entire</strong>, <strong>SpecStory</strong>,{" "}
        <strong>
          <code>claude-code-transcripts</code>
        </strong>
        ,{" "}
        <strong>
          <code>ccusage</code>
        </strong>
        , and <strong>CodexBar</strong> each serve a distinct job. They span
        cross-machine session resumption, memory formation, Git provenance, and
        daily cost tables.
      </p>

      <p>
        We built{" "}
        <a
          href="https://github.com/vaportown/vapor-trail"
          target="_blank"
          rel="noreferrer"
        >
          Vapor Trail
        </a>{" "}
        (<code>vaportown/vapor-trail</code>, MIT) for the missing operational
        slice: a zero-dependency Python 3.9+ ledger (<code>trail</code>). By
        default, Trail indexes Claude Code, Codex, and Antigravity logs into
        local SQLite with <strong>zero prompt bytes stored on disk</strong>. It
        prices four cache classes in cents (<code>1 fuel = $0.01</code>) and
        calibrates quota bars into remaining hours inside{" "}
        <a
          href="https://github.com/vaportown/vapor"
          target="_blank"
          rel="noreferrer"
        >
          Vapor
        </a>{" "}
        and{" "}
        <a
          href="https://github.com/vaportown/vapor-mac"
          target="_blank"
          rel="noreferrer"
        >
          Vapor.app
        </a>
        .
      </p>

      <TakeawayCard
        id="trail-takeaway"
        title="Raw token totals and percentage bars hide agent spend and remaining capacity."
        items={[
          <>
            <strong>Six categories:</strong> Know when to pick Atuin Threads,
            Letta Trajectory, Entire, <code>ccusage</code>, or Vapor Trail.
          </>,
          <>
            <strong>12.7x cache spread:</strong> One <code>110k</code>-token
            coding step costs <code>$0.11</code> warm versus <code>$1.40</code>{" "}
            seeding cache.
          </>,
          <>
            <strong>Zero-text runway:</strong> Price local sessions in cents and
            forecast hours left with <code>0</code> prompt bytes stored.
          </>,
        ]}
      />

      {/* ==================== SECTION 1 ==================== */}
      <SectionHeading id="why-counters-disagree">
        Why raw token counters and percentage bars mislead
      </SectionHeading>

      <p>
        Summing <code>input_tokens + output_tokens</code> across local agent
        folders fails before any rate card enters the picture. Anthropic,
        OpenAI, and Google do not define <code>input_tokens</code> with the same
        algebra.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-cache-economics"
            number={1}
            term="Prompt cache economics"
          >
            Providers bill cached prefix reads at 2.5% to 10% of fresh input
            rates while charging a write premium to seed the cache. Anthropic
            splits cache writes into 5-minute (1.25x fresh input) and 1-hour
            (2.0x fresh input) time-to-live tiers.
          </MarginNote>
        }
      >
        <p>
          OpenAI&apos;s Codex CLI logs report <strong>inclusive</strong>{" "}
          <code>input_tokens</code> that already contain{" "}
          <code>cached_input_tokens</code>, alongside <strong>inclusive</strong>{" "}
          <code>output_tokens</code> containing{" "}
          <code>reasoning_output_tokens</code>. Anthropic&apos;s Claude Code
          logs report <strong>disjoint</strong> <code>input_tokens</code>{" "}
          covering uncached fresh input alone, with{" "}
          <code>cache_read_input_tokens</code> and{" "}
          <MarginTerm noteId="mn-cache-economics" number={1}>
            cache_creation_input_tokens
          </MarginTerm>{" "}
          in separate fields. Adding OpenAI&apos;s <code>input_tokens</code> and{" "}
          <code>cached_input_tokens</code> double-counts every cache hit;
          ignoring Anthropic&apos;s <code>cache_read_input_tokens</code> drops
          up to <code>99%</code> of the context window.
        </p>
      </ProseWithNote>

      <p>
        Once every request is normalized into four disjoint buckets (
        <code>input</code>, <code>cache_read</code>, <code>cache_write</code>,
        and <code>output</code>), cache state dominates coding cost. In web
        chat, most input tokens are fresh. In multi-turn coding sessions over
        one repository, <code>95%</code> to <code>99%</code> of input tokens
        re-read the cached conversation prefix and tool definitions.
      </p>

      <p>
        Because cache reads cost <code>2.5%</code> to <code>10%</code> of fresh
        input while output tokens cost <code>5x</code> fresh input, identical
        token totals carry very different bills. Using Anomaly&apos;s
        open-source{" "}
        <a href="https://models.dev" target="_blank" rel="noreferrer">
          <code>models.dev</code>
        </a>{" "}
        catalog (<code>models.dev/2026-12-06/standard-text-v1</code>), one{" "}
        <code>110,000</code>-token turn (<code>100k</code> in plus{" "}
        <code>10k</code> out) costs{" "}
        <strong>
          <code>$0.11</code> (<code>11 fuel</code>)
        </strong>{" "}
        warm on <code>gpt-6.2-sol</code> and{" "}
        <strong>
          <code>$0.22</code> (<code>22 fuel</code>)
        </strong>{" "}
        warm on <code>claude-opus-5-5</code>. Cold uncached input raises{" "}
        <code>claude-opus-5-5</code> to{" "}
        <strong>
          <code>$0.60</code> (<code>60 fuel</code>)
        </strong>
        , and seeding a 5-minute cache on <code>claude-fable-5-2</code> or{" "}
        <code>gpt-6.2-astra</code> reaches{" "}
        <strong>
          <code>$1.40</code> (<code>140 fuel</code>)
        </strong>
        .
      </p>

      <TokenToFuelPrismFigure />

      <p>
        Vendor percentage bars obscure the subscription side of the equation as
        well. On December 3, 2026, semiconductor and AI research firm{" "}
        <a
          href="https://x.com/SemiAnalysis_/status/2128294227326926985"
          target="_blank"
          rel="noreferrer"
        >
          SemiAnalysis
        </a>{" "}
        measured full-utilization monthly API ceilings across <code>$200</code>{" "}
        individual plans:
      </p>

      <TufteScrollTable>
        <table>
          <thead>
            <tr>
              <th>Subscription tier ($200/mo)</th>
              <th>Model</th>
              <th>Monthly API ceiling</th>
              <th>Fuel equivalent</th>
              <th>Fee multiple</th>
              <th>Constraint note</th>
            </tr>
          </thead>
          <tbody>
            {SEMIANALYSIS_TABLE_ROWS.map((row) => (
              <tr key={`${row.plan}-${row.model}`}>
                <td>
                  <code>{row.plan}</code>
                </td>
                <td>
                  <code>{row.model}</code>
                </td>
                <td>
                  <strong>{row.monthlyUsd}</strong>
                </td>
                <td>
                  <code>{row.fuelEquiv}</code>
                </td>
                <td>
                  <strong>{row.multiple}</strong>
                </td>
                <td>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TufteScrollTable>

      <p>
        Depending on model choice, one <code>$200</code> subscription delivered{" "}
        <code>$2,460</code> (<code>12.30x</code>) to <code>$11,726</code> (
        <code>58.63x</code>) in API list value. On November 26, 2026, OpenAI cut{" "}
        <code>ChatGPT Pro 200</code> capacity on <code>gpt-6.2-sol</code> from{" "}
        <code>$5,980</code> to <code>$4,484</code>. In December, it merged web,
        mobile, and Codex CLI limits behind the same <code>0</code> to{" "}
        <code>100%</code> bar. Without local dollar accounting, you cannot tell
        whether your workflow burned more tokens or the bar shrank underneath
        you.
      </p>

      {/* ==================== SECTION 2 ==================== */}
      <SectionHeading id="six-architectures">
        Six coding agent transcript and usage architectures
      </SectionHeading>

      <p>
        Local agent logs mix <strong>conversational context</strong> (prompts,
        reasoning, diffs, and commands) with{" "}
        <strong>economic telemetry</strong> (cache receipts, tool timings, and
        quota readings). Across 2026, tools parsing coding-agent transcripts
        split into six architectural categories along two axes:{" "}
        <strong>where prompt text lives</strong> versus{" "}
        <strong>how deeply token costs and quotas are modeled</strong>.
      </p>

      <AgentTranscriptMarketMapFigure />

      <TufteScrollTable>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>Representative tools</th>
              <th>Storage &amp; privacy</th>
              <th>Economic &amp; quota model</th>
              <th>Where it beats Vapor Trail</th>
            </tr>
          </thead>
          <tbody>
            {MARKET_MAP_ROWS.map((row) => (
              <tr key={row.category}>
                <td>{row.category}</td>
                <td>
                  <code>{row.tools}</code>
                </td>
                <td>{row.storage}</td>
                <td>{row.economics}</td>
                <td>{row.beatsTrail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TufteScrollTable>

      <h3>1. Portable shell and session sync (Atuin Threads)</h3>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-atuin-e2ee"
            number={2}
            term="E2EE session portability"
          >
            End-to-end encryption encrypts shell commands and agent threads on
            your machine before upload. <code>atuin resume</code> decrypts that
            state on a second workstation so you can continue or fork an agent
            conversation across hosts or harnesses.
          </MarginNote>
        }
      >
        <p>
          <a
            href="https://github.com/atuinsh/atuin"
            target="_blank"
            rel="noreferrer"
          >
            Atuin
          </a>{" "}
          (<code>atuinsh/atuin</code>, MIT) replaced flat{" "}
          <code>.zsh_history</code> files with a local SQLite database recording
          exit codes, durations, directories, and hostnames, plus optional{" "}
          <MarginTerm noteId="mn-atuin-e2ee" number={2}>
            end-to-end encrypted sync
          </MarginTerm>
          . <strong>Atuin Threads</strong> extends that history model to
          conversational coding agents across Claude Code, Codex, and OpenCode.
        </p>
      </ProseWithNote>

      <p>
        Atuin&apos;s strength is <strong>continuity and recall</strong>. You can
        start an investigation on a laptop, run <code>atuin resume</code> on a
        Linux server, or fork a thread into another harness. Its built-in MCP
        server also lets active agents query past shell commands and threads.
        Because resumption requires storing full prompt and tool text, Atuin
        optimizes for portable context rather than zero-text storage or quota
        runway.
      </p>

      <h3>2. Cross-harness trajectory normalizers (Letta Trajectory)</h3>

      <p>
        Every coding runtime invents its own log format: Claude Code nests
        message blocks, Codex logs rollout transitions, and IDE agents write
        SQLite or JSON arrays. Letta AI&apos;s{" "}
        <a
          href="https://github.com/letta-ai/trajectory"
          target="_blank"
          rel="noreferrer"
        >
          <code>@letta-ai/trajectory</code>
        </a>{" "}
        (published on PyPI as <code>agent-trajectory</code>, Apache-2.0) solves
        that Babel problem for downstream models.
      </p>

      <p>
        <code>normalizeTranscript</code> parses logs from over a dozen harnesses
        (including Claude Code, Codex, Cursor, OpenHands, Gemini CLI, and Letta
        Code) into <code>trajectory-v1</code> JSON records. Each sequence orders{" "}
        <code>meta</code>, <code>user</code>, <code>assistant</code>,{" "}
        <code>reasoning</code>, <code>tool</code>, and <code>observation</code>{" "}
        entries while dropping UI streaming frames and truncating multi-megabyte
        outputs. That compression fits agent memory formation, background
        reflection, and offline fine-tuning datasets.
      </p>

      <p>
        Auditing <code>@letta-ai/trajectory</code> while designing Vapor Trail
        clarified an irreversible boundary:{" "}
        <strong>normalized trajectories cannot reconstruct API bills</strong>.
        Once a normalizer strips <code>AGENTS.md</code> preambles, collapses
        retries, drops encrypted reasoning tokens, or truncates a{" "}
        <code>4 MB</code> test log, tokenizing the remaining text undercounts
        billed usage by an order of magnitude.
      </p>

      <h3>3. Git-linked checkpoints and repository Markdown (Entire and SpecStory)</h3>

      <p>
        Traditional Git history records <em>what</em> lines changed in a commit,
        while discarding <em>why</em> the agent wrote them and which dead ends
        failed along the way. Two popular workflows close that provenance gap
        inside the repository itself:
      </p>

      <ul>
        <li>
          <strong>
            <a
              href="https://github.com/entireio/cli"
              target="_blank"
              rel="noreferrer"
            >
              Entire
            </a>{" "}
            (<code>entireio/cli</code>):
          </strong>{" "}
          Founded by former GitHub CEO Thomas Dohmke, Entire captures agent
          prompts, tool calls, and file states as versioned{" "}
          <strong>Checkpoints</strong>. It adds a checkpoint trailer to Git
          commits while keeping session payloads on separate refs (
          <code>entire/checkpoints/v1</code>), enabling{" "}
          <code>entire explain</code> and <code>entire rewind</code> across
          Claude Code, Cursor, and Gemini CLI.
        </li>
        <li>
          <strong>
            <a
              href="https://github.com/specstoryai"
              target="_blank"
              rel="noreferrer"
            >
              SpecStory
            </a>{" "}
            (<code>specstoryai</code>):
          </strong>{" "}
          Wraps terminal agents (<code>specstory run claude</code>,{" "}
          <code>specstory run codex</code>) or IDE chats. It writes
          chronological Markdown transcripts into{" "}
          <code>.specstory/history/</code> inside your working tree for
          pull-request review.
        </li>
      </ul>

      <p>
        Both tools shine when a team wants shared code provenance and human
        auditability attached to commits. By design, both persist full prompts
        and repository diffs rather than pricing cross-account token spend or
        forecasting personal quota windows.
      </p>

      <h3>4. Readable HTML transcript publishers (claude-code-transcripts)</h3>

      <p>
        Raw JSONL logs are miserable to read in a text editor or paste into an
        engineering postmortem. Simon Willison&apos;s{" "}
        <a
          href="https://github.com/simonw/claude-code-transcripts"
          target="_blank"
          rel="noreferrer"
        >
          <code>claude-code-transcripts</code>
        </a>{" "}
        (<code>uvx claude-code-transcripts</code>) converts local Claude Code
        sessions into paginated HTML pages with formatted tool calls and a{" "}
        <code>--gist</code> flag for one-step GitHub Gist sharing. When your
        goal is showing a colleague how an agent solved a bug, static HTML beats
        every dashboard; it is not meant to be a multi-vendor cost database.
      </p>

      <h3>5. Local JSONL cost tables and menu bar meters (ccusage and CodexBar)</h3>

      <p>
        Developers asking <em>&ldquo;How much did Claude Code spend today?&rdquo;</em>{" "}
        usually reach for two fast local utilities:
      </p>

      <ul>
        <li>
          <strong>
            <a
              href="https://github.com/ryoppippi/ccusage"
              target="_blank"
              rel="noreferrer"
            >
              <code>ccusage</code>
            </a>{" "}
            (<code>ryoppippi/ccusage</code>):
          </strong>{" "}
          Running <code>npx ccusage</code> scans local JSONL folders across
          Claude Code, Codex, OpenCode, Gemini CLI, and Cline. It prints daily,
          monthly, and 5-hour block USD tables plus statusline hooks with zero
          daemon.
        </li>
        <li>
          <strong>
            <a
              href="https://github.com/steipete/CodexBar"
              target="_blank"
              rel="noreferrer"
            >
              CodexBar
            </a>{" "}
            (<code>steipete/CodexBar</code>):
          </strong>{" "}
          A native macOS menu bar utility displaying live utilization
          percentages and reset countdowns across Claude, Codex, Cursor, Gemini,
          and Copilot without manual re-authentication.
        </li>
      </ul>

      <p>
        Each covers half of the local economics puzzle. <code>ccusage</code>{" "}
        prices JSONL logs on demand without connecting them to live{" "}
        <code>0</code> to <code>100%</code> quota bars or task outcomes.{" "}
        <code>CodexBar</code> shows your current percentage bar and reset timer,
        while leaving historical burn calibration, subagent fork deduplication,
        and task-level dollar budgets out of scope.
      </p>

      <h3>6. OpenTelemetry and cloud observability (Langfuse, Helicone, and OTLP)</h3>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-otlp-forward"
            number={3}
            term="OTLP forward-only collection"
          >
            OpenTelemetry exporters stream events live as an agent runs. If
            telemetry was disabled last month, an OTLP collector cannot
            retroactively index the gigabytes of historical <code>.jsonl</code>{" "}
            transcripts already sitting on your disk.
          </MarginNote>
        }
      >
        <p>
          Claude Code includes opt-in{" "}
          <MarginTerm noteId="mn-otlp-forward" number={3}>
            OpenTelemetry export
          </MarginTerm>{" "}
          (<code>CLAUDE_CODE_ENABLE_TELEMETRY=1</code>), streaming{" "}
          <code>claude_code.token.usage</code> and{" "}
          <code>claude_code.cost.usage</code> over OTLP to platforms such as{" "}
          <strong>Langfuse</strong>, <strong>Helicone</strong>,{" "}
          <strong>OpenLIT</strong>, or Grafana. For engineering organizations
          managing API-billed fleets or central gateways, OTLP pipelines provide
          unified team dashboards and trace search.
        </p>
      </ProseWithNote>

      <p>
        For individual builders on flat-rate plans, cloud tracing carries three
        trade-offs. It cannot backfill existing local JSONL folders, OTLP
        support varies across vendor CLIs, and running an external collector
        adds setup to inspect one laptop.
      </p>

      {/* ==================== SECTION 3 ==================== */}
      <SectionHeading id="deduplicating-logs">
        Indexing local agent logs with zero prompt text on disk
      </SectionHeading>

      <p>
        Comparing <code>@letta-ai/trajectory</code>, Atuin Threads, and{" "}
        <code>ccusage</code> settled Vapor Trail&apos;s ingestion order.{" "}
        <strong>
          Extract native per-call token receipts first, deduplicate harness
          replay rows second, and discard prompt and tool text before writing to
          disk.
        </strong>
      </p>

      <p>
        Scanning <code>~/.claude/projects</code>, <code>~/.codex</code>,{" "}
        <code>~/.gemini/antigravity-cli/brain</code>, and isolated multi-account
        profile folders without following symlinks, <code>trail sync</code>{" "}
        resolves three structural traps in raw vendor JSONL files:
      </p>

      <ol>
        <li>
          <strong>Streaming partial rows versus final receipts:</strong>{" "}
          Harnesses write incremental JSONL snapshots while a response streams.
          Trail keys every model call by <code>(source, call_id)</code> and
          updates token counters monotonically in place, preferring per-response{" "}
          <code>receipt</code> records over cumulative session deltas whenever
          both appear.
        </li>
        <li>
          <strong>Subagent fork-history inflation:</strong> Multi-agent runs
          copy parent context into child logs. Codex child rollouts inherit
          pre-fork parent events with new timestamps, while Claude Code parent
          files log <code>isSidechain</code> rows beside{" "}
          <code>subagents/agent-*.jsonl</code>. Trail skips copied pre-fork
          prefixes and attributes sidechain work once to its worker file,
          preventing 3x to 10x token inflation.
        </li>
        <li>
          <strong>Wrapper stripping and zero-text default storage:</strong>{" "}
          Harness-injected system preambles, compaction summaries, and synthetic
          status pings are excluded from human prompt counts. By default,{" "}
          <code>prompt</code> and <code>final</code> columns remain{" "}
          <code>NULL</code> inside{" "}
          <code>~/.local/share/vapor-trail/trail.sqlite3</code> (owner-only mode{" "}
          <code>0600</code>), storing{" "}
          <strong>
            zero bytes of prompt text, file diffs, or tool outputs
          </strong>
          .
        </li>
      </ol>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-ephemeral-show"
            number={4}
            term="Ephemeral text inspection"
          >
            <code>trail show &lt;exchange-id&gt; --include-text</code> locates
            the original JSONL transcript on disk and parses that single
            exchange into an in-memory SQLite database (<code>:memory:</code>).
            It prints the prompt and final answer, then discards both on exit.
          </MarginNote>
        }
      >
        <p>
          Incremental <code>trail sync</code> runs store per-file byte offsets
          paired with 256-byte SHA-256 content anchors so rotated or copied
          session files re-index inside one SQLite transaction.{" "}
          <MarginTerm noteId="mn-ephemeral-show" number={4}>
            On-demand text inspection
          </MarginTerm>{" "}
          reads the source transcript in memory without writing prompts to disk:
        </p>
      </ProseWithNote>

      <CodeBlock
        code={CODE_SYNC_COMMANDS}
        lang="bash"
        title="Sync and inspect local histories"
      />

      <p>
        Representative output from <code>trail status</code>:
      </p>

      <CodeBlock
        code={CODE_STATUS_OUTPUT}
        lang="text"
        title="trail status · 7-day cross-harness summary"
      />

      <p>
        For parallel tool executions inside an exchange,{" "}
        <code>trail_tools</code> stores each call&apos;s start and end
        timestamps. <code>trail show</code> then computes both summed worker
        duration (<code>summed_tool_ms</code>) and sweep-line wall-clock union (
        <code>overlapping_tool_union_ms</code>) so five concurrent one-second{" "}
        <code>grep</code> calls report <code>1.0s</code> of wall time alongside{" "}
        <code>5.0s</code> of tool work.
      </p>

      {/* ==================== SECTION 4 ==================== */}
      <SectionHeading id="pricing-in-cents">
        Pricing cache tiers in cents and measuring your plan multiple
      </SectionHeading>

      <p>
        Dollar figures stay reproducible across months only when vendor price
        cuts do not silently rewrite past sessions. Trail stores raw disjoint
        token counts alongside a pinned, SHA-256-verified snapshot of
        Anomaly&apos;s <code>models.dev</code> catalog (
        <code>models.dev/2026-12-06/standard-text-v1</code>).
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-integer-microfuel"
            number={5}
            term="Why integer microfuel"
          >
            Binary IEEE-754 floating-point numbers cannot represent{" "}
            <code>$0.01</code> or <code>$0.10</code> exactly, accumulating
            rounding drift across hundreds of thousands of API calls. Integer
            microfuel keeps SQLite <code>SUM()</code> queries associative and
            exact to the millionth of a cent.
          </MarginNote>
        }
      >
        <p>
          Trail expresses cost in <strong>fuel</strong>, where{" "}
          <strong>
            <code>1 fuel = $0.01 USD</code>
          </strong>{" "}
          (one cent), stored internally as exact 64-bit{" "}
          <MarginTerm noteId="mn-integer-microfuel" number={5}>
            integer microfuel
          </MarginTerm>{" "}
          (<code>1 fuel = 1,000,000 microfuel</code>, or <code>10^-8 USD</code>
          ).
        </p>
      </ProseWithNote>

      <p>
        In{" "}
        <a
          href="https://github.com/vaportown/vapor-trail/blob/v0.1.3/trail/pricing.py"
          target="_blank"
          rel="noreferrer"
        >
          <code>trail/pricing.py</code>
        </a>
        , <code>price_call(row)</code> prices all four mutually exclusive token
        buckets using <code>decimal.Decimal</code> and returns <code>None</code>{" "}
        whenever a log lacks sufficient evidence for an exact list-rate figure:
      </p>

      <CodeBlock
        code={CODE_PRICING_PY}
        lang="python"
        title="trail/pricing.py · exact 4-bucket valuation"
      />

      <p>
        Refusing to guess matters on two production edge cases. First, several
        frontier models double input and cache-read prices once a single request
        exceeds <code>200K</code> or <code>272K</code> context tokens. When an
        older log records only a multi-call cumulative <code>total_delta</code>{" "}
        across that threshold, single-request size is unrecoverable, so{" "}
        <code>price_call</code> returns <code>None</code>. Second, unverified
        model suffixes stay unpriced rather than mapped to an arbitrary sibling
        model, and every <code>trail status</code> or <code>trail fuel</code>{" "}
        report prints <code>priced_calls / calls</code> beside totals.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-task-budgets"
            number={6}
            term="Task-level fuel budgets"
          >
            Grouping parent turns, subagent runs, and retries under{" "}
            <code>trail task &lt;name&gt; --kind feature</code> measures total
            cents per merged pull request.{" "}
            <code>trail estimate --kind feature</code> then reports P50 and P90
            fuel and wall-clock time across accepted tasks.
          </MarginNote>
        }
      >
        <p>
          Once calls are priced in cents and bound to the account that paid for
          them, you can audit both{" "}
          <MarginTerm noteId="mn-task-budgets" number={6}>
            <strong>task-level budgets</strong>
          </MarginTerm>{" "}
          and <strong>realized subscription value</strong>:
        </p>
      </ProseWithNote>

      <CodeBlock
        code={CODE_TASK_AND_FORECAST}
        lang="bash"
        title="Task estimates, monthly fee multiples, and quota forecasts"
      />

      <p>
        Running{" "}
        <code>trail fuel --account work-claude --month 2026-12 --fee 200</code>{" "}
        divides your priced API-equivalent output for the month by the
        subscription fee you paid (<code>observed_value_per_fee</code>).
        Recording a dated tier such as <code>&apos;ChatGPT Pro 200&apos;</code>,{" "}
        <code>&apos;Claude Ultra&apos;</code>, or{" "}
        <code>&apos;Google AI Ultra 20x&apos;</code> via <code>trail plan</code>{" "}
        lets <code>trail forecast</code> compare your pace against published
        ceilings and retire superseded confirmations if a plan changes.
      </p>

      {/* ==================== SECTION 5 ==================== */}
      <SectionHeading id="forecasting-runway">
        Turning percentage bars into hours of remaining work
      </SectionHeading>

      <p>
        Historical cost accounting tells you what yesterday&apos;s refactors
        cost, whereas live multi-account routing needs to know whether your
        current subscription will survive the next two hours. Because vendors
        adjust quota burn multipliers without notice,{" "}
        <a
          href="https://github.com/vaportown/vapor-trail/blob/v0.1.3/trail/quota.py"
          target="_blank"
          rel="noreferrer"
        >
          <code>trail/quota.py</code>
        </a>{" "}
        calibrates each account&apos;s <code>0</code> to <code>100%</code> meter
        empirically from timestamped readings over a rolling 28-day window.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-walk-forward"
            number={7}
            term="Walk-forward calibration"
          >
            Before <code>trail forecast</code> answers whether a planned fuel
            budget fits before reset, it replays prior spans in chronological
            order, testing each prediction strictly on spans observed earlier.
            Uncalibrated or noisy windows return{" "}
            <code>fit: &quot;unknown&quot;</code> instead of a false promise.
          </MarginNote>
        }
      >
        <p>
          When paired with <code>vapord</code>, Vapor writes verified 5-hour and
          weekly meter observations into Trail automatically (Codex CLI
          transcripts also embed native quota snapshots that{" "}
          <code>trail sync</code> imports directly). Within each reset window,
          Trail groups consecutive readings until a meter advances by at least{" "}
          <code>2</code> percentage points, pairing each span with priced fuel
          under{" "}
          <MarginTerm noteId="mn-walk-forward" number={7}>
            walk-forward calibration
          </MarginTerm>
          .
        </p>
      </ProseWithNote>

      <QuotaForecastStatesFigure />

      <p>
        Inside <code>Vapor.app</code> and <code>vapor tui</code>, calibrated
        forecasts map to three operational states:
      </p>

      <ol>
        <li>
          <strong>Hours range before reset:</strong> When projected exhaustion
          arrives before reset, Vapor displays the P10 to P90 pace band, such as{" "}
          <code>
            &quot;Trail · Weekly quota had 1–4.5h left at the last observed
            pace.&quot;
          </code>
        </li>
        <li>
          <strong>Reset arrives first:</strong> When even the fast-burn P90 pace
          outlasts the countdown clock, Vapor reports{" "}
          <code>
            &quot;Trail · Primary quota should reset before it runs out.&quot;
          </code>
        </li>
        <li>
          <strong>Estimate unavailable:</strong> When an account has fewer than
          three <code>&gt;= 2</code> percentage-point spans across its rolling
          28-day plan history, or its latest meter is stale, Vapor shows{" "}
          <code>&quot;Trail estimate unavailable&quot;</code> (
          <code>&quot;runway unknown&quot;</code> in <code>vapor tui</code>).
        </li>
      </ol>

      {/* ==================== SECTION 6 ==================== */}
      <SectionHeading id="limits-and-quickstart">
        Where Vapor Trail stops and other tools win
      </SectionHeading>

      <p>
        Vapor Trail does one narrow job well, and several sibling open-source
        tools are the right choice when your goal differs:
      </p>

      <ul>
        <li>
          <strong>Cross-machine thread resumption and shell recall:</strong>{" "}
          Choose{" "}
          <a
            href="https://github.com/atuinsh/atuin"
            target="_blank"
            rel="noreferrer"
          >
            Atuin Threads
          </a>{" "}
          for end-to-end encrypted sync, <code>atuin resume</code> across hosts,
          or MCP search over shell and agent history.
        </li>
        <li>
          <strong>
            Agent memory, evaluations, and fine-tuning corpora:
          </strong>{" "}
          Choose Letta&apos;s{" "}
          <a
            href="https://github.com/letta-ai/trajectory"
            target="_blank"
            rel="noreferrer"
          >
            <code>@letta-ai/trajectory</code>
          </a>{" "}
          when you need normalized <code>trajectory-v1</code> prompt, reasoning,
          and tool records across a dozen+ harnesses.
        </li>
        <li>
          <strong>Git commit provenance and HTML sharing:</strong> Choose{" "}
          <a
            href="https://github.com/entireio/cli"
            target="_blank"
            rel="noreferrer"
          >
            Entire
          </a>{" "}
          or{" "}
          <a
            href="https://github.com/specstoryai"
            target="_blank"
            rel="noreferrer"
          >
            SpecStory
          </a>{" "}
          to bind sessions to commits and PRs, or{" "}
          <a
            href="https://github.com/simonw/claude-code-transcripts"
            target="_blank"
            rel="noreferrer"
          >
            <code>claude-code-transcripts</code>
          </a>{" "}
          to publish HTML sessions to GitHub Gists.
        </li>
        <li>
          <strong>Zero-index CLI tables and broad IDE meters:</strong> Run{" "}
          <a
            href="https://github.com/ryoppippi/ccusage"
            target="_blank"
            rel="noreferrer"
          >
            <code>npx ccusage</code>
          </a>{" "}
          for instant ad-hoc cost tables without a local SQLite database, or{" "}
          <a
            href="https://github.com/steipete/CodexBar"
            target="_blank"
            rel="noreferrer"
          >
            CodexBar
          </a>{" "}
          for Cursor and Copilot menu bar timers.
        </li>
        <li>
          <strong>Trail&apos;s three measurement boundaries:</strong> Fuel uses
          standard <code>models.dev</code> text list rates rather than
          enterprise discounts. Ambiguous cumulative deltas stay unpriced in{" "}
          <code>calls - priced_calls</code>, and unlogged web or mobile chats
          surface as unattributed meter movement.
        </li>
      </ul>

      <p>
        Download and verify the single-file <code>vapor-trail.pyz</code> release
        (Python 3.9+, zero third-party packages, MIT) to index and price your
        own local transcripts with zero prompt bytes written to disk:
      </p>

      <CodeBlock
        code={CODE_QUICKSTART}
        lang="bash"
        title="Verify vapor-trail.pyz and measure your local archive"
      />
    </>
  ),
};
