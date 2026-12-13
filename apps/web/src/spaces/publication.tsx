// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useState } from "react";
import {
  APP_PROPERTIES, appProposalPayload, appReleasePayload, appReleaseReference,
  validateAppDefinition, type AppDefinition, type AppEdits, type AppProperty, type AppProposal, type AppRelease,
} from "@vaportown/contracts";
import {
  appChanges, applyAppEdits, previewAppProposal, previewAppUpdate, selectAppEdits,
} from "@vaportown/domain";
import { appFragment, appPublisher, sha256Text, signAppProposal, signAppRelease, verifyAppRelease, verifyLinkedApp } from "../lib/portable-app";
import { Audience, Copy, useTools, type Desk } from "./controls";
import { Access, Download, Preview } from "./editor";
import { install, loadLibrary, newBook, type Installation, type Library } from "./library";
import { address, review } from "./connection";

function FileContents({ raw }: { raw: string }) {
  const [compact, setCompact] = useState(false);
  return <div className="file-contents">
    <label className="check"><input type="checkbox" checked={compact} onChange={e => setCompact(e.target.checked)} />
      Show exact file text</label>
    <textarea readOnly spellCheck={false} rows={compact ? 6 : 11} aria-label="File contents"
      value={compact ? raw : JSON.stringify(JSON.parse(raw), null, 2)} />
  </div>;
}

export function Proof({ publisher, digest, role = "Publisher" }: {
  publisher: string; digest: string; role?: string;
}) {
  return <dl className="proof">
    <dt>{role} key</dt><dd>{publisher}</dd>
    <dt>SHA-256</dt><dd>{digest}</dd>
  </dl>;
}

export function Differences({ from, edits }: { from: AppDefinition; edits: AppEdits }) {
  return <dl className="diff">
    {APP_PROPERTIES.filter(k => Object.hasOwn(edits, k)).map(k =>
      <div key={k}><dt>{k}</dt><dd><del>{JSON.stringify(from[k])}</del> → <ins>{JSON.stringify(edits[k])}</ins></dd></div>)}
  </dl>;
}

export function FileView({ file, desk, warning }: {
  file: AppRelease | AppProposal; desk: Desk; warning?: string;
}) {
  const { run, send, open } = useTools();
  const raw = JSON.stringify(file);
  const release = file.format === "vapor-app-release-v1" ? file : null;
  const name = release ? release.definition.id + "-v" + release.definition.version + ".vapor-app.json" : "changes.vapor-proposal.json";
  const { detail, online } = desk;
  return <>
    {warning && <p role="alert">{warning}</p>}
    <p>{release ? "Share this file to let someone inspect the published version." :
      "Send this file to the publisher. They can review the selected changes against your base version."}</p>
    <small>The file includes the public signing key. Check the labels for private information.
      {release && " Anyone with the app link can read the whole file. The link can stay in browser history."}</small>
    <FileContents raw={raw} />
    <div className="actions">
      {release && <Copy label="Copy app link" text={new URL("/spaces/" + appFragment(release), location.origin).href} />}
      <Copy label="Copy file" text={raw} />
      <Download key={raw} label={release ? "Download app" : "Download proposal"} name={name} bytes={raw} />
      {detail && !detail.archived && online && release?.reusable && <button className="primary" onClick={() => open({
        title: "Offer app", shared: true, content: <>
          <Audience detail={detail} />
          <p>Members can keep this version and use it elsewhere, even if they leave. Each person chooses whether to install it.</p>
          <FileContents raw={raw} />
          <button className="primary" onClick={() => run(() => send(online, {
            ...review(detail), action: "offer", package: raw,
          }))}>Offer to members</button>
        </>,
      })}>Offer in this space</button>}
    </div>
  </>;
}

// spec[impl app.install.binding]
// Opening a link never installs or updates an app. The recipient chooses a collection.
export function LinkedApp({ hash, local }: { hash: string; local: Library }) {
  const [file, setFile] = useState<AppRelease | null>();
  const { busy } = useTools();
  useEffect(() => {
    let current = true;
    void verifyLinkedApp(hash).then(result => {
      if (current) setFile(result);
    }).catch(() => { if (current) setFile(null); });
    return () => { current = false; };
  }, [hash]);
  return <section className="linked-app">
    <a href="#">← Spaces</a>
    <h1>Review app</h1>
    {file === undefined ? <p role="status">Verifying the signed file…</p> : !file ?
      <p role="alert">Could not verify this app link. Ask for the signed file or the complete link.</p> :
      <fieldset className="panel-content" disabled={busy}>
        <Receive local={local} file={file} />
        <div className="actions">
          <Download bytes={JSON.stringify(file)} name={file.definition.id + "-v" + file.definition.version + ".vapor-app.json"} label="Download app" />
        </div>
      </fieldset>}
  </section>;
}

