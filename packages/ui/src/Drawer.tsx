// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, type ReactNode } from "react";
import { NerdGlyph } from "./NerdGlyph.js";
import { ModalSheet } from "./primitives.js";

export type DrawerSide = "left" | "right";

export interface DrawerProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly side?: DrawerSide | undefined;
  readonly title: string;
  readonly children: ReactNode;
  readonly className?: string | undefined;
}

export function Drawer({
  isOpen,
  onOpenChange,
  side = "right",
  title,
  children,
  className,
}: DrawerProps) {
  const titleId = useId();

  return (
    <ModalSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      overlayClassName={`ui-prim-overlay ui-prim-drawer-overlay ui-prim-drawer-overlay--${side}`}
      modalClassName={
        className
          ? `ui-prim-drawer ui-prim-drawer--${side} ${className}`
          : `ui-prim-drawer ui-prim-drawer--${side}`
      }
      dialogClassName="ui-prim-drawer-dialog"
      ariaLabelledBy={titleId}
    >
      <div className="ui-prim-drawer-head">
        <h2 id={titleId} className="ui-prim-drawer-title">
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
      <div className="ui-prim-drawer-body">{children}</div>
    </ModalSheet>
  );
}
