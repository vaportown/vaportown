// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { StrictMode, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { SpaceCommand, SpaceReceipt } from "@vaportown/contracts";
import { VaporIconMark } from "../components/VaporMark";
import { CANONICAL_VAPOR_ICON_PARAMS } from "../lib/vapor-icon";
import { PORTAL_PATH } from "../data/enterprise";
import { address, getIndex, LostReply, readAddress, submit, type Address, type Cloud } from "./connection";
import { Controls, Copy, Overlay, useTools, type Connected, type Desk, type Panel, type Tools } from "./controls";
import { identity, loadLibrary, newBook, saveBook, type Library } from "./library";
import { Apps, Import } from "./apps";
import { LinkedApp } from "./publication";
import { Composer, Listing, Reader, Star } from "./posts";
import { Create, Invitation, LocalSettings, Members } from "./people";

function Navigator({ local, route, cloud }: { local: Library; route: Address | null; cloud: Cloud }) {
  const { open, refresh } = useTools();
  return <aside>
    <div className="section-top"><h2>On this browser</h2>
      <button aria-label="New collection" className="small" onClick={() => open({
        title: "New collection", content: <Create shared={null} />,
      })}>+</button>
    </div>
    <nav aria-label="Collections">
      {local.books.map(b => <a key={b.id} href={address("local", b.id)}
        aria-current={route?.kind === "local" && b.id === route.id ? "page" : undefined}>
        <span>{b.name}</span><small>{b.items.length}</small>
      </a>)}
      {!local.books.length && <p className="muted">Your collections will appear here.</p>}
    </nav>
    {cloud.status !== "off" && <section className="connected">
      <div className="section-top"><h2>Shared spaces</h2>
        {cloud.status === "ready" && <button className="small" aria-label="New shared space" onClick={() => open({
          title: "New shared space", content: <Create shared={cloud} />, shared: true,
        })}>+</button>}
      </div>
      {cloud.status === "loading" && <p role="status">Checking access…</p>}
      {cloud.status === "offline" && <p>Connection unavailable. <button onClick={refresh}>Try again</button></p>}
      {cloud.status === "guest" && <><a href="/auth" target="_blank" rel="noreferrer">Sign in for invitations ↗</a>
        <p>Return here after signing in.</p></>}
      {cloud.status === "ready" && <>
        <nav aria-label="Shared spaces">
          {cloud.index.spaces.map(s => <a key={s.id} href={address("space", s.id)}
            aria-current={route?.kind === "space" && s.id === route.id ? "page" : undefined}>
            <span>{s.name}</span>{s.archived && <small>Archive</small>}
          </a>)}
        </nav>
        {cloud.index.invites.map(invite => <button className="invite" key={invite.id} onClick={() => open({
          title: "Invitation", content: <Invitation person={cloud} invite={invite} />, shared: true,
        })}>Invitation · {invite.name}</button>)}
        <button className="wide" onClick={() => open({
          title: "My contact code", shared: true, content: <>
            <p>Give this code to someone who can invite you into their space. You choose whether to join.</p>
            <output className="proof">{cloud.index.code}</output>
            <Copy text={cloud.index.code} label="Copy contact code" />
          </>,
        })}>My contact code</button>
      </>}
    </section>}
    <div className="side-help"><p>Share an app by link or file. Each person chooses the collection it can read.</p>
      <a href="/privacy">Privacy</a>
    </div>
  </aside>;
}

function Start({ person, local }: { person: Connected | null; local: Library }) {
  const { open } = useTools();
  return <div className="welcome">
    <div className="overline"><span className="dot" /> Spaces</div>
    <h1>Make a collection<br />your own.</h1>
    <p>Keep notes, links, and dates together. Turn the view into an app your friends can change and use with their own posts.</p>
    <div className="toolbar">
      <button className="primary" onClick={() => open({ title: "New collection", content: <Create shared={null} /> })}>
        Start a collection
      </button>
      <button onClick={() => open({ title: "Open app", content: <Import local={local} /> })}>Open app</button>
      {person && <button onClick={() => open({
        title: "New shared space", content: <Create shared={person} />, shared: true,
      })}>Create shared space</button>}
    </div>
    <div className="examples" aria-label="Examples of app layouts">
      {["List", "Cards", "By date"].map((label, i) => <div key={label}>
        <div className={"diagram diagram-" + i} aria-hidden="true">
          {Array.from({ length: 4 }, (_, j) => <i key={j}><span /><span /></i>)}
        </div>
        <small>{label}</small>
      </div>)}
    </div>
    <small>Browser collections stay in this profile. Opening a signed app shows you a sample before it can read any posts.</small>
  </div>;
}

