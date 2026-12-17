// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "./HarnessText";
import type { DocTable } from "@vaportown/contracts";
import type { ReactNode } from "react";
import { classifyProseColumns } from "../lib/table-columns";
import { CodeBlock } from "./CodeBlock";
import { guideLabel } from "./InlineCode";

// spec[impl ui.design.site-and-app]
// Give every row the same column roles, including when stacked on a phone.
// A known schema can name the reading columns. Free-form guides use the
// Markdown table classifier. Command columns always render the literal input.
export function GuideTable({ table, render, reading }: {
  table: DocTable;
  render: (text: string) => ReactNode;
  reading?: readonly number[];
}) {
  const prose = reading
    ? table.headers.map((_, index) => reading.includes(index))
    : classifyProseColumns(table.rows.map(row => row.map(guideLabel)), { headers: table.headers });
  return (
    <div className="doc-table-wrap">
      <table className="doc-table cmp-table">
        <thead>
          <tr>
            {table.headers.map(header => <th key={header} scope="col">{harnessText(header)}</th>)}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rIdx) => (
            <tr key={rIdx}>
              {row.map((cell, i) => (
                <td key={i} data-label={table.headers[i]}
                    className={prose[i] && table.commandColumn !== i ? "is-prose" : undefined}>
                  {table.commandColumn === i ? <CodeBlock code={cell} lang="bash" /> : render(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
