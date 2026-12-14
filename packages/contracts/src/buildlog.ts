// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export type BuildlogRepoLayer = "native" | "web" | "core" | "tooling";

export interface BuildlogRepo {
  readonly role: string;
  readonly layer: BuildlogRepoLayer;
  readonly branch: string;
  readonly id: string;
  readonly color: string;
  readonly github: string;
  readonly sinceSha?: string | undefined;
}

export interface BuildlogCommit {
  readonly filesChanged: number;
  readonly prNumber?: number | undefined;
  readonly timestampMs: number;
  readonly prUrl?: string | undefined;
  readonly commitUrl: string;
  readonly shortSha: string;
  readonly sha: string;
  readonly subject: string;
  readonly repo: string;
  readonly deletions: number;
  readonly insertions: number;
  readonly timestamp: string;
}

export interface BuildlogCommitRef {
  readonly repo: string;
  readonly sha: string;
}

export type BuildlogProvider = "antigravity" | "codex" | "claude";

export interface BuildlogProviderSource {
  readonly promptCount: number;
  readonly status: "recorded" | "ready";
  readonly provider: BuildlogProvider;
  readonly sessionCount: number;
}

/** Observed parent-agent usage; input includes the cached-input subset. */
export interface BuildlogTokenUsage {
  readonly provider: BuildlogProvider;
  readonly inputTokens: number | null;
  readonly cachedInputTokens: number | null;
  /** Provider-reported output; reasoning is already included where reported. */
  readonly outputTokens: number | null;
  readonly coveredPrompts: number;
  readonly coveredSessions: number;
  /** Usage records, not a cross-provider count of model calls. */
  readonly usageRecords: number;
}

/** Delegated conversations linked to a captured parent turn by provider evidence. */
export interface BuildlogWorkerTokenUsage extends Omit<BuildlogTokenUsage, "coveredPrompts"> {
  readonly discoveredSessions: number;
}

export interface BuildlogTokensCache {
  readonly schemaVersion: 1 | 2 | 3;
  readonly tokenUsage: readonly BuildlogTokenUsage[];
  readonly eventIds?: readonly string[];
  readonly eventsSha256: string;
  readonly scope: "captured-parent-turns";
  readonly workerTokenUsage?: readonly BuildlogWorkerTokenUsage[];
}

export interface BuildlogPromptEvent {
  readonly id: string;
  readonly sessionKey: string;
  readonly timestamp: string;
  readonly timestampMs: number;
  readonly words: number;
  readonly chars: number;
  /** Older published events omit this field and belong to Antigravity. */
  readonly provider?: BuildlogProvider | undefined;
  readonly turnDurationSec?: number | undefined;
  readonly toolCalls?: number | undefined;
  readonly observedEndMs?: number | undefined;
  readonly reportedPullRequests?: readonly BuildlogPullRequestReport[] | undefined;
}

export interface BuildlogPullRequestReport {
  readonly repo: string;
  readonly number: number;
  readonly observedAtMs: number;
}

/** Immutable, public GitHub evidence, fetched once after a pull request merges. */
export interface BuildlogPullRequest {
  readonly deletions: number;
  readonly repo: string;
  readonly mergeCommitSha: string;
  readonly filesChanged: number;
  readonly createdAt: string;
  readonly url: string;
  readonly insertions: number;
  readonly number: number;
  readonly mergedAt: string;
}

/** An executed job from one attempt of an exact-head pull request workflow. */
export interface BuildlogCiJob {
  readonly completedAt: string;
  readonly id: number;
  readonly startedAt: string;
  readonly createdAt: string;
  readonly name: string;
}

export interface BuildlogCiExample {
  readonly headSha: string;
  readonly runCreatedAt: string;
  readonly repo: string;
  readonly jobs: readonly BuildlogCiJob[];
  readonly mergeCommitSha: string;
  readonly runId: number;
  readonly mergedAt: string;
  readonly skippedJobs: readonly string[];
  readonly openedAt: string;
  readonly runAttempt: number;
  readonly runName: string;
  readonly timing: "before-merge" | "overlaps-merge";
  readonly number: number;
}

export interface BuildlogPullRequestsCache {
  readonly schemaVersion: 1;
  readonly updatedAt: string;
  readonly pullRequests: readonly BuildlogPullRequest[];
}

export interface BuildlogDelivery {
  readonly promptWords: number;
  readonly pullRequest: BuildlogPullRequest;
  readonly sessionKey: string;
  readonly promptTimestamp: string;
  readonly promptId: string;
  readonly minutesToMerge: number;
}

