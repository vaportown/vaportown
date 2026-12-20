// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { day, type View } from "./model";

const tau = Math.PI * 2, rad = Math.PI / 180, siderealDay = 86164;
const earthRadius = 6371, altitude = 420;
const orbit = (earthRadius + altitude) / earthRadius;
export const orbitPeriod = tau * Math.sqrt((earthRadius + altitude) ** 3 / 398600.44);
const inclination = 51.6 * rad;
const sf = [-122.42, 37.78] as const;
const entry = Math.asin(Math.sin(sf[1] * rad) / Math.sin(inclination));
const node = sf[0] * rad - Math.atan2(Math.cos(inclination) * Math.sin(entry), Math.cos(entry));

// Circular Earth-centred propagation. Rotate the ascending node with the
// Earth to get a ground track, with the first crossing over San Francisco.
export function groundTrack(seconds: number, phase = 0) {
  const u = tau * (seconds % orbitPeriod) / orbitPeriod + entry + phase;
  const lat = Math.asin(Math.sin(inclination) * Math.sin(u));
  const lon = node + Math.atan2(Math.cos(inclination) * Math.sin(u), Math.cos(u)) - tau * (seconds % siderealDay) / siderealDay;
  return [lon / rad, lat / rad] as const;
}

// Schematic coastline on the Pacific side of the globe, in degrees.
const coast = [
  [-168,66,-165,64,-165,59,-153,58,-163,54,-150,60,-142,60,-135,56,-130,51,-124,48,-124,41,-122,37,-117,33,-110,23,-113,31,-105,22,-105,20,-96,16,-91,14,-83,8,-78,8,-84,13,-87,21,-90,22,-92,18,-97,23,-97,28,-88,30,-82,28,-81,25,-80,32,-75,35,-74,41,-66,45,-60,46,-56,52,-65,60,-80,62,-82,52,-94,58,-91,64,-102,69,-122,71,-141,70,-156,72,-168,66],
  [-81,9,-75,11,-68,10,-60,8,-51,2,-48,-1,-35,-6,-39,-17,-48,-26,-54,-35,-62,-41,-67,-51,-65,-55,-75,-52,-74,-40,-71,-20,-80,-6,-81,9],
  [-73,77,-57,83,-23,81,-19,74,-42,60,-54,65,-60,75,-73,77],
  [-84,23,-78,22,-74,20,-81,21,-84,23],
  [-179,65,-170,67,-179,69,-205,71,-211,59,-197,58,-203,50,-188,60,-179,65],
  [-190,-35,-185,-38,-191,-46,-194,-45,-190,-35],
  [-27,-77,-85,-72,-102,-74,-137,-74,-165,-80,-190,-86,-75,-88,-27,-77],
];

function globe() {
  const g = document.createElement("canvas");
  g.width = g.height = 1024;
  const p = g.getContext("2d")!;
  p.translate(512, 512);
  p.scale(480, 480);
  const gradient = p.createRadialGradient(-.5, -.6, .1, 0, 0, 1);
  gradient.addColorStop(0, "#176486");
  gradient.addColorStop(.65, "#103b68");
  gradient.addColorStop(.97, "#145d88");
  gradient.addColorStop(1, "#92edea");
  p.fillStyle = gradient;
  p.beginPath();
  p.arc(0, 0, 1, 0, tau);
  p.fill();
  p.clip();
  for (const land of coast) {
    p.beginPath();
    for (let i = 0; i < land.length; i += 2) {
      const [x, y] = project(land[i]!, land[i + 1]!);
      p.lineTo(x, y);
    }
    p.closePath();
    p.fillStyle = "#378a89";
    p.fill();
    p.strokeStyle = "#92dbbd";
    p.lineWidth = .004;
    p.stroke();
  }
  p.strokeStyle = "#c2faff30";
  p.lineWidth = .002;
  for (let a = -75; a <= 75; a += 15) {
    p.beginPath();
    for (let b = -90; b <= 90; b += 2) {
      const [x, y] = project(a - 110, b);
      p.lineTo(x, y);
    }
    p.stroke();
    const [x, y] = project(-20, a);
    p.fillStyle = "#ccffff29";
    p.fillRect(-x, y, 2 * x, .002);
  }
  const shade = p.createRadialGradient(-1, -.8, .45, -.96, -.8, 2.12);
  shade.addColorStop(0, "#ffffff0c");
  shade.addColorStop(.43, "#08183025");
  shade.addColorStop(.61, "#001837bd");
  shade.addColorStop(1, "#020f27eb");
  p.fillStyle = shade;
  p.fillRect(-1, -1, 2, 2);
  return g;
}
function project(lon: number, lat: number) {
  const a = rad * (lon + 110), b = rad * lat;
  return [Math.sin(a) * Math.cos(b), -Math.sin(b), Math.cos(a) * Math.cos(b)] as const;
}

/** Schematic transfer paths. The worker owns every booking, docking, and
 * return. Drawing this view never books another seat. */
