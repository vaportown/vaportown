// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Act, characterLink, clock, seedOf, shiftOf, Stat, ticksPerSecond, type Command, type Reply, type View } from "./model";
import { Renderer } from "./render";
import { firstStep, sharpness, steps } from "./sharpness";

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
  const small = matchMedia("(pointer: coarse)").matches, shift = shiftOf(location.search, small), side = 2 ** shift;
  try {
    pic = new Renderer(canvas, side, matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
    return;
  }
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "island" });
  const send = (data: Command, transfer: Transferable[] = []) => worker.postMessage(data, transfer);
  const state: { view: View | null; frames: number; gaps: number[]; costs: number[]; gpu: number[]; checked: Reply | null } = { view: null, frames: 0, gaps: [], costs: [], gpu: [], checked: null };
  let pending: View | null = null, arrived = 0, rate = 1, broken = false;

  worker.onerror = () => fail("The island stopped. Reload to grow it again.");
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data.t === "failed") fail(data.message);
    else if (data.t === "view") pending = data;
    else state.checked = data;
  };
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    broken = true;
    worker.terminate();
    fail("The graphics driver restarted. Reload to see the island.");
  });

  // The camera eases toward where it was asked to go.
  const cam = pic.cam, home = { yaw: 0.42, pitch: 0.2, far: side * 0.3, x: side * 0.5, y: 0, z: side * 0.5 }, want = { ...home };
  let settled = false;

  // ---- tools ----
  const radius: Record<number, number> = { [Act.rock]: 7, [Act.fire]: 6, [Act.lava]: 5, [Act.seeds]: 20 };
  let tool = -1;
  const reach = () => radius[tool] ?? 10;
  const tools = [...document.querySelectorAll<HTMLButtonElement>("#tools button")];
  const choose = (next: number) => {
    tool = next;
    pic.aim = [0, 0, 0, 0];
    canvas.classList.toggle("tool", tool >= 0);
    for (const b of tools) b.setAttribute("aria-pressed", String(Number(b.value) === tool));
  };
  for (const b of tools) b.onclick = () => choose(Number(b.value));
  // Sudden things happen where a person is looking.
  const spot = (middle: number) => Math.round(Math.max(60, Math.min(side - 60, middle + (Math.random() - 0.5) * Math.min(400, want.far * 0.6))));
  for (const b of document.querySelectorAll<HTMLButtonElement>("#events button")) b.onclick = () => send({ t: "act", kind: Number(b.value), x: spot(cam.x), z: spot(cam.z) });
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
  const touch = new Map<number, PointerEvent>(), held = new Set<string>();
  let painting: PointerEvent | null = null, pointer: PointerEvent | null = null;
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const zoom = (k: number) => {
    want.far = clamp(want.far / k, 14, side * 1.5);
  };
  const orbit = (x: number, y: number) => {
    want.yaw -= x * 0.005;
    want.pitch = clamp(want.pitch + y * 0.004, -0.12, 1.5);
  };
  /** Move the point the camera circles, over the ground. */
  const walk = (right: number, ahead: number) => {
    const c = Math.cos(want.yaw), n = Math.sin(want.yaw);
    want.x = clamp(want.x + right * c - ahead * n, 20, side - 20);
    want.z = clamp(want.z - right * n - ahead * c, 20, side - 20);
  };
  const pan = (x: number, y: number) => {
    const k = (want.far * 2 * pic.tan[1]) / innerHeight;
    walk(-x * k, (y * k) / Math.max(0.35, Math.sin(want.pitch)));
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
    } else if (e.shiftKey || e.buttons > 1) pan(x, y);
    else orbit(x, y);
    touch.set(e.pointerId, e);
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    touch.delete(e.pointerId);
    painting = null;
  };
  canvas.onpointerleave = () => {
    pointer = null;
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });
  canvas.onkeydown = (e) => {
    const turn = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (turn) orbit(turn[0]!, turn[1]!);
    else if (e.key === "Enter" && tool >= 0) paint(innerWidth / 2, innerHeight / 2);
    else if (e.key === " ") pace(rate ? 0 : 1);
    else return;
    e.preventDefault();
  };
  addEventListener("keydown", (e) => {
    // macOS reports no key release while Command is down, so a held key would stick.
    if (e.metaKey) held.clear();
    if (e.metaKey || e.ctrlKey || e.altKey || notes.open) return;
    const n = Number(e.key), key = e.key.toLowerCase();
    if ("wasdqe".includes(key) && key.length === 1) held.add(key);
    else if (n >= 1 && n <= tools.length) choose(Number(tools[n - 1]!.value));
    else if (e.key === "+" || e.key === "=") zoom(1.2);
    else if (e.key === "-") zoom(1 / 1.2);
    else if (e.key === "Home") Object.assign(want, { ...home, y: want.y });
  });
  addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()));
  addEventListener("blur", () => held.clear());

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
  const fixed = Number(new URLSearchParams(location.search).get("detail"));
  const ratio = Math.min(devicePixelRatio || 1, 2.5), start = firstStep(innerWidth * innerHeight * ratio * ratio, small), sharpen = sharpness(start);
  pic.detail = fixed > 0 && fixed <= 1 ? fixed : steps[start]!;
  let last = performance.now();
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
      arrived = now;
      keep(state.costs, v.cost);
      if (!state.view) {
        Object.assign(cam, want, { y: v.level + 3 });
      }
      if (!v.left && !settled) {
        settled = true;
        notice.hidden = true;
        document.body.classList.add("ready");
      }
      state.view = v;
      pic.aim = v.aim && tool >= 0 ? [...v.aim, reach()] : [0, 0, 0, 0];
      send({ t: "drawn", buffer: v.buffer }, [v.buffer]);
      want.y = v.level + 3;
    }
    const step = Math.min(gap, 60) / 1000, go = want.far * step * 0.9;
    if (held.size) {
      walk((Number(held.has("d")) - Number(held.has("a"))) * go, (Number(held.has("w")) - Number(held.has("s"))) * go);
      want.yaw += (Number(held.has("q")) - Number(held.has("e"))) * step * 1.4;
    }
    const ease = 1 - Math.exp(-step * 11);
    for (const k of ["yaw", "pitch", "x", "z"] as const) cam[k] += (want[k] - cam[k]) * ease;
    cam.far *= Math.exp(Math.log(want.far / cam.far) * ease);
    cam.y += (want.y - cam.y) * (1 - Math.exp(-step * 4));
    // Keep the camera above whatever is beneath it.
    if (state.view) cam.pitch = Math.max(cam.pitch, Math.asin(clamp((state.view.under + 4 - cam.y) / cam.far, -1, 0.98)));
    if (state.frames % 3 === 0) {
      if (painting) paint(painting.clientX, painting.clientY);
      send({ t: "gaze", at: [cam.x, cam.y, cam.z], eye: pic.O, ray: pointer && tool >= 0 ? pic.ray(pointer.clientX, pointer.clientY) : null });
    }
    pic.draw(now, rate ? Math.min(1, ((now - arrived) / 1000) * ticksPerSecond * rate) : 0);
    if (pic.cost) keep(state.gpu, pic.cost);
    if (state.view && state.frames++ % 6 === 0) panel(state.view.stat);
    if (!fixed && settled && gap < 500) pic.detail = steps[sharpen(gap, pic.cost)]!;
    requestAnimationFrame(frame);
  }
  choose(-1);
  pace(new URLSearchParams(location.search).has("hold") ? 0 : 1);
  send({ t: "start", seed: seedOf(location.search), shift });
  requestAnimationFrame(frame);
  Object.assign(window, { island: { state, pic, send, want } });
}