export interface BuildlogDeliveryAttribution {
  readonly deliveries: readonly BuildlogDelivery[];
  readonly unlinkedPullRequests: number;
  readonly verifiedPullRequests: number;
  readonly ambiguousPullRequests: number;
}

export interface BuildlogPromptQuote {
  readonly id: string;
  readonly timestamp: string;
  readonly sessionKey: string;
  readonly quote: string;
  readonly words: number;
  readonly outcome: string;
  readonly habit: string;
  /** Composite editorial excerpts must not be cited as one measured prompt. */
  readonly sourceKind?: "prompt" | "conversation" | undefined;
}

export interface BuildlogHabitPattern {
  readonly title: string;
  readonly summary: string;
  readonly id: string;
  readonly quotes: readonly string[];
  readonly metric: string;
}

export interface BuildlogOperatorStats {
  readonly peakLinesPerMin15m: number;
  readonly matchedMergesCount: number;
  readonly medianPromptToMergeMin: number | null;
  readonly observedTurns: number;
  readonly medianWords: number;
  readonly totalToolCalls: number;
  readonly shippingPromptsCount: number;
  readonly maxSinglePromptWords: number | null;
  readonly peakConcurrentSessions: number;
  readonly uniqueSessions: number;
  readonly medianTurnCookSec: number | null;
  readonly totalWords: number;
  readonly p90PromptToMergeMin: number | null;
  readonly shortPromptsPct: number;
  readonly p25PromptToMergeMin: number | null;
  readonly peakConcurrentAt: string;
  readonly maxSinglePromptLines: number | null;
  readonly medianSessionMinutes: number | null;
  readonly linesAddedPerWord: number;
  readonly avgPromptWords: number;
  readonly p75PromptToMergeMin: number | null;
  readonly avgPromptsPerSession: number;
  readonly avgToolCallsPerPrompt: number;
  readonly totalPrompts: number;
  readonly medianLinesPerShippingPrompt: number | null;
  readonly fastestCrossSessionSwitchSec: number;
  readonly peakLinesPerMinAt: string;
  readonly p90TurnCookSec: number | null;
  readonly avgTurnCookSec: number | null;
  readonly linesAddedPerPrompt: number;
  readonly avgLinesPerShippingPrompt: number | null;
  readonly rapidBurstsUnder2m: number;
  readonly avgSessionMinutes: number | null;
}

export interface BuildlogTrailHourBucket {
  readonly hourMs: number;
  readonly calls: number;
  readonly workerCalls: number;
  readonly pricedCalls: number;
  readonly microfuel: number | null;
  readonly tokenRecords: number;
  readonly inputTokens: number;
  readonly cachedInputTokens: number;
  readonly outputTokens: number;
}

export interface BuildlogTrailReceipt {
  readonly promptId: string;
  readonly workerCalls: number;
  readonly pricedCalls: number;
  readonly outputTokens: number;
  readonly tokenRecords: number;
  readonly cachedInputTokens: number;
  readonly calls: number;
  readonly toolMs: number;
  readonly microfuel: number | null;
  readonly inputTokens: number;
  readonly timedTools: number;
  readonly toolCalls: number;
  readonly hours?: readonly BuildlogTrailHourBucket[] | undefined;
}

export interface BuildlogTrailCapture {
  readonly receipts: readonly BuildlogTrailReceipt[];
  readonly basis: string;
  readonly schema: "vapor-trail.buildlog.scoped.v1" | "vapor-trail.buildlog.scoped.v2";
  readonly eventsSha256: string;
}

export interface BuildlogOperatorTelemetry {
  readonly events: readonly BuildlogPromptEvent[];
  readonly tokenUsage?: readonly BuildlogTokenUsage[] | undefined;
  readonly habits: readonly BuildlogHabitPattern[];
  readonly trail?: BuildlogTrailCapture;
  readonly stats: BuildlogOperatorStats;
  readonly featuredQuotes: readonly BuildlogPromptQuote[];
  readonly attribution: BuildlogDeliveryAttribution;
  readonly workerTokenUsage?: readonly BuildlogWorkerTokenUsage[] | undefined;
  readonly sources?: readonly BuildlogProviderSource[] | undefined;
}

export interface BuildlogSeriesPoint {
  readonly promptWords: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly label: string;
  readonly cumulativeCommits: number;
  readonly deletions: number;
  readonly activeSessions: number;
  readonly cumulativeInsertions: number;
  readonly commits: number;
  readonly prompts: number;
  readonly insertions: number;
}

