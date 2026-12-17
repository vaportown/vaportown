// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { FORGE_ACCESS, FORGE_COLUMNS, FORGE_COVERAGE } from "../data/forges";

// Keep the variable names in code within a sentence or a sign-in label.
function withSettings(value: string) {
  return value.split(/(\b[a-zA-Z0-9]+(?:_[a-zA-Z0-9]+)+\b)/).map((part, index) =>
    index % 2 ? <code key={index}>{part}</code> : part);
}

export function ForgeTable() {
  return (
    <>
      <p className="ps-note">{FORGE_ACCESS}</p>
      <div className="doc-table-wrap" style={{ marginBottom: 24 }}>
        <table className="doc-table cmp-table" aria-label="Tracking and landing by forge">
          <thead>
            <tr>
              {FORGE_COLUMNS.map(([key, title]) => <th key={key} scope="col">{title}</th>)}
            </tr>
          </thead>
          <tbody>
            {FORGE_COVERAGE.map((row) => (
              <tr key={row.forge}>
                {FORGE_COLUMNS.map(([key, title]) => (
                  <td key={key} data-label={title} data-type={key === "forge" || key === "auth" ? "ui" : "reading"}>
                    {key === "forge" ? <strong>{row[key]}</strong> : withSettings(row[key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
