// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { NerdGlyph } from "@vaportown/ui";
import { guideMarks, markSource, productMark } from "../data/compare-marks";

function Mark({ name }: { name: string }) {
  return (
    <span className="compare-mark">
      <img src={markSource(name)} alt="" width={24} height={24} loading="lazy" />
    </span>
  );
}

export function GuideMarks({ slug }: { slug: string }) {
  return (
    <span className="compare-marks" aria-hidden="true">
      {guideMarks[slug]?.map(name => <Mark key={name} name={name} />)}
    </span>
  );
}

export function toolMark(name: string, href: string) {
  const mark = productMark(name);
  if (mark) return <Mark name={mark} />;
  return href.startsWith("/") ? null : <NerdGlyph name="external" size="sm" />;
}
