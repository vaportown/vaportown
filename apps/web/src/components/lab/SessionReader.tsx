// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../HarnessText";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { clients, moment, states, type Chapter, type Session } from "../../data/session-replay";
import { SessionMark, StateMark } from "./SessionMark";

export function Sheet({ label, children, close }: { label: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="ss-sheet" aria-label={label}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === ref.current) close(); }}>
      <div className="ss-sheet-body">
        <div className="ss-sheet-head">
          <span>{label}</span>
          <button className="ss-action" type="button" onClick={close}>Close <span aria-hidden="true">×</span></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Identity({ session, topic }: { session: Session; topic: string }) {
  return (
    <div className="ss-id" data-ink={session.topic % 10}>
      <div className="ss-stamp"><SessionMark id={session.key} /></div>
      <div>
        <div className="ss-topic-name">{topic}</div>
        <strong><StateMark state={session.state} />{states[session.state]}</strong>
      </div>
      <span>{harnessText(clients[session.client])}</span>
    </div>
  );
}

function PullRequest({ change }: { change: string }) {
  const [repo, number] = change.split("#");
  return (
    <a href={"https://github.com/vaportown/" + repo + "/pull/" + number} target="_blank" rel="noreferrer" data-type="code">
      {change} <span aria-hidden="true">↗</span>
    </a>
  );
}

export function ChapterText({ chapter, expanded = false }: { chapter: Chapter; expanded?: boolean }) {
  return (
    <>
      <p>{chapter.summary}</p>
      <div className="ss-proof">
        {(expanded ? chapter.changes : chapter.changes.slice(-1)).map(ref => <PullRequest key={ref} change={ref} />)}
      </div>
    </>
  );
}

export function SessionReader({ session, topic, initial, content, onFork, close }: {
  session: Session;
  topic: string;
  initial: number;
  content: ((chapter: Chapter, expanded: boolean) => ReactNode) | undefined;
  onFork: (index: number) => void;
  close: () => void;
}) {
  const last = session.chapters.length - 1;
  const heading = useRef<HTMLHeadingElement>(null);
  const [choice, select] = useState<{ index: number }>();
  const index = choice?.index ?? initial;
  const current = session.chapters[index];
  const earlier = index !== last;
  useLayoutEffect(() => {
    if (!choice || !heading.current) return;
    // Move focus with the reading position, even when the selected button
    // was several screens down. Tab visits this chapter's links and actions.
    const reader = heading.current.closest("dialog");
    if (reader) reader.scrollTop = 0;
    heading.current.focus();
  }, [choice]);
  return (
    <Sheet label="Session reader" close={close}>
      <Identity session={session} topic={topic} />
      <h2>{session.title}</h2>
      <div className="ss-meta">
        {session.parent ? "Local fork" : "Started " + moment(session.started)} · Last activity {moment(session.latest)}
        {session.turns !== undefined && " · " + session.turns + (session.turns === 1 ? " prompt" : " prompts")}
      </div>
      {current ? (
        <>
          <div className="ss-reading">
            <h3 className="ss-row" ref={heading} tabIndex={-1}>
              <span>{earlier ? "Earlier chapter" : "Latest chapter"} · {current.changes.length > 0 && "Merged "}{moment(current.at)}</span>
              <span>{index + 1} / {last + 1}</span>
            </h3>
            <div aria-live="polite">{content?.(current, true) ?? <ChapterText chapter={current} expanded />}</div>
            {earlier && (
              <div className="ss-branch">
                <p>Start a copy through this chapter. Later changes stay in the original. This fork lasts until you reload.</p>
                <div className="ss-row">
                  <button type="button" className="ss-action ss-primary" onClick={() => onFork(index)}>Fork from here</button>
                  <button type="button" className="ss-link" onClick={() => select({ index: last })}>Back to latest ↑</button>
                </div>
              </div>
            )}
          </div>
          {last > 0 && (
            <div className="ss-chapters" role="group" aria-label="Choose a chapter">
              <h3>Chapters</h3>
              {session.chapters.map((chapter, i) => (
                <button type="button" key={i} aria-pressed={i === index} onClick={() => select({ index: i })}>
                  <span>{i === last ? "Latest" : "Ch. " + (i + 1)}</span>
                  <span data-type="reading">{chapter.summary}</span>
                  <span>{moment(chapter.at)}</span>
                </button>
              )).reverse()}
            </div>
          )}
        </>
      ) : (
        <div className="ss-reading">
          <p>This snapshot includes the title and last reported state. Private chapter text stays in Vapor.</p>
        </div>
      )}
    </Sheet>
  );
}
