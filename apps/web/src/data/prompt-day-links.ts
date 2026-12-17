// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import counts from "./prompt-days.generated.json";

// Both buildlog views can link back without loading the quotes or layout.
export function promptDayLink(date: string) {
  const count = (counts as Record<string, number>)[date];
  if (!count) return;
  return {
    href: "/prompts#day-" + date,
    label: count === 1 ? "1 prompt excerpt" : count + " prompt excerpts",
  };
}
