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

const opening = `Most coding agent pull request guides assume every repository lives on public \`github.com\` and that a live agent can sit inside \`gh pr checks --watch\` until green. Both assumptions break in production engineering teams. Repositories live on self-hosted GitLab with nested subgroups, Bitbucket Data Center, Forgejo or Gitea on Codeberg and private servers, Azure DevOps Repos, SourceHut (\`sr.ht\`) mailing lists, Gerrit Code Review (GoogleSource, AOSP, Wikimedia, Qt), Phabricator and Phorge Differential, Tangled (ATProto), AWS CodeCommit, and GitHub Enterprise Server. Meanwhile, long-lived change requests and upstream dependency fixes stay open for days across daemon restarts and finished sessions.

Vapor ships multi-forge change-request automation directly inside \`vapor\` and \`vapord\`, covering **10 Git forge families**: **GitHub (and GitHub Enterprise Server)**, **GitLab (Cloud and self-managed, including nested subgroups)**, **Bitbucket (Cloud REST 2.0 and Data Center REST 1.0)**, **Forgejo / Gitea / Gogs (Codeberg and self-hosted)**, **Azure DevOps Repos (Cloud and Server)**, **SourceHut (\`sr.ht\` / \`src.ht\`)**, **Gerrit Code Review**, **Phabricator / Phorge Differential**, **Tangled (ATProto)**, and **AWS CodeCommit**.

Every change-request surface in Vapor shares the same multi-forge core. Short-lived CI landing (\`vapor land\`) watches a pushed commit and merges safely when checks pass. Long-lived pull request shepherding (\`vapor prs\`) tracks internal and external upstream change requests across days, persists ground-truth revival packets when the original session ended, and triggers post-merge follow-up work once an upstream change lands. Courteous cross-session messaging (\`vapor msg send --mode btw\`) delivers alerts and agent-to-agent questions over \`/btw\` side chat so live coding sessions never get hijacked mid-turn.`;

const takeawayTitle = "10-forge PR automation built into vapor and vapord";
const takeaways = [
  "Ten Git forge families from one Rust core: GitHub/GHE, GitLab (nested subgroups), Bitbucket (Cloud & Data Center), Forgejo/Gitea/Codeberg, Azure DevOps Repos, SourceHut (sr.ht), Gerrit Code Review, Phabricator/Phorge, Tangled, and AWS CodeCommit (run `vapor prs forges` to inspect).",
  "Two complementary surfaces: vapor land watches one pushed change request up to 24 hours and queues or performs the merge when checks pass; vapor prs tracks long-lived internal and external upstream change requests across daemon restarts with post-merge follow-ups and SQLite ground-truth revival packets.",
  "Hardened security boundaries: DNS-validated SSRF IP filtering, ambient-token host scoping (VAPOR_FORGE_HOSTS / *_HOST), and courteous /btw side-chat messaging (vapor msg) that never interpolates raw reviewer text or CI logs into typed prompts.",
];

