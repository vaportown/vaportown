// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useMemo, useState } from "react";
import {
  SvgMonoText,
  TufteChip,
  TufteFigure,
  TufteStatStrip,
} from "./TuftePrimitives";
import {
  THEME_CONTRAST_PRESETS,
  apcaContrastLc,
  evaluateThemeContrast,
  rgbEuclideanDelta,
  wcagContrastRatio,
  type Rgb,
} from "../../lib/theme-contrast";

type FigureViewId = "wcag-vs-apca" | "delta-trap" | "ten-modes";

interface ComparisonCase {
  readonly id: string;
  readonly label: string;
  readonly note: string;
  readonly fg: Rgb;
  readonly bg: Rgb;
}

const COMPARISON_CASES: readonly ComparisonCase[] = [
  {
    id: "bug-dark-svg",
    label: "Dark SVG on charcoal",
    note: "#141414 on #191916",
    fg: [20, 20, 20],
    bg: [25, 25, 22],
  },
  {
    id: "catppuccin-13",
    label: "Catppuccin --ok (13% tint)",
    note: "light tint boundary fail",
    fg: [38, 114, 23],
    bg: [213, 224, 216],
  },
  {
    id: "catppuccin-10",
    label: "Catppuccin --ok (10% tint)",
    note: "light tint boundary pass",
    fg: [38, 114, 23],
    bg: [219, 228, 223],
  },
  {
    id: "grey-on-black",
    label: "Mid-grey on black (dark)",
    note: "#888888 on #000000",
    fg: [136, 136, 136],
    bg: [0, 0, 0],
  },
  {
    id: "grey-on-white",
    label: "Mid-grey on white (light)",
    note: "#888888 on #ffffff",
    fg: [136, 136, 136],
    bg: [255, 255, 255],
  },
  {
    id: "paper-dark-fixed",
    label: "Paper dark semantic ink",
    note: "var(--vb-ink) on --paper",
    fg: [239, 237, 232],
    bg: [35, 34, 31],
  },
];

function formatSignedLc(lc: number): string {
  if (Math.abs(lc) < 0.05) return "0.0";
  return `${lc > 0 ? "+" : "-"}${Math.abs(lc).toFixed(1)}`;
}

