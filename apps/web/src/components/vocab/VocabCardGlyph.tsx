// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, type ReactNode } from "react";
import type { VocabSpecimenKind } from "@vaportown/contracts";

const INK = "currentColor";
const PAPER = "var(--paper)";
const LIGHT = "var(--light)";
const ACCENT = "var(--accent)";
const OK = "var(--ok)";
const ERR = "var(--err)";
const MONO = "var(--font-mono)";

function assertNever(value: never): never {
  throw new Error(`Unhandled VocabSpecimenKind: ${String(value)}`);
}

function renderGlyphBody(kind: VocabSpecimenKind, errHatchId: string): ReactNode {
  switch (kind) {
    /* =====================================================================
     * Components & Primitives (29)
     * ===================================================================== */
    case "popover":
      return (
        <g>
          {/* Trigger button */}
          <rect x="44" y="12" width="60" height="22" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" />
          <rect x="54" y="21" width="30" height="4" rx="2" fill={INK} fillOpacity="0.85" />
          <circle cx="93" cy="23" r="2.5" fill={ACCENT} />
          {/* Anchored floating panel with shadow & caret */}
          <rect x="47" y="47" width="148" height="54" rx="6" fill={INK} fillOpacity="0.08" />
          <path
            d="M 50 44 H 67 L 73 37 L 79 44 H 188 A 6 6 0 0 1 194 50 V 92 A 6 6 0 0 1 188 98 H 50 A 6 6 0 0 1 44 92 V 50 A 6 6 0 0 1 50 44 Z"
            fill={PAPER}
            stroke={INK}
            strokeOpacity="0.55"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          {/* Interactive controls inside popover */}
          <rect x="56" y="55" width="68" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="56" y="65" width="48" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
          {/* Mini active toggle */}
          <rect x="156" y="56" width="26" height="14" rx="7" fill={ACCENT} />
          <circle cx="175" cy="63" r="4.5" fill={PAPER} />
          <line x1="56" y1="77" x2="182" y2="77" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          <rect x="56" y="84" width="42" height="5" rx="2.5" fill={INK} fillOpacity="0.55" />
          <rect x="148" y="82" width="34" height="10" rx="4" fill={INK} fillOpacity="0.12" />
        </g>
      );

    case "tooltip":
      return (
        <g>
          {/* Floating compact dark pill above trigger */}
          <rect x="68" y="18" width="104" height="28" rx="6" fill={INK} fillOpacity="0.85" />
          <path d="M 114 46 L 120 53 L 126 46 Z" fill={INK} fillOpacity="0.85" />
          <rect x="82" y="29" width="56" height="4.5" rx="2.25" fill={PAPER} />
          <circle cx="154" cy="31.25" r="3" fill={ACCENT} />
          {/* Trigger button */}
          <rect x="84" y="64" width="72" height="26" rx="5" fill={PAPER} stroke={ACCENT} strokeWidth="1.35" />
          <rect x="100" y="75" width="40" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
        </g>
      );

    case "modal-dialog":
      return (
        <g>
          {/* Dimmed viewport backdrop */}
          <rect x="24" y="10" width="192" height="92" rx="6" fill={INK} fillOpacity="0.12" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="34" y="20" width="44" height="5" rx="2.5" fill={INK} fillOpacity="0.12" />
          <rect x="34" y="32" width="32" height="4" rx="2" fill={INK} fillOpacity="0.12" />
          <rect x="172" y="20" width="34" height="4" rx="2" fill={INK} fillOpacity="0.12" />
          {/* Elevated centered modal */}
          <rect x="65" y="24" width="114" height="68" rx="6" fill={INK} fillOpacity="0.12" />
          <rect x="62" y="21" width="116" height="68" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.85" strokeWidth="1.35" />
          <rect x="74" y="32" width="54" height="5.5" rx="2.75" fill={INK} fillOpacity="0.85" />
          <path d="M 162 32 L 168 38 M 168 32 L 162 38" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" />
          <rect x="74" y="45" width="90" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="74" y="53" width="70" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Secondary + Primary CTA */}
          <rect x="106" y="67" width="28" height="13" rx="4" fill={LIGHT} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="139" y="67" width="29" height="13" rx="4" fill={ACCENT} />
        </g>
      );

    case "drawer":
      return (
        <g>
          {/* Dimmed left canvas */}
          <rect x="24" y="10" width="192" height="92" rx="6" fill={INK} fillOpacity="0.12" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="36" y="24" width="76" height="10" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="36" y="42" width="60" height="6" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="36" y="54" width="68" height="6" rx="3" fill={INK} fillOpacity="0.12" />
          {/* Full-height right-anchored panel */}
          <path
            d="M 134 10 H 210 A 6 6 0 0 1 216 16 V 96 A 6 6 0 0 1 210 102 H 134 Z"
            fill={PAPER}
            stroke={INK}
            strokeOpacity="0.85"
            strokeWidth="1.35"
          />
          {/* Accent anchor rail on left edge */}
          <line x1="134" y1="16" x2="134" y2="96" stroke={ACCENT} strokeWidth="2" />
          {/* Header + close x */}
          <rect x="145" y="21" width="38" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <path d="M 199 20 L 205 26 M 205 20 L 199 26" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" />
          <line x1="145" y1="34" x2="205" y2="34" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          {/* Rows */}
          <rect x="145" y="43" width="60" height="10" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="145" y="58" width="60" height="10" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="145" y="73" width="44" height="10" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="145" y="89" width="60" height="6" rx="3" fill={ACCENT} />
        </g>
      );

    case "bottom-sheet":
      return (
        <g>
          {/* Mobile viewport */}
          <rect x="78" y="6" width="84" height="100" rx="12" fill={INK} fillOpacity="0.12" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <rect x="92" y="18" width="56" height="5" rx="2.5" fill={INK} fillOpacity="0.12" />
          <rect x="92" y="28" width="40" height="4" rx="2" fill={INK} fillOpacity="0.12" />
          {/* Rounded bottom sheet */}
          <path
            d="M 78 52 A 10 10 0 0 1 88 42 H 152 A 10 10 0 0 1 162 52 V 94 A 12 12 0 0 1 150 106 H 90 A 12 12 0 0 1 78 94 Z"
            fill={PAPER}
            stroke={INK}
            strokeOpacity="0.85"
            strokeWidth="1.35"
          />
          {/* Centered grabber pill */}
          <rect x="107" y="49" width="26" height="3.5" rx="1.75" fill={ACCENT} />
          {/* Sheet rows */}
          <rect x="90" y="61" width="60" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="90" y="71" width="46" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="90" y="81" width="60" height="9" rx="4" fill={INK} fillOpacity="0.12" />
          {/* Safe-area home bar */}
          <rect x="104" y="98" width="32" height="2.5" rx="1.25" fill={INK} fillOpacity="0.55" />
        </g>
      );

    case "command-palette":
      return (
        <g>
          <rect x="41" y="14" width="160" height="88" rx="6" fill={INK} fillOpacity="0.08" />
          <rect x="38" y="11" width="164" height="88" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          {/* Search input row */}
          <circle cx="53" cy="25" r="4.5" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <line x1="56.5" y1="28.5" x2="60" y2="32" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" />
          <rect x="66" y="23" width="34" height="4.5" rx="2.25" fill={INK} fillOpacity="0.55" />
          <line x1="104" y1="19" x2="104" y2="31" stroke={ACCENT} strokeWidth="1.5" strokeLinecap="round" />
          {/* Iconic ⌘K keycap */}
          <rect x="167" y="17" width="26" height="16" rx="4" fill={LIGHT} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <text x="180" y="28.5" textAnchor="middle" fontFamily={MONO} fontSize="9.5" fontWeight="700" fill={INK} fillOpacity="0.85">
            ⌘K
          </text>
          <line x1="38" y1="38" x2="202" y2="38" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          {/* Highlighted result row */}
          <rect x="44" y="44" width="152" height="18" rx="4" fill={ACCENT} fillOpacity="0.14" />
          <rect x="44" y="44" width="3" height="18" rx="1.5" fill={ACCENT} />
          <rect x="54" y="50.5" width="66" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="172" y="50.5" width="16" height="5" rx="2.5" fill={ACCENT} />
          {/* Secondary rows */}
          <rect x="54" y="69" width="52" height="4.5" rx="2.25" fill={INK} fillOpacity="0.22" />
          <rect x="54" y="82" width="76" height="4.5" rx="2.25" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "segmented-control":
      return (
        <g>
          {/* Outer pill track */}
          <rect x="30" y="36" width="180" height="40" rx="20" fill={INK} fillOpacity="0.12" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Left inactive segment */}
          <rect x="48" y="54" width="28" height="4.5" rx="2.25" fill={INK} fillOpacity="0.55" />
          {/* Center active pill */}
          <rect x="92" y="40" width="56" height="32" rx="16" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <circle cx="106" cy="56" r="2.75" fill={ACCENT} />
          <rect x="113" y="53.75" width="23" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          {/* Right inactive segment */}
          <rect x="164" y="54" width="28" height="4.5" rx="2.25" fill={INK} fillOpacity="0.55" />
        </g>
      );

    case "combobox":
      return (
        <g>
          {/* Input with caret & chevron */}
          <rect x="44" y="12" width="152" height="24" rx="5" fill={PAPER} stroke={ACCENT} strokeWidth="1.4" />
          <rect x="54" y="21.5" width="46" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <line x1="104" y1="18" x2="104" y2="30" stroke={ACCENT} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M 180 22 L 184 26 L 188 22" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          {/* Open listbox dropdown */}
          <rect x="46" y="43" width="150" height="58" rx="5" fill={INK} fillOpacity="0.08" />
          <rect x="44" y="40" width="152" height="58" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" />
          <rect x="54" y="49" width="58" height="4.5" rx="2.25" fill={INK} fillOpacity="0.22" />
          {/* Selected option */}
          <rect x="49" y="60" width="142" height="18" rx="4" fill={ACCENT} fillOpacity="0.14" />
          <rect x="54" y="66.75" width="72" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <path d="M 176 69 L 179.5 72.5 L 186 65.5" fill="none" stroke={ACCENT} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="54" y="84.5" width="48" height="4.5" rx="2.25" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "accordion":
      return (
        <g>
          {/* Row 1 collapsed */}
          <rect x="40" y="10" width="160" height="20" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="52" y="18" width="60" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          <path d="M 185 17 L 189 20 L 185 23" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          {/* Row 2 expanded */}
          <rect x="40" y="34" width="160" height="44" rx="4" fill={PAPER} stroke={ACCENT} strokeWidth="1.35" />
          <rect x="52" y="42" width="72" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <path d="M 183 42.5 L 187 46.5 L 191 42.5" fill="none" stroke={ACCENT} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="52" y1="53" x2="188" y2="53" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          <rect x="52" y="59" width="118" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="52" y="67" width="88" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Row 3 collapsed */}
          <rect x="40" y="82" width="160" height="20" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="52" y="90" width="52" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          <path d="M 185 89 L 189 92 L 185 95" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "tabs":
      return (
        <g>
          {/* Tab strip */}
          <rect x="40" y="21" width="34" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="38" y="32" width="38" height="2.5" rx="1.25" fill={ACCENT} />
          <rect x="92" y="21" width="32" height="5" rx="2.5" fill={INK} fillOpacity="0.22" />
          <rect x="142" y="21" width="32" height="5" rx="2.5" fill={INK} fillOpacity="0.22" />
          <line x1="36" y1="34.5" x2="204" y2="34.5" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Content panel */}
          <rect x="36" y="42" width="168" height="56" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="50" y="54" width="84" height="5.5" rx="2.75" fill={INK} fillOpacity="0.85" />
          <rect x="50" y="66" width="136" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="50" y="76" width="108" height="4" rx="2" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "toast":
      return (
        <g>
          {/* App viewport */}
          <rect x="24" y="10" width="192" height="92" rx="6" fill={LIGHT} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <line x1="24" y1="26" x2="216" y2="26" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          <rect x="36" y="38" width="96" height="8" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="36" y="52" width="68" height="6" rx="3" fill={INK} fillOpacity="0.12" />
          {/* Bottom-right floating toast */}
          <rect x="112" y="65" width="96" height="30" rx="5" fill={INK} fillOpacity="0.12" />
          <rect x="110" y="62" width="96" height="30" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.85" strokeWidth="1.35" />
          <circle cx="123" cy="77" r="4" fill={OK} />
          <rect x="133" y="72" width="50" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="133" y="80" width="34" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
          <path d="M 194 74 L 199 79 M 199 74 L 194 79" stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" strokeLinecap="round" />
        </g>
      );

    case "alert-banner":
      return (
        <g>
          <rect x="24" y="34" width="192" height="44" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Accent left stripe */}
          <path d="M 29 34 H 30 V 78 H 29 A 5 5 0 0 1 24 73 V 39 A 5 5 0 0 1 29 34 Z" fill={ACCENT} />
          {/* Warning triangle */}
          <path
            d="M 48 47 L 57 63 H 39 Z"
            fill={ACCENT}
            fillOpacity="0.15"
            stroke={ACCENT}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <line x1="48" y1="53" x2="48" y2="57.5" stroke={ACCENT} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="48" cy="60.5" r="0.9" fill={ACCENT} />
          {/* Text lines & subtle action */}
          <rect x="68" y="48" width="84" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="68" y="58" width="64" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="174" y="48" width="30" height="16" rx="4" fill={LIGHT} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
        </g>
      );

    case "skeleton":
      return (
        <g>
          <rect x="34" y="16" width="172" height="80" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Avatar circle */}
          <circle cx="60" cy="40" r="12" fill={INK} fillOpacity="0.16" />
          {/* Staggered skeleton bars */}
          <rect x="82" y="31" width="76" height="7" rx="3.5" fill={INK} fillOpacity="0.16" />
          <rect x="82" y="43" width="48" height="5" rx="2.5" fill={INK} fillOpacity="0.12" />
          <rect x="48" y="61" width="144" height="6" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="48" y="73" width="114" height="6" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="48" y="84" width="68" height="5" rx="2.5" fill={INK} fillOpacity="0.08" />
          {/* Subtle shimmer band */}
          <line x1="126" y1="22" x2="108" y2="90" stroke={PAPER} strokeOpacity="0.8" strokeWidth="8" />
        </g>
      );

    case "empty-state":
      return (
        <g>
          <rect x="40" y="12" width="160" height="88" rx="6" fill={PAPER} fillOpacity="0.6" stroke={INK} strokeOpacity="0.22" strokeWidth="1.35" strokeDasharray="4 4" />
          {/* Centered geometric icon */}
          <rect x="108" y="23" width="24" height="24" rx="5" fill={LIGHT} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <path d="M 120 30 V 40 M 115 35 H 125" stroke={INK} strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
          {/* Title + subtitle */}
          <rect x="86" y="55" width="68" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="96" y="64" width="48" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
          {/* Small CTA pill */}
          <rect x="96" y="76" width="48" height="14" rx="7" fill={ACCENT} />
          <rect x="108" y="81.5" width="24" height="3" rx="1.5" fill={PAPER} />
        </g>
      );

    case "breadcrumb":
      return (
        <g>
          <rect x="24" y="38" width="192" height="36" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Node 1 */}
          <circle cx="44" cy="56" r="5" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <rect x="54" y="54" width="20" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <path d="M 83 52 L 87 56 L 83 60" fill="none" stroke={INK} strokeOpacity="0.35" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          {/* Node 2 */}
          <circle cx="100" cy="56" r="5" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <rect x="110" y="54" width="22" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <path d="M 141 52 L 145 56 L 141 60" fill="none" stroke={INK} strokeOpacity="0.35" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          {/* Active last node */}
          <circle cx="158" cy="56" r="5.5" fill={ACCENT} />
          <rect x="169" y="53.5" width="32" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
        </g>
      );

    case "stepper":
      return (
        <g>
          {/* Progress rails */}
          <line x1="66" y1="48" x2="108" y2="48" stroke={OK} strokeWidth="2" strokeLinecap="round" />
          <line x1="132" y1="48" x2="174" y2="48" stroke={INK} strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="3 3" />
          {/* Step 1: done */}
          <circle cx="54" cy="48" r="12" fill={OK} />
          <path d="M 49 48.5 L 52.5 52 L 59.5 44.5" fill="none" stroke={PAPER} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="42" y="69" width="24" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          {/* Step 2: active */}
          <circle cx="120" cy="48" r="15" fill={ACCENT} fillOpacity="0.14" />
          <circle cx="120" cy="48" r="12" fill={PAPER} stroke={ACCENT} strokeWidth="1.75" />
          <circle cx="120" cy="48" r="4.5" fill={ACCENT} />
          <rect x="106" y="69" width="28" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          {/* Step 3: upcoming */}
          <circle cx="186" cy="48" r="12" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.35" />
          <circle cx="186" cy="48" r="3" fill="none" stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <rect x="174" y="69" width="24" height="4" rx="2" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "chip":
      return (
        <g>
          {/* Inactive chip 1 */}
          <rect x="24" y="42" width="54" height="28" rx="14" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <rect x="37" y="54" width="28" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          {/* Active filled chip with x */}
          <rect x="86" y="42" width="72" height="28" rx="14" fill={ACCENT} />
          <rect x="100" y="53.75" width="30" height="4.5" rx="2.25" fill={PAPER} />
          <path d="M 140 53 L 146 59 M 146 53 L 140 59" stroke={PAPER} strokeWidth="1.5" strokeLinecap="round" />
          {/* Inactive chip 3 */}
          <rect x="166" y="42" width="50" height="28" rx="14" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <rect x="179" y="54" width="24" height="4" rx="2" fill={INK} fillOpacity="0.55" />
        </g>
      );

    case "badge":
      return (
        <g>
          {/* OK badge */}
          <rect x="26" y="44" width="56" height="24" rx="12" fill={PAPER} stroke={OK} strokeOpacity="0.65" strokeWidth="1.25" />
          <circle cx="38" cy="56" r="3.5" fill={OK} />
          <rect x="47" y="54" width="24" height="4" rx="2" fill={INK} fillOpacity="0.85" />
          {/* Accent badge */}
          <rect x="92" y="44" width="56" height="24" rx="12" fill={PAPER} stroke={ACCENT} strokeOpacity="0.7" strokeWidth="1.25" />
          <circle cx="104" cy="56" r="3.5" fill={ACCENT} />
          <rect x="113" y="54" width="24" height="4" rx="2" fill={INK} fillOpacity="0.85" />
          {/* Neutral badge */}
          <rect x="158" y="44" width="56" height="24" rx="12" fill={PAPER} stroke={INK} strokeOpacity="0.3" strokeWidth="1.25" />
          <circle cx="170" cy="56" r="3.5" fill={INK} fillOpacity="0.55" />
          <rect x="179" y="54" width="24" height="4" rx="2" fill={INK} fillOpacity="0.55" />
        </g>
      );

    case "split-view":
      return (
        <g>
          <rect x="26" y="14" width="188" height="84" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Left pane */}
          <rect x="38" y="26" width="48" height="5" rx="2.5" fill={INK} fillOpacity="0.55" />
          <rect x="38" y="38" width="56" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="38" y="48" width="44" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="38" y="58" width="52" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Right pane */}
          <rect x="130" y="26" width="66" height="24" rx="4" fill={INK} fillOpacity="0.12" />
          <rect x="130" y="58" width="70" height="4.5" rx="2.25" fill={INK} fillOpacity="0.55" />
          <rect x="130" y="68" width="54" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Divider + grab handle + arrows */}
          <line x1="112" y1="14" x2="112" y2="98" stroke={ACCENT} strokeWidth="1.5" />
          <rect x="109" y="44" width="6" height="24" rx="3" fill={ACCENT} />
          <path d="M 103 52 L 99 56 L 103 60" fill="none" stroke={ACCENT} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 121 52 L 125 56 L 121 60" fill="none" stroke={ACCENT} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "tree-view":
      return (
        <g>
          <rect x="44" y="10" width="152" height="92" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Root */}
          <path d="M 56 22 L 60 26 L 64 22" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="70" y="21.5" width="52" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          {/* Level 1 guide line */}
          <path d="M 60 30 V 87 H 68" fill="none" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <line x1="60" y1="41" x2="68" y2="41" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Child 1 expanded */}
          <path d="M 71 39 L 75 43 L 79 39" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="85" y="38.5" width="46" height="4.5" rx="2.25" fill={INK} fillOpacity="0.55" />
          {/* Level 2 guide line */}
          <path d="M 75 47 V 72 H 84" fill="none" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <line x1="75" y1="57" x2="84" y2="57" stroke={ACCENT} strokeWidth="1.35" />
          {/* Active nested leaf */}
          <rect x="84" y="50" width="98" height="14" rx="4" fill={ACCENT} fillOpacity="0.14" />
          <circle cx="92" cy="57" r="2.75" fill={ACCENT} />
          <rect x="100" y="54.75" width="56" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          {/* Sibling leaf */}
          <circle cx="92" cy="72" r="2.25" fill={INK} fillOpacity="0.35" />
          <rect x="100" y="70" width="44" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Child 2 collapsed */}
          <path d="M 73 83.5 L 77 87 L 73 90.5" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="85" y="85" width="54" height="4" rx="2" fill={INK} fillOpacity="0.55" />
        </g>
      );

    case "data-table":
      return (
        <g>
          <rect x="26" y="14" width="188" height="84" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Header band */}
          <path d="M 31 14 H 209 A 5 5 0 0 1 214 19 V 33 H 26 V 19 A 5 5 0 0 1 31 14 Z" fill={INK} fillOpacity="0.12" />
          <rect x="36" y="21.5" width="36" height="4" rx="2" fill={INK} fillOpacity="0.85" />
          <rect x="104" y="21.5" width="28" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          <rect x="172" y="21.5" width="22" height="4" rx="2" fill={ACCENT} />
          <path d="M 199 22 L 202 25 L 205 22" fill="none" stroke={ACCENT} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          {/* Row dividers */}
          <line x1="26" y1="33" x2="214" y2="33" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <line x1="26" y1="55" x2="214" y2="55" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          <line x1="26" y1="77" x2="214" y2="77" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          {/* Row 1 */}
          <rect x="36" y="42" width="48" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="104" y="41" width="26" height="6.5" rx="3.25" fill={OK} fillOpacity="0.2" />
          <text x="204" y="47.5" textAnchor="end" fontFamily={MONO} fontSize="9.5" fill={INK} fillOpacity="0.85">
            14.20
          </text>
          {/* Row 2 */}
          <rect x="36" y="64" width="56" height="4.5" rx="2.25" fill={INK} fillOpacity="0.55" />
          <rect x="104" y="63" width="26" height="6.5" rx="3.25" fill={INK} fillOpacity="0.12" />
          <text x="204" y="69.5" textAnchor="end" fontFamily={MONO} fontSize="9.5" fill={INK} fillOpacity="0.85">
            08.05
          </text>
          {/* Row 3 */}
          <rect x="36" y="86" width="40" height="4.5" rx="2.25" fill={INK} fillOpacity="0.55" />
          <rect x="104" y="85" width="26" height="6.5" rx="3.25" fill={INK} fillOpacity="0.12" />
          <text x="204" y="91.5" textAnchor="end" fontFamily={MONO} fontSize="9.5" fill={INK} fillOpacity="0.85">
            96.40
          </text>
        </g>
      );

    case "dropdown-menu":
      return (
        <g>
          {/* Trigger */}
          <rect x="52" y="10" width="68" height="21" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" />
          <rect x="62" y="18.5" width="32" height="4" rx="2" fill={INK} fillOpacity="0.85" />
          <path d="M 104 19 L 107.5 22.5 L 111 19" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          {/* Menu stack */}
          <rect x="55" y="38" width="136" height="66" rx="5" fill={INK} fillOpacity="0.08" />
          <rect x="52" y="35" width="136" height="66" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          {/* Row 1 */}
          <rect x="64" y="44" width="54" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          {/* Row 2 hovered */}
          <rect x="57" y="54" width="126" height="17" rx="4" fill={ACCENT} fillOpacity="0.14" />
          <circle cx="66" cy="62.5" r="2.5" fill={ACCENT} />
          <rect x="74" y="60.5" width="62" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          {/* Divider */}
          <line x1="58" y1="77" x2="182" y2="77" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          {/* Row 3 */}
          <rect x="64" y="86" width="46" height="4" rx="2" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "switch":
      return (
        <g>
          {/* Subtle state indicators */}
          <circle cx="62" cy="56" r="4" fill="none" stroke={INK} strokeOpacity="0.22" strokeWidth="1.35" />
          {/* Toggle track active */}
          <rect x="80" y="35" width="80" height="42" rx="21" fill={ACCENT} />
          {/* Knob shifted right */}
          <circle cx="139" cy="56" r="16" fill={PAPER} />
          <circle cx="139" cy="56" r="3" fill={ACCENT} fillOpacity="0.3" />
          {/* Active state dot */}
          <circle cx="178" cy="56" r="4" fill={ACCENT} />
        </g>
      );

    case "checkbox-radio":
      return (
        <g>
          {/* Checked checkbox */}
          <rect x="38" y="40" width="32" height="32" rx="6" fill={ACCENT} />
          <path d="M 47 56.5 L 52.5 62 L 62 50" fill="none" stroke={PAPER} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="79" y="50" width="28" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="79" y="59" width="20" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
          {/* Center hairline */}
          <line x1="120" y1="30" x2="120" y2="82" stroke={INK} strokeOpacity="0.14" strokeWidth="1.25" />
          {/* Selected concentric radio */}
          <circle cx="148" cy="56" r="15.5" fill={PAPER} stroke={ACCENT} strokeWidth="1.75" />
          <circle cx="148" cy="56" r="7.5" fill={ACCENT} />
          <rect x="172" y="50" width="28" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="172" y="59" width="20" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "progress-bar":
      return (
        <g>
          {/* Header label & percentage */}
          <rect x="30" y="34" width="66" height="5" rx="2.5" fill={INK} fillOpacity="0.55" />
          <text x="152" y="39" textAnchor="middle" fontFamily={MONO} fontSize="11" fontWeight="700" fill={ACCENT}>
            68%
          </text>
          <line x1="152" y1="43" x2="152" y2="49" stroke={ACCENT} strokeWidth="1.25" />
          {/* Rounded track */}
          <rect x="30" y="51" width="180" height="14" rx="7" fill={INK} fillOpacity="0.12" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* 68% accent fill */}
          <rect x="30" y="51" width="122" height="14" rx="7" fill={ACCENT} />
          {/* Subtle scale ticks */}
          <line x1="30" y1="73" x2="30" y2="77" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <line x1="120" y1="73" x2="120" y2="77" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <line x1="210" y1="73" x2="210" y2="77" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
        </g>
      );

    case "pagination":
      return (
        <g>
          {/* [<] */}
          <rect x="28" y="40" width="30" height="32" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <path d="M 45 52 L 41 56 L 45 60" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* [1] */}
          <rect x="65" y="40" width="30" height="32" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <text x="80" y="60" textAnchor="middle" fontFamily={MONO} fontSize="11" fill={INK} fillOpacity="0.75">
            1
          </text>
          {/* [2*] active */}
          <rect x="102" y="40" width="36" height="32" rx="5" fill={ACCENT} />
          <text x="120" y="60" textAnchor="middle" fontFamily={MONO} fontSize="11.5" fontWeight="700" fill={PAPER}>
            2
          </text>
          {/* [3] */}
          <rect x="145" y="40" width="30" height="32" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <text x="160" y="60" textAnchor="middle" fontFamily={MONO} fontSize="11" fill={INK} fillOpacity="0.75">
            3
          </text>
          {/* [>] */}
          <rect x="182" y="40" width="30" height="32" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <path d="M 195 52 L 199 56 L 195 60" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "avatar":
      return (
        <g>
          {/* Left avatar */}
          <circle cx="84" cy="56" r="22" fill={LIGHT} stroke={PAPER} strokeWidth="3" />
          <circle cx="84" cy="56" r="20.5" fill="none" stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <circle cx="84" cy="50" r="5.5" fill={INK} fillOpacity="0.22" />
          <path d="M 73 68 A 12 10 0 0 1 95 68" fill={INK} fillOpacity="0.22" />
          {/* Right avatar */}
          <circle cx="156" cy="56" r="22" fill={LIGHT} stroke={PAPER} strokeWidth="3" />
          <circle cx="156" cy="56" r="20.5" fill="none" stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <text x="156" y="60" textAnchor="middle" fontFamily={MONO} fontSize="11" fontWeight="700" fill={INK} fillOpacity="0.75">
            +3
          </text>
          {/* Center focal avatar with status ring */}
          <circle cx="120" cy="56" r="25" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <circle cx="120" cy="56" r="21" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" />
          <circle cx="120" cy="50" r="6" fill={INK} fillOpacity="0.55" />
          <path d="M 108 69 A 13 11 0 0 1 132 69" fill={INK} fillOpacity="0.55" />
          {/* Online status dot */}
          <circle cx="137" cy="73" r="6" fill={OK} stroke={PAPER} strokeWidth="2.5" />
        </g>
      );

    case "dropzone":
      return (
        <g>
          <rect x="36" y="14" width="168" height="84" rx="6" fill={PAPER} fillOpacity="0.7" stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" strokeDasharray="5 4" />
          {/* Upward upload arrow icon */}
          <circle cx="120" cy="45" r="15" fill={ACCENT} fillOpacity="0.14" stroke={ACCENT} strokeWidth="1.35" />
          <path d="M 120 51 V 39 M 115 44 L 120 39 L 125 44" fill="none" stroke={ACCENT} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          {/* Caption bars */}
          <rect x="86" y="69" width="68" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="98" y="79" width="44" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "card":
      return (
        <g>
          <rect x="57" y="13" width="130" height="90" rx="6" fill={INK} fillOpacity="0.08" />
          <rect x="54" y="10" width="132" height="92" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          {/* Header media band */}
          <path d="M 60 10 H 180 A 6 6 0 0 1 186 16 V 47 H 54 V 16 A 6 6 0 0 1 60 10 Z" fill={INK} fillOpacity="0.12" />
          <line x1="54" y1="47" x2="186" y2="47" stroke={INK} strokeOpacity="0.18" strokeWidth="1.25" />
          <circle cx="71" cy="28" r="6" fill={ACCENT} fillOpacity="0.85" />
          <path d="M 94 47 L 124 23 L 154 47" fill="none" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Title + summary */}
          <rect x="66" y="56" width="76" height="5.5" rx="2.75" fill={INK} fillOpacity="0.85" />
          <rect x="66" y="67" width="104" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Footer metadata */}
          <line x1="66" y1="80" x2="174" y2="80" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          <rect x="66" y="87" width="32" height="6" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="144" y="88" width="30" height="4" rx="2" fill={ACCENT} />
        </g>
      );

    /* =====================================================================
     * Layout, Geometry, and Positioning (13)
     * ===================================================================== */
    case "bento-grid":
      return (
        <g>
          {/* 2x1 highlighted hero tile */}
          <rect x="34" y="14" width="112" height="39" rx="5" fill={ACCENT} fillOpacity="0.14" stroke={ACCENT} strokeWidth="1.4" />
          <circle cx="52" cy="33.5" r="7" fill={ACCENT} />
          <rect x="68" y="28" width="54" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="68" y="36" width="36" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
          {/* 1x1 top-right */}
          <rect x="152" y="14" width="54" height="39" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <rect x="162" y="26" width="24" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          <rect x="162" y="35" width="32" height="8" rx="3" fill={INK} fillOpacity="0.12" />
          {/* 1x1 bottom-left */}
          <rect x="34" y="59" width="54" height="39" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <circle cx="61" cy="78.5" r="10" fill={INK} fillOpacity="0.12" />
          {/* 2x1 bottom-right */}
          <rect x="94" y="59" width="112" height="39" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <rect x="106" y="71" width="66" height="4.5" rx="2.25" fill={INK} fillOpacity="0.55" />
          <rect x="106" y="81" width="88" height="4" rx="2" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "holy-grail":
      return (
        <g>
          <rect x="30" y="12" width="180" height="88" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Header */}
          <path d="M 35 12 H 205 A 5 5 0 0 1 210 17 V 27 H 30 V 17 A 5 5 0 0 1 35 12 Z" fill={INK} fillOpacity="0.12" />
          <line x1="30" y1="27" x2="210" y2="27" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Left sidebar */}
          <rect x="30" y="27" width="38" height="58" fill={INK} fillOpacity="0.06" />
          <line x1="68" y1="27" x2="68" y2="85" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="38" y="36" width="22" height="3.5" rx="1.75" fill={INK} fillOpacity="0.35" />
          <rect x="38" y="45" width="18" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
          <rect x="38" y="54" width="20" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
          {/* Fluid center */}
          <rect x="74" y="33" width="92" height="46" rx="4" fill={ACCENT} fillOpacity="0.12" stroke={ACCENT} strokeOpacity="0.7" strokeWidth="1.25" />
          <path d="M 86 56 H 154 M 91 52 L 86 56 L 91 60 M 149 52 L 154 56 L 149 60" fill="none" stroke={ACCENT} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          {/* Right aside */}
          <rect x="172" y="27" width="38" height="58" fill={INK} fillOpacity="0.06" />
          <line x1="172" y1="27" x2="172" y2="85" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="180" y="36" width="22" height="14" rx="3" fill={INK} fillOpacity="0.12" />
          {/* Footer */}
          <line x1="30" y1="85" x2="210" y2="85" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <path d="M 30 85 H 210 V 95 A 5 5 0 0 1 205 100 H 35 A 5 5 0 0 1 30 95 Z" fill={INK} fillOpacity="0.08" />
        </g>
      );

    case "masonry":
      return (
        <g>
          {/* Column 1 */}
          <rect x="38" y="12" width="50" height="48" rx="4" fill={ACCENT} fillOpacity="0.15" stroke={ACCENT} strokeWidth="1.35" />
          <rect x="38" y="66" width="50" height="34" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          {/* Column 2 */}
          <rect x="95" y="12" width="50" height="26" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <rect x="95" y="44" width="50" height="56" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" />
          {/* Column 3 */}
          <rect x="152" y="12" width="50" height="36" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <rect x="152" y="54" width="50" height="20" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="152" y="80" width="50" height="20" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
        </g>
      );

    case "sticky-fixed":
      return (
        <g>
          <rect x="42" y="10" width="156" height="92" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Scrolled content sliding beneath */}
          <rect x="54" y="34" width="120" height="10" rx="3" fill={INK} fillOpacity="0.12" />
          <rect x="54" y="52" width="120" height="16" rx="4" fill={INK} fillOpacity="0.12" />
          <rect x="54" y="74" width="96" height="16" rx="4" fill={INK} fillOpacity="0.12" />
          {/* Scrollbar */}
          <rect x="188" y="46" width="3.5" height="24" rx="1.75" fill={INK} fillOpacity="0.22" />
          {/* Subtle shadow under sticky header */}
          <rect x="43" y="32" width="154" height="5" fill={INK} fillOpacity="0.1" />
          {/* Pinned sticky top bar */}
          <path d="M 48 10 H 192 A 6 6 0 0 1 198 16 V 32 H 42 V 16 A 6 6 0 0 1 48 10 Z" fill={PAPER} stroke={ACCENT} strokeWidth="1.4" />
          <circle cx="56" cy="21" r="3.5" fill={ACCENT} />
          <rect x="66" y="18.75" width="54" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="158" y="18.75" width="28" height="4.5" rx="2.25" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "stacking-context":
      return (
        <g>
          {/* Z-axis dashed corner rail */}
          <line x1="54" y1="90" x2="102" y2="58" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" strokeDasharray="3 3" />
          {/* Back plane z=0 */}
          <rect x="46" y="46" width="96" height="52" rx="5" fill={LIGHT} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          {/* Middle plane z=1 */}
          <rect x="72" y="29" width="96" height="52" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          {/* Front isolated plane z=2 */}
          <rect x="98" y="12" width="96" height="52" rx="5" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <rect x="110" y="24" width="44" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="110" y="34" width="66" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <circle cx="180" cy="26.5" r="4" fill={ACCENT} />
        </g>
      );

    case "subgrid":
      return (
        <g>
          {/* Two cards side by side */}
          <rect x="36" y="14" width="78" height="84" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          <rect x="126" y="14" width="78" height="84" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Left card: 2-line header */}
          <rect x="46" y="23" width="54" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="46" y="31" width="38" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="46" y="50" width="58" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="46" y="58" width="44" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="46" y="83" width="36" height="6" rx="3" fill={INK} fillOpacity="0.55" />
          {/* Right card: 1-line header aligned to same track */}
          <rect x="136" y="23" width="48" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="136" y="50" width="56" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="136" y="58" width="52" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="136" y="66" width="34" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="136" y="83" width="36" height="6" rx="3" fill={INK} fillOpacity="0.55" />
          {/* Subgrid alignment rails locking header bottom & footer top */}
          <line x1="20" y1="42" x2="220" y2="42" stroke={ACCENT} strokeWidth="1.35" strokeDasharray="4 3" />
          <line x1="20" y1="77" x2="220" y2="77" stroke={ACCENT} strokeWidth="1.35" strokeDasharray="4 3" />
        </g>
      );

    case "container-query":
      return (
        <g>
          {/* Dashed resizable container */}
          <rect x="42" y="14" width="156" height="62" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeDasharray="4 3" />
          {/* Inner responsive horizontal layout */}
          <rect x="54" y="25" width="40" height="40" rx="4" fill={ACCENT} fillOpacity="0.16" stroke={ACCENT} strokeWidth="1.35" />
          <rect x="106" y="29" width="76" height="5.5" rx="2.75" fill={INK} fillOpacity="0.85" />
          <rect x="106" y="40" width="64" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="106" y="49" width="48" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Double-arrow width ruler */}
          <line x1="42" y1="84" x2="42" y2="96" stroke={ACCENT} strokeWidth="1.35" />
          <line x1="198" y1="84" x2="198" y2="96" stroke={ACCENT} strokeWidth="1.35" />
          <line x1="46" y1="90" x2="194" y2="90" stroke={ACCENT} strokeWidth="1.4" />
          <path d="M 52 86 L 46 90 L 52 94 M 188 86 L 194 90 L 188 94" fill="none" stroke={ACCENT} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "flex-truncation":
      return (
        <g>
          {/* Flex row container */}
          <rect x="24" y="36" width="192" height="40" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Truncating flex-1 bar + crisp ellipsis */}
          <rect x="36" y="53" width="90" height="6" rx="3" fill={INK} fillOpacity="0.85" />
          <circle cx="133" cy="56" r="2" fill={ACCENT} />
          <circle cx="140" cy="56" r="2" fill={ACCENT} />
          <circle cx="147" cy="56" r="2" fill={ACCENT} />
          {/* Fixed flex-shrink:0 badge */}
          <rect x="160" y="44" width="46" height="24" rx="4" fill={LIGHT} stroke={INK} strokeOpacity="0.45" strokeWidth="1.25" />
          <rect x="171" y="54" width="24" height="4" rx="2" fill={INK} fillOpacity="0.85" />
        </g>
      );

    case "safe-area":
      return (
        <g>
          {/* Phone shell */}
          <rect x="76" y="6" width="88" height="100" rx="14" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          {/* Top notch */}
          <rect x="104" y="11" width="32" height="6" rx="3" fill={INK} fillOpacity="0.85" />
          {/* Safe-area dashed inset */}
          <rect x="85" y="23" width="70" height="68" rx="4" fill={ACCENT} fillOpacity="0.1" stroke={ACCENT} strokeWidth="1.35" strokeDasharray="3 3" />
          <rect x="95" y="35" width="42" height="5" rx="2.5" fill={INK} fillOpacity="0.55" />
          <rect x="95" y="46" width="50" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          <rect x="95" y="55" width="36" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Home indicator */}
          <rect x="104" y="98" width="32" height="2.5" rx="1.25" fill={INK} fillOpacity="0.55" />
        </g>
      );

    case "negative-space":
      return (
        <g>
          {/* Quiet canvas */}
          <rect x="26" y="10" width="188" height="92" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Dotted margin guides */}
          <line x1="90" y1="10" x2="90" y2="102" stroke={INK} strokeOpacity="0.18" strokeWidth="1.25" strokeDasharray="2 3" />
          <line x1="150" y1="10" x2="150" y2="102" stroke={INK} strokeOpacity="0.18" strokeWidth="1.25" strokeDasharray="2 3" />
          <line x1="26" y1="38" x2="214" y2="38" stroke={INK} strokeOpacity="0.18" strokeWidth="1.25" strokeDasharray="2 3" />
          <line x1="26" y1="74" x2="214" y2="74" stroke={INK} strokeOpacity="0.18" strokeWidth="1.25" strokeDasharray="2 3" />
          {/* Balanced focal block */}
          <rect x="90" y="38" width="60" height="36" rx="4" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <circle cx="105" cy="56" r="4" fill={ACCENT} />
          <rect x="115" y="53.75" width="24" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
        </g>
      );

    case "aspect-ratio":
      return (
        <g>
          {/* Exact 16:9 frame (144 x 81) */}
          <rect x="48" y="15.5" width="144" height="81" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          {/* Diagonal proportion line */}
          <line x1="48" y1="96.5" x2="192" y2="15.5" stroke={ACCENT} strokeOpacity="0.7" strokeWidth="1.35" strokeDasharray="4 3" />
          {/* Corner ticks */}
          <path d="M 48 25 V 15.5 H 58 M 182 15.5 H 192 V 25 M 48 87 V 96.5 H 58 M 182 96.5 H 192 V 87" fill="none" stroke={ACCENT} strokeWidth="1.6" />
          {/* 16:9 pill */}
          <rect x="98" y="45" width="44" height="22" rx="4" fill={PAPER} stroke={ACCENT} strokeWidth="1.35" />
          <text x="120" y="60" textAnchor="middle" fontFamily={MONO} fontSize="10.5" fontWeight="700" fill={INK} fillOpacity="0.85">
            16:9
          </text>
        </g>
      );

    case "scroll-snap":
      return (
        <g>
          {/* Carousel track */}
          <rect x="20" y="22" width="200" height="68" rx="6" fill={INK} fillOpacity="0.06" stroke={INK} strokeOpacity="0.18" strokeWidth="1.25" />
          {/* Left partial card */}
          <rect x="25" y="30" width="38" height="52" rx="4" fill={PAPER} fillOpacity="0.7" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Center snapped card */}
          <rect x="73" y="28" width="94" height="56" rx="5" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <rect x="86" y="44" width="46" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="86" y="55" width="68" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Right partial card */}
          <rect x="177" y="30" width="38" height="52" rx="4" fill={PAPER} fillOpacity="0.7" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Center snap alignment rail */}
          <line x1="120" y1="8" x2="120" y2="104" stroke={ACCENT} strokeWidth="1.35" strokeDasharray="3 3" />
          <path d="M 116 12 L 120 18 L 124 12 Z" fill={ACCENT} />
          <path d="M 116 100 L 120 94 L 124 100 Z" fill={ACCENT} />
        </g>
      );

    case "baseline-grid":
      return (
        <g>
          {/* Horizontal 8px rhythm lines */}
          {[18, 30, 42, 54, 66, 78, 90].map((y) => (
            <line
              key={y}
              x1="28"
              y1={y}
              x2="212"
              y2={y}
              stroke={y === 54 || y === 78 ? ACCENT : INK}
              strokeOpacity={y === 54 || y === 78 ? "0.65" : "0.14"}
              strokeWidth={y === 54 || y === 78 ? "1.35" : "1"}
            />
          ))}
          {/* Aligned type resting cleanly on baselines */}
          <text x="42" y="54" fontFamily={MONO} fontSize="28" fontWeight="700" fill={INK} fillOpacity="0.85">
            Aa
          </text>
          <rect x="92" y="45" width="96" height="9" rx="2" fill={INK} fillOpacity="0.85" />
          <rect x="92" y="72" width="108" height="6" rx="2" fill={INK} fillOpacity="0.55" />
          <rect x="42" y="72" width="38" height="6" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Left rhythm caliper */}
          <line x1="22" y1="54" x2="22" y2="66" stroke={ACCENT} strokeWidth="1.35" />
          <line x1="19" y1="54" x2="25" y2="54" stroke={ACCENT} strokeWidth="1.25" />
          <line x1="19" y1="66" x2="25" y2="66" stroke={ACCENT} strokeWidth="1.25" />
        </g>
      );

    /* =====================================================================
     * Motion & Microinteractions (5)
     * ===================================================================== */
    case "motion-easing":
      return (
        <g>
          {/* Coordinate box */}
          <rect x="52" y="16" width="136" height="80" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <line x1="52" y1="56" x2="188" y2="56" stroke={INK} strokeOpacity="0.12" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="120" y1="16" x2="120" y2="96" stroke={INK} strokeOpacity="0.12" strokeWidth="1" strokeDasharray="3 3" />
          {/* Tangent control handles */}
          <line x1="58" y1="90" x2="108" y2="90" stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" strokeDasharray="3 2" />
          <line x1="182" y1="22" x2="128" y2="22" stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" strokeDasharray="3 2" />
          {/* Cubic-bezier S-curve */}
          <path d="M 58 90 C 108 90, 128 22, 182 22" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" />
          {/* Control points & endpoints */}
          <circle cx="108" cy="90" r="3.5" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <circle cx="128" cy="22" r="3.5" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <circle cx="58" cy="90" r="3.5" fill={INK} fillOpacity="0.85" />
          <circle cx="182" cy="22" r="3.5" fill={INK} fillOpacity="0.85" />
        </g>
      );

    case "motion-spring":
      return (
        <g>
          {/* Target settle line */}
          <line x1="30" y1="44" x2="210" y2="44" stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" strokeDasharray="4 3" />
          <line x1="30" y1="92" x2="210" y2="92" stroke={INK} strokeOpacity="0.14" strokeWidth="1.25" />
          {/* Damped spring overshoot curve */}
          <path
            d="M 32 92 C 52 92, 62 18, 82 18 C 98 18, 106 58, 122 58 C 136 58, 144 38, 158 38 C 170 38, 178 46, 190 44 L 208 44"
            fill="none"
            stroke={ACCENT}
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Overshoot peak marker */}
          <circle cx="82" cy="18" r="3.5" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <circle cx="32" cy="92" r="3" fill={INK} fillOpacity="0.85" />
          <circle cx="206" cy="44" r="3" fill={OK} />
        </g>
      );

    case "motion-stagger":
      return (
        <g>
          {/* Diagonal time axis */}
          <line x1="36" y1="22" x2="128" y2="90" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" strokeDasharray="3 3" />
          {/* 4 progressively staggered bars */}
          <circle cx="42" cy="26" r="3" fill={INK} fillOpacity="0.35" />
          <rect x="52" y="20" width="76" height="12" rx="6" fill={INK} fillOpacity="0.22" />
          <circle cx="68" cy="46" r="3" fill={INK} fillOpacity="0.55" />
          <rect x="78" y="40" width="76" height="12" rx="6" fill={INK} fillOpacity="0.4" />
          <circle cx="94" cy="66" r="3" fill={INK} fillOpacity="0.85" />
          <rect x="104" y="60" width="76" height="12" rx="6" fill={INK} fillOpacity="0.7" />
          <circle cx="120" cy="86" r="3.5" fill={ACCENT} />
          <rect x="130" y="80" width="76" height="12" rx="6" fill={ACCENT} />
        </g>
      );

    case "motion-shared":
      return (
        <g>
          {/* Source thumbnail */}
          <rect x="28" y="54" width="44" height="40" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <rect x="35" y="61" width="30" height="16" rx="3" fill={INK} fillOpacity="0.16" />
          <rect x="35" y="82" width="22" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          {/* Ghost mid-morph outline */}
          <rect x="72" y="34" width="54" height="46" rx="5" fill="none" stroke={ACCENT} strokeOpacity="0.3" strokeWidth="1.25" strokeDasharray="3 3" />
          {/* Trajectory arc */}
          <path d="M 52 50 Q 84 16 116 28" fill="none" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="4 3" />
          <path d="M 111 23 L 118 28.5 L 110 31.5" fill="none" stroke={ACCENT} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Expanded hero card */}
          <rect x="122" y="16" width="90" height="78" rx="6" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <rect x="132" y="26" width="70" height="34" rx="4" fill={ACCENT} fillOpacity="0.14" />
          <rect x="132" y="68" width="54" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="132" y="78" width="40" height="4" rx="2" fill={INK} fillOpacity="0.22" />
        </g>
      );

    case "motion-reduced":
      return (
        <g>
          {/* Source state: faded in-place */}
          <rect x="36" y="26" width="66" height="60" rx="6" fill={PAPER} fillOpacity="0.55" stroke={INK} strokeOpacity="0.28" strokeWidth="1.35" />
          <rect x="48" y="44" width="42" height="5" rx="2.5" fill={INK} fillOpacity="0.22" />
          <rect x="48" y="55" width="32" height="4" rx="2" fill={INK} fillOpacity="0.14" />
          {/* Static position pin */}
          <path d="M 69 16 V 22 M 66 19 H 72" stroke={INK} strokeOpacity="0.45" strokeWidth="1.25" strokeLinecap="round" />
          {/* Pure opacity cross-fade dots (zero displacement) */}
          <circle cx="111" cy="56" r="2.5" fill={ACCENT} fillOpacity="0.25" />
          <circle cx="120" cy="56" r="2.5" fill={ACCENT} fillOpacity="0.6" />
          <circle cx="129" cy="56" r="2.5" fill={ACCENT} />
          {/* Target state: full opacity, same position */}
          <rect x="138" y="26" width="66" height="60" rx="6" fill={PAPER} stroke={ACCENT} strokeWidth="1.4" />
          <rect x="150" y="44" width="42" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          <rect x="150" y="55" width="32" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          <path d="M 171 16 V 22 M 168 19 H 174" stroke={ACCENT} strokeWidth="1.35" strokeLinecap="round" />
        </g>
      );

    /* =====================================================================
     * Typography, Surface, and Color (9)
     * ===================================================================== */
    case "surface-tokens":
      return (
        <g>
          {/* 4 token swatches */}
          <rect x="28" y="18" width="22" height="14" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.25" />
          <rect x="28" y="39" width="22" height="14" rx="4" fill={INK} fillOpacity="0.85" />
          <rect x="28" y="60" width="22" height="14" rx="4" fill={INK} fillOpacity="0.22" />
          <rect x="28" y="81" width="22" height="14" rx="4" fill={ACCENT} />
          {/* Mapping connectors */}
          <path d="M 50 25 H 108" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <path d="M 50 46 H 124" stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <path d="M 50 67 H 108" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <path d="M 50 88 H 164 V 80" fill="none" stroke={ACCENT} strokeWidth="1.35" />
          {/* Target UI card */}
          <rect x="108" y="18" width="104" height="76" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          <rect x="122" y="43" width="56" height="5.5" rx="2.75" fill={INK} fillOpacity="0.85" />
          <line x1="122" y1="57" x2="198" y2="57" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="122" y="66" width="34" height="14" rx="4" fill={LIGHT} />
          <rect x="162" y="66" width="36" height="14" rx="4" fill={ACCENT} />
        </g>
      );

    case "optical-alignment":
      return (
        <g>
          {/* Outer circle */}
          <circle cx="120" cy="56" r="36" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          {/* Geometric center guide */}
          <line x1="120" y1="10" x2="120" y2="102" stroke={INK} strokeOpacity="0.3" strokeWidth="1.25" strokeDasharray="3 3" />
          {/* Optical center guide */}
          <line x1="125" y1="14" x2="125" y2="98" stroke={ACCENT} strokeOpacity="0.55" strokeWidth="1.25" />
          {/* Optically right-shifted play triangle */}
          <path d="M 111 40 L 140 56 L 111 72 Z" fill={ACCENT} stroke={ACCENT} strokeWidth="1.25" strokeLinejoin="round" />
          {/* Delta bracket at top */}
          <line x1="120" y1="13" x2="125" y2="13" stroke={ACCENT} strokeWidth="1.5" />
        </g>
      );

    case "tabular-numerals":
      return (
        <g>
          <rect x="44" y="14" width="152" height="84" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Vertical column alignment guides */}
          {[76, 91, 106, 121, 136, 151, 166].map((x) => (
            <line key={x} x1={x} y1="20" x2={x} y2="92" stroke={ACCENT} strokeOpacity="0.28" strokeWidth="1" strokeDasharray="2 2" />
          ))}
          {/* 3 stacked tabular numeric rows */}
          <text x="120" y="38" textAnchor="middle" fontFamily={MONO} fontSize="14" fontWeight="700" fill={INK} fillOpacity="0.85" letterSpacing="4">
            1042.80
          </text>
          <text x="120" y="61" textAnchor="middle" fontFamily={MONO} fontSize="14" fontWeight="700" fill={INK} fillOpacity="0.75" letterSpacing="4">
            0811.15
          </text>
          <text x="120" y="84" textAnchor="middle" fontFamily={MONO} fontSize="14" fontWeight="700" fill={ACCENT} letterSpacing="4">
            9400.00
          </text>
        </g>
      );

    case "text-wrap":
      return (
        <g>
          {/* Subtle ragged ghost above */}
          <rect x="38" y="18" width="164" height="5" rx="2.5" fill={INK} fillOpacity="0.16" />
          <rect x="38" y="28" width="28" height="5" rx="2.5" fill={INK} fillOpacity="0.16" />
          <line x1="34" y1="44" x2="206" y2="44" stroke={INK} strokeOpacity="0.12" strokeWidth="1.25" />
          {/* Balanced equal-length headline bars */}
          <path d="M 54 56 H 48 V 88 H 54" fill="none" stroke={ACCENT} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 186 56 H 192 V 88 H 186" fill="none" stroke={ACCENT} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="62" y="60" width="116" height="7" rx="3.5" fill={INK} fillOpacity="0.85" />
          <rect x="64" y="75" width="112" height="7" rx="3.5" fill={INK} fillOpacity="0.85" />
        </g>
      );

    case "hairline-border":
      return (
        <g>
          {/* Two subtle neutral surfaces */}
          <rect x="28" y="14" width="184" height="84" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <path d="M 34 14 H 206 A 6 6 0 0 1 212 20 V 56 H 28 V 20 A 6 6 0 0 1 34 14 Z" fill={LIGHT} />
          {/* Crisp 1px rule */}
          <line x1="28" y1="56" x2="212" y2="56" stroke={INK} strokeOpacity="0.45" strokeWidth="1" />
          {/* Magnified loupe */}
          <circle cx="144" cy="56" r="24" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <path d="M 120 56 A 24 24 0 0 1 168 56 Z" fill={LIGHT} />
          <line x1="120" y1="56" x2="168" y2="56" stroke={ACCENT} strokeWidth="1.25" />
          <text x="144" y="48" textAnchor="middle" fontFamily={MONO} fontSize="9.5" fontWeight="700" fill={ACCENT}>
            1px
          </text>
        </g>
      );

    case "elevation":
      return (
        <g>
          {/* Level 0: flat */}
          <rect x="30" y="34" width="48" height="52" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <rect x="40" y="56" width="28" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Level 1: medium shadow */}
          <rect x="96" y="32" width="48" height="52" rx="5" fill={INK} fillOpacity="0.12" />
          <rect x="96" y="27" width="48" height="52" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" />
          <rect x="106" y="49" width="28" height="4" rx="2" fill={INK} fillOpacity="0.55" />
          {/* Level 2: deep layered shadows */}
          <rect x="162" y="32" width="48" height="52" rx="5" fill={INK} fillOpacity="0.08" />
          <rect x="162" y="26" width="48" height="52" rx="5" fill={INK} fillOpacity="0.12" />
          <rect x="162" y="19" width="48" height="52" rx="5" fill={PAPER} stroke={ACCENT} strokeWidth="1.5" />
          <rect x="172" y="41" width="28" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
        </g>
      );

    case "contrast-surface":
      return (
        <g>
          {/* Dark ink Aa on paper */}
          <rect x="28" y="16" width="106" height="80" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.35" />
          <text x="81" y="69" textAnchor="middle" fontFamily={MONO} fontSize="34" fontWeight="700" fill={INK} fillOpacity="0.85">
            Aa
          </text>
          {/* 4.5:1 pass gauge */}
          <text x="148" y="38" fontFamily={MONO} fontSize="13" fontWeight="700" fill={INK} fillOpacity="0.85">
            4.5:1
          </text>
          <rect x="148" y="48" width="64" height="8" rx="4" fill={INK} fillOpacity="0.12" />
          <rect x="148" y="48" width="52" height="8" rx="4" fill={OK} />
          <rect x="148" y="66" width="46" height="22" rx="4" fill={OK} fillOpacity="0.16" stroke={OK} strokeWidth="1.25" />
          <text x="171" y="81" textAnchor="middle" fontFamily={MONO} fontSize="10.5" fontWeight="700" fill={OK}>
            AA
          </text>
        </g>
      );

    case "focus-ring":
      return (
        <g>
          {/* 2px offset accent focus outline */}
          <rect x="61" y="31" width="118" height="50" rx="9" fill="none" stroke={ACCENT} strokeWidth="2" />
          {/* Interactive button */}
          <rect x="67" y="37" width="106" height="38" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <rect x="92" y="53.5" width="56" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          {/* Subtle offset callout */}
          <line x1="184" y1="31" x2="192" y2="31" stroke={ACCENT} strokeWidth="1.25" />
          <line x1="184" y1="37" x2="192" y2="37" stroke={ACCENT} strokeWidth="1.25" />
          <line x1="188" y1="31" x2="188" y2="37" stroke={ACCENT} strokeWidth="1.25" />
        </g>
      );

    case "radius-nesting":
      return (
        <g>
          {/* Outer rounded card (R = 18) */}
          <rect x="44" y="14" width="152" height="84" rx="18" fill={LIGHT} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Inner rounded panel (r = 10, pad = 8) */}
          <rect x="54" y="24" width="132" height="64" rx="10" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          {/* Concentric corner arcs + shared center */}
          <path d="M 44 32 A 18 18 0 0 1 62 14" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" />
          <path d="M 54 34 A 10 10 0 0 1 64 24" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" />
          <circle cx="64" cy="34" r="2.75" fill={ACCENT} />
          <line x1="64" y1="34" x2="49" y2="21" stroke={ACCENT} strokeWidth="1.25" strokeDasharray="2 2" />
          {/* Subtle inner bars */}
          <rect x="78" y="48" width="64" height="5" rx="2.5" fill={INK} fillOpacity="0.55" />
          <rect x="78" y="59" width="44" height="4" rx="2" fill={INK} fillOpacity="0.22" />
        </g>
      );

    /* =====================================================================
     * Interaction, Affordance, and Accessibility (5)
     * ===================================================================== */
    case "affordance":
      return (
        <g>
          {/* Raised button press depth plinth */}
          <rect x="64" y="38" width="108" height="38" rx="6" fill={INK} fillOpacity="0.22" />
          {/* Top tactile surface */}
          <rect x="64" y="32" width="108" height="38" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.85" strokeWidth="1.35" />
          <rect x="88" y="48.5" width="52" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          {/* Crisp pointer cursor */}
          <path
            d="M 154 54 L 154 84 L 162 76 L 168 87 L 173 84 L 167 73 L 177 73 Z"
            fill={ACCENT}
            stroke={PAPER}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>
      );

    case "touch-target":
      return (
        <g>
          {/* Dashed 44x44 hit-area ring */}
          <rect x="86" y="22" width="68" height="68" rx="10" fill={ACCENT} fillOpacity="0.1" stroke={ACCENT} strokeWidth="1.4" strokeDasharray="4 3" />
          {/* Centered visual button */}
          <rect x="106" y="42" width="28" height="28" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.85" strokeWidth="1.35" />
          <path d="M 120 50 V 62 M 114 56 H 126" stroke={INK} strokeOpacity="0.85" strokeWidth="1.6" strokeLinecap="round" />
          {/* 44px dimension caliper */}
          <line x1="164" y1="22" x2="164" y2="90" stroke={ACCENT} strokeWidth="1.25" />
          <line x1="160" y1="22" x2="168" y2="22" stroke={ACCENT} strokeWidth="1.25" />
          <line x1="160" y1="90" x2="168" y2="90" stroke={ACCENT} strokeWidth="1.25" />
          <text x="174" y="60" fontFamily={MONO} fontSize="10.5" fontWeight="700" fill={ACCENT}>
            44px
          </text>
        </g>
      );

    case "focus-trap":
      return (
        <g>
          {/* Confined dialog box */}
          <rect x="44" y="14" width="152" height="84" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          {/* 3 focusable controls */}
          <rect x="58" y="26" width="52" height="16" rx="4" fill={LIGHT} stroke={INK} strokeOpacity="0.45" strokeWidth="1.25" />
          <rect x="166" y="26" width="16" height="16" rx="4" fill={LIGHT} stroke={INK} strokeOpacity="0.45" strokeWidth="1.25" />
          <rect x="130" y="68" width="52" height="16" rx="4" fill={ACCENT} fillOpacity="0.16" stroke={ACCENT} strokeWidth="1.4" />
          {/* Looping Tab-cycle arrows strictly inside bounds */}
          <path d="M 114 34 H 160" fill="none" stroke={ACCENT} strokeWidth="1.35" strokeDasharray="3 2" />
          <path d="M 156 30.5 L 161 34 L 156 37.5" fill="none" stroke={ACCENT} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 174 46 V 63" fill="none" stroke={ACCENT} strokeWidth="1.35" strokeDasharray="3 2" />
          <path d="M 170.5 59 L 174 64 L 177.5 59" fill="none" stroke={ACCENT} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 126 76 H 84 V 47" fill="none" stroke={ACCENT} strokeWidth="1.35" strokeDasharray="3 2" />
          <path d="M 80.5 51 L 84 46 L 87.5 51" fill="none" stroke={ACCENT} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "keyboard-roving":
      return (
        <g>
          {/* 3 horizontal options */}
          <rect x="34" y="24" width="48" height="34" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="46" y="39" width="24" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Active focus-ring option */}
          <rect x="93" y="21" width="54" height="40" rx="7" fill="none" stroke={ACCENT} strokeWidth="1.75" />
          <rect x="96" y="24" width="48" height="34" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" />
          <rect x="108" y="39" width="24" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="158" y="24" width="48" height="34" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="170" y="39" width="24" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* ← → arrow indicators */}
          <rect x="84" y="74" width="26" height="20" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <path d="M 101 84 H 93 M 96.5 80.5 L 93 84 L 96.5 87.5" fill="none" stroke={ACCENT} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="130" y="74" width="26" height="20" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.25" />
          <path d="M 139 84 H 147 M 143.5 80.5 L 147 84 L 143.5 87.5" fill="none" stroke={ACCENT} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "destructive-guard":
      return (
        <g>
          {/* Two-step confirm bar */}
          <rect x="24" y="32" width="192" height="48" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Step 1: Warning prompt */}
          <path d="M 46 47 L 54 62 H 38 Z" fill={ACCENT} fillOpacity="0.16" stroke={ACCENT} strokeWidth="1.4" strokeLinejoin="round" />
          <line x1="46" y1="53" x2="46" y2="57" stroke={ACCENT} strokeWidth="1.4" strokeLinecap="round" />
          <rect x="64" y="50" width="44" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <rect x="64" y="59" width="32" height="3.5" rx="1.75" fill={INK} fillOpacity="0.22" />
          {/* Step 2: Cancel + Confirm destructive button */}
          <rect x="120" y="45" width="32" height="22" rx="4" fill={LIGHT} stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          <rect x="158" y="45" width="46" height="22" rx="4" fill={ACCENT} />
          <rect x="169" y="54" width="24" height="4" rx="2" fill={PAPER} />
        </g>
      );

    /* =====================================================================
     * Visual Defects & vlint Lint Taxonomy (14): Failure in var(--err)
     * ===================================================================== */
    case "defect-page-scroll":
      return (
        <g>
          {/* Viewport frame */}
          <rect x="28" y="14" width="136" height="82" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Right viewport clip boundary */}
          <line x1="164" y1="8" x2="164" y2="104" stroke={ERR} strokeWidth="1.5" strokeDasharray="4 3" />
          {/* Element breaking past right edge */}
          <rect x="92" y="36" width="72" height="34" rx="4" fill={INK} fillOpacity="0.12" stroke={INK} strokeOpacity="0.45" strokeWidth="1.25" />
          <path
            d="M 164 36 H 208 A 4 4 0 0 1 212 40 V 66 A 4 4 0 0 1 208 70 H 164 Z"
            fill={`url(#${errHatchId})`}
            stroke={ERR}
            strokeWidth="1.5"
          />
          {/* Horizontal overflow arrow */}
          <path d="M 172 84 H 206 M 201 80 L 206 84 L 201 88" fill="none" stroke={ERR} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "defect-cut-off":
      return (
        <g>
          {/* Container box */}
          <rect x="38" y="22" width="122" height="68" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          <rect x="52" y="38" width="72" height="5" rx="2.5" fill={INK} fillOpacity="0.22" />
          {/* Clipped bar + severed ghost past shear wall */}
          <rect x="52" y="52" width="108" height="10" rx="2" fill={INK} fillOpacity="0.85" />
          <rect x="160" y="52" width="38" height="10" rx="2" fill={ERR} fillOpacity="0.16" stroke={ERR} strokeWidth="1.35" strokeDasharray="3 2" />
          <rect x="52" y="70" width="56" height="4.5" rx="2.25" fill={INK} fillOpacity="0.22" />
          {/* Red shear line */}
          <line x1="160" y1="14" x2="160" y2="98" stroke={ERR} strokeWidth="2" />
        </g>
      );

    case "defect-spill":
      return (
        <g>
          {/* Container box */}
          <rect x="38" y="20" width="118" height="72" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          <rect x="50" y="34" width="64" height="5" rx="2.5" fill={INK} fillOpacity="0.55" />
          {/* Spilling line */}
          <rect x="50" y="51" width="106" height="7" rx="3.5" fill={INK} fillOpacity="0.85" />
          <rect x="156" y="51" width="50" height="7" rx="3.5" fill={ERR} />
          <rect x="50" y="68" width="78" height="4.5" rx="2.25" fill={INK} fillOpacity="0.22" />
          {/* Spill callout dot */}
          <circle cx="206" cy="54.5" r="3.5" fill={ERR} />
        </g>
      );

    case "defect-overlap":
      return (
        <g>
          {/* Block A */}
          <rect x="40" y="22" width="114" height="40" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <rect x="52" y="36" width="62" height="5" rx="2.5" fill={INK} fillOpacity="0.55" />
          {/* Block B */}
          <rect x="86" y="46" width="114" height="40" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <rect x="128" y="67" width="60" height="5" rx="2.5" fill={INK} fillOpacity="0.55" />
          {/* Red hatched collision zone */}
          <rect x="86" y="46" width="68" height="16" fill={`url(#${errHatchId})`} stroke={ERR} strokeWidth="1.5" />
        </g>
      );

    case "defect-off-center":
      return (
        <g>
          {/* Row frame + horizontal midline */}
          <rect x="34" y="26" width="172" height="60" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.35" strokeWidth="1.35" />
          <line x1="26" y1="56" x2="214" y2="56" stroke={INK} strokeOpacity="0.25" strokeWidth="1.25" strokeDasharray="3 3" />
          {/* Centered text bar */}
          <rect x="98" y="52.5" width="90" height="7" rx="3.5" fill={INK} fillOpacity="0.85" />
          {/* Off-center icon shifted visibly upward */}
          <rect x="52" y="34" width="20" height="20" rx="4" fill={ERR} fillOpacity="0.16" stroke={ERR} strokeWidth="1.5" />
          {/* Red vertical delta arrow */}
          <line x1="82" y1="44" x2="82" y2="56" stroke={ERR} strokeWidth="1.5" />
          <path d="M 79 47 L 82 43 L 85 47 M 79 53 L 82 57 L 85 53" fill="none" stroke={ERR} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "defect-uneven-gutter":
      return (
        <g>
          {/* Outer frame */}
          <rect x="42" y="12" width="156" height="88" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Off-balance inner bar */}
          <rect x="64" y="24" width="112" height="22" rx="4" fill={INK} fillOpacity="0.16" stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" />
          {/* Small top caliper */}
          <line x1="120" y1="12" x2="120" y2="24" stroke={ERR} strokeWidth="1.6" />
          <line x1="114" y1="12" x2="126" y2="12" stroke={ERR} strokeWidth="1.35" />
          <line x1="114" y1="24" x2="126" y2="24" stroke={ERR} strokeWidth="1.35" />
          {/* Huge bottom caliper */}
          <line x1="120" y1="46" x2="120" y2="100" stroke={ERR} strokeWidth="1.6" strokeDasharray="3 2" />
          <line x1="114" y1="46" x2="126" y2="46" stroke={ERR} strokeWidth="1.35" />
          <line x1="114" y1="100" x2="126" y2="100" stroke={ERR} strokeWidth="1.35" />
          <text x="136" y="77" fontFamily={MONO} fontSize="11" fontWeight="700" fill={ERR}>
            ≠
          </text>
        </g>
      );

    case "defect-edge-sliver":
      return (
        <g>
          {/* Viewport */}
          <rect x="36" y="10" width="168" height="92" rx="6" fill={LIGHT} stroke={INK} strokeOpacity="0.45" strokeWidth="1.35" />
          {/* Bottom panel stopping short */}
          <rect x="37" y="44" width="166" height="48" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.25" />
          <rect x="52" y="58" width="76" height="5" rx="2.5" fill={INK} fillOpacity="0.55" />
          <rect x="52" y="69" width="54" height="4" rx="2" fill={INK} fillOpacity="0.22" />
          {/* Red sliver strip at bottom */}
          <path d="M 37 93 H 203 V 97 A 5 5 0 0 1 198 101 H 42 A 5 5 0 0 1 37 97 Z" fill={ERR} />
        </g>
      );

    case "defect-covered":
      return (
        <g>
          {/* Target button */}
          <rect x="44" y="38" width="108" height="36" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.85" strokeWidth="1.35" />
          <rect x="60" y="53.5" width="54" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
          {/* Hatched overlay blocking center of button */}
          <rect x="102" y="18" width="92" height="76" rx="5" fill={`url(#${errHatchId})`} stroke={ERR} strokeWidth="1.5" />
          {/* Blocked click marker */}
          <circle cx="126" cy="56" r="9" fill={PAPER} stroke={ERR} strokeWidth="1.5" />
          <path d="M 122.5 52.5 L 129.5 59.5 M 129.5 52.5 L 122.5 59.5" stroke={ERR} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );

    case "defect-contrast":
      return (
        <g>
          {/* Show the failing pair as adjacent swatches so every label stays legible. */}
          <rect x="28" y="16" width="106" height="80" rx="6" fill="#ffffff" />
          <path d="M 81 16 H 128 Q 134 16 134 22 V 90 Q 134 96 128 96 H 81 Z" fill="#b3b3b3" />
          <rect x="28" y="16" width="106" height="80" rx="6" fill="none" stroke={INK} strokeOpacity="0.22" strokeWidth="1.25" />
          {/* Red 2.1:1 fail bar */}
          <text x="148" y="38" fontFamily={MONO} fontSize="13" fontWeight="700" fill={ERR}>
            2.1:1
          </text>
          <rect x="148" y="48" width="64" height="8" rx="4" fill={INK} fillOpacity="0.12" />
          <rect x="148" y="48" width="22" height="8" rx="4" fill={ERR} />
          <rect x="148" y="66" width="50" height="22" rx="4" fill={ERR} fillOpacity="0.14" stroke={ERR} strokeWidth="1.25" />
          <text x="173" y="81" textAnchor="middle" fontFamily={MONO} fontSize="10" fontWeight="700" fill={INK}>
            FAIL
          </text>
        </g>
      );

    case "defect-small-target":
      return (
        <g>
          {/* Colliding 44px hit bounds */}
          <rect x="80" y="32" width="48" height="48" rx="8" fill="none" stroke={ERR} strokeOpacity="0.6" strokeWidth="1.25" strokeDasharray="3 3" />
          <rect x="112" y="32" width="48" height="48" rx="8" fill="none" stroke={ERR} strokeOpacity="0.6" strokeWidth="1.25" strokeDasharray="3 3" />
          {/* Overlap highlight */}
          <rect x="112" y="32" width="16" height="48" fill={`url(#${errHatchId})`} />
          {/* Two tiny cramped target squares */}
          <rect x="97" y="49" width="14" height="14" rx="3" fill={PAPER} stroke={INK} strokeOpacity="0.85" strokeWidth="1.35" />
          <rect x="129" y="49" width="14" height="14" rx="3" fill={PAPER} stroke={INK} strokeOpacity="0.85" strokeWidth="1.35" />
          {/* Collision mark */}
          <path d="M 117 53 L 123 59 M 123 53 L 117 59" stroke={ERR} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );

    case "defect-no-name":
      return (
        <g>
          {/* Empty unlabeled icon button */}
          <rect x="96" y="30" width="48" height="48" rx="8" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <line x1="110" y1="47" x2="130" y2="47" stroke={INK} strokeOpacity="0.85" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="110" y1="54" x2="130" y2="54" stroke={INK} strokeOpacity="0.85" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="110" y1="61" x2="130" y2="61" stroke={INK} strokeOpacity="0.85" strokeWidth="1.6" strokeLinecap="round" />
          {/* Red ? badge */}
          <circle cx="144" cy="30" r="11" fill={ERR} />
          <text x="144" y="34.5" textAnchor="middle" fontFamily={MONO} fontSize="13" fontWeight="700" fill={PAPER}>
            ?
          </text>
          {/* Empty accessible-name slot */}
          <rect x="92" y="86" width="56" height="12" rx="4" fill="none" stroke={ERR} strokeOpacity="0.7" strokeWidth="1.25" strokeDasharray="3 2" />
        </g>
      );

    case "defect-image":
      return (
        <g>
          {/* Horizontally distorted image frame */}
          <rect x="30" y="28" width="180" height="56" rx="5" fill={PAPER} stroke={ERR} strokeWidth="1.5" />
          {/* Stretched oval sun & flattened mountains */}
          <ellipse cx="76" cy="45" rx="19" ry="7" fill={ERR} fillOpacity="0.22" stroke={ERR} strokeWidth="1.25" />
          <path d="M 38 78 L 106 54 L 146 69 L 176 58 L 204 78 Z" fill={INK} fillOpacity="0.14" stroke={INK} strokeOpacity="0.45" strokeWidth="1.25" strokeLinejoin="round" />
          {/* Stretch arrows */}
          <path d="M 16 56 H 26 M 20 52 L 16 56 L 20 60" fill="none" stroke={ERR} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 214 56 H 224 M 220 52 L 224 56 L 220 60" fill="none" stroke={ERR} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "defect-combobox":
      return (
        <g>
          {/* Combobox input */}
          <rect x="44" y="14" width="152" height="24" rx="5" fill={PAPER} stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" />
          <rect x="54" y="23.5" width="56" height="4.5" rx="2.25" fill={INK} fillOpacity="0.85" />
          <path d="M 180 24 L 184 28 L 188 24" fill="none" stroke={INK} strokeOpacity="0.55" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          {/* Broken dashed link */}
          <line x1="120" y1="38" x2="120" y2="58" stroke={ERR} strokeWidth="1.4" strokeDasharray="3 3" />
          <circle cx="120" cy="48" r="6" fill={PAPER} stroke={ERR} strokeWidth="1.35" />
          <path d="M 117.5 45.5 L 122.5 50.5 M 122.5 45.5 L 117.5 50.5" stroke={ERR} strokeWidth="1.4" strokeLinecap="round" />
          {/* Missing popup ghost */}
          <rect x="44" y="58" width="152" height="40" rx="5" fill={ERR} fillOpacity="0.06" stroke={ERR} strokeWidth="1.35" strokeDasharray="4 4" />
        </g>
      );

    case "defect-cls":
      return (
        <g>
          {/* Viewport frame */}
          <rect x="42" y="10" width="156" height="92" rx="6" fill={PAPER} stroke={INK} strokeOpacity="0.3" strokeWidth="1.25" />
          {/* Late-injected block pushing layout down */}
          <rect x="54" y="18" width="132" height="22" rx="4" fill={ERR} fillOpacity="0.15" stroke={ERR} strokeWidth="1.35" strokeDasharray="4 3" />
          {/* Downward red shift arrow */}
          <line x1="120" y1="43" x2="120" y2="62" stroke={ERR} strokeWidth="1.75" />
          <path d="M 115 57 L 120 63 L 125 57" fill="none" stroke={ERR} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          {/* Displaced content block */}
          <rect x="54" y="67" width="132" height="26" rx="4" fill={PAPER} stroke={INK} strokeOpacity="0.85" strokeWidth="1.35" />
          <rect x="66" y="77.5" width="76" height="5" rx="2.5" fill={INK} fillOpacity="0.85" />
        </g>
      );

    default:
      return assertNever(kind);
  }
}

const HATCH_KINDS: ReadonlySet<VocabSpecimenKind> = new Set<VocabSpecimenKind>([
  "defect-page-scroll",
  "defect-overlap",
  "defect-covered",
  "defect-small-target",
]);

export function VocabCardGlyph({ kind }: { readonly kind: VocabSpecimenKind }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const errHatchId = `vv-err-hatch-${uid}`;
  const needsHatch = HATCH_KINDS.has(kind);

  return (
    <svg
      viewBox="0 0 240 112"
      width="240"
      height="112"
      aria-hidden="true"
      className="vv-glyph-svg"
    >
      {needsHatch ? (
        <defs>
          <pattern
            id={errHatchId}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill={ERR} fillOpacity="0.1" />
            <line x1="0" y1="0" x2="0" y2="6" stroke={ERR} strokeOpacity="0.55" strokeWidth="1.5" />
          </pattern>
        </defs>
      ) : null}
      {renderGlyphBody(kind, errHatchId)}
    </svg>
  );
}