export interface BuildlogChapterHighlight {
  readonly detail: string;
  readonly sha: string;
  readonly repo: string;
  readonly prNumber?: number | undefined;
  readonly label: string;
}

export interface BuildlogChapterInput {
  readonly editedAt: string;
  readonly title: string;
  readonly narrative: readonly string[];
  readonly prompts?: readonly BuildlogPromptQuote[] | undefined;
  readonly highlights: readonly BuildlogChapterHighlight[];
  readonly index: string;
  readonly tags: readonly string[];
  readonly id: string;
  readonly commits: readonly BuildlogCommitRef[];
  readonly strategy: string;
  readonly editor: string;
}

export interface BuildlogChapter {
  readonly editor: string;
  readonly reposTouched: readonly string[];
  readonly windowEndMs: number;
  readonly editedAt: string;
  readonly insertions: number;
  readonly deletions: number;
  readonly prompts?: readonly BuildlogPromptQuote[] | undefined;
  readonly filesChanged: number;
  readonly tags: readonly string[];
  readonly index: string;
  readonly title: string;
  readonly strategy: string;
  readonly durationMinutes: number;
  readonly narrative: readonly string[];
  readonly highlights: readonly BuildlogChapterHighlight[];
  readonly commits: readonly BuildlogCommit[];
  readonly windowEnd: string;
  readonly windowStartMs: number;
  readonly commitCount: number;
  readonly windowStart: string;
  readonly id: string;
}

export interface BuildlogVelocityBucket {
  readonly total: number;
  readonly endMs: number;
  readonly startMs: number;
  readonly byRepo: Readonly<Record<string, number>>;
  readonly label: string;
}

export interface BuildlogRepoSummary {
  readonly lastCommitMs: number;
  readonly firstCommitMs: number;
  readonly deletions: number;
  readonly filesChanged: number;
  readonly commitCount: number;
  readonly insertions: number;
  readonly repo: BuildlogRepo;
}

export interface BuildlogMeta {
  readonly subtitle: string;
  readonly updatedAt: string;
  readonly title: string;
  readonly thesis: string;
  readonly editorialVoice: string;
}

export interface BuildlogStats {
  readonly spanEnd: string;
  readonly totalCommits: number;
  readonly coveredCommits: number;
  readonly spanStartMs: number;
  readonly unsummarizedCommits: number;
  readonly spanMinutes: number;
  readonly totalInsertions: number;
  readonly totalRepos: number;
  readonly totalChapters: number;
  readonly commitsPerHour: number;
  readonly spanEndMs: number;
  readonly spanStart: string;
  readonly totalFilesChanged: number;
  readonly totalDeletions: number;
}

export interface BuildlogDataset {
  readonly ciExamples?: readonly BuildlogCiExample[];
  readonly operator?: BuildlogOperatorTelemetry | undefined;
  readonly schemaVersion: 1;
  readonly chapters: readonly BuildlogChapter[];
  readonly velocityBuckets: readonly BuildlogVelocityBucket[];
  readonly repos: readonly BuildlogRepoSummary[];
  readonly meta: BuildlogMeta;
  readonly stats: BuildlogStats;
}

export interface BuildlogRepoWatermark {
  readonly lastSeenSha: string;
  readonly lastSyncedAt: string;
  readonly commitCount: number;
}

export interface BuildlogCommitCache {
  readonly schemaVersion: 1;
  readonly updatedAt: string;
  readonly commits: readonly BuildlogCommit[];
  readonly watermarks: Readonly<Record<string, BuildlogRepoWatermark>>;
}

export interface BuildlogChaptersFile {
  readonly habits?: readonly BuildlogHabitPattern[] | undefined;
  readonly meta: BuildlogMeta;
  readonly featuredQuotes?: readonly BuildlogPromptQuote[] | undefined;
  readonly chapters: readonly BuildlogChapterInput[];
  readonly schemaVersion: 1;
}

export interface BuildlogPromptSessionWatermark {
  readonly provider?: BuildlogProvider | undefined;
  readonly parserVersion?: number | undefined;
  readonly mtimeMs: number;
  readonly promptCount: number;
  readonly lastTimestampMs: number;
}

export interface BuildlogPromptsCache {
  readonly events: readonly BuildlogPromptEvent[];
  readonly commitCacheUpdatedAt?: string | undefined;
  readonly minimumTimestampMs?: number | undefined;
  readonly schemaVersion: 1;
  readonly watermarks: Readonly<Record<string, BuildlogPromptSessionWatermark>>;
  readonly updatedAt: string;
  readonly sources?: readonly BuildlogProviderSource[] | undefined;
}
