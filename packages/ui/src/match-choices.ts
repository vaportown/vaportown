// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const fold = (text: string) => text.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase().trim();

function relevance(label: string, query: string): number {
  if (label === query) return 0;
  if (label.startsWith(query)) return 1;
  const at = label.indexOf(query);
  if (at >= 0) return 2 + at / (label.length + 1);
  let next = 0, first = -1, gaps = 0, prior = -1;
  for (const char of query) {
    if (char === " ") continue;
    const i = label.indexOf(char, next);
    if (i < 0) return Infinity;
    if (first === -1) first = i;
    else gaps += i - prior - 1;
    prior = i;
    next = i + 1;
  }
  return 4 + gaps + first / (label.length + 1);
}

export interface Choice {
  label: string;
  group: string;
}

/** Stable source order for equal scores. Subsequence matching accepts “ctyp” for City pop. */
export function matchingChoices<T extends Choice>(choices: readonly T[], text: string): T[] {
  const query = fold(text);
  if (!query) return [...choices];
  return choices.map(choice => {
    const label = fold(choice.label);
    const groupScore = choice.group ? relevance(fold(choice.group) + " " + label, query) : Infinity;
    return {choice, score: Math.min(relevance(label, query), 10 + groupScore)};
  }).filter(hit => Number.isFinite(hit.score)).sort((a, b) => a.score - b.score).map(hit => hit.choice);
}
