// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { WORKFLOWS, workflowStepHref, type Workflow } from "../data/system-nav";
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
    <ol aria-label="Attempt history" data-type="ui">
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

type StepResult = readonly ["passed" | "failed" | "waiting" | "skipped", string];
type Run = Readonly<Record<string, StepResult>>;

// Inspecting a step and choosing a sample result are independent. Keep focus
// on the input while showing the consequences on both layouts of the map.
function Sample({ item, title, children, run, report, target }: {
  item: Workflow; title: string; children: ReactNode; run: Run; report: string; target: string;
}) {
  const control = useRef<HTMLFieldSetElement>(null);
  useLayoutEffect(() => {
    const surface = control.current?.closest(".wf-map-col")?.querySelector(".wf-surface");
    if (!surface) return;
    for (const node of surface.querySelectorAll<HTMLElement>("[data-node]")) {
      const [state, label] = run[node.dataset.node!]!;
      node.dataset.result = state;
      node.querySelector(".wf-node-state")!.textContent = label;
    }
    for (const arrow of surface.querySelectorAll<SVGPathElement>("[data-from]")) {
      const from = arrow.dataset.from!;
      const to = arrow.dataset.to!;
      const [source] = run[from]!;
      const [result] = run[to]!;
      // A blocked check identifies the failed prerequisite. The other
      // prerequisite succeeded, even when the final step has to be skipped.
      if (to === "summarize") arrow.dataset.result = source;
      else if (source === "skipped" || result === "skipped") arrow.dataset.result = "skipped";
      else if (to === "publish" && result === "waiting") arrow.dataset.result = "skipped";
      else arrow.dataset.result = result;
    }
  }, [run]);
  return <fieldset className="wf-exercise" ref={control}>
    <legend>{title}</legend>
    <div>{children}</div>
    <div className="wf-outcome">
      <output>{report}</output>
      <a href={workflowStepHref(item, target)}>Inspect result →</a>
    </div>
  </fieldset>;
}

function ChooseBranch({ item }: {item: Workflow}) {
  const [ask, setAsk] = useState(false);
  const guide = item.slug === "check-a-guide";
  const question: StepResult = ask ? ["waiting", "Waiting"] : ["skipped", "Skipped"];
  const run: Run = guide ? {
    release: ["passed", "Sent"], check: ["passed", "Checked"], ask: question,
    wait: ask ? ["skipped", "Skipped"] : ["waiting", "Waiting"],
  } : {
    buildlog: ["passed", "Read"], prompts: ["passed", "Read"], ask: question,
    publish: ask ? ["waiting", "On hold"] : ["passed", "Ready"],
  };
  const report = guide
    ? ask ? "Ask the author in Forum. Wait for the answer." : "Save the result. Wait for the next release."
    : ask ? "Ask the owner before publishing the claim." : "The sources agree. Check the page and publish.";
  return <Sample item={item} title={guide ? "Try a guide check" : "Try a publishing decision"}
    run={run} report={report} target={ask ? "ask" : guide ? "wait" : "publish"}>
    <button type="button" className="btn" aria-pressed={!ask} onClick={() => setAsk(false)}>
      {guide ? "Guide works" : "Sources agree"}
    </button>
    <button type="button" className="btn" aria-pressed={ask} onClick={() => setAsk(true)}>
      {guide ? "Needs a decision" : "Needs clarification"}
    </button>
  </Sample>;
}

function CheckBoth({ item }: {item: Workflow}) {
  const [test, setTest] = useState(false);
  const [review, setReview] = useState(true);
  const ready = test && review;
  const run: Run = {
    build: ["passed", "Built"],
    tests: test ? ["passed", "Passed"] : ["failed", "Failed"],
    review: review ? ["passed", "Approved"] : ["failed", "Changes"],
    summarize: ready ? ["passed", "Ready"] : ["skipped", "Skipped"],
  };
  const report = ready ? "Both checks passed. Write the summary."
    : "Skip the summary. " + [!test && "Tests failed.", !review && "Review needs changes."].filter(Boolean).join(" ");
  return <Sample item={item} title="Try both checks after a build" run={run} report={report} target="summarize">
    <label><input type="checkbox" checked={test} onChange={e => setTest(e.target.checked)} /> Tests pass</label>
    <label><input type="checkbox" checked={review} onChange={e => setReview(e.target.checked)} /> Review approved</label>
  </Sample>;
}

function CollectReplies({ item }: {item: Workflow}) {
  const [x, setX] = useState(false);
  const [y, setY] = useState(false);
  const [receipt, setReceipt] = useState("");
  const run: Run = {
    round: ["passed", "Round 2"],
    map: x && y ? ["passed", "2 of 2"] : ["waiting", x || y ? "1 of 2" : "0 of 2"],
    join: x && y ? ["passed", "Ready"] : ["waiting", "Waiting"],
  };
  const report = (receipt + " " + (x && y ? "Report x=4, y=3." : x ? "Waiting for y." : y ? "Waiting for x." : "Waiting for x and y.")).trim();
  return <Sample item={item} title="Send replies to round 2 in any order" run={run} report={report} target="join">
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
  </Sample>;
}

export function WorkflowPractice({ name }: { readonly name: string }) {
  if (name === "loop") return <Improve />;
  const item = WORKFLOWS.find(workflow => workflow.slug === name);
  if (!item) return null;
  if (name === "review-a-change") return <CheckBoth item={item} />;
  if (name === "compare-items") return <CollectReplies item={item} />;
  return <ChooseBranch item={item} />;
}
