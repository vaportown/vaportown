// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cells, moveCell, topicFrame } from "../../data/prompt-map";

type GridProps = {
  interactive: boolean;
  active: string | undefined;
  topicId: string;
  visible: Set<string>;
  onPick: (id: string) => void;
  children: ReactNode;
};

// Render a miniature of the words, preserving line breaks and the lengths of
// the gaps. The readable text lives in the inspector and the linked excerpt.
function outline(text: string) {
  let x = 0, y = 1, d = "";
  for (const word of text.split(/(\s+)/)) {
    if (/\s/.test(word)) {
      if (word.includes("\n")) { x = 0; y += 3; }
      else x += 2;
      continue;
    }
    const width = Math.min(word.length, 44);
    if (x + width > 44) { x = 0; y += 3; }
    if (y > 19) break;
    d += `M${x},${y}h${width}`;
    x += width;
  }
  return d;
}

const outlines = new Map(cells.flatMap(cell => cell ? [[cell.id, outline(cell.quote)] as const] : []));

export function PromptGrid({ interactive, active, topicId, visible, onPick, children }: GridProps) {
  const [zoom, setZoom] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const previousZoom = useRef(zoom);
  const { slots, columns } = topicFrame(topicId);
  const maxZoom = Math.min(5, columns, slots.length / columns);
  const index = slots.findIndex(p => p?.id === active);
  const ids = slots.map(p => p && visible.has(p.id) ? p.id : null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  useLayoutEffect(() => setZoom(1), [topicId]);

  // Pan only the map. Moving page focus when someone types would interrupt search.
  useLayoutEffect(() => {
    const view = viewport.current;
    const cell = grid.current?.children[index] as HTMLElement | undefined;
    const scaled = previousZoom.current !== zoom;
    previousZoom.current = zoom;
    if (!view || !cell || zoom === 1) return;
    function reveal(center: boolean) {
      if (!view || !cell) return;
      const left = cell.offsetLeft, top = cell.offsetTop;
      if (!center && left >= view.scrollLeft && left + cell.offsetWidth <= view.scrollLeft + view.clientWidth &&
          top >= view.scrollTop && top + cell.offsetHeight <= view.scrollTop + view.clientHeight) return;
      view.scrollTo({
        left: left + (cell.offsetWidth - view.clientWidth) / 2,
        top: top + (cell.offsetHeight - view.clientHeight) / 2,
        behavior: "instant",
      });
    }
    reveal(scaled);
    const resize = new ResizeObserver(() => reveal(false));
    resize.observe(view);
    return () => resize.disconnect();
  }, [zoom, index]);

  function navigate(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (["+", "=", "-", "0"].includes(e.key)) {
      e.preventDefault();
      setZoom(value => e.key === "0" ? 1 : Math.min(maxZoom, Math.max(1, value + (e.key === "-" ? -1 : 1))));
      return;
    }
    if (e.shiftKey) return;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next = moveCell(ids, columns, index, e.key);
    if (next === undefined) return;
    onPick(ids[next]!);
    (grid.current?.children[next] as HTMLElement)?.focus({ preventScroll: true });
  }

  return (
    <div className="pa-plot">
      <div className="pa-toolbar">
        {children}
        {interactive && <div className="pa-zoom" role="group" aria-label="Map zoom">
          <button type="button" aria-label="Zoom out" disabled={!active || zoom === 1} onClick={() => setZoom(zoom - 1)}>−</button>
          <button type="button" aria-label="Fit all prompts" title="Fit all prompts" onClick={() => setZoom(1)}>
            <span aria-live="polite">{zoom}×</span>
          </button>
          <button type="button" aria-label="Zoom in" disabled={!active || zoom >= maxZoom} onClick={() => setZoom(zoom + 1)}>+</button>
        </div>}
      </div>
      <div className="pa-viewport" ref={viewport} data-zoom={zoom} data-empty={!active}
        onPointerDown={e => {
          if (zoom === 1 || e.pointerType !== "mouse" || e.button !== 0) return;
          const view = e.currentTarget;
          drag.current = { x: e.clientX, y: e.clientY, left: view.scrollLeft, top: view.scrollTop };
        }}
        onPointerMove={e => {
          const start = drag.current;
          if (!start || !(e.buttons & 1)) return;
          const view = e.currentTarget;
          const dx = start.x - e.clientX, dy = start.y - e.clientY;
          if (!view.hasPointerCapture(e.pointerId)) {
            if (Math.hypot(dx, dy) < 5) return;
            view.setPointerCapture(e.pointerId);
          }
          view.scrollTo(start.left + dx, start.top + dy);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
      >
        <div className="pa-grid" ref={grid} role={interactive ? "toolbar" : "group"} aria-label="Prompts by similarity"
          aria-description={interactive ? "Use the arrow keys to browse. Plus and minus zoom. Zero fits the map." : undefined}
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            width: zoom * 100 + "%", height: zoom * 100 + "%" }}
          onKeyDown={interactive ? navigate : undefined}>
          {slots.map((item, i) => {
            const sketch = item && <svg viewBox="0 0 44 20" focusable="false"><path d={outlines.get(item.id)} /></svg>;
            if (!item || !ids[i]) return <span key={i} className="pa-hole" aria-hidden="true">{sketch}</span>;
            const props = {
              className: "pa-cell", "data-topic": item.topic.id, "data-id": item.id,
              "aria-label": [item.label, item.change, item.topic.name].join(", "), title: item.change,
            };
            const content = (
              <span className="pa-slip" aria-hidden="true">
                <span className="pa-label">{item.label}</span>
                {sketch}
                {(zoom > 1 || topicId) && <span className="pa-words" data-type="reading">{item.quote}</span>}
              </span>
            );
            return interactive
              ? <button {...props} key={item.id} type="button" aria-pressed={active === item.id}
                  tabIndex={active === item.id ? 0 : -1} onClick={() => onPick(item.id)}>{content}</button>
              : <a {...props} key={item.id} href={"#prompt-" + item.id}>{content}</a>;
          })}
        </div>
      </div>
    </div>
  );
}
