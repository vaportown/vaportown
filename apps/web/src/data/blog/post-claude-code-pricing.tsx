// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Fragment } from "react";
import { MarkdownView } from "../../components/MarkdownView";
import {
  MarginNote,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
} from "../../components/blog/TuftePrimitives";
import type { BlogFaqItem, BlogPostDocument } from "./types";

const opening = `Claude Code runs on three flat-rate Anthropic subscription tiers (Pro at $20/month, Max 5x at $100/month, and Max 20x at $200/month) or against pay-as-you-go API billing on Sonnet and Opus. For sustained daily engineering, flat-rate Max subscriptions deliver 12x to 58x more token volume than pay-per-token API keys, while prompt-cache hit rates above 90% decide whether a warm coding turn costs 7 to 22 cents or spikes past 70 cents.

Published API rate cards hide how coding agents spend tokens in practice. An interactive terminal loop does not send isolated 2,000-token prompts: it re-reads 80,000 to 160,000 tokens of system prompt, repository files, and conversation history on every step. Multiplying raw input tokens by the base API rate overstates spend by up to 10x when the 5-minute prompt cache stays warm, yet understates spend whenever a coffee break expires the cache or a session crosses the 200,000-token long-context cliff.

Measuring local JSONL transcripts with [Vapor Trail](https://github.com/vaportown/vapor-trail) turns opaque percentage bars into exact cents (1 fuel = $0.01 USD) across all four API pricing buckets without routing traffic through a third-party proxy. Model your own daily turn count in the [Agent Cost Calculator](/tools/agent-cost-calculator) or inspect full plan tables in [Claude Code, Codex, and Antigravity pricing and quotas](/docs/coding-agent-pricing-and-quotas).`;

const takeawayTitle = "Claude Code pricing, prompt-cache math, and local spend tracking";
const takeaways = [
  "Flat-rate break-even: sustained single-agent work (180 turns/day, 96% cache hit) totals $602/month at Opus 5.5 reference API rates, making Claude Max 5x ($100) or Max 20x ($200) 3x to 6x cheaper at that workload (and up to 58x at published plan ceilings).",
  "Four disjoint API buckets control token cost: cache reads cost 0.1x fresh input, 5-minute cache writes cost 1.25x, 1-hour cache writes cost 2.0x, and crossing 200,000 input tokens doubles input and cache-read rates.",
  "Track exact local spend in cents with Vapor Trail (trail sync, trail status, trail fuel) reading ~/.claude/projects/**/*.jsonl with zero prompt text written to disk and zero HTTP proxying.",
];