const faqs: readonly BlogFaqItem[] = [
  {
    question: "Which Git forges does Vapor support for PR automation and CI landing?",
    answer:
      "Vapor supports 10 Git forge families across both vapor prs (PR Shepherd) and vapor land (CI watcher and merge automation): GitHub and GitHub Enterprise Server, GitLab Cloud and self-managed (including nested subgroups), Bitbucket Cloud (REST 2.0) and Data Center (REST 1.0), Forgejo / Gitea / Gogs (including Codeberg), Azure DevOps Repos and Server, SourceHut (lists.sr.ht patchsets), Gerrit Code Review (GoogleSource, AOSP, self-hosted), Phabricator / Phorge Differential (D<n> revisions), Tangled (ATProto), and AWS CodeCommit. Run vapor prs forges or vapor land --forges to inspect exact per-forge capabilities.",
  },
  {
    question: "How does Vapor handle email-patch, Gerrit, Phabricator, and non-numeric forges like Radicle?",
    answer:
      "SourceHut (lists.sr.ht GraphQL) tracks patchset status and revivals, while Phabricator / Phorge (Conduit Differential + Harbormaster buildables) tracks revision state and CI builds; final landing stays local via hut / git am or arc land. Gerrit uses REST with XSSI prefix stripping, Checks API or Verified labels, and revision-pinned Submit API. Non-numeric or local-only forges such as Radicle (40-hex OID peer-to-peer patches) and Fossil are documented explicitly as outside the numeric change-request schema.",
  },
  {
    question: "What is the difference between vapor land and vapor prs?",
    answer:
      "vapor land handles short-lived CI landing for up to 24 hours on a pushed PR or MR so the coding session can end its turn instead of polling checks; it reports failing checks or merge conflicts and merges once required checks pass. vapor prs is a durable background PR shepherd in vapord that tracks internal and external upstream PRs or MRs across days and daemon restarts, persists ground-truth revival packets when the original session ended, and triggers post-merge follow-up work when an upstream fix merges.",
  },
  {
    question: "How does vapor msg send --mode btw avoid interrupting an active Claude Code or Codex session?",
    answer:
      "vapord tracks four inbox readiness states: idle_prompt, turn_done_background_running, actively_working, and human_active. In btw mode (the default), messages are prefixed with /btw Vapor: so harnesses answer in side chat without derailing the active turn while the composer is empty and the person is quiet. If a wrapper reports supports_btw=false, vapord falls back to main_turn at the next idle prompt, and all delivery pauses whenever human_active is true.",
  },
  {
    question: "What happens if an upstream PR or MR merges days after the coding session ended?",
    answer:
      "When you register an external upstream PR or MR with vapor prs track <url> --external --followup-repo <repo> --followup-goal \"...\", vapord continues sweeping it every 15 minutes across restarts. If the original session has ended, vapord writes a durable RevivalPacket to SQLite before marking the event notified. Inspect packets with vapor prs revivals and acknowledge them with vapor prs ack <event-key>. Every revival packet instructs the resumed or fresh session to inspect current main first to verify whether the work is still relevant or already superseded before writing code.",
  },
  {
    question: "How does Vapor protect forge tokens and prevent prompt injection from pull request comments and CI logs?",
    answer:
      "vapord rejects IP literals, localhost, non-443 ports, and private/loopback DNS resolutions before connecting, and only attaches ambient environment tokens to each forge's canonical SaaS host or hosts explicitly allowlisted via VAPOR_FORGE_HOSTS or *_HOST. Neither vapor land nor vapor prs ever interpolates raw reviewer comments, PR titles, labels, or CI log lines into typed prompts; reviewer alerts point the session to inspect comments via its forge CLI or URL as untrusted data.",
  },
  {
    question: "How does merge and cancel recall differ across the 10 supported Git forges?",
    answer:
      "GitHub (auto-merge), GitLab (Merge When Pipeline Succeeds / auto-merge), and Azure DevOps (auto-complete) support native queued merges that vapor land --cancel can recall directly on the forge. Bitbucket (with pre-merge SHA verification), Forgejo / Gitea, Gerrit (revision-pinned Submit API), and AWS CodeCommit (squash merge via aws CLI) merge once checks or approval rules pass. SourceHut (email patchsets), Phabricator / Phorge (local arc land), and Tangled stay watch-only in vapor land.",
  },
];

