// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Use the same ranges in Shiki, the plain fallback, and the terminal.
// Never insert whitespace or soft hyphens into a command.
export function shellGroups(code: string) {
  const groups: { start: number; end: number; style: "shell-option" | "shell-path" }[] = [];
  for (const match of code.matchAll(/(^|\s)(?:--\w[\w-]*|-[a-zA-Z][\w-]*)|https?:\/\/[\w.-]+\/[\w./-]+\)?/g)) {
    const [word, space] = match;
    if (space !== undefined) {
      // Leave the value after "=" and the standalone "--" separator alone.
      groups.push({ start: match.index + space.length, end: match.index + word.length, style: "shell-option" });
    } else if (word.length > 30) {
      // A phone fits about 30 characters. Give long URLs a break at each
      // path component, and after a subdomain for long hosts.
      let start = match.index;
      for (const [part] of word.matchAll(/https?:\/\/[\w.-]+\/|[^/]+\/?/g)) {
        const end = start + part.length;
        const dot = part.indexOf(".");
        if (part.startsWith("http") && part.length > 30 && dot > 0) {
          groups.push({ start, end: start + dot + 1, style: "shell-path" });
          start += dot + 1;
        }
        groups.push({ start, end, style: "shell-path" });
        start = end;
      }
    }
  }
  return groups;
}

export function wrapShell<T>(code: string, wrap: (word: string, start: number, style: string) => T) {
  const parts: (string | T)[] = [];
  let cursor = 0;
  for (const { start, end, style } of shellGroups(code)) {
    if (start > cursor) parts.push(code.slice(cursor, start));
    parts.push(wrap(code.slice(start, end), start, style));
    cursor = end;
  }
  if (cursor < code.length) parts.push(code.slice(cursor));
  return parts;
}
