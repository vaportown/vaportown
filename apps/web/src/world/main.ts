// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { editor, saved } from "./editor";
import { names, shapeOf } from "./look";
import { timeLabel, type Times } from "./timing";
import { applyLoad, indentation, response } from "./load";
import { keys, squat } from "./capture";
import { Builds } from "./builds";
import { coast } from "./coast";
import { headland } from "./headland";
import { camera, renderer, softwarePose, type Camera } from "./render";
import { bound, frameCount, positions, rate, record, sample, state, stride, type Reply } from "./model";
import { angle, decode, encode, focus, frameAt, initial } from "./score";
import { skeleton } from "./skeleton";

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => byId<HTMLButtonElement>(id);
const input = (id: string) => byId<HTMLInputElement>(id);
const canvas = (id: string) => byId<HTMLCanvasElement>(id);
const scene = canvas("scene"),
  rig = canvas("rig"),
  sky = canvas("sky");
const detail = input("detail"),
  wind = input("wind"),
  time = input("time");
const play = button("play"),
  notes = byId<HTMLDialogElement>("notes");
const poster = byId("poster"),
  stage = byId("stage"),
  notice = byId("notice");
const captured = new URLSearchParams(location.search).get("model") === "scan";
let table: Float32Array | undefined;
const pose = new Float32Array(stride);
const restored = decode(location.hash, captured);
const v = restored ?? initial();
if (!captured && !location.hash) Object.assign(v, saved());
const subject = () => names[shapeOf(v.shape).body]!;
const sceneLabel = scene.getAttribute("aria-label")!;
let missedFrame = false;

// Both models share the same bounded pose links. In a scan link, action
// selects repetitions, outfit selects calf load and wind stores squat depth.
function aim(index: number) {
  focus(v, index);
  if (!captured) return;
  v.yaw = [-0.62, -0.35, -1.05][index]!;
  v.tilt = [0.12, 0, 0.14][index]!;
  v.zoom = [1.12, 1.29, 0.94][index]!;
}
document.body.classList.add(captured ? "captured" : "mira");
if (captured) {
  if (!restored) {
    aim(0);
    v.mode = 0;
    v.time = 0;
    v.breeze = 1;
  }
  document.title = "A 3D scan in motion · Vapor World";
  byId("character").textContent = "3D scan";
  byId("alternate").textContent = "Mira";
  byId<HTMLAnchorElement>("other").href = "/world/";
  byId("motion").textContent = "Squats in four seconds";
  byId("amplitude").textContent = "Depth";
  byId("title").textContent = "How the scan moves";
  scene.setAttribute("aria-label", scene.getAttribute("aria-label")!.replace("Mira", "An athlete"));
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-action]")) {
    const n = Number(b.dataset.action) + 1;
    b.textContent = n === 1 ? "1 squat" : n + " squats";
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-moment]")) {
    if (b.dataset.moment === "3") b.remove();
    else b.textContent = ["Portrait", "Squat", "Calf test"][Number(b.dataset.moment)]!;
  }
}
let pulse: { pace: number; depth: number; data: Float32Array } | undefined;
function updatePose() {
  if (!table) return sample(pose, builds.clip!.frames, v.time);
  squat(pose, table, v.time, v.mode, v.breeze);
  if (v.focus !== 2 || !v.costume) return;
  if (!pulse || pulse.pace !== v.mode || pulse.depth !== v.breeze) {
    pulse = { pace: v.mode, depth: v.breeze, data: response(v.mode, v.breeze) };
  }
  applyLoad(pose, pulse.data, v.time, v.costume / 2);
}
function displacement() {
  const mm = 1000 * indentation(pose);
  return (Math.abs(mm) < 0.05 ? 0 : mm).toFixed(1) + " mm";
}
let playing = !restored && !matchMedia("(prefers-reduced-motion: reduce)").matches;
let orbit = false,
  slow = false,
  expanded = false,
  dirty = true,
  ready = false,
  failed = false;
let last = 0,
  raf = 0,
  timer = 0;
let software: CanvasRenderingContext2D | null = null;
let pending: Camera | null = null;
let engine: ReturnType<typeof renderer> | undefined, worker: Worker | undefined;
let builds = new Builds(captured);
let triangles = 0;