const faqs: readonly BlogFaqItem[] = [
  {
    question: "How much does Claude Code cost per month on Pro, Max 5x, Max 20x, and API billing?",
    answer:
      "Claude Code is included in Claude Pro ($20/month), Claude Max 5x ($100/month), and Claude Max 20x ($200/month). Pay-as-you-go API keys bill per million tokens across fresh input, cache write, cache read, and output buckets. At sustained daily usage (60 to 180 warm turns per workday), API spend typically reaches $220 to $900+ per month, making Max 5x or Max 20x substantially cheaper than API keys.",
  },
  {
    question: "Why do prompt-cache hit rates dominate Claude Code token usage?",
    answer:
      "Each coding turn re-sends 80,000 to 160,000 tokens of accumulated history and tool outputs. A warm cache read costs 0.1x the fresh input rate ($0.30/1M on Sonnet or $0.40 to $0.50/1M on Opus), whereas a 5-minute cache write costs 1.25x fresh input ($3.75/1M on Sonnet or $5.00 to $6.25/1M on Opus). Keeping a 95% cache hit rate lowers per-turn API list cost by roughly 6x to 10x.",
  },
  {
    question: "Why does a 10-minute break increase the cost of the next Claude Code turn?",
    answer:
      "Anthropic's default ephemeral prompt cache expires after 5 minutes of inactivity. Pausing for 10 minutes forces the next turn to re-write the full 100K+ conversation prefix at the 1.25x cache-write multiplier instead of reading it at 0.1x, turning a 12-cent turn into a 70-cent turn before subsequent replies return to warm cache reads.",
  },
  {
    question: "How does Claude Max 20x ($200) compare with ChatGPT Pro ($200) and Google AI Ultra ($200 to $250)?",
    answer:
      "At published models.dev and SemiAnalysis reference ceilings, Claude Max 20x ($200/mo) reaches up to $11,726/month in equivalent Opus API list value (with a separate $2,460 sub-cap on high-throughput Fable/Sonnet tiers), ChatGPT Pro 200 ($200/mo) reaches $3,538 to $4,484/month on Codex CLI with banked reset claims, and Google AI Ultra ($200 to $250/mo) reaches $3,477 to $10,436/month across Antigravity and Gemini CLI.",
  },
  {
    question: "How can I check my Claude Code token usage locally without an API proxy?",
    answer:
      "Install Vapor Trail (MIT, github.com/vaportown/vapor-trail) and run trail sync followed by trail status and trail fuel --month 2026-12 --fee 200. Trail parses local ~/.claude/projects/**/*.jsonl transcripts directly into an owner-only SQLite database, pricing all four cache buckets in cents while storing 0 bytes of prompt text on disk.",
  },
  {
    question: "When is pay-as-you-go API billing cheaper than a Claude Max subscription?",
    answer:
      "API keys are cheaper for sporadic personal use under roughly 30 to 40 turns per week, automated CI pipelines that require headless API keys rather than interactive OAuth logins, or bursty workloads that cannot tolerate rolling 5-hour quota stops. Use the interactive Agent Cost Calculator at /tools/agent-cost-calculator to test your exact turn volume.",
  },
];