const sections = [
  {
    id: "why-github-only-breaks",
    label: "Why GitHub-only PR automation breaks real engineering teams",
    note: {
      term: "Multi-forge URL parser",
      anchor: `Coding agents like Claude Code, Codex CLI, and Antigravity are already used heavily across non-GitHub repositories: GitLab self-managed instances with deeply nested group hierarchies (\`org/platform/services/billing\`), Bitbucket Data Center behind corporate VPNs, Forgejo and Gitea on Codeberg or private servers, and Azure DevOps Repos (\`org/project/_git/repo\`). Yet almost every off-the-shelf PR bot or agent skill hardcodes \`github.com\` URLs and \`gh\` subcommands.`,
      text: "Vapor validates DNS hostnames (port 443 only, no IP literals or localhost) and per-forge repository paths across all 10 forge families in a pure zero-I/O Rust module before running any forge call.",
    },
    body: `Hardcoding GitHub creates three immediate failures for multi-agent engineering teams:

1. **Silent lock-out on enterprise and open-source forges:** A team running Claude Code against self-managed GitLab, Bitbucket Data Center, Forgejo, or Azure DevOps Repos cannot hand a merge request to a GitHub-only watcher without writing brittle shell glue per repo.
2. **Wasted context polling CI:** Leaving an agent blocked in a foreground \`gh pr checks --watch\` or \`glab ci view\` loop keeps a terminal pane occupied, stalls subscription rotation, and fails silently when a PR hits merge conflicts that prevent CI from starting.
3. **Dropped multi-day follow-ups and hijacked turns:** Upstream bug fixes take days to review. By the time a maintainer comments or merges the upstream PR, the local coding session is gone, or another active session gets interrupted mid-refactor by a raw prompt injection pasted into stdin.

Vapor addresses all three inside \`vapord\` with one shared multi-forge engine powering both \`vapor land\` and \`vapor prs\`, paired with courteous \`/btw\` session messaging (\`vapor msg\`).`,
  },
  {
    id: "forge-coverage-matrix",
    label: "Forge coverage matrix across vapor prs and vapor land",
    note: {
      term: "Per-forge capability boundaries",
      anchor: `Every row in the matrix below mirrors \`FORGE_COVERAGE_MATRIX\` in Vapor's Rust core. Rather than pretending every forge exposes identical APIs, Vapor documents exact native CLI, token, log-tail, and merge-recall differences per forge.`,
      text: "URL auto-detection inspects standard SaaS hosts (github.com, gitlab.com, bitbucket.org, codeberg.org, dev.azure.com, lists.sr.ht, *.googlesource.com, reviews.freebsd.org, tangled.org, *.console.aws.amazon.com) plus self-hosted URL patterns, and accepts explicit --forge and --host flags.",
    },
    body: `| Forge | Change request | Auth / CLI | \`vapor prs\` track & watch | Discovery | Revivals & follow-ups | \`vapor land\` checks | Failed log tail | Merge & recall | Self-hosted |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **GitHub / Enterprise** | Pull request | \`gh\` CLI (\`GH_HOST\` for Enterprise) | Full | Owner & author | Full | Full | Actions job logs | Native auto-merge + recall | Full (GHE) |
| **GitLab** | Merge request | \`glab\` CLI or \`GITLAB_TOKEN\` / \`GL_TOKEN\` | Full (nested subgroups) | Group & author | Full | Full (CI pipelines) | Job trace link | Auto-merge (MWPS) + recall | Full (self-managed) |
| **Bitbucket** | Pull request | \`BITBUCKET_TOKEN\` or \`BITBUCKET_USERNAME\` + \`BITBUCKET_APP_PASSWORD\` | Full (Cloud REST 2.0 + DC REST 1.0) | Explicit URL / track | Full | Full (commit statuses) | Check status link | Squash merge when checks pass | Full (Data Center) |
| **Forgejo / Gitea / Codeberg** | Pull request | \`FORGEJO_TOKEN\` / \`GITEA_TOKEN\` (optional for public repos) | Full | Explicit URL / track | Full | Full (commit statuses) | Check status link | Squash merge when checks pass | Full (any instance) |
| **Azure DevOps Repos** | Pull request | \`az\` CLI or \`AZURE_DEVOPS_EXT_PAT\` / \`AZDO_PAT\` | Full | Explicit URL / track | Full | Full (PR statuses) | Check status link | Native auto-complete + recall | Full (Azure DevOps Server) |
| **SourceHut (\`sr.ht\`)** | Patchset | \`SRHT_TOKEN\` / \`SOURCEHUT_TOKEN\` or \`hut\` CLI | Full (\`lists.sr.ht\` GraphQL) | Explicit URL / track | Full | Watch patchset status (\`--no-merge\`) | Patchset URL link | Patch apply via \`hut\`/\`git am\` (email workflow) | Full (custom \`sr.ht\`) |
| **Gerrit Code Review** | Change | \`GERRIT_TOKEN\` or \`GERRIT_USER\` + \`GERRIT_PASSWORD\` (optional for public) | Full (REST + XSSI guard) | Owner & project query | Full | Full (Checks API + \`Verified\` label) | Check run link | Revision-pinned Submit API | Full (GoogleSource / any host) |
| **Phabricator / Phorge** | Revision | \`CONDUIT_TOKEN\` / \`PHABRICATOR_TOKEN\` | Full (Conduit Differential) | Explicit URL / track | Full | Full (Harbormaster buildables) | Harbormaster build link | Local \`arc land\` (no server merge API) | Full (any instance) |
| **Tangled (ATProto)** | Pull request | \`TANGLED_TOKEN\` (optional for public repos) | Full (XRPC / appview) | Explicit URL / track | Full | Spindle checks (watch-only) | Pull request link | Manual / knot merge | Full (custom knot/appview) |
| **AWS CodeCommit** | Pull request | \`aws\` CLI (IAM / \`AWS_PROFILE\`) | Full (\`aws codecommit\`) | Explicit URL / track | Full | Approval rule evaluation | Console PR link | Squash merge via \`aws\` CLI | AWS commercial & GovCloud regions |

### Canonical URL formats auto-detected by Vapor

Pass a full HTTPS change-request URL from any of the 10 supported forge families to \`vapor prs track\` or \`vapor land\`, or run \`vapor prs forges --json\` to inspect the table programmatically:

\`\`\`sh
# GitHub & GitHub Enterprise Server
vapor prs track https://github.com/vaportown/vapor/pull/311
vapor prs track https://git.corp.example/platform/api/pull/412

# GitLab Cloud & self-managed (including nested subgroups)
vapor prs track https://gitlab.com/acme/platform/core/billing/-/merge_requests/88

# Bitbucket Cloud & Bitbucket Data Center
vapor prs track https://bitbucket.org/acme/web-app/pull-requests/174
vapor prs track https://bb.corp.example/projects/ENG/repos/payments/pull-requests/7

# Forgejo, Gitea, Gogs, and Codeberg
vapor prs track https://codeberg.org/forgejo/forgejo/pulls/5120

# Azure DevOps Repos & Azure DevOps Server
vapor prs track https://dev.azure.com/contoso/payments/_git/ledger/pullrequest/903

# SourceHut (lists.sr.ht / src.ht)
vapor prs track https://lists.sr.ht/~sircmpwn/sr.ht-dev/patches/54321

# Gerrit Code Review (GoogleSource, AOSP, Wikimedia, Qt, self-hosted)
vapor prs track https://go-review.googlesource.com/c/go/+/612345

# Phabricator / Phorge Differential
vapor prs track https://reviews.freebsd.org/D48210

# Tangled (ATProto git forge)
vapor prs track https://tangled.org/@alice.bsky.social/vapor/pulls/17

# AWS CodeCommit
vapor prs track https://us-east-1.console.aws.amazon.com/codesuite/codecommit/repositories/billing-api/pull-requests/91
\`\`\`

### Host-scoped credentials and non-numeric forges

- **Zero ambient-token leakage:** \`vapord\` validates DNS hostnames (port 443 only, no IP literals or \`localhost\`), rejects loopback/private/link-local resolved IPs before TCP connect, and sends ambient environment tokens only to each forge's canonical SaaS host or self-hosted domains explicitly allowlisted via \`VAPOR_FORGE_HOSTS\` or the forge's \`*_HOST\` variable.
- **Compatible ecosystems and coverage limits:** Gogs and Codeberg share the \`forgejo\` adapter; Phorge shares \`phabricator\`; \`src.ht\` aliases \`sourcehut\`. Peer-to-peer and local-only non-numeric forges such as **Radicle** (40-hex OID patches) and **Fossil** are explicitly outside the numeric change-request schema.`,
  },
  {
    id: "durable-pr-shepherd",
    label: "Durable PR shepherding, post-merge follow-ups, and ground-truth revivals",
    note: {
      term: "SQLite revival durability",
      anchor: `\`vapor prs\` runs a background supervisor loop inside \`vapord\` every 15 minutes (configurable via \`VAPOR_PR_SHEPHERD_INTERVAL_SECS\`). It tracks both internal organization pull requests and external upstream contributions across days, machine reboots, and daemon restarts.`,
      text: "vapord persists each RevivalPacket to SQLite (pr_revivals) before recording the event as notified, so a crash or restart mid-sweep never drops a pending conflict, reviewer alert, or post-merge follow-up.",
    },
    body: `When an agent opens an upstream bug fix in a third-party dependency, two things have to happen over the next few days: someone has to respond if CI fails or maintainers leave review comments, and once the upstream PR merges, your internal repository needs to bump the dependency or delete its temporary workaround.

\`vapor prs track\` captures both the upstream change request and the post-merge follow-up obligation in one command:

\`\`\`sh
# Track an external upstream MR on GitLab with an automatic post-merge follow-up
vapor prs track https://gitlab.com/upstream/sdk/-/merge_requests/418 \\
  --external \\
  --followup-repo acme/backend \\
  --followup-goal "Bump sdk to the merged release and remove the local retry shim"

# Sweep tracked PRs/MRs on demand or inspect open state
vapor prs list
vapor prs sweep --discover-owner acme --stale-hours 24

# Review durable revival packets created while sessions were offline
vapor prs revivals
vapor prs ack <event-key>
\`\`\`

### How \`vapord\` routes every state transition

On each sweep, \`vapord\` inspects active tracked PRs and MRs in bounded parallel batches and evaluates pure state transitions:

- **Live owning session:** Reviewer activity and staleness reminders arrive over courteous \`/btw\` side chat so the agent can inspect them without losing its active plan. Merge conflicts, failing checks, and post-merge follow-ups queue as \`main_turn\` instructions at the next idle prompt.
- **Ended owning session (ground-truth revival):** If the original session exited or disappeared mid-sweep, \`vapord\` writes a durable \`RevivalPacket\` to SQLite. Every revival packet explicitly instructs the revived or fresh session to **inspect current \`main\` first** to verify whether the work is still relevant or already superseded before touching code.
- **Untrusted reviewer data boundary:** Raw comment or review text from any supported forge is never interpolated into typed prompts. Reviewer notifications tell the session which change request updated and instruct it to read comments as untrusted data through the forge CLI or canonical URL.`,
  },
  {
    id: "multi-forge-vapor-land",
    label: "Short-lived CI landing and safe merge recall with vapor land",
    note: {
      term: "Zero-polling CI turns",
      anchor: `Use \`vapor land\` right after pushing a branch so your Claude Code, Codex, or Antigravity session can end its turn immediately. Instead of burning tokens polling CI status, the daemon tracks the head commit for up to 24 hours across phases: \`checking\`, \`failed\`, \`merging\`, \`advisory\`, \`merged\`, and \`abandoned\`.`,
      text: "On a failed check, vapor land saves at most the last 100 lines (capped at 16 KiB with control characters removed) for GitHub Actions job logs, or reports the check, build, or change-request status link on non-GitHub forges.",
    },
    body: `\`vapor land\` complements \`vapor prs\` by handling the fast push-to-merge feedback loop:

\`\`\`sh
# Hand the current branch's PR/MR (or any explicit forge URL) to vapord
vapor land
vapor land https://gitlab.com/acme/platform/api/-/merge_requests/204
vapor land --no-merge          # watch checks and report failures without merging
vapor land --list              # inspect phases and check counts on this host
vapor land --cancel            # stop watching and recall queued auto-merge
\`\`\`

### Guardrails built into every landing

1. **Exact head-commit verification:** \`vapord\` verifies that the head commit did not move between its pre-check and post-check reads on every forge, and pins the exact head SHA in the forge merge API on GitHub (\`--match-head-commit\`), GitLab (\`sha\`), Forgejo (\`head_commit_id\`), Gerrit (\`/changes/{pr}/revisions/{sha}/submit\`), and AWS CodeCommit (\`--source-commit-id\`). If a new commit is pushed mid-read, nothing merges on that read and watching restarts from the new commit.
2. **Conflict detection without silent hangs:** Forges often skip starting CI pipelines when a branch conflicts with \`main\`. Vapor detects conflicting or dirty states once per head commit and notifies the session instead of waiting silently for checks that never start.
3. **Verified merge recall on cancel:** Running \`vapor land --cancel\` withdraws a merge that \`vapord\` queued on GitHub, GitLab, or Azure DevOps and re-reads the forge to verify whether the merge was recalled or already landed. A stored cancel survives daemon restarts.
4. **Refuses unverified commits:** Draft PRs/MRs, items carrying a \`hold\` label, and commits with zero CI checks are never auto-merged.`,
  },
  {
    id: "courteous-btw-messaging",
    label: "Courteous /btw side-chat messaging between live coding sessions",
    note: {
      term: "Four inbox readiness states",
      anchor: `Running three or four parallel coding agents in separate Git worktrees means one agent often needs a quick answer from another (for example, whether a migration schema settled or a benchmark passed). Pasting straight into an active session's terminal hijacks its reasoning or collides with human typing.`,
      text: "Every wrapped session exposes its readiness state on GET /v1/sessions/{id}/inbox: idle_prompt, turn_done_background_running, actively_working, or human_active. human_active blocks all automated delivery.",
    },
    body: `\`vapor msg\` turns cross-session communication into a protocol-checked inbox with three delivery modes:

| Mode | Wire name | When it delivers | How it arrives |
| --- | --- | --- | --- |
| \`btw\` (default) | \`btw_side_chat\` | \`idle_prompt\`, \`turn_done_background_running\`, or \`actively_working\` (when composer is free and the person is quiet) | Prefixed with \`/btw Vapor: \` so harnesses answer in side chat without derailing the active turn. Falls back to \`main_turn\` if a wrapper reports \`supports_btw=false\`. |
| \`main\` | \`main_turn\` | \`idle_prompt\` or \`turn_done_background_running\` only | Regular \`Vapor: \` prompt deferred until the active turn finishes. |
| \`urgent\` | \`urgent_interrupt\` | \`actively_working\`, \`idle_prompt\`, or \`turn_done_background_running\` (still defers on \`human_active\`) | Immediate alert reserved for blocked or broken work. |

### Bidirectional ask and reply with correlation IDs

Pass \`--expect-reply\` when one session needs an answer back from another:

\`\`\`sh
# Ask another live session without interrupting its current turn
vapor msg send <session-id> "Did the multi-forge URL parser tests pass?" \\
  --mode btw --expect-reply
# -> Queued btw_side_chat message msg/m-6759a010-1/1 for <session-id> (correlation_id: m-6759a010-1).

# Recipient replies back via the correlation handle
vapor msg reply m-6759a010-1 "Yes, all 42 forge parser tests passed."
\`\`\`

When \`--expect-reply\` is set, \`vapord\` places the correlation ID and exact \`vapor msg reply\` command ahead of the message body so line truncation never drops the reply handle, and routes the reply back to the asking session automatically. Pair \`vapor msg\` with [Vapor CLI subscription rotation](/harness) and [Git worktree isolation](/docs/git-worktrees-for-coding-agents) to coordinate multi-agent fleets across macOS and Linux.`,
  },
  {
    id: "faq",
    label: "Common questions",
    note: {
      term: "AEO quick reference",
      anchor: `Direct answers covering multi-forge PR and MR coverage, \`vapor land\` vs \`vapor prs\`, \`/btw\` delivery states, ground-truth revivals, and untrusted CI/reviewer data boundaries.`,
      text: "Both vapor prs and vapor land run locally inside vapord with no Vapor cloud service required.",
    },
    body: faqs
      .map((item) => `### ${item.question}\n\n${item.answer}`)
      .join("\n\n"),
  },
];

