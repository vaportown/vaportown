// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { NewsTopic } from "@vaportown/contracts";
import { newsPublicationDates } from "@vaportown/domain";

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function Stamp({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {day.format(new Date(value))}{value.length > 10 ? " at " + value.slice(11, 16) + " UTC" : ""}
    </time>
  );
}

export function NewsByline({ topic }: { topic: NewsTopic }) {
  const { published, modified } = newsPublicationDates(topic);
  return (
    <>
      <span>By <a href="/news#reporting" rel="author">Vapor News</a></span>{" "}
      <span>Published <Stamp value={published} /></span>
      {published !== modified && <> <span>Updated <Stamp value={modified} /></span></>}
    </>
  );
}
