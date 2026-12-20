// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "./HarnessText";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { AnchoredPopover, SegmentedControl } from "@vaportown/ui";
import {
  HARNESS_META, hasTrialPrices, formatPct, formatShortUsd, formatWarmTurnUsd, metricCostUsd,
  type CodingHarnessId, type CodingModelRecord, type ComparisonCostMetric,
} from "../data/model-comparison";
import type { ModelPair } from "../lib/model-selection";
import { chartTargets, TARGET_SIZE, type ChartPoint } from "../lib/model-chart";

const axes = {
  benchmark: {
    label: "Reported mean per attempt",
    min: 0.16, max: 70,
    ticks: [0.2, 0.5, 1, 2, 5, 10, 20, 50],
    compactTicks: [0.2, 1, 5, 20, 50],
    format: formatShortUsd,
  },
  warmTurn: {
    label: "Estimated API cost per warm turn",
    min: 0.0018, max: 0.25,
    ticks: [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2],
    compactTicks: [0.002, 0.01, 0.05, 0.2],
    format: formatWarmTurnUsd,
  },
};

export function ModelMark({ harnessId }: { harnessId: CodingHarnessId }) {
  const { token, shape } = HARNESS_META[harnessId];
  return <span aria-hidden="true" className={`vt-mark vt-${shape}`} style={{ background: token }} />;
}

// Label the selected pair first. Avoid other markers and omit optional frontier
// labels when there isn't space for the text at its natural size.
function labelPoints(points: ChartPoint[], pair: ModelPair, frontier: CodingModelRecord[], width: number) {
  const labels: { x: number; y: number; end: number; model: CodingModelRecord }[] = [];
  for (const model of new Set([...pair, ...frontier])) {
    const point = points.find(p => p.model === model)!;
    // A near tie can hide a whole mark. Label only the visible selection
    // there so another agent's symbol never carries this model's name.
    if (points.some(p => p !== point && Math.hypot(p.x - point.x, p.y - point.y) < 11
      && (!pair.includes(model) || p.model === pair[0]))) continue;
    const length = model.shortLabel.length * 7.3;
    const [dx, dy] = model.labelOffset;
    const right = point.x + 13, left = point.x - length - 13;
    let chosen = false;
    for (const shift of [dy, -10, 4, 16]) {
      const y = point.y + shift;
      if (y < 12) continue;
      for (const x of dx < 0 ? [left, right] : [right, left]) {
        const end = x + length;
        if (x < 34 || end > width - 2) continue;
        if (labels.some(l => Math.abs(l.y - y) < 16 && l.x < end + 4 && l.end > x - 4)) continue;
        if (points.some(p => p.x > x - 12 && p.x < end + 12 && p.y > y - 21 && p.y < y + 15)) continue;
        // Don't put another point closer to the label than the one it names.
        const edge = x === left ? end : x;
        const distance = Math.hypot(point.x - edge, point.y - y + 4);
        if (points.some(p => Math.hypot(p.x - edge, p.y - y + 4) < distance - 1)) continue;
        labels.push({ x, y, end, model });
        chosen = true;
        break;
      }
      if (chosen) break;
    }
  }
  return labels;
}

interface ModelCostChartProps {
  models: CodingModelRecord[];
  pair: ModelPair;
  metric: ComparisonCostMetric;
  frontier: CodingModelRecord[];
  onMetric: (value: ComparisonCostMetric) => void;
  onSelect: (model: CodingModelRecord) => void;
}