export function DarkModeContrastFigure() {
  const [view, setView] = useState<FigureViewId>("wcag-vs-apca");

  const comparisonRows = useMemo(
    () =>
      COMPARISON_CASES.map((c) => {
        const wcag = wcagContrastRatio(c.fg, c.bg);
        const lc = apcaContrastLc(c.fg, c.bg);
        const absLc = Math.abs(lc);
        const dRgb = rgbEuclideanDelta(c.fg, c.bg);
        return { ...c, wcag, lc, absLc, dRgb };
      }),
    [],
  );

  const vaporMatrix = useMemo(() => {
    const preset = THEME_CONTRAST_PRESETS[0]!;
    const audit = evaluateThemeContrast({
      css: preset.css,
      pairs: preset.pairs,
      minWcag: 4.5,
      minApca: 60,
    });
    const modes: {
      readonly key: string;
      readonly palette: string;
      readonly polarity: "light" | "dark";
      readonly minWcag: number;
      readonly minApcaAbs: number;
      readonly minApcaSigned: number;
      readonly tightestPair: string;
      readonly below60Count: number;
    }[] = [];
    for (const palette of audit.palettes) {
      for (const polarity of audit.polarities) {
        const subset = audit.rows.filter(
          (r) => r.palette === palette && r.polarity === polarity,
        );
        const worstW = subset.reduce((a, b) => (b.wcagRatio < a.wcagRatio ? b : a));
        const worstA = subset.reduce((a, b) => (b.apcaAbs < a.apcaAbs ? b : a));
        modes.push({
          key: `${palette}/${polarity}`,
          palette,
          polarity,
          minWcag: worstW.wcagRatio,
          minApcaAbs: worstA.apcaAbs,
          minApcaSigned: worstA.apcaLc,
          tightestPair: worstW.label,
          below60Count: subset.filter((r) => r.apcaAbs < 60).length,
        });
      }
    }
    return {
      modes,
      totalPairs: audit.totalChecks,
      wcagFailures: audit.wcagFailures,
      darkApcaBelow60: audit.rows.filter(
        (r) => r.polarity === "dark" && r.apcaAbs < 60,
      ).length,
      lightApcaBelow60: audit.rows.filter(
        (r) => r.polarity === "light" && r.apcaAbs < 60,
      ).length,
    };
  }, []);

  const reading =
    view === "wcag-vs-apca"
      ? { value: "5.92 vs -38.6", label: "WCAG AA pass, APCA fail" }
      : view === "delta-trap"
        ? { value: "7.3 < 12", label: "sRGB delta inside skip zone" }
        : { value: "110 / 110", label: "WCAG AA passes across 10 modes" };

  return (
    <TufteFigure
      id="fig-dark-mode-contrast"
      kicker="Figure 1 · Interactive contrast audit"
      title="Where WCAG 2.1, APCA Lc, and painted pixel-diff scanners diverge"
      subtitle="Switch between polarity scoring (WCAG 2.1 vs APCA W3 0.0.98G-4g), the delta < 12 invisible-text skip zone, and Vapor's 10-mode token matrix. Every bar is computed live from the same color math."
      readingValue={reading.value}
      readingLabel={reading.label}
      controls={
        <>
          <TufteChip
            active={view === "wcag-vs-apca"}
            onClick={() => setView("wcag-vs-apca")}
          >
            WCAG 2.1 vs. APCA Lc
          </TufteChip>
          <TufteChip
            active={view === "delta-trap"}
            onClick={() => setView("delta-trap")}
          >
            The delta &lt; 12 skip trap
          </TufteChip>
          <TufteChip
            active={view === "ten-modes"}
            onClick={() => setView("ten-modes")}
          >
            10-mode Vapor matrix
          </TufteChip>
        </>
      }
      caption={
        <>
          <strong>How to read this figure:</strong> All bars start from a zero
          baseline (Lie Factor 1.0) and use semantic <code>--vb-*</code> tokens
          so the graphic adapts across all five Vapor palettes in light and dark
          modes. Dashed vertical rules mark WCAG AA (4.5:1) and APCA content text
          (60 Lc).
        </>
      }
    >
      <TufteStatStrip
        ariaLabel="Key dark-mode contrast metrics"
        items={[
          {
            label: "Dark SVG bug",
            value: "1.05:1",
            detail: "0.0 Lc · dRGB 7.3 (< 12)",
          },
          {
            label: "Polarity inversion",
            value: "5.92 vs -38.6",
            detail: "#888888 on #000000",
          },
          {
            label: "Catppuccin tint flip",
            value: "13% -> 10%",
            detail: "4.44:1 -> 4.63:1 AA",
          },
          {
            label: "Token CI gate",
            value: "~2 ms",
            detail: `${vaporMatrix.totalPairs} pairs, zero browser`,
          },
        ]}
      />

      {view === "wcag-vs-apca" && (
        <svg
          viewBox="0 0 780 306"
          width="100%"
          role="img"
          aria-label="Paired horizontal bar chart comparing WCAG 2.1 contrast ratios against APCA W3 0.0.98G-4g lightness contrast across six foreground-background pairs."
        >
          {/* Column headers */}
          <SvgMonoText x={14} y={20} fontSize={10.5} fontWeight={700} fill="var(--vb-muted)">
            PAIR
          </SvgMonoText>
          <SvgMonoText x={228} y={20} fontSize={10.5} fontWeight={700} fill="var(--vb-muted)">
            WCAG 2.1 RATIO (0 TO 21:1)
          </SvgMonoText>
          <SvgMonoText x={516} y={20} fontSize={10.5} fontWeight={700} fill="var(--vb-muted)">
            APCA |Lc| (0 TO 108)
          </SvgMonoText>

          <line
            x1={14}
            y1={28}
            x2={766}
            y2={28}
            stroke="var(--vb-border-strong)"
            strokeWidth={1}
          />

          {/* Threshold guide lines: WCAG 4.5:1 and APCA 60 Lc */}
          {(() => {
            const wcagX0 = 228;
            const wcagW = 210;
            const wcagAaX = wcagX0 + (4.5 / 21) * wcagW;

            const apcaX0 = 516;
            const apcaW = 196;
            const apca60X = apcaX0 + (60 / 108) * apcaW;

            return (
              <>
                <line
                  x1={wcagAaX}
                  y1={32}
                  x2={wcagAaX}
                  y2={278}
                  stroke="var(--vb-rust-ink)"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                />
                <SvgMonoText
                  x={wcagAaX + 4}
                  y={294}
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--vb-rust-ink)"
                >
                  4.5:1 AA
                </SvgMonoText>

                <line
                  x1={apca60X}
                  y1={32}
                  x2={apca60X}
                  y2={278}
                  stroke="var(--vb-slate-ink)"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                />
                <SvgMonoText
                  x={apca60X + 4}
                  y={294}
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--vb-slate-ink)"
                >
                  60 Lc content
                </SvgMonoText>

                {comparisonRows.map((row, idx) => {
                  const y = 44 + idx * 39;
                  const wLen = Math.max(3, (row.wcag / 21) * wcagW);
                  const aLen = Math.max(3, (row.absLc / 108) * apcaW);
                  const wPass = row.wcag >= 4.5;
                  const aPass = row.absLc >= 60;
                  return (
                    <g key={row.id}>
                      <line
                        x1={14}
                        y1={y + 28}
                        x2={766}
                        y2={y + 28}
                        stroke="var(--vb-hairline)"
                        strokeWidth={1}
                      />
                      <SvgMonoText
                        x={14}
                        y={y + 9}
                        fontSize={11}
                        fontWeight={700}
                        fill="var(--vb-ink)"
                      >
                        {row.label}
                      </SvgMonoText>
                      <SvgMonoText
                        x={14}
                        y={y + 22}
                        fontSize={9.5}
                        fill="var(--vb-muted)"
                      >
                        {row.note}
                      </SvgMonoText>

                      {/* WCAG track + bar */}
                      <rect
                        x={wcagX0}
                        y={y + 3}
                        width={wcagW}
                        height={14}
                        rx={2}
                        fill="var(--vb-track)"
                      />
                      <rect
                        x={wcagX0}
                        y={y + 3}
                        width={wLen}
                        height={14}
                        rx={2}
                        fill={wPass ? "var(--vb-teal-ink)" : "var(--vb-rust-ink)"}
                      />
                      <SvgMonoText
                        x={wcagX0 + wcagW + 6}
                        y={y + 14}
                        fontSize={10.5}
                        fontWeight={700}
                        fill={wPass ? "var(--vb-teal-ink)" : "var(--vb-rust-ink)"}
                      >
                        {row.wcag.toFixed(2)}:1
                      </SvgMonoText>

                      {/* APCA track + bar */}
                      <rect
                        x={apcaX0}
                        y={y + 3}
                        width={apcaW}
                        height={14}
                        rx={2}
                        fill="var(--vb-track)"
                      />
                      <rect
                        x={apcaX0}
                        y={y + 3}
                        width={aLen}
                        height={14}
                        rx={2}
                        fill={aPass ? "var(--vb-teal-ink)" : "var(--vb-rust-ink)"}
                      />
                      <SvgMonoText
                        x={apcaX0 + apcaW + 6}
                        y={y + 14}
                        fontSize={10.5}
                        fontWeight={700}
                        fill={aPass ? "var(--vb-teal-ink)" : "var(--vb-rust-ink)"}
                      >
                        {formatSignedLc(row.lc)}
                      </SvgMonoText>
                    </g>
                  );
                })}
              </>
            );
          })()}
        </svg>
      )}

      {view === "delta-trap" && (
        <svg
          viewBox="0 0 780 264"
          width="100%"
          role="img"
          aria-label="Diagram showing why dark #141414 SVG text on a #191916 charcoal surface falls at sRGB delta 7.3 inside the delta < 12 noise-floor skip zone of painted two-picture contrast scanners."
        >
          <SvgMonoText x={14} y={20} fontSize={10.5} fontWeight={700} fill="var(--vb-muted)">
            EUCLIDEAN sRGB DELTA BETWEEN NORMAL AND BARE SCREENSHOTS
          </SvgMonoText>

          {/* Shaded skip zone: dRGB 0..12 */}
          {(() => {
            const x0 = 230;
            const scaleW = 460;
            const maxVisibleDelta = 40;
            const toX = (d: number) => x0 + (Math.min(d, maxVisibleDelta) / maxVisibleDelta) * scaleW;
            const skipX = toX(12);
            const cases = [
              {
                title: "1. Dark SVG literal on charcoal",
                sub: "#141414 on #191916 · WCAG 1.05:1",
                delta: rgbEuclideanDelta([20, 20, 20], [25, 25, 22]),
                verdict: "dRGB 7.3 -> skipped (false green)",
                isFail: true,
                clamped: false,
              },
              {
                title: "2. SVG fill missed by bare CSS",
                sub: "color: transparent misses <text fill>",
                delta: 0,
                verdict: "dRGB 0.0 -> 0 diff pixels (false green)",
                isFail: true,
                clamped: false,
              },
              {
                title: "3. #141414 on Paper dark #23221f",
                sub: "Caught only if bare CSS hides SVG fill",
                delta: rgbEuclideanDelta([20, 20, 20], [35, 34, 31]),
                verdict: "dRGB 23.3 -> flagged when SVG hidden",
                isFail: true,
                clamped: false,
              },
              {
                title: "4. Fixed semantic var(--vb-ink)",
                sub: "#efede8 on #23221f · WCAG 13.60:1",
                delta: rgbEuclideanDelta([239, 237, 232], [35, 34, 31]),
                verdict: "dRGB 351.0 -> -93.7 Lc (pass)",
                isFail: false,
                clamped: true,
              },
            ];

            return (
              <>
                <rect
                  x={x0}
                  y={34}
                  width={skipX - x0}
                  height={196}
                  fill="var(--vb-tint-rust)"
                />
                <line
                  x1={skipX}
                  y1={34}
                  x2={skipX}
                  y2={236}
                  stroke="var(--vb-rust-ink)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
                <SvgMonoText
                  x={x0 + 8}
                  y={50}
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--vb-rust-ink)"
                >
                  SKIP ZONE (dRGB &lt; 12)
                </SvgMonoText>
                <SvgMonoText
                  x={skipX + 8}
                  y={50}
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--vb-muted)"
                >
                  GLYPH DETECTED (dRGB &gt;= 12)
                </SvgMonoText>

                {cases.map((item, idx) => {
                  const y = 66 + idx * 42;
                  const barEnd = item.clamped ? x0 + scaleW : Math.max(x0 + 4, toX(item.delta));
                  return (
                    <g key={item.title}>
                      <line
                        x1={14}
                        y1={y + 32}
                        x2={766}
                        y2={y + 32}
                        stroke="var(--vb-hairline)"
                        strokeWidth={1}
                      />
                      <SvgMonoText
                        x={14}
                        y={y + 11}
                        fontSize={11}
                        fontWeight={700}
                        fill="var(--vb-ink)"
                      >
                        {item.title}
                      </SvgMonoText>
                      <SvgMonoText
                        x={14}
                        y={y + 24}
                        fontSize={9.5}
                        fill="var(--vb-muted)"
                      >
                        {item.sub}
                      </SvgMonoText>

                      <rect
                        x={x0}
                        y={y + 5}
                        width={scaleW}
                        height={14}
                        rx={2}
                        fill="var(--vb-track)"
                      />
                      <rect
                        x={x0}
                        y={y + 5}
                        width={Math.max(4, barEnd - x0)}
                        height={14}
                        rx={2}
                        fill={item.isFail ? "var(--vb-rust-ink)" : "var(--vb-teal-ink)"}
                      />
                      <SvgMonoText
                        x={x0 + 6}
                        y={y + 30}
                        fontSize={9.5}
                        fontWeight={700}
                        fill={item.isFail ? "var(--vb-rust-ink)" : "var(--vb-teal-ink)"}
                      >
                        {item.verdict}
                      </SvgMonoText>
                    </g>
                  );
                })}

                {/* Axis labels */}
                {[0, 12, 24, 40].map((tick) => (
                  <SvgMonoText
                    key={tick}
                    x={toX(tick)}
                    y={254}
                    fontSize={10}
                    textAnchor="middle"
                    fill="var(--vb-muted)"
                  >
                    {tick === 40 ? "40+" : String(tick)}
                  </SvgMonoText>
                ))}
              </>
            );
          })()}
        </svg>
      )}

      {view === "ten-modes" && (
        <svg
          viewBox="0 0 780 356"
          width="100%"
          role="img"
          aria-label="Matrix chart of all five Vapor palettes across light and dark polarities showing tightest WCAG 2.1 ratio and tightest APCA Lc per mode."
        >
          <SvgMonoText x={14} y={20} fontSize={10.5} fontWeight={700} fill="var(--vb-muted)">
            PALETTE / POLARITY (11 PAIRS EACH)
          </SvgMonoText>
          <SvgMonoText x={246} y={20} fontSize={10.5} fontWeight={700} fill="var(--vb-muted)">
            TIGHTEST WCAG (MIN 4.5:1)
          </SvgMonoText>
          <SvgMonoText x={516} y={20} fontSize={10.5} fontWeight={700} fill="var(--vb-muted)">
            TIGHTEST APCA |Lc| (MIN 60)
          </SvgMonoText>
          <line
            x1={14}
            y1={28}
            x2={766}
            y2={28}
            stroke="var(--vb-border-strong)"
            strokeWidth={1}
          />

          {(() => {
            const wX0 = 246;
            const wMax = 10;
            const wWidth = 190;
            const wRule = wX0 + (4.5 / wMax) * wWidth;

            const aX0 = 516;
            const aMax = 100;
            const aWidth = 185;
            const aRule = aX0 + (60 / aMax) * aWidth;

            return (
              <>
                <line
                  x1={wRule}
                  y1={32}
                  x2={wRule}
                  y2={334}
                  stroke="var(--vb-rust-ink)"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                />
                <SvgMonoText
                  x={wRule + 4}
                  y={348}
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--vb-rust-ink)"
                >
                  4.5:1 AA
                </SvgMonoText>

                <line
                  x1={aRule}
                  y1={32}
                  x2={aRule}
                  y2={334}
                  stroke="var(--vb-slate-ink)"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                />
                <SvgMonoText
                  x={aRule + 4}
                  y={348}
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--vb-slate-ink)"
                >
                  60 Lc ({vaporMatrix.darkApcaBelow60} dark, {vaporMatrix.lightApcaBelow60} light below)
                </SvgMonoText>

                {vaporMatrix.modes.map((m, idx) => {
                  const y = 40 + idx * 29;
                  const wBar = Math.min(wWidth, (m.minWcag / wMax) * wWidth);
                  const aBar = Math.min(aWidth, (m.minApcaAbs / aMax) * aWidth);
                  const aOk = m.minApcaAbs >= 60;
                  return (
                    <g key={m.key}>
                      <line
                        x1={14}
                        y1={y + 23}
                        x2={766}
                        y2={y + 23}
                        stroke="var(--vb-hairline)"
                        strokeWidth={1}
                      />
                      <SvgMonoText
                        x={14}
                        y={y + 14}
                        fontSize={11}
                        fontWeight={700}
                        fill="var(--vb-ink)"
                      >
                        {m.key}
                      </SvgMonoText>

                      <rect
                        x={wX0}
                        y={y + 4}
                        width={wWidth}
                        height={12}
                        rx={2}
                        fill="var(--vb-track)"
                      />
                      <rect
                        x={wX0}
                        y={y + 4}
                        width={wBar}
                        height={12}
                        rx={2}
                        fill="var(--vb-teal-ink)"
                      />
                      <SvgMonoText
                        x={wX0 + wWidth + 6}
                        y={y + 14}
                        fontSize={10.5}
                        fontWeight={700}
                        fill="var(--vb-teal-ink)"
                      >
                        {m.minWcag.toFixed(2)}:1
                      </SvgMonoText>

                      <rect
                        x={aX0}
                        y={y + 4}
                        width={aWidth}
                        height={12}
                        rx={2}
                        fill="var(--vb-track)"
                      />
                      <rect
                        x={aX0}
                        y={y + 4}
                        width={aBar}
                        height={12}
                        rx={2}
                        fill={aOk ? "var(--vb-teal-ink)" : "var(--vb-amber-ink)"}
                      />
                      <SvgMonoText
                        x={aX0 + aWidth + 6}
                        y={y + 14}
                        fontSize={10.5}
                        fontWeight={700}
                        fill={aOk ? "var(--vb-teal-ink)" : "var(--vb-amber-ink)"}
                      >
                        {formatSignedLc(m.minApcaSigned)}
                      </SvgMonoText>
                    </g>
                  );
                })}
              </>
            );
          })()}
        </svg>
      )}
    </TufteFigure>
  );
}
