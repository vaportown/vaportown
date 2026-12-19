// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Distant scenery lives on one small pixel grid. Only a resize or a
// lighting change repaints it. The near cliff and foliage are 3D.
export function dice(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function coast(canvas: HTMLCanvasElement, night: boolean, portrait: boolean) {
  const rand = dice(591);
  const h = 360,
    w = Math.round((h * canvas.clientWidth) / Math.max(1, canvas.clientHeight));
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  const mx = Math.round(w * 0.243),
    my = night ? 95 : 148;
  const sea = 215;
  const box = (x: number, y: number, dx: number, dy: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(dx), Math.round(dy));
  };
  const disk = (x: number, y: number, r: number, color: string) => {
    for (let dy = -r; dy <= r; dy++) {
      const dx = Math.round(Math.sqrt(r * r - dy * dy));
      box(x - dx, y + dy, dx * 2 + 1, 1, color);
    }
  };
  const gradient = (y: number, to: number, colors: string[]) => {
    const grad = g.createLinearGradient(0, y, 0, to);
    colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
    g.fillStyle = grad;
    g.fillRect(0, y, w, to - y);
  };
  gradient(
    0,
    sea,
    night
      ? ["#0c162e", "#243667", "#426599", "#71a4bc", "#9dbcc9"]
      : ["#282748", "#474371", "#956588", "#ec8882", "#ffb276", "#ffdc96", "#ffe7a6"],
  );
  const glow = (x: number, y: number, r: number, colors: string[]) => {
    const halo = g.createRadialGradient(x, y, 0, x, y, r);
    colors.forEach((c, i) => halo.addColorStop(i / (colors.length - 1), c));
    g.fillStyle = halo;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  glow(mx, my, 148, night ? ["#bffaffac", "#7dcadb4f", "#3e4ebe00"] : ["#ffeb99ff", "#ffb0548c", "#ff825e00"]);
  for (let i = 0; i < w * 0.69; i++) {
    const x = rand() * w,
      y = rand() * rand() * 155;
    if (!night && y > 75) continue;
    const hi = rand() > 0.955;
    box(x, y, 1, 1, hi ? "#fff9dbee" : night ? "#d5f9ff86" : "#ffd3bd66");
    if (hi) {
      box(x - 1, y, 3, 1, "#ffe4be4a");
      box(x, y - 1, 1, 3, "#ffe4be4a");
    }
  }
  const radius = Math.round(Math.min(28, w * 0.083));
  disk(mx, my, radius, night ? "#dbf9fe" : "#fff6c0");
  disk(mx, my, radius - 3, night ? "#c4e6ef" : "#fffbd1");
  if (night) {
    for (let i = 0; i < 14; i++)
      disk(
        mx + (rand() - 0.5) * radius * 1.1,
        my + (rand() - 0.5) * radius * 1.2,
        Math.round(1 + rand() * 3),
        "#87b4c94f",
      );
  }
  function cloud(x: number, y: number, r: number, tall: number) {
    const a = Array.from(
      { length: 10 },
      () => [rand() * 0.8 + 0.1, 0.08 + rand() * 0.22, (0.1 + rand() * 0.9) * tall] as const,
    );
    const fade = night ? "#7189cb39" : y < 105 ? "#59406a66" : "#ec82804a";
    const edge = night ? "#9bbbe260" : "#ffb37599";
    for (let i = 0; i < r; i += 2) {
      const u = i / r;
      let z = 0;
      for (const [p, f, k] of a) z = Math.max(z, k * Math.sqrt(Math.max(0, 1 - ((u - p) / f) ** 2)));
      if (z < 0.1) continue;
      const limit = y + Math.floor(2.3 * Math.sin(u * 7) + rand() * 0.8);
      const height = Math.round(z * (0.85 + 0.15 * Math.sin(0.35 * i)) + rand() * 1.7);
      box(x + i, limit - height, 2, height, fade);
      if (height > 2) box(x + i, limit - 1, 2, 1, edge);
      if (height > 7) box(x + i, limit - 4, 2, 1, edge + "");
    }
  }
  for (let i = 0; i < w / 29; i++) {
    const x = rand() * (w + 110) - 95,
      y = 48 + rand() * 125;
    if (Math.abs(x + 55 - mx) < 50 && Math.abs(y - my) < 27) continue;
    cloud(x, y, 48 + rand() * 114, 4 + rand() * 18);
  }
  for (let i = 0; i < w * 0.64; i++) {
    const y = rand() * 150 + 46;
    box(
      rand() * w - 16,
      y,
      rand() * 36 + 2,
      rand() > 0.9 ? 2 : 1,
      night ? "#a4c1da30" : y > 110 ? "#ffe2a362" : "#ffb6a541",
    );
  }
  for (let i = 0; i < 7; i++)
    box(mx - 28 + rand() * 38, my + 8 + rand() * 20, 15 + rand() * 39, 1, night ? "#a1c4dd66" : "#ffbc7377");

  function pine(x: number, y: number, size: number, color: string) {
    box(x, y - size, 1, size, color);
    for (let i = 1; i < 6; i++) {
      const span = Math.round(size * 0.042 * i);
      box(x - span, y - size + (size * i) / 7, 2 * span + 1, Math.max(1, size / 7), color);
    }
  }
  // Successive headlands with fine scree and spruce silhouettes.
  for (let layer = 0; layer < 4; layer++) {
    const tone = (night ? ["#5575a3", "#344c7f", "#293762", "#1a2646"] : ["#d6827c", "#a15f76", "#694765", "#3a3557"])[
      layer
    ]!;
    let drift = 0;
    for (let i = 0; i < w; i++) {
      const u = i / w;
      drift = drift * 0.92 + rand() * 2.3 - 1;
      const ridge =
        8 * Math.sin(i * 0.048 + layer * 6.7) + 5 * Math.sin(i * 0.092 - layer) + 3 * Math.cos(i * 0.153 + 3 * layer);
      let z =
        (0.55 + Math.abs(u - 0.48)) * ((4 - layer) * 11 + ridge + drift + 11 * Math.sin(4.5 + u * 15 + layer * 4));
      z -= Math.max(0, 1 - Math.abs(u - 0.25) * 7) * (21 + 6 * layer);
      if (layer === 3) z = Math.max(24 - i * 0.24, 37 - (w - i) * 0.34) + Math.sin(i * 0.14) * 1.8 + drift * 0.48;
      z = Math.round(z);
      if (z <= 0) continue;
      box(i, sea - z, 1, z, tone);
      if (layer >= 2 && rand() < 0.67) pine(i, sea - z + 2, 2 + rand() * (layer * 1.7), tone);
      if (rand() < 0.12 && z > 6)
        box(i, sea - z + 4 + rand() * (z - 6), 1 + rand() * 3, 1, night ? "#83afff52" : "#ffbb8d50");
    }
  }
  const tower = Math.round(w * 0.106),
    base = sea - 16;
  const shade = night ? "#1c2546" : "#472f4e",
    light = night ? "#739cc4" : "#ee9472";
  for (let i = 0; i < 27; i++) {
    const half = Math.floor(4 - i / 12);
    box(tower - half, base - i, 2 * half + 1, 1, shade);
    box(tower + 1, base - i, half, 1, i < 8 || i > 14 ? light : night ? "#43436d" : "#b3434a");
  }
  box(tower - 5, base - 28, 11, 2, shade);
  box(tower - 3, base - 33, 7, 6, shade);
  box(tower - 6, base - 34, 13, 1, shade);
  box(tower - 3, base - 36, 7, 2, shade);
  box(tower, base - 41, 1, 6, shade);
  box(tower - 2, base - 32, 5, 4, "#fff7be");
  box(tower + 1, base - 19, 1, 3, "#ffd778");
  glow(tower, base - 30, night ? 14 : 8, ["#ffeb817e", "#ffe35e00"]);
  for (let i = 0; i < 15; i++) {
    const x = tower - 40 + rand() * 52;
    box(x, base - 2, 5 + rand() * 11, 8, shade);
    box(x + 1, base, 2, 1, "#ffbd68");
  }
  for (let i = 0; i < w; i++) {
    const y = sea - 14 + Math.sin(i * 0.29) * 1.2 + rand() * 1.6 + Math.max(0, i - tower - 8) * 0.58;
    if (y < sea) box(i, y, 1, sea - y, shade);
  }
  gradient(sea, h, night ? ["#6da2bc", "#395b88", "#1b3451", "#17243e"] : ["#faa97d", "#98628a", "#484670", "#292c48"]);
  box(0, sea, w, 1, night ? "#c8eaff" : "#ffe6a4");
  const sx = night ? tower : mx;
  for (let i = 0; i < w * 13; i++) {
    const x = rand() * w,
      y = sea + rand() ** 1.45 * (h - sea);
    const beam = Math.abs(x - sx) < 4 + rand() * 26 + 0.14 * (y - sea);
    box(
      x,
      y,
      rand() * (beam ? 8 : 19) + 1,
      1,
      beam
        ? rand() < 0.7
          ? "#fff1acaa"
          : "#ffce84af"
        : rand() < 0.52
          ? "#38174724"
          : night
            ? "#bfdfff39"
            : "#fff3bd58",
    );
  }
  for (let i = 0; i < 7; i++) {
    const x = w * 0.73 + i * 7 + rand() * 6,
      y = 118 + Math.sin(i * 0.85) * 11 + rand() * 3;
    box(x, y, 2, 1, shade);
    box(x - 1, y + 1, 1, 1, shade);
    box(x - 3, y, 2, 1, shade);
    if (i % 2) {
      box(x + 2, y - 1, 1, 1, shade);
      box(x - 4, y - 1, 1, 1, shade);
    }
  }
  if (portrait) {
    g.fillStyle = night ? "#17234228" : "#54283725";
    g.fillRect(0, 0, w, h);
  }
}
