// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { FieldRecord } from "@vaportown/contracts";

function same(a: FieldRecord, b: FieldRecord) {
  return a.kind === b.kind && a.topic === b.topic && a.text === b.text
    && a.at === b.at && a.file === b.file && a.source === b.source;
}

// A decision has one slot per topic. Notes have no exported ID. Match each
// complete note once so a retry cannot multiply it or overwrite a different one.
export function compareSelection(saved: readonly FieldRecord[], selected: readonly FieldRecord[], replace: boolean) {
  const added: FieldRecord[] = [], kept: FieldRecord[] = [], removed: FieldRecord[] = [];
  const changed: { before: FieldRecord; after: FieldRecord }[] = [];
  const matched = new Map<number, FieldRecord>();
  for (const row of selected) {
    const index = saved.findIndex((old, i) => !matched.has(i) &&
      (row.kind === "decision" ? old.kind === "decision" && row.topic === old.topic : same(old, row)));
    if (index < 0) added.push(row);
    else matched.set(index, row);
  }
  const entries = saved.map((before, i) => {
    const after = matched.get(i);
    if (after && !same(before, after)) changed.push({ before, after });
    else if (!after && replace) removed.push(before);
    else kept.push(before);
    return after ?? before;
  });
  return { added, changed, kept, removed, entries: replace ? selected : entries.concat(added) };
}

// A report is an unverified note. Never copy a command from its body. Long
// request keys use the bare topic so a shortened key cannot select other work.
export function handoffLookup(entry: FieldRecord): string | null {
  if (entry.kind !== "note" || entry.file !== null || entry.source !== null || !entry.text.startsWith("[Snapshot] ")) return null;
  if (entry.topic === "handoff") return "vapor work";
  const key = /^handoff\.([a-z0-9][a-z0-9._-]{0,71})$/.exec(entry.topic)?.[1];
  return key ? "vapor work find " + key : null;
}
