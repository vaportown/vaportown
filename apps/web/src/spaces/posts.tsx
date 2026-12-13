// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState, type ReactNode } from "react";
import {
  APP_FIELDS, validSpaceFields, type AppDefinition, type SpaceDetail, type SpaceFields, type SpaceItem,
} from "@vaportown/contracts";
import { address, currentAudience, review, type Address } from "./connection";
import { Audience, Copy, useTools, type Desk } from "./controls";
import { loadLibrary } from "./library";

const empty: SpaceFields = { title: "", note: "", url: "", tag: "", date: "" };

function contents({ title, note, url, tag, date }: SpaceFields): SpaceFields {
  return { title, note, url, tag, date };
}

function linkFor(url: string) {
  if (!validSpaceFields({ ...empty, title: "Link", url }) || !url) return null;
  return <a className="outbound" href={url} target="_blank" rel="noopener noreferrer">{url}</a>;
}

export function PostBody({ item, view, alias }: {
  item: SpaceFields & Partial<SpaceItem>; view?: AppDefinition | undefined; alias?: string | undefined;
}) {
  const fields = view?.fields ?? APP_FIELDS;
  return <div className="post-body">
    <strong>{item.title}</strong>
    {fields.map(field => {
      switch (field) {
        case "note": return item.note && <p key={field} className="note">{item.note}</p>;
        case "url": return <div key={field}>{linkFor(item.url)}</div>;
        case "date": return item.date && <time key={field} dateTime={item.date}>{item.date}</time>;
        case "tag": return item.tag && <span key={field} className="tag">{item.tag}</span>;
        case "author": return item.authorLabel && <small key={field}>By {alias || item.authorLabel}</small>;
      }
    })}
  </div>;
}

export function Listing({ items, view, aliases = {}, render }: {
  items: SpaceItem[];
  view?: AppDefinition | undefined;
  aliases?: Record<string, string>;
  render?: (item: SpaceItem, body: ReactNode) => ReactNode;
}) {
  const groups = new Map<string, SpaceItem[]>();
  const by = view?.layout;
  for (const item of items) {
    const key = by === "date" ? item.date || "Undated" : by === "tag" ? item.tag || "Untagged" :
      by === "author" ? item.author : "";
    const batch = groups.get(key) ?? [];
    batch.push(item);
    groups.set(key, batch);
  }
  return <div className="groups">
    {[...groups.keys()].sort().map(key => {
      const batch = groups.get(key)!;
      return <section key={key}>
        {key && <h3 className="group-name">{by === "author" ? aliases[key] || batch[0]!.authorLabel : key}</h3>}
        <div className={by === "cards" ? "cards" : "rows"}>
          {batch.map(item => {
            const body = <PostBody item={item} view={view} alias={aliases[item.author]} />;
            return <article key={item.id}>{render ? render(item, body) : body}</article>;
          })}
        </div>
      </section>;
    })}
  </div>;
}

