// The first essay leads the index. Keep the original publication dates for feed readers.
// The Worker needs the addresses too. Share the repeated metadata across entries.
function essay(slug, published, updated = published, reviewer = 'OpenAI GPT-6') {
  return { slug, published, updated, reviewer };
}

const dec26 = '2026-12-26';
const dec27 = '2026-12-27';
const dec28 = '2026-12-28';
export const posts = [
  essay('rex-and-the-layer-above-the-harness', '2026-12-06', dec26),
  essay('github-actions-rerun-attempts', dec28),
  essay('long-running-coding-agents', dec27, dec28),
  // spec[ref session.switch.same-session]
  essay('watch-ci-and-schedules-across-usage-limits', dec27, dec28),
  essay('claude-code-memory-project-decisions', dec27),
  essay('claude-code-usage-before-reset', dec27),
  essay('git-worktree-prune-agent-cleanup', dec27),
  essay('browser-profiles-for-coding-agents', dec27),
  essay('github-merge-queue-after-a-push', dec27),
  essay('measuring-ai-subscription-subsidies', '2026-12-06', dec26),
  essay('claude-code-worktree-rust-disk-space', '2026-12-11', dec26),
  // spec[ref session.switch.no-stale-stop]
  essay('formal-verification-and-testing', '2026-12-06', dec26),
];
