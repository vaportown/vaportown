// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useRef, useState } from "react";
import { MacMenuBar, MacWindowTitleBar } from "@vaportown/mockups/mac-window";
import { MAC_SYSTEM_FONT } from "@vaportown/mockups/macos-chrome";
import { NerdGlyph } from "@vaportown/ui";
import { TOUR, TOUR_TIME } from "../data/tour";
import "./browser-phone.css";

const hours = [9, 10, 11] as const;
type Hour = typeof hours[number];
type Step = "mac" | "offer" | "waiting" | "open" | "confirm" | "stopped" | "returned";

function capture(name: string) {
  return "/product/tour/ios-tab-" + name + ".webp";
}

function guide(step: Step, target: string, hour?: Hour) {
  switch (step) {
    case "mac": return <>Choose <label htmlFor={target}>iPhone</label> on the Mac to share the calendar.</>;
    case "offer": return "Check the address, then choose Share tab.";
    case "waiting": return <>Tap <label htmlFor={target}>Open shared tab</label> on the paired iPhone.</>;
    case "open": return hour ? <>{hour} am selected. Tap <label htmlFor={target}>Return to agent</label> or pick another time.</> :
      "Tap a time on the iPhone for the checkout review.";
    case "confirm": return "Confirm to give the tab back, or cancel to keep sharing.";
    case "stopped": return <>The tab is yours on the Mac. Choose <label htmlFor={target}>iPhone</label> to share it again.</>;
    case "returned": return hour ? <>Your agent sees <span className="bt-hour">{hour} am</span> for the checkout review.</> :
      "Your agent got the tab back without a time selected.";
  }
}

// Match the 960 × 720 page in vapor-mac/ios/Fixtures/TabFixture.swift.
// Render the host at display resolution. Only the iPhone shows the captured frame.
function MacCalendar({ hour }: { readonly hour: Hour | undefined }) {
  return (
    <svg viewBox="0 0 960 720" data-sample-site="calendar" role="img"
      aria-label={hour ? hour + " am selected on the Mac." : "Team calendar. Pick a meeting time."}
      fontFamily={MAC_SYSTEM_FONT} fontSize="32" fontWeight="500" fill="#0a459c">
      <text x="72" y="64" dominantBaseline="text-before-edge">Team calendar</text>
      <text x="72" y="140" dominantBaseline="text-before-edge" fill="black" fontSize="52">Pick a meeting time</text>
      <text x="72" y="220" dominantBaseline="text-before-edge" fill="#555" fontSize="30">Tuesday, December 15</text>
      {hours.map((value, index) => {
        const y = 310 + index * 110;
        const selected = hour === value;
        return <g key={value}>
          <rect x="72" y={y} width="816" height="88" rx="12" fillOpacity={selected ? 1 : .09} />
          <text x="104" y={y + 22} dominantBaseline="text-before-edge" fill={selected ? "white" : undefined}>
            {value} am{selected && " selected"}
          </text>
        </g>;
      })}
    </svg>
  );
}

function TimeSlots({ hour, select, active, disabled }: {
  readonly hour: Hour | undefined;
  readonly select: (hour: Hour) => void;
  readonly active?: boolean;
  readonly disabled?: boolean;
}) {
  return <div className="bt-slots" role="group" aria-label="Tuesday, December 15">
    {hours.map(value => (
      <button key={value} type="button" aria-label={value + " am"} aria-pressed={hour === value} disabled={disabled}
        data-next={active && value === (hour ?? hours[0]) ? "" : undefined} onClick={() => select(value)} />
    ))}
  </div>;
}

