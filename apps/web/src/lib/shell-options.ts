// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Keep a long option's prefix with its name. Leave whitespace, values after
// "=", and the standalone "--" separator in the surrounding text.
export function shellOptions(code: string) {
  return Array.from(code.matchAll(/(^|\s)--\w[\w-]*/g), match => ({
    start: match.index + (match[1]?.length ?? 0),
    end: match.index + match[0].length,
  }));
}

export function wrapShellOptions<T>(code: string, wrap: (option: string, start: number) => T) {
  const parts: (string | T)[] = [];
  let cursor = 0;
  for (const { start, end } of shellOptions(code)) {
    if (start > cursor) parts.push(code.slice(cursor, start));
    parts.push(wrap(code.slice(start, end), start));
    cursor = end;
  }
  if (cursor < code.length) parts.push(code.slice(cursor));
  return parts;
}