function Collection({ desk, route }: { desk: Desk; route: Address }) {
  const { open, refresh } = useTools();
  const { book, detail } = desk;
  const [filter, setFilter] = useState("");
  const [stars, setStars] = useState(false);
  const active = book.apps.find(a => identity(a) === book.active);
  const posts = detail?.items ?? book.items;
  const query = filter.trim().toLowerCase();
  const visible = posts.filter(item => (!stars || book.favorites.includes(item.id)) && (!query ||
    [item.title, item.note, item.tag, item.url, item.date, item.authorLabel, book.aliases[item.author]]
      .some(text => text?.toLowerCase().includes(query))));
  if (route.post) return <Reader desk={desk} route={route} />;
  function post() {
    open({ title: "New post", content: <Composer desk={desk} />, shared: !!detail });
  }
  return <>
    <div className="split">
      <div className="overline"><span className="dot" />{detail ?
        (detail.archived ? "Archived" : "Shared") + " · " + detail.members.length + (detail.members.length === 1 ? " member" : " members")
        : "On this browser"}</div>
      <div className="toolbar">
        {active?.release?.reusable && <button onClick={() => open({ title: "Copy setup",
          shared: !!detail, content: <Create shared={detail ? desk.online : null} app={active} />,
        })}>Copy setup</button>}
        {detail ? <>
          <button onClick={refresh}>Refresh</button>
          <button onClick={() => open({ title: "Members", shared: true, content: <Members desk={desk} /> })}>
            Members{detail.transferTo === detail.me ? " · offer" : ""}
          </button>
        </> : <button onClick={() => open({ title: "Collection settings", content: <LocalSettings desk={desk} /> })}>Settings</button>}
      </div>
    </div>
    <div className="collection-title split">
      <h1>{desk.name}</h1>
      {!detail?.archived && <button className="primary" onClick={post}>+ New post</button>}
    </div>
    <Apps desk={desk} active={active} />
    {!!posts.length && <div className="filter">
      <input type="search" aria-label="Search posts" placeholder="Search posts" value={filter} onChange={e => setFilter(e.target.value)} />
      <button aria-pressed={stars} onClick={() => setStars(!stars)}>Favorites</button>
      <small>{visible.length} of {posts.length}</small>
    </div>}
    {!visible.length ? <div className="empty">
      <h2>{posts.length ? "No matching posts" : "No posts yet"}</h2>
      {posts.length ? <button onClick={() => { setStars(false); setFilter(""); }}>Show all posts</button> :
        !detail?.archived && <p>Add a post to start. Switch views any time without moving your posts.</p>}
    </div> : <Listing view={active?.view} items={visible} aliases={book.aliases}
      render={(item, body) => <>
        {body}
        <div className="post-actions">
          <a href={address(route.kind, route.id, item.id)} aria-label={"Open " + item.title}>
            Open {active?.view.itemLabel ?? "post"} →
          </a>
          <Star desk={desk} item={item} />
        </div>
      </>} />}
  </>;
}

type Attempt = { command: SpaceCommand; after?: ((reply: SpaceReceipt) => Promise<void>) | undefined };