let skyKey = "";
const custom = captured
  ? undefined
  : editor(
      v,
      () => {
        refresh();
        generate();
      },
      tell,
    );
const controls = document.querySelectorAll<HTMLInputElement | HTMLButtonElement>("main input, main button:not(#retry)");
function enable(on: boolean) {
  for (const control of controls) control.disabled = !on;
  scene.tabIndex = on ? 0 : -1;
  document.body.classList.toggle("ready", on);
  document.querySelector("aside")!.inert = !on;
  ready = on;
}
function tell(text: string, timeout = 0) {
  clearTimeout(timer);
  byId("message").hidden = !text;
  notice.textContent = text;
  if (timeout) timer = window.setTimeout(() => tell(""), timeout);
}
function error(msg: string) {
  failed = true;
  scene.setAttribute("aria-busy", "false");
  enable(false);
  cancelAnimationFrame(raf);
  raf = 0;
  worker?.terminate();
  poster.hidden = false;
  rig.hidden = true;
  byId("divider").hidden = true;
  document.body.classList.remove("expanded");
  expanded = false;
  notes.close();
  byId<HTMLDialogElement>("manual").close();
  tell(msg);
  button("retry").hidden = false;
}
button("retry").onclick = () => location.reload();

function request() {
  if (!ready || document.hidden || raf || notes.open || byId<HTMLDialogElement>("manual").open) return;
  raf = requestAnimationFrame((now) => {
    try {
      render(now);
    } catch {
      error("The character could not be drawn. Reload to try again.");
    }
  });
}
function invalidate() {
  dirty = true;
  scene.setAttribute("aria-busy", "true");
  request();
}
function render(now: number) {
  raf = 0;
  if (
    !ready ||
    (!table && !builds.clip) ||
    !worker ||
    pending ||
    document.hidden ||
    notes.open ||
    byId<HTMLDialogElement>("manual").open ||
    (software && builds.buildingGrid)
  )
    return;
  if (last && now - last > 0.1) {
    const ms = now - last;
    if (playing) v.time = (v.time + ms * 0.001 * (slow ? 0.25 : 1)) % 4;
    if (orbit) v.yaw = angle(v.yaw + ms * 0.00035);
  }
  last = now;
  if (playing || orbit || dirty) {
    const cw = scene.clientWidth,
      ch = scene.clientHeight;
    if (!cw || !ch) return;
    // Bound fill cost on retina displays. Magnification changes camera
    // scale independently of lattice pitch and the canvas pixel budget.
    const ratio = Math.min(
      devicePixelRatio,
      2,
      4096 / cw,
      4096 / ch,
      Math.sqrt((software ? 420_000 : 1_800_000) / (cw * ch)),
    );
    const w = Math.max(1, Math.round(cw * ratio)),
      h = Math.max(1, Math.round(ch * ratio));
    if (w !== scene.width || h !== scene.height) {
      scene.width = rig.width = w;
      scene.height = rig.height = h;
    }
    const id = [w, h, v.light, v.focus === 1].join();
    if (id !== skyKey) {
      coast(sky, !!v.light, v.focus === 1);
      skyKey = id;
    }
    updatePose();
    const cam = camera(w, h, v, pose, ch, captured);
    // Keep the crown and chin clear of the two toolbars on short screens.
    // Apply this only to the editor preview, including after rotation.
    if (!byId("editor").hidden && !expanded) {
      const portrait = v.focus === 1;
      cam.scale *= bound((1 - 111 / ch) * (portrait ? 1.16 : 1.41), 0.55, 1);
    }
    // Depth must not change how the grass and petals move.
    const view = captured ? { ...v, breeze: 0.77 } : v;
    dirty = false;
    if (software) {
      pending = cam;
      const values = softwarePose(cam, view, pose);
      worker.postMessage({ kind: "draw", values, w, h }, [values.buffer]);
      return;
    }
    engine!.draw(cam, view, pose);
    presented(cam);
  }
  if (playing || orbit) request();
}
function presented(cam: Camera) {
  rig.hidden = !v.rig;
  if (v.rig) skeleton(rig, cam, pose, v.focus === 1, captured, captured && v.focus === 2 && v.costume > 0);
  if (captured && v.focus === 2) byId("shift").textContent = displacement();
  time.value = String(frameAt(v.time));
  range(time);
  byId("seconds").textContent = v.time.toFixed(2) + " s";
  poster.hidden = true;
  if (!dirty && !builds.busy && scene.getAttribute("aria-busy") === "true") scene.setAttribute("aria-busy", "false");
}
function range(el: HTMLInputElement) {
  el.style.setProperty("--value", (100 * (+el.value - +el.min)) / (+el.max - +el.min) + "%");
}
function paused() {
  playing = false;
  last = 0;
  document.body.classList.remove("playing");
  play.title = "Play";
  play.setAttribute("aria-label", "Play");
}
function toggle() {
  if (playing) {
    paused();
    return;
  }
  last = 0;
  playing = true;
  document.body.classList.add("playing");
  play.title = "Pause";
  play.setAttribute("aria-label", "Pause");
  request();
}
function generate() {
  const port = worker;
  if (!port || failed) return;
  builds.request(v, (command) => port.postMessage(command));
  if (ready && builds.busy) {
    button("share").disabled = button("readings").disabled = button("about").disabled = true;
    byId("count").textContent = "Building…";
  }
}
const number = (n: number) => n.toLocaleString("en-US");
const mm = (level: number) => (1800 / 2 ** level).toFixed(2) + " mm";
function count() {
  const { grid } = builds;
  if (!grid || !triangles || builds.busy) return;
  byId("count").textContent =
    v.split === 1
      ? number(triangles) + " triangles"
      : number(grid.count) + " cubes · " + ((grid.count * record) / 1048576).toFixed(2) + " MiB";
}
function receive({ data, currentTarget }: MessageEvent<Reply>) {
  if (failed || currentTarget !== worker) return;
  if (data.kind === "timing") return timed(data.run, data);
  if (data.kind === "pixels") {
    if (!pending || !software) return;
    const c = software.canvas;
    if (c.width !== data.w || c.height !== data.h) {
      c.width = data.w;
      c.height = data.h;
    }
    software.putImageData(new ImageData(data.bytes, data.w, data.h), 0, 0);
    presented(pending);
    pending = null;
    if (playing || orbit || dirty) request();
    return;
  }
  if (data.kind === "missing-frame") {
    builds.buildingGrid = false;
    if (shapeOf(v.shape).body) {
      custom!.fallback();
      missedFrame = true;
      refresh();
    }
  }
  if (data.kind === "error") {
    error("The character could not load. Check your connection and try again.");
    return;
  }
  if (data.kind === "model") {
    if (Boolean(data.table) !== captured) throw Error("Wrong character");
    table = data.table;
    triangles = data.indices.length / 3;
    engine?.mesh(data.vertices, data.indices);
  }
  if (data.kind === "clip" || data.kind === "grid") {
    const geometry = builds.receive(data, v);
    if (data.kind === "grid" && builds.grid) {
      if (geometry) {
        triangles = geometry.indices.length / 3;
        engine?.mesh(geometry.vertices, geometry.indices);
      }
      engine?.grid(data.cells);
    }
  }
  generate();
  if (!triangles || builds.busy || (!table && !builds.clip) || !builds.grid) return;
  if (!ready) {
    enable(true);
    refresh();
    if (location.hash && !restored) tell("Unrecognized pose. Showing the starting view.", 3000);
    else tell("");
  }
  if (missedFrame) {
    tell("Theo couldn’t load. Showing Mira. Choose Theo to try again.", 4500);
    missedFrame = false;
  }
  button("share").disabled = button("readings").disabled = button("about").disabled = false;
  count();
  invalidate();
}
function boot() {
  enable(false);
  tell(captured ? "Loading the 3D scan…" : "Loading " + subject() + "…");
  try {
    const gl = scene.getContext("webgl2", { alpha: true, antialias: false });
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const cpuDriver =
      gl && info && /swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    if (gl && !cpuDriver) {
      try {
        engine = renderer(gl);
      } catch {
        engine = undefined;
      }
    }
    if (!engine) {
      const layer = document.createElement("canvas");
      layer.id = "software";
      layer.setAttribute("aria-hidden", "true");
      stage.insertBefore(layer, rig);
      software = layer.getContext("2d", { alpha: true });
      if (!software) throw Error("Missing canvas");
    }
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: captured ? "scan" : "mira" });
    if (software) worker.postMessage({ kind: "blocks", data: headland() });
    worker.onmessage = (event) => {
      try {
        receive(event);
      } catch {
        error("The character data could not be displayed. Reload to try again.");
      }
    };
    worker.onerror = () => error("The character engine could not start. Reload to try again.");
    worker.onmessageerror = () => error("The character data could not load.");
    generate();
  } catch (e) {
    console.error(e);
    error("The 3D view could not start in this browser.");
  }
}
scene.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  error("The 3D view was interrupted. Reload to restore it.");
});
scene.addEventListener("webglcontextrestored", () => {
  failed = false;
  last = 0;
  touches.clear();
  software?.canvas.remove();
  software = null;
  pending = null;
  engine = undefined;
  button("retry").hidden = true;
  builds = new Builds(captured);
  table = undefined;
  triangles = 0;
  refresh();
  boot();
});
function pressed(name: string, on: boolean) {
  button(name).setAttribute("aria-pressed", String(on));
}
function mark(group: string, n: number) {
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-" + group + "]")) {
    b.setAttribute("aria-pressed", String(Number(b.dataset[group]) === n));
  }
}
function divide() {
  const divider = byId("divider"),
    n = Math.round(v.split * 100);
  divider.hidden = n === 0 || n === 100;
  divider.style.setProperty("--cut", n + "%");
  button("handle").setAttribute("aria-valuenow", String(n));
  mark("view", v.split === 1 ? 0 : v.split === 0 ? 2 : 1);
}
function refresh() {
  if (!captured && byId("character").textContent !== subject()) {
    const name = subject();
    document.title = name + " in motion · Vapor World";
    byId("character").textContent = name;
    byId("title").textContent = "How " + name + " moves";
    scene.setAttribute("aria-label", sceneLabel.replace("Mira", name));
  }
  detail.value = String(v.level);
  range(detail);
  wind.value = String(Math.round(v.breeze * 100));
  range(wind);
  byId("percent").textContent = wind.value + "%";
  input("secondary").checked = v.physics;
  wind.disabled = !ready || (!captured && !v.physics);
  input("bones").checked = v.rig;
  pressed("turn", orbit);
  pressed("light", !!v.light);
  pressed("speed", slow);
  pressed("expand", expanded);
  button("expand").title = expanded ? "Show controls" : "Hide controls";
  button("expand").setAttribute("aria-label", button("expand").title);
  button("speed").textContent = slow ? "¼×" : "1×";
  mark("focus", v.focus);
  mark("dye", v.costume);
  mark("wear", v.wear);
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-part], [data-dye]")) {
    b.disabled = !ready || v.wear === 0;
    if (b.dataset.part) b.setAttribute("aria-pressed", String(!!(Number(b.dataset.part) & v.wear)));
  }
  mark("load", v.costume);
  byId("load").hidden = !captured || v.focus !== 2;
  mark("action", v.mode);
  const area = ["", "Body · ", "Body · ", "Body · ", "Head · ", "Face · ", "Eyes & lips · "][v.level - 6];
  byId("pitch").textContent = area + mm(v.level);
  detail.setAttribute("aria-valuetext", 2 ** v.level + " steps. " + area + mm(v.level));
  const tips = [
    "The whole figure uses one grid spacing.",
    "Eye and mouth spacing is 3.52 mm.",
    "Eye and mouth spacing is 1.76 mm.",
    "Eye and mouth spacing is 1.76 mm.",
    "The body stays at 3.52 mm. The head uses finer cubes.",
    "The face uses finer cubes than the hair and body.",
    "The finest cubes cover the eyes, nose, and mouth.",
  ];
  byId("extent").textContent =
    v.focus === 2 && v.level > 9
      ? "This refines the head. Legs stay at 3.52 mm."
      : v.focus === 3 && v.level > 9
        ? "The waist stays at 3.52 mm. Only the head gets finer."
        : tips[v.level - 6]!;
  mark("level", v.level);
  document.body.classList.toggle("expanded", expanded);
  document.body.classList.toggle("playing", playing);
  play.title = playing ? "Pause" : "Play";
  play.setAttribute("aria-label", play.title);
  divide();
  count();
  invalidate();
}

