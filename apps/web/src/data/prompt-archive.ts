// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import archive from "./prompts.json";

export { archive };
export type Excerpt = typeof archive.excerpts[number];
export const study = archive.study;
export const totalPrompts = study.days.reduce((sum, day) => sum + day.prompts, 0);
export const totalWords = study.days.reduce((sum, day) => sum + day.words, 0);

const dateFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
});

export const dayTitle = (iso: string) => dateFormat.format(new Date(iso + "T00:00:00Z"));

export const days = study.days.map(day => ({
  ...day,
  iso: day.date,
  title: dayTitle(day.date),
  short: "Dec " + Number(day.date.slice(-2)),
  excerpts: archive.excerpts.filter(p => p.timestamp.startsWith(day.date)),
}));

export const period = "December 4–13, 2026";
export const note = "Excerpts preserve the original spelling. Ellipses mark omissions. Commit links show related changes. All dates and times use UTC−4.";
export const method = "The December 15 prompt study read local Antigravity, Claude Code, and Codex transcripts. It screened out automated messages, probes, repeated turns, and unrelated sessions. We counted prompts from December 4–13 (UTC−4), the buildlog’s first ten days. The excerpts also draw on the original buildlog and prompt archive. Word counts split prompt text on whitespace after removing attachment lists. Pasted text can still count. An opening prompt is the first retained message in a session. The study and the buildlog use different capture and inclusion rules.";
export const clock = (p: Excerpt) => p.timestamp.slice(11, 16);
export const byline = (p: Excerpt) => (p.conversation ? "Conversation in " : "To ") + p.client;
export const buildlogDay = (iso: string) => "/buildlog#day-" + iso;
export const number = new Intl.NumberFormat("en-US").format;
export const share = (part: number, total: number) => (100 * part / total).toFixed(1) + "%";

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
