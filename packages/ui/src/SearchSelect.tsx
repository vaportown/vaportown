// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useLayoutEffect, useRef, type SelectHTMLAttributes } from "react";
import { enhanceSelect, type SelectLabel } from "./search-select.js";
import "@vaportown/ui/search-select.css";

type SearchSelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "multiple" | "size"> & {
  /** Decorate a visible label while the native option and search key stay strings. */
  readonly renderLabel?: SelectLabel;
};

export function SearchSelect({ renderLabel, ...props }: SearchSelectProps) {
  const select = useRef<HTMLSelectElement>(null);
  const control = useRef<ReturnType<typeof enhanceSelect> | null>(null);

  useLayoutEffect(() => {
    if (!select.current) return;
    const enhanced = enhanceSelect(select.current, renderLabel);
    control.current = enhanced;
    return () => {
      enhanced.destroy();
      control.current = null;
    };
  }, [renderLabel]);

  // React writes the selected value as a DOM property, which does not notify mutation observers.
  useLayoutEffect(() => { control.current?.sync(); }, [props.value]);

  return <span className="ui-select-slot"><select {...props} ref={select} /></span>;
}