function group(name: string, onChange: (n: number) => void) {
  for (const el of document.querySelectorAll<HTMLButtonElement>("[data-" + name + "]")) {
    el.onclick = () => {
      onChange(Number(el.dataset[name]));
      refresh();
      generate();
    };
  }
}
let triedLoad = captured && v.focus === 2 && v.costume > 0;
group("focus", (n) => {
  if (captured && n !== 2) {
    v.costume = 0;
    triedLoad = false;
  }
  aim(n);
  orbit = false;
  v.level = n === 1 ? Math.max(v.level, captured ? 11 : 10) : n === 2 ? 9 : 8;
});
group("action", (n) => {
  v.mode = n;
  v.time = !captured && n === 1 ? 0.15 : 0;
  last = 0;
});
group("view", (n) => {
  v.split = [1, 0.5, 0][n]!;
});
group("wear", (n) => {
  v.wear = n;
});
group("part", (bit) => {
  v.wear ^= bit;
});
group("dye", (n) => {
  v.costume = n;
});
function loadTest() {
  triedLoad = true;
  paused();
  orbit = false;
  v.rig = true;
  v.yaw = -1.19;
  v.tilt = 0.08;
  v.zoom = 1.52;
  v.time = (240 / (v.mode + 1) + 10) / rate;
}
group("load", (n) => {
  // After the first demonstration, compare strengths without moving
  // the camera or the playhead, including when switching through Off.
  if (!triedLoad && n) loadTest();
  v.costume = n;
});
function level(n: number) {
  v.level = n;
  if (v.split === 1) v.split = 0;
}
group("level", level);
detail.oninput = () => {
  level(+detail.value);
  refresh();
  generate();
};
group("moment", (n) => {
  notes.close();
  tell("");
  paused();
  orbit = false;
  v.mode = captured ? 0 : 1;
  if (captured) {
    v.breeze = 1;
    v.costume = n === 2 ? 2 : 0;
    triedLoad = false;
  }
  v.physics = true;
  v.rig = n === 2;
  v.split = n === 0 ? 0.5 : 0;
  if (n === 3) {
    // Keep the chosen layers while reproducing the deepest crouch.
    v.level = 8;
    v.focus = 0;
    v.yaw = 1.41;
    v.tilt = 0.22;
    v.zoom = 1.08;
    v.time = 138 / rate;
    // On a phone the measurements button sits below the wardrobe.
    // Return focus to the fitting controls above the fold.
    document.querySelector<HTMLButtonElement>('[data-wear="0"]')!.focus({ preventScroll: true });
    document.querySelector("aside")!.scrollTop = 0;
    window.scrollTo(0, 0);
    return;
  }
  v.level = [12, 8, 9][n]!;
  aim([1, 0, 2][n]!);
  if (captured && n === 2) loadTest();
  else v.time = (captured ? [0, 240] : [63, 196, 228])[n]! / rate;
});
wind.oninput = () => {
  v.breeze = +wind.value / 100;
  refresh();
  generate();
};
input("secondary").onchange = (e) => {
  v.physics = (e.target as HTMLInputElement).checked;
  refresh();
  generate();
};
input("bones").onchange = () => {
  v.rig = input("bones").checked;
  invalidate();
};
play.onclick = toggle;
function seek(frame: number) {
  paused();
  v.time = ((frame + frameCount) % frameCount) / rate;
  invalidate();
}
button("back").onclick = () => seek(frameAt(v.time) - 1);
button("next").onclick = () => seek(frameAt(v.time) + 1);
time.oninput = () => seek(+time.value);
button("turn").onclick = () => {
  orbit = !orbit;
  last = 0;
  refresh();
};
button("speed").onclick = () => {
  slow = !slow;
  refresh();
};
button("light").onclick = () => {
  v.light = 1 - v.light;
  refresh();
};
function reset() {
  orbit = false;
  aim(v.focus);
  refresh();
}
button("reset").onclick = reset;
button("expand").onclick = () => {
  expanded = !expanded;
  if (expanded) window.scrollTo(0, 0);
  refresh();
};

