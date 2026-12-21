// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Paint, brass, clamp, cos, ease, ink, ivory, mix, red, sequence, sin, tau } from "./paint";
import { buoy, ferry, flotilla, pier, sky, water } from "./harbor";
import { luggage, passenger, scarf } from "./passenger";

export type Crossing = "moon" | "window";
export type Shot = "pier" | Crossing;
export const still = 7;

function moon(p: Paint, x: number, y: number, size: number, t: number, warm: boolean) {
  p.at(x, y, size, .06 * sin(t * 1.28));
  p.glow(0, 0, 154, "#fff49b61");
  p.oval("#ffe4bc17", 0, 0, 113);
  p.oval("#fff0ce10", 0, 0, 132);
  p.path("M-20 -93C95 -89 148 57 31 95C-45 120 -106 59 -99 3C-73 41 -38 59 -1 34C40 8 40 -52 -20 -93Z",
    p.wash(-68, 93, "#ffefd0", "#ffe396", "#f2a661"), "#fff5be", 2.8);
  p.path("M-14 -90Q64 -50 51 17Q47 62 0 85Q85 77 85 -3Q79 -71 -14 -90Z", "#fff9bf95");
  for (const [u, v, r] of [[21, 61, 5], [19, 74, 2], [-56, 64, 7], [-37, 70, 3], [68, 32, 8], [49, -57, 4]] as const) {
    p.oval("#df93586b", u, v, r, r * .86);
    p.oval("#ffe2a0", u + 2, v + 2, r * .81);
  }
  p.path("M35 -15Q42 -6 51 -18M44 -11L45 -8M52 -18L56 -18", null, ink, 3);
  p.oval("#ff896a9c", 51, -3, 9, 4, -.25);
  p.path("M24 14Q30 22 38 14", null, "#8b543d", 2.4);
  if (warm) {
    scarf(p, -40, 69, t, 110, 1);
    p.path("M-52 65Q21 105 79 50L69 71Q19 115 -58 79Z", red, "#a73530", 1.6);
    p.oval(red, -53, 72, 11, 12);
    p.path("M-44 74Q-5 94 30 81", null, "#ff9662", 2);
  }
  p.end();
}

function beam(p: Paint, x: number, y: number, length: number, angle: number) {
  p.at(x, y, 1, angle);
  const c = p.ctx;
  const g = c.createLinearGradient(0, 0, length, 0);
  g.addColorStop(0, "#ffe78483");
  g.addColorStop(.62, "#fff7c22c");
  g.addColorStop(1, "#ffd49200");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, -11);
  c.lineTo(length, -80);
  c.lineTo(length, 80);
  c.lineTo(0, 11);
  c.fill();
  p.line(g, 1.2, 0, -10, length, -78);
  p.end();
}

function stars(p: Paint, w: number, t: number) {
  for (let i = 0; i < 19; i++) {
    const x = ((.16 + i * .38197) % 1) * w;
    const y = 26 + (i * 53.4 % 152);
    p.at(x, y, .16 + .88 * (.5 + .5 * sin(t * 2 + i * 1.7)));
    p.path("M0 -8Q0 -1 5 0Q0 0 0 8Q0 1 -5 0Q0 -1 0 -8Z", ivory);
    p.end();
  }
}