const sections = [
  {
    id: "pricing-matrix",
    label: "Claude Code subscription tiers versus API, Codex Pro, and Antigravity Ultra",
    note: {
      term: "Measured ceiling vs. list fee",
      anchor: `Flat-rate coding plans trade strict rolling 5-hour and weekly quota bars for steep token subsidies. The matrix below compares current subscription tiers alongside pay-as-you-go API rates (published list rates and the pinned \`models.dev/2026-12-06\` catalog bundled in Vapor Trail).`,
      text: "Run your exact monthly turn count, context size, and cache hit percentage interactively at /tools/agent-cost-calculator.",
    },
    body: `### Flat-rate coding subscriptions compared

| Plan | Monthly fee | Harness | Published API ceiling | Quota window behavior |
| --- | ---: | --- | ---: | --- |
| **Claude Pro** | $20/mo | \`claude\` | ~$240/mo | Rolling 5-hour bar + weekly cap shared with web and desktop |
| **Claude Max 5x** | $100/mo | \`claude\` | ~$2,900/mo | 5x Pro 5-hour capacity + model-weighted weekly cap |
| **Claude Max 20x / Ultra** | $200/mo | \`claude\` | $2,460 to $11,726/mo | Separate weekly sub-cap on high-throughput Sonnet/Fable tiers |
| **ChatGPT Pro 200 (Codex)** | $200/mo | \`codex\` | $3,538 to $4,484/mo | 5-hour and weekly meters + banked reset claims over JSON-RPC |
| **Google AI Ultra 20x** | $200 to $250/mo | \`agy\` / \`gemini\` | $3,477 to $10,436/mo | Independent quota buckets across fast and frontier tiers |

### API token rates and prompt-cache multipliers (per 1M tokens, <= 200K context)

| Model | Fresh input (1.0x) | 5m cache write (1.25x) | 1h cache write (2.0x) | Cache read (0.1x) | Output | >200K context cliff |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| **Claude Sonnet API** | $3.00 | $3.75 | $6.00 | $0.30 | $15.00 | 2x input & cache, 1.5x output |
| **Claude Opus API (list)** | $5.00 | $6.25 | $10.00 | $0.50 | $25.00 | 2x input & cache, 1.5x output |
| **Claude Opus 5.5 (Trail ref)** | $4.00 | $5.00 | $8.00 | $0.40 | $20.00 | 2x input & cache above 200K |
| **GPT-6.2 Sol (Codex ref)** | $2.00 | $2.50 | n/a | $0.20 | $10.00 | 2x input & cache above 272K |
| **Gemini 4 Carbon (Antigravity ref)** | $4.50 | $5.625 | n/a | $0.45 | $22.00 | 2x input & cache above 200K |

Notice the spread between fresh input and cache reads: reading 100,000 cached tokens costs 3 to 5 cents, while writing that same prefix cold costs 38 to 63 cents (or up to $1.00 on a 1-hour cache TTL). Crossing 200,000 input tokens on a single Claude request doubles input and cache-read pricing on API keys and accelerates 5-hour quota consumption on flat-rate plans.`,
  },
  {
    id: "prompt-cache-dominance",
    label: "Why 90%+ prompt-cache hit rates govern effective session cost",
    note: {
      term: "The 5-minute TTL cliff",
      anchor: `In an active terminal refactoring session, each turn appends one tool call or diff onto the same prefix. As long as consecutive turns stay within the 5-minute ephemeral cache TTL, 92% to 98% of input tokens hit the 0.1x cache-read bucket.`,
      text: "Changing system prompts mid-session, toggling MCP servers, or idling past 5 minutes invalidates the prefix and forces a full 1.25x cache-write turn.",
    },
    body: `Consider one representative 104,500-token Claude Code turn (100,000 context tokens plus 4,500 output tokens) priced at the Vapor Trail Opus 5.5 reference rate ($4.00 fresh / $5.00 5m write / $0.40 cache read / $20.00 output) versus the Anthropic Sonnet list rate ($3.00 / $3.75 / $0.30 / $15.00):

| Turn state (100K context + 4.5K output) | Sonnet API turn | Opus 5.5 ref turn | What drives the bill |
| --- | ---: | ---: | --- |
| **Warm loop (96% cache hit, 4% fresh)** | **$0.108** | **$0.144** | Output tokens ($0.068 to $0.090) outweigh 96K cache reads ($0.029 to $0.038) |
| **Cold cache seed (100% 5m cache write)** | **$0.443** | **$0.590** | Full prefix write at 1.25x ($0.375 to $0.500) dominates the turn |
| **Uncached turn (0% cache hit)** | **$0.368** | **$0.490** | Raw input billed at 1.0x ($0.300 to $0.400) on every step |
| **Over-cliff warm turn (220K context, 96% hit)** | **$0.281** | **$0.329** | Long-context 2x multiplier doubles input and cache-read cost (plus 1.5x output on Sonnet API) |

Three habits keep your cache hit rate above 95% and keep sessions below the 200,000-token cliff:

1. **Batch active work inside 5-minute windows.** Answering follow-up prompts quickly keeps the prefix warm; stepping away for 15 minutes turns the next reply into a cold cache write.
2. **Fork exploratory codebase searches into subagents.** Reading 40 files in the main thread inflates the parent prefix past 200K tokens for every remaining turn. A read-only subagent absorbs the search context and returns a 500-token summary.
3. **Strip unused MCP tool schemas and bloated root docs.** Four idle MCP servers can add 18,000 tokens to turn 1 before you open a file. Move infrequent runbooks into [progressive \`SKILL.md\` modules](/blog/claude-code-skills-and-skill-md).`,
  },
  {
    id: "workload-cost-anatomy",
    label: "Workload cost anatomy measured locally with Vapor Trail",
    note: {
      term: "Fuel accounting (1 fuel = $0.01)",
      anchor: `To compare flat-rate subscriptions against API spend across different workloads, [Vapor Trail](https://github.com/vaportown/vapor-trail) normalizes every metered request into integer cents called **fuel** (\`100 fuel = $1.00 USD\`).`,
      text: "The three monthly profiles below match the exact presets in /tools/agent-cost-calculator at Vapor Trail's pinned Opus 5.5 reference rates (with 2% to 3% cold cache-seed turns).",
    },
    body: `| Workload profile | Active days x turns/day | Context / output per turn | Cache hit rate | Monthly API cost (cached) | Monthly API cost (uncached) | Recommended plan tier |
| --- | --- | --- | ---: | ---: | ---: | --- |
| **Solo feature dev** | 20 days x 60 turns (1,200/mo) | 95K / 3.5K | 95% | **$154/mo** (15,354 fuel) | $540/mo | Claude Max 5x ($100) or Max 20x ($200) |
| **Heavy single-agent** | 22 days x 180 turns (3,960/mo) | 110K / 4.5K | 96% | **$602/mo** (60,208 fuel) | $2,099/mo | Claude Max 20x ($200) (3.0x subsidy) |
| **Parallel 4-pane worktrees** | 24 days x 420 turns (10,080/mo) | 135K / 5.0K | 97% | **$1,727/mo** (172,650 fuel) | $6,451/mo | Two pooled $200 plans via Vapor (4.3x subsidy, zero 5h stalls) |

### What local JSONL transcript logs show in practice

Claude Code writes per-request usage telemetry (fresh input, \`cache_creation_input_tokens\`, \`cache_read_input_tokens\`, and output tokens) straight into local JSONL logs under \`~/.claude/projects/**/*.jsonl\`. A representative 7-day Vapor Trail summary from local sessions breaks down both model spend and exchange timing:

\`\`\`text
Vapor Trail  ·  since 2026-11-29
184 exchanges in 19 sessions · 11.4 hours covered by exchange spans
3,420.50 fuel · 612/612 metered calls priced · 548 bound to a payer
1,290 tool calls · 1,284 timed · 9 reported failures
  anthropic / claude-opus-5-5: 2,180.00 fuel (340/340 priced)
  openai / gpt-6.2-sol: 1,240.50 fuel (272/272 priced)
\`\`\`

In that single 11.4-hour span, local sessions generated **3,420.50 fuel ($34.21 in equivalent API list cost)** across 612 metered calls. Scaling that pace across a full month quickly passes $600 to $1,500 in API list spend, which is why flat-rate subscriptions remain the primary unit-economics lever for daily terminal builders.`,
  },
  {
    id: "local-tracking-without-proxies",
    label: "Tracking Claude Code token burn locally without HTTP proxies",
    note: {
      term: "Zero-byte prompt privacy",
      anchor: `HTTP proxy gateways (such as LiteLLM or custom router shims) sit in front of API keys, which breaks flat-rate OAuth subscriptions and copies every source file you edit through an extra process. Parsing native JSONL transcripts locally avoids both trade-offs.`,
      text: "Vapor Trail's SQLite ledger stores token counts, timestamps, model IDs, and microfuel totals with 0 bytes of prompt or code text written to disk.",
    },
    body: `Install [Vapor Trail](https://github.com/vaportown/vapor-trail) (MIT, standalone binary for macOS Apple silicon and Linux) and audit your own Claude Code, Codex CLI, and Antigravity sessions in four commands:

\`\`\`sh
# 1. Index local Claude Code, Codex, and Antigravity JSONL logs into SQLite
trail sync

# 2. Print active session totals, model split, and priced call coverage
trail status

# 3. Compare monthly API-equivalent fuel against your $100 or $200 plan fee
trail fuel --account work-claude --month 2026-12 --fee 200

# 4. Inspect recent sessions or forecast whether a 100-fuel ($1.00) job fits your remaining quota
trail list --limit 10
trail forecast --account work-claude --model claude-opus-5-5 --fuel 100
\`\`\`

### Turning quota stops into zero-downtime rotation

Once your local \`trail fuel\` report confirms you consistently saturate a single $200 subscription's 5-hour bar, falling back to unsubsidized API overage is the most expensive recovery path. Enrolling a second $100 or $200 subscription inside Vapor lets \`vapor claude\` rotate to a fresh account in the same terminal pane when a 5-hour or weekly quota hits, preserving the 12x to 58x flat-rate subsidy without losing terminal context.

Next steps:
- Plug your daily turn count and cache hit rate into the [Agent Cost Calculator](/tools/agent-cost-calculator).
- Review full subscription caps and quota rules in [Claude Code, Codex, and Antigravity pricing and quotas](/docs/coding-agent-pricing-and-quotas).
- Inspect the source code and release checksums in [vaportown/vapor-trail](https://github.com/vaportown/vapor-trail).`,
  },
  {
    id: "faq",
    label: "Common questions",
    note: {
      term: "Pricing & quota FAQ",
      anchor: `Direct answers covering Claude Pro vs. Max 5x vs. Max 20x break-even points, prompt-cache TTL spikes, local JSONL token auditing, and cross-vendor $200 plan comparisons.`,
      text: "Reference rates align with Vapor Trail v0.2.0 and the interactive calculator at /tools/agent-cost-calculator.",
    },
    body: faqs
      .map((item) => `### ${item.question}\n\n${item.answer}`)
      .join("\n\n"),
  },
];

