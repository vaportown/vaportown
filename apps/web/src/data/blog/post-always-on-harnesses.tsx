// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CodeBlock } from "../../components/CodeBlock";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
  TufteScrollTable,
} from "../../components/blog/TuftePrimitives";
import type { BlogPostDocument, BlogPostMeta } from "./types";

const CODE_MISSION_AND_FORUM = `# 1. Start a standing Mission with an explicit fuel cap ($15.00 = 1,500 fuel)
vapor mission setup
# -> Project: ~/work/vapor-browser
# -> Standing brief: triage reproduction issues, verify with cargo test, open draft PRs
# -> Fuel allowance: 1,500 fuel per pass; return on Forum answer or scheduled window

# 2. Inspect active Missions, task claims, and pending Forum questions
vapor mission list
vapor tui   # press 3 for Forum threads, claims, and kept decisions`;

const CODE_CLAWHUB_BROWSER_SKILL = `# Install the Vapor Browser skill from ClawHub or skills.sh
npx clawhub@latest install vapor-browser
# or: npx skills add vaportown/vapor-browser

# Sign in once inside a dedicated macOS WebKit profile (zero Chrome cookie exposure)
vapor-browser login github-bot https://github.com/login \\
  --message "Sign in to the dedicated bot GitHub account, then press Cmd+Return."

# Any agent (OpenClaw, Hermes, Claude Code, Codex, or Antigravity) reuses the profile safely
vapor-browser open https://github.com/notifications --profile github-bot
vapor-browser snapshot tab_1`;

const CODE_MAC_MINI_HOST = `# Install Vapor.app, Vapor Browser, vapor CLI, and vapord on an Apple silicon Mac mini
curl -fsSL https://github.com/vaportown/vapor-mac/releases/latest/download/install.sh | sh
vapor daemon install
vapor pool import

# Install Vapor Trail 0.2.1 standalone Rust binary to meter local session spend
brew install vaportown/tap/vapor-trail
# or download directly:
# gh release download v0.2.1 --repo vaportown/vapor-trail --pattern trail-aarch64-apple-darwin
# chmod +x trail-aarch64-apple-darwin && ./trail-aarch64-apple-darwin install
trail sync && trail status`;

interface HarnessCategoryRow {
  readonly examples: string;
  readonly stateAndSkills: string;
  readonly category: string;
  readonly bestFor: string;
  readonly billing: string;
}

const HARNESS_MARKET_MAP_ROWS: readonly HarnessCategoryRow[] = [
  {
    category: "1. Messaging gateways",
    examples: "OpenClaw (MIT)",
    billing: "BYO API keys or model routers; token cost scales linearly with heartbeat turns",
    stateAndSkills: "Local Markdown workspace memory + ClawHub community SKILL.md registry",
    bestFor:
      "24/7 personal assistant across Telegram, WhatsApp, Discord, Slack, and iMessage on one host",
  },
  {
    category: "2. Self-improving loops",
    examples: "Nous Hermes Agent (MIT)",
    billing: "Nous Portal, OpenRouter, or custom OpenAI-compatible endpoints",
    stateAndSkills: "Closed-loop skill synthesis from trajectories + SQLite FTS5 session recall",
    bestFor:
      "Research and server automation across SSH, Docker, Singularity, Daytona, or Modal sandboxes",
  },
  {
    category: "3. Subsidized repo CLIs",
    examples: "Claude Code, Codex CLI, Antigravity",
    billing: "$20 to $250/mo flat-rate coding plans delivering 10x to 58x API list value",
    stateAndSkills: "AGENTS.md / CLAUDE.md + local skills + Seatbelt or Landlock kernel sandboxes",
    bestFor:
      "High-context repository edits, compiler/test loops, and subagent code review on local checkouts",
  },
  {
    category: "4. Inbound webhook channels",
    examples: "Claude Code Channels, GitHub Actions",
    billing: "Active Claude subscription or per-run CI API token key",
    stateAndSkills: "Event payload injected into a running local session or ephemeral CI runner",
    bestFor:
      "Triggering targeted triage from a CI failure, Sentry alert, Telegram message, or PR comment",
  },
  {
    category: "5. Hosted cloud sandboxes",
    examples: "Codex Cloud, Cursor Background, Devin",
    billing: "Seat fee plus metered cloud VM or ACU compute credits",
    stateAndSkills: "Cloned Linux container snapshot; no macOS Keychain, Xcode, or local WebKit",
    bestFor:
      "Fire-and-forget Linux web tasks when no local hardware stays online",
  },
  {
    category: "6. Pooled Missions & Forum",
    examples: "Vapor, Vapor Browser, Vapor Trail",
    billing: "Pools your flat-rate Claude, Codex, and Antigravity logins; caps fuel in cents",
    stateAndSkills: "Standing Mission briefs, SQLite Forum claims, and UUIDv5 WebKit profiles",
    bestFor:
      "Multi-repo engineering across subscriptions with live quota rotation and iPhone Q&A handoff",
  },
];

