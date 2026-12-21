// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Paint, brass, ink, ivory, mix, red, sequence, sin } from "./paint";

// The sky, mountain ridges and water are one reusable background plate.
export function sky(p: Paint, w: number, morning: boolean) {
  const random = sequence(48);
  p.rect(morning
    ? p.wash(0, 275, "#49547e", "#ad81a0", "#fa9d85", "#ffdc9d")
    : p.wash(0, 275, "#111b3b", "#233862", "#605889", "#ab7798", "#ffc291"), 0, 0, w, 275);
  p.glow(w * .59, 247, 260, morning ? "#fff39bab" : "#fab4a050");
  if (morning) {
    p.glow(w * .6, 228, 95, "#ffd66c");
    p.oval("#fff4cd", w * .6, 244, 32);
  }
  for (let i = 0; i < w / 3; i++) {
    const x = random() * w, y = random() * 201;
    const r = .45 + random() * .9;
    p.oval(i % 4 ? "#fff0bd75" : ivory, x, y, r);
    if (i % 29 === 5) {
      p.glow(x, y, 11, "#ffdd805c");
      p.line(ivory, .9, x - 3, y, x + 3, y);
      p.line(ivory, 1.3, x, y - 5, x, y + 5);
    }
  }
  for (let i = 0; i < 24; i++) {
    const y = 83 + random() * 162;
    p.at(w * random(), y, .2 + random() * .87);
    p.ctx.globalAlpha = .13 + random() * .22;
    p.path("M-148 4Q-142 -3 -92 -4Q-83 -14 -53 -10Q-18 -42 9 -10Q28 -14 40 -6Q71 -6 77 1L155 4Z",
      y < 150 ? "#eab7be" : "#ffdec3");
    p.line(ivory, 1.8, -37, 9, 104, 9);
    p.end();
  }
  for (let i = 0; i < 3; i++) {
    const c = p.ctx;
    c.beginPath();
    c.moveTo(0, 266);
    for (let x = 0; x < w + 9; x += 8) {
      const y = 236 + 9 * i + (8 + i * 5) * sin(x * .018 + i * 4) - random() * 7;
      c.lineTo(x, y - 32 * Math.pow(Math.abs(2 * x / w - 1), 4));
    }
    c.lineTo(w, 266);
    c.fillStyle = ["#7a6291", "#4e527c", "#303e65"][i]!;
    c.fill();
  }
  p.rect(morning
    ? p.wash(262, 480, "#ac8b9e", "#667694", "#284f6c", "#182e50")
    : p.wash(262, 480, "#735f88", "#315e7d", "#1b4764", "#102643"), 0, 262, w, 218);
  for (let i = 0; i < w * .54; i++) {
    const y = random();
    const x = random() * w;
    p.rect(i % 3 ? "#ffc8a53b" : "#151c441f", x, 262 + y * 218, 2 + random() * (8 + y * 44), .6 + y * 1.5);
  }
}

// Eight little barges of sixteen houses, each with a different roofline.
export function flotilla(p: Paint, w: number) {
  const random = sequence(128);
  for (let ship = 0; ship < 8; ship++) {
    const x = w * ((ship + .45) / 8);
    p.at(x, 267 + 4 * sin(ship * 1.78), w / 1280);
    p.path("M-76 -2L70 -2L64 5L-67 5Z", "#252b51");
    for (let i = 0; i < 16; i++) {
      const pos = i % 8 * 17 - 66 + (i < 8 ? 0 : 8);
      const height = 9 + random() * (i < 8 ? 34 : 10);
      const wall = ["#36416a", "#273b61", "#334e72", "#684f6e"][i % 4]!;
      p.rect(wall, pos, -height, 16, height);
      p.rect("#20234870", pos, -height, 4, height);
      if (i % 3) {
        p.rect("#212c55", pos - 1, -height, 18, 2);
        p.rect(wall, pos + 9, -height - 5, 3, 6);
      } else {
        p.at(pos, -height);
        p.path("M-1 0L7 -8L18 0Z", "#283156");
        p.end();
      }
      for (let y = 5; y < height - 1; y += 6) for (let j = 1; j <= 3; j++) {
        if (random() > .64) p.rect(random() > .3 ? "#ffbd69" : "#ffe2a0", pos + j * 4, -y, 2.5, 2.6);
      }
    }
    p.end();
  }
}

export function water(p: Paint, w: number, t: number, moon: number) {
  const random = sequence(72);
  for (let i = 0; i < 92; i++) {
    const f = random(), wave = sin(1.7 * t + f * 36);
    const x = moon + (random() - .5) * (56 + 148 * f) + 12 * wave;
    p.rect(i % 3 ? "#ffcd8878" : "#fff0c186", x - 14, 264 + f * 214 + 2 * wave,
      4 + (21 + wave * 6) * random(), 1 + f * 1.6);
  }
  for (let i = 0; i < w * .09; i++) {
    const f = random(), x = random() * w;
    p.at(x + 9 * sin(t + 9 * f), 264 + f * 220 + 1.8 * sin(t * 1.2 + x), .15 + random() * f);
    p.path("M-26 1Q-10 -1 0 -4Q5 0 24 0", null, i % 2 ? "#96c9d284" : "#163963", 2);
    p.end();
  }
}

