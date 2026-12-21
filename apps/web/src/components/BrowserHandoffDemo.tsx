// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { MacMenuBar, MacWindowTitleBar } from "@vaportown/mockups/mac-window";
import { Tabs } from "@vaportown/ui";
import { BrowserPhoneDemo } from "./BrowserPhoneDemo";
import { Harbor } from "./ferry/FerryFilm";
import type { Crossing } from "./ferry/crossing";
import "./browser-handoff.css";
import "./ferry/last-ferry.css";

export default function BrowserHandoffDemo() {
  return <Tabs className="bh-examples" ariaLabel="Browser handoff examples" items={[
    { id: "mac", label: "On your Mac", content: <NightFerry /> },
    { id: "phone", label: "From your iPhone", content: <BrowserPhoneDemo /> },
  ]} />;
}

const watch = { day: "Thu", clock: "4:52 AM" };
const rides = { window: "Window seat", moon: "Send the moon" };
const destination = { window: "Window seat", moon: "Moon passage" };
const outcome = {
  window: "The suitcase got the window. It had never been anywhere either.",
  moon: "The moon gave it a lift. It gave the moon its scarf.",
};
type Phase = "request" | "cancelled" | "returned" | "hidden";

function NightFerry() {
  const [phase, setPhase] = useState<Phase>("request");
  const [ride, choose] = useState<Crossing | null>(null);
  const [take, restart] = useState(0);
  const [paused, pause] = useState(false);
  const scope = useRef<HTMLElement>(null);
  const follow = useRef(false);
  const hidden = phase === "cancelled" || phase === "hidden";
  const returned = phase === "returned" || phase === "hidden";
  const scene = returned && ride ? ride : "pier";
  const instruction = returned ? "Control returned. Page stays open."
    : ride ? "Return the tab when you’re ready."
      : "All 128 buildings are asleep on board. How should the lighthouse follow?";

  // Return and Cancel have different outcomes. Hiding the window never
  // rewrites a choice already made on the fictional page.
  function show(next: Phase) {
    follow.current = true;
    setPhase(next);
  }

  function replay() {
    restart(n => n + 1);
    pause(false);
  }

  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    scope.current?.querySelector<HTMLButtonElement>("[data-next]:not([inert] *)")?.focus({ preventScroll: true });
  }, [phase]);

  return (
    <section ref={scope} className="bh-demo lf-demo" aria-label="Browser handoff example" data-shot="browser-handoff"
      data-step={phase} data-choice={ride ?? "none"} onKeyDown={event => {
        if (hidden || event.defaultPrevented || event.repeat) return;
        if (event.key === "Escape") {
          event.preventDefault();
          show(returned ? "hidden" : "cancelled");
        } else if (event.metaKey && event.key === "Enter" && !returned) {
          event.preventDefault();
          show("returned");
        }
      }}>
      <div className="sl-desktop lf-desktop" data-wallpaper="indigo">
        <MacMenuBar app="Vapor Browser" time={watch} />
        <div className="bh-window lf-window" inert={hidden}>
          <MacWindowTitleBar title="Night Ferry · bay [tab_1]" />
          <div className="lf-site" role="group" aria-label="Night Ferry, sample site">
            <div className="lf-illustration">
              <Harbor shot={scene} choice={ride} paused={paused} hidden={hidden} take={take} />
              <div className="lf-masthead">
                <svg viewBox="0 0 44 36" aria-hidden="true">
                  <path d="M5 17H38L32 25H12ZM11 12H31M18 7H25M3 29Q8 25 13 29T23 29T33 29T43 29"
                    fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
                </svg>
                Night Ferry
              </div>
            </div>
            <div className="lf-ticket">
              <div className="lf-manifest">
                <span>{returned && ride ? "Aboard" : "Pier 9"}</span>
                <strong>{returned && ride ? destination[ride] : "One lighthouse"}</strong>
              </div>
              <div className="lf-fare" role="status" aria-live="polite" data-type="reading">
                {returned ? ride ? outcome[ride] : "No route selected. The lighthouse is still on the pier."
                  : "It’s never been anywhere."}
              </div>
              {returned ? (
                <button data-next type="button" className="lf-again" onClick={() => {
                  choose(null);
                  restart(n => n + 1);
                  show("request");
                }}>{ride ? "Try the other route" : "Choose a route"}</button>
              ) : (
                <div className="lf-routes" role="group" aria-label="Choose a ride">
                  {(["window", "moon"] as const).map(id => (
                    <button key={id} type="button" aria-pressed={ride === id} data-next={ride === id || !ride && id === "window" ? "" : undefined}
                      onClick={() => choose(id)}>
                      <span aria-hidden="true" />
                      {rides[id]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="bh-footer">
            <div className="bh-instruction">
              <strong data-type="reading" aria-live="polite">{instruction}</strong>
              <small>profile: bay · night-ferry.example</small>
            </div>
            <div className="bh-actions">
              <button type="button" onClick={() => show(returned ? "hidden" : "cancelled")}>{returned ? "Hide" : "Cancel"}</button>
              <button className="bh-primary" type="button" disabled={returned} onClick={() => show("returned")}>
                {returned ? "Returned" : "Return to agent"}
              </button>
            </div>
          </div>
        </div>
        {hidden && (
          <div className="bh-cancelled lf-hidden">
            <span role="status">{returned ? "The tab is still open." : "You cancelled the handoff. The lighthouse is still on the pier."}</span>
            <button data-next className="btn btn-compact" type="button" onClick={() => show(returned ? "returned" : "request")}>
              {returned ? "Show tab" : "Reopen the handoff"}
            </button>
          </div>
        )}
      </div>
      <div className="lf-controls">
        <span data-type="reading">A sample tab. Your choices stay on this page.</span>
        {!hidden && <div>
          <button type="button" onClick={() => pause(value => !value)}>{paused ? "Resume" : "Pause"}</button>
          <button type="button" onClick={replay}>Replay</button>
        </div>}
      </div>
    </section>
  );
}
