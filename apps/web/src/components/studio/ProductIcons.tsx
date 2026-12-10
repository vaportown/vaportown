// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, useMemo } from "react";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
  renderVaporIcon,
} from "../../lib/vapor-icon";

/**
 * 1. Canonical Vapor Icon (Obsidian Wisp) — pure Euler Spiral on matte obsidian black.
 */
export function VaporCanonicalTile({ size = 160 }: { readonly size?: number }) {
  const uid = useId().replace(/:/g, "");
  const rendered = useMemo(
    () => renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS, `canon-${uid}`),
    [uid],
  );
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Vapor canonical icon: Obsidian Wisp"
      className="studio-icon-svg"
    >
      <defs>
        <linearGradient id={`obs-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1c1d20" />
          <stop offset="100%" stopColor="#0f1012" />
        </linearGradient>
        {rendered.wisps.map((w, idx) =>
          rendered.cutoutWidth > 0.05 && w.cuts.length > 0 ? (
            <mask key={w.id} id={`obs-m-${uid}-${idx}`} maskUnits="userSpaceOnUse">
              <rect x="-10" y="-10" width="120" height="120" fill="white" />
              {w.cuts.map((cut, cIdx) => {
                const cutter = rendered.wisps[cut.cutterIndex];
                if (!cutter?.d) return null;
                return (
                  <path
                    key={cIdx}
                    d={cutter.d}
                    fill="black"
                    stroke="black"
                    strokeWidth={rendered.cutoutWidth * 2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                );
              })}
            </mask>
          ) : null,
        )}
      </defs>
      <rect width="100" height="100" fill={`url(#obs-bg-${uid})`} />
      <g transform="translate(11 11) scale(0.78)">
        {rendered.wisps.map((w, idx) => (
          <path
            key={w.id}
            d={w.d}
            fill="#f2f2f0"
            mask={
              rendered.cutoutWidth > 0.05 && w.cuts.length > 0
                ? `url(#obs-m-${uid}-${idx})`
                : undefined
            }
          />
        ))}
      </g>
    </svg>
  );
}

/**
 * 2. Vapor Browser Icon — Monochrome white-on-black Navigator horizon:
 *    flat black sky with no gradient, crisp monochrome starfield & comet streak,
 *    curved pitch-black horizon globe with crisp white rim, and the canonical white
 *    Vapor Euler spiral rising seamlessly out of the white horizon border.
 */
export function VaporBrowserIcon({ size = 160 }: { readonly size?: number }) {
  const uid = useId().replace(/:/g, "");
  const rendered = useMemo(
    () => renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS, `vb-${uid}`),
    [uid],
  );

  const stars: readonly [number, number, number, number][] = [
    [13, 14, 0.9, 0.92],
    [25, 9, 0.58, 0.68],
    [39, 16, 0.68, 0.78],
    [76, 12, 0.98, 0.96],
    [87, 21, 0.68, 0.82],
    [16, 33, 0.62, 0.72],
    [84, 38, 0.72, 0.78],
    [22, 51, 0.58, 0.62],
    [79, 53, 0.52, 0.56],
    [66, 22, 0.52, 0.65],
    [31, 25, 0.48, 0.54],
  ];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Vapor Browser icon: solid black sky with white stars, curved black globe, crisp white horizon rim, and white Vapor mark"
      className="studio-icon-svg"
    >
      <defs>
        {/* Clip above the black planet interior so the white wisps merge flush into the white rim */}
        <mask id={`ns-above-globe-${uid}`} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="100" height="100" fill="white" />
          <circle cx="50" cy="144" r="69.2" fill="black" />
        </mask>

        {/* Canonical Vapor Euler knockout masks */}
        {rendered.wisps.map((w, idx) =>
          rendered.cutoutWidth > 0.05 && w.cuts.length > 0 ? (
            <mask key={w.id} id={`ns-m-${uid}-${idx}`} maskUnits="userSpaceOnUse">
              <rect x="-10" y="-10" width="120" height="120" fill="white" />
              {w.cuts.map((cut, cIdx) => {
                const cutter = rendered.wisps[cut.cutterIndex];
                if (!cutter?.d) return null;
                return (
                  <path
                    key={cIdx}
                    d={cutter.d}
                    fill="black"
                    stroke="black"
                    strokeWidth={rendered.cutoutWidth * 2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                );
              })}
            </mask>
          ) : null,
        )}
      </defs>

      {/* Solid flat black sky (no gradient) */}
      <rect width="100" height="100" fill="#090a0c" />

      {/* Monochrome white starfield and crisp diagonal comet */}
      {stars.map(([x, y, r, o], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#f2f2f0" opacity={o} />
      ))}
      <polygon
        points="67.2,11.2 86.4,26.5 85.4,27.7"
        fill="#f2f2f0"
        opacity="0.72"
      />
      <circle cx="86" cy="27" r="1.25" fill="#ffffff" />

      {/* Flat black curved planet globe */}
      <circle cx="50" cy="144" r="70.2" fill="#090a0c" />

      {/* White Vapor Euler Spiral rising from and merging cleanly into the white horizon rim */}
      <g mask={`url(#ns-above-globe-${uid})`}>
        <g transform="translate(8 10) scale(0.84)">
          {rendered.wisps.map((w, idx) => (
            <path
              key={w.id}
              d={w.d}
              fill="#f2f2f0"
              mask={
                rendered.cutoutWidth > 0.05 && w.cuts.length > 0
                  ? `url(#ns-m-${uid}-${idx})`
                  : undefined
              }
            />
          ))}
        </g>
        {/* Crisp white curved horizon border seamlessly joined to the white Vapor base */}
        <circle
          cx="50"
          cy="144"
          r="70.2"
          fill="none"
          stroke="#f2f2f0"
          strokeWidth="2.6"
        />
      </g>
    </svg>
  );
}
