// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import { HARNESS_META, type CodingHarnessId } from "../data/harnesses";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
  renderVaporIcon,
} from "../lib/vapor-icon";

export type BadgeWindowId = "90d" | "30d" | "7d" | "mtd";
export type BadgeThemeId = "dark" | "paper";
type Client = (typeof HARNESS_META)[CodingHarnessId];
export type BadgeHarnessId = Client["binary"];

export interface TrailBadgeParams {
  readonly feeUsd: number;
  readonly theme: BadgeThemeId;
  readonly windowId: BadgeWindowId;
  readonly cacheHitPct: number;
  readonly spendUsd: number;
  readonly harnesses: readonly BadgeHarnessId[];
}

const WINDOW_LABELS: Readonly<Record<BadgeWindowId, string>> = {
  "7d": "7-DAY WINDOW",
  "30d": "30-DAY WINDOW",
  "90d": "90-DAY WINDOW",
  mtd: "MONTH TO DATE",
};

// spec[impl naming.harness.sense]
// Only labels from the client registry can reach the SVG.
const CLIENTS_BY_BINARY = new Map<string, Client>(
  Object.values(HARNESS_META).map(client => [client.binary, client]),
);

// Trail uses this list when the receipt has no client names.
const DEFAULT_HARNESSES: readonly BadgeHarnessId[] = ["claude", "codex", "agy"];

