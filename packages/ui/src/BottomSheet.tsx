// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, type ReactNode } from "react";
import { NerdGlyph } from "./NerdGlyph.js";
import { ModalSheet } from "./primitives.js";

export type BottomSheetDetent = "compact" | "tall";

export interface BottomSheetProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly detent?: BottomSheetDetent | undefined;
  readonly children: ReactNode;
  readonly className?: string | undefined;
}

export function BottomSheet({
  isOpen,
  onOpenChange,
  title,
  detent = "compact",
  children,
  className,
}: BottomSheetProps) {
  const titleId = useId();

  return (
    <ModalSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      overlayClassName="ui-prim-overlay ui-prim-sheet-overlay"
      modalClassName={
        className
          ? `ui-prim-sheet ui-prim-sheet--${detent} ${className}`
          : `ui-prim-sheet ui-prim-sheet--${detent}`
      }
      dialogClassName="ui-prim-sheet-dialog"
      ariaLabelledBy={titleId}
    >
      <div className="ui-prim-sheet-handle-wrap" aria-hidden="true">
        <span className="ui-prim-sheet-handle" />
      </div>
      <div className="ui-prim-sheet-head">
        <h2 id={titleId} className="ui-prim-sheet-title">
          {title}
        </h2>
        <button
          type="button"
          className="ui-prim-close-btn"
          aria-label={`Close ${title}`}
          onClick={() => onOpenChange(false)}
        >
          <NerdGlyph name="close" />
        </button>
      </div>
      <div className="ui-prim-sheet-body">{children}</div>
    </ModalSheet>
  );
}
