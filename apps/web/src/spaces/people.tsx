// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { spaceRecipient, type SpaceInvite } from "@vaportown/contracts";
import { verifyAppRelease } from "../lib/portable-app";
import { address, review, type Action } from "./connection";
import { Copy, LocalNotice, useTools, type Connected, type Desk } from "./controls";
import { copySetup, newBook, saveBook, type Installation } from "./library";
import { Access, Preview } from "./editor";

function Retention() {
  return <p className="muted">Vapor hosts this space and can read it. Members, including people who join later, can read its history.
    Your posts, app offers, and chosen name can remain after you leave or delete your Vapor sign-in. The last person to leave closes the space.</p>;
}

export function Create({ shared, app }: { shared: Connected | null; app?: Installation | undefined }) {
  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [include, setInclude] = useState(false);
  const { run, save, send } = useTools();
  return <form onSubmit={e => {
    e.preventDefault();
    run(async () => {
      const title = name.trim();
      if (!title) throw new Error("Give the collection a name.");
      if (app?.release) await verifyAppRelease(JSON.stringify(app.release));
      if (shared) {
        await send(shared, { action: "create", name: title, label: label.trim() },
          app ? async ({ spaceId }) => saveBook(copySetup(shared.profile, spaceId, "", app)) : undefined);
      } else {
        const id = crypto.randomUUID();
        const next = app ? copySetup("local", id, title, app) : newBook("local", id, title);
        await save(next, address("local", id));
      }
    });
  }}>
    <label>{shared ? "Space name" : "Collection name"}
      <input data-first value={name} required maxLength={64} onChange={e => setName(e.target.value)}
        placeholder={shared ? "e.g. Neighborhood garden" : "e.g. Reading list"} />
    </label>
    {shared ? <>
      <label>Your name here<input value={label} required maxLength={32} onChange={e => setLabel(e.target.value)} /></label>
      <Retention />
    </> : <LocalNotice />}
    {app?.release && <>
      <Preview view={app.release.definition} />
      <Access view={app.release.definition} />
      <label className="check"><input type="checkbox" checked={include} onChange={e => setInclude(e.target.checked)} />
        Use version {app.release.definition.version} in this empty collection. Leave posts, personal edits, favorites, and members behind.</label>
    </>}
    <div className="actions"><button type="submit" className="primary" disabled={!name.trim() || (!!shared && !label.trim()) || (!!app && !include)}>
      {shared ? "Create space" : "Create collection"}
    </button></div>
  </form>;
}

export function Invitation({ person, invite }: { person: Connected; invite: SpaceInvite }) {
  const [label, setLabel] = useState("");
  const { send, run } = useTools();
  return <>
    <h3>{invite.name}</h3>
    <small>Invitation expires {new Date(invite.expiresAtMs).toLocaleString()}</small>
    <Retention />
    <p>Joining gives you access to this space. It leaves everyone’s devices and harnesses separate.</p>
    <label>Your name here<input data-first maxLength={32} value={label} onChange={e => setLabel(e.target.value)} /></label>
    <div className="actions">
      <button onClick={() => run(() => send(person, { action: "decline", spaceId: invite.spaceId, inviteId: invite.id }))}>Decline</button>
      <button className="primary" disabled={!label.trim()}
        onClick={() => run(() => send(person, { action: "accept", spaceId: invite.spaceId, inviteId: invite.id, label: label.trim() }))}>Join space</button>
    </div>
  </>;
}

