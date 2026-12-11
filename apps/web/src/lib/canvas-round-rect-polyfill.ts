// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Spec-compliant fallback for `CanvasRenderingContext2D.prototype.roundRect`
 * (and `OffscreenCanvasRenderingContext2D` when present) for older Safari, iOS,
 * and embedded social WebViews (LinkedIn, Instagram, X) that lack native support.
 */

type RadiusInput = number | { readonly x?: number; readonly y?: number };
type RadiiInput = RadiusInput | Iterable<RadiusInput> | null;

interface CornerRadii {
  readonly x: number;
  readonly y: number;
}

/** Returns null when any radius coordinate is non-finite (WHATWG spec requires a silent no-op). */
function normalizeCorner(raw: RadiusInput | undefined): CornerRadii | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return null;
    if (raw < 0) throw new RangeError("Failed to execute 'roundRect': radii must be non-negative.");
    return { x: raw, y: raw };
  }
  if (raw && typeof raw === "object") {
    const x = raw.x === undefined ? 0 : raw.x;
    const y = raw.y === undefined ? 0 : raw.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (x < 0 || y < 0) throw new RangeError("Failed to execute 'roundRect': radii must be non-negative.");
    return { x, y };
  }
  return { x: 0, y: 0 };
}

export function drawRoundRectPath(
  ctx: Pick<
    CanvasRenderingContext2D,
    "moveTo" | "lineTo" | "quadraticCurveTo" | "closePath"
  >,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: RadiiInput = 0,
): void {
  if (![x, y, w, h].every(Number.isFinite)) return;

  let rawList: readonly (RadiusInput | undefined)[];
  if (radii === null || radii === undefined) {
    rawList = [0];
  } else if (
    typeof radii === "number" ||
    (typeof radii === "object" && !(Symbol.iterator in radii))
  ) {
    rawList = [radii as RadiusInput];
  } else {
    rawList = Array.from(radii as Iterable<RadiusInput>);
  }

  if (rawList.length === 0 || rawList.length > 4) {
    throw new RangeError("Failed to execute 'roundRect': radii must have between 1 and 4 elements.");
  }

  const list: CornerRadii[] = [];
  for (const item of rawList) {
    const corner = normalizeCorner(item);
    if (corner === null) return;
    list.push(corner);
  }

  let [tl, tr, br, bl] =
    list.length === 1
      ? [list[0]!, list[0]!, list[0]!, list[0]!]
      : list.length === 2
        ? [list[0]!, list[1]!, list[0]!, list[1]!]
        : list.length === 3
          ? [list[0]!, list[1]!, list[2]!, list[1]!]
          : [list[0]!, list[1]!, list[2]!, list[3]!];

  let left = x;
  let top = y;
  let width = w;
  let height = h;

  if (width < 0) {
    left += width;
    width = -width;
    [tl, tr, br, bl] = [tr, tl, bl, br];
  }
  if (height < 0) {
    top += height;
    height = -height;
    [tl, tr, br, bl] = [bl, br, tr, tl];
  }

  const scale = Math.min(
    1,
    tl.x + tr.x > 0 ? width / (tl.x + tr.x) : 1,
    bl.x + br.x > 0 ? width / (bl.x + br.x) : 1,
    tl.y + bl.y > 0 ? height / (tl.y + bl.y) : 1,
    tr.y + br.y > 0 ? height / (tr.y + br.y) : 1,
  );

  const tlx = tl.x * scale;
  const tly = tl.y * scale;
  const trx = tr.x * scale;
  const try_ = tr.y * scale;
  const brx = br.x * scale;
  const bry = br.y * scale;
  const blx = bl.x * scale;
  const bly = bl.y * scale;

  ctx.moveTo(left + tlx, top);
  ctx.lineTo(left + width - trx, top);
  if (trx > 0 || try_ > 0) {
    ctx.quadraticCurveTo(left + width, top, left + width, top + try_);
  }
  ctx.lineTo(left + width, top + height - bry);
  if (brx > 0 || bry > 0) {
    ctx.quadraticCurveTo(left + width, top + height, left + width - brx, top + height);
  }
  ctx.lineTo(left + blx, top + height);
  if (blx > 0 || bly > 0) {
    ctx.quadraticCurveTo(left, top + height, left, top + height - bly);
  }
  ctx.lineTo(left, top + tly);
  if (tlx > 0 || tly > 0) {
    ctx.quadraticCurveTo(left, top, left + tlx, top);
  }
  ctx.closePath();
}

function patchPrototype(proto: { roundRect?: unknown } | undefined): void {
  if (!proto || typeof proto.roundRect === "function") return;
  Object.defineProperty(proto, "roundRect", {
    configurable: true,
    enumerable: false,
    writable: true,
    value: function roundRect(
      this: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
      radii?: RadiiInput,
    ): void {
      drawRoundRectPath(this, x, y, w, h, radii);
    },
  });
}

export function installCanvasRoundRectPolyfill(): void {
  if (typeof globalThis === "undefined") return;
  const g = globalThis as unknown as {
    CanvasRenderingContext2D?: { prototype: { roundRect?: unknown } };
    OffscreenCanvasRenderingContext2D?: { prototype: { roundRect?: unknown } };
  };
  patchPrototype(g.CanvasRenderingContext2D?.prototype);
  patchPrototype(g.OffscreenCanvasRenderingContext2D?.prototype);
}