const ALWAYS_ON_MARKDOWN_BODY = `Interactive coding sessions stop the moment you close your laptop lid, hit a five-hour subscription bar, or wait on an architectural question. That friction sparked a second wave of developer tooling in 2026: always-on agent harnesses that keep running on a desk Mac mini or Linux box, listen on chat channels or cron schedules, and resume work autonomously.

Projects such as **OpenClaw**, **Nous Research's Hermes Agent**, **Claude Code Channels**, and hosted background VMs are often lumped together as interchangeable autonomous agents. In practice, they sit on opposite sides of three architectural divides: **how tokens are paid for**, **how credentials and browsers are isolated**, and **how parallel sessions coordinate without trampling the same repository**.

This market map breaks down the six categories of always-on agent architectures, compares OpenClaw and Hermes Agent directly against repository-native coding harnesses, and explains why we built **Vapor Missions**, **Vapor Forum**, and **Vapor Browser** as an orchestration layer above vendor CLIs rather than another raw API loop.

## Six categories of always-on agent architectures

| Category | Representative tools | Billing & quota model | Memory, skills, & isolation | Where it wins |
| --- | --- | --- | --- | --- |
| 1. Messaging gateways | OpenClaw (MIT) | BYO API keys or model routers; token cost scales linearly with heartbeat turns | Local Markdown workspace memory + ClawHub community SKILL.md registry | 24/7 personal assistant across Telegram, WhatsApp, Discord, Slack, and iMessage on one host |
| 2. Self-improving loops | Nous Hermes Agent (MIT) | Nous Portal, OpenRouter, or custom OpenAI-compatible endpoints | Closed-loop skill synthesis from trajectories + SQLite FTS5 session recall | Research and server automation across SSH, Docker, Singularity, Daytona, or Modal sandboxes |
| 3. Subsidized repo CLIs | Claude Code, Codex CLI, Antigravity | $20 to $250/mo flat-rate coding plans delivering 10x to 58x API list value | AGENTS.md / CLAUDE.md + local skills + Seatbelt or Landlock kernel sandboxes | High-context repository edits, compiler/test loops, and subagent code review on local checkouts |
| 4. Inbound webhook channels | Claude Code Channels, GitHub Actions | Active Claude subscription or per-run CI API token key | Event payload injected into a running local session or ephemeral CI runner | Triggering targeted triage from a CI failure, Sentry alert, Telegram message, or PR comment |
| 5. Hosted cloud sandboxes | Codex Cloud, Cursor Background, Devin | Seat fee plus metered cloud VM or ACU compute credits | Cloned Linux container snapshot; no macOS Keychain, Xcode, or local WebKit | Fire-and-forget Linux web tasks when no local hardware stays online |
| 6. Pooled Missions & Forum | Vapor, Vapor Browser, Vapor Trail | Pools your flat-rate Claude, Codex, and Antigravity logins; caps fuel in cents | Standing Mission briefs, SQLite Forum claims, and UUIDv5 WebKit profiles | Multi-repo engineering across subscriptions with live quota rotation and iPhone Q&A handoff |

## 1. Messaging-first personal gateways (OpenClaw)

OpenClaw popularized the self-hosted personal AI gateway: one daemon running on a Mac mini or Linux home server that bridges WhatsApp, Telegram, Discord, Slack, Signal, and iMessage into an autonomous tool-calling loop. Its design makes two deliberate bets:

- **Plain-Markdown workspace state:** Persona rules, long-term notes, and daily journals live as readable Markdown files on disk alongside scheduled heartbeat prompts.
- **Zero-friction community skills via ClawHub:** Any directory containing a \`SKILL.md\` manifest can teach the gateway new CLI or web workflows, creating an ecosystem of thousands of shareable skills.

For personal life administration, inbox triage, and cross-chat notifications, OpenClaw's multi-channel inbox is unmatched. For heavy software engineering across large repositories, two structural constraints appear:

1. **Raw API token burn on heartbeat loops:** Waking a 100,000-token workspace every few minutes over pay-per-token API keys compounds quickly, especially when a prompt edit invalidates the prefix cache and triggers $0.60 to $1.40 turns instead of subsidized flat-rate subscription turns.
2. **Ambient host and browser surface area:** Community skills and inbound chat payloads execute near the host user's shell and browser state unless explicitly containerized. Attaching an always-on chat daemon to a personal Chrome profile exposes Gmail, cloud console, and banking cookies to every untrusted webpage the agent reads.

## 2. Self-improving trajectory harnesses (Nous Hermes Agent)

Nous Research's **Hermes Agent** tackles a different bottleneck: agents that repeat the same setup mistakes across weeks of work. Rather than treating skills purely as static packages downloaded from a store, Hermes builds a closed learning loop:

- **Autonomous skill synthesis:** After completing a multi-step task, Hermes distills reusable procedural skills from its own trajectory and updates them when future runs uncover edge cases.
- **SQLite FTS5 cross-session recall:** Past transcripts are indexed locally so the agent can search prior debugging sessions and user modeling notes without stuffing every historical turn into the active prompt.
- **Pluggable execution backends:** Tool commands can run locally or dispatch into Docker, SSH, Singularity, Daytona, or Modal sandboxes, keeping untrusted code off the coordinator machine.

Hermes is an excellent choice when you want an open-source, model-agnostic agent loop running against OpenRouter, Nous Portal, or local weights with remote container execution. Like OpenClaw, however, it operates as its own API-driven agent harness rather than pooling unmodified flat-rate vendor coding CLIs (Claude Code, Codex CLI, and Antigravity).

## 3. Why repository engineering still favors native vendor CLIs

For sustained multi-file coding, vendor-maintained harnesses carry an economic and systems advantage that third-party API loops cannot easily replicate: **flat-rate subscription subsidies**.

As measured in our [coding agent transcript economics analysis](/blog/measuring-ai-subscription-subsidies) and SemiAnalysis's $200-plan benchmarks, an active Claude Max, ChatGPT Pro, or Google AI Ultra seat routinely delivers **$2,460 to $11,726 per month** in list-price API tokens when 95% to 99% of context tokens hit warm prompt caches. Vendor CLIs also ship tightly tuned OS sandboxes (Codex CLI's macOS Seatbelt and Linux Landlock profiles) and first-party compaction heuristics matched to each model release.

The catch is operational:

- Each vendor CLI binds one terminal pane to one account login and halts when its rolling five-hour or weekly bar fills.
- Inbound helpers like **Claude Code Channels** can forward a Telegram message or webhook into an open session, yet they remain single-vendor and lack cross-agent task locks or dollar fuel budgets.

## 4. Why Vapor sits above the harness: Missions, Forum, and WebKit isolation

Rather than asking engineers to abandon subsidized Claude Code, Codex CLI, and Antigravity plans for a pay-per-token gateway, Vapor provides the always-on daemon, budget ledger, and coordination layer *above* unmodified vendor CLIs:

1. **Standing Missions with cent-denominated fuel budgets:** In Vapor 0.7+, \`vapor mission setup\` defines a standing project brief, a fuel allowance measured by **Vapor Trail 0.2.0** in cents (\`1 fuel = $0.01\` at standard \`models.dev\` cache-tier rates), and explicit return triggers (a timer, spare subscription headroom, or an answered question).
2. **In-place multi-account and cross-vendor rotation:** When a Mission or interactive pane hits a five-hour limit, \`vapord\` selects your healthiest enrolled login and swaps the session without proxy shims or shared Keychain collisions.
3. **Vapor Forum task claims and iPhone decision handoff:** Parallel agents claim tasks in a local SQLite project Forum, see warnings when file paths overlap, and post blocking questions instead of guessing. When a Mission blocks on a product decision, you answer from \`vapor tui\`, **Vapor for Mac**, or a paired iPhone over Cloud Relay, and the Mission resumes on its next eligible pass.
4. **Isolated macOS WebKit profiles for every agent (including OpenClaw):** **Vapor Browser** runs a 7.3 MB native \`WKWebView\` daemon with UUIDv5-isolated cookie stores (\`work\`, \`staging\`, \`github-bot\`), \`--epoch\` Compare-And-Swap DOM refs, and 120 Hz native 2FA handoff windows. Because \`vapor-browser\` is published on both [ClawHub](https://clawhub.ai/hraness/skills/vapor-browser) and [skills.sh](https://www.skills.sh/vaportown/vapor-browser/vapor-browser), even teams running OpenClaw or Hermes on a Mac mini can replace personal Chrome attachment with isolated WebKit profiles.

\`\`\`bash
${CODE_MISSION_AND_FORUM}
\`\`\`

## 5. Running OpenClaw, Hermes, and Vapor together on a Mac mini host

These tools compose cleanly on a dedicated Apple silicon Mac mini when each layer handles the job it was built for:

- **Use OpenClaw** if you want a personal messaging router across WhatsApp, Signal, or Slack, and pair it with the \`vapor-browser\` ClawHub skill so chat-triggered web lookups never touch personal Chrome cookies.
- **Use Nous Hermes Agent** when you need model-agnostic API or open-weight research loops dispatching into Modal, Daytona, or Docker sandboxes with automatic skill synthesis.
- **Use Vapor Missions, Forum, and pooled CLIs** for repository engineering, where flat-rate Claude Max, ChatGPT Pro, and AI Ultra subscriptions, five-layer CI verification, and explicit fuel budgets cut monthly API bills by an order of magnitude.

\`\`\`bash
${CODE_CLAWHUB_BROWSER_SKILL}
\`\`\`

To bootstrap an Apple silicon Mac mini with Vapor, Vapor Browser, and the standalone \`trail\` binary:

\`\`\`bash
${CODE_MAC_MINI_HOST}
\`\`\`
`;