export function Members({ desk }: { desk: Desk }) {
  const { open, run, send, save } = useTools();
  const { book } = desk;
  const detail = desk.detail!;
  const online = desk.online!;
  const owner = detail.role === "owner";
  const manage = owner && !detail.archived;
  const [code, setCode] = useState("");
  const [local, setLocal] = useState(book.aliases);
  const base = review(detail);
  function ask(title: string, message: string, command: Action) {
    open({ title, shared: true, content: <>
      <h3>{detail.name}</h3>
      <p>{message}</p>
      <button className="primary" onClick={() => run(() => send(online, command))}>{title}</button>
    </> });
  }
  return <>
    <div className="split">
      <strong>{detail.name}</strong>
      <Copy label="Copy space link" text={location.origin + location.pathname + address("space", detail.id)} />
    </div>
    <small>Only members can open the link. Compare the short member IDs when names match.</small>
    {detail.members.map(m => <div className="member" key={m.id}>
      <div className="split"><span>{m.label} · {m.id.slice(0, 8)}</span><small>{m.role}{m.id === detail.me && " · you"}</small></div>
      <label className="inline">Private label
        <input value={local[m.id] ?? ""} maxLength={32} onChange={e => setLocal({ ...local, [m.id]: e.target.value })} />
      </label>
      {manage && m.id !== detail.me && <div className="toolbar">
        {!detail.transferTo && <button onClick={() => ask("Offer ownership", "Ask " + m.label + " (" + m.id.slice(0, 8) +
          ") to manage this space. You remain owner until they accept.", { ...base, action: "transfer", memberId: m.id })}>Offer ownership</button>}
        <button className="danger" onClick={() => ask("Remove member", "Remove " + m.label + " (" + m.id.slice(0, 8) +
          ") from this space? Their contributions stay here.", { ...base, action: "remove", memberId: m.id })}>Remove</button>
      </div>}
    </div>)}
    <div className="actions">
      <button onClick={() => run(() => save({ ...book, aliases: local }))}>Save private labels</button>
    </div>
    {manage && <>
      <h3>Invite a person</h3>
      <p>Ask them to copy their contact code from Spaces. They can see this space’s name before joining.</p>
      <label>Contact code<input value={code} autoCapitalize="off" autoCorrect="off"
        maxLength={36} placeholder="vps_…" onChange={e => setCode(e.target.value.trim())} /></label>
      <button className="primary" disabled={!spaceRecipient(code) || code === online.index.code}
        onClick={() => run(() => send(online, { ...base, action: "invite", recipient: code }))}>Invite</button>
      {detail.invites.map(inv => <div className="split" key={inv.id}>
        <small>{inv.code} · expires {new Date(inv.expiresAtMs).toLocaleDateString()}</small>
        <button onClick={() => run(() => send(online, { ...base, action: "revoke", inviteId: inv.id }))}>Revoke invite</button>
      </div>)}
    </>}
    {detail.transferTo && !detail.archived && (owner || detail.transferTo === detail.me) && <div className="callout">
      <p>Ownership offered to {detail.members.find(m => m.id === detail.transferTo)?.label}.</p>
      <div className="toolbar">
        {!owner && <button onClick={() => ask("Accept ownership", "You will manage invitations, members, and moderation.",
          { ...base, action: "acceptTransfer" })}>Accept ownership</button>}
        <button onClick={() => run(() => send(online, { ...base, action: "cancelTransfer" }))}>{owner ? "Cancel transfer" : "Decline ownership"}</button>
      </div>
    </div>}
    <Retention />
    {manage ? <button className="danger" onClick={() => ask("Archive space",
      "Stop new posts and invitations permanently. Members can read the archive or leave. To keep the space active when you leave, offer ownership first.",
      { ...base, action: "archive" })}>Archive space</button> :
      <button className="danger" onClick={() => ask("Leave space", detail.members.length === 1 ?
        "You are the last member. Leaving permanently deletes this space and all its posts." :
        "You will lose access. Others keep your contributions. You can keep reusable app files.",
      { ...base, action: "leave" })}>Leave space</button>}
  </>;
}

export function LocalSettings({ desk }: { desk: Desk }) {
  const { run, open, save } = useTools();
  const [name, setName] = useState(desk.name);
  return <>
    <label>Collection name<input value={name} maxLength={64} onChange={e => setName(e.target.value)} /></label>
    <LocalNotice />
    <div className="actions">
      <button className="danger" onClick={() => open({ title: "Delete collection", content: <>
        <p>Delete {desk.name}, all {desk.book.items.length} posts, and your edits in this browser? Saved releases remain available.</p>
        <button className="danger" onClick={() => run(() => save(desk.book, "#", true))}>Delete permanently</button>
      </> })}>Delete collection</button>
      <button className="primary" disabled={!name.trim()} onClick={() => run(() => save({ ...desk.book, name: name.trim() }))}>Rename</button>
    </div>
  </>;
}