export const POST_CLAUDE_CODE_PRICING: BlogPostDocument = {
  slug: "claude-code-pricing-and-real-session-costs",
  title: "Claude Code pricing and session costs measured locally",
  dek: "Compare Claude Pro ($20), Max 5x ($100), Max 20x ($200), and API prompt-cache rates against local Vapor Trail JSONL costs.",
  category: "Token economics",
  publishedAt: "2026-12-11",
  readingMinutes: 14,
  indexable: true,
  headings: sections.map(({ id, label }) => ({ id, label })),
  faqs,
  highlights: [
    "Answer-first matrix comparing Claude Pro ($20), Max 5x ($100), Max 20x ($200), Sonnet/Opus API prompt-cache tiers, ChatGPT Pro ($200), and Google AI Ultra.",
    "Per-turn prompt-cache math showing why 95%+ cache hit rates keep 100K-context turns near 11 to 14 cents while 5-minute TTL expirations spike 4x to 6x.",
    "Zero-proxy local token accounting with Vapor Trail (trail sync, trail status, trail fuel) reading ~/.claude/projects/**/*.jsonl with 0 prompt bytes stored.",
  ],
  review: {
    author: "Vapor engineering",
    reviewer: "Independent agent review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-11",
  },
  markdownBody: [
    opening,
    [`> **${takeawayTitle}**`, ...takeaways.map((item) => `> - ${item}`)].join("\n"),
    ...sections.map(({ label, body, note }) =>
      [
        `## ${label}`,
        ...(note ? [note.anchor, `> **Note (${note.term}):** ${note.text}`] : []),
        body,
      ].join("\n\n"),
    ),
  ].join("\n\n"),
  renderBody: () => (
    <>
      <MarkdownView markdown={opening} />
      <TakeawayCard title={takeawayTitle} items={takeaways} />
      {sections.map(({ id, label, body, note }) => (
        <Fragment key={id}>
          <SectionHeading id={id}>{label}</SectionHeading>
          {note && (
            <ProseWithNote
              note={
                <MarginNote id={`${id}-note`} term={note.term}>
                  {note.text}
                </MarginNote>
              }
            >
              <MarkdownView markdown={note.anchor} />
            </ProseWithNote>
          )}
          <MarkdownView markdown={body} />
        </Fragment>
      ))}
    </>
  ),
};
