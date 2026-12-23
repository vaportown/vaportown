// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { NewsTopic } from "@vaportown/contracts";
import { newsPublicationDates } from "@vaportown/domain";
import { newsTime } from "../lib/news-time";

const Stamp = ({ value }: { value: string }) => <time dateTime={value}>{newsTime(value)}</time>;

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
