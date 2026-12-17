// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { MacMenuBar, MacWindowTitleBar } from "@vaportown/mockups/mac-window";
import { Tabs } from "@vaportown/ui";
import { TOUR, TOUR_TIME } from "../data/tour";
import { BrowserPhoneDemo } from "./BrowserPhoneDemo";
import { CheckoutSheet, DemoCursor, sheetResult, type Sheet } from "./CheckoutSheet";
import { PhoneTour } from "./PhoneTour";
import { TourControls, useTour } from "./TourControls";
import "./browser-handoff.css";

const chapters = [
  { label: "Choose a login", short: "Login", caption: "Choose Work in the sample Google Sheets file. This demo stays on this page." },
  { label: "Return the tab", short: "Return", caption: "Pick Mobile or Desktop, then choose Return to agent. Try Mobile for an iPhone alert." },
  { label: "See the result", short: "Result", caption: "The agent reports what it found." },
] as const;

const frames = [
  { chapter: 0, ms: 4800 },
  { chapter: 1, ms: 5500 },
  { chapter: 2, ms: 0 },
  { chapter: -1, ms: 0 },
] as const;

export default function BrowserHandoffDemo() {
  return <Tabs className="bh-examples" ariaLabel="Browser handoff examples" items={[
    { id: "mac", label: "On your Mac", content: <CheckoutDemo /> },
    { id: "phone", label: "From your iPhone", content: <BrowserPhoneDemo /> },
  ]} />;
}

function CheckoutDemo() {
  const [sheet, setSheet] = useState<Sheet>("Mobile");
  const [compact, setCompact] = useState<"mac" | "phone">("phone");
  const playback = useTour(frames, 0, true, () => {
    setSheet("Mobile");
    setCompact("phone");
  });
  const { index, running, stage, seek } = playback;
  const followAction = useRef(false);
  const choosing = index === 0;
  const answered = index === 2;
  const result = answered ? sheetResult(sheet) : undefined;
  const withPhone = result?.failed;
  const cancelled = index === 3;
  const step = ["choose", "sheet", "answer", "cancelled"][index];
  const message = choosing ? "Choose Work so I can check the test results." :
    answered ? "Control returned. Page stays open." : "Which sheet should I check?";
  const reply = result ? "Agent · " + result.answer :
    cancelled ? "You cancelled the handoff. The agent didn’t check the sheet." : undefined;

  function select(next: number, focus = false) {
    followAction.current = focus;
    setCompact("phone");
    if (next === 0) setSheet("Mobile");
    seek(next);
  }

  useEffect(() => {
    if (followAction.current) stage.current?.querySelector<HTMLButtonElement>("[data-next]:not([inert] *)")?.focus({ preventScroll: true });
    followAction.current = false;
  }, [index, stage]);

  return (
    <section className="bh-demo" aria-label="Browser handoff example" data-shot="browser-handoff"
      data-step={step} data-running={running}>
      <div className="sl-desktop bh-stage" data-wallpaper="indigo" data-compact={withPhone ? compact : undefined} ref={stage}
        onFocus={playback.pause} onKeyDown={event => {
          if (event.key === "Escape" && !answered && !cancelled) select(3, true);
          if (event.key === "Enter" && event.metaKey && index === 1) select(2, true);
        }}>
        <MacMenuBar app="Vapor Browser" time={TOUR_TIME} />
        <div className="sl-window-wrap bh-window" inert={cancelled}>
          <MacWindowTitleBar title={choosing ? "Google Sheets" : "Checkout tests - Google Sheets"} />
          <CheckoutSheet choosing={choosing} sheet={sheet} answered={answered} cursor={running}
            choose={name => { setSheet(name); select(1); }} onChooseWork={() => select(1, true)} />
          <div className="bh-footer">
            <div className="bh-instruction">
              <strong data-type="reading">{message}</strong>
              <small>profile: work · docs.google.com</small>
            </div>
            <div className="bh-actions">
              {answered ? <button type="button" data-next={withPhone ? undefined : ""} onClick={() => select(0, true)}>Start over</button> : (
                <button type="button" onClick={() => select(3, true)}>Cancel</button>
              )}
              <button className="bh-primary" type="button" disabled={choosing || answered}
                onClick={() => select(2, true)}>
                {answered ? "Returned" : "Return to agent"}
                {index === 1 && running && <DemoCursor />}
              </button>
            </div>
          </div>
        </div>
        {withPhone && <>
          <PhoneTour fromAlert />
          <div role="group" className="bh-devices" aria-label="Checkout result">
            <button type="button" aria-pressed={compact === "mac"} onClick={() => setCompact("mac")}>Mac result</button>
            <button type="button" aria-pressed={compact === "phone"} onClick={() => setCompact("phone")}>iPhone</button>
            <button type="button" onClick={() => select(0, true)}>Start over</button>
          </div>
        </>}
        {cancelled && (
          <div className="bh-cancelled">
            <span>Handoff cancelled</span>
            <button className="btn btn-compact" type="button" onClick={() => select(0, true)} data-next>Try again</button>
          </div>
        )}
      </div>
      <TourControls label="Browser demo playback" chapters={chapters} current={playback.chapter}
        select={select} playback={playback} caption={reply} />
      <p className="bh-note">{TOUR.browserPhone}</p>
    </section>
  );
}