export function ReviewCopy({ desk, source }: { desk: Desk; source: SpaceItem }) {
  const { run, send } = useTools();
  const [target, setTarget] = useState<SpaceDetail | null>(null);
  const [id, setId] = useState("");
  const [error, setError] = useState("");
  const [included, setIncluded] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const person = desk.online!;
  // A new destination needs a new, audience-bound review. Send no private identifiers.
  async function choose(value: string) {
    setTarget(null);
    setId(value);
    setError("");
    if (!value) return;
    setPending(true);
    try {
      setTarget(await currentAudience(value, person.index.code));
    } catch {
      setError("Could not check the audience. Pick a destination again.");
    } finally { setPending(false); }
  }
  const fields = { ...empty, title: source.title };
  const optional = (["note", "url", "date", "tag"] as const).filter(f => source[f]);
  for (const f of optional) if (included.includes(f)) fields[f] = source[f];
  return <>
    <p>Send a snapshot of this post. Changes to the original stay here.</p>
    <label>Destination<select data-first disabled={pending} value={id} onChange={e => void choose(e.target.value)}>
      <option value="">Choose a space</option>
      {person.index.spaces.filter(s => !s.archived).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select></label>
    {error && <p role="alert">{error}</p>}
    {!!optional.length && <div className="choices">Include
      {optional.map(f => <label key={f}><input type="checkbox" checked={included.includes(f)}
        onChange={e => setIncluded(e.target.checked ? [...included, f] : included.filter(k => k !== f))} />{f}</label>)}
    </div>}
    {target && <>
      <Audience detail={target} />
      <h3>Post as {target.members.find(m => m.id === target.me)?.label}</h3>
      <PostBody item={fields} />
      <button onClick={() => run(() => choose(id))}>Review audience again</button>
      <button className="primary" onClick={() => run(async () => {
        const current = (await loadLibrary("local")).books.find(b => b.id === desk.book.id);
        if (!current || current.generation !== desk.book.generation ||
          !current.items.some(i => i.id === source.id && i.revision === source.revision)) {
          throw new Error("The source changed. Refresh and select the post again.");
        }
        await send(person, { ...review(target), action: "add", fields });
      })}>Publish copy</button>
    </>}
  </>;
}

// spec[impl shared-space.post.preview]
export function Composer({ desk, edit }: { desk: Desk; edit?: SpaceItem }) {
  const { detail, book, online, name } = desk;
  const { run, save, send } = useTools();
  const [draft, update] = useState(edit ? contents(edit) : empty);
  const [preview, setPreview] = useState<SpaceDetail | null>(null);
  const [error, setError] = useState("");
  function input(field: keyof SpaceFields) {
    return { value: draft[field], onChange: (e: { target: { value: string } }) => update({ ...draft, [field]: e.target.value }) };
  }
  async function prepare() {
    if (!detail || !online) return;
    setPreview(null);
    const latest = await currentAudience(detail.id, online.index.code);
    if (latest.me !== detail.me || latest.generation !== detail.generation) {
      throw new Error("Access changed. Reopen the space before posting.");
    }
    if (edit && !latest.items.some(i => i.id === edit.id && i.revision === edit.revision)) {
      throw new Error("The post changed. Copy your draft and reopen the post to review the latest version.");
    }
    setPreview(latest);
  }
  async function saveLocal(fields: SpaceFields) {
    const updatedAtMs = Date.now();
    const items = edit ? book.items.map(item => item.id === edit.id
      ? { ...item, ...fields, revision: item.revision + 1, updatedAtMs } : item)
      : [{ ...fields, author: "local", authorLabel: "You", id: crypto.randomUUID(), revision: 1,
        createdAtMs: updatedAtMs, updatedAtMs }, ...book.items];
    return save({ ...book, items });
  }

  if (preview && online) return <>
    <Audience detail={preview} />
    <h3>{edit ? "Publish correction" : "Post"} as {preview.members.find(m => m.id === preview.me)?.label}</h3>
    <PostBody item={draft} />
    <small>Your post and chosen name can remain after you leave or delete your Vapor sign-in.</small>
    <div className="actions">
      <button onClick={() => run(async () => setPreview(null))}>Back to edit</button>
      <button onClick={() => run(prepare)}>Review audience again</button>
      <button className="primary" onClick={() => run(() => send(online, edit
        ? { ...review(preview), action: "edit", fields: draft, itemId: edit.id, revision: edit.revision }
        : { ...review(preview), action: "add", fields: draft }))}>{edit ? "Publish correction" : "Publish post"}</button>
    </div>
  </>;
  return <form onSubmit={e => {
    e.preventDefault();
    const next = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()]));
    if (!validSpaceFields(next)) {
      setError("Give the post a title. Use a complete HTTPS link without a password. Remove any control characters.");
      return;
    }
    setError("");
    update(next);
    if (detail) run(prepare);
    else run(() => saveLocal(next));
  }}>
    <p className="muted">{name} · {detail ? "Review the audience before posting" : "Only in this browser"}</p>
    <label>Title<input data-first required maxLength={120} {...input("title")} /></label>
    <label>Note<textarea rows={4} maxLength={1500} {...input("note")} /></label>
    <label>Link<input type="url" placeholder="https://" maxLength={1024} {...input("url")} /></label>
    <div className="pair">
      <label>Date<input type="date" {...input("date")} /></label>
      <label>Tag<input maxLength={40} {...input("tag")} /></label>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="actions"><button className="primary">{detail ? "Review post" : edit ? "Save changes" : "Save post"}</button></div>
  </form>;
}

export function Star({ desk, item }: { desk: Desk; item: SpaceItem }) {
  const { book } = desk;
  const { save, run, busy } = useTools();
  const active = book.favorites.includes(item.id);
  return <button className="quiet" aria-pressed={active} disabled={busy} onClick={() => run(() => save({ ...book,
    favorites: active ? book.favorites.filter(id => id !== item.id) : [...book.favorites, item.id],
  }))}>{active ? "Favorited" : "Favorite"}</button>;
}

// spec[impl shared-space.reader]
export function Reader({ desk, route }: { desk: Desk; route: Address }) {
  const { book, detail, online } = desk;
  const { run, open, send, save } = useTools();
  const item = (detail?.items ?? book.items).find(i => i.id === route.post);
  const home = address(route.kind, route.id);
  const back = <a href={home}>← {desk.name}</a>;
  if (!item) return <>{back}<h2>Post unavailable</h2></>;
  if (route.revision && route.revision !== item.revision) return <>
    {back}<h2>That revision is unavailable</h2><a href={address(route.kind, route.id, item.id)}>Read the current post</a>
  </>;
  const canEdit = !detail || (!detail.archived && item.author === detail.me);
  const canDelete = canEdit || (detail?.role === "owner" && !detail.archived);
  const here = location.origin + location.pathname;
  return <div className="reader">
    {back}
    <p className="muted">Reader · Revision {item.revision} · {new Date(item.updatedAtMs).toLocaleString()}</p>
    <PostBody item={item} />
    <div className="toolbar">
      <Star desk={desk} item={item} />
      {detail ? <>
        <Copy label="Copy link" text={here + address(route.kind, route.id, item.id)} />
        <Copy label="Cite revision" text={here + address(route.kind, route.id, item.id, item.revision)} />
      </> : online?.index.spaces.some(s => !s.archived) && <button onClick={() => open({
        title: "Post to a space", shared: true, content: <ReviewCopy desk={desk} source={item} />,
      })}>Post to a space</button>}
      {canEdit && <button onClick={() => open({ title: "Edit post", content: <Composer desk={desk} edit={item} /> })}>Edit</button>}
      {canDelete && <button className="danger" onClick={() => open({ title: "Delete post", content: <>
        <p>Delete “{item.title}” from {desk.name}{detail ? " for every member" : ""}?</p>
        <button className="danger" onClick={() => run(async () => {
          if (detail) await send(online!, { ...review(detail), action: "delete", itemId: item.id, revision: item.revision });
          else await save({ ...book, items: book.items.filter(i => i.id !== item.id),
            favorites: book.favorites.filter(id => id !== item.id) }, home);
        })}>Delete this post</button>
      </> })}>Delete</button>}
    </div>
    {detail && <small>Only members can open a link. A revision link reports when the post has changed.</small>}
  </div>;
}
