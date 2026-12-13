// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { BlogReviewRecord } from "./types";

export function reviewNote(review: BlogReviewRecord) {
  return `Vapor engineering used AI to draft this article. ${review.reviewerType} by ${review.reviewer}. Sources reviewed on ${review.sourceCheckedAt}.`;
}
