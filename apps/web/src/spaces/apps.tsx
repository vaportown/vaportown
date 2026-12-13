// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { MAX_APP_BYTES, type AppRelease } from "@vaportown/contracts";
import { appChanges } from "@vaportown/domain";
import { verifyAppProposal, verifyAppRelease } from "../lib/portable-app";
import { useTools, type Desk } from "./controls";
import { Access, Editor, layoutNames, Preview } from "./editor";
import { identity, install, type Installation, type Library } from "./library";
import { FileView, Publish, Receive } from "./publication";

function fileName(file: AppRelease) {
  return file.definition.name + " · v" + file.definition.version + " · " + file.publisher.slice(0, 10);
}

export function Import({ desk, local }: { desk: Desk; local?: never } | { desk?: never; local: Library }) {
  const { open, run } = useTools();
  const [raw, setRaw] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function read(file: File) {
    setError("");
    setLoading(true);
    setRaw("");
    try {
      if (file.size > MAX_APP_BYTES) throw new Error();
      setRaw(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer()));
    } catch {
      setError("Choose a UTF-8 app or proposal file of up to 8192 bytes.");
    } finally { setLoading(false); }
  }
  async function check(text: string) {
    if (text.startsWith('{"format":"vapor-app-proposal-v1"')) {
      const proposal = await verifyAppProposal(text);
      if (!desk) throw new Error("Open the publisher’s collection to review this proposal.");
      const app = desk.book.apps.find(a => a.release?.publisher === proposal.base.publisher && a.view.id === proposal.base.id);
      if (!app) throw new Error("Open this proposal in a collection with the publisher’s app.");
      open({ title: "Review proposal", content: <Publish desk={desk} app={app} proposal={proposal} /> });
    } else {
      const file = await verifyAppRelease(text);
      open({ title: "Review app", content: desk ? <Receive desk={desk} file={file} /> : <Receive local={local} file={file} /> });
    }
  }
  const available = (desk ? desk.shelf : local).releases.filter(f => f.reusable).sort((a, b) => b.definition.version - a.definition.version);
  return <>
    <p>Preview a signed file with sample posts before choosing any records.</p>
    <input data-first aria-label="Signed file" type="file" accept=".json,application/json" disabled={loading}
      onChange={e => { if (e.target.files?.[0]) void read(e.target.files[0]); }} />
    <label>Or paste the signed file<textarea rows={3} value={raw} disabled={loading} spellCheck={false}
      maxLength={MAX_APP_BYTES + 1} onChange={e => { setError(""); setRaw(e.target.value); }} /></label>
    {error && <p role="alert">{error}</p>}
    <div className="actions">
      <button className="primary" disabled={loading || !raw} onClick={() => run(() => check(raw))}>Verify file</button>
    </div>
    {!!desk?.detail?.offers.length && <>
      <h3>Offered here</h3>
      {desk.detail.offers.map(offer => {
        const file: AppRelease = JSON.parse(offer.package);
        return <button className="wide" key={offer.id} onClick={() => run(() => check(offer.package))}>
          {fileName(file)} · via {offer.authorLabel}
        </button>;
      })}
    </>}
    {!!available.length && <>
      <h3>Saved releases</h3>
      {available.map(file => <button className="wide" key={file.digest} onClick={() => run(() => check(JSON.stringify(file)))}>
        {fileName(file)}
      </button>)}
    </>}
  </>;
}

function Versions({ desk, app }: { desk: Desk; app: Installation }) {
  const { run, save, open } = useTools();
  return <>
    <p>Your last 20 changes stay in this browser. Restoring creates another edit to the active version.</p>
    {app.previous.map(({ view }, i) => <details key={i}>
      <summary>{i + 1} back · {view.name} · {layoutNames[view.layout]}</summary>
      <Preview view={view} />
      <Access view={view} />
      <button onClick={() => run(() => save(install(desk.book, {
        release: app.release, view: { ...view, version: app.view.version },
      }, app)))}>Restore this edition</button>
    </details>)}
    <div className="actions">
      <button className="danger" onClick={() => open({ title: "Remove app", content: <>
        <p>Remove {app.view.name} and its local edits from {desk.name}? Posts, favorites, and saved releases stay available.</p>
        <button className="danger" onClick={() => run(() => save({ ...desk.book, active: null,
          apps: desk.book.apps.filter(next => identity(next) !== identity(app)),
        }))}>Remove from collection</button>
      </> })}>Remove app</button>
    </div>
  </>;
}

export function Apps({ desk, active }: { desk: Desk; active: Installation | undefined }) {
  const { book, detail } = desk;
  const { open, run, save, busy } = useTools();
  const published = active?.release;
  const edited = active && published && Object.keys(appChanges(published.definition, active.view)).length > 0;
  return <div className="apps-bar">
    <label className="inline">View
      <select value={book.active ?? ""} disabled={busy} onChange={e => {
        const selected = e.target.value;
        run(() => save({ ...book, active: selected || null }));
      }}>
        <option value="">Reader</option>
        {book.apps.map(app => <option key={identity(app)} value={identity(app)}>
          {app.view.name} {app.release ? "· v" + app.view.version + " · " + app.release.publisher.slice(0, 6) : "· mine"}
        </option>)}
      </select>
    </label>
    <div className="toolbar">
      {active && <button onClick={() => open({ title: "Edit app", content: <Editor desk={desk} prior={active} /> })}>Edit app</button>}
      {active && (!published || edited) && <button onClick={() => open({
        title: published ? "Share edits" : "Share app", content: <Publish desk={desk} app={active} />,
      })}>{published ? "Share edits" : "Share app"}</button>}
      {published && <button onClick={() => run(async () => {
        const file = await verifyAppRelease(JSON.stringify(published));
        open({ title: "Signed app", content: <FileView desk={desk} file={file} /> });
      })}>Share v{published.definition.version}</button>}
      {active && <button onClick={() => open({ title: "Edition history", content: <Versions desk={desk} app={active} /> })}>History</button>}
      <button onClick={() => open({ title: "Make an app", content: <Editor desk={desk} /> })}>Make app</button>
      <button onClick={() => open({ title: "Open app or proposal", content: <Import desk={desk} /> })}>
        Open app{detail?.offers.length ? " · " + detail.offers.length + " offered" : ""}
      </button>
    </div>
  </div>;
}
