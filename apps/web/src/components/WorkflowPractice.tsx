// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useLayoutEffect, useRef, useState } from "react";
import { BASELINE_MS, TARGET_MS, samples, scoreAttempts, type Attempt } from "../data/workflow-loop";

// These exercises have no access to a host or to a reader's project.
function Improve() {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const { best, reason, rows } = scoreAttempts(attempts);
  const latest = rows.at(-1);
  const example = samples[rows.length];
  const field = useRef<HTMLInputElement>(null);
  const restart = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);

  useLayoutEffect(() => {
    if (moveFocus.current) {
      (reason ? restart : field).current?.focus({ preventScroll: true });
      moveFocus.current = false;
    }
  }, [attempts, reason]);

  return <>
    <div className="wf-trial-meta"><strong>Sample run</strong><span>No agent or fuel needed</span></div>
    <div className="wf-trial-bar" aria-hidden="true">
      <span style={{ width: best / BASELINE_MS * 100 + "%" }} />
      <i style={{ left: TARGET_MS / BASELINE_MS * 100 + "%" }} />
    </div>
    <div className="wf-trial-values"><span>Best <strong>{best} ms</strong></span><span>Target {TARGET_MS} ms</span></div>
    {!reason && example && (
      <form className="wf-attempt" key={rows.length} onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        moveFocus.current = true;
        setAttempts([...attempts, { ms: Number(data.get("ms")), passes: data.has("passes") }]);
      }}>
        <label>Time (ms)<input ref={field} type="number" name="ms" step="1" min="1" max="9999"
          inputMode="numeric" defaultValue={example.ms} required /></label>
        <label><input type="checkbox" name="passes" defaultChecked={example.passes} /> Tests pass</label>
        <button type="submit" className="btn btn-primary">Check result</button>
      </form>
    )}
    <ol aria-label="Attempt history">
      {rows.map((row, i) => (
        <li key={i}><span>{i + 1}. {row.ms} ms</span>
          <strong data-kept={row.verdict === "Kept"}>{row.verdict}</strong>
        </li>
      ))}
    </ol>
    <div className="wf-attempt-note">
      <span role="status">{latest
        ? `${latest.verdict}. Best ${best} ms. ${reason || `${samples.length - rows.length} left.`}`
        : "Try the sample or enter your own time."}</span>
      <button className="btn" ref={restart} type="button" onClick={() => {
        moveFocus.current = true;
        setAttempts([]);
      }}>Reset</button>
    </div>
  </>;
}

function CheckBoth() {
  const [test, setTest] = useState(false);
  const [review, setReview] = useState(true);
  return <fieldset className="wf-exercise">
    <legend>Try both checks after a build</legend>
    <div>
      <label><input type="checkbox" checked={test} onChange={e => setTest(e.target.checked)} /> Tests pass</label>
      <label><input type="checkbox" checked={review} onChange={e => setReview(e.target.checked)} /> Review approved</label>
    </div>
    <output>{test && review ? "Both checks passed. Write the summary."
      : "Skip the summary. " + [!test && "Tests failed.", !review && "Review needs changes."].filter(Boolean).join(" ")}</output>
  </fieldset>;
}

function CollectReplies() {
  const [x, setX] = useState(false);
  const [y, setY] = useState(false);
  const [receipt, setReceipt] = useState("");
  return <fieldset className="wf-exercise">
    <legend>Send replies to round 2 in any order</legend>
    <div>
      <button className="btn" type="button" onClick={() => {
        setReceipt(x ? "Duplicate x ignored." : "Recorded x.");
        setX(true);
      }}>x = 4</button>
      <button className="btn" type="button" onClick={() => {
        setReceipt(y ? "Duplicate y ignored." : "Recorded y.");
        setY(true);
      }}>y = 3</button>
      <button className="btn" type="button" onClick={() => setReceipt("Round 1 ignored.")}>Old y = 2</button>
      <button className="btn" type="button" onClick={() => { setX(false); setY(false); setReceipt(""); }}>Reset</button>
    </div>
    <output>{receipt} {x && y ? "Report x=4, y=3." : x ? "Waiting for y." : y ? "Waiting for x." : "Waiting for x and y."}</output>
  </fieldset>;
}

export function WorkflowPractice({ name }: { readonly name: string }) {
  if (name === "loop") return <Improve />;
  if (name === "review-a-change") return <CheckBoth />;
  if (name === "compare-items") return <CollectReplies />;
  return null;
}
