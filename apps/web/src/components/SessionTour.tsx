// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { MacMenuBar, MacWindowTitleBar } from "@vaportown/mockups/mac-window";
import { useReducedMotion, useStageVisibility } from "@vaportown/mockups/use-stage-visibility";
import "@vaportown/phonemock/frame.css";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { TOUR } from "../data/tour";
import "./session-tour.css";

type Device = "mac" | "terminal" | "phone";

const macViews = [
  {
    label: "Send a prompt", short: "Prompt", window: "guide", panel: "guide-menu", caption: TOUR.dispatch,
    desktopAlt: "The desktop app shows a draft asking an agent to check the setup guide for broken links.",
    panelAlt: "The same prompt in the Mac menu bar panel.",
  },
  {
    label: "Open a session", short: "Session", window: "guide-detail", panel: "guide-progress", caption: TOUR.sessions,
    desktopAlt: "The selected session says the install guide and CLI reference have new addresses.",
    panelAlt: "The menu bar shows the agent reading files and its last update about two broken links.",
  },
  {
    label: "Check usage", short: "Usage", window: "guide-detail", panel: "accounts",
    // claim[mac.meters]
    caption: "See how much you have left on each subscription from the menu bar.",
    desktopAlt: "The guide review stays open in the desktop app.",
    panelAlt: "The menu bar panel shows the five-hour and weekly usage meters.",
  },
] as const;

function ViewLabel({ label, short }: { label: string; short: string }) {
  return <><span className="tour-full">{label}</span><span className="tour-short">{short}</span></>;
}

function MacTour() {
  const [index, select] = useState(0);
  const view = macViews[index]!;
  const zoom = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<"desktop" | "menu" | null>(null);
  const title = detail === "desktop" ? "Desktop window" : "Menu bar panel";
  // Set the image and accessible name before the browser moves focus into the dialog.
  useEffect(() => {
    if (detail) zoom.current?.showModal();
  }, [detail]);
  const desktop = (
    <img src={"/product/app-" + view.window + ".webp"} alt={view.desktopAlt}
      width={960} height={620} decoding="async" loading="lazy" />
  );
  const menu = (
    <img src={"/product/app-" + view.panel + ".webp"} alt={view.panelAlt}
      width={396} height={516} decoding="async" loading="lazy" />
  );
  return <>
    <div className="sl-desktop tour-mac" data-wallpaper="indigo" data-shot="desktop-and-menu" data-view={index}>
      <MacMenuBar app="Vapor" activeVapor />
      <button className="tour-window" type="button" aria-label="Enlarge the desktop window" aria-haspopup="dialog"
        onClick={() => setDetail("desktop")}>
        {desktop}<span className="tour-enlarge">Enlarge the desktop window</span>
      </button>
      <button className="tour-menu" type="button" aria-label="Enlarge the menu bar panel" aria-haspopup="dialog"
        onClick={() => setDetail("menu")}>
        {menu}<span className="tour-enlarge">Enlarge the menu bar panel</span>
      </button>
    </div>
    <div className="tour-steps" role="group" aria-label="Mac views">
      {macViews.map((item, i) => (
        <button key={item.window + item.panel} type="button" aria-label={item.label} aria-pressed={i === index}
          onClick={() => select(i)}><ViewLabel label={item.label} short={item.short} /></button>
      ))}
    </div>
    <p className="tour-caption" aria-live="polite">{view.caption}</p>
    {detail && (
      <dialog ref={zoom} className="tour-zoom" aria-label={title} onClose={() => setDetail(null)}
        onClick={event => { if (event.target === zoom.current) zoom.current.close(); }}>
        <div><button type="button" onClick={() => zoom.current?.close()} className="btn btn-compact">Close</button></div>
        <div className="tour-zoom-scroll" role="region" aria-label={title + " preview"} tabIndex={0}>
          {detail === "desktop" ? desktop : menu}
        </div>
      </dialog>
    )}
  </>;
}

// An abbreviated, local illustration of the managed terminal, separate from
// the captured workspace. No commands run and the wait is compressed.
const terminalViews = [
  { label: "Workspace", short: "Workspace", caption: TOUR.terminal },
  { label: "At a limit", short: "Limit", caption: TOUR.rotation },
  { label: "Auto-continue", short: "Continue", caption: TOUR.retry },
] as const;

// Manual selection shows the outcome. Pause and Play preserve the current
// frame, including on a device that requests reduced motion.
const frames = [
  { view: 0, phase: 0, ms: 4500 },
  { view: 0, phase: 1, ms: 4500 },
  { view: 1, phase: 0, ms: 2100 },
  { view: 1, phase: 1, ms: 2100 },
  { view: 1, phase: 2, ms: 4500 },
  { view: 2, phase: 0, ms: 2100 },
  { view: 2, phase: 1, ms: 2100 },
  { view: 2, phase: 2, ms: 0 },
] as const;

function startFrame(view: number, reduced: boolean) {
  const phase = view > 0 && reduced ? 2 : 0;
  return frames.findIndex(frame => frame.view === view && frame.phase === phase);
}

