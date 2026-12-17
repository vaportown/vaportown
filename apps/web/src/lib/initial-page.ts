// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { measureSiteHeader, remapModalReturnFocus } from "@vaportown/ui";

let pending: { current: HTMLElement; next: HTMLElement } | undefined;

// The router commits an empty shell before the first lazy route resolves.
// Keep the original links and form live until the outlet can replace them.
export function pageRoot(current: HTMLElement) {
  if (!current.firstElementChild?.matches("main")) return current;
  const next = current.cloneNode(false) as HTMLElement;
  pending = { current, next };
  return next;
}

function linkName(link: HTMLAnchorElement) {
  const name = link.getAttribute("aria-label");
  if (name) return name;
  const copy = link.cloneNode(true) as HTMLAnchorElement;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove());
  return copy.textContent.trim().replace(/\s+/g, " ");
}

// Some links change wording. Only match by destination alone if it
// identifies one link on both pages. Two offers can lead to the same URL.
function replacement(current: HTMLElement, next: HTMLElement, link: Element) {
  if (!(link instanceof HTMLAnchorElement)) return;
  const sameURL = (root: HTMLElement) => [...root.querySelectorAll("main a[href]")].filter(
    (other): other is HTMLAnchorElement => other instanceof HTMLAnchorElement && other.href === link.href,
  );
  const links = sameURL(next).filter(other => other.getClientRects().length && getComputedStyle(other).visibility !== "hidden");
  if (links.length === 1 && sameURL(current).length === 1) return links[0];
  const name = linkName(link);
  const matches = links.filter(other => linkName(other) === name);
  if (name && matches.length === 1) return matches[0];
}

export function showPage() {
  if (!pending) return;
  const { current, next } = pending;
  pending = undefined;
  const focused = document.activeElement;
  // A reader can open a code example while the route is loading. Only the
  // matching example opts in, and either state can override its default.
  const controls = new Map<Element, HTMLElement>();
  for (const prior of current.querySelectorAll<HTMLInputElement>("input[type=checkbox][id][data-preserve-checked]")) {
    const control = next.querySelector<HTMLInputElement>(`input[type=checkbox][data-preserve-checked]#${CSS.escape(prior.id)}`);
    if (!control) continue;
    control.checked = prior.checked;
    controls.set(prior, control);
  }
  for (const prior of current.querySelectorAll<HTMLDetailsElement>("details[data-example]")) {
    const key = CSS.escape(prior.dataset.example!);
    const detail = next.querySelector<HTMLDetailsElement>(`details[data-example="${key}"]`);
    if (!detail) continue;
    detail.open = prior.open;
    const before = prior.querySelector("summary");
    const after = detail.querySelector("summary");
    if (before && after) controls.set(before, after);
  }
  current.replaceWith(next);
  if (location.hash) measureSiteHeader();
  const restore = current.contains(focused) && (focused instanceof HTMLElement || focused instanceof SVGElement);
  const target = (el: HTMLElement | SVGElement) => next.contains(el) ? el : controls.get(el) ?? replacement(current, next, el);
  // Workflow controls move into the outlet during layout. A modal can
  // open before that move, or in the same commit while focus is on body.
  queueMicrotask(() => {
    remapModalReturnFocus(previous => {
      if (restore && previous === document.body) return target(focused);
      return current.contains(previous) ? target(previous) : previous;
    });
    if (restore && document.activeElement === document.body) target(focused)?.focus();
  });
}
