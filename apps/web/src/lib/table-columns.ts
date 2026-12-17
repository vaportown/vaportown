// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Decide which table columns hold running text.
 *
 * Column names can identify labels or explanations regardless of length.
 * For a free-form column, use a long breakable cell as a hint. Callers
 * pass visible text, excluding link destinations and markup.
 */
export interface ProseColumnOptions {
  readonly longCell?: number;
  readonly headers?: readonly string[];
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
    const header = options.headers?.[col]?.trim() ?? "";
    if (/^(?:tool|client|model|provider|plan|event properties)$/i.test(header) || /\bcommands?$/i.test(header)) {
      prose.push(false);
      continue;
    }
    let isProse = /^(?:notes?|meaning|description|explanation)$/i.test(header);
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
  const headers = Array.from(table.tHead?.rows[0]?.cells ?? [], cell => cell.textContent ?? "");
  const prose = classifyProseColumns(text, { headers });
  for (const row of Array.from(table.rows)) {
    Array.from(row.cells).forEach((cell, col) => {
      cell.classList.toggle("is-prose", prose[col] === true);
    });
  }
}
