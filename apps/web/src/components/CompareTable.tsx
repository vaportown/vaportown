// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ComparisonTable } from "../data/compare-groups";

export function CompareTable({ columns, rows, title }: ComparisonTable) {
  return (
    <div className="doc-table-wrap">
      <table className="doc-table cmp-table" aria-label={title}>
        <thead>
          <tr>
            <th scope="col">Tool</th>
            {columns.map((column) => (
              <th key={column} scope="col">{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, href, ...cells]) => (
            <tr key={name}>
              <td data-label="Tool">
                <a className="sl-link" href={href} {...(href.startsWith("/") ? {} : { target: "_blank", rel: "noreferrer" })}>
                  <strong>{name}</strong>
                </a>
              </td>
              {cells.map((cell, index) => (
                <td key={columns[index]} data-label={columns[index]}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