// Portholes are cut through the cabin walls. The flotilla outside passes
// the bench, lamps and passengers as the hull rocks in the water.
function cabin(p: Paint, w: number, t: number) {
  const c = p.ctx;
  const windowX = .57 * w;
  const roll = 3 * sin(t * 2.12);
  p.at(windowX, roll);
  c.fillStyle = p.wash(0, 480, "#162d3e", "#25676c", "#163e4b", "#192842");
  const wall = new Path2D();
  wall.rect(-windowX - 10, -8, w + 20, 510);
  for (let k = -2; k <= 2; k++) {
    const x = 423 * k;
    wall.moveTo(x + 131, 188);
    wall.arc(x, 188, 131, 0, tau);
  }
  c.fill(wall, "evenodd");
  c.save();
  c.clip(wall, "evenodd");
  for (let x = -900; x < 890; x += 27) {
    p.rect("#28404c", x, -5, 1.5, 390);
    p.rect("#3e7077", x - 1, -5, 1.3, 390);
  }
  p.rect(ink, -940, -7, 1920, 28);
  p.rect(brass, -940, 17, 1920, 3);
  p.rect("#875042", -940, 23, 1920, 7);
  c.restore();
  const rim = p.wash(40, 344, "#fff5c5", "#e59b49", "#843844", "#e49e50");
  for (let k = -2; k <= 2; k++) {
    const x = 423 * k;
    if (x < -windowX - 230 || x > w - windowX + 239) continue;
    p.at(x, 188);
    for (const [r, color, width] of [[147, ink, 24], [144, rim, 22], [130, "#321e34", 5], [138, ivory, 2]] as const) {
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const u = cos(i * tau / 16) * 146, v = sin(i * tau / 16) * 146;
      p.oval("#83413a", u, v, 3.5);
      p.oval("#ffd77d", u - 1, v - 1, 2.7);
    }
    c.save();
    c.beginPath();
    c.arc(0, 0, 127, 0, tau);
    c.clip();
    p.line("#fcffd634", 17, -113, 128, 55, -158);
    p.line("#fcffd64f", 4, -88, 128, 74, -150);
    c.restore();
    p.end();
    const light = x + 212;
    p.rect("#a36738", light - 3, 0, 6, 123);
    p.oval("#fffbbc", light, 139, 18);
    p.glow(light, 145, 111, "#ffd87588");
    p.at(light, 128);
    p.path("M-41 10L-18 -21H18L41 10Z", "#913b36", ink, 2.3);
    p.line(brass, 4, -39, 8, 39, 8);
    p.end();
  }
  p.rect("#181931", -930, 314, 1910, 230);
  p.rect("#853448", -930, 319, 1910, 76, 11);
  p.rect("#fb8a61", -930, 324, 1910, 3);
  for (let x = -860; x < 868; x += 41) {
    p.oval("#4a233b", x, 352, 4);
    p.line("#b1474a", 2.8, x - 11, 326, x, 352, x - 10, 391);
  }
  p.rect("#612339", -930, 392, 1910, 44, 18);
  p.rect("#c54945", -930, 389, 1910, 22, 11);
  p.rect("#e7885b", -930, 391, 1910, 4);
  p.rect("#bd824b", -930, 436, 1910, 6);
  for (let x = -850; x < 871; x += 31) p.rect("#75444a", x, 448, 22, 2);
  p.oval("#32162f8a", -69, 403, 157, 11);
  p.at(-112, 447, 1.35, .025 * sin(t * 1.98));
  passenger(p, { t, step: 0, running: 0, look: .9, silk: .76, seated: true });
  p.end();

  // The little case needs a stack of books to see over the sill.
  for (let i = 0; i < 5; i++) {
    p.at(38, 384 - i * 17, 1, .027 * sin(i * 1.7));
    const cover = i % 2 ? "#2d7084" : "#71424c";
    p.rect(cover, -68 + i, -7, 135, 18, 3);
    p.rect(ivory, -61 + i, -4, 120, 11, 1);
    p.line("#e7b578", 1.8, -55, 1, 31, 1);
    p.end();
  }
  const hop = 36 * Math.max(0, sin(clamp((t - 1.25) / .85) * Math.PI));
  luggage(p, 36, 227 - hop, 2.1, .05 * sin(t * 2) - hop / 200);
  p.end();
}

function texture(sheet: HTMLCanvasElement) {
  const tile = sheet.ownerDocument.createElement("canvas");
  tile.width = tile.height = 152;
  const c = tile.getContext("2d");
  if (!c) return;
  const noise = sequence(212);
  const paper = c.createImageData(tile.width, tile.height);
  for (let i = 0; i < paper.data.length; i += 4) {
    const pigment = noise() > .51 ? 245 : 15;
    paper.data[i] = pigment;
    paper.data[i + 1] = pigment;
    paper.data[i + 2] = pigment;
    paper.data[i + 3] = noise() * 23;
  }
  c.putImageData(paper, 0, 0);
  return tile;
}

