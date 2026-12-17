// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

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
