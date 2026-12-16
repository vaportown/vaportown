// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { MacMenuBar, MacWindowTitleBar } from "@vaportown/mockups/mac-window";
import { TOUR, TOUR_TIME } from "../data/tour";
import { EnlargeIcon, TourControls, TourZoom, useTour } from "./TourControls";
import "./session-tour.css";
import "./terminal-tour.css";

const chapters = [
  { label: "Sessions", short: "Sessions", caption: TOUR.terminal },
  { label: "Usage", short: "Usage", caption: "Claude personal has 2% of its five-hour quota left. Claude work has 66%." },
  { label: "At a limit", short: "Limit", caption: TOUR.rotation },
  { label: "Auto-continue", short: "Continue", caption: TOUR.retry },
] as const;

const frames = [
  { chapter: 0, phase: "sessions", ms: 6400 },
  { chapter: 1, phase: "pool", ms: 5600 },
  { chapter: 2, phase: "limited", ms: 2900 },
  { chapter: 2, phase: "switched", ms: 5000 },
  { chapter: 3, phase: "error", ms: 3200 },
  { chapter: 3, phase: "retry", ms: 3600 },
  { chapter: 3, phase: "complete", ms: 0 },
] as const;

const captures = {
  sessions: "Vapor terminal workspace with Kitty graphics. Fix mobile checkout is selected in a list of five sessions.",
  pool: "Pool shows the quota left on four subscriptions. The checkout session runs on Claude personal.",
  transfer: "Claude personal has reached its five-hour limit. The checkout session runs on Claude work.",
  question: "Fix mobile checkout needs your input. The iPhone keyboard covers Pay.",
};

// The application draws its own cells and Kitty image overlays. The shorter
// buffer uses the renderer's compact layout, including in a narrow split.
function Workspace({ view, compact = false, zoom = false }: { view: keyof typeof captures; compact?: boolean; zoom?: boolean }) {
  const src = "/product/tour/kitty-" + view;
  return (
    <picture className="tour-buffer">
      {!compact && <source media="(max-width: 800px)" srcSet={src + "-narrow.webp"} width={520} height={480} />}
      <img src={src + (compact ? "-narrow.webp" : "-desktop.webp")} alt={captures[view]}
        width={compact ? 520 : 1040} height={480} loading={zoom ? "eager" : "lazy"} decoding="async" />
    </picture>
  );
}

type Phase = (typeof frames)[number]["phase"];

// An abbreviated example of the adjacent client pane. The retry wait is
// silent in the terminal. Its duration is explained outside the window.
function ClientPane({ phase }: { phase: Phase }) {
  const limited = phase === "limited";
  const retrying = phase === "retry" || phase === "complete";
  return (
    <div className="tour-log" data-type="code">
      <div className="tour-log-prompt tour-log-start">❯ {TOUR.prompt}</div>
      <div className="tour-log-read tour-log-start"><b>Read</b> checkout/PaymentForm.tsx</div>
      <div className="tour-log-output tour-log-start">The iPhone keyboard hides the Pay button.</div>
      <div className="tour-log-limit">You’ve hit your limit · resets 10:25am</div>
      {!limited && (
        <>
          <div className="tour-log-rule">── Continued on Claude work ──</div>
          {phase === "switched" ? (
            <>
              <div className="tour-log-read"><b>Read</b> checkout/PaymentForm.tsx</div>
              <div className="tour-log-output">I’ll check how the keyboard changes the layout.</div>
            </>
          ) : (
            <>
              <div className="tour-log-error">API Error: 503 Service Unavailable</div>
              {retrying && (
                <div className="tour-log-prompt">
                  ❯ Continue the interrupted turn from the last confirmed result. Check completed work before repeating any action.
                </div>
              )}
              {phase === "complete" && (
                <>
                  <div className="tour-log-read"><b>Read</b> checkout/PaymentForm.tsx</div>
                  <div className="tour-log-output">The keyboard covers Pay on iPhone. Where should the button go?</div>
                </>
              )}
            </>
          )}
        </>
      )}
      <div className="tour-log-input" aria-hidden="true">❯ <i /></div>
    </div>
  );
}

export function TerminalTour({ initial = 0 }: { readonly initial?: 0 | 1 }) {
  const [zoom, setZoom] = useState(false);
  const playback = useTour(frames, initial === 1 ? 3 : 0);
  const { phase } = frames[playback.index]!;
  const workspace = phase === "pool" || phase === "sessions";
  const view = phase === "limited" ? "sessions" : phase === "complete" ? "question" : "transfer";
  const captions = {
    sessions: TOUR.terminal,
    pool: chapters[1].caption,
    limited: "Claude personal has reached its limit. Vapor looks for another subscription.",
    switched: "Claude work picks up the checkout fix in the same pane. Vapor passes the new session the recent context.",
    error: "Vapor waits 15 seconds after this error. The demo skips most of the wait.",
    retry: "Vapor asks Claude to check what finished before repeating any work.",
    complete: TOUR.retry,
  };
  return <>
    <div className="sl-desktop tour-terminal" ref={playback.stage} data-wallpaper="indigo" data-shot="terminal-session"
      data-phase={phase} data-running={playback.running} onFocus={playback.pause}>
      <MacMenuBar app="Rex" time={TOUR_TIME} />
      <div className="sl-window-wrap tour-shell">
        <MacWindowTitleBar title={workspace ? "Vapor" : "web · checkout"} />
        {workspace ? (
          <button className="tour-enlarge" type="button" aria-haspopup="dialog" aria-label={"Enlarge " + chapters[playback.chapter]!.label}
            aria-keyshortcuts="1 2"
            onKeyDown={event => {
              if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
              if (event.key === "1") playback.seek(0);
              if (event.key === "2") playback.seek(1);
            }}
            onClick={() => { playback.pause(); setZoom(true); }}>
            <EnlargeIcon /><Workspace view={phase} />
          </button>
        ) : (
          <div className="tour-split">
            <ClientPane phase={phase} />
            <Workspace view={view} compact />
          </div>
        )}
      </div>
    </div>
    <TourControls label="Terminal playback" chapters={chapters} current={playback.chapter}
      select={chapter => playback.seek([0, 1, 3, 6][chapter]!)} playback={playback} caption={captions[phase]} />
    {zoom && workspace && (
      <TourZoom title={chapters[playback.chapter]!.label} onClose={() => setZoom(false)}>
        <Workspace view={phase} zoom />
      </TourZoom>
    )}
  </>;
}
