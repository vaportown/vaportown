// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { BlogReviewRecord } from "./types";

export function reviewNote(review: BlogReviewRecord) {
  return `Drafted with AI from the source code and reviewed by ${review.reviewer} (${review.reviewerType}). Sources verified ${review.sourceCheckedAt}.`;
}
