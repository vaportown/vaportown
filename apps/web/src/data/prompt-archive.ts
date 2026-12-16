// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import archive from "./prompts.json";

export { archive };
export type Excerpt = typeof archive.excerpts[number];

const firstDay = "2026-12-04";
const dateFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
});

// Dates and times in the source use the buildlog's UTC−4 calendar.
// Keep days without a published excerpt in the index.
export const days = Array.from({ length: 10 }, (_, i) => {
  const date = new Date(firstDay + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + i);
  const iso = date.toISOString().slice(0, 10);
  return {
    iso,
    title: dateFormat.format(date),
    short: "Dec " + date.getUTCDate(),
    excerpts: archive.excerpts.filter(p => p.timestamp.startsWith(iso)),
  };
});

export const period = "December 4–13, 2026";
export const note = "Abridged, with the original spelling. Links go to related commits. Times follow the buildlog (UTC−4).";
export const clock = (p: Excerpt) => p.timestamp.slice(11, 16);
export const byline = (p: Excerpt) => (p.conversation ? "Conversation in " : "To ") + p.client;
export const buildlogDay = (iso: string) => "/buildlog#day-" + iso;

export function selectDays(search: string) {
  const query = search.trim().toLowerCase();
  if (!query) return days;
  return days.map(day => ({
    ...day,
    excerpts: day.excerpts.filter(p =>
      [p.quote, p.change, byline(p), day.title, day.short, day.iso, clock(p)]
        .some(text => text.toLowerCase().includes(query)),
    ),
  })).filter(day => day.excerpts.length);
}
