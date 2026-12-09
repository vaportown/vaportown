// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { NerdGlyph } from "./NerdGlyph.js";

export type StepperOrientation = "horizontal" | "vertical";
export type StepperStepState = "completed" | "current" | "upcoming";

export interface StepperStep {
  readonly id?: string | undefined;
  readonly label: string;
  readonly description?: string | undefined;
  readonly disabled?: boolean | undefined;
}

export interface StepperProps {
  readonly steps: readonly StepperStep[];
  readonly currentIndex: number;
  readonly orientation?: StepperOrientation | undefined;
  readonly onStepSelect?: ((index: number, step: StepperStep) => void) | undefined;
  readonly ariaLabel?: string | undefined;
  readonly className?: string | undefined;
}

export function getStepperStepState(
  index: number,
  currentIndex: number,
): StepperStepState {
  if (index < currentIndex) return "completed";
  if (index === currentIndex) return "current";
  return "upcoming";
}

export function Stepper({
  steps,
  currentIndex,
  orientation = "horizontal",
  onStepSelect,
  ariaLabel = "Progress steps",
  className,
}: StepperProps) {
  return (
    <ol
      aria-label={ariaLabel}
      data-orientation={orientation}
      className={
        className
          ? `ui-prim-stepper ui-prim-stepper--${orientation} ${className}`
          : `ui-prim-stepper ui-prim-stepper--${orientation}`
      }
    >
      {steps.map((step, idx) => {
        const state = getStepperStepState(idx, currentIndex);
        const key = step.id ?? `${idx}-${step.label}`;
        const interactive = onStepSelect !== undefined && !step.disabled;

        const content = (
          <>
            <span className="ui-prim-stepper-marker" aria-hidden="true">
              {state === "completed" ? (
                <NerdGlyph name="check" size="sm" />
              ) : (
                <span className="ui-prim-stepper-num">{idx + 1}</span>
              )}
            </span>
            <span className="ui-prim-stepper-copy">
              <span className="ui-prim-stepper-label">
                {step.label}
                <span className="ui-prim-sr-only"> ({state})</span>
              </span>
              {step.description && (
                <span className="ui-prim-stepper-desc">{step.description}</span>
              )}
            </span>
          </>
        );

        return (
          <li
            key={key}
            className="ui-prim-stepper-item"
            data-state={state}
            aria-current={
              !interactive && state === "current" ? "step" : undefined
            }
          >
            {interactive ? (
              <button
                type="button"
                className="ui-prim-stepper-trigger"
                aria-current={state === "current" ? "step" : undefined}
                onClick={() => onStepSelect(idx, step)}
              >
                {content}
              </button>
            ) : (
              <div className="ui-prim-stepper-static">{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
