// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import type { VocabTerm } from "@vaportown/contracts";
import { SegmentedControl } from "@vaportown/ui";
import { examples } from "./examples-index";
import { variations } from "./variations";

type SurfaceMode = "paper" | "dark";
type ViewportMode = "full" | "tablet" | "phone";

interface VocabSpecimenLabProps {
  readonly term: VocabTerm;
  readonly initialBroken?: boolean;
  readonly compact?: boolean;
}

export function VocabSpecimenLab({
  term,
  initialBroken = false,
  compact = false,
}: VocabSpecimenLabProps) {
  const [broken, setBroken] = useState(initialBroken);
  const [viewport, setViewport] = useState<ViewportMode>("full");
  const [surface, setSurface] = useState<SurfaceMode>("paper");
  const [showAnatomy, setShowAnatomy] = useState(false);

  const Example = examples[term.slug];
  if (!Example) throw new Error(`Missing example for ${term.slug}`);
  const defect = term.pillar === "defects";

  return (
    <div className="vv-workbench" data-specimen-state={broken ? "broken" : "fixed"}>
      {!compact ? (
        <div className="vv-workbench-bar t-paper">
          <div className="vv-workbench-group">
            <span className="vv-workbench-label">State</span>
            <SegmentedControl
              size="sm"
              ariaLabel="Specimen state"
              value={broken ? "broken" : "fixed"}
              onChange={(v) => setBroken(v === "broken")}
              options={[
                { value: "fixed", label: defect ? "Fixed" : "Example" },
                { value: "broken", label: defect ? "Broken" : "Variation" },
              ]}
            />
          </div>

          <div className="vv-workbench-group">
            <span className="vv-workbench-label">Max width</span>
            <SegmentedControl
              size="sm"
              ariaLabel="Maximum example width"
              value={viewport}
              onChange={(v) => setViewport(v as ViewportMode)}
              options={[
                { value: "full", label: "Full" },
                { value: "tablet", label: "640px" },
                { value: "phone", label: "360px" },
              ]}
            />
          </div>

          <div className="vv-workbench-group">
            <span className="vv-workbench-label">Surface</span>
            <SegmentedControl
              size="sm"
              ariaLabel="Surface theme"
              value={surface}
              onChange={(v) => setSurface(v as SurfaceMode)}
              options={[
                { value: "paper", label: "Paper" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </div>

          <button
            type="button" className="vv-filter-btn" aria-pressed={showAnatomy}
            onClick={() => setShowAnatomy(!showAnatomy)}
          >
            Parts ({term.anatomy.length})
          </button>
        </div>
      ) : null}

      <div className="vv-stage-wrap" data-surface={surface}>
        <div
          className={`vv-stage ${surface === "dark" ? "t-dark" : "t-paper"}`}
          data-surface={surface}
          data-viewport={viewport}
        >
          {!compact && <div role="status" className="vv-variation">{broken ? variations[term.slug] : null}</div>}
          <div className="ve-example" data-example={term.slug}>
            <Example key={broken ? "broken" : "fixed"} broken={broken} compact={compact} />
          </div>
        </div>
        {!compact && showAnatomy && (
          <div className="vv-anatomy-strip">
            {term.anatomy.map((part) => (
              <span key={part.id} className="vv-anatomy-chip">
                <strong>{part.label}.</strong> {part.role}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
