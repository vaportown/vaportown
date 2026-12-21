// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Paint, brass, ease, ink, ivory, red, sin, tau } from "./paint";

// Both ends bend in the wind. The fringe and brass thread follow the same
// strip of wool as its knot moves from the lighthouse to the moon.
export function scarf(p: Paint, x: number, y: number, time: number, length: number, gust: number) {
  const c = p.ctx;
  p.at(x, y);
  c.beginPath();
  const seam = (s: number) => (14 + gust * 17) * sin(8 * s - time * 4.8) * s
    + (10 - gust * 25) * s + 5 * sin(13 * s - time * 6) * s;
  const width = (s: number) => 15 + 5 * sin(s * 5 - time * 3);
  for (let i = 0; i <= 30; i++) c.lineTo(-length * i / 30, seam(i / 30));
  for (let i = 30; i >= 0; i--) c.lineTo(-length * i / 30, seam(i / 30) + width(i / 30));
  c.closePath();
  c.fillStyle = red;
  c.fill();
  c.lineWidth = 1.7;
  c.strokeStyle = "#9c3028";
  c.stroke();
  for (const s of [.84, .88, .92]) p.line("#ffd484", 2, -length * s, seam(s), -length * s, seam(s) + width(s));
  for (let i = 0; i <= 5; i++) {
    const tip = seam(1) + width(1) * i / 5;
    p.line(red, 2, -length, tip, -length - 6 - i % 2 * 3, tip + sin(time * 4) * 4);
  }
  p.end();
}

export function luggage(p: Paint, x: number, y: number, scale: number, tilt: number) {
  p.at(x, y, scale, tilt);
  p.path("M-9 1V-5Q0 -11 9 -5V1", null, ink, 5);
  p.path("M-8 0V-5Q0 -9 8 -5V0", null, brass, 2);
  p.rect(ink, -29, 0, 58, 39, 6);
  p.rect("#ac6431", -27, 2, 54, 34, 5);
  p.rect("#dd9450", -26, 2, 52, 6, 3);
  p.line("#703836", 2, -26, 9, 26, 9);
  for (const side of [-1, 1]) {
    p.rect("#713937", side * 17 - 3, 1, 6, 36);
    p.rect(brass, side * 17 - 4, 8, 8, 7, 1);
    p.rect("#c18a56", side * 24 - 3, 28, 6, 7, 2);
    p.oval(ink, side * 17, 11, 1);
  }
  p.at(3, 21, 1, -.23);
  p.rect(ivory, -9, -6, 18, 12, 1);
  p.oval("#cf4931", 4, -2, 2.5);
  p.path("M-8 5L-2 -3L1 1L5 0L8 5Z", "#286572");
  p.end();
  p.end();
}

function boot(p: Paint, x: number, y: number, bend: number, back: boolean) {
  const skin = back ? "#753e36" : "#ba5733";
  const hip = back ? -15 : 14;
  p.line(ink, 6, hip, -53, hip + bend, -29, x - 1, y - 10);
  p.line(brass, 1.7, hip + bend + 2, -28, x + 1, y - 14);
  p.at(x, y, 1, y < -2 ? bend * .02 : 0);
  p.path("M-8 -18H5L6 -10Q21 -12 21 -3Q17 1 -9 -1Z", skin, ink, 2.4);
  p.line(ink, 2.5, -9, -1, 20, -1);
  p.line("#f6b369", 2, -6, -16, 4, -16);
  p.end();
}

type Walk = { step: number; running: number; t: number; look: number; silk: number; seated?: boolean };

