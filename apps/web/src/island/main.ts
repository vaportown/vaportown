// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Act, characterLink, clock, seedOf, Stat, ticksPerSecond, X, Y, Z, type Command, type Reply, type View } from "./model";
import { Renderer } from "./render";
import { sharpness } from "./sharpness";

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const moved = characterLink(location.search, location.hash);
if (moved) location.replace(moved);
else run();
// A character link pasted over an open island changes only the fragment.
addEventListener("hashchange", () => {
  const to = characterLink(location.search, location.hash);
  if (to) location.replace(to);
});

function run() {
  const canvas = byId<HTMLCanvasElement>("view"), notice = byId("notice"), dial = byId<HTMLCanvasElement>("dial");
  const fail = (message: string) => {
    notice.hidden = false;
    notice.textContent = message;
    document.body.classList.remove("ready");
  };
  let pic: Renderer;
  try {
    pic = new Renderer(canvas, matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
    return;
  }
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "island" });
  const send = (data: Command, transfer: Transferable[] = []) => worker.postMessage(data, transfer);
  const state: { view: View | null; frames: number; gaps: number[]; costs: number[] } = { view: null, frames: 0, gaps: [], costs: [] };
  let pending: View | null = null, arrived = 0, rate = 1, broken = false;

  worker.onerror = () => fail("The island stopped. Reload to grow it again.");
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data.t === "failed") fail(data.message);
    else pending = data;
  };
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    broken = true;
    worker.terminate();
    fail("The graphics driver restarted. Reload to see the island.");
  });

  // ---- tools ----
  const radius: Record<number, number> = { [Act.rock]: 4, [Act.fire]: 4, [Act.lava]: 3, [Act.seeds]: 10 };
  let tool = -1;
  const reach = () => radius[tool] ?? 6;
  const tools = [...document.querySelectorAll<HTMLButtonElement>("#tools button")];
  const choose = (next: number) => {
    tool = next;
    pic.aim = [0, 0, 0, 0];
    if (tool < 0) send({ t: "aim", ray: null });
    canvas.classList.toggle("tool", tool >= 0);
    for (const b of tools) b.setAttribute("aria-pressed", String(Number(b.value) === tool));
  };
  for (const b of tools) b.onclick = () => choose(Number(b.value));
  const spot = () => 60 + Math.floor(Math.random() * 264);
  for (const b of document.querySelectorAll<HTMLButtonElement>("#events button")) b.onclick = () => send({ t: "act", kind: Number(b.value), x: spot(), z: spot() });
  const pause = byId<HTMLButtonElement>("pause"), fast = byId<HTMLButtonElement>("fast");
  const pace = (next: number) => {
    rate = next;
    pause.textContent = rate ? "Pause" : "Play";
    fast.setAttribute("aria-pressed", String(rate === 3));
    send({ t: "run", rate: document.hidden ? 0 : rate });
  };
  pause.onclick = () => pace(rate ? 0 : 1);
  fast.onclick = () => pace(rate === 3 ? 1 : 3);
  document.addEventListener("visibilitychange", () => pace(rate));
  const notes = byId<HTMLDialogElement>("notes");
  byId("about").onclick = () => notes.showModal();
  notes.onclick = (e) => {
    if (e.target === notes) notes.close();
  };

  // ---- camera and painting ----
  const cam = pic.cam, touch = new Map<number, PointerEvent>();
  let painting: PointerEvent | null = null, pointer: PointerEvent | null = null;
  const zoom = (k: number) => {
    cam.zoom = Math.max(0.7, Math.min(9, cam.zoom * k));
  };
  const orbit = (x: number, y: number) => {
    cam.yaw -= x * 0.006;
    cam.pitch = Math.max(0.12, Math.min(1.5, cam.pitch + y * 0.005));
  };
  const pan = (x: number, y: number) => {
    const k = (pic.scale / pic.px) * (devicePixelRatio || 1), most = { x: X, y: Y, z: Z };
    for (const [i, a] of (["x", "y", "z"] as const).entries()) cam[a] = Math.max(0, Math.min(most[a], cam[a] - pic.R[i]! * x * k + pic.U[i]! * y * k));
  };
  const paint = (x: number, y: number) => send({ t: "paint", kind: tool, r: reach(), ray: pic.ray(x, y) });
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    touch.set(e.pointerId, e);
    painting = touch.size === 1 && tool >= 0 && e.button === 0 ? e : null;
    if (painting) paint(e.clientX, e.clientY);
  };
  canvas.onpointermove = (e) => {
    if (e.pointerType !== "touch") pointer = e;
    const was = touch.get(e.pointerId);
    if (!was) return;
    const x = e.clientX - was.clientX, y = e.clientY - was.clientY;
    if (painting) painting = e;
    else if (touch.size === 2) {
      const other = [...touch.values()].find((p) => p.pointerId !== e.pointerId)!;
      const gap = (p: PointerEvent) => Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
      zoom(gap(e) / gap(was));
      pan(x / 2, y / 2);
    } else if (e.shiftKey || e.buttons === 4) pan(x, y);
    else orbit(x, y);
    touch.set(e.pointerId, e);
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    touch.delete(e.pointerId);
    painting = null;
  };
  canvas.onpointerleave = () => {
    pointer = null;
    if (tool >= 0) send({ t: "aim", ray: null });
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  canvas.onkeydown = (e) => {
    const turn = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (turn) orbit(turn[0]!, turn[1]!);
    else if (e.key === "Enter" && tool >= 0) paint(innerWidth / 2, innerHeight / 2);
    else if (e.key === "Home") Object.assign(cam, { yaw: 0.72, pitch: 0.56, zoom: 1, x: X / 2, y: 44, z: Z / 2 });
    else if (e.key === " ") pace(rate ? 0 : 1);
    else return;
    e.preventDefault();
  };
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || notes.open) return;
    const n = Number(e.key);
    if (n >= 1 && n <= tools.length) choose(Number(tools[n - 1]!.value));
    else if (e.key === "+" || e.key === "=") zoom(1.2);
    else if (e.key === "-") zoom(1 / 1.2);
  });

  // ---- wind ----
  const pen = dial.getContext("2d")!;
  const gust = (x: number, y: number, power: number) => {
    const l = Math.hypot(x, y) || 1, up = Math.hypot(pic.U[0], pic.U[2]) || 1;
    const along = (i: 0 | 2) => Math.round(((pic.R[i] * x) / l - ((pic.U[i] / up) * y) / l) * power);
    send({ t: "act", kind: Act.wind, x: along(0), z: along(2) });
  };
  const aimDial = (e: PointerEvent) => {
    const b = dial.getBoundingClientRect(), x = ((e.clientX - b.x) / b.width) * 2 - 1, y = ((e.clientY - b.y) / b.height) * 2 - 1;
    gust(x, y, Math.min(30, 8 + Math.hypot(x, y) * 24));
  };
  dial.onpointerdown = (e) => {
    dial.setPointerCapture(e.pointerId);
    aimDial(e);
  };
  dial.onpointermove = (e) => {
    if (dial.hasPointerCapture(e.pointerId)) aimDial(e);
  };
  let bearing = 0;
  dial.onkeydown = (e) => {
    const step = { ArrowLeft: -20, ArrowDown: -20, ArrowRight: 20, ArrowUp: 20 }[e.key];
    if (!step) return;
    e.preventDefault();
    const a = ((bearing + step) * Math.PI) / 180;
    gust(Math.sin(a), -Math.cos(a), 24);
  };
  const force = (n: number) => (n < 6 ? "Light wind" : n < 15 ? "Breeze" : n < 26 ? "Strong wind" : "Gale");
  const list = [...document.querySelectorAll<HTMLElement>("[data-stat]")];
  function panel(stat: Int32Array) {
    for (const e of list) e.textContent = stat[Stat[e.dataset.stat as keyof typeof Stat]]!.toLocaleString("en-US");
    byId("clock").textContent = clock(stat[Stat.time]!);
    const a = stat[Stat.windX]!, b = stat[Stat.windZ]!, speed = Math.hypot(a, b), up = Math.hypot(pic.U[0], pic.U[2]) || 1;
    const x = a * pic.R[0] + b * pic.R[2], y = -(a * pic.U[0] + b * pic.U[2]) / up, l = 22 + Math.min(44, speed * 1.8);
    bearing = Math.round((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
    pen.clearRect(0, 0, 168, 168);
    pen.strokeStyle = "#ffffff45";
    pen.lineWidth = 3;
    pen.beginPath();
    pen.arc(84, 84, 76, 0, 7);
    pen.stroke();
    pen.save();
    pen.translate(84, 84);
    pen.rotate((bearing * Math.PI) / 180);
    pen.fillStyle = "#ffd27a";
    pen.fillRect(-4, -l + 10, 8, l * 2 - 10);
    pen.beginPath();
    pen.moveTo(0, -l);
    pen.lineTo(-13, -l + 20);
    pen.lineTo(13, -l + 20);
    pen.fill();
    pen.restore();
    const name = force(speed);
    byId("force").textContent = name;
    dial.setAttribute("aria-valuenow", String(bearing));
    dial.setAttribute("aria-valuetext", `${name}, toward ${bearing} degrees from the top of the view`);
  }

  // ---- frames ----
  const sharpen = sharpness();
  let last = performance.now();
  const fixed = Number(new URLSearchParams(location.search).get("px"));
  if (fixed >= 1 && fixed <= 8) pic.px = Math.round(fixed);
  const keep = (a: number[], n: number) => {
    a.push(n);
    if (a.length > 300) a.shift();
  };
  function frame(now: number) {
    if (broken) return;
    const gap = now - last;
    last = now;
    if (gap < 500) keep(state.gaps, gap);
    if (pending) {
      const v = pending;
      pending = null;
      pic.take(v);
      v.all = null;
      arrived = now;
      keep(state.costs, v.cost);
      if (!state.view) {
        notice.hidden = true;
        document.body.classList.add("ready");
      }
      state.view = v;
      pic.aim = v.aim && tool >= 0 ? [v.aim[0] + 0.5, v.aim[1] + 0.5, v.aim[2] + 0.5, reach()] : [0, 0, 0, 0];
      send({ t: "drawn", sheet: v.sheet, skin: v.skin }, [v.sheet, v.skin]);
    }
    if (state.frames % 4 === 0) {
      if (painting) paint(painting.clientX, painting.clientY);
      if (pointer && tool >= 0) send({ t: "aim", ray: pic.ray(pointer.clientX, pointer.clientY) });
    }
    pic.draw(now, rate ? Math.min(1, ((now - arrived) / 1000) * ticksPerSecond * rate) : 0);
    if (state.view && state.frames++ % 6 === 0) panel(state.view.stat);
    if (!fixed && state.view && gap < 500) pic.px = sharpen(gap, pic.px);
    requestAnimationFrame(frame);
  }
  choose(-1);
  pace(new URLSearchParams(location.search).has("hold") ? 0 : 1);
  send({ t: "start", seed: seedOf(location.search) });
  requestAnimationFrame(frame);
  Object.assign(window, { island: { state, pic, send } });
}
