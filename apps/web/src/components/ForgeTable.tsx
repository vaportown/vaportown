// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { FORGE_ACCESS, FORGE_COLUMNS, FORGE_COVERAGE } from "../data/forges";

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
                  <td key={key} data-label={title}>
                    {key === "forge" ? <strong>{row[key]}</strong> : row[key]}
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