export function BrowserPhoneDemo() {
  const [step, setStep] = useState<Step>("mac");
  const [hour, select] = useState<Hour>();
  const [previewMac, setPreviewMac] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState<string>();
  const example = useRef<HTMLElement>(null);
  const loading = useRef<HTMLSpanElement>(null);
  const hintTarget = useId();
  const scope = useId();
  const follow = useRef(false);
  const offer = step === "offer";
  const confirming = step === "confirm";
  const viewing = step === "open" || confirming;
  const sharing = step === "waiting" || viewing;
  const returned = step === "returned";
  const selection = hour ? "-" + hour : "";
  const calendar = "calendar" + selection;
  const screen = viewing ? (confirming ? "confirm" + selection : calendar) :
    returned || step === "stopped" ? step : "paired";
  const pending = screen !== loaded;

  function nextButton() {
    return example.current?.querySelector<HTMLButtonElement>("[data-next]:not([inert] *)");
  }

  function show(next: Step) {
    if (step === next) { nextButton()?.focus(); return; }
    follow.current = true;
    setPreviewMac(false);
    setStep(next);
  }

  useEffect(() => {
    if (!follow.current) return;
    // Keep Escape in the demo while the previous control is gone or disabled.
    if (loading.current) {
      loading.current.focus({ preventScroll: true });
      return;
    }
    nextButton()?.focus();
    follow.current = false;
  }, [step, sharing, pending, failed, previewMac]);

  if (failed) return <section className="bh-demo" aria-label="iPhone tab example" ref={example}>
    <div className="sl-desktop bt-stage" data-wallpaper="indigo">
      <div className="bh-cancelled">
        <span role="alert">The calendar preview didn’t load.</span>
        <button type="button" className="btn btn-compact" data-next onClick={() => {
          follow.current = true;
          setPreviewMac(false);
          setLoaded(undefined);
          setFailed(false);
        }}>Reload preview</button>
      </div>
    </div>
  </section>;

  return (
    <section className="bh-demo bt-demo" aria-label="iPhone tab example" data-step={step} ref={example}
      onKeyDown={event => {
        if (event.key !== "Escape") return;
        if (confirming) show("open");
        else if (offer) show("mac");
        else if (sharing) show("stopped");
      }}>
      <div className="bt-guide">
        <span role="status"><strong>Demo</strong> · {previewMac
          ? "The Mac shows the same tab. Continue on the iPhone."
          : guide(step, hintTarget, hour)}</span>
        <button type="button" className="btn btn-compact" data-next={returned ? "" : undefined} title="Start over" aria-label="Start over"
          disabled={step === "mac" && !hour}
          onClick={() => { select(undefined); show("mac"); }}><NerdGlyph name="sync" size="sm" /><span>Start over</span></button>
      </div>

      <div className="sl-desktop bt-stage" data-wallpaper="indigo" data-device={sharing && !previewMac ? "phone" : "mac"}
        onErrorCapture={() => {
          follow.current = example.current?.matches(":focus-within") ?? false;
          setFailed(true);
        }}>
        <MacMenuBar app="Vapor Browser" time={TOUR_TIME} />
        <div className="sl-window-wrap bh-window" role="group" aria-label="Mac">
          <MacWindowTitleBar title="Team calendar" />
          <div className="bt-calendar">
            <MacCalendar hour={hour} />
            {sharing ? (
              <button type="button" className="bt-takeover" onClick={() => show("stopped")}>
                <span>Stop sharing and use the Mac</span>
              </button>
            ) : !offer && !returned && <TimeSlots hour={hour} select={select} />}
          </div>
          <div className="bh-footer" inert={offer}>
            <div className="bh-instruction">
              <strong data-type="reading">{returned ? "Control returned. Page stays open." : "Pick a time for the checkout review."}</strong>
              <small>{sharing ? (viewing ? "Sharing with iPhone" : "Waiting for iPhone") + " · https://calendar.example" :
                "profile: work · calendar.example"}</small>
            </div>
            <div className="bh-actions">
              {sharing ? <button type="button" onClick={() => show("stopped")}>Stop sharing</button> : !returned && <>
                <button type="button" id={hintTarget} className="bh-primary" onClick={() => show("offer")} data-next>iPhone</button>
                <button type="button" disabled={!hour} onClick={() => show("returned")}>Return to agent</button>
              </>}
            </div>
          </div>
          {offer && <div className="bt-scrim">
            <div className="bt-offer" role="group" aria-label="Your paired iPhone">
              <strong>Your paired iPhone</strong>
              <p id={scope}>Share https://calendar.example for up to 10 minutes. Your iPhone can view, tap, and scroll this tab. Use your Mac for text fields. Using this window stops sharing.</p>
              <div className="bh-actions">
                <button type="button" onClick={() => show("mac")}>Cancel</button>
                <button type="button" className="bh-primary" aria-describedby={scope} onClick={() => show("waiting")} data-next>Share tab</button>
              </div>
            </div>
          </div>}
        </div>

        <div className="phonemock-frame tour-phone ph-no-capture" role="group" aria-label="iPhone" data-screen={screen}
          onFocus={() => setPreviewMac(false)}>
          <div className="phonemock-frame-body">
            <div className="tour-phone-screen" aria-busy={pending}>
              <img width="1178" height="2556" decoding="sync" src={capture(screen)} onLoad={() => setLoaded(screen)}
                alt={viewing ? "Shared by Studio. https://calendar.example" :
                  returned ? "The agent has the tab." : step === "stopped" ? "Sharing stopped." : "Vapor Browser paired with Studio."} />
              {step === "waiting" && <button type="button" className="bt-open" id={hintTarget} data-next disabled={pending}
                aria-label="Open shared tab" onClick={() => show("open")} />}
              {step === "open" && <>
                <TimeSlots hour={hour} active disabled={pending} select={value => {
                  if (value !== hour) follow.current = true;
                  select(value);
                }} />
                <button type="button" className="bt-review" id={hintTarget} disabled={pending}
                  aria-label="Return to agent" onClick={() => show("confirm")} />
              </>}
              {confirming && <>
                <button type="button" className="bt-cancel" data-next disabled={pending} aria-label="Cancel" onClick={() => show("open")} />
                <button type="button" className="bt-confirm" disabled={pending} aria-label="Return to agent"
                  aria-description="Return this tab to the agent and stop sharing it with this iPhone?" onClick={() => show("returned")} />
              </>}
              {sharing && pending && <span className="bt-loading" role="status" ref={loading} tabIndex={-1}
                onBlur={event => { if (event.relatedTarget) follow.current = false; }}>Loading preview…</span>}
              {viewing && <button type="button" className="bt-stop" aria-label="Stop sharing"
                aria-description="Leaves the handoff open on your Mac." onClick={() => show("stopped")}>
                {pending && <span>Stop sharing</span>}
              </button>}
            </div>
          </div>
        </div>
        {sharing && <button className="bt-switch" type="button" onClick={() => {
          follow.current = previewMac;
          setPreviewMac(!previewMac);
        }}>
          {previewMac ? "Back to iPhone" : "View on Mac"}
        </button>}
      </div>
      <p className="bh-note">This demo can’t connect to a device or book a meeting.</p>
      <p className="bh-note">{TOUR.sharedTab} <a className="sl-link" href="/docs/vapor-browser#iphone-tab">Pair your iPhone</a></p>
    </section>
  );
}
