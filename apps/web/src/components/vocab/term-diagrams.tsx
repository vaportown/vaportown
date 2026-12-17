// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";

// Several different lessons use the same underlying specimen. Sketch the
// distinguishing behavior at the same 240 × 112 scale as the other previews.
const ink = "currentColor", paper = "var(--paper)", accent = "var(--accent)";

function frame(x: number, y: number, w: number, h: number, stroke = ink) {
  return <rect x={x} y={y} width={w} height={h} rx="6" stroke={stroke} strokeWidth="1.8" fill={paper} />;
}

function bar(x: number, y: number, w: number, h = 6, color = ink, opacity = 1) {
  return <rect x={x} y={y} width={w} height={h} rx="3" fill={color} opacity={opacity} />;
}

function path(d: string, color = accent, dash?: string) {
  return <path d={d} stroke={color} fill="none" strokeWidth="2.5" strokeDasharray={dash} strokeLinejoin="round" strokeLinecap="round" />;
}

function label(text: string, x: number, y: number, size = 16, color = ink) {
  return <text x={x} y={y} textAnchor="middle" fill={color} fontSize={size} fontWeight="700">{text}</text>;
}

function rows(x: number, y: number, width: number, count = 3, step = 15) {
  return Array.from({ length: count }, (_, i) => (
    <g key={i}>{bar(x, y + step * i, i === count - 1 ? width * 0.66 : width, 6, ink, 0.24)}</g>
  ));
}

function pointer(x: number, y: number) {
  return <path transform={`translate(${x} ${y})`} d="M0 0V32L8 25L16 38L23 34L15 22H27Z" fill={accent} stroke={paper} strokeWidth="2" />;
}

