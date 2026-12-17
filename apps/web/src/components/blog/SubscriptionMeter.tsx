// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../HarnessText";
import { useState } from "react";
import { meterFields, readMeter, usd, type MeterFields } from "../../data/blog/weekly-meter";
import { usageStudy } from "../../data/blog/subscription-study";

const examples = [
  ["Google Dec 12–13", usageStudy.google.primary[1]],
  ["Google Dec 9–11", usageStudy.google.primary[0]],
  ["Claude Fable", usageStudy.claude.fable],
  ["Claude mixed", usageStudy.claude.mixed],
] as const;

const inputs = [
  ["start", "Start (%)"],
  ["end", "End (%)"],
  ["apiUsd", "API total ($)"],
  ["feeUsd", "Fee ($/month)"],
] as const;

export function SubscriptionMeter() {
  const [fields, setFields] = useState<MeterFields>(() => meterFields(examples[0][1]));
  const [interrupted, setInterrupted] = useState(false);
  const reading = readMeter(fields, interrupted);
  const { result } = reading;
  return (
    <figure className="vb-figure vb-weekly" id="weekly-meter" aria-labelledby="weekly-meter-title">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker" data-type="ui">Weekly usage calculator</p>
          <h3 className="vb-fig-title" id="weekly-meter-title">How much of the meter did you measure?</h3>
          <p className="vb-fig-sub">Enter the percentage used. If you have 30% left, enter 70.</p>
        </div>
      </div>
      <div className="vb-controls" role="group" aria-label="Load a measured interval">
        {examples.map(([label, sample]) => {
          const preset = meterFields(sample);
          return (
            <button key={label} className="vb-chip" type="button"
              aria-pressed={!interrupted && inputs.every(([field]) => preset[field] === fields[field])}
              onClick={() => { setFields(preset); setInterrupted(false); }}>
              <span>{harnessText(label)}</span>
            </button>
          );
        })}
      </div>
      <div className="vb-weekly-fields">
        {inputs.map(([field, label]) => (
          <label key={field}>
            {label}
            <input type="text" inputMode="decimal" autoComplete="off" spellCheck={false}
              aria-invalid={reading.field === field} aria-describedby={reading.field === field ? "weekly-feedback" : undefined}
              value={fields[field]} onChange={event => setFields({ ...fields, [field]: event.target.value })} />
          </label>
        ))}
      </div>
      <label className="vb-weekly-interruption">
        <input type="checkbox" checked={interrupted} onChange={event => setInterrupted(event.target.checked)} />
        The meter reset or I changed subscriptions or quota groups.
      </label>
      <div className="vb-detail-card" id="weekly-feedback" role="status" aria-atomic="true">
        {result ? (
          <>
            <div className="vb-weekly-track" aria-hidden="true">
              <div style={{ marginLeft: reading.sample.start + "%", width: result.points + "%" }} />
            </div>
            <p><strong>{result.points.toFixed(2)} percentage points observed.</strong>{" "}
              {result.points === 100
                ? "You measured a full weekly allowance. The 30-day projection assumes you repeat it."
                : <>The full meter estimate multiplies the API total by <strong>{result.factor.toFixed(2)}</strong>, assuming the same cost per point.</>}
            </p>
            <dl className="vb-kv-grid">
              <div><dt>Per point</dt><dd>{usd(result.perPoint, 2)}</dd></div>
              <div><dt>{result.points === 100 ? "Full meter" : "Week estimate"}</dt><dd>{usd(result.fullUsd, 2)}</dd></div>
              <div><dt>30-day estimate</dt><dd>{usd(result.monthUsd, 2)}</dd></div>
              <div><dt>Estimate ÷ fee</dt><dd>{result.multiple > 0 && result.multiple < 0.1 ? "<0.1" : result.multiple.toFixed(1)}×</dd></div>
            </dl>
          </>
        ) : <p>{reading.error}</p>}
      </div>
      <figcaption className="vb-fig-cap">
        Calculated in your browser. Use 0 only for a known zero cost.
      </figcaption>
    </figure>
  );
}
