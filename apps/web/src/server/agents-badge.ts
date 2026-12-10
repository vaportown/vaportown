// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export type AgentsBadgeTheme = "dark" | "paper";

export interface AgentsBadgeParams {
  readonly tokens: number;
  readonly stack: string;
  readonly theme: AgentsBadgeTheme;
}

function escapeXml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function parseAgentsBadgeParams(searchParams: URLSearchParams): AgentsBadgeParams {
  const rawTokens = searchParams.get("tokens");
  const parsedTokens = rawTokens && rawTokens.trim() !== "" ? Number(rawTokens) : 480;
  const tokens = Number.isFinite(parsedTokens)
    ? Math.min(99_999, Math.max(10, Math.round(parsedTokens)))
    : 480;

  const rawStack = (searchParams.get("stack") ?? "Claude + Codex + Antigravity")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 34);
  const stack = rawStack || "Claude + Codex + Antigravity";

  const theme: AgentsBadgeTheme = searchParams.get("theme") === "paper" ? "paper" : "dark";
  return { tokens, stack, theme };
}

export function renderAgentsBadgeSvg(params: AgentsBadgeParams): string {
  const isPaper = params.theme === "paper";
  const leftBg = isPaper ? "#ebe8df" : "#181816";
  const rightBg = isPaper ? "#fbfaf6" : "#22221f";
  const stroke = isPaper ? "#cfc9bc" : "#34342f";
  const fgPrimary = isPaper ? "#181816" : "#f2f2f0";
  const fgMuted = isPaper ? "#57554f" : "#b8b8b0";
  const accent = isPaper ? "#c94a1c" : "#e85d2a";

  const tokenText = `~${params.tokens.toLocaleString("en-US")} tok`;
  const rightText = `${tokenText} · ${params.stack}`;
  const leftWidth = 104;
  const rightWidth = Math.max(150, Math.round(rightText.length * 6.7 + 26));
  const totalWidth = leftWidth + rightWidth;
  const font = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  const aria = escapeXml(`AGENTS.md portable instructions: ${tokenText}, ${params.stack}`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="28" viewBox="0 0 ${totalWidth} 28" role="img" aria-label="${aria}">
  <rect x="0.5" y="0.5" width="${totalWidth - 1}" height="27" rx="6" fill="${rightBg}" stroke="${stroke}" stroke-width="1" />
  <path d="M6.5 0.5 H${leftWidth} V27.5 H6.5 A6 6 0 0 1 0.5 21.5 V6.5 A6 6 0 0 1 6.5 0.5 Z" fill="${leftBg}" />
  <line x1="${leftWidth}" y1="1" x2="${leftWidth}" y2="27" stroke="${stroke}" stroke-width="1" />
  <circle cx="13" cy="14" r="3" fill="${accent}" />
  <text x="22" y="18" font-family="${font}" font-size="11" font-weight="700" fill="${fgPrimary}">AGENTS.md</text>
  <text x="${leftWidth + 11}" y="18" font-family="${font}" font-size="11" font-weight="600" fill="${accent}">${escapeXml(tokenText)}</text>
  <text x="${leftWidth + 16 + Math.round(tokenText.length * 6.7)}" y="18" font-family="${font}" font-size="10.5" fill="${fgMuted}">· ${escapeXml(params.stack)}</text>
</svg>
`;
}

export function handleAgentsBadgeRequest(request: Request): Response {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const url = new URL(request.url);
  const params = parseAgentsBadgeParams(url.searchParams);
  const svg = renderAgentsBadgeSvg(params);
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
