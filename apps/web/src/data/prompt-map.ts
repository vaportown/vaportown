// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { archive, days, selectDays, type Excerpt } from "./prompt-archive";
import layout from "./prompt-map.generated.json";
import definitions from "./prompt-topics.json";

export const topics: {
  id: string;
  name: string;
  summary: string;
  labels: Record<string, string>;
}[] = definitions;
const topicById = new Map(topics.flatMap(topic =>
  Object.keys(topic.labels).map(id => [id, topic] as const),
));
export const promptById = new Map(archive.excerpts.map(p => [p.id, p]));
export const mapColumns = layout.columns;
export const cells = layout.cells.map(cell => {
  if (!cell) return null;
  const topic = topicById.get(cell.id);
  const entry = promptById.get(cell.id);
  return topic && entry ? { ...entry, topic, label: topic.labels[cell.id]! } : null;
});
const neighbours = new Map(layout.cells.flatMap(cell => cell ? [[cell.id, cell.related] as const] : []));
export const mapMethod = "Each cell represents one published excerpt. We assigned each excerpt one topic and used EmbeddingGemma 2 locally to compare the text and its related commit label. Topics help group the cells. The related links use text similarity alone and can cross topics.";
export const mapPaper = "https://arxiv.org/abs/2612.06808";

// Preserve relative positions within a topic. Searching inside it only
// highlights matches, so the map does not jump around as someone types.
export function topicFrame(topicId: string) {
  const positions = cells.flatMap((p, i) => p?.topic.id === topicId ? [i] : []);
  if (!positions.length) return { slots: cells, columns: mapColumns };
  const x = positions.map(i => i % mapColumns);
  const left = Math.min(...x), right = Math.max(...x);
  const start = Math.floor(positions[0]! / mapColumns) * mapColumns;
  const end = (Math.floor(positions.at(-1)! / mapColumns) + 1) * mapColumns;
  return {
    slots: cells.slice(start, end).filter((_, i) => i % mapColumns >= left && i % mapColumns <= right),
    columns: right - left + 1,
  };
}

export function filterPrompts(search: string, topicId: string) {
  const matches = selectDays(search);
  const counts = new Map<string, number>();
  for (const day of matches) {
    for (const { id } of day.excerpts) {
      const key = topicById.get(id)!.id;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  const selection = !topicId ? matches : matches.map(day => ({
    ...day, excerpts: day.excerpts.filter(p => topicById.get(p.id)!.id === topicId),
  })).filter(day => day.excerpts.length);
  const entries = selection.flatMap(day => day.excerpts);
  return {
    counts, selection, entries,
    total: matches.reduce((n, day) => n + day.excerpts.length, 0),
    visible: new Set(entries.map(entry => entry.id)),
  };
}

export const topicOf = (entry: Excerpt) => topicById.get(entry.id)!;
export const relatedTo = (entry: Excerpt) => neighbours.get(entry.id)!.map(id => promptById.get(id)!);
export const dayOf = (entry: Excerpt) => days.find(day => day.excerpts.includes(entry))!;

// Left and right visit every result in reading order, even across gaps.
// Up and down favour a close match in the same column.
export function moveCell(ids: (string | null)[], columns: number, from: number, key: string) {
  const available = ids.flatMap((id, i) => id ? [i] : []);
  if (key === "Home") return available.at(0);
  if (key === "End") return available.at(-1);
  if (key === "ArrowLeft") return available.findLast(i => i < from);
  if (key === "ArrowRight") return available.find(i => i > from);
  if (key !== "ArrowUp" && key !== "ArrowDown") return;
  const sign = key === "ArrowUp" ? -1 : 1;
  let next: number | undefined;
  let best = Infinity;
  for (const index of available) {
    const step = sign * (Math.floor(index / columns) - Math.floor(from / columns));
    if (step <= 0) continue;
    const distance = step ** 2 + 2 * (index % columns - from % columns) ** 2;
    if (distance < best) {
      best = distance;
      next = index;
    }
  }
  return next;
}
