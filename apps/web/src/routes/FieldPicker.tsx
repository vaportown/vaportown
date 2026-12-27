// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { enhanceSelect } from "@vaportown/ui/search-select";
import { memo, useLayoutEffect, useRef } from "react";

// spec[ref ui.design.site-and-app]
const symbols = {
  Board: "M3 3h14v14H3zM3 8h14M8 8v9",
  File: "M5 2h6l4 4v12H5zM11 2v5h4",
  Topic: "M8 3 5 17m10-14-3 14M3 7h14M2 13h14",
  Kind: "M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z",
  Decisions: "M10 3l7 7-7 7-7-7z",
  Notes: "M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0",
};
type FilterName = "Board" | "File" | "Topic" | "Kind";
export type Choice = { value: string; label: string; detail: string };

function labelFor(name: FilterName, text: string, doc: Document) {
  const row = doc.createElement("span");
  row.className = "hf-choice";
  row.title = text;
  const symbol = name === "Kind" && (text === "Decisions" || text === "Notes") ? text : name;
  if (symbol === "Decisions") row.classList.add("hf-decision");
  const icon = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 20 20");
  icon.setAttribute("aria-hidden", "true");
  const path = doc.createElementNS(icon.namespaceURI, "path");
  path.setAttribute("d", symbols[symbol]);
  icon.append(path);
  const label = doc.createElement("span");
  const slash = name === "File" ? text.lastIndexOf("/") : -1;
  label.textContent = text.slice(slash + 1);
  if (slash >= 0) {
    const directory = doc.createElement("span");
    directory.className = "hf-directory";
    // Keep the name and its nearest directory in view, even in a phone sheet.
    // The search index, accessible name, and tooltip retain the entire path.
    const parts = Array.from(text.slice(0, slash + 1));
    directory.textContent = parts.length <= 56 ? parts.join("")
      : parts.slice(0, 15).join("") + "…" + parts.slice(-34).join("");
    label.append(directory);
  }
  row.append(icon, label);
  if (name !== "Board" && text === `All ${name.toLowerCase()}s`) {
    const short = doc.createElement("span");
    short.className = "hf-short";
    short.textContent = name;
    row.append(short);
  }
  return row;
}

// The shared picker owns the trigger and popup. The same binding runs in React
// and in the Preact demo. Keep the option DOM stable while the reader searches.
export const FieldPicker = memo(function FieldPicker({ name, value, options, change, disabled }: {
  name: FilterName; value: string; options: readonly Choice[]; change: (value: string) => void; disabled: boolean;
}) {
  const source = useRef<HTMLSelectElement>(null);
  const picker = useRef<ReturnType<typeof enhanceSelect> | null>(null);
  useLayoutEffect(() => {
    const binding = enhanceSelect(source.current!, (text, doc) => labelFor(name, text, doc));
    picker.current = binding;
    return () => { picker.current = null; binding.destroy(); };
  }, [name]);
  useLayoutEffect(() => {
    // A controlled reset doesn't fire change. Also close the portaled list
    // synchronously when the owning board is concealed between sign-ins.
    source.current!.value = value;
    picker.current?.sync();
  }, [value, options, disabled]);
  const missing = value && !options.some(option => option.value === value);
  return <span className="hf-picker" data-selected={value ? "" : undefined}>
    <select ref={source} value={value} disabled={disabled} aria-label={name}
      data-search-placeholder={`Find a ${name.toLowerCase()}…`} onChange={event => change(event.target.value)}>
      <option value="">All {name.toLowerCase()}s</option>
      {options.map(option => <option key={option.value} value={option.value} label={option.label} data-description={option.detail}>
        {option.label}
      </option>)}
      {missing && <option value={value} label={`${value} (missing)`}>{value} (missing)</option>}
    </select>
  </span>;
});