function Spaces() {
  const [hash, setHash] = useState(location.hash);
  const [local, setLocal] = useState<Library | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [cloud, setCloud] = useState<Cloud>({ status: "loading" });
  const [loadedAddress, setLoadedAddress] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<Attempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [shield, setShield] = useState(false);
  const lock = useRef(false);
  const remote = useRef("");
  const route = readAddress(hash);
  const selected = route?.kind === "space" ? route.id : null;
  const disabled = cloud.status === "off";
  const person = cloud.status === "ready" && (!selected || loadedAddress === hash) ? cloud : null;
  const identityAtOpen = remote.current;
  const refresh = () => setEpoch(n => n + 1);

  function close() {
    setError("");
    setPanel(null);
    setRetry(null);
  }
  function open(next: Panel) {
    // An async signature or preview may finish after a navigation or loss of access.
    if (location.hash !== hash || ((selected || next.shared) && identityAtOpen !== remote.current)) return;
    setError("");
    setRetry(null);
    setPanel(next);
  }
  useEffect(() => {
    function navigate() {
      close();
      setLoadedAddress(null);
      setHash(location.hash);
      window.scrollTo(0, 0);
    }
    function check() {
      if (document.visibilityState === "hidden") setShield(true);
      else refresh();
    }
    function show(e: PageTransitionEvent) { if (e.persisted) { setShield(true); refresh(); } }
    window.addEventListener("hashchange", navigate);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", show);
    return () => {
      window.removeEventListener("hashchange", navigate);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", show);
    };
  }, []);

  useEffect(() => {
    let current = true;
    void loadLibrary("local").then(result => {
      if (current) { setLocal(result); setStorageError(false); }
    }).catch(() => { if (current) setStorageError(true); });
    return () => { current = false; };
  }, [epoch]);

  // spec[impl shared-space.access]
  // Ignore late replies. Never render an old source for a new address or a different person.
  useEffect(() => {
    // The hosted pilot is optional. A disabled site needs no more requests in this document.
    if (disabled) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
    function accept(next: Cloud) {
      if (controller.signal.aborted) return;
      const key = next.status === "ready" ? next.profile + "/" + (next.detail?.generation ?? "") : "";
      if (remote.current && key !== remote.current) {
        setPanel(value => value?.shared || selected ? null : value);
        setRetry(null);
      }
      remote.current = key;
      setCloud(next);
      setLoadedAddress(hash);
      if (!document.hidden) setShield(false);
    }
    void getIndex(signal, selected).then(accept).catch(() => accept({ status: "offline" }));
    const id = window.setInterval(() => { if (!document.hidden) refresh(); }, 45_000);
    return () => { controller.abort(); window.clearInterval(id); };
  }, [hash, selected, epoch, disabled]);

  function run(act: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    void Promise.resolve().then(act).catch(e => {
      setError(e instanceof Error && e.message ? e.message : "The change could not be saved.");
      if (e instanceof Error && e.message.includes("Access changed")) refresh();
    }).finally(() => { lock.current = false; setBusy(false); });
  }

  async function save(book: Desk["book"], to?: string, remove = false) {
    if (book.profile !== "local" && (book.profile !== person?.profile || book.id !== person.detail?.id)) {
      throw new Error("Access changed. Refresh the space.");
    }
    await saveBook(book, remove);
    close();
    if (to) location.hash = to;
    refresh();
  }
  async function complete(attempt: Attempt) {
    const { command, after } = attempt;
    let reply;
    try {
      reply = await submit(command);
    } catch (cause) {
      setRetry(cause instanceof LostReply ? attempt : null);
      throw cause;
    }
    close();
    if (command.action === "leave" || command.action === "decline") location.hash = "#";
    else location.hash = address("space", reply.spaceId);
    refresh();
    if (after) {
      try { await after(reply); refresh(); }
      catch { throw new Error("The space was created. Reopen the saved release to install it."); }
    }
  }
  const tools: Tools = {
    open, close, run, save, refresh, busy,
    send: (actor, action, after) => complete({
      command: { ...action, code: actor.index.code, requestId: crypto.randomUUID() }, after,
    }),
  };

  const detail = person?.detail?.id === selected ? person.detail : null;
  let desk: Desk | null = null;
  if (route?.kind === "local" && local) {
    const book = local.books.find(b => b.id === route.id);
    if (book) desk = { name: book.name, book, online: shield ? null : person, detail: null, shelf: local };
  } else if (person && detail) {
    const book = person.shelf.books.find(b => b.id === detail.id) ?? newBook(person.profile, detail.id);
    desk = { name: detail.name, book, detail, online: person, shelf: person.shelf };
  }
  let content: ReactNode;
  if (storageError) content = <><h2>Browser storage unavailable</h2><p>Allow site data in this profile and try again.</p><button onClick={refresh}>Retry</button></>;
  else if (!local || (selected && !disabled && (cloud.status === "loading" || loadedAddress !== hash))) content = <p role="status">Opening Spaces…</p>;
  else if (!hash) content = <Start person={shield ? null : person} local={local} />;
  else if (hash.startsWith("#app/")) content = <LinkedApp key={hash} hash={hash} local={local} />;
  else if (desk && route) content = <Collection key={route.kind + route.id + desk.book.profile} desk={desk} route={route} />;
  else content = <div className="empty"><h2>Collection unavailable</h2><p>Check the address and your access.</p>
    <button onClick={refresh}>Refresh</button> <a href="#">Back to Spaces</a></div>;
  return <Controls.Provider value={tools}>
    <header><a className="brand" href="/"><VaporIconMark params={CANONICAL_VAPOR_ICON_PARAMS} size={30} /> Vapor</a><a href="#">Spaces</a>
      <span className="spacer" /><a href={PORTAL_PATH}>My Vapor</a></header>
    <div className="workspace" data-rechecking={shield && !disabled && (selected || panel?.shared) ? true : undefined}>
      {local && <Navigator local={local} route={route} cloud={shield && !disabled ? { status: "loading" } : cloud} />}
      <main>
        {!panel && error && <p role="alert">{error}</p>}
        {content}
      </main>
    </div>
    {panel && <Overlay panel={panel} error={error} retry={retry ? () => run(() => complete(retry)) : null} />}
  </Controls.Provider>;
}

createRoot(document.getElementById("spaces")!).render(<StrictMode><Spaces /></StrictMode>);