type Publication = {
  publisher: string; payload: string; digest: string; view: AppDefinition; proposal: boolean; edits: AppEdits;
};

// spec[impl app.share.definition]
// spec[impl app.revision.proposal]
// The signing operation reconstructs the canonical payload and checks the displayed digest.
export function Publish({ desk, app, proposal }: { desk: Desk; app: Installation; proposal?: AppProposal }) {
  const { open, save, run } = useTools();
  const { book, shelf } = desk;
  const base = app.release;
  const [key, setKey] = useState("");
  const [problem, setProblem] = useState("");
  const [ready, setReady] = useState<Publication | null>(null);
  const [selected, setSelected] = useState<AppProperty[]>([]);
  const [reusable, setReusable] = useState(base?.reusable ?? true);
  useEffect(() => {
    let current = true;
    void (async () => {
      if (base) await verifyAppRelease(JSON.stringify(base));
      const signer = await appPublisher(book.profile);
      if (current) setKey(signer);
    })().catch(() => {
      if (current) setProblem("Could not verify the app or open a signing key. Check this browser’s Ed25519 and storage support.");
    });
    return () => { current = false; };
  }, [base, book.profile]);

  if (problem) return <p role="alert">{problem}</p>;
  if (!key) return <p role="status">Opening your signing key…</p>;
  const contributor = !!base && base.publisher !== key;
  let changes = base ? appChanges(base.definition, app.view) : {};
  let original: AppRelease | undefined;
  if (proposal) {
    if (contributor || !base) return <p role="alert">Open this proposal in the browser that published the app.</p>;
    original = shelf.releases.find(r => r.digest === proposal.base.digest);
    if (!original) return <p role="alert">The proposed edits need a base release this browser does not have.</p>;
    try {
      const result = previewAppProposal(original, base, proposal);
      if (result.conflicts.length) return <>
        <p role="alert">Both sides changed {result.conflicts.join(", ")}. The active edition is unchanged.</p>
        <Differences from={original.definition} edits={proposal.edits} />
        <p>Ask for a proposal against version {base.definition.version}.</p>
      </>;
      changes = result.edits;
    } catch {
      return <p role="alert">The proposal does not match the selected app and base version.</p>;
    }
  }
  const options = APP_PROPERTIES.filter(k => Object.hasOwn(changes, k));
  async function prepare() {
    const edits = base ? selectAppEdits(changes, selected) : {};
    if (original) await verifyAppRelease(JSON.stringify(original));
    const view = base && !contributor ? validateAppDefinition({
      ...applyAppEdits(base.definition, edits), version: base.definition.version + 1,
    }) : app.view;
    const payload = contributor && base
      ? appProposalPayload(key, appReleaseReference(base), edits)
      : appReleasePayload(key, view, reusable);
    setReady({ publisher: key, payload, digest: await sha256Text(payload), view, proposal: contributor, edits });
  }

  if (!ready) return <>
    <h3>{app.view.name}{base && " · v" + base.definition.version}</h3>
    {proposal && original && <>
      <p>Proposal against version {original.definition.version} · {original.digest}</p>
      <Proof publisher={proposal.contributor} role="Contributor" digest={proposal.digest} />
      <Differences from={original.definition} edits={proposal.edits} />
    </>}
    {base && <p>{options.length === 0 ? (proposal ? "These changes are already included." :
      "Edit the app before preparing a new version.") : "Choose changes to send. Unselected edits stay in your browser."}</p>}
    {!!base && !!options.length && <>
      <Differences from={base.definition} edits={changes} />
      <div className="choices">{options.map(k => <label key={k}>
        <input type="checkbox" checked={selected.includes(k)}
          onChange={e => setSelected(e.target.checked ? [...selected, k] : selected.filter(field => field !== k))} />{k}
      </label>)}</div>
    </>}
    {!contributor && <label className="check"><input type="checkbox" checked={reusable}
      onChange={e => setReusable(e.target.checked)} />Allow people to use this release in other collections</label>}
    <p className="muted">A signed file includes your public key. Keep this browser profile to sign future versions. Creating the file sends nothing.</p>
    <button className="primary" disabled={!!base && !selected.length} onClick={() => run(prepare)}>
      {contributor ? "Review proposal" : "Review release"}
    </button>
  </>;

  async function confirm(reviewed: Publication) {
    const current = (await loadLibrary(book.profile)).books.find(row => row.id === book.id);
    if (!current || current.generation !== book.generation) throw new Error("The collection changed. Reopen the review.");
    if (reviewed.proposal && base) {
      const file = await signAppProposal(base, reviewed.edits, book.profile, reviewed.digest);
      open({ title: "Signed proposal", content: <FileView desk={desk} file={file} /> });
      return;
    }
    const file = await signAppRelease(reviewed.view, reusable, book.profile, reviewed.digest);
    let warning = "";
    try {
      const local = base ? previewAppUpdate(base, app.view, file) : null;
      // A proposal can overlap a personal edit even if it merges with the published version.
      const view = local?.conflicts.length ? { ...app.view, version: file.definition.version } :
        local?.definition ?? file.definition;
      await save(install(book, { view, release: file }, app));
    } catch {
      warning = "This release was signed, but the collection changed or storage failed. Download it and reopen it to finish installing.";
    }
    open({ title: "Signed app", content: <FileView desk={desk} file={file} warning={warning} /> });
  }

  return <>
    <p>{ready.proposal ? "Check the exact changes and base." :
      reusable ? "Anyone with the file can reuse this layout." : "This file is for inspection only."}</p>
    <p className="muted">Check every label. Posts, favorites, private names, and access stay out of the file.</p>
    <FileContents raw={ready.payload} />
    <Proof publisher={ready.publisher} role={ready.proposal ? "Contributor" : "Publisher"} digest={ready.digest} />
    <div className="actions">
      <button onClick={() => setReady(null)}>Back</button>
      <button className="primary" onClick={() => run(() => confirm(ready))}>{ready.proposal ? "Sign proposal" : "Sign release"}</button>
    </div>
  </>;
}

