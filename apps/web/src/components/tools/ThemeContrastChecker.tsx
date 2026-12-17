// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useMemo, useState } from "react";
import { ToolQuestions, ToolReadout } from "./ToolWorkspace";
import { Link } from "@tanstack/react-router";
import { SearchSelect } from "@vaportown/ui/SearchSelect";
import { CodeBlock } from "../CodeBlock";
import { NerdGlyph } from "../NerdGlyph";
import {
  COLOR_PAIR_PRESETS,
  THEME_CONTRAST_PRESETS,
  apcaContrastLc,
  evaluateThemeContrast,
  formatLc,
  formatWcagRatio,
  parseSwatch,
  rgbToHex,
  wcagContrastRatio,
  generateContrastNodeTest,
  type ThemePolarity,
  type TokenPairSpec,
} from "../../lib/theme-contrast";
import type { ToolPageSpec } from "../../data/tools/catalog";
import "../../styles/tool-contrast.css";

type WcagThresholdId = "aa" | "aa-large" | "aaa";
type ApcaThresholdId = "body" | "large" | "preferred";
type FilterMode = "all" | "failing" | "traps";

const WCAG_THRESHOLDS: Record<WcagThresholdId, { readonly min: number; readonly label: string }> = {
  aa: { min: 4.5, label: "4.5:1 (AA normal or AAA large text)" },
  "aa-large": { min: 3.0, label: "3:1 (AA large text)" },
  aaa: { min: 7.0, label: "7:1 (AAA normal text)" },
};

const APCA_THRESHOLDS: Record<ApcaThresholdId, { readonly min: number; readonly label: string }> = {
  large: { min: 45, label: "45 Lc (large or bold UI)" },
  body: { min: 60, label: "60 Lc (content text)" },
  preferred: { min: 75, label: "75 Lc (body copy)" },
};

function ColorField({ name, value, update }: {
  readonly name: "Text" | "Background";
  readonly value: string;
  readonly update: (value: string) => void;
}) {
  const color = parseSwatch(value);
  const id = `tc-${name.toLowerCase()}`;
  return (
    <div>
      <label htmlFor={id}>{name}</label>
      <div className="vt-swatch">
        <input
          type="color"
          aria-label={`Pick a ${name.toLowerCase()} color`}
          value={color ? rgbToHex(color) : "#000000"}
          onChange={(event) => update(event.target.value)}
        />
        <input
          id={id}
          className="vt-select"
          type="text"
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!color}
          aria-describedby={color ? "tc-hex-help" : "tc-result"}
          value={value}
          onChange={(event) => update(event.target.value)}
        />
      </div>
    </div>
  );
}

function ColorPair() {
  const [text, setText] = useState<string>(COLOR_PAIR_PRESETS[0].text);
  const [background, setBackground] = useState<string>(COLOR_PAIR_PRESETS[0].background);
  const fg = parseSwatch(text);
  const bg = parseSwatch(background);
  const ratio = fg && bg ? wcagContrastRatio(fg, bg) : null;
  const invalid = fg ? "background color" : bg ? "text color" : "text and background colors";
  return (
    <section className="vt-pair vt-card" aria-labelledby="tc-pair">
      <div className="vt-pair-fields">
        <div className="vt-pair-title">
          <h2 id="tc-pair">Check two colors</h2>
          {ratio !== null && <span aria-hidden="true">{formatWcagRatio(ratio)}:1</span>}
        </div>
        <p id="tc-hex-help">Choose colors or type hex values like #fff or #01819b.</p>
        <div className="vt-pair-inputs">
          <ColorField name="Text" value={text} update={setText} />
          <ColorField name="Background" value={background} update={setBackground} />
          <button type="button" className="btn" onClick={() => {
            setText(background);
            setBackground(text);
          }}>Swap colors</button>
        </div>
      </div>
      <div className="vt-pair-feedback">
        {fg && bg && (
          <div className="vt-pair-preview" aria-hidden="true" style={{ color: rgbToHex(fg), background: rgbToHex(bg) }}>
            <strong>Build 42</strong>
            Release notes
          </div>
        )}
        <div id="tc-result" role="status" aria-atomic="true">
          {fg && bg && ratio !== null ? (
            <>
              <div className="vt-pair-metrics">
                <strong>{formatWcagRatio(ratio)}:1</strong> WCAG 2.2
                <span>APCA {formatLc(apcaContrastLc(fg, bg))}</span>
              </div>
              <dl>
                <div><dt>AA large text · 3:1</dt><dd>{ratio >= 3 ? "Pass" : "Fail"}</dd></div>
                <div><dt>AA normal text · 4.5:1</dt><dd>{ratio >= 4.5 ? "Pass" : "Fail"}</dd></div>
                <div><dt>AAA large text · 4.5:1</dt><dd>{ratio >= 4.5 ? "Pass" : "Fail"}</dd></div>
                <div><dt>AAA normal text · 7:1</dt><dd>{ratio >= 7 ? "Pass" : "Fail"}</dd></div>
              </dl>
            </>
          ) : (
            <p>Enter three or six hex digits for the {invalid}. For translucent text, first sample its color over the background.</p>
          )}
        </div>
      </div>
      <div className="vt-pair-examples">
        <div className="vt-preset-row" role="group" aria-label="Color examples">
          {COLOR_PAIR_PRESETS.map((sample) => (
            <button
              key={sample.name}
              className="vt-chip"
              type="button"
              aria-pressed={!!fg && !!bg && rgbToHex(fg) === sample.text && rgbToHex(bg) === sample.background}
              onClick={() => {
                setText(sample.text);
                setBackground(sample.background);
              }}
            >{sample.name}</button>
          ))}
        </div>
        <p>Try <strong>One step lighter</strong>. One extra unit of green takes teal below 4.5:1 on white.
          The checker compares the full ratio and shows extra digits near a cutoff.</p>
      </div>
    </section>
  );
}