export function termDiagram(slug: string): ReactNode {
  switch (slug) {
    case "context-menu":
      return <>
        {frame(20, 16, 152, 73)}{rows(31, 29, 114)}
        {bar(24, 37, 144, 20, accent, 0.18)}
        {frame(98, 46, 120, 57, accent)}{bar(112, 56, 74)}{rows(112, 71, 88, 2)}
        {pointer(77, 46)}
      </>;
    case "tag":
      return <>
        {frame(26, 14, 188, 84)}{bar(42, 28, 102, 8)}{bar(42, 44, 148, 5, ink, 0.22)}
        {bar(42, 62, 70, 24, accent, 0.17)}{label("Linux", 77, 79, 15)}
        {bar(120, 62, 64, 24, ink, 0.12)}{bar(130, 72, 44, 5)}
      </>;

    case "fixed-positioning":
      return <>
        {frame(36, 12, 168, 88)}{rows(50, 23, 132, 5)}
        {path("M22 30V84 M13 39L22 30L31 39 M13 75L22 84L31 75", ink)}
        {frame(118, 60, 76, 31, accent)}{label("Save", 156, 81, 16, accent)}
      </>;
    case "visual-hierarchy":
      return <>
        {bar(34, 12, 118, 17)}{bar(34, 39, 155, 8, ink, 0.66)}{rows(34, 56, 174, 2, 11)}
        {bar(34, 82, 74, 19, accent)}
      </>;
    case "responsive-grid":
      return <>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <g key={i}>
            {bar(18 + 36 * (i % 3), 20 + 38 * Math.floor(i / 3), 31, 33, i === 0 ? accent : ink, i === 0 ? 1 : 0.24)}
            {bar(162 + 32 * (i % 2), 13 + 30 * Math.floor(i / 2), 27, 25, i === 0 ? accent : ink, i === 0 ? 1 : 0.24)}
          </g>
        ))}
        {path("M132 56H152 M145 49L152 56L145 63")}
      </>;
    case "fluid-spacing":
      return <>
        {[8, 18, 28].map((gap, i) => (
          <g key={gap} transform={`translate(28 ${13 + i * 32})`}>
            {bar(0, 0, 42, 22, ink, 0.26)}{bar(42, 0, gap, 22, accent, 0.75)}
            {bar(42 + gap, 0, 58 + gap * 2, 22, ink, 0.26)}
          </g>
        ))}
      </>;
    case "sticky-footer":
      return <>
        {frame(34, 10, 172, 92)}{bar(48, 22, 94)}{rows(48, 34, 124, 2, 10)}
        {path("M166 42V72 M158 64L166 72L174 64")}
        {bar(40, 78, 160, 18, accent)}
      </>;
    case "scroll-margin":
      return <>
        {frame(32, 10, 176, 92)}{bar(38, 16, 164, 16, ink, 0.6)}
        {path("M72 36H200 M72 62H200", accent, "4 5")}
        {path("M55 36V62 M49 42L55 36L61 42 M49 56L55 62L61 56")}
        {bar(46, 68, 92, 9)}{bar(46, 84, 130, 5, ink, 0.3)}
      </>;
    case "overflow-clipping":
      return <>
        {frame(38, 18, 120, 76)}{bar(52, 30, 84)}
        {bar(52, 45, 106, 34, accent, 0.8)}
        {path("M158 45H213V79H158", accent, "4 5")}
        {path("M158 8V104", ink)}
      </>;
    case "scroll-chaining":
      return <>
        {frame(24, 12, 192, 88)}{frame(38, 25, 112, 62)}{rows(50, 38, 76)}
        {bar(136, 62, 5, 18, accent)}{bar(202, 32, 5, 28, accent)}
        {path("M117 62V94H174V32 M166 40L174 32L182 40")}
      </>;
    case "z-index-scale":
      return <>
        {["0", "1", "2"].map((value, i) => (
          <g key={value} transform={`translate(${18 + i * 54} ${50 - i * 19})`}>
            {frame(0, 0, 92, 50, i === 2 ? accent : ink)}{label(value, 25, 32, 20)}
          </g>
        ))}
      </>;
    case "viewport-units":
      return <>
        {frame(42, 8, 76, 96)}{bar(48, 14, 64, 14, ink, 0.22)}
        {bar(48, 32, 64, 66, accent, 0.21)}{label("vh", 80, 72, 19)}
        {path("M128 32H144 M136 32V98 M128 98H144")}{label("100", 176, 71, 20, accent)}
      </>;
    case "intrinsic-sizing":
      return <>
        {frame(46, 15, 64, 34, accent)}{label("New", 78, 38)}
        {frame(46, 63, 150, 34, accent)}{label("New York City", 121, 85)}
      </>;

    case "microinteractions":
      return <>
        {frame(20, 28, 78, 56)}{frame(42, 39, 27, 26)}{frame(51, 48, 26, 25)}
        {path("M107 56H133 M126 49L133 56L126 63")}
        {frame(142, 28, 78, 56, "var(--ok)")}{path("M162 55L177 69L201 43", "var(--ok)")}
      </>;
    case "view-transitions-api":
      return <>
        <g opacity=".35">{frame(24, 14, 134, 76)}{bar(34, 25, 88)}{rows(34, 42, 96)}</g>
        <g opacity=".85">{frame(80, 26, 136, 74, accent)}{bar(91, 36, 42, 54, accent, 0.3)}{rows(144, 44, 58)}</g>
      </>;
    case "flip-animation":
      return <>
        {bar(24, 22, 48, 27, accent)}{bar(170, 65, 48, 27, accent)}
        {bar(24, 65, 48, 27, ink, 0.26)}{bar(170, 22, 48, 27, ink, 0.26)}
        {path("M82 35C115 35 124 78 159 78 M149 69L159 78L149 87")}
        {path("M82 78C115 78 124 35 159 35", ink, "3 6")}
      </>;
    case "scroll-driven-animations":
      return <>
        {frame(30, 13, 180, 86)}{bar(38, 21, 164, 6, ink, 0.2)}{bar(38, 21, 82, 6, accent)}
        {rows(48, 39, 124, 4, 13)}{bar(194, 46, 7, 25, accent)}
      </>;
    case "interruptible-animation":
      return <>
        {frame(28, 19, 184, 74)}{bar(40, 30, 72, 10)}
        {bar(40, 52, 94, 26, accent, 0.16)}
        {path("M48 64H177Q194 64 194 49Q194 34 177 34H134 M144 24L134 34L144 44")}
      </>;
    case "layout-projection":
      return <>
        {frame(114, 12, 102, 88, accent)}{bar(124, 22, 82, 42, accent, 0.24)}{rows(124, 72, 74, 2, 11)}
        {path("M24 38H79V78H24Z M79 38L114 12 M79 78L114 100", ink, "4 5")}
      </>;
    case "kinetic-feedback":
      return <>
        {path("M46 28H194V84H46Z", ink, "4 5")}
        {frame(57, 39, 126, 40, accent)}{bar(83, 56, 72)}{pointer(151, 61)}
        {path("M120 8V31 M112 23L120 31L128 23")}
      </>;
    case "skeleton-shimmer":
      return <>
        {bar(30, 19, 180, 74, ink, 0.14)}{rows(42, 33, 148, 3, 19)}
        <path d="M106 19H134L108 93H80Z" fill={paper} opacity=".92" />
        {path("M145 56H192 M182 46L192 56L182 66")}
      </>;
    case "drag-detents":
      return <>
        {frame(56, 8, 98, 96)}{frame(56, 51, 98, 53, accent)}
        {bar(90, 58, 30, 5, ink, 0.5)}{rows(68, 73, 72, 2, 12)}
        {path("M184 18V84", ink, "4 4")}
        {[18, 51, 84].map((cy) => <circle key={cy} cx="184" cy={cy} r="6" fill={cy === 51 ? accent : paper} stroke={accent} strokeWidth="2" />)}
      </>;
    case "exit-animation":
      return <>
        {[1, 0.45, 0.16].map((opacity, i) => (
          <g key={i} opacity={opacity}>{bar(24 + i * 70, 24, 52, 44, accent)}</g>
        ))}
        {path("M30 86H207 M196 77L207 86L196 95")}
      </>;
    case "compositor-properties":
      return <>
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(0 ${38 - 15 * i})`} opacity={0.4 + i / 4}>
            <path d="M34 40L120 8L206 40L120 72Z" stroke={i === 2 ? accent : ink} strokeWidth="2" fill={paper} />
          </g>
        ))}
        {path("M88 46H152 M143 38L152 46L143 54")}
      </>;

    case "oklch-color":
      return Array.from({ length: 6 }, (_, i) => (
        <g key={i}>{bar(25 + i * 32, 26, 28, 60, `oklch(60% ${i * 0.035} 260)`)}</g>
      ));
    case "surface-hierarchy":
      return <>
        {bar(24, 10, 192, 92, ink, 0.1)}{bar(24, 10, 192, 26, ink, 0.2)}{rows(38, 51, 110)}
        {frame(119, 23, 82, 68)}{bar(130, 35, 44, 6, accent)}{rows(130, 52, 58, 2)}
      </>;
    case "monospace-rhythm":
      return <>
        {[0, 1, 2, 3, 4, 5, 6].map((index) => <g key={index}>{bar(62 + index * 19, 18, 1.5, 78, accent, 0.5)}</g>)}
        {label("i1mW+7", 120, 48, 31)}{label("Wi7m1+", 120, 82, 31)}
      </>;
    case "line-clamp":
      return <>
        {rows(38, 18, 164, 2, 18)}{bar(38, 54, 86)}
        {[136, 147, 158].map((cx) => <circle key={cx} cx={cx} cy="57" r="3.5" fill={accent} />)}
        {path("M32 72H208", accent, "4 4")}
        <g opacity=".38">{rows(38, 83, 164, 2, 13)}</g>
      </>;
    case "tracking-and-leading":
      return <>
        {label("ABC", 84, 42, 26)}{label("A B C", 84, 86, 26)}
        {path("M130 42H152 M130 86H152 M141 42V86 M72 55H96 M72 50V60 M96 50V60")}
      </>;
    case "glassmorphism":
      return <>
        <circle cx="84" cy="49" r="38" fill={accent} />
        <circle cx="156" cy="70" r="34" fill="var(--ok)" />
        <g opacity=".82">{frame(64, 26, 112, 66)}</g>
        {bar(78, 41, 58)}{rows(78, 56, 78, 2)}
      </>;
    case "color-semantic-roles":
      return ["var(--ok)", "var(--warn)", "var(--err)"].map((color, i) => (
        <g key={color}>
          {bar(i * 66 + 24, 23, 57, 66, color, 0.16)}
          {label(["✓", "!", "×"][i]!, i * 66 + 52, 68, 36, color)}
        </g>
      ));
    case "dark-mode-inversion":
      return <>
        {frame(33, 21, 78, 70)}{label("Aa", 72, 67, 31)}
        {bar(129, 21, 78, 70)}{label("Aa", 168, 67, 31, paper)}
      </>;
    case "visual-density":
      return <>
        {frame(22, 12, 90, 88)}{frame(128, 12, 90, 88)}
        {rows(32, 28, 64, 3, 25)}{rows(138, 22, 66, 6, 13)}
      </>;

    case "signifier":
      return <>
        {bar(42, 46, 122, 10, accent)}
        {path("M42 68H164 M174 51H204 M194 41L204 51L194 61")}
      </>;
    case "keyboard-navigation":
      return <>
        {frame(22, 13, 66, 32)}{label("Tab", 55, 35)}
        {frame(22, 64, 66, 32)}{frame(100, 64, 54, 32, accent)}{frame(166, 64, 54, 32)}
        {path("M96 29H127V55 M119 47L127 55L135 47")}
      </>;
    case "aria-live-region":
      return <>
        {frame(24, 36, 108, 40, accent)}{bar(36, 53, 61)}{path("M106 43V68")}
        {path("M148 48H159L173 36V76L159 64H148Z M185 42Q198 56 185 70 M195 30Q221 56 195 82", ink)}
      </>;
    case "optimistic-ui":
      return <>
        {frame(22, 22, 196, 68)}
        <path d="M62 32L70 47L87 50L75 62L78 80L62 71L46 80L49 62L36 50L54 47Z" fill={accent} />
        {bar(98, 41, 90)}{rows(98, 60, 104, 1)}
      </>;
    case "progressive-disclosure":
      return <>
        {bar(42, 15, 140, 7)}{path("M42 39L49 46L56 39")}{bar(68, 39, 72, 7, accent)}
        {bar(42, 57, 156, 42, ink, 0.08)}{rows(67, 67, 116, 2)}
      </>;
    case "undo-vs-confirm":
      return <>
        {frame(20, 34, 200, 44)}{bar(33, 53, 52)}
        {path("M128 66Q128 47 104 49 M112 40L104 49L112 57")}
        {label("Undo", 170, 62, 19, accent)}
      </>;
    case "focus-visible":
      return <>
        {frame(20, 35, 64, 42)}{label("Tab", 52, 62)}
        {frame(104, 28, 116, 56, accent)}{frame(111, 35, 102, 42)}{bar(132, 53, 60)}
      </>;
    case "inert-background":
      return <>
        <g opacity=".28">{frame(14, 14, 212, 84)}{rows(25, 25, 70, 4)}{rows(144, 26, 68, 4)}</g>
        {frame(66, 22, 108, 68, accent)}{bar(80, 36, 78)}{bar(120, 58, 40, 19, accent)}
        {path("M24 48L44 68M44 48L24 68", ink)}
      </>;
    case "escape-to-dismiss":
      return <>
        {frame(25, 34, 70, 44)}{label("Esc", 60, 63, 21)}
        {path("M106 56H128 M120 48L128 56L120 64")}
        {path("M140 19H217V93H140Z", ink, "4 6")}{path("M164 42L193 70M193 42L164 70")}
      </>;
    case "hit-slop":
      return <>
        {frame(30, 15, 180, 82)}{bar(116, 20, 8, 72, accent)}
        {path("M96 20H144V92H96Z", accent, "4 5")}{pointer(138, 48)}
      </>;
    case "stacking-context-bleed":
      return <>
        {frame(22, 18, 91, 72)}{bar(35, 28, 66, 12)}
        {frame(35, 48, 123, 56, "var(--err)")}{rows(45, 60, 98, 2, 17)}
        {frame(122, 13, 92, 78)}{rows(136, 26, 64)}
      </>;
    default:
      return null;
  }
}
