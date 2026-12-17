// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "./HarnessText";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion, useStageVisibility } from "@vaportown/mockups/use-stage-visibility";
import "./tour-controls.css";

export interface Chapter {
  readonly label: string;
  readonly short: string;
  readonly caption: string;
}

interface Frame {
  readonly chapter: number;
  readonly ms: number;
}

// Each demo plays once. Selecting a chapter goes to a stable frame and stops
// the clock. A tab switch, a hidden stage, or a pause preserves the time left.
export function useTour(frames: readonly Frame[], initial = 0, autoplay = true, onReplay?: () => void) {
  const stage = useRef<HTMLDivElement>(null);
  const visible = useStageVisibility(stage, 0.35);
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(initial);
  const [playing, setPlaying] = useState(autoplay && !reduced);
  const frame = frames[index]!;
  const done = !frame.ms;
  const running = playing && visible && !done;
  const elapsed = useRef(0);

  useEffect(() => {
    if (reduced) setPlaying(false);
  }, [reduced]);

  useEffect(() => {
    elapsed.current = 0;
  }, [index]);

  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    const timer = setTimeout(() => setIndex(index + 1), Math.max(0, frame.ms - elapsed.current));
    return () => {
      clearTimeout(timer);
      elapsed.current += performance.now() - start;
    };
  }, [frame.ms, index, running]);

  function seek(next: number) {
    setPlaying(false);
    setIndex(next);
  }

  function toggle() {
    if (done) { onReplay?.(); setIndex(0); }
    setPlaying(done || !playing);
  }

  return {
    stage, index, running, seek, toggle, pause: () => setPlaying(false),
    action: done ? "Replay" : playing ? "Pause" : "Play",
    chapter: frame.chapter,
  };
}

export function TourControls({ label, chapters, current, select, playback, caption }: {
  readonly label: string;
  readonly chapters: readonly Chapter[];
  readonly current: number;
  readonly select: (chapter: number) => void;
  readonly playback?: ReturnType<typeof useTour>;
  readonly caption?: ReactNode;
}) {
  const action = playback?.action;
  return (
    <div className="tour-controls">
      <div role="group" className="tour-steps" aria-label={label}>
        {chapters.map((item, i) => (
          <button key={item.label} type="button" aria-label={item.label} aria-pressed={i === current}
            onClick={() => select(i)}>
            <span className="tour-full">{item.label}</span>
            <span className="tour-short">{item.short}</span>
          </button>
        ))}
        {playback && (
          <button type="button" className="tour-play" aria-label={action} title={action}
            onClick={playback.toggle}>
            <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="currentColor">
              {action === "Pause" ? <path d="M5 3h3v14H5zM12 3h3v14h-3z" /> :
                action === "Play" ? <path d="M5 3.5q0-1 1-.5l10.5 6.4q.9.6 0 1.2L6 17q-1 .5-1-.5z" /> :
                <path d="M3.5 7.5A7 7 0 1 1 3.9 13M3.5 3v4.5h4.6" fill="none" stroke="currentColor"
                  strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />}
            </svg>
            <span className="tour-full">{action}</span>
          </button>
        )}
      </div>
      <p className="tour-caption" aria-live={playback?.running ? "off" : "polite"} aria-atomic="true">
        {typeof caption === "string" ? harnessText(caption) : caption ?? harnessText(chapters[current]!.caption)}
      </p>
    </div>
  );
}

export function EnlargeIcon() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d="M4 10v6h6M4 16l5-5M16 10V4h-6m6 0-5 5" />
    </svg>
  );
}

export function TourZoom({ title, onClose, children }: {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const zoom = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    zoom.current?.showModal();
  }, []);
  // Restore native focus and clear the parent selection in the same action.
  // A chapter change can unmount the dialog before its queued close event.
  function dismiss() {
    zoom.current?.close();
    onClose();
  }
  return (
    <dialog ref={zoom} className="tour-zoom" aria-label={title}
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onClick={event => { if (event.target === zoom.current) dismiss(); }}>
      <div><button type="button" onClick={dismiss} className="btn btn-compact">Close</button></div>
      <div className="tour-zoom-scroll" role="region" aria-label={title + " preview"} tabIndex={0}>
        {children}
      </div>
    </dialog>
  );
}
