// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface ParsedByteRange {
  readonly start: number;
  readonly end: number;
}

/**
 * Parses a single RFC 9110 `Range: bytes=...` header against a known total byte length.
 * Returns `"unsatisfiable"` for malformed or out-of-bounds ranges, or `null` when absent.
 */
export function parseByteRangeHeader(
  rangeHeader: string | null,
  totalLength: number,
): ParsedByteRange | "unsatisfiable" | null {
  if (!rangeHeader) return null;
  const trimmed = rangeHeader.trim();
  if (!trimmed.toLowerCase().startsWith("bytes=")) return "unsatisfiable";
  const spec = trimmed.slice(6).trim();
  // Multi-range requests are not needed for progressive MP4 playback; reject cleanly.
  if (!spec || spec.includes(",")) return "unsatisfiable";
  const dashIdx = spec.indexOf("-");
  if (dashIdx === -1) return "unsatisfiable";

  const startStr = spec.slice(0, dashIdx).trim();
  const endStr = spec.slice(dashIdx + 1).trim();

  if (totalLength <= 0) return "unsatisfiable";

  // Suffix range: bytes=-N (last N bytes)
  if (startStr === "") {
    if (!/^\d+$/.test(endStr)) return "unsatisfiable";
    const suffix = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return "unsatisfiable";
    const length = Math.min(suffix, totalLength);
    return { start: totalLength - length, end: totalLength - 1 };
  }

  if (!/^\d+$/.test(startStr)) return "unsatisfiable";
  const start = Number.parseInt(startStr, 10);
  if (!Number.isFinite(start) || start < 0 || start >= totalLength) {
    return "unsatisfiable";
  }

  if (endStr === "") {
    return { start, end: totalLength - 1 };
  }

  if (!/^\d+$/.test(endStr)) return "unsatisfiable";
  const rawEnd = Number.parseInt(endStr, 10);
  if (!Number.isFinite(rawEnd) || rawEnd < start) return "unsatisfiable";
  return { start, end: Math.min(rawEnd, totalLength - 1) };
}

/**
 * Serves a static media Response with RFC 9110 HTTP 206 Partial Content byte-range
 * support (`Accept-Ranges: bytes`, `Content-Range`, `Content-Length`) required by
 * Apple AVPlayer, Safari, and iMessage LinkPresentation (`og:video`).
 */
export async function serveByteRangeAsset(
  request: Request,
  assetRes: Response,
  fallbackContentType = "video/mp4",
): Promise<Response> {
  if (!assetRes.ok) return assetRes;

  const isHead = request.method.toUpperCase() === "HEAD";
  const bodyBytes = new Uint8Array(await assetRes.arrayBuffer());
  const total = bodyBytes.byteLength;

  const headers = new Headers(assetRes.headers);
  if (!headers.get("content-type")) {
    headers.set("content-type", fallbackContentType);
  }
  headers.set("accept-ranges", "bytes");
  headers.delete("content-encoding");

  const parsed = parseByteRangeHeader(request.headers.get("range"), total);
  if (parsed === "unsatisfiable") {
    headers.set("content-range", `bytes */${total}`);
    headers.set("content-length", "0");
    return new Response(null, { status: 416, headers });
  }

  if (parsed) {
    const slice = bodyBytes.subarray(parsed.start, parsed.end + 1);
    headers.set("content-range", `bytes ${parsed.start}-${parsed.end}/${total}`);
    headers.set("content-length", String(slice.byteLength));
    return new Response(isHead ? null : slice, { status: 206, headers });
  }

  headers.set("content-length", String(total));
  return new Response(isHead ? null : bodyBytes, { status: 200, headers });
}
