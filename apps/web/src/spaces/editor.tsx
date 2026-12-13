// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useState } from "react";
import {
  APP_FIELDS, APP_LAYOUTS, parseAppDefinition, validateAppDefinition, type AppDefinition,
  type AppLayout, type SpaceItem,
} from "@vaportown/contracts";
import { appChanges } from "@vaportown/domain";
import { useTools, type Desk } from "./controls";
import { blankApp, install, type Installation } from "./library";
import { Listing } from "./posts";

export const layoutNames: Record<AppLayout, string> = {
  list: "List", cards: "Cards", date: "By date", tag: "By tag", author: "By author",
};

const samples: SpaceItem[] = [
  { id: "1", author: "a", authorLabel: "Rae", revision: 1, createdAtMs: 0, updatedAtMs: 0,
    title: "Island atlas", date: "2026-06-08", note: "A map drawn from memory.", url: "", tag: "Maps" },
  { id: "2", author: "b", authorLabel: "Jo", revision: 1, createdAtMs: 0, updatedAtMs: 0,
    title: "Sea glass", date: "2026-06-02", note: "A study in green and blue.", url: "", tag: "Objects" },
];

export function Preview({ view }: { view: AppDefinition }) {
  return <section className="preview">
    <div className="split"><strong>{view.name}</strong><small>Sample · {view.itemLabel}</small></div>
    <Listing items={samples} view={view} />
  </section>;
}

export function Access({ view }: { view: AppDefinition }) {
  const fields = [...new Set(["title", ...view.fields, ...(["date", "author", "tag"].includes(view.layout) ? [view.layout] : [])])];
  return <p className="muted">Reads {fields.join(", ")}. The app can display posts in the collection you choose. Posting and editing each take a separate action.</p>;
}

export function Download({ bytes, name, label }: { bytes: string; name: string; label: string }) {
  const [href, setHref] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/json" }));
    setHref(url);
    return () => URL.revokeObjectURL(url);
  }, [bytes]);
  return <a className="button" href={href || undefined} download={name}>{label}</a>;
}

export function Editor({ desk, prior }: { desk: Desk; prior?: Installation }) {
  const { save, run } = useTools();
  const [initial] = useState(() => prior?.view ?? blankApp());
  const [edited, setEdited] = useState(initial);
  const [source, setSource] = useState<string | null>(null);
  let parsed: AppDefinition | null = null;
  let validation = "";
  try {
    const next = source === null ? validateAppDefinition(edited) : parseAppDefinition(source);
    if (prior) appChanges(initial, next);
    else if (next.version !== 1) throw new Error("Start an app at version 1.");
    parsed = next;
  } catch (cause) {
    validation = cause instanceof Error ? cause.message : "Check the app definition.";
  }
  const view = parsed;
  return <>
    <div className="tabs">
      <button aria-pressed={source === null} disabled={!view && source !== null}
        onClick={() => { if (view) setEdited(view); setSource(null); }}>Layout</button>
      <button aria-pressed={source !== null} onClick={() => setSource(source ?? JSON.stringify(edited, null, 2))}>Source</button>
    </div>
    {source !== null ? <>
      <label>App definition<textarea rows={14} spellCheck={false} value={source} maxLength={8193}
        onChange={e => setSource(e.target.value)} /></label>
      <div className="split">
        <small>Paste JSON from your editor. The query must be items.list.</small>
        {view && <Download bytes={JSON.stringify(view, null, 2)} name={view.id + ".json"} label="Save source" />}
      </div>
      <button onClick={() => setSource(null)}>Discard source edits</button>
    </> : <>
      <div className="pair">
        <label>App name<input data-first value={edited.name} maxLength={80}
          onChange={e => setEdited({ ...edited, name: e.target.value })} /></label>
        <label>Post label<input value={edited.itemLabel} maxLength={40}
          onChange={e => setEdited({ ...edited, itemLabel: e.target.value })} /></label>
      </div>
      <div className="choices" role="group" aria-label="Layout">
        {APP_LAYOUTS.map(layout => <button key={layout} aria-pressed={layout === edited.layout}
          onClick={() => setEdited({ ...edited, layout })}>{layoutNames[layout]}</button>)}
      </div>
      <div className="choices" role="group" aria-label="Visible fields">
        {APP_FIELDS.map(f => <label key={f}><input type="checkbox" checked={edited.fields.includes(f)}
          onChange={e => setEdited({ ...edited,
            fields: e.target.checked ? [...edited.fields, f] : edited.fields.filter(field => field !== f) })} />{f}</label>)}
      </div>
    </>}
    {view && <><Preview view={view} /><Access view={view} /></>}
    {validation && <p role="alert">{validation}</p>}
    <div className="actions">
      <small>Only your view of {desk.name} changes.</small>
      <button className="primary" disabled={!view} onClick={() => {
        if (view) run(() => save(install(desk.book, { view, release: prior?.release ?? null }, prior)));
      }}>{prior ? "Save my edits" : "Use in this collection"}</button>
    </div>
  </>;
}