export function ThemeContrastCheckerBody({ tool }: { readonly tool: ToolPageSpec }) {
  const defaultPreset = THEME_CONTRAST_PRESETS[0]!;
  const [presetId, setPresetId] = useState<string>(defaultPreset.id);
  const [cssInput, setCssInput] = useState<string>(defaultPreset.css);
  const [snippetInput, setSnippetInput] = useState<string>(defaultPreset.snippet);
  const [activePairs, setActivePairs] = useState<readonly TokenPairSpec[]>(defaultPreset.pairs);
  const [wcagLevel, setWcagLevel] = useState<WcagThresholdId>("aa");
  const [apcaLevel, setApcaLevel] = useState<ApcaThresholdId>("large");
  const [filterMode, setFilterMode] = useState<FilterMode>("failing");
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
    setFilterMode("failing");
  }

  return (
    <>
      <section className="panel t-paper vt-tool-content">
        <div className="panel-inner">
          <nav className="vt-pair-links" aria-label="Contrast checks">
            <a href="#tc-pair">Colors</a>
            <a href="#tc-themes">Stylesheet</a>
            <a href="#contrast-matrix">Pair results</a>
          </nav>
          <ColorPair />
          <p className="vt-pair-note">
            <a href="https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html">WCAG AA</a>{" "}
            and <a href="https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html">AAA</a>{" "}
            use the same definition of large text. It starts at 18 points, or 14 points in bold.
            Select <strong>Gray on black</strong> and swap the colors. The ratio stays the same.
            The separate APCA score changes sign.
          </p>
          <nav className="vt-further" aria-label="Related reading">
            <Link
              to="/blog/$slug"
              params={{ slug: "dark-mode-contrast-linting" }}
            >
              <span>Why a label disappears in dark mode</span>
            </Link>
            <Link to="/vlint">
              <span>vlint visual linter</span>
            </Link>
          </nav>

          <h2 className="section-title vt-theme-heading" id="tc-themes">Test a stylesheet in light and dark mode</h2>
          <p className="section-lead">
            Choose a sample to try its color pairs. To test your own stylesheet, paste it into CSS tokens
            and select <strong>Infer pairs from CSS</strong>. Check the list of pairs before using the result.
          </p>
          <div className="vt-tool-grid">
            <ToolReadout label="Pairs that pass">
              {audit.parseErrors.length ? "Check CSS" : `${audit.passingChecks} / ${audit.totalChecks}`}
            </ToolReadout>
            <div className="vt-card" id="tool-inputs" tabIndex={-1}>
              <h2 className="vt-step">1 · Choose the colors and thresholds</h2>
              <div
                className="vt-preset-row"
                role="group"
                aria-label="Theme contrast presets"
              >
                <button
                  type="button"
                  className="vt-chip"
                  aria-pressed={presetId === "custom"}
                  onClick={() => {
                    setPresetId("custom");
                    setPaletteFilter("all");
                    setPolarityFilter("all");
                    setFilterMode("all");
                  }}
                >
                  Infer pairs from CSS
                </button>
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

              {presetId === "custom" && (
                <p className="vt-infer">
                  Try <code>--ink</code> and <code>--paper</code>. The checker looks for names
                  like ink and text, then pairs up to eight candidates with the first background it recognizes.
                  Vapor’s sample variables have their own pair list. Review the names in the table below.
                </p>
              )}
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
                <textarea data-type="code"
                  id="tc-css-input"
                  className="vt-textarea"
                  spellCheck={false}
                  value={cssInput}
                  onChange={(e) => {
                    setCssInput(e.target.value);
                    setPaletteFilter("all");
                    setPolarityFilter("all");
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
                <textarea data-type="code"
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
                <SearchSelect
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
                </SearchSelect>
              </div>

              <div className="vt-field">
                <label className="vt-field-head" htmlFor="tc-apca-floor">
                  <span>Additional APCA target in |Lc|</span>
                </label>
                <SearchSelect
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
                </SearchSelect>
              </div>
            </div>

            <div className="vt-card" id="tool-results" tabIndex={-1}>
              <h2 className="vt-step">2 · Inspect each theme</h2>
              <div className="vt-stat-grid" role="status" aria-atomic="true">
                <div className="vt-stat-box">
                  <div className="vt-stat-label">Pairs meeting both targets</div>
                  <div className="vt-stat-num">
                    {audit.passingChecks} / {audit.totalChecks}
                  </div>
                  <div className="vt-stat-sub">
                    {audit.parseErrors.length > 0 ? "Resolve the CSS errors below." : (
                      <>{audit.wcagFailures} below WCAG · {audit.apcaFailures} below APCA</>
                    )}
                  </div>
                </div>

                <div className="vt-stat-box">
                  <div className="vt-stat-label">Worst WCAG ratio</div>
                  <div className="vt-stat-num">
                    {audit.worstWcag ? `${formatWcagRatio(audit.worstWcag.wcagRatio)}:1` : "n/a"}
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
                      <span className="vt-diag-badge" data-type="ui">Parse error</span>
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
                      <span className="vt-diag-badge" data-type="ui">Line {item.line}</span>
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
                <div className="vt-diag-item" style={{ marginBottom: 18 }} data-type="reading">
                  The scanner found no matching color literals in the CSS or snippet.
                </div>
              )}

              <details className="vt-node-test">
                <summary>Export a Node test</summary>
                <p>
                  Save the CSS as <code>tokens.css</code> and the test as <code>theme-contrast.test.mjs</code>.
                  Run <code>node --test theme-contrast.test.mjs</code> from their directory.
                  The test stops on the first pair below either target. It skips the component scan.
                </p>
                <CodeBlock title="theme-contrast.test.mjs" lang="js" code={generatedNodeTest} />
              </details>
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-light" id="contrast-matrix">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Light and dark mode</div>
          <div className="section-head">
            <h2 className="section-title">
              Which color pairs need attention?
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
              RGB distance below 12 ({audit.invisibleTrapCount})
            </button>
            {audit.palettes.length > 1 && (
              <SearchSelect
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
              </SearchSelect>
            )}
            <SearchSelect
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
            </SearchSelect>
          </div>

          {visibleRows.length === 0 && audit.rows.length > 0 && (
            <button type="button" className="btn" onClick={() => {
              setPaletteFilter("all");
              setPolarityFilter("all");
              setFilterMode("all");
            }}>Show all pairs</button>
          )}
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
                      {filterMode === "failing" && audit.failingChecks === 0
                        ? "Every pair meets both targets. Choose All pairs to see the ratios."
                        : "No pairs match these filters. Check the palette, the mode, and the result you selected."}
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
                      {row.error ? (
                        <td colSpan={4} data-label="Measurement">Unavailable</td>
                      ) : (
                        <>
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
                            <strong>{formatWcagRatio(row.wcagRatio)}:1</strong> ({row.wcagGrade})
                          </td>
                          <td data-label="APCA Lc">
                            <strong>{formatLc(row.apcaLc)}</strong>
                          </td>
                          <td data-label="RGB delta">
                            {row.deltaRgb.toFixed(1)}
                            {row.invisibleDeltaTrap ? " (close match)" : ""}
                          </td>
                        </>
                      )}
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

      <section className="panel t-paper">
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

          <ToolQuestions tool={tool} />

          <div className="cta-row" style={{ marginTop: 24 }}>
            <Link
              to="/blog/$slug"
              params={{ slug: "dark-mode-contrast-linting" }}
              className="btn btn-primary"
            >
              <span>Find an unreadable SVG label</span>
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
