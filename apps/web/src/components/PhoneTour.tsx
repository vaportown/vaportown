// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useRef, useState } from "react";
import "@vaportown/phonemock/frame.css";
import { TOUR } from "../data/tour";
import { TourControls, useTour } from "./TourControls";
import "./session-tour.css";
import "./phone-tour.css";

const chapters = [
  { label: "Sessions", short: "Sessions", caption: "Tap Fix mobile checkout to see what your agent needs." },
  { label: "Open the question", short: "Open", caption: TOUR.answer },
  { label: "Send a reply", short: "Reply", caption: "Try an answer on the iPhone. Your reply stays on this page." },
  // claim[mac.meters]
  { label: "Check logins", short: "Logins", caption: "See how much you have left on each subscription and when your limits reset." },
] as const;

// A replay stops at the draft. Only the visitor can send an answer.
const frames = [
  { chapter: 0, shot: "sessions", ms: 5000, alt: "Sessions on iPhone. Fix mobile checkout is waiting for input." },
  { chapter: 1, shot: "question", ms: 4800, alt: "The keyboard covers Pay on iPhone. Where should the button go?" },
  { chapter: 2, shot: "draft", ms: 0, alt: "Answer the Mission question about where to place Pay." },
  { chapter: 3, shot: "pool", ms: 0, alt: "Logins. Claude personal reached its limit. Claude work has 66% left." },
  { chapter: 2, shot: "sent", ms: 0, alt: "Forum answer received." },
  { chapter: 1, shot: "alert", ms: 0, alt: "Vapor notification. Session needs you. MacBook Pro. Open Sessions to see what needs your attention." },
] as const;
export type Reply = "answer" | "reply" | undefined;

const sampleAnswer = "Keep it above the keyboard";

// Side screens are previews. The center phone owns the live controls.
function Preview({ view, open, replied }: { readonly view: number; readonly open: () => void; readonly replied: boolean }) {
  const shot = replied && view === 0 ? "continued" : replied && view === 1 ? "progress" :
    view === 2 ? "typing" : frames[view]!.shot;
  return (
    <button type="button" className="phonemock-frame tour-preview"
      aria-label={"Preview " + chapters[view]!.short} onClick={open}>
      <span className="phonemock-frame-body">
        <span className="tour-phone-screen">
          <img width="393" height="852" alt="" loading="lazy" decoding="async"
            src={"/product/tour/ios-" + shot + ".webp"} />
        </span>
      </span>
    </button>
  );
}

