// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CodeBlock } from "../CodeBlock";
import { NerdGlyph } from "../NerdGlyph";
import {
  THEME_CONTRAST_PRESETS,
  evaluateThemeContrast,
  generateContrastNodeTest,
  type ThemePolarity,
  type TokenPairSpec,
} from "../../lib/theme-contrast";
import type { ToolPageSpec } from "../../data/tools/catalog";

type WcagThresholdId = "aa" | "aa-large" | "aaa";
type ApcaThresholdId = "body" | "large" | "preferred";
type FilterMode = "all" | "failing" | "traps";

const WCAG_THRESHOLDS: Record<WcagThresholdId, { readonly min: number; readonly label: string }> = {
  aa: { min: 4.5, label: "4.5:1 (WCAG 2.1 / 2.2 AA normal text)" },
  "aa-large": { min: 3.0, label: "3.0:1 (WCAG 2.1 / 2.2 AA large text)" },
  aaa: { min: 7.0, label: "7.0:1 (WCAG 2.1 / 2.2 AAA)" },
};

const APCA_THRESHOLDS: Record<ApcaThresholdId, { readonly min: number; readonly label: string }> = {
  large: { min: 45, label: "45 Lc (large or bold UI)" },
  body: { min: 60, label: "60 Lc (content text)" },
  preferred: { min: 75, label: "75 Lc (body copy)" },
};

function formatLc(lc: number): string {
  if (Math.abs(lc) < 0.05) return "0.0 Lc";
  const sign = lc > 0 ? "+" : "-";
  return `${sign}${Math.abs(lc).toFixed(1)} Lc`;
}

