import { useMemo, useState } from "react";
import type { PromptEffortSummary } from "@vaportown/domain";
import { PROVIDERS, ProviderMark, duration, number, usePlotWidth } from "./essay";
import { dollars } from "./EssayDays";

type Measure = "turn" | "fuel";

/** Prompt length against the agent work that followed it. */
export function EssayEffort({ summary }: { summary: PromptEffortSummary }) {
  const [measure, setMeasure] = useState<Measure>("turn");
  const { bands, points } = summary;
  const value = (band: (typeof bands)[number]) => measure === "turn" ? band.medianTurnMinutes : band.medianFuel;
  const maxBand = Math.max(1e-9, ...bands.map(b => value(b) ?? 0));
  const top = bands.at(-1)!;
  const middle = bands.slice(1, 3);
  const middleTurn = middle.reduce((s, b) => s + (b.medianTurnMinutes ?? 0) * b.prompts, 0) / Math.max(1, middle.reduce((s, b) => s + b.prompts, 0));
  const ratio = top.medianTurnMinutes !== null && middleTurn > 0 ? top.medianTurnMinutes / middleTurn : null;
  return <figure className="be-effort" aria-labelledby="effort-title">
    <div className="be-effort-head">
      <h3 id="effort-title">Median agent work after a prompt, by prompt length</h3>
      <div role="group" aria-label="Measure" className="be-effort-toggle">
        <button type="button" aria-pressed={measure === "turn"} onClick={() => setMeasure("turn")}>Turn length</button>
        <button type="button" aria-pressed={measure === "fuel"} onClick={() => setMeasure("fuel")}>API value</button>
      </div>
    </div>
    <div className="be-effort-grid">
      <div className="be-effort-table"><table className="be-effort-bands">
        <thead><tr><th scope="col">Prompt length</th><th scope="col">Prompts</th><th scope="col">{measure === "turn" ? "Median turn" : "Median API value"}</th><th scope="col">Tool calls</th><th scope="col">Model calls</th></tr></thead>
        <tbody>{bands.map(band => {
          const v = value(band);
          return <tr key={band.label} data-band={band.label} data-top={band === top || undefined}>
            <th scope="row">{band.label}</th>
            <td>{band.prompts}</td>
            <td><div className="be-effort-cell"><span className="be-effort-bar"><span style={{ width: `${v === null ? 0 : Math.max(2, 100 * v / maxBand)}%` }} /></span>
              <span className="be-effort-num">{v === null ? "—" : measure === "turn" ? duration(v) : dollars(v)}</span></div></td>
            <td>{band.medianToolCalls === null ? "—" : number(band.medianToolCalls)}</td>
            <td>{band.medianModelCalls === null ? "—" : number(band.medianModelCalls)}</td>
          </tr>;
        })}</tbody>
      </table></div>
      <EffortScatter points={points} bands={bands} measure={measure} />
    </div>
    <figcaption>
      {ratio !== null && <><strong>Prompts over {number(top.minWords - 1)} words ran {ratio.toFixed(1)}× longer</strong> than 16–100-word prompts ({duration(top.medianTurnMinutes)} against {duration(middleTurn)} median), with {number(top.medianToolCalls ?? 0)} tool calls each. </>}
      Across all {number(points.length)} prompts, length barely ranks effort (Spearman ρ = {summary.correlation.turnMinutes?.toFixed(2) ?? "—"} for turn length, {summary.correlation.fuel?.toFixed(2) ?? "—"} for API value). The shortest replies also run long: “yes” or “continue” approves a plan the agent already proposed. Medians; turn length includes tool runs and waits.
    </figcaption>
  </figure>;
}

function EffortScatter({ points, bands, measure }: {
  points: PromptEffortSummary["points"]; bands: PromptEffortSummary["bands"]; measure: Measure;
}) {
  const { ref, width } = usePlotWidth(520);
  const height = 300, left = 44, right = 12, topPad = 10, bottom = 34;
  const pick = (p: (typeof points)[number]) => measure === "turn" ? p.turnMinutes : p.fuel;
  const visible = useMemo(() => points.filter(p => (pick(p) ?? 0) > 0 && p.words > 0), [points, measure]);
  const maxWords = Math.max(10, ...visible.map(p => p.words));
  const x = (words: number) => left + (Math.log10(words) / Math.log10(maxWords * 1.1)) * (width - left - right);
  // Turn length in minutes; API value in fuel (100 fuel = $1).
  const yTicks = measure === "turn" ? [0.5, 2, 10, 60, 300] : [10, 100, 1000, 10000];
  const lo = yTicks[0]!, hi = Math.max(yTicks.at(-1)!, ...visible.map(p => pick(p)!));
  const y = (v: number) => topPad + (1 - (Math.log10(Math.min(hi, Math.max(lo, v))) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * (height - topPad - bottom);
  const xTicks = [1, 10, 100, 1000].filter(t => t <= maxWords * 1.1);
  const fmt = (v: number) => measure === "turn" ? duration(v) : v < 100 ? `${v}¢` : dollars(v);
  return <div ref={ref} className="be-effort-scatter">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Each prompt's word count against ${measure === "turn" ? "turn length" : "API value"}, log scales`}>
      {yTicks.map(t => <g key={t}><line className="be-grid" x1={left} x2={width - right} y1={y(t)} y2={y(t)} /><text className="be-axis" x={left - 6} y={y(t) + 3} textAnchor="end">{fmt(t)}</text></g>)}
      {xTicks.map(t => <text key={t} className="be-axis" x={x(t)} y={height - bottom + 16} textAnchor="middle">{number(t)}</text>)}
      <text className="be-axis" x={width - right} y={height - 4} textAnchor="end">prompt words (log)</text>
      {visible.map(p => <ProviderMark key={p.promptId} provider={p.provider} x={x(p.words)} y={y(pick(p)!)} size={2.6} />)}
      {bands.map(band => {
        const v = measure === "turn" ? band.medianTurnMinutes : band.medianFuel;
        if (v === null || v <= 0 || !band.prompts) return null;
        const lo = Math.max(1, band.minWords), hi = Number.isFinite(band.maxWords) ? band.maxWords : maxWords;
        return <line key={band.label} className="be-effort-median" x1={x(lo)} x2={x(hi)} y1={y(v)} y2={y(v)} />;
      })}
    </svg>
    <p className="be-effort-legend">{(["antigravity", "codex", "claude"] as const).map(p => <span key={p}><svg width="10" height="10" viewBox="-5 -5 10 10" aria-hidden="true"><ProviderMark provider={p} size={3.5} /></svg>{PROVIDERS[p].label}</span>)}<span><i className="be-effort-median-key" />band median</span><span>log scales; values past an axis end sit on its edge</span></p>
  </div>;
}
