// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../HarnessText";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { clients, moment, states, type Session } from "../../data/session-replay";
import { moveCell } from "../../lib/grid-navigation";
import { SessionMark, StateMark } from "./SessionMark";

type Props = {
  rows: Session[];
  members: Session[];
  visible: Session[];
  selected: Session;
  columns: number;
  zoom: number;
  recent: boolean;
  onZoom: (zoom: number) => void;
  onPick: (session: Session) => void;
  onOpen: (session: Session) => void;
};

export function SessionGrid({ rows, members, visible, selected, columns, zoom, recent, onZoom, onPick, onOpen }: Props) {
  const windowRef = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const matches = new Set(visible);
  const height = Math.ceil((Math.max(...rows.map(s => s.cell)) + 1) / columns);
  const map = new Map(members.map(s => [s.cell, s]));
  const slots = recent ? visible : Array.from({ length: height * columns }, (_, i) => map.get(i));
  const position = slots.indexOf(selected);
  const scale = recent ? 1 : zoom;
  const ids = slots.map(row => row && matches.has(row) ? row.key : null);

  useLayoutEffect(() => {
    const view = windowRef.current;
    const cell = grid.current?.children[position] as HTMLElement | undefined;
    if (!view || !cell) return;
    // Scroll the local viewport only. The search box can still have focus.
    function reveal() {
      if (!view || !cell) return;
      const { offsetLeft: left, offsetTop: top, offsetWidth: w, offsetHeight: h } = cell;
      if (left >= view.scrollLeft && left + w <= view.scrollLeft + view.clientWidth + 1 &&
          top >= view.scrollTop && top + h <= view.scrollTop + view.clientHeight + 1) return;
      view.scrollTo({ left: left + (w - view.clientWidth) / 2, top: top + (h - view.clientHeight) / 2,
        behavior: "instant" });
    }
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(view);
    observer.observe(cell);
    return () => observer.disconnect();
  }, [position, recent, scale, height, selected.key]);

  function navigate(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!recent && ["+", "=", "-", "0"].includes(e.key)) {
      e.preventDefault();
      onZoom(e.key === "0" ? 1 : scale + (e.key === "-" ? -1 : 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      onOpen(selected);
    } else if (["ArrowUp", "ArrowLeft", "ArrowRight", "ArrowDown", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      const next = moveCell(ids, recent ? 1 : columns, position, e.key);
      if (next === undefined || !slots[next]) return;
      onPick(slots[next]);
      (grid.current?.children[next] as HTMLElement)?.focus({ preventScroll: true });
    }
  }

  return (
    <div className="ss-window" ref={windowRef} data-zoom={scale} data-order={recent ? "recent" : "map"}
      onPointerDown={e => {
        if (scale === 1 || e.pointerType !== "mouse" || e.button !== 0) return;
        drag.current = { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop };
      }}
      onPointerMove={e => {
        const start = drag.current;
        if (!start || !(e.buttons & 1)) return;
        const el = e.currentTarget;
        const x = start.x - e.clientX, y = start.y - e.clientY;
        if (!el.hasPointerCapture(e.pointerId)) {
          if (Math.hypot(x, y) < 5) return;
          el.setPointerCapture(e.pointerId);
        }
        el.scrollTo(start.left + x, start.top + y);
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      <div ref={grid} className={recent ? "ss-recent" : "ss-map"} role="toolbar"
        aria-label={recent ? "Sessions by recent activity" : "Sessions by similarity"}
        aria-description="Arrow keys select a session. Enter opens it."
        style={recent ? undefined : {
          gridTemplateColumns: "repeat(" + columns + ",minmax(0,1fr))",
          gridTemplateRows: "repeat(" + height + ",minmax(0,1fr))",
          width: scale * 100 + "%", height: scale * 100 + "%", minHeight: scale * height * 20,
        }} onKeyDown={navigate}>
        {slots.map((s, i) => {
          if (!s || !ids[i]) return (
            <span key={"gap-" + i} aria-hidden="true" className="ss-gap">
              {s && <SessionMark id={s.key} />}
            </span>
          );
          const name = recent ? s.title : s.label + ", " + s.title;
          const label = [name, states[s.state], clients[s.client], moment(s.latest)].join(", ");
          return (
            <button type="button" key={s.key} className="ss-cell" data-cell={s.key} data-ink={s.topic % 10}
              data-state={s.state} aria-pressed={s === selected} tabIndex={s === selected ? 0 : -1}
              aria-label={label} title={label} onClick={() => onPick(s)} onDoubleClick={() => onOpen(s)}>
              <SessionMark id={s.key} />
              {recent ? (
                <>
                  <span className="ss-row-title"><strong>{s.title}</strong><small>{harnessText(clients[s.client])} · {moment(s.latest)}</small></span>
                  <span className="ss-row-state"><StateMark state={s.state} />{states[s.state]}</span>
                </>
              ) : (
                <>
                  <StateMark state={s.state} />
                  <span className="ss-label">{s.label}</span>
                  {scale > 1 && <span className="ss-long">{s.title}</span>}
                  {scale > 2 && <span className="ss-when">{moment(s.latest)}</span>}
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
