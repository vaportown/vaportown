// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export type NewsPillarId =
  | "agents-and-harnesses"
  | "generative-media-3d"
  | "local-and-edge-models"
  | "frontier-evals"
  | "autonomous-business"
  | "systems-and-verification"
  | "serendipity";

export type NewsSourceChannel = "tbpn" | "hacker-news" | "x-feed" | "primary";

export type NewsSourceKind =
  | "paper"
  | "repository"
  | "release"
  | "benchmark"
  | "documentation"
  | "transcript"
  | "report"
  | "discussion";

export interface NewsPillarMeta {
  readonly id: NewsPillarId;
  readonly label: string;
  readonly shortLabel: string;
  readonly summary: string;
  readonly keywords: readonly string[];
}

export interface NewsCandidateMetrics {
  readonly hnScore?: number;
  readonly hnComments?: number;
  readonly xLikes?: number;
  readonly xReposts?: number;
  readonly xReplies?: number;
  readonly xBookmarks?: number;
  readonly xViews?: number;
  readonly tbpnDurationSec?: number;
}

export interface NewsCandidateItem {
  readonly id: string;
  readonly channel: Exclude<NewsSourceChannel, "primary">;
  readonly title: string;
  readonly summaryText: string;
  readonly url: string;
  readonly discussionUrl?: string;
  readonly searchQuery?: string;
  readonly startSeconds?: number;
  readonly episodeGuid?: string;
  readonly authorHandle?: string;
  readonly publishedAt: string;
  readonly metrics: NewsCandidateMetrics;
  readonly mediaKind?: "text" | "image" | "video" | "demo";
  readonly pillarHint?: NewsPillarId;
  readonly entities?: readonly string[];
}

export interface NewsRankedCandidate {
  readonly clusterId: string;
  readonly title: string;
  readonly primaryUrl: string;
  readonly pillar: NewsPillarId;
  readonly isSerendipitySlot: boolean;
  readonly primaryEntity: string;
  readonly entities: readonly string[];
  readonly channels: readonly Exclude<NewsSourceChannel, "primary">[];
  readonly authorHandles: readonly string[];
  readonly intrinsicScore: number;
  readonly noveltyScore: number;
  readonly mmrScore: number;
  readonly selectionReason: string;
  readonly items: readonly NewsCandidateItem[];
}

export interface NewsArchiveHistoryEntry {
  readonly slug: string;
  readonly title: string;
  readonly pillar: NewsPillarId;
  readonly primaryEntity: string;
  readonly entities: readonly string[];
  readonly authorHandles?: readonly string[];
  readonly sourceUrls?: readonly string[];
  readonly publishedAt: string;
}

export interface NewsDiversityConfig {
  readonly mmrLambda: number;
  readonly serendipityQuota: number;
  readonly rollingWindowDays: number;
  readonly authorCooldownDays: number;
  readonly maxSameEntityPerBatch: number;
  readonly maxPillarShareInWindow: number;
  readonly minXEngagementLikes: number;
  readonly minXEngagementBookmarks: number;
  readonly minHnScore: number;
}

export interface NewsConfigFile {
  readonly schemaVersion: 1;
  readonly diversity: NewsDiversityConfig;
  readonly pillars: readonly NewsPillarMeta[];
}

export interface NewsPrimarySource {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly publisher: string;
  readonly publishedAt?: string;
  readonly channel: NewsSourceChannel;
  readonly kind: NewsSourceKind;
}

export interface NewsEvidenceTable {
  readonly sourceIds?: readonly string[];
  readonly caption: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface NewsFaqItem {
  readonly sourceIds?: readonly string[];
  readonly question: string;
  readonly answer: string;
}

export interface NewsSection {
  readonly sourceIds?: readonly string[];
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly codeBlock?: {
    readonly language: string;
    readonly code: string;
  };
}

export interface NewsRelatedVaporLink {
  readonly label: string;
  readonly href: string;
  readonly reason: string;
}

export interface NewsReviewProvenance {
  readonly author: string;
  readonly draftedBy: string;
  readonly reviewerType: "AI review" | "Editorial review";
  readonly reviewer: string;
  readonly sourceCheckedAt: string;
}

// A reviewed public example. It has no source ID and cannot support a claim.
export interface NewsPost {
  readonly url: string;
  readonly author: string;
  readonly publishedAt: string;
  readonly summary: string;
}

export interface NewsTopic {
  readonly sourceIds?: readonly string[];
  readonly slug: string;
  readonly title: string;
  readonly dek: string;
  readonly seoDescription: string;
  readonly directAnswer: string;
  readonly post?: NewsPost;
  readonly targetQuery: string;
  readonly pillar: NewsPillarId;
  readonly isSerendipity: boolean;
  readonly publishedAt: string;
  readonly updatedAt: string;
  /** First verified production time in UTC. The issue can precede this day. */
  readonly publishedTime?: string;
  /** UTC time of the substantive editorial revision dated updatedAt. */
  readonly updatedTime?: string;
  readonly readingMinutes: number;
  readonly channels: readonly Exclude<NewsSourceChannel, "primary">[];
  readonly primaryEntity: string;
  readonly entities: readonly string[];
  readonly authorHandles?: readonly string[];
  readonly evidenceTable?: NewsEvidenceTable;
  readonly sections: readonly NewsSection[];
  readonly limits: string;
  readonly correction?: string;
  readonly faqs: readonly NewsFaqItem[];
  readonly sources: readonly NewsPrimarySource[];
  readonly relatedLinks: readonly NewsRelatedVaporLink[];
  readonly review: NewsReviewProvenance;
}

export interface NewsTopicsFile {
  readonly schemaVersion: 1;
  readonly meta: {
    readonly title: string;
    readonly subtitle: string;
    readonly methodNote: string;
    readonly updatedAt: string;
  };
  readonly topics: readonly NewsTopic[];
}

export interface NewsStats {
  readonly totalTopics: number;
  readonly serendipityTopics: number;
  readonly multiSourceTopics: number;
  readonly totalPrimarySources: number;
  readonly pillarCounts: Readonly<Record<NewsPillarId, number>>;
  readonly channelCounts: Readonly<Record<Exclude<NewsSourceChannel, "primary">, number>>;
  readonly latestPublishedAt: string | null;
}

export interface NewsDataset {
  readonly schemaVersion: 1;
  readonly meta: NewsTopicsFile["meta"];
  readonly diversity: NewsDiversityConfig;
  readonly pillars: readonly NewsPillarMeta[];
  readonly stats: NewsStats;
  readonly topics: readonly NewsTopic[];
}
