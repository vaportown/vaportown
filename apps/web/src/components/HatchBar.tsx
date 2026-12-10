// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Guides } from "./Guides";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph";

export interface HatchBarProps {
  readonly rightGlyph?: NerdGlyphName;
  readonly theme?: "t-light" | "t-paper" | "t-dark" | "t-black";
  readonly leftGlyphs?: readonly [NerdGlyphName, NerdGlyphName];
  readonly label?: string;
}

export function HatchBar({
  theme = "t-light",
  label = "VAPOR // VERIFIED SUBSCRIPTION ROUTER",
  leftGlyphs = ["sync", "rust"],
  rightGlyph = "verified",
}: HatchBarProps) {
  return (
    <section className={`panel ${theme} hatch-panel`} aria-label={label}>
      <Guides />
      <div className="panel-inner hatch-row">
        <div className="ico-ring-group" aria-hidden="true">
          <span className="ico-ring">
            <NerdGlyph name={leftGlyphs[0]} />
          </span>
          <span className="ico-ring">
            <NerdGlyph name={leftGlyphs[1]} />
          </span>
        </div>
        <div className="hatch" />
        <span className="idx">
          <span className="idx-num">{label}</span>
        </span>
        <div className="ico-ring-group" aria-hidden="true">
          <span className="ico-ring">
            <NerdGlyph name={rightGlyph} />
          </span>
        </div>
      </div>
    </section>
  );
}