export function ferry(p: Paint, x: number, y: number, scale: number, t: number) {
  p.at(x, y + 2.6 * sin(t * 1.65), scale, .024 * sin(t * 1.23));
  for (let i = 0; i < 7; i++) {
    const v = (i / 7 + t * .23) % 1;
    p.oval("#ffedd44d", 23 - 89 * v, -86 - 12 * sin(v * 2.55) - 6 * v, 5 + 21 * v, 3 + 5 * v);
  }
  p.oval("#89bcc18a", -4, 2, 149, 4);
  p.path("M-119 -22Q-81 -16 124 -27Q120 -8 95 1H-90Q-103 -3 -119 -22Z", ink);
  p.path("M-102 -6L109 -6L97 1H-90Z", "#cd4635");
  p.line(brass, 2, -110, -17, 115, -21);
  for (let i = -6; i <= 6; i++) p.oval("#eec786", i * 15, -12.5, 1.8);
  p.rect("#ede4c3", -87, -49, 177, 27, 2);
  p.rect("#284162", -91, -52, 184, 5, 1);
  p.rect("#eccb9a", -62, -66, 130, 15, 2);
  p.rect(ink, -65, -68, 136, 4, 1);
  for (let i = -5; i <= 5; i++) {
    p.rect("#352a44", i * 15 - 5, -42, 10, 14, 3);
    p.rect(i % 4 ? "#ffb62d" : "#ffe598", i * 15 - 4, -41, 8, 11, 2);
    if (Math.abs(i) < 4) p.rect("#2e4b63", i * 15 - 5, -62, 10, 8, 1);
    p.rect("#ffbe595c", i * 16 - 3, 6 + sin(t + i * 7) * 3, 11, 2);
  }
  p.rect(red, 15, -85, 19, 17);
  p.rect(ink, 13, -88, 23, 7);
  p.line(ink, 2, -41, -67, -41, -101);
  p.path("M-41 -101L-41 -91L-64 -98Z", red);
  p.path("M-107 -35V-23M107 -36V-26M-107 -35H-88M107 -36H87", null, ivory, 1.7);
  for (const i of [-78, 78]) {
    p.oval(red, i, -28, 7);
    p.oval(ink, i, -28, 4);
  }
  p.glow(95, -29, 21, "#ffc141c4");
  p.end();
}

export function pier(p: Paint, end: number) {
  p.at(end, 389);
  const r = sequence(14);
  for (let x = -67; x > -end - 180; x -= 137) {
    p.line("#131e39", 18, x, 99, x - 105, 24);
    p.line("#273759", 3, x, 93, x - 105, 18);
  }
  for (let x = -29; x > -end - 42; x -= 143) {
    p.rect("#111d36", x, 16, 30, 104, 2);
    p.rect("#49364a", x + 21, 16, 7, 100);
    for (let j = 0; j < 5; j++) p.line("#976450", 3, x - 2, 27 + j * 4, x + 31, 26 + j * 4);
    p.line(ink, 2.3, x - 1, 35, x + 32, 24);
  }
  p.rect("#693644", -end, -8, end, 33);
  p.rect("#31233c", -end, 13, end, 12);
  p.rect("#b86047", -end, 3, end, 5);
  for (let x = -23; x > -end - 55; x -= 42) {
    p.line("#281c35", 1.7, x - 15, 12, x - 15, 4);
    p.line("#ea9e64", 1.7, x - 7, 10, x + 11, 10);
    p.oval("#252038", x + 16, 19, 2);
  }
  p.rect("#ffbf76", -end, -8, end, 11);
  for (let x = -10; x > -end; x -= 34) {
    p.line("#723d38", 2.1, x - 6, -7, x, 2);
    p.line("#da8950", 1.2, x - 23, -3, x - 13 + r() * 8, -3);
  }
  p.at(-24, -4);
  p.path("M-15 2Q2 -5 -5 -13H-10V-18H10V-13H5Q1 -4 15 2Z", ink);
  p.line("#ffad65", 2, 1, -16, 7, -16);
  p.end();
  for (let x = -end + 34; x < -247; x += 134) {
    p.at(x, -7);
    p.path("M-135 -52Q-56 -4 0 -52", null, "#35263a", 7);
    p.path("M-135 -53Q-56 -5 0 -53", null, "#a05a47", 2);
    p.rect("#352638", -10, -78, 20, 86, 4);
    p.rect("#6e3e42", 2, -76, 7, 79, 1);
    p.rect(brass, -12, -69, 24, 9, 2);
    p.end();
  }
  p.end();
}

// A bell buoy rocks opposite the passenger’s step.
export function buoy(p: Paint, w: number, t: number) {
  const x = mix(w * .85, w - 56, .45);
  p.at(x, 408 + sin(t * 1.9) * 4, .91, .14 * sin(t * 1.4));
  p.oval("#9cd9d4a1", 0, 1, 26, 3);
  p.path("M-17 -3L-10 -12H9L17 -3Z M-18 -3H18L13 1H-13Z", red, ink);
  p.path("M-7 -12L-4 -36H4L7 -12M-7 -12L5 -26L-4 -35", null, ink, 2.9);
  p.rect(ink, -7, -39, 14, 4);
  p.oval("#ffd278", 0, -45, 4, 6);
  p.glow(0, -45, 17, "#ffc745a6");
  p.end();
}