function ChartMarkers({ points, pair, metric, onSelect, width }: Pick<ModelCostChartProps, "pair" | "metric" | "onSelect"> & {
  points: ChartPoint[];
  width: number;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [hover, setHover] = useState(-1);
  const [focused, setFocused] = useState(-1);
  const [open, setOpen] = useState(-1);
  const targets = chartTargets(points);
  const active = targets[hover];
  const cost = (model: CodingModelRecord) => axes[metric].format(metricCostUsd(model, metric)) + (metric === "benchmark" && !hasTrialPrices(model) ? "*" : "");
  const details = ({ model }: ChartPoint) => (
    <><strong>{harnessText(model.name)}</strong><span>{formatPct(model.terminalBenchPct)} · {cost(model)}</span></>
  );

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const buttons = event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>(".vt-chart-point");
    let target: number;
    switch (event.key) {
      case "ArrowUp": case "ArrowLeft": target = (index - 1 + buttons.length) % buttons.length; break;
      case "ArrowDown": case "ArrowRight": target = (index + 1) % buttons.length; break;
      case "Home": target = 0; break;
      case "End": target = buttons.length - 1; break;
      case "Escape": setHover(-1); return;
      default: return;
    }
    event.preventDefault();
    buttons[target]?.focus();
  }

  return (
    <>
      {targets.map(({ x, y, points: nearby }, index) => {
        const { model } = nearby[0]!;
        const multiple = nearby.length > 1;
        const label = multiple ? "Choose from " + nearby.map(p => p.model.name).join(", ") :
          `${model.name}, ${formatPct(model.terminalBenchPct)} pass rate, ${cost(model)} ${metric === "benchmark" ? "per attempt" : "per warm turn"}`;
        const selected = nearby.some(p => p.model === pair[0]);
        return (
          <button key={model.slug} type="button" className="vt-chart-point"
            style={{ left: x, top: y, width: TARGET_SIZE, height: TARGET_SIZE }}
            aria-label={label} aria-pressed={multiple ? undefined : selected}
            aria-haspopup={multiple ? "dialog" : undefined} aria-expanded={multiple ? open === index : undefined}
            tabIndex={(focused === -1 ? selected : focused === index) ? 0 : -1}
            onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(-1)}
            onFocus={() => { setFocused(index); setHover(index); }}
            onBlur={() => { setFocused(-1); setHover(-1); }}
            onKeyDown={event => move(event, index)}
            onClick={event => {
              if (!multiple) {
                onSelect(model);
                return;
              }
              trigger.current = event.currentTarget;
              setOpen(open === index ? -1 : index);
            }}>
            {nearby.map(p => (
              <span className="vt-dot" key={p.model.slug}
                data-column={pair.includes(p.model) ? pair.indexOf(p.model) : undefined}
                style={{ left: p.x - x + TARGET_SIZE / 2, top: p.y - y + TARGET_SIZE / 2 }}>
                <ModelMark harnessId={p.model.harnessId} />
              </span>
            ))}
          </button>
        );
      })}
      {active && open === -1 && (
        <div aria-hidden="true" className="vt-point-tip"
          style={{ left: Math.max(119, Math.min(active.x, width - 119)), top: active.y + (active.y < 115 ? 26 : -56) }}>
          {active.points.map(({ model }) => (
            <div key={model.slug}>
              <strong>{model.shortLabel}</strong>
              <span>{formatPct(model.terminalBenchPct)} · {cost(model)}</span>
            </div>
          ))}
        </div>
      )}
      <AnchoredPopover triggerRef={trigger} className="ui-popover vt-nearby"
        isOpen={open !== -1} onOpenChange={() => setOpen(-1)}>
        <div role="dialog" aria-label="Choose the first model"
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setOpen(-1);
          }}>
          <strong>Choose the first model</strong>
          {targets[open]?.points.map((p, index) => (
            <button key={p.model.slug} type="button" autoFocus={index === 0}
              aria-pressed={p.model === pair[0]} onClick={() => {
                setOpen(-1);
                trigger.current?.focus({ preventScroll: true });
                setHover(-1);
                onSelect(p.model);
              }}>
              <ModelMark harnessId={p.model.harnessId} />{details(p)}
            </button>
          ))}
        </div>
      </AnchoredPopover>
    </>
  );
}

export function ModelCostChart({ models, pair, metric, frontier, onMetric, onSelect }: ModelCostChartProps) {
  const plot = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(540);
  useLayoutEffect(() => {
    const element = plot.current!;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const axis = axes[metric];
  const compact = width < 440;
  const top = 17, bottom = compact ? 234 : 267;
  const left = 34, right = width - 16;
  const x = (cost: number) => left + (right - left) * Math.log(cost / axis.min) / Math.log(axis.max / axis.min);
  const y = (rate: number) => bottom - (bottom - top) * rate / 75;
  const points = models.map(model => ({ model, x: x(metricCostUsd(model, metric)), y: y(model.terminalBenchPct) }));
  const labels = labelPoints(points, pair, frontier, width);

  return (
    <figure className="vt-chart-card">
      <div className="vt-row">
        <h2>Pass rate vs. cost</h2>
        <SegmentedControl ariaLabel="Chart cost metric" value={metric}
          onChange={value => onMetric(value === "warmTurn" ? "warmTurn" : "benchmark")}
          options={[{ value: "benchmark", label: "Per attempt" }, { value: "warmTurn", label: "Warm turn" }]} />
      </div>
      <div className="vt-plot" ref={plot} role="group" aria-label="Terminal-Bench pass rate by cost. Use arrow keys to explore and Enter to choose the first model.">
        <svg className="vt-chart-svg" width="100%" height={bottom + 30} aria-hidden="true">
          {[0, 15, 30, 45, 60, 75].map(value => (
            <g key={value}>
              <text x={left - 8} y={y(value) + 4} textAnchor="end">{value}%</text>
              <line x1={left} x2={right} y1={y(value)} y2={y(value)} />
            </g>
          ))}
          {(compact ? axis.compactTicks : axis.ticks).map(value => (
            <g key={value}>
              <line x1={x(value)} x2={x(value)} y1={top} y2={bottom} strokeDasharray="2 4" />
              <text x={x(value)} y={bottom + 20} textAnchor="middle">${value}</text>
            </g>
          ))}
          {frontier.length > 1 && <polyline fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 4"
            points={frontier.map(m => `${x(metricCostUsd(m, metric))},${y(m.terminalBenchPct)}`).join(" ")} />}
          {labels.map(label => (
            <text key={label.model.slug} x={label.x} y={label.y} className="vt-point-label"
              fontWeight={pair.includes(label.model) ? 700 : 400}>
              {label.model.shortLabel}
            </text>
          ))}
        </svg>
        <ChartMarkers key={`${width}-${metric}-${models.map(m => m.slug).join(",")}`}
          points={points} pair={pair} metric={metric} width={width} onSelect={onSelect} />
      </div>
      <div className="vt-x-axis">{axis.label} (log scale)</div>
      <figcaption>
        {frontier.length > 1
          ? <><span className="vt-dash" /> The frontier connects the highest pass rates at each budget.</>
          : frontier.length === 1
            ? "One run is on the frontier at this scale."
            : "No run has all trial prices visible."}
        {metric === "benchmark" && " Only runs with all trial prices qualify. An asterisk marks missing trial prices."}
        {" "}Select a point to replace <a className="sl-link" href="#compare-models">{harnessText(pair[0].name)}</a>.
        {" "}Overlapping points open a list.
        {metric === "warmTurn" && " A warm turn uses 100k input tokens (90% cached) and 1k output tokens."}
      </figcaption>
    </figure>
  );
}
