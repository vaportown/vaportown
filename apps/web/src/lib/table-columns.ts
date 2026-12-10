// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Decide which table columns hold running text.
 *
 * Short cells (labels, identifiers, figures) read best on one line, so tables
 * keep them unwrapped and scroll sideways when they run out of room. A column
 * whose cells are mostly sentences would make that table absurdly wide, so it
 * wraps instead. A column counts as prose when its longest body cell is longer
 * than `longCell` characters and contains a space to break at.
 */
export interface ProseColumnOptions {
  readonly longCell?: number;
}

const DEFAULT_LONG_CELL = 32;

export function classifyProseColumns(
  rows: readonly (readonly string[])[],
  options: ProseColumnOptions = {},
): boolean[] {
  const longCell = options.longCell ?? DEFAULT_LONG_CELL;
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const prose: boolean[] = [];
  for (let col = 0; col < width; col += 1) {
    let isProse = false;
    for (const row of rows) {
      const cell = (row[col] ?? "").replace(/\s+/g, " ").trim();
      if (cell.length > longCell && cell.includes(" ")) {
        isProse = true;
        break;
      }
    }
    prose.push(isProse);
  }
  return prose;
}

/** Mark the prose columns of a rendered table with the `is-prose` class. */
export function markProseColumns(table: HTMLTableElement): void {
  const bodyRows = Array.from(table.tBodies).flatMap((body) => Array.from(body.rows));
  const text = bodyRows.map((row) =>
    Array.from(row.cells).map((cell) => cell.textContent ?? ""),
  );
  const prose = classifyProseColumns(text);
  for (const row of Array.from(table.rows)) {
    Array.from(row.cells).forEach((cell, col) => {
      cell.classList.toggle("is-prose", prose[col] === true);
    });
  }
}
