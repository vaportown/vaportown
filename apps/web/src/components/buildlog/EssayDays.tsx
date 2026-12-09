// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { BuildlogDataset } from "@vaportown/contracts";
import type { BuildlogDayProfile } from "@vaportown/domain";
import { PROVIDERS, dollars, duration, localDate, number, utcLabel } from "./essay";

const PROVIDER_ORDER = ["antigravity", "codex", "claude"] as const;

export function dayLabel(date: string): string {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/** Four days side by side: what shipped, how the operator prompted, and how long agents ran. */
export function EssayDays({ dataset, days, offset, pricing }: {
  dataset: BuildlogDataset; days: readonly BuildlogDayProfile[]; offset: number;
  pricing: { readonly pricedCalls: number; readonly calls: number };
}) {
  if (days.length < 2) return null;
  const max = {
    commits: Math.max(1, ...days.map(d => d.commits)),
    turn: Math.max(1, ...days.map(d => d.medianTurnMinutes ?? 0)),
    fuel: Math.max(1, ...days.map(d => d.fuel)),
    words: Math.max(1, ...days.map(d => d.medianWords ?? 0)),
  };
  const themes = (date: string) => dataset.chapters
    .filter(chapter => localDate(chapter.windowStartMs, offset) === date)
    .map(chapter => chapter.title);
  return <figure className="be-days" aria-labelledby="days-title">
    <div className="be-days-scroll">
      <table>
        <caption id="days-title" className="be-visually-hidden">Each captured day: waves, commits, prompts, prompt length, turn length, fuel and sources</caption>
        <thead><tr>
          <th scope="col">Day</th><th scope="col">What shipped</th><th scope="col">Commits</th>
          <th scope="col">Median prompt</th><th scope="col">Median agent turn</th><th scope="col">API value</th><th scope="col">Prompts by source</th>
        </tr></thead>
        <tbody>{days.map(day => {
          const shipped = themes(day.date);
          return <tr key={day.date} data-day={day.date}>
            <th scope="row"><strong>{dayLabel(day.date)}</strong><small>{day.repos} repos · {number(day.changedLines)} lines</small></th>
            <td className="be-days-themes">{shipped.length ? <ul>{shipped.map(title => <li key={title}>{title}</li>)}</ul> : <span className="be-days-quiet">Continues the previous day’s waves</span>}</td>
            <td><Bar value={day.commits} max={max.commits} label={number(day.commits)} /></td>
            <td><Bar value={day.medianWords} max={max.words} label={day.medianWords === null ? "—" : `${number(day.medianWords)} words`} sub={day.p90Words === null ? undefined : `p90 ${number(day.p90Words)}`} /></td>
            <td><Bar value={day.medianTurnMinutes} max={max.turn} label={duration(day.medianTurnMinutes)} tone="turn" /></td>
            <td><Bar value={day.fuel} max={max.fuel} label={dollars(day.fuel)} sub={`${number(day.fuel)} fuel`} tone="fuel" /></td>
            <td><Mix providers={day.providers} total={day.prompts} /></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <figcaption>Days are local calendar days ({utcLabel(offset)}); the capture ends partway through the last day. Waves are listed on the day they began. A turn runs from a human prompt to the agent’s last recorded event before the next prompt, including tool runs and waits. API value prices the {pricing.calls ? (100 * pricing.pricedCalls / pricing.calls).toFixed(1) : "0"}% of model calls with known list prices (100 fuel = $1): what those tokens would cost on metered APIs, not what the subscriptions cost.</figcaption>
  </figure>;
}

function Bar({ value, max, label, sub, tone }: { value: number | null; max: number; label: string; sub?: string | undefined; tone?: "turn" | "fuel" }) {
  return <div className="be-days-bar" data-tone={tone}>
    <span className="be-days-value">{label}{sub && <small>{sub}</small>}</span>
    <span className="be-days-track" aria-hidden="true">{value !== null && <span style={{ width: `${Math.max(2, 100 * value / max)}%` }} />}</span>
  </div>;
}

function Mix({ providers, total }: { providers: Readonly<Record<(typeof PROVIDER_ORDER)[number], number>>; total: number }) {
  if (!total) return <span className="be-days-quiet">—</span>;
  return <div className="be-days-mix">
    <span className="be-days-stack" aria-hidden="true">{PROVIDER_ORDER.map(p => providers[p] ? <span key={p} style={{ flexGrow: providers[p], background: PROVIDERS[p].color }} /> : null)}</span>
    <small>{PROVIDER_ORDER.filter(p => providers[p]).map(p => `${PROVIDERS[p].label} ${providers[p]}`).join(" · ")}</small>
  </div>;
}