const handle = button("handle");
const cut = (n: number) => {
  v.split = bound(n, 0.05, 0.95);
  divide();
  invalidate();
};
handle.onpointerdown = (e) => handle.setPointerCapture(e.pointerId);
handle.onpointermove = (e) => {
  if (!handle.hasPointerCapture(e.pointerId)) return;
  const rect = stage.getBoundingClientRect();
  cut((e.clientX - rect.left) / rect.width);
};
handle.onkeydown = (e) => {
  switch (e.key) {
    case "ArrowLeft":
    case "ArrowDown":
      cut(v.split - 0.01);
      break;
    case "ArrowRight":
    case "ArrowUp":
      cut(v.split + 0.01);
      break;
    case "Home":
      cut(0.05);
      break;
    case "End":
      cut(0.95);
      break;
    default:
      return;
  }
  e.preventDefault();
};
function zoom(n: number) {
  v.zoom = bound(n, 0.6, 2.7);
  invalidate();
}
function rotate(x: number, y: number) {
  if (orbit) {
    orbit = false;
    pressed("turn", false);
  }
  v.yaw = angle(v.yaw + x);
  v.tilt = bound(v.tilt + y, -0.35, 1);
  invalidate();
}
const touches = new Map<number, [number, number]>();
function span() {
  const [a, b] = touches.values();
  return a && b ? Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) : 0;
}
scene.onpointerdown = (e) => {
  if (!ready || e.button !== 0) return;
  scene.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, [e.clientX, e.clientY]);
};
scene.onpointermove = (e) => {
  const prev = touches.get(e.pointerId);
  if (!prev) return;
  const before = span();
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (before) {
    zoom((v.zoom * span()) / before);
    return;
  }
  rotate(((prev[0] - e.clientX) * 5) / scene.clientWidth, ((e.clientY - prev[1]) * 2.1) / scene.clientHeight);
};
scene.onlostpointercapture = (e) => {
  touches.delete(e.pointerId);
};
scene.ondblclick = reset;
scene.addEventListener(
  "wheel",
  (e) => {
    if (!ready || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    zoom(v.zoom * Math.exp(-0.0018 * e.deltaY));
  },
  { passive: false },
);
scene.onkeydown = (e) => {
  if (!ready) return;
  switch (e.key) {
    case "ArrowLeft":
      rotate(-0.12, 0);
      break;
    case "ArrowRight":
      rotate(0.12, 0);
      break;
    case "ArrowDown":
      rotate(0, -0.06);
      break;
    case "ArrowUp":
      rotate(0, 0.06);
      break;
    case "+":
    case "=":
      zoom(v.zoom * 1.1);
      break;
    case "-":
      zoom(v.zoom / 1.1);
      break;
    case "Home":
      reset();
      break;
    default:
      return;
  }
  e.preventDefault();
};
document.addEventListener("keydown", (e) => {
  if (!ready || document.querySelector("dialog[open]")) return;
  if (e.key === "Escape" && expanded) {
    expanded = false;
    refresh();
  } else if (e.key === "Escape") custom?.leave(true);
  if (e.code === "Space" && (e.target === document.body || e.target === scene)) {
    e.preventDefault();
    if (!e.repeat) toggle();
  }
});

const compare = button("compare");
const result = byId("result");
let run = 0,
  step = 0,
  totals = { mesh: 0, voxels: 0 };
const pairs = 12;
let comparison: { cam: Camera; view: typeof v; frame: Float32Array } | undefined;
function stopTiming() {
  run++;
  comparison = undefined;
  compare.disabled = false;
  result.textContent = "";
}

function nextPair(id: number) {
  requestAnimationFrame(() => {
    if (id !== run || !notes.open || !comparison) return;
    if (!ready || !worker || document.hidden || builds.busy) return stopTiming();
    const { cam, view, frame } = comparison;
    const [w, h] = cam.screen;
    const reverse = step % 2 === 0;
    if (engine) {
      try {
        timed(id, engine.measure(cam, view, frame, reverse));
      } catch {
        stopTiming();
        result.textContent = "The browser could not time this frame.";
      }
    } else {
      const values = softwarePose(cam, view, frame);
      worker.postMessage({ kind: "probe", run: id, reverse, values, w, h }, [values.buffer]);
    }
  });
}

function timed(id: number, times: Times) {
  if (id !== run || !notes.open || !comparison) return;
  if (step >= 0) {
    totals.mesh += times.mesh;
    totals.voxels += times.voxels;
  }
  if (++step < pairs) return nextPair(id);
  comparison = undefined;
  compare.disabled = false;
  result.textContent =
    totals.mesh + totals.voxels === 0
      ? "The browser timer is too coarse for this view."
      : "Mesh " + timeLabel(totals.mesh / pairs) + " · Voxels " + timeLabel(totals.voxels / pairs);
}

compare.onclick = () => {
  if (!ready || !notes.open || builds.busy) return;
  // A resize during a trial can change the camera's CSS height. Keep a
  // single snapshot for every pair, including the worker fallback.
  comparison = {
    cam: camera(scene.width, scene.height, v, pose, scene.clientHeight, captured),
    view: { ...v, breeze: captured ? 0.77 : v.breeze },
    frame: pose.slice(),
  };
  compare.disabled = true;
  result.textContent = "Measuring this pose…";
  totals = { mesh: 0, voxels: 0 };
  step = -2; // Warm up both orders before collecting samples.
  nextPair(++run);
};
notes.addEventListener("close", stopTiming);

function inspect() {
  const { clip, grid } = builds;
  if (!grid || (!table && !clip) || !triangles) return;
  const stats = byId("stats");
  stats.replaceChildren();
  const row = (key: string, value: string) => {
    const dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = key;
    dd.textContent = value;
    stats.append(dt, dd);
  };
  updatePose();
  row("Frame", frameAt(v.time) + " / 479");
  row("Mesh triangles", number(triangles));
  row("Renderer", software ? "Rust · CPU" : "WebGL 2");
  row("Canvas", scene.width + " × " + scene.height);
  row("Cubes", number(grid.count));
  row("Cube buffer", ((grid.count * record) / 1048576).toFixed(2) + " MiB");
  row("Smallest pitch", mm(v.level >= 7 && v.level <= 9 ? Math.min(10, v.level + 2) : v.level));
  row("Build cubes", grid.ms.toFixed(1) + " ms");
  if (table) {
    row("Squat samples", String(keys));
    row("Hip drop", Math.max(0, 1000 * (0.91 - pose[positions + 1]!)).toFixed(1) + " mm");
    if (v.focus === 2) row("Calf indentation", displacement());
  } else if (clip) {
    row("Compute 4 s of motion", clip.ms.toFixed(1) + " ms");
    row("Calf shift", (1000 * Math.max(pose[state + 8]!, pose[state + 12]!)).toFixed(2) + " mm");
    row(
      "Calf volume change",
      (100 * Math.max(Math.abs(pose[state + 9]!), Math.abs(pose[state + 13]!))).toFixed(2) + "%",
    );
  }
  byId("method").textContent = software
    ? "The timer runs inside the worker and excludes pixel transfer."
    : "The timer includes a one-pixel read to wait for the GPU.";
  stopTiming();
  notes.showModal();
  notes.scrollTop = 0;
}
button("readings").onclick = inspect;
button("about").onclick = inspect;
button("share").onclick = async () => {
  paused();
  orbit = false;
  pressed("turn", false);
  const hash = encode(v);
  Object.assign(v, decode(hash, captured));
  refresh();
  const url = new URL(location.href);
  url.search = captured ? "?model=scan" : "";
  url.hash = hash;
  try {
    history.replaceState(null, "", url);
  } catch {
    /* Local files may forbid replacing history. */
  }
  try {
    await navigator.clipboard.writeText(url.href);
    tell("Pose link copied", 1900);
  } catch {
    byId<HTMLDialogElement>("manual").showModal();
    const link = input("link");
    link.value = url.href;
    link.focus();
    link.select();
  }
};
for (const d of document.querySelectorAll("dialog")) {
  d.onclose = () => {
    last = 0;
    invalidate();
  };
}
window.addEventListener("hashchange", () => {
  const score = decode(location.hash, captured);
  if (score) {
    notes.close();
    paused();
    orbit = false;
    custom?.leave(false);
    Object.assign(v, score);
    triedLoad = captured && v.focus === 2 && v.costume > 0;
    refresh();
    generate();
  } else if (ready) tell("Unrecognized pose. Kept the current view.", 2500);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopTiming();
    cancelAnimationFrame(raf);
    raf = 0;
  } else {
    last = 0;
    invalidate();
  }
});
new ResizeObserver(invalidate).observe(stage);
refresh();
boot();
