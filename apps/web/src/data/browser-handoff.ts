// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

type BrowserHandoff = `vapor-browser ${"login" | "show" | "teach"} ${string}`;

// Cancel can return exit code zero. Check a single string before shell
// substitution can strip a trailing newline from a different status.
// claim[browser.handoff]
export function checkBrowserHandoff(command: BrowserHandoff) {
  const expected = command.startsWith("vapor-browser teach ") ? "learned" : "done";
  return `  result=$(${command}) || exit 1
  printf '%s' "$result" | plutil -extract status raw -expect string - |
    awk 'END { exit (NR != 1 || $0 != "${expected}") }' || exit 1`;
}
