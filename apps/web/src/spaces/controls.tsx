// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { SpaceDetail, SpaceReceipt } from "@vaportown/contracts";
import type { Action, Cloud } from "./connection";
import type { Book, Library } from "./library";

export type Connected = Extract<Cloud, { status: "ready" }>;
export interface Desk {
  name: string;
  book: Book;
  detail: SpaceDetail | null;
  shelf: Library;
  online: Connected | null;
}
export interface Panel {
  title: string;
  content: ReactNode;
  shared?: boolean;
}
export interface Tools {
  open: (panel: Panel) => void;
  close: () => void;
  busy: boolean;
  run: (act: () => Promise<void>) => void;
  save: (book: Book, to?: string, remove?: boolean) => Promise<void>;
  send: (person: Connected, action: Action, then?: (reply: SpaceReceipt) => Promise<void>) => Promise<void>;
  refresh: () => void;
}
export const Controls = createContext<Tools | null>(null);
export function useTools(): Tools {
  const value = useContext(Controls);
  if (!value) throw new Error("Open Spaces before using this action.");
  return value;
}

export function Overlay({ panel, error, retry }: {
  panel: Panel; error: string; retry: (() => void) | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { close, busy } = useTools();
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
    ref.current?.querySelector<HTMLElement>("[data-first]")?.focus();
  }, [panel]);
  return <dialog ref={ref} aria-labelledby="panel-title" onCancel={e => {
    e.preventDefault();
    if (!busy) close();
  }}>
    <div className="panel-header">
      <h2 id="panel-title">{panel.title}</h2>
      <button type="button" className="quiet" disabled={busy} onClick={close}>Close</button>
    </div>
    <fieldset disabled={busy || !!retry} className="panel-content">{panel.content}</fieldset>
    {busy && <p className="flash" role="status">Working…</p>}
    {error && <div className="flash" role="alert">{error} {retry &&
      <button type="button" onClick={retry} disabled={busy}>Retry request</button>}</div>}
  </dialog>;
}

export function Copy({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  useEffect(() => setResult(null), [text]);
  return <>
    <button type="button" onClick={() => void Promise.resolve().then(() => navigator.clipboard.writeText(text))
      .then(() => setResult("copied")).catch(() => setResult("failed"))}>
      {result === "copied" ? "Copied" : label}
    </button>
    {result === "failed" && <label>Copy this text<input value={text} readOnly onFocus={e => e.target.select()} /></label>}
  </>;
}

export function Audience({ detail }: { detail: SpaceDetail }) {
  return <div className="callout">
    <strong>{detail.name}</strong>
    <p>{detail.members.length} {detail.members.length === 1 ? "member" : "members"} · {detail.members.map(m => m.label).join(", ")}</p>
    <small>Future members can read the history. Vapor hosts the content and can read it.</small>
  </div>;
}

export function LocalNotice() {
  return <p className="muted">Stored in this browser profile. Other people using this profile can see it. Clearing site data removes your local work and signing key.</p>;
}
