// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The build puts the text of a News page into #root. It stays there, with working links, until the app can replace it.
let pending: { current: HTMLElement; next: HTMLElement } | undefined;

export function pageRoot(current: HTMLElement): HTMLElement {
  if (!current.querySelector("[data-static]")) return current;
  const next = current.cloneNode(false) as HTMLElement;
  pending = { current, next };
  return next;
}

export function showPage(): void {
  if (!pending) return;
  const { current, next } = pending;
  pending = undefined;
  const focused = document.activeElement;
  const href = focused instanceof HTMLAnchorElement && current.contains(focused) ? focused.href : undefined;
  current.replaceWith(next);
  // A person who tabbed to a link while the script loaded goes on from the same link.
  if (href) [...next.querySelectorAll("a")].find((link) => link.href === href)?.focus();
}