export function TerminalTour({ initial }: { readonly initial: 0 | 1 }) {
  const stage = useRef<HTMLDivElement>(null);
  const visible = useStageVisibility(stage);
  const reduced = useReducedMotion();
  const [playing, play] = useState(!reduced);
  const [frame, seek] = useState(() => startFrame(initial, reduced));
  const { view: index, phase, ms } = frames[frame]!;
  const retry = index === 2;
  const done = ms === 0;
  const view = terminalViews[index];
  useEffect(() => {
    if (reduced) play(false);
  }, [reduced]);
  useEffect(() => {
    if (!playing || !visible || done) return;
    const timer = window.setTimeout(() => seek(frame + 1), ms);
    return () => window.clearTimeout(timer);
  }, [visible, frame, ms, playing, done]);
  return <>
    <div className="sl-desktop tour-terminal" data-wallpaper="indigo" ref={stage} data-shot="terminal-session">
      <MacMenuBar app="Rex" />
      <div className="ps-win tour-shell">
        <MacWindowTitleBar title={index === 0 ? "Vapor · Workspace" : "web · Check the setup guide"} />
        {index === 0 ? (
          <div className="tour-buffer">
            <picture>
            <source media="(max-width: 760px)" srcSet={phase === 0 ? "/product/terminal-sessions-compact.webp" : "/product/terminal-harnesses-compact.webp"} width={324} height={468} />
            <img src={phase === 0 ? "/product/terminal-sessions.webp" : "/product/terminal-harnesses.webp"} width={900} height={468}
              alt={phase === 0 ? "The guide review is open in Vapor’s terminal workspace." : "The Pool lists one limited Claude subscription and another with room to work."} />
            </picture>
          </div>
        ) : (
          <div className="tour-log" key={index}>
            <div className="tour-log-heading"><span>Claude Code</span><span>~/web</span></div>
            <p className="tour-instruction">› {TOUR.prompt}</p>
            <p>Reading docs/setup.md</p>
            <p className="tour-wait">{retry ? "The service is temporarily unavailable." : "Claude · Personal reached its five-hour limit."}</p>
            {phase > 0 && <p className="tour-highlight">{retry ? "Vapor will ask Claude to continue in 15 seconds." : "Vapor found another subscription. Starting a session on Claude · Work."}</p>}
            {phase === 2 && <p className="tour-ok">{retry ? "Continued the review. Two links need a new destination." : "Claude · Work picked up the review in this pane."}</p>}
            <div className="tour-log-foot">Example session{retry ? " · Time compressed" : ""}</div>
          </div>
        )}
      </div>
    </div>
    <div className="tour-steps" role="group" aria-label="Terminal playback">
      {terminalViews.map((item, i) => (
        <button key={item.label} type="button" aria-label={item.label} aria-pressed={i === index}
          onClick={() => { play(false); seek(startFrame(i, true)); }}><ViewLabel label={item.label} short={item.short} /></button>
      ))}
      <button className="btn btn-compact" type="button" onClick={() => {
        if (done) seek(0);
        play(done || !playing);
      }}>{done ? "Replay" : playing ? "Pause" : "Play"}</button>
    </div>
    <p className="tour-caption">{view.caption}</p>
  </>;
}

const sampleAnswer = "Link to the new setup guide.";

function PhoneTour() {
  const [draft, setDraft] = useState(sampleAnswer);
  const [answer, setAnswer] = useState("");
  const [keep, setKeep] = useState(false);
  return <>
    <div className="sl-desktop tour-phone-stage" data-wallpaper="indigo" data-shot="phone-answer">
      <MacMenuBar app="Vapor" />
      <div className="ps-win tour-thread ph-no-capture">
        <MacWindowTitleBar title="Vapor · Forum" />
        <div>
          <small>web · Project discussion</small>
          <h3>Check the setup guide</h3>
          <p>I found two broken links. Where should they go?</p>
          <div className="tour-reply">
            {answer ? <><strong>{keep ? "Kept decision" : "Answered"}</strong><p>{answer}</p></> : "Waiting for your answer"}
          </div>
        </div>
      </div>
      <div className="phonemock-frame tour-phone">
        <div className="phonemock-frame-body">
          <div className="tour-phone-screen ph-no-capture">
            <div className="tour-phone-clock" aria-hidden="true">4:37 <i /> 100%</div>
            <strong>Forum</strong>
            <small>web · Check the setup guide</small>
            <p>I found two broken links. Where should they go?</p>
            <div role="status" className={answer ? "tour-reply" : "ui-sr-only"}>
              {answer && <><strong>{keep ? "Kept decision" : "Answered"}</strong><p>{answer}</p></>}
            </div>
            {!answer && <>
              <textarea aria-label="Your answer" value={draft} onChange={event => setDraft(event.target.value)}
                maxLength={100} rows={3} autoComplete="off" spellCheck={false} />
              <label><input type="checkbox" checked={keep} onChange={event => setKeep(event.target.checked)} /> Keep as project decision</label>
            </>}
            <button type="button" className="tour-answer" disabled={!answer && !draft.trim()}
              onClick={() => { if (answer) { setAnswer(""); setDraft(sampleAnswer); setKeep(false); } else setAnswer(draft.trim()); }}>
              {answer ? "Try again" : "Answer"}
            </button>
            <small>Demo · Stays on this page</small>
          </div>
        </div>
      </div>
    </div>
    <p className="tour-caption">{TOUR.phone}</p>
  </>;
}

function fromHash(device: Device) {
  switch (window.location.hash) {
    case "#ios": return "phone";
    case "#limits":
    case "#resets": return "terminal";
    case "#menu":
    case "#tour": return "mac";
    default: return device;
  }
}

export function SessionTour({ initial = "mac" }: { readonly initial?: Device }) {
  const [device, select] = useState<string>(() => fromHash(initial));
  useEffect(() => {
    const navigate = () => select(fromHash(initial));
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, [initial]);
  return (
    <Tabs ariaLabel="App tour" className="session-tour" selectedKey={device} onSelectionChange={select}
      items={[
        { id: "mac", label: "Mac app", content: <MacTour /> },
        { id: "terminal", label: "Terminal", content: <TerminalTour key={window.location.hash} initial={window.location.hash === "#limits" ? 1 : 0} /> },
        { id: "phone", label: "iPhone", content: <PhoneTour /> },
      ]}
    />
  );
}
