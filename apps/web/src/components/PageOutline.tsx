// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "./HarnessText";
import { useEffect, useId, useRef, useState } from "react";
import { NerdGlyph } from "./NerdGlyph";
import "./page-outline.css";

type OutlineItem = { readonly id: string; readonly label: string };

// Keep a long outline in view without scrolling the document or moving focus.
export function revealItem(list: HTMLElement, item: HTMLElement) {
  if (list.scrollHeight <= list.clientHeight) return;
  const box = list.getBoundingClientRect();
  const row = item.getBoundingClientRect();
  if (row.top < box.top || row.bottom > box.bottom) {
    list.scrollTop += row.top - box.top - (list.clientHeight - row.height) / 2;
  }
}

export function PageOutline({ headings }: { readonly headings: readonly OutlineItem[] }) {
  const [expanded, expand] = useState(false);
  const [active, mark] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    const targets = headings.map(item => document.getElementById(item.id));
    const container = list.current?.closest("article");
    let frame = 0;
    function update() {
      frame = 0;
      const line = Math.min(200, Math.max(110, window.innerHeight * 0.22));
      // A short final section may never reach the reading line. When several
      // headings share the last scroll position, respect the reader's link.
      const bottom = Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight;
      const requested = bottom && targets.find(target => {
        if (!target?.matches(":target")) return false;
        const top = target.getBoundingClientRect().top;
        return top >= 0 && top < window.innerHeight;
      });
      const edge = bottom && window.scrollY > 0 ? window.innerHeight - 1 : line;
      const current = requested || targets.findLast(target => target && target.getBoundingClientRect().top <= edge);
      mark(current?.id ?? "");
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const resize = new ResizeObserver(schedule);
    if (container) resize.observe(container);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    update();
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [headings]);

  useEffect(() => {
    const items = list.current;
    const current = items?.querySelector<HTMLElement>('[aria-current="location"]');
    if (items && current && !items.matches(":focus-within")) revealItem(items, current);
  }, [active, expanded]);

  return (
    <nav className="page-outline" aria-label="On this page" onKeyDown={event => {
      if (event.key === "Escape" && expanded && toggle.current?.offsetWidth) {
        expand(false);
        toggle.current.focus();
      }
    }}>
      <span className="reading-kicker">On this page</span>
      <button type="button" ref={toggle} aria-expanded={expanded} aria-controls={id}
        onClick={() => expand(!expanded)}>
        On this page <NerdGlyph name="chevronDown" size="sm" />
      </button>
      <ol ref={list} id={id}>
        {headings.map(item => (
          <li key={item.id}>
            <a href={"#" + item.id} aria-current={item.id === active ? "location" : undefined}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                expand(false);
              }}>
              <span>{harnessText(item.label)}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
