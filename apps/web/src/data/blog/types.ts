// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";

export interface BlogHeading {
  readonly id: string;
  readonly label: string;
}

export interface BlogReviewRecord {
  readonly sourceCheckedAt: string;
  readonly author: string;
  readonly reviewerType: "AI editorial review";
  readonly reviewer: string;
}

export interface BlogFaqItem {
  readonly question: string;
  readonly answer: string;
}

export interface BlogPostMeta {
  readonly updatedAt?: string;
  readonly dek: string;
  readonly highlights: readonly string[];
  readonly headings: readonly BlogHeading[];
  readonly faqs?: readonly BlogFaqItem[];
  readonly review: BlogReviewRecord;
  readonly category: string;
  readonly title: string;
  readonly slug: string;
  readonly readingMinutes: number;
  readonly indexable: boolean;
  readonly publishedAt: string;
  readonly pinned?: boolean;
}

export interface BlogPostDocument extends BlogPostMeta {
  readonly renderBody: () => ReactNode;
  readonly markdownBody: string;
}
