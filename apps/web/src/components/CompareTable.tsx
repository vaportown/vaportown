// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "./HarnessText";
import type { ReactNode } from "react";
import type { ComparisonTable } from "../data/compare-groups";

export function CompareTable({ columns, rows, title, mark }: ComparisonTable & {
  mark?: (name: string, href: string) => ReactNode;
}) {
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
              <th scope="row">
                <a className="sl-link" href={href} {...(href.startsWith("/") ? {} : { target: "_blank", rel: "noreferrer" })}>
                  {mark?.(name, href)}
                  <strong>{mark ? name : harnessText(name)}</strong>
                </a>
              </th>
              {cells.map((cell, index) => (
                <td key={columns[index]} data-label={columns[index]} data-type="reading">
                  {harnessText(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