export function ThemeContrastCheckerBody({ tool }: { readonly tool: ToolPageSpec }) {
  const defaultPreset = THEME_CONTRAST_PRESETS[0]!;
  const [presetId, setPresetId] = useState<string>(defaultPreset.id);
  const [cssInput, setCssInput] = useState<string>(defaultPreset.css);
  const [snippetInput, setSnippetInput] = useState<string>(defaultPreset.snippet);
  const [activePairs, setActivePairs] = useState<readonly TokenPairSpec[]>(defaultPreset.pairs);
  const [wcagLevel, setWcagLevel] = useState<WcagThresholdId>("aa");
  const [apcaLevel, setApcaLevel] = useState<ApcaThresholdId>("large");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [paletteFilter, setPaletteFilter] = useState<string>("all");
  const [polarityFilter, setPolarityFilter] = useState<"all" | ThemePolarity>("all");

  const minWcag = WCAG_THRESHOLDS[wcagLevel].min;
  const minApca = APCA_THRESHOLDS[apcaLevel].min;

  const audit = useMemo(
    () =>
      evaluateThemeContrast({
        css: cssInput,
        snippet: snippetInput,
        ...(presetId === "custom" ? {} : { pairs: activePairs }),
        minWcag,
        minApca,
      }),
    [cssInput, snippetInput, presetId, activePairs, minWcag, minApca],
  );

  const visibleRows = useMemo(() => {
    return audit.rows.filter((row) => {
      if (paletteFilter !== "all" && row.palette !== paletteFilter) return false;
      if (polarityFilter !== "all" && row.polarity !== polarityFilter) return false;
      if (filterMode === "failing") return !row.passes;
      if (filterMode === "traps") return row.invisibleDeltaTrap;
      return true;
    });
  }, [audit.rows, paletteFilter, polarityFilter, filterMode]);

  const generatedNodeTest = useMemo(() => {
    const distinctPairs = new Map<string, TokenPairSpec>();
    for (const r of audit.rows) {
      const key = `${r.fgToken}::${r.bgToken}`;
      if (!distinctPairs.has(key)) {
        distinctPairs.set(key, {
          label: r.label,
          fg: r.fgToken,
          bg: r.bgToken,
        });
      }
    }
    return generateContrastNodeTest({
      palettes: audit.palettes,
      pairs: [...distinctPairs.values()],
      minWcag,
      minApca,
    });
  }, [audit.palettes, audit.rows, minWcag, minApca]);

  function applyPreset(id: string) {
    const found = THEME_CONTRAST_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(found.id);
    setCssInput(found.css);
    setSnippetInput(found.snippet);
    setActivePairs(found.pairs);
    setPaletteFilter("all");
    setPolarityFilter("all");
    setFilterMode("all");
  }

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{tool.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{tool.title}</h1>
            <p className="section-lead">{tool.lead}</p>
          </div>
          <div className="cta-row" style={{ marginTop: 14 }}>
            <Link to="/tools" className="btn">
              <span>All calculators</span>
            </Link>
            <a href={tool.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/blog/$slug"
              params={{ slug: "dark-mode-contrast-linting" }}
              className="btn"
            >
              <span>Read the engineering essay</span>
            </Link>
            <Link to="/vlint" className="btn">
              <span>vlint visual linter</span>
            </Link>
          </div>

          <div className="vt-tool-grid">
            <div className="vt-card">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                1 · CSS tokens and component snippet
              </div>
              <div
                className="vt-preset-row"
                role="group"
                aria-label="Theme contrast presets"
              >
                {THEME_CONTRAST_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="vt-chip"
                    aria-pressed={presetId === preset.id}
                    onClick={() => applyPreset(preset.id)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="tc-css-input">
                  <span>
                    CSS tokens (<code>:root</code>, <code>[data-palette]</code>,{" "}
                    <code>light-dark()</code>, <code>color-mix()</code>)
                  </span>
                  <span className="vt-field-val">
                    {audit.palettes.length}{" "}
                    {audit.palettes.length === 1 ? "palette" : "palettes"} x 2 modes
                  </span>
                </label>
                <textarea
                  id="tc-css-input"
                  className="vt-textarea"
                  spellCheck={false}
                  value={cssInput}
                  onChange={(e) => {
                    setCssInput(e.target.value);
                  }}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="tc-snippet-input">
                  <span>Component or SVG snippet (hardcoded literal scan)</span>
                  <span className="vt-field-val">
                    {audit.literalFindings.length}{" "}
                    {audit.literalFindings.length === 1 ? "literal" : "literals"}
                  </span>
                </label>
                <textarea
                  id="tc-snippet-input"
                  className="vt-textarea"
                  style={{ minHeight: 130 }}
                  spellCheck={false}
                  value={snippetInput}
                  onChange={(e) => setSnippetInput(e.target.value)}
                />
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="tc-wcag-floor">
                  <span>WCAG 2.1 and 2.2 minimum ratio</span>
                </label>
                <select
                  id="tc-wcag-floor"
                  className="vt-select"
                  value={wcagLevel}
                  onChange={(e) => setWcagLevel(e.target.value as WcagThresholdId)}
                >
                  {Object.entries(WCAG_THRESHOLDS).map(([id, spec]) => (
                    <option key={id} value={id}>
                      {spec.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="tc-apca-floor">
                  <span>Additional APCA target in |Lc|</span>
                </label>
                <select
                  id="tc-apca-floor"
                  className="vt-select"
                  value={apcaLevel}
                  onChange={(e) => setApcaLevel(e.target.value as ApcaThresholdId)}
                >
                  {Object.entries(APCA_THRESHOLDS).map(([id, spec]) => (
                    <option key={id} value={id}>
                      {spec.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="vt-card" aria-live="polite">
              <div className="eyebrow-quiet" style={{ marginBottom: 10 }}>
                2 · Live WCAG 2.2 and APCA contrast readout
              </div>
              <div className="vt-stat-grid">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Passing checks</div>
                  <div className="vt-stat-num">
                    {audit.passingChecks} / {audit.totalChecks}
                  </div>
                  <div className="vt-stat-sub">
                    {audit.wcagFailures} WCAG fail · {audit.apcaFailures} APCA fail
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Worst WCAG ratio</div>
                  <div className="vt-stat-num">
                    {audit.worstWcag ? `${audit.worstWcag.wcagRatio.toFixed(2)}:1` : "n/a"}
                  </div>
                  <div className="vt-stat-sub">
                    {audit.worstWcag
                      ? `${audit.worstWcag.palette}/${audit.worstWcag.polarity} · ${audit.worstWcag.label}`
                      : "No valid pairs"}
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Worst APCA Lc</div>
                  <div className="vt-stat-num">
                    {audit.worstApca ? formatLc(audit.worstApca.apcaLc) : "n/a"}
                  </div>
                  <div className="vt-stat-sub">
                    {audit.worstApca
                      ? `${audit.worstApca.palette}/${audit.worstApca.polarity} · ${audit.worstApca.apcaTier}`
                      : "No valid pairs"}
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Values to inspect</div>
                  <div className="vt-stat-num">
                    {audit.literalFindings.length + audit.invisibleTrapCount}
                  </div>
                  <div className="vt-stat-sub">
                    {audit.invisibleTrapCount} RGB distances below 12 ·{" "}
                    {audit.literalFindings.length} literal colors
                  </div>
                </div>
              </div>

              {audit.parseErrors.length > 0 && (
                <ul className="vt-diag-list" aria-label="CSS parse errors">
                  {audit.parseErrors.map((err) => (
                    <li className="vt-diag-item" key={err}>
                      <span className="vt-diag-badge">Parse error</span>
                      {err}
                    </li>
                  ))}
                </ul>
              )}

              {audit.literalFindings.length > 0 ? (
                <ul className="vt-diag-list" aria-label="Literal colors in the example">
                  {audit.literalFindings.map((item) => (
                    <li
                      className="vt-diag-item"
                      key={`${item.line}-${item.property}-${item.value}`}
                    >
                      <span className="vt-diag-badge">Line {item.line}</span>
                      <strong>
                        <code>{item.property}</code> = <code>{item.value}</code>
                      </strong>
                      <br />
                      <span style={{ color: "var(--ink-dark-muted)" }}>
                        {item.suggestion}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="vt-diag-item" style={{ marginBottom: 18 }}>
                  The scanner found no matching color literals in the snippet.
                </div>
              )}

              <p className="vt-stat-sub">
                Save the CSS as <code>tokens.css</code> and the test as <code>theme-contrast.test.mjs</code>.
                Run <code>node --test theme-contrast.test.mjs</code> from their directory.
                The test stops on the first pair below either target. It skips the component scan.
              </p>
              <CodeBlock
                title="Test these color pairs in Node"
                lang="js"
                code={generatedNodeTest}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-light" id="contrast-matrix">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Dark mode color palette matrix</div>
          <div className="section-head">
            <h2 className="section-title">
              Every token pair evaluated across light and dark polarities
            </h2>
            <p className="section-lead">
              The checker resolves <code>light-dark()</code> and <code>color-mix(in srgb, ...)</code>{" "}
              against the palette’s background. A pair passes here when it meets both selected targets.
              An RGB distance below 12 flags similar colors for inspection. WCAG uses the contrast ratio.
            </p>
          </div>

          <div
            className="vt-preset-row"
            role="group"
            aria-label="Filter contrast rows"
            style={{ marginTop: 14 }}
          >
            <button
              type="button"
              className="vt-chip"
              aria-pressed={filterMode === "all"}
              onClick={() => setFilterMode("all")}
            >
              All pairs ({audit.totalChecks})
            </button>
            <button
              type="button"
              className="vt-chip"
              aria-pressed={filterMode === "failing"}
              onClick={() => setFilterMode("failing")}
            >
              Failing only ({audit.failingChecks})
            </button>
            <button
              type="button"
              className="vt-chip"
              aria-pressed={filterMode === "traps"}
              onClick={() => setFilterMode("traps")}
            >
              Delta &lt; 12 traps ({audit.invisibleTrapCount})
            </button>
            {audit.palettes.length > 1 && (
              <select
                aria-label="Filter by palette"
                className="vt-select"
                style={{ width: "auto", minWidth: 150 }}
                value={paletteFilter}
                onChange={(e) => setPaletteFilter(e.target.value)}
              >
                <option value="all">All palettes ({audit.palettes.length})</option>
                {audit.palettes.map((p) => (
                  <option key={p} value={p}>
                    Palette: {p}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Filter by polarity"
              className="vt-select"
              style={{ width: "auto", minWidth: 140 }}
              value={polarityFilter}
              onChange={(e) =>
                setPolarityFilter(e.target.value as "all" | ThemePolarity)
              }
            >
              <option value="all">Light + dark</option>
              <option value="light">Light only</option>
              <option value="dark">Dark only</option>
            </select>
          </div>

          <div className="doc-table-wrap">
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Mode</th>
                  <th>Pair</th>
                  <th>Preview</th>
                  <th>WCAG ratio</th>
                  <th>APCA Lc</th>
                  <th>RGB delta</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      No token pairs match the selected filter. Switch to All pairs
                      to inspect every resolved mode.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <tr
                      key={`${row.palette}-${row.polarity}-${row.fgToken}-${row.bgToken}`}
                    >
                      <td data-label="Mode">
                        <strong>
                          {row.palette}/{row.polarity}
                        </strong>
                      </td>
                      <td data-label="Pair">
                        {row.label}
                        <br />
                        <span style={{ fontSize: 11.5, color: "var(--ink-dark-muted)" }}>
                          <code>{row.fgToken}</code> on <code>{row.bgToken}</code>
                        </span>
                      </td>
                      <td data-label="Preview">
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "3px 9px",
                            borderRadius: 6,
                            border: "1px solid var(--rule-on-light)",
                            backgroundColor: row.bgHex,
                            color: row.fgHex,
                            fontWeight: 700,
                            fontSize: 12,
                          }}
                        >
                          Aa {row.fgHex}
                        </span>
                      </td>
                      <td data-label="WCAG ratio">
                        <strong>{row.wcagRatio.toFixed(2)}:1</strong> ({row.wcagGrade})
                      </td>
                      <td data-label="APCA Lc">
                        <strong>{formatLc(row.apcaLc)}</strong> ({row.apcaPolarity})
                      </td>
                      <td data-label="RGB delta">
                        {row.deltaRgb.toFixed(1)}
                        {row.invisibleDeltaTrap ? " (close match)" : ""}
                      </td>
                      <td data-label="Status">
                        {row.error
                          ? `Error: ${row.error}`
                          : row.passes
                            ? "Pass"
                            : !row.passesWcag && !row.passesApca
                              ? "Fail (WCAG + APCA)"
                              : !row.passesWcag
                                ? "Fail (WCAG)"
                                : "Fail (APCA)"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="faq">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Reference and common questions</div>
          <div className="section-head">
            <h2 className="section-title">
              How to read the results
            </h2>
            <p className="section-lead">
              Use the <a href="https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html">WCAG text contrast criterion</a>{" "}
              for the minimum ratio. Use <a href="https://github.com/Myndex/SAPC-APCA">APCA</a> to compare light and dark text.
              Confirm the result on the rendered page with <Link to="/vlint">vlint</Link>.
            </p>
          </div>

          <div className="vt-faq-list">
            {tool.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p>{f.answer}</p>
              </article>
            ))}
          </div>

          <div className="cta-row" style={{ marginTop: 24 }}>
            <Link
              to="/blog/$slug"
              params={{ slug: "dark-mode-contrast-linting" }}
              className="btn btn-primary"
            >
              <span>Read why contrast checkers miss black-on-black text</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/vlint" className="btn">
              <span>Inspect rendered pages with vlint</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