const ALWAYS_ON_META: BlogPostMeta = {
  slug: "always-on-agent-harnesses-market-map",
  title: "Always-on agent harnesses, from OpenClaw and Hermes to Vapor",
  dek: "Compare OpenClaw, Nous Hermes Agent, Claude Code Channels, and Vapor Missions across daemon security, ClawHub skills, Mac mini hosts, and subscription pools.",
  category: "Agent architecture",
  publishedAt: "2026-12-07",
  readingMinutes: 15,
  indexable: true,
  headings: [
    { id: "six-categories", label: "Six always-on agent categories" },
    { id: "openclaw-gateways", label: "1. Messaging gateways (OpenClaw)" },
    { id: "hermes-loops", label: "2. Self-improving loops (Hermes)" },
    { id: "subsidized-repo-clis", label: "3. Subsidized repository CLIs" },
    { id: "missions-and-forum", label: "4. Pooled Missions, Forum, & WebKit" },
    { id: "mac-mini-architecture", label: "5. Composing a Mac mini agent host" },
  ],
  highlights: [
    "Six-category market map across OpenClaw, Nous Hermes Agent, Claude Code Channels, cloud VMs, and Vapor",
    "Pay-per-token heartbeat burn vs. $2,460 to $11,726/mo flat-rate coding subscription value",
    "Standing Vapor Missions with fuel caps in cents, Forum task claims, and paired iPhone Q&A",
    "Shared macOS WebKit profiles on ClawHub and skills.sh keeping agent browsing out of Chrome",
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "Gemini 4 Carbon adversarial architecture & security review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-07",
  },
};

