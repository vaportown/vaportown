// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { MacMenuBar, MacWindowTitleBar } from "@vaportown/mockups/mac-window";
import { useReducedMotion, useStageVisibility } from "@vaportown/mockups/use-stage-visibility";
import "@vaportown/phonemock/frame.css";
import { NerdGlyph } from "@vaportown/ui";
import "./browser-handoff.css";

const steps = [
  { id: "ask", label: "Ask" },
  { id: "phone", label: "iPhone" },
  { id: "return", label: "Return" },
  { id: "answer", label: "Answer" },
] as const;
const stepDuration = 4500;
type Step = (typeof steps)[number]["id"] | "cancelled";

// The chart and the agent's answer use the same seven sample counts.
const views = [
  ["Monday", 1376], ["Tuesday", 1504], ["Wednesday", 1720], ["Thursday", 1980],
  ["Friday", 2216], ["Saturday", 836], ["Sunday", 668],
] as const;
const [peakDay, peakCount] = views.reduce((a, b) => a[1] > b[1] ? a : b);
const answer = `${peakDay} led with ${peakCount.toLocaleString("en-US")} views.`;

function Report({ answered }: { readonly answered: boolean }) {
  return <div className="bh-report">
    <strong>Docs page views</strong>
    <span>Last week</span>
    <ul aria-label="Sample page views by day">
      {views.map(([day, count], index) => (
        <li key={day} aria-label={`${day}, ${count} views`} data-highlight={answered && day === peakDay || undefined}>
          <span>{count.toLocaleString("en-US")}</span>
          <i style={{ height: `${count / peakCount * 70}%`, animationDelay: `${index * 45}ms` }} />
          <abbr title={day}>{day.slice(0, 3)}</abbr>
        </li>
      ))}
    </ul>
  </div>;
}

export default function BrowserHandoffDemo() {
  const stage = useRef<HTMLElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const followAction = useRef(false);
  const visible = useStageVisibility(stage);
  const reduced = useReducedMotion();
  const [step, setStep] = useState<Step>("ask");
  const [play, setPlay] = useState<boolean | null>(null);
  const signedIn = step === "return" || step === "answer";
  const closed = step === "cancelled";
  const done = step === "answer" || closed;
  const playing = !done && (play ?? !reduced);
  const next = steps[steps.findIndex(s => s.id === step) + 1];

  useEffect(() => {
    if (!visible || !playing || !next) return;
    const timer = setTimeout(() => setStep(next.id), stepDuration);
    return () => clearTimeout(timer);
  }, [playing, visible, next]);

  // Move focus between the Mac and iPhone only when following a user's action.
  useEffect(() => {
    if (followAction.current) primary.current?.focus();
    followAction.current = false;
  }, [step]);

  function choose(id: Step, follow = false) {
    followAction.current = follow;
    setPlay(false);
    setStep(id);
  }

  const status = {
    ask: "Sign in so your agent can check.",
    phone: "Your agent is waiting.",
    return: "You’re signed in.",
    answer,
    cancelled: "Your agent knows you stopped.",
  }[step];

  return (
    <section className="bh-demo" aria-label="Browser sign-in example" data-shot="browser-handoff"
      data-step={step} data-running={visible && playing} ref={stage}>
      <div className="sl-desktop bh-stage" data-wallpaper="indigo" onFocus={() => setPlay(false)}>
        <MacMenuBar app="Vapor Browser" />
        <div className="sl-window-wrap bh-window">
          <MacWindowTitleBar title="PostHog · work" />
          <div className="bh-site">
            <div className="bh-brand">
              <i aria-hidden="true" />
              <strong>PostHog</strong>
              <span>Web analytics</span>
              <small>Demo</small>
            </div>
            {signedIn ? <Report answered={step === "answer"} /> :
              <div className="bh-prompt" key={step}>
                <NerdGlyph name={closed ? "close" : step === "phone" ? "key" : "graph"} />
                <strong>{closed ? "Handoff cancelled" : step === "phone" ?
                  "Confirm the passkey on your iPhone." : "When were the docs busiest last week?"}</strong>
              </div>}
          </div>
          <div className="bh-footer">
            <div role="status" aria-live={playing ? "off" : "polite"}>
              {step === "answer" && <NerdGlyph name="check" />}{status}
            </div>
            <div className="bh-actions">
              {!done && <button type="button" onClick={() => choose("cancelled", true)}>Cancel</button>}
              {step !== "phone" && <button className="bh-primary" type="button" ref={primary}
                onClick={() => choose(done ? "ask" : step === "ask" ? "phone" : "answer", true)}>
                {closed ? "Try again" : step === "answer" ? "Start over" :
                  step === "ask" ? "Use phone" : "Return to agent"}
                {visible && playing && <svg className="bh-cursor" aria-hidden="true" viewBox="0 0 26 30"
                  style={{ animationDuration: `${stepDuration}ms` }}>
                  <path d="M2 2v21l6-6 5 10 4-2-5-10h9Z" fill="#111" stroke="white" strokeWidth="1.5" />
                </svg>}
              </button>}
            </div>
          </div>
        </div>
        <div className="phonemock-frame bh-phone">
          <div className="phonemock-frame-body">
            <div className="bh-screen">
              <div className="bh-clock" aria-hidden="true">
                <NerdGlyph name="lock" />
                <span>Friday, December 4</span>
                <strong>4:37</strong>
              </div>
              {(step === "phone" || signedIn) && <div className="bh-sheet">
                <div key={step === "phone" ? "pending" : "confirmed"}>
                  <NerdGlyph name={signedIn ? "check" : "key"} />
                  <strong>{signedIn ? "Confirmed" : "Passkey demo"}</strong>
                  <span>PostHog</span>
                </div>
                {step === "phone" && <button type="button" ref={primary}
                  onClick={() => choose("return", true)}>Continue demo</button>}
              </div>}
            </div>
          </div>
        </div>
      </div>
      <div className="bh-controls" role="group" aria-label="Browser demo playback">
        {steps.map(s => <button type="button" key={s.id} aria-current={step === s.id ? "step" : undefined}
          onClick={() => choose(s.id)}>{s.label}</button>)}
        <button type="button" className="btn btn-compact" onClick={() => {
          if (done) setStep("ask");
          setPlay(!playing);
        }}>{done ? "Replay" : playing ? "Pause" : "Play"}</button>
      </div>
    </section>
  );
}