export function PhoneTour({ fromAlert, onReply, onViewMac }: {
  readonly fromAlert?: boolean;
  readonly onReply?: (reply: Reply) => void;
  readonly onViewMac?: () => void;
}) {
  const [draft, setDraft] = useState(sampleAnswer);
  const [keep, setKeep] = useState(false);
  const [answer, setAnswer] = useState("");
  const hintTarget = useId();
  const follow = useRef(false);
  function reset() {
    onReply?.(undefined);
    setAnswer("");
    setDraft(sampleAnswer);
    // claim[cli.forum]
    setKeep(false);
  }
  const playback = useTour(frames, fromAlert ? 5 : 0, false, reset);
  const { index, stage, seek } = playback;
  const frame = frames[index]!;
  const notification = frame.shot === "alert";
  const editing = index === 2;
  const sent = index === 4;
  const empty = !draft.trim();
  const replied = Boolean(answer);
  const screen = replied && index === 0 ? "continued" : replied && index === 1 ? "progress" :
    editing && keep ? "saved" : frame.shot;
  const alt = screen === "continued" || screen === "progress" ? "Fix mobile checkout is editing files." : frame.alt;
  const left = index === 0 ? 3 : 0;
  const right = index === 1 && !replied ? 2 : index === 3 || index === 0 ? 1 : 3;
  const status = sent ? (
    <>
      {keep ? "Saved as a project decision in this example." : "Your agent received the answer in this example."}{" "}
      {onViewMac && <a href="#tour" className="sl-link" onClick={onViewMac}>See the reply on Mac</a>}
    </>
  ) :
    replied && index < 2 ? (fromAlert ? "Your agent is editing files." : "The session is active again. Choose Replay to try a different answer.") :
    editing && empty ? "Enter an answer to send it." : undefined;
  const views = replied ? [
    chapters[0],
    { ...chapters[1], label: "Open the session" },
    { ...chapters[2], label: "Your reply" },
    chapters[3],
  ] : chapters;

  function show(next: number, moveFocus = false) {
    if (next === index) return;
    if (replied && next === 2) next = 4;
    follow.current = moveFocus;
    seek(next);
  }

  useEffect(() => {
    if (follow.current) stage.current?.querySelector<HTMLElement>("[data-next]")?.focus({ preventScroll: true });
    follow.current = false;
  }, [index, stage]);

  const phone = (
      <div className="phonemock-frame tour-phone ph-no-capture">
        <div className="phonemock-frame-body">
          <div className="tour-phone-screen">
            <img width="393" height="852" loading="eager" decoding="sync"
              src={"/product/tour/ios-" + screen + ".webp"} alt={alt} />
            {notification && (
              <button className="ios-alert" type="button" id={hintTarget} onClick={() => show(1, true)} data-next
                aria-label="Open Session needs you notification" />
            )}
            {index === 0 && (
              <button className="ios-open" type="button" id={hintTarget} onClick={() => show(1, true)} data-next
                aria-label="Open Fix mobile checkout" />
            )}
            {(index === 1 || editing || sent) && (
              <button className="ios-back" type="button" onClick={() => show(editing ? 1 : 0, true)}
                aria-label="Back" data-next={replied && index === 1 ? "" : undefined} />
            )}
            {index === 1 && !replied && (
              <button className="ios-answer" type="button" id={hintTarget} onClick={() => show(2, true)} data-next
                aria-label="Answer in Mission" />
            )}
            {editing && (
              <>
                <textarea data-type="code" className="ios-field" aria-label="Your answer" aria-description={frames[1].alt} value={draft} data-next
                  onChange={event => setDraft(event.target.value)} rows={2} autoComplete="off" spellCheck={false}
                  maxLength={86} placeholder="Your answer" />
                <button type="button" className="ios-keep" role="switch" aria-checked={keep}
                  aria-label="Keep as project decision" onClick={() => setKeep(!keep)} />
                <button type="button" className="ios-send" disabled={empty} aria-label="Send answer"
                  onClick={() => {
                    setAnswer(draft.trim());
                    onReply?.(draft.trim() === sampleAnswer ? "answer" : "reply");
                    show(4, true);
                  }} />
              </>
            )}
            {sent && <div className="ios-receipt" role="status">{answer}</div>}
            {!notification && index !== 0 && (
              <button className="ios-sessions" type="button" id={index === 3 ? hintTarget : undefined} aria-label="Return to Sessions"
                data-next={sent || index === 3 ? "" : undefined} onClick={() => show(0, true)} />
            )}
            {!notification && index !== 3 && (
              <button className="ios-pool" type="button" aria-label="Open Logins" onClick={() => show(3, true)} />
            )}
          </div>
        </div>
      </div>
  );

  if (fromAlert) {
    const action = notification ? "Tap “Session needs you”" : index === 1 ? "Choose Answer in Mission" :
      index === 0 ? "Tap Fix mobile checkout" : "Tap Sessions to return";
    const hint = editing ? "Your reply stays on this page." : <label htmlFor={hintTarget}>{action}</label>;
    return <div className="bh-handset" ref={stage} data-screen={screen}>
      {phone}
      <span role="status">{status ?? hint}</span>
    </div>;
  }

  return <div className="tour-phone-wrap">
    <div className="tour-phone-stage" ref={stage}
      data-shot="phone-answer" data-screen={screen} onFocus={playback.pause}>
      <Preview replied={replied} view={left} open={() => show(left, true)} />
      {phone}
      <Preview replied={replied} view={right} open={() => show(right, true)} />
    </div>
    <TourControls label="iPhone views" chapters={views} current={playback.chapter}
      select={show} playback={replied ? { ...playback, action: "Replay", toggle: () => { reset(); seek(0); } } : playback} caption={status} />
  </div>;
}