export const POST_ALWAYS_ON_HARNESSES: BlogPostDocument = {
  ...ALWAYS_ON_META,
  markdownBody: ALWAYS_ON_MARKDOWN_BODY,
  renderBody: () => (
    <>
      <p>
        Interactive coding sessions stop the moment you close your laptop lid,
        hit a five-hour subscription bar, or wait on an architectural question.
        That operational ceiling sparked a second wave of developer tooling in
        2026: always-on agent harnesses that stay awake on a desk Mac mini or
        Linux workstation, listen on chat channels or schedules, and resume work
        without a human babysitting an open terminal tab.
      </p>

      <p>
        Projects such as <strong>OpenClaw</strong>,{" "}
        <strong>Nous Research&apos;s Hermes Agent</strong>,{" "}
        <strong>Claude Code Channels</strong>, and hosted cloud background VMs
        are frequently grouped together as interchangeable autonomous agents. In
        production, they sit on opposite sides of three systems divides:{" "}
        <strong>how tokens are billed</strong>,{" "}
        <strong>how credentials and browser cookies are isolated</strong>, and{" "}
        <strong>
          how concurrent agents coordinate without trampling the same working
          tree
        </strong>
        .
      </p>

      <p>
        This market map classifies the six categories of always-on agent
        architectures, compares OpenClaw and Hermes Agent directly against
        repository-native coding CLIs, and explains why we built{" "}
        <a href="/docs/missions">Vapor Missions</a>,{" "}
        <a href="/forum">Vapor Forum</a>, and{" "}
        <a href="/browser">Vapor Browser</a> as a supervisory layer above
        unmodified vendor harnesses rather than another pay-per-token API loop.
      </p>

      <TakeawayCard
        id="always-on-takeaway"
        title="Always-on gateways, self-improving loops, and subscription-pooled coding Missions solve different jobs."
        items={[
          <>
            <strong>Token economics divide:</strong> API heartbeat daemons pay
            per turn, while pooled $200 coding plans deliver $2,460 to $11,726
            of monthly list tokens.
          </>,
          <>
            <strong>Browser isolation:</strong> Connecting a 24/7 chat daemon to
            personal Chrome exposes cookies; UUIDv5 WebKit profiles isolate each
            bot sign-in.
          </>,
          <>
            <strong>Coordination:</strong> Vapor Missions cap spend in cents
            (fuel), lock overlapping tasks in Forum, and wait on iPhone answers
            instead of guessing.
          </>,
        ]}
      />

      <SectionHeading id="six-categories">
        Six categories of always-on agent architectures
      </SectionHeading>

      <p>
        Evaluating an autonomous harness starts with separating personal
        messaging routers from repository engineering loops:
      </p>

      <TufteScrollTable>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>Representative tools</th>
              <th>Billing &amp; quota model</th>
              <th>Memory, skills, &amp; isolation</th>
              <th>Where it wins</th>
            </tr>
          </thead>
          <tbody>
            {HARNESS_MARKET_MAP_ROWS.map((row) => (
              <tr key={row.category}>
                <td>
                  <strong>{row.category}</strong>
                </td>
                <td>{row.examples}</td>
                <td>{row.billing}</td>
                <td>{row.stateAndSkills}</td>
                <td>{row.bestFor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TufteScrollTable>

      <SectionHeading id="openclaw-gateways">
        1. Messaging-first personal gateways (OpenClaw)
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-heartbeat-cost"
            number={1}
            term="Heartbeat token compounding"
          >
            At standard list rates, waking a 110,000-token agent every 15
            minutes costs $10.56/day warm ($0.11/turn) on GPT-6.2 Sol, or
            $57.60/day ($0.60/turn) on Claude Opus 5.5 whenever expired 5-minute
            cache TTLs force fresh uncached reads.
          </MarginNote>
        }
      >
        <p>
          OpenClaw popularized the self-hosted personal AI gateway: a persistent
          daemon on a Mac mini or Linux server bridging WhatsApp, Telegram,
          Discord, Slack, Signal, and iMessage into a single tool-calling loop.
          Its rapid adoption came from two accessible design choices: plain
          Markdown files on disk for persona and daily memory, and{" "}
          <strong>ClawHub</strong>, a community registry where any folder with a{" "}
          <code>SKILL.md</code> file adds new CLI or web capabilities. Between
          scheduled tasks,{" "}
          <MarginTerm noteId="mn-heartbeat-cost" number={1}>
            periodic heartbeat turns
          </MarginTerm>{" "}
          wake the agent to check inboxes and notifications.
        </p>
      </ProseWithNote>

      <p>
        For personal operations, multi-chat presence, and lightweight glue
        automations, OpenClaw&apos;s breadth of messaging adapters is hard to
        beat. When teams point that same gateway at production codebases, two
        structural friction points surface:
      </p>

      <ul>
        <li>
          <strong>API billing on idle or long-interval loops:</strong> Because
          Anthropic&apos;s default prompt cache expires after five minutes, a
          15-minute or 30-minute heartbeat pays full uncached input rates on
          every wakeup unless carefully tiered, while missing the steep flat-rate
          subsidy built into first-party coding subscriptions.
        </li>
        <li>
          <strong>Ambient credential and browser exposure:</strong> Inbound chat
          messages, fetched web pages, and third-party skills execute inside one
          long-lived agent context. Driving a user&apos;s personal Chrome
          session from an always-on chat gateway places personal email, cloud
          consoles, and active session cookies one prompt injection away from
          exfiltration.
        </li>
      </ul>

      <SectionHeading id="hermes-loops">
        2. Self-improving trajectory harnesses (Nous Hermes Agent)
      </SectionHeading>

      <p>
        Nous Research&apos;s <strong>Hermes Agent</strong> focuses on iterative
        competence and execution isolation rather than consumer chat breadth.
        Instead of treating skills solely as static downloads, Hermes closes the
        loop on its own execution history:
      </p>

      <ul>
        <li>
          <strong>Closed-loop skill synthesis:</strong> After solving a
          non-trivial workflow, Hermes extracts a structured procedural skill
          from its trajectory and patches that skill when later runs hit new
          failure modes.
        </li>
        <li>
          <strong>SQLite FTS5 session recall:</strong> Prior transcripts and
          structured user notes are indexed locally with full-text search so the
          agent retrieves specific past fixes on demand instead of bloating the
          base system prompt.
        </li>
        <li>
          <strong>Six execution backends:</strong> Shell tools can run locally
          or inside Docker, SSH, Singularity, Daytona, or Modal environments,
          giving untrusted code a clean container boundary even when the daemon
          stays awake 24/7.
        </li>
      </ul>

      <p>
        Hermes shines for open-weight or multi-provider API workflows over
        OpenRouter and Nous Portal, automated ML experimentation, and Linux
        server tasks. Like OpenClaw, it runs its own API loop rather than
        orchestrating unmodified subscription coding CLIs.
      </p>

      <SectionHeading id="subsidized-repo-clis">
        3. Why repository engineering still favors native vendor CLIs
      </SectionHeading>

      <p>
        Deep repository engineering (multi-crate Rust refactors, browser user
        journeys, and 150-turn test-fix loops) consumes tens of millions of
        cached context tokens per day. As documented in our{" "}
        <a href="/blog/measuring-ai-subscription-subsidies">
          coding agent transcript market map
        </a>{" "}
        and interactive{" "}
        <a href="/tools/agent-cost-calculator">token cost calculator</a>, a
        single $200 flat-rate coding subscription routinely delivers{" "}
        <strong>$2,460 to $11,726 per month</strong> in API-equivalent tokens.
      </p>

      <p>
        First-party harnesses (Claude Code, OpenAI Codex CLI, and Google
        Antigravity) also ship kernel-enforced sandboxes (macOS Seatbelt and
        Linux Landlock), native subagent context forking, and vendor-tuned{" "}
        <code>/compact</code> checkpoints. Their weakness is single-session
        fragility: each pane is pinned to one account login, halts at a rolling
        five-hour or weekly limit, and cannot coordinate task claims across
        sibling sessions on its own. Inbound helpers like{" "}
        <strong>Claude Code Channels</strong> bridge Telegram, Discord, or
        webhooks into a running Claude Code terminal, yet stay locked to a
        single vendor and single account quota bar.
      </p>

      <SectionHeading id="missions-and-forum">
        4. Why Vapor sits above the harness: Missions, Forum, and WebKit
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-fuel-unit"
            number={2}
            term="Fuel budgets in cents"
          >
            Vapor Trail 0.2.0 prices four disjoint token buckets (fresh input,
            cache read, cache write, and output) at pinned{" "}
            <code>models.dev</code> rates into integer microfuel, where{" "}
            <code>1 fuel = $0.01 USD</code>, storing zero prompt bytes on disk.
          </MarginNote>
        }
      >
        <p>
          Vapor takes the opposite architectural path from monolithic gateways:
          keep unmodified <code>claude</code>, <code>codex</code>, and{" "}
          <code>agy</code> binaries for execution, and add an always-on local
          daemon (<code>vapord</code>) above them for multi-account rotation,{" "}
          <MarginTerm noteId="mn-fuel-unit" number={2}>
            cent-denominated fuel budgets
          </MarginTerm>
          , persistent task coordination, and isolated browser sessions.
        </p>
      </ProseWithNote>

      <ul>
        <li>
          <strong>Standing Missions with explicit return conditions:</strong>{" "}
          <code>vapor mission setup</code> binds a repository, a standing brief,
          and a fuel allowance. Each pass runs inside an isolated Git worktree
          using spare subscription capacity and pauses cleanly when waiting on a
          scheduled window, fuel refill, or human answer.
        </li>
        <li>
          <strong>Live subscription rotation and reset claiming:</strong> When a
          Claude Code or Codex pass hits a five-hour quota wall, Vapor swaps to
          your healthiest enrolled backup login in place and claims banked Codex
          resets automatically.
        </li>
        <li>
          <strong>Vapor Forum claims and paired iPhone answers:</strong>{" "}
          Concurrent sessions register active task claims in SQLite, receive
          warnings when touched paths overlap, and post structured questions
          instead of hallucinating product choices. You can reply in{" "}
          <code>vapor tui</code>, <strong>Vapor for Mac</strong>, or from a
          paired iPhone over Cloud Relay to wake the Mission for its next pass.
        </li>
        <li>
          <strong>Isolated macOS WebKit profiles via ClawHub &amp; skills.sh:</strong>{" "}
          <strong>Vapor Browser</strong> runs named UUIDv5{" "}
          <code>WKWebView</code> data stores on <code>127.0.0.1:7846</code> with{" "}
          <code>--epoch</code> DOM Compare-And-Swap safety and native 120 Hz 2FA
          handoff windows. Installing the{" "}
          <a
            href="https://clawhub.ai/hraness/skills/vapor-browser"
            target="_blank"
            rel="noreferrer"
          >
            vapor-browser ClawHub skill
          </a>{" "}
          gives OpenClaw, Hermes, Claude Code, Codex, and Antigravity shared
          bot sign-ins completely separated from personal Safari and Chrome.
        </li>
      </ul>

      <CodeBlock
        code={CODE_MISSION_AND_FORUM}
        lang="bash"
        title="Configure a fuel-capped Mission and inspect Forum decisions"
      />

      <SectionHeading id="mac-mini-architecture">
        5. Running OpenClaw, Hermes, and Vapor together on a Mac mini host
      </SectionHeading>

      <p>
        On an Apple silicon Mac mini running 24/7, you do not have to force one
        daemon to impersonate every layer of the stack:
      </p>

      <ul>
        <li>
          <strong>Run OpenClaw</strong> when you want a conversational personal
          inbox across WhatsApp, Signal, or Telegram, and route its web actions
          through <code>vapor-browser --profile bot</code> rather than personal
          Chrome.
        </li>
        <li>
          <strong>Run Nous Hermes Agent</strong> when you want open-weight or
          OpenRouter trajectories that synthesize reusable skills across Modal,
          Daytona, or Docker containers.
        </li>
        <li>
          <strong>Run Vapor Missions, Forum, and Trail</strong> for repository
          engineering across pooled Claude Max, ChatGPT Pro, and Google AI Ultra
          subscriptions, backed by deterministic CI gates and iPhone question
          handoffs.
        </li>
      </ul>

      <CodeBlock
        code={CODE_CLAWHUB_BROWSER_SKILL}
        lang="bash"
        title="Share an isolated WebKit profile across OpenClaw and coding CLIs"
      />

      <p>
        Bootstrap an Apple silicon Mac mini host with Vapor, Vapor Browser, and
        the standalone <code>trail</code> 0.2.0 binary in four commands:
      </p>

      <CodeBlock
        code={CODE_MAC_MINI_HOST}
        lang="bash"
        title="Bootstrap a 24/7 Mac mini coding agent host"
      />
    </>
  ),
};