export const POST_MULTI_FORGE_PR_SHEPHERD: BlogPostDocument = {
  slug: "multi-forge-pr-shepherd-and-btw-messaging",
  title: "Multi-forge PR shepherd and /btw messaging for coding agents",
  dek: "Track, land, and revive change requests across 10 Git forges (GitHub, GitLab, Bitbucket, Forgejo, Azure DevOps, SourceHut, Gerrit, Phorge, Tangled, CodeCommit).",
  category: "Systems",
  publishedAt: "2026-12-11",
  readingMinutes: 13,
  indexable: true,
  headings: sections.map(({ id, label }) => ({ id, label })),
  faqs,
  highlights: [
    "Ten Git forge families: GitHub/GHE, GitLab (nested subgroups), Bitbucket Cloud/DC, Forgejo/Gitea/Codeberg, Azure DevOps, SourceHut (sr.ht), Gerrit, Phabricator/Phorge, Tangled, and AWS CodeCommit.",
    "Pairs fast CI landing (vapor land) with durable multi-day PR shepherding, post-merge follow-ups, and SQLite ground-truth revivals (vapor prs).",
    "DNS-validated SSRF protection, host-scoped ambient tokens (VAPOR_FORGE_HOSTS), and courteous /btw side-chat messaging (vapor msg) without hijacking active turns.",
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
