// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** "Dec 17, 2026", with the time of day when the story has one. */
export const newsTime = (value: string): string =>
  day.format(new Date(value)) + (value.length > 10 ? ` at ${value.slice(11, 16)} UTC` : "");