export function passenger(p: Paint, pose: Walk) {
  const { t, step, running, look, silk, seated } = pose;
  const c = p.ctx;
  // During stance the boot travels backwards at pier speed. Lift is confined
  // to the swing phase so the foot clears the planks on the way forward.
  const phase = step * tau;
  for (const side of [-1, 1]) {
    const offset = step + (side > 0 ? 0 : .5);
    const stride = offset - Math.floor(offset);
    const lift = running * Math.max(0, -sin(stride * tau));
    const reach = stride < .5 ? 32 - 128 * stride : 64 * ease(.5, 1, stride) - 32;
    const x = seated ? 15 + side * 17 : side * 19 + running * reach;
    const y = seated ? -12 + sin(t * 3 + side) * 5 : -lift * 28;
    boot(p, x, y, seated ? 29 : lift * 16, side < 0);
  }
  const bob = -running * 8 * Math.abs(sin(phase)) + sin(t * 2) * 1.7;
  p.at(0, -50 + bob, 1, running * .14 + .024 * sin(t * 1.9) + look * .054);
  if (silk > 0) scarf(p, -22, -82, t, silk * (100 + 37 * running), running);

  // Far arm, then masonry. Fine bands follow the taper of the tower.
  p.line(ink, 5.5, 20, -61, 43, -43 - look * 31, 52, -57 - look * 40);
  p.oval(ivory, 53, -58 - look * 40, 7, 8, .25);
  p.oval("#cd8351", 51, -57 - look * 40, 3, 4, .25);
  const tower = p.path("M-22 -97L-38 -3Q-2 9 38 -3L23 -97Z", ivory, ink, 3);
  c.save();
  c.clip(tower);
  p.path("M-40 -68Q0 -58 38 -68L43 -42Q0 -32 -43 -42Z", "#d84731");
  p.path("M-16 -97L-14 -20Q-14 -9 20 8H-45V-97Z", "#72344546");
  p.path("M11 -96L18 3H30L19 -96Z", "#ffe29880");
  for (let y = -75; y < -8; y += 11) {
    p.line("#60223755", 1, -31, y, -20 + y % 7, y);
    p.line("#60223755", 1, 19, y, 25 + y % 6, y);
  }
  c.restore();
  p.path("M-9 2V-18Q2 -35 12 -18V2Z", ink);
  p.path("M-6 2V-16Q2 -28 9 -16V2Z", "#297886");
  p.oval(brass, 5, -7, 2);
  p.oval(ink, 4, -51, 8);
  p.oval("#ffca63", 4, -51, 5);
  p.line(ink, 1.4, 0, -51, 8, -51);
  p.path("M-41 -6Q-10 2 41 -6L42 3Q-2 13 -42 3Z", "#375572", ink, 2);
  if (silk > 0) {
    p.path("M-26 -90Q4 -80 28 -91L30 -76Q4 -65 -30 -78Z", red, "#972e2c", 1.8);
    p.path("M-27 -80Q-4 -72 25 -78", null, "#ff9363", 1.6);
    p.oval("#bc3529", -24, -81, 10, 12, -.4);
  }
  p.rect(ink, -38, -101, 76, 10, 4);
  p.rect(brass, -35, -99, 70, 3, 1);
  p.rect("#273751", -30, -153, 60, 52, 3);
  p.rect(p.wash(-148, -106, "#ffbe37", "#fff7bc", "#ffc362"), -26, -148, 53, 44, 2);
  p.rect("#fffef1", -22, -146, 5, 30, 2);
  p.line("#914834", 3, -14, -148, -14, -102);
  p.glow(6, -130, 68, "#ffda5c78");
  const blink = ease(.02, .16, Math.abs(sin(t * .95 - 2.75)));
  for (const eye of [2, 18]) {
    p.oval(ink, eye + look * 2, -127 - look * 5, 2.9, 1 + 5 * blink);
    if (blink > .45) p.oval(ivory, eye + look * 2 + .8, -129 - look * 5, 1);
  }
  p.oval("#ea674392", -4, -118, 5, 2.5);
  // Lantern room balcony, weather vane and copper roof.
  p.line(ink, 2.2, -39, -97, -41, -113, 41, -113, 39, -97);
  for (let x = -30; x <= 31; x += 10) p.line(ink, 1.4, x, -113, x, -100);
  p.path("M-37 -153Q-22 -158 -2 -178Q17 -157 36 -153V-148H-37Z", "#de5331", ink, 2.8);
  p.path("M-35 -152Q-21 -156 -2 -176L-12 -151Z", "#893542");
  p.path("M-4 -174L18 -153H6Z", "#ff8960");
  p.line(ink, 3, -2, -177, -2, -200);
  p.oval(brass, -2, -199, 3);
  p.path("M-3 -198L-27 -193L-3 -187Z", red);
  // The free hand and case lag the step.
  const swing = sin(phase - .55) * running;
  const bx = -53 + swing * 11, by = -19 - running * 8 + 2 * sin(t * 2 + .4);
  p.line(ink, 6, -21, -64, -47, -50, bx, by - 9);
  if (!seated) luggage(p, bx, by, .94, swing * .36 - .1);
  p.oval(ivory, bx, by - 7, 7, 6);
  p.end();
}