// spec[impl app.revision.update]
export function Receive({ desk, local, file }: { file: AppRelease } &
  ({ desk: Desk; local?: never } | { desk?: never; local: Library })) {
  const { run, save } = useTools();
  const [agreed, setAgreed] = useState(false);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [fresh] = useState(() => newBook("local", crypto.randomUUID()));
  const shelf = desk ? desk.shelf : local;
  const book = desk?.book ?? shelf.books.find(candidate => candidate.id === selected) ?? { ...fresh, name: name.trim() };
  const destination = desk?.name ?? book.name;
  const prior = book.apps.find(app => app.release?.publisher === file.publisher && app.view.id === file.definition.id);
  const history = shelf.releases.filter(r => r.publisher === file.publisher && r.definition.id === file.definition.id);
  const different = book.apps.some(a => a.view.id === file.definition.id && a.release?.publisher !== file.publisher);
  let view = file.definition;
  let refusal = "";
  if (history.some(r => r.definition.version === view.version && r.digest !== file.digest)) {
    refusal = "A different file already uses this publisher, app ID, and version.";
  } else if (!file.reusable) {
    refusal = "The publisher allows inspection only.";
  } else if (prior?.release) {
    try {
      const update = previewAppUpdate(prior.release, prior.view, file);
      if (update.conflicts.length) {
        refusal = "Conflicting edits to " + update.conflicts.join(", ") + ". Your edition is unchanged. Resolve your edits in the editor and try again.";
      } else view = update.definition;
    } catch {
      refusal = "This collection already has this version or a newer one.";
    }
  }
  return <>
    <h3>{file.definition.name} · v{file.definition.version}</h3>
    <Proof publisher={file.publisher} digest={file.digest} />
    <small>Signature verified. Compare the key with the publisher through a channel you trust.</small>
    <Preview view={view} />
    <Access view={view} />
    <details><summary>Signed definition</summary><FileContents raw={JSON.stringify(file)} /></details>
    {!desk && file.reusable && <>
      <label>On this browser
        <select value={selected} onChange={e => { setSelected(e.target.value); setAgreed(false); }}>
          <option value="">New empty collection</option>
          {shelf.books.map(option => <option value={option.id} key={option.id}>{option.name}</option>)}
        </select>
      </label>
      {!selected && <label>Collection name<input maxLength={64} value={name}
        onChange={e => { setAgreed(false); setName(e.target.value); }} /></label>}
    </>}
    {prior?.release && <>
      <h3>From version {prior.release.definition.version}</h3>
      <Differences from={prior.release.definition} edits={appChanges(prior.release.definition, {
        ...file.definition, version: prior.release.definition.version,
      })} />
    </>}
    {different && <p className="callout">Another publisher uses this app ID here. This installs a separate app.</p>}
    {refusal ? <p role="alert">{refusal}</p> : <>
      <label className="check"><input type="checkbox" disabled={!destination} checked={agreed} onChange={e => setAgreed(e.target.checked)} />
        Use this publisher’s app with {destination || "the new collection"} in this browser. I can reuse this version elsewhere.</label>
      <div className="actions">
        <button className="primary" disabled={!agreed || !destination}
          onClick={() => run(() => save(install(book, { view, release: file }, prior), desk ? undefined : address("local", book.id)))}>
          {prior ? "Apply update" : "Install app"}
        </button>
      </div>
    </>}
  </>;
}