function clampFinite(raw: string | null, fallback: number, min: number, max: number): number {
  if (raw === null || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function parseTrailBadgeParams(searchParams: URLSearchParams): TrailBadgeParams {
  const spendUsd = clampFinite(searchParams.get("spend"), 2840, 0, 999_999);
  const feeUsd = clampFinite(searchParams.get("fee"), 200, 0, 99_999);
  const cacheHitPct = clampFinite(searchParams.get("cache"), 96.4, 0, 100);

  const rawWin = searchParams.get("window");
  const windowId: BadgeWindowId =
    rawWin === "7d" || rawWin === "30d" || rawWin === "90d" || rawWin === "mtd"
      ? rawWin
      : "30d";

  const rawTheme = searchParams.get("theme");
  const theme: BadgeThemeId = rawTheme === "paper" ? "paper" : "dark";

  const rawHarnesses = searchParams.get("h");
  const picked: BadgeHarnessId[] = [];
  if (rawHarnesses) {
    for (const token of rawHarnesses.split(",")) {
      const client = CLIENTS_BY_BINARY.get(token.trim().toLowerCase());
      if (client && !picked.includes(client.binary)) picked.push(client.binary);
    }
  }

  return {
    spendUsd,
    feeUsd,
    cacheHitPct,
    windowId,
    theme,
    harnesses: picked.length > 0 ? picked : DEFAULT_HARNESSES,
  };
}

function formatUsdCompact(amount: number): string {
  if (amount >= 10_000) {
    return `$${Math.round(amount).toLocaleString("en-US")}`;
  }
  if (amount >= 100) {
    return `$${Math.round(amount).toLocaleString("en-US")}`;
  }
  return `$${amount.toFixed(2)}`;
}

function formatFuelCompact(spendUsd: number): string {
  const fuel = Math.round(spendUsd * 100);
  return `${fuel.toLocaleString("en-US")} fuel`;
}

function formatMultiple(spendUsd: number, feeUsd: number): { value: string; sub: string } {
  if (feeUsd <= 0) {
    return { value: "API / Local", sub: "no fixed plan fee" };
  }
  const ratio = spendUsd / feeUsd;
  const formatted = ratio >= 10 ? `${ratio.toFixed(1)}x` : `${ratio.toFixed(2)}x`;
  return {
    value: formatted,
    sub: `on $${Math.round(feeUsd).toLocaleString("en-US")}/mo plan`,
  };
}

const EULER_MARK_INNER = renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS, "badge-euler")
  .svg.replace(/^<svg[^>]*>\n/, "")
  .replace(/\n<\/svg>$/, "");

export function renderTrailBadgeSvg(params: TrailBadgeParams): string {
  const isPaper = params.theme === "paper";
  const bgOuter = isPaper ? "#f4f2ec" : "#141414";
  const bgCard = isPaper ? "#fbfaf6" : "#191918";
  const stroke = isPaper ? "#d8d5cc" : "#2d2d2a";
  const rule = isPaper ? "#e4e1d8" : "#272724";
  const fgPrimary = isPaper ? "#181816" : "#f2f2f0";
  const fgMuted = isPaper ? "#63625c" : "#9e9e98";
  const fgSubtle = isPaper ? "#7a7871" : "#868680";
  const accent = "#e85d2a";

  const markSvg = EULER_MARK_INNER.replaceAll(
    'fill="currentColor"',
    `fill="${fgPrimary}"`,
  );

  const spendLabel = formatUsdCompact(params.spendUsd);
  const fuelLabel = formatFuelCompact(params.spendUsd);
  const multiple = formatMultiple(params.spendUsd, params.feeUsd);
  const cacheLabel = `${params.cacheHitPct.toFixed(1)}%`;
  const windowLabel = WINDOW_LABELS[params.windowId];
  const harnessFooter = params.harnesses.map((id) => CLIENTS_BY_BINARY.get(id)?.label).join(" · ");
  const font = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="148" viewBox="0 0 520 148" style="max-width:100%;height:auto" role="img" aria-label="Vapor Trail for ${harnessFooter}: ${spendLabel} API value for priced calls (${multiple.value}), ${cacheLabel} cache hit rate">
  <rect width="520" height="148" rx="10" fill="${bgOuter}" />
  <rect x="6" y="6" width="508" height="136" rx="7" fill="${bgCard}" stroke="${stroke}" stroke-width="1" />
  <line x1="20" y1="39" x2="500" y2="39" stroke="${rule}" stroke-width="1" />
  <line x1="20" y1="115" x2="500" y2="115" stroke="${rule}" stroke-width="1" />
  <line x1="196" y1="48" x2="196" y2="107" stroke="${rule}" stroke-width="1" />
  <line x1="358" y1="48" x2="358" y2="107" stroke="${rule}" stroke-width="1" />

  <g transform="translate(20 14) scale(0.20)">
    ${markSvg}
  </g>
  <text x="44" y="27" font-family="${font}" font-size="11.5" font-weight="700" fill="${fgPrimary}" letter-spacing="0.4">VAPOR TRAIL</text>
  <circle cx="139" cy="23" r="2.5" fill="${accent}" />
  <text x="148" y="27" font-family="${font}" font-size="10.5" font-weight="600" fill="${accent}">${windowLabel}</text>
  <text x="500" y="27" text-anchor="end" font-family="${font}" font-size="10.5" fill="${fgMuted}">models.dev cache-tier rates</text>

  <text x="20" y="59" font-family="${font}" font-size="10" fill="${fgMuted}">API VALUE · PRICED CALLS</text>
  <text x="20" y="84" font-family="${font}" font-size="21" font-weight="700" fill="${fgPrimary}">${spendLabel}</text>
  <text x="20" y="102" font-family="${font}" font-size="10" fill="${fgSubtle}">${fuelLabel}</text>

  <text x="212" y="59" font-family="${font}" font-size="10" fill="${fgMuted}">PLAN SUBSIDY</text>
  <text x="212" y="84" font-family="${font}" font-size="21" font-weight="700" fill="${accent}">${multiple.value}</text>
  <text x="212" y="102" font-family="${font}" font-size="10" fill="${fgSubtle}">${multiple.sub}</text>

  <text x="374" y="59" font-family="${font}" font-size="10" fill="${fgMuted}">PROMPT CACHE</text>
  <text x="374" y="84" font-family="${font}" font-size="21" font-weight="700" fill="${fgPrimary}">${cacheLabel}</text>
  <text x="374" y="102" font-family="${font}" font-size="10" fill="${fgSubtle}">warm prefix reads</text>

  <text x="20" y="131" font-family="${font}" font-size="10" fill="${fgSubtle}">${harnessFooter}</text>
  <text x="500" y="131" text-anchor="end" font-family="${font}" font-size="10" font-weight="600" fill="${fgMuted}">No prompts sent · vapor.town</text>
</svg>
`;
}

export function handleTrailBadgeRequest(request: Request): Response {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const url = new URL(request.url);
  const params = parseTrailBadgeParams(url.searchParams);
  const svg = renderTrailBadgeSvg(params);
  return new Response(method === "HEAD" ? null : svg, {
    status: 200,
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=86400",
      "access-control-allow-origin": "*",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