export function printShop(view: HTMLCanvasElement) {
  const c = view.getContext("2d");
  if (!c) return;
  const p = new Paint(c);
  const tile = texture(view);
  const grain = tile && c.createPattern(tile, "repeat");
  const back = view.ownerDocument.createElement("canvas");
  const city = view.ownerDocument.createElement("canvas");
  const cityTop = 193, cityHeight = 92;
  let plate = "";
  return (t: number, shot: Shot, choice: Crossing | null) => {
    const w = view.width / view.height * 480;
    const size = view.height / 480;
    const morning = shot !== "pier" && t >= 1.45;
    const key = view.width + "/" + view.height + "/" + morning;
    if (plate !== key) {
      back.width = view.width;
      back.height = view.height;
      city.width = view.width;
      city.height = Math.ceil(cityHeight * size);
      const background = back.getContext("2d"), houses = city.getContext("2d");
      if (background && houses) {
        background.scale(size, size);
        sky(new Paint(background), w, morning);
        houses.scale(size, size);
        houses.translate(0, -cityTop);
        flotilla(new Paint(houses), w);
        plate = key;
      }
    }
    c.setTransform(size, 0, 0, size, 0, 0);
    c.lineJoin = c.lineCap = "round";
    if (plate === key) {
      c.drawImage(back, 0, 0, w, 480);
      // Only the foreground boats slide past the cabin. The mountains,
      // sky and stars remain steady. Cache the 128 houses as one strip.
      const slip = morning && shot === "window" ? ((t - 1.45) * 31) % w : 0;
      const tide = cityTop + 1.5 * sin(.83 * t);
      c.drawImage(city, -slip, tide, w, city.height / size);
      if (slip) c.drawImage(city, w - slip, tide, w, city.height / size);
    } else {
      sky(p, w, morning);
      flotilla(p, w);
    }
    stars(p, w, t);
    const moonFlight = shot === "moon";
    const entering = shot === "pier";
    const pickup = moonFlight ? ease(.12, 1.48, t) : 0;
    const flight = moonFlight ? ease(2.1, 4.9, t) : 0;
    const x = w * .37;
    const departure = w * .78;
    const mx = mix(mix(departure, x + 76, pickup), w * .57 + 33, flight);
    const my = 112 + 124 * pickup - 57 * flight + 5 * sin(t * 1.52);
    const scarfTime = moonFlight ? ease(2.24, 2.99, t) : 0;
    const crescent = .78 + pickup * .83;
    moon(p, mx, my, crescent, t, scarfTime === 1);
    water(p, w, t, mx);
    const window = shot === "window";
    const sail = window ? ease(.05, 1.18, t) : 0;
    if (!window || t < 1.45) {
      const shipX = mix(w * .768 + 11 * sin(t * .55), w * .57, sail) + flight * (w * .3 + 114);
      if (shipX < w + 114) ferry(p, shipX, 321 + sail * 76, .79 + sail * 1.42, t);
      const pierEnd = x + 92 - flight * w * .69;
      if (pierEnd > 0) pier(p, pierEnd);
      buoy(p, w, t);
      const boarding = moonFlight ? ease(1.16, 2.23, t) : 0;
      const run = entering ? 1 - ease(1.39, 1.85, t) : 0;
      const remaining = entering ? (x - 66) * (1 - ease(-.24, 1.85, t)) : 0;
      const px = mix(x - remaining, mx - 67, boarding);
      const py = mix(383, my + 74, boarding) - 56 * sin(boarding * Math.PI);
      const scale = mix(w < 710 ? .91 : 1.04, .74, boarding);
      if (boarding > .01 && boarding < .98) {
        p.at(mx - 67, my + 68, 1, -.06 * cos(t * 4));
        p.line(ink, 2, -14, -8, -14, 78);
        p.line(ink, 2, 14, -8, 14, 78);
        for (let i = 0; i < 6; i++) p.line(brass, 3, -15, i * 13, 15, i * 13);
        p.end();
      }
      const look = choice === "moon" || moonFlight ? 1 : .2;
      if (boarding < .94) p.oval("#42203491", px, 385, 68 * scale, 5.4);
      const lanternY = py - 175 * scale;
      const aim = choice === "moon" ? Math.atan2(my - lanternY, mx - px)
        : choice === "window" ? Math.atan2(288 - lanternY, shipX - px) : .23 + .13 * sin(t);
      beam(p, px, lanternY, w * .7, mix(aim, -.34 + .08 * sin(t), boarding));
      p.at(px, py, scale, .06 * sin(t * 1.2) * flight);
      passenger(p, { t, step: .25 - remaining / (128 * scale), running: run, look, silk: scarfTime === 0 ? 1 : 0 });
      p.end();
      // The traveller passes its single scarf down to the moon after
      // both boots have landed. The fringe catches the wind on the way.
      if (scarfTime > 0 && scarfTime < 1) {
        const toss = sin(scarfTime * Math.PI);
        const u = mix(px - 18 * scale, mx - 46 * crescent, scarfTime) + 62 * toss;
        const v = mix(py - 135 * scale, my + 71 * crescent, scarfTime) - 58 * toss;
        p.at(u, v, mix(scale, crescent, scarfTime), -.68 * toss);
        scarf(p, 0, 0, t, 100 + 10 * scarfTime, 1);
        p.oval(red, -1, 7, 12, 9);
        p.end();
      }
    }
    if (window && t >= 1.45) cabin(p, w, t);
    if (!entering && t > 1.06 && t < 1.84) {
      c.globalAlpha = (1 - Math.abs(t - 1.45) / .39) * (window ? 1 : .68);
      p.rect("#ffe9b2", 0, 0, w, 480);
      c.globalAlpha = 1;
    }
    if (grain) { c.fillStyle = grain; c.fillRect(0, 0, w, 480); }
  };
}