export class FlightMap {
  private readonly planet = globe();
  private readonly p: CanvasRenderingContext2D;
  private selected = 0;
  private ids: number[] = [];
  private last = -1;
  constructor(private canvas: HTMLCanvasElement) {
    this.p = canvas.getContext("2d")!;
    canvas.onclick = () => {
      this.selected = this.ids[(this.ids.indexOf(this.selected) + 1) % this.ids.length] ?? 0;
      this.last = -1;
    };
  }
  draw(v: View, ahead: number) {
    const c = v.civic!, flights = c.flights ?? [], w = innerWidth, h = innerHeight;
    const scale = Math.min(devicePixelRatio, 2);
    const time = (v.elapsed! + ahead * v.tempo!) / day;
    const years = Math.max(0, Math.round((c.day - 1 - Math.floor(time)) / 365));
    const seconds = (time + years * 365) * 86400;
    if (this.canvas.width !== Math.round(w * scale) || this.canvas.height !== Math.round(h * scale)) {
      this.canvas.width = Math.round(w * scale);
      this.canvas.height = Math.round(h * scale);
    } else if (this.last === seconds) return;
    this.last = seconds;
    const p = this.p, r = Math.max(34, Math.min(w * .35, (h - 206) * .405));
    p.setTransform(scale, 0, 0, scale, 0, 0);
    p.fillStyle = "#050f20";
    p.fillRect(0, 0, w, h);
    for (let i = 1; i < 480; i++) {
      p.fillStyle = i % 7 ? "#92b4da77" : "#f5eee4da";
      p.fillRect(((i * 8377) % 541) / 541 * w, ((i * 2311) % 547) / 547 * h, i % 3 ? 1 : 1.7, 1);
    }
    p.translate(w / 2, (h - 50) / 2);
    const glow = p.createRadialGradient(0, 0, .92 * r, 0, 0, 1.36 * r);
    glow.addColorStop(0, "#53bcffa8");
    glow.addColorStop(1, "#105ddb00");
    p.fillStyle = glow;
    p.fillRect(-1.4*r, -1.4*r, 2.8*r, 2.8*r);
    const extent = r * 512 / 480;
    p.drawImage(this.planet, -extent, -extent, extent * 2, extent * 2);
    const marker = (x: number, y: number, radius: number, color: string) => {
      p.fillStyle = color;
      p.beginPath(); p.arc(x, y, radius, 0, tau); p.fill();
    };
    // Dashes mark the ground track for one revolution. Hide the far side.
    const visible = (z: number) => z >= 0 || orbit * Math.sqrt(1 - z*z) > 1;
    for (let i = 0; i < 160; i++) {
      const [x, y, z] = project(...groundTrack(seconds + i * orbitPeriod / 160));
      if (visible(z)) marker(x * r * orbit, y * r * orbit, 1.3, "#87e5d5");
    }
    const [sx, sy] = project(...sf);
    const x0 = sx*r, y0 = sy*r;
    marker(x0, y0, 5, "#feca77");
    p.fillStyle = "#ffedc9"; p.font = "600 12px system-ui";
    p.fillText("SF", x0 + 8, y0 + 4);
    const position = groundTrack(seconds);
    const [x, y, z] = project(...position), px = x * r * orbit, py = y * r * orbit;
    if (c.station && visible(z)) {
      p.save();
      p.translate(px, py);
      p.rotate(-.3);
      p.fillStyle = "#f3f2d8";
      p.fillRect(-17, -1, 34, 2);
      const count = Math.min(6, c.station);
      for (let i = 0; i < count; i++) p.fillRect(-4, (i - count/2) * 5, 8, 4);
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
        p.fillStyle = "#8fb6ff"; p.fillRect(13*side - 4, -12 + i*5, 8, 4);
      }
      p.restore();
    }
    this.ids = flights.map(f => f.id);
    const f = flights.find(a => a.id === this.selected) ?? flights.find(a => a.passenger) ?? flights[0];
    let detail = "Awaiting the first manifest";
    if (f) {
      this.selected = f.id;
      const transfer = f.lunar ? 5 : 1, due = f.lunar ? 12 : 4;
      const inbound = f.age >= due - transfer;
      const t = Math.min(1, Math.max(0, inbound ? (due - f.age) / transfer : f.age / transfer));
      const [tx, ty] = f.lunar ? [1.22 * r, -.52 * r] : [px, py];
      if (f.lunar) marker(tx, ty, 8, "#c4c3ce");
      if (f.lunar || visible(z)) {
        const lift = -r * .8;
        p.beginPath();
        p.moveTo(x0, y0);
        p.quadraticCurveTo(lift, -r, tx, ty);
        p.strokeStyle = "#ffd27a80"; p.stroke();
        const curve = (a: number, b: number, d: number) => (1-t)**2*a + 2*t*(1-t)*b + t*t*d;
        marker(curve(x0, lift, tx), curve(y0, -r, ty), 4, "#ffd27a");
      }
      const leg = f.age >= due ? "Holding" : inbound ? "Returning" : f.docked ? "Docked" : "Outbound";
      detail = `Flight ${f.id} · ${f.passenger ? c.person.name : f.lunar ? "Lunar survey" : "Freight"} · ${leg}`;
    }
    p.textAlign = "center";
    p.fillStyle = "#f9e8c4";
    p.font = "600 15px system-ui";
    p.fillText(detail, 0, h/2 - 82, w - 18);
    p.font = "12px system-ui";
    p.fillStyle = "#a9c6d8";
    p.fillText(`${altitude} km · ${(orbitPeriod / 60).toFixed(1)} min · ${visible(z) ? "Near side" : "Far side"}`, 0, h/2 - 61, w - 14);
    p.fillText(flights.length > 1 ? "Tap to switch flights" : c.reason, 0, h/2 - 43, w - 18);
  }
}
