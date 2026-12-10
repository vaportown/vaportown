// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, useRef, useState, type ReactNode } from "react";
import { AnchoredPopover } from "./primitives.js";

export type PopoverPlacement = "top" | "bottom" | "right" | "left";

export interface PopoverProps {
  readonly placement?: PopoverPlacement | undefined;
  readonly children: ReactNode;
  readonly triggerLabel: string;
  readonly defaultOpen?: boolean | undefined;
  readonly className?: string | undefined;
  readonly triggerClassName?: string | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly ariaLabel: string;
  readonly open?: boolean | undefined;
}

export function Popover({
  triggerLabel,
  open,
  defaultOpen = false,
  onOpenChange,
  placement = "bottom",
  ariaLabel,
  children,
  className,
  triggerClassName,
}: PopoverProps) {
  const isControlled = open !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(defaultOpen);
  const isOpen = isControlled ? open : uncontrolledOpen;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogId = useId();

  function handleOpenChange(next: boolean) {
    if (!isControlled) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={
          triggerClassName
            ? `ui-prim-popover-trigger ${triggerClassName}`
            : "ui-prim-popover-trigger"
        }
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? dialogId : undefined}
        onClick={() => handleOpenChange(!isOpen)}
      >
        <span>{triggerLabel}</span>
      </button>

      <AnchoredPopover
        isOpen={isOpen}
        onOpenChange={handleOpenChange}
        triggerRef={triggerRef}
        offset={8}
        className={
          className
            ? `ui-prim-popover ui-prim-popover--${placement} ${className}`
            : `ui-prim-popover ui-prim-popover--${placement}`
        }
      >
        <div
          id={dialogId}
          role="dialog"
          aria-label={ariaLabel}
          data-placement={placement}
          className="ui-prim-popover-dialog"
        >
          {children}
        </div>
      </AnchoredPopover>
    </>
  );
}
