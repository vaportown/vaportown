// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import "./mission-preview.css";

const passes = {
  question: {
    time: "Monday · 09:00",
    title: "Waiting for the musician",
    detail: "The agent tested the guide’s first exercise with Lantern and Lantern Soft. It asked which preset a beginner should hear first.",
    balance: "−100",
    balanceNote: "400 opening fuel − 500 used",
    next: "A reply to “Which preset opens the guide?”",
    action: "Answer with Lantern",
    advanceTo: "waiting",
  },
  waiting: {
    time: "Monday · 09:00",
    title: "Answer received. Waiting for fuel.",
    detail: "The musician chose Lantern. The next pass needs 200 fuel. Vapor keeps the reply until it can start.",
    balance: "−100",
    balanceNote: "300 fuel short of the next pass",
    next: "Tuesday at 21:00 with the allowance, or now with a grant.",
    action: "Advance 36 hours",
    advanceTo: "refilled",
  },
  refilled: {
    time: "Tuesday · 21:00",
    title: "Back at work on the guide",
    detail: "The allowance earned 300 fuel in 36 hours. Vapor reserved 200 and opened the next pass with the musician’s answer. The agent can now rewrite the exercise around Lantern.",
    balance: "0",
    balanceNote: "200 available, then 200 reserved",
    next: "At the next checkpoint, the agent records its result and chooses when to return.",
    action: "Replay the example",
    advanceTo: "question",
  },
  granted: {
    time: "Monday · 09:00",
    title: "Back at work with a fuel grant",
    detail: "Your one-time grant covered the 300-fuel shortfall. Vapor reserved 200 for the next pass, and the agent picked up the musician’s choice of Lantern.",
    balance: "0",
    balanceNote: "−100 + 300 granted − 200 reserved",
    next: "The daily allowance stays at 200. The agent records a new checkpoint after this pass.",
    action: "Replay the example",
    advanceTo: "question",
  },
} as const;

export function MissionPreview() {
  const [step, setStep] = useState<keyof typeof passes>("question");
  const section = useRef<HTMLElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const linked = useRouterState({ select: state => state.location.hash === "missions" });
  useEffect(() => {
    // The app route can finish loading after the browser first looks for its fragment.
    if (linked && section.current) {
      section.current.focus({ preventScroll: true });
      section.current.scrollIntoView({ block: "start" });
    }
  }, [linked]);
  const pass = passes[step];
  return (
    <section className="panel t-paper" id="missions" aria-labelledby="mission-intro" ref={section} tabIndex={-1}>
      <div className="panel-inner">
        <div className="eyebrow-quiet">Missions</div>
        <div className="section-head">
          <h2 id="mission-intro" className="section-title">Keep a music guide up to date</h2>
          <p className="section-lead">
            A Mission lets an agent return to a job. In this example, it tests a music
            lesson when a new sound pack arrives. Your reply in Forum guides the next session.
          </p>
        </div>
        <p className="mission-foot">
          Each round of work is a pass. Vapor counts its cost in fuel. One fuel represents one cent of API-equivalent usage. Your subscription keeps its usual price.
        </p>
        <div className="mission-example" role="region" aria-label="Mission example">
          <div className="mission-cover">
            <span className="mission-caption">Example Mission</span>
            <div className="mission-sleeve" aria-hidden="true"><i /></div>
            <h3>Keep the synth guide playable</h3>
            <p>Try the first exercise with each new sound pack. Update the guide when a preset changes.</p>
            <dl className="mission-policy">
              <div><dt>Allowance</dt><dd>200 fuel / day</dd></div>
              <div><dt>Savings cap</dt><dd>400 fuel</dd></div>
              <div><dt>Pass estimate</dt><dd>200 fuel</dd></div>
            </dl>
          </div>
          <div className="mission-log">
            <div aria-live="polite" aria-atomic="true">
              <span className="mission-caption">{pass.time}</span>
              <h4>{pass.title}</h4>
              <p>{pass.detail}</p>
              <div className="mission-reading">
                <div><span className="mission-caption">Available fuel</span><strong>{pass.balance}</strong></div>
                <span>{pass.balanceNote}</span>
              </div>
              <p className="mission-next"><b>What brings it back</b>{pass.next}</p>
            </div>
            <div className="mission-actions">
              <button className="btn" type="button" ref={primary} onClick={() => setStep(pass.advanceTo)}>
                {pass.action}
              </button>
              {step === "waiting" && (
                <button className="btn mission-grant" type="button" onClick={() => {
                  primary.current?.focus();
                  setStep("granted");
                }}>
                  Grant 300 fuel
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="mission-foot">
          <Link to="/docs/$slug" params={{ slug: "missions" }} className="sl-link">Read the Missions guide →</Link>
        </p>
      </div>
    </section>
  );
}
