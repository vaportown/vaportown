// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, useState, type ReactNode } from "react";
import type { VocabTerm } from "@vaportown/contracts";
import { SegmentedControl, useAppearance } from "@vaportown/ui";
import { examples } from "./examples-index";
import { variations } from "./variations";

type SurfaceMode = "paper" | "dark";
type ViewportMode = "full" | "tablet" | "phone";

interface VocabSpecimenLabProps {
  readonly term: VocabTerm;
  readonly initialBroken?: boolean;
  readonly comparisonTitle?: ReactNode;
}

export function VocabSpecimenLab({
  term,
  initialBroken = false,
  comparisonTitle,
}: VocabSpecimenLabProps) {
  const compact = !!comparisonTitle;
  const { resolvedMode } = useAppearance();
  const [broken, setBroken] = useState(initialBroken);
  const [viewport, setViewport] = useState<ViewportMode>("full");
  const [chosenSurface, setSurface] = useState<SurfaceMode>();
  const surface = chosenSurface ?? (resolvedMode === "dark" ? "dark" : "paper");
  const [showAnatomy, setShowAnatomy] = useState(false);
  const [run, setRun] = useState(0);
  const partsId = useId();

  const Example = examples[term.slug];
  if (!Example) throw new Error(`Missing example for ${term.slug}`);
  const defect = term.pillar === "defects";

  return (
    <div className="vv-workbench" data-specimen-state={broken ? "broken" : "fixed"}>
      <div className="vv-workbench-bar t-paper">
        {compact ? comparisonTitle : (
          <>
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

            <div className="vv-workbench-group vv-width-group">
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
              type="button" className="btn btn-compact" aria-expanded={showAnatomy} aria-controls={partsId}
              onClick={() => setShowAnatomy(!showAnatomy)}
            >
              Parts ({term.anatomy.length})
            </button>
          </>
        )}
        <button type="button" className="btn btn-compact" onClick={() => setRun((value) => value + 1)}
          aria-label={compact ? `Reset ${term.term} example` : "Reset example"}>
          {compact ? "Reset" : "Reset example"}
        </button>
      </div>

      <div className="vv-stage-wrap" data-surface={surface}>
        <div
          className={`vv-stage ${surface === "dark" ? "t-dark" : "t-paper"}`}
          data-surface={surface}
          data-viewport={viewport}
        >
          {!compact && <div role="status" className="vv-variation">{broken ? variations[term.slug] : null}</div>}
          <div className="ve-example" data-example={term.slug}>
            <Example key={`${run}-${broken}`} broken={broken} compact={compact} />
          </div>
        </div>
        {!compact && (
          <div id={partsId} className="vv-anatomy-strip" hidden={!showAnatomy}>
            {term.anatomy.map((part) => (
              <span key={part.id} className="vv-anatomy-chip" data-type="reading">
                <strong data-type="ui">{part.label}.</strong> {part.role}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
