// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Act, characterLink, cities, cityId, clock, seedOf, shiftOf, Stat, ticksPerSecond, type Command, type Reply, type View } from "./model";
import { Soundscape } from "./sound";
import { Ground, overlook } from "./ground";
import { Orbit } from "./orbit";
import { Fleet, type Ride } from "./rides";
import { thumbstick } from "./thumbstick";
import { chart, cityView, districtAt, districtCenter, familySeed, islands, skylines, workHeight } from "./atlas";
import { neighborhood, neighborhoods } from "./neighborhoods";
import { canJump, cityEdition, precedesYear, readJourney, saveKey, undo, type Journey } from "./journal";
import { Renderer, type Camera } from "./render";
import { firstStep, sharpness, steps } from "./sharpness";
import { sanFrancisco } from "./san-francisco";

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
  let region: Awaited<ReturnType<typeof import("./region/region").region>> | undefined;
  let loadingRegion = false, enterRegion = false, readyToShow = false;
  const fail = (message: string) => {
    if (region?.active) {
      region.activate(false);
      enterRegion = true;
    }
    readyToShow = false;
    notice.hidden = false;
    notice.textContent = message;
    document.body.classList.remove("ready");
  };
  const sound = new Soundscape();
  const toggleSound = byId<HTMLButtonElement>("sound");
  let audible = false;
  toggleSound.onclick = async () => {
    toggleSound.disabled = true;
    try {
      audible = await sound.toggle();
      toggleSound.setAttribute("aria-pressed", String(audible));
      toggleSound.textContent = audible ? "Mute sound" : "Enable sound";
    } catch { toggleSound.textContent = "Retry sound"; }
    finally { toggleSound.disabled = false; }
  };
  let pic: Renderer;
  const small = matchMedia("(pointer: coarse)").matches, shift = shiftOf(location.search, small), side = 2 ** shift;
  const params = new URLSearchParams(location.search);
  // Keep explicit island seeds, save links, and Workshop deep links intact.
  const planet = !params.size || params.get("map") === "earth" ||
    (params.has("lat") && params.has("lon")) || (params.has("city") && !cityId(location.search));
  const field = new Ground(side), seed = seedOf(location.search), city = cityId(location.search) || (planet ? 3 : 0);
  const key = saveKey(seed, shift, city);
  const place = cities[city - 1]?.[0] ?? islands[seed % 8]![0];
  if (city) {
    document.body.classList.add("city");
    document.title = place + " · Vapor World";
    notice.textContent = planet ? "Loading Earth…" : "Loading " + place;
    byId("facts").setAttribute("aria-label", place);
    byId("bar").setAttribute("aria-label", "City controls");
    byId("notes-title").textContent = "City controls";
    canvas.setAttribute("aria-label", canvas.getAttribute("aria-label")!.replace("A voxel island with weather and animals", place + " with construction robots"));
  }
  const saved = () => {
    try { return readJourney(localStorage.getItem(key), seed, shift, city); } catch { return null; }
  };
  let journey = params.has("resume") ? saved() : null;
  if (params.has("undo")) {
    try {
      journey = readJourney(sessionStorage.getItem(key), seed, shift, city);
      sessionStorage.removeItem(key);
    } catch { journey = null; }
    params.delete("undo");
    history.replaceState(null, "", location.pathname + "?" + params);
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let fleet: Fleet | undefined, look = 0, lastChart = 0;
  let stroke = journey?.edits.at(-1)?.[6] ?? 0;
  let timeout = 0;
  const toast = (message: string) => {
    const node = byId("toast");
    node.textContent = message;
    node.hidden = false;
    clearTimeout(timeout);
    timeout = window.setTimeout(() => { node.hidden = true; }, 3000);
  };
  try {
    pic = new Renderer(canvas, side, reduced);
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
    return;
  }
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "island" });
  const send = (data: Command, transfer: Transferable[] = []) => worker.postMessage(data, transfer);
  const state: { view: View | null; frames: number; gaps: number[]; costs: number[]; gpu: number[]; checked: Reply | null } = { view: null, frames: 0, gaps: [], costs: [], gpu: [], checked: null };
  let pending: View | null = null, arrived = 0, rate = 1, broken = false;

  let generation = 0;
  const refresh = () => {
    settled = false;
    field.clearTiles();
    pic.cut();
    send({ t: "refresh", generation: ++generation });
    if (pending) {
      send({ t: "drawn", buffer: pending.buffer }, [pending.buffer]);
      pending = null;
    }
  };

  const visit = (id: number, mode = "", target = city) => {
    const url = new URL(location.href);
    if(planet) for (const key of ["lat","lon","map"]) url.searchParams.delete(key);
    if (target) url.searchParams.set("city", cities[target - 1]![1]);
    else url.searchParams.delete("city");
    url.searchParams.set("seed", String(id));
    url.searchParams.set("size", String(side));
    url.searchParams.delete("resume");
    url.searchParams.delete("undo");
    url.searchParams.delete("view");
    if (mode) url.searchParams.set(mode, "1");
    location.assign(url);
  };
  const checkpoint = key + ".before-year";
  const expanded = cityEdition(city, journey) === 2;
  if (!city) {
    byId("to-sf").hidden = false;
    byId("to-sf").onclick = () => visit(seed, "", 3);
  }
  let checkpointHere = false;
  let life: ReturnType<typeof sanFrancisco> | undefined;
  let writing = false, rewind = false, jump = false;
  const save = (back: boolean) => {
    if (writing || !settled) return;
    writing = true;
    rewind = back;
    send({ t: "save" });
  };
  byId("save").onclick = () => save(false);
  byId("undo").onclick = () => save(true);
  worker.onerror = () => fail("The simulation stopped. Reload to start it again.");
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data.t === "failed") fail(data.message);
    else if (data.t === "view") {
      // A delta already in transit cannot complete a replacement scene.
      if (data.generation === generation) pending = data;
      else send({ t: "drawn", buffer: data.buffer }, [data.buffer]);
    }
    else if (data.t === "progress") {
      let label = notice.querySelector("span");
      if (!label) {
        label = document.createElement("span");
        const cancel = document.createElement("button");
        cancel.textContent = "Start fresh";
        cancel.onclick = () => visit(seed);
        notice.replaceChildren(label, cancel);
      }
      label.textContent = `Returning to ${place} · ${data.percent}% `;
    } else if (data.t === "stopped") {
      pace(0);
      toast(data.launched ? "Liftoff · Press Play to follow the flight." : "Three days without a launch. Check Orbit for the cause.");
    } else if (data.t === "limit") {
      life?.resetPolicy();
      byId("year-result").textContent = "The history is full. Save this map and start another seed.";
      toast("City history is full.");
    } else if (data.t === "journal") {
      writing = false;
      const j: Journey = { version: 1, seed, shift, ...(city ? { city } : {}), tick: data.tick, drainage: journey?.drainage ?? 0, edits: data.edits, vehicles: fleet?.snapshot() };
      if (data.history) j.history = data.history;
      if (data.history && cityEdition(city, journey) === 2) j.streets = 2;
      if (rewind && !j.edits.length) return toast("There are no edits to undo.");
      try {
        const raw = JSON.stringify(rewind ? undo(j) : j);
        if (!readJourney(raw, seed, shift, city)) throw Error();
        if (jump) {
          if (!j.history || !canJump(j.history)) {
            byId("year-result").textContent = "This city has reached its jump limit. Its checkpoint is available until you close this tab.";
            return;
          }
          sessionStorage.setItem(checkpoint, raw);
          checkpointHere = true;
          byId<HTMLButtonElement>("restore-year").disabled = false;
          send({ t: "year" });
          byId("year-result").textContent = "Checkpoint saved in this tab. Rewind to return to it.";
        } else if (rewind) {
          sessionStorage.setItem(key, raw);
          visit(seed, "undo");
        } else {
          localStorage.setItem(key, raw);
          toast(`Saved ${place} · ${data.edits.length} ${data.edits.length === 1 ? "edit" : "edits"}`);
        }
      } catch {
        if (jump) byId("year-result").textContent = "The browser could not store a checkpoint. The year has not advanced.";
        else toast("The browser could not store this map. Keep the tab open.");
      } finally { jump = false; }
    } else state.checked = data;
  };
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    broken = true;
    sound.quiet();
    release();
    send({ t: "run", rate: 0 });
    fail("Restoring the view. Your world is open in this tab.");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    try {
      const detail = pic.detail;
      pic = new Renderer(canvas, side, reduced);
      pic.detail = detail;
      pic.fleet = fleet;
      cam = pic.cam;
      Object.assign(cam, want);
      free.reset();
      refresh();
      broken = false;
      last = performance.now();
    } catch { fail("The graphics card could not restore the view. Reload to try again."); }
  });

  // The camera eases toward where it was asked to go.
  const free = new Orbit();
  let cam = pic.cam;
  let framing: Camera | undefined;
  let followSite = false;
  const home = { yaw: 0.42, pitch: 0.2, far: side * 0.3, x: side * 0.5, y: 0, z: side * 0.5 }, want = { ...home };
  let settled = false;

  // ---- tools ----
  const radius: Record<number, number> = { [Act.rock]: 7, [Act.fire]: 6, [Act.lava]: 5, [Act.seeds]: 20 };
  let tool = -1;
  Object.assign(radius, { [Act.slab]: 1, [Act.timber]: 1, [Act.glass]: 1, [Act.remove]: 1, [Act.pave]: 4 });
  const adjust = (delta: number) => {
    if (tool < 0) return;
    const limit = tool === Act.remove ? 1 : tool === Act.pave ? 12 : tool >= Act.slab ? 5 : 24;
    radius[tool] = Math.max(1, Math.min(limit, reach() + delta));
    byId("size").textContent = String(reach());
  };
  const reach = () => radius[tool] ?? 10;
  const tools = [...document.querySelectorAll<HTMLButtonElement>("#tools button, #turn")];
  const menus = [...document.querySelectorAll<HTMLButtonElement>("[data-menu]")];
  let menu = "";
  const openMenu = (name: string) => {
    menu = name;
    byId("palette").hidden = !name;
    for (const b of menus) b.setAttribute("aria-expanded", String(name === b.dataset.menu));
    for (const b of tools) b.hidden = Number(b.value) >= 0 && (Number(b.value) >= Act.slab) !== (name === "build");
  };
  const choose = (next: number) => {
    if (next >= 0) life?.stop();
    openMenu(next < 0 ? "" : next >= Act.slab ? "build" : "shape");
    tool = next;
    painting = null;
    byId("brush").hidden = tool < 0;
    byId("brush-name").textContent = tools.find(b => Number(b.value) === tool)?.textContent ?? "";
    adjust(0);
    pic.aim = [0, 0, 0, 0];
    canvas.classList.toggle("tool", tool >= 0);
    for (const b of tools) b.setAttribute("aria-pressed", String(Number(b.value) === tool));
  };
  for (const b of menus) b.onclick = () => {
    life?.stop();
    const to = menu === b.dataset.menu ? "" : b.dataset.menu!;
    choose(-1);
    openMenu(to);
    facts.open = false;
  };
  const colors = ["#afa7a5", "#edc788", "#66bce0", "#bf7d55", "#cac5bf", "#fc733c", "#e34f32", "#849e5a", "#c1b5a6", "#d4966b", "#8ecfd1", "#f9bc60", "#c78776"];
  for (const b of tools) {
    b.style.setProperty("--ink", colors[Number(b.value)] ?? "transparent");
    b.onclick = () => choose(Number(b.value));
  }
  byId("smaller").onclick = () => adjust(-1);
  byId("larger").onclick = () => adjust(1);
  const pause = byId<HTMLButtonElement>("pause"), fast = byId<HTMLButtonElement>("fast");
  const pace = (next: number) => {
    rate = next;
    if (!next || document.hidden) sound.quiet();
    pause.textContent = rate ? "Pause" : "Play";
    if (life) fast.removeAttribute("aria-pressed");
    else fast.setAttribute("aria-pressed", String(rate === 3));
    send({ t: "run", rate: document.hidden || region?.active ? 0 : rate });
  };
  pause.onclick = () => pace(rate ? 0 : 1);
  fast.onclick = () => pace(rate === 3 ? 1 : 3);
  document.addEventListener("visibilitychange", () => pace(rate));
  const notes = byId<HTMLDialogElement>("notes");
  byId("about").onclick = () => { release(); notes.showModal(); };
  notes.onclick = (e) => {
    if (e.target === notes) notes.close();
  };

  const atlas = byId<HTMLDialogElement>("chart"), facts = byId<HTMLDetailsElement>("numbers");
  const rideNames = { truck: "Pickup", skiff: "Skiff", glider: "Glider" };
  const steer = thumbstick(byId("steer"), "steer");
  const throttle = thumbstick(byId("throttle"), "throttle");
  const releaseSticks = () => { steer.reset(); throttle.reset(); };
  addEventListener("resize", releaseSticks);
  const displayRide = () => {
    life?.stop();
    const mounted = fleet?.mounted;
    release();
    steer.flight(mounted === "glider");
    free.reset();
    choose(-1);
    facts.open = false;
    byId("drive").hidden = !mounted;
    document.body.classList.toggle("riding", !!mounted);
    byId("instructions").textContent = mounted === "glider" ? "W launch · A/D turn · R/F altitude · S brake" : "W/S drive · A/D steer · Space brake";
    pic.cut();
    if (mounted) canvas.focus({ preventScroll: true });
  };
  const ride = (kind: Ride) => {
    if (!fleet?.mount(kind)) return;
    displayRide();
    if (!rate) pace(1);
  };
  const exit = (orbit: boolean) => {
    if (!fleet?.mounted) return;
    const p = orbit ? fleet.position(fleet.mounted) : fleet.exit();
    if (!p) return toast("Stop beside dry ground to exit, or choose Orbit.");
    fleet.leave();
    framing = undefined;
    Object.assign(want, { x: p[0], y: p[1] + 3, z: p[2], far: orbit ? 90 : 22, yaw: cam.yaw, pitch: .38 });
    displayRide();
    canvas.focus();
  };
  const recover = () => {
    release();
    if (!fleet?.recover()) toast("The launch site is blocked. Try Orbit to clear it.");
    else pic.cut();
  };
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-ride]")) button.onclick = () => ride(button.dataset.ride as Ride);
  byId("exit").onclick = () => exit(false);
  byId("orbit").onclick = () => exit(true);
  byId("recover").onclick = recover;

  const id = byId<HTMLInputElement>("seed");
  const palette = byId("palette");
  new ResizeObserver(() => {
    document.body.style.setProperty("--shelf", `${palette.offsetHeight}px`);
  }).observe(palette);
  id.value = String(seed);
  byId("place").textContent = place;
  byId("map-title").textContent = "Current map · " + place;
  const locate = (x: number, z: number, reset = false, subject?: Camera) => {
    life?.stop();
    exit(true);
    framing = city && reset ? home : subject;
    followSite = false;
    Object.assign(want, framing ?? (reset ? home : { x, z, y: field.orbitLevel(x, z) + 3, far: 135, pitch: .62 }));
    Object.assign(cam, want);
    free.reset();
    pic.cut();
    atlas.close();
    canvas.focus();
  };
  if (city === 3 && (!journey || journey.history)) {
    life = sanFrancisco(field, {
      view: () => state.view!, playing: () => !!rate, pause: () => pace(rate ? 0 : 1),
      policy: policy => send({ t: "policy", policy }),
      seek: () => { pace(1); send({ t: "seek" }); },
      prepare: () => { release(); choose(-1); facts.open = false; },
      locate: pose => {
        followSite = false;
        framing = { ...pose };
        Object.assign(cam, pose);
        Object.assign(want, pose);
        free.reset();
        pic.cut();
        canvas.focus({ preventScroll: true });
      },
      district: (x, z) => locate(x, z),
      focus: () => { pic.cut(); canvas.focus({ preventScroll: true }); },
      jump: () => {
        if (writing || !settled) return;
        pace(0);
        jump = true;
        save(false);
      },
      checkpoint: () => {
        try {
          const before = readJourney(sessionStorage.getItem(checkpoint), seed, shift, city);
          return !!before && (checkpointHere || precedesYear(before, journey));
        } catch { return false; }
      },
      restore: () => {
        try {
          const raw = sessionStorage.getItem(checkpoint);
          if (!raw || !readJourney(raw, seed, shift, city)) throw Error();
          sessionStorage.setItem(key, raw);
          visit(seed, "undo");
        } catch { byId("year-result").textContent = "This checkpoint is unavailable."; }
      },
    });
  }
  const worksite = byId<HTMLButtonElement>("worksite");
  const workJump = document.createElement("button");
  if (city) {
    worksite.hidden = byId("city-guide").hidden = byId("construction").hidden = false;
    byId("city-help").hidden = byId("districts").hidden = false;
    byId("report-name").textContent = facts.querySelector("summary")!.textContent = "City report";
    byId("trade-title").textContent = "Deliveries";
    byId("chart-title").textContent = place + " atlas";
    byId("map").setAttribute("aria-label", place + " map. Select a point to visit.");
    const skyline = skylines[city - 1]!;
    if (expanded) neighborhoods(field, camera => {
      choose(-1);
      facts.open = false;
      locate(camera.x, camera.z, false, camera);
    });
    byId("ring").textContent = skyline.districts[1];
    byId("center").textContent = "Next district";
    skyline.districts.forEach((name, i) => {
      const button = document.createElement("button");
      button.dataset.district = String(i);
      button.textContent = name;
      button.onclick = () => {
        const { x, z } = districtCenter(state.view!.urban!, i);
        locate(x, z);
      };
      byId("districts").append(button);
    });
    const visitSite = (stop: "site" | number) => {
      const urban = state.view?.urban;
      if (!urban || (stop === "site" && !urban[8])) return;
      const view = cityView(field, city, urban, innerWidth / innerHeight, stop);
      choose(-1);
      facts.open = false;
      locate(view.x, view.z, false, view);
      followSite = stop === "site";
    };
    workJump.textContent = "Construction site";
    worksite.onclick = workJump.onclick = () => visitSite("site");
    byId("landmarks").append(workJump);
    skyline.landmarks.forEach((name, i) => {
      const b = document.createElement("button");
      b.dataset.landmark = String(i);
      b.textContent = name;
      b.onclick = () => visitSite(i);
      byId("landmarks").append(b);
    });
  }
  const status = ["No road", "Open", "Flooded", "Road missing", "Obstructed", "Rechecking"];
  const guidance = [
    "There is no through road.",
    "The green diamond marks a low crossing. Pour water onto the road to interrupt deliveries.",
    "The orange diamond marks a flood. Dig a channel to drain the crossing.",
    "The road surface is missing. Level the ground and use Build to pave the gap.",
    "Clear solid blocks or wait for lava to cool at the orange diamond.",
    "The road will reopen after three inspections find it passable.",
  ];
  byId("crossing").onclick = () => {
    if (!state.view) return;
    const s = state.view.survey;
    if (!s[34]) return;
    locate(s[32]! + .5, s[33]! + .5);
    Object.assign(want, { yaw: -Math.PI / 2 - s[35]! / 1000 + .56, pitch: .88, far: 62 });
    Object.assign(cam, want);
    toast(status[s[34]!]! + " · " + guidance[s[34]!]!);
  };
  const map = byId<HTMLCanvasElement>("map");
  map.onclick = e => {
    const rect = map.getBoundingClientRect();
    locate((e.clientX - rect.left) * side / rect.width, (e.clientY - rect.top) * side / rect.height);
  };
  const resume = byId<HTMLButtonElement>("resume");
  const departure = byId("departure");
  let selectedCity = city;
  function destination() {
    const list = byId(selectedCity ? "cities" : "destinations");
    if (list.nextElementSibling !== departure) list.after(departure);
    const n = id.valueAsNumber;
    let j = null;
    if (id.validity.valid) {
      try { j = readJourney(localStorage.getItem(saveKey(n, shift, selectedCity)), n, shift, selectedCity); } catch { /* Storage may be disabled. */ }
    }
    const target = cities[selectedCity - 1]?.[0] ?? islands[n % 8]?.[0];
    byId("saved").textContent = !id.validity.valid ? "Enter a whole seed from 1 to 2147483647."
      : j ? `${target} · Saved at tick ${j.tick} · ${j.edits.length} ${j.edits.length === 1 ? "edit" : "edits"}`
      : `${target} · No save for this seed and size.`;
    resume.disabled = !j;
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-family]")) button.setAttribute("aria-pressed", String(!selectedCity && n % 8 === Number(button.dataset.family)));
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-city]")) button.setAttribute("aria-pressed", String(button.dataset.city === cities[selectedCity - 1]?.[1]));
  }
  cities.forEach(([name, slug], i) => {
    const button = document.createElement("button");
    button.dataset.city = slug;
    button.textContent = name;
    button.onclick = () => {
      selectedCity = i + 1;
      if (!id.validity.valid) id.value = String(seed);
      destination();
      byId("sail").scrollIntoView({ block: "nearest" });
    };
    byId("cities").append(button);
  });
  islands.forEach(([name, description], i) => {
    const button = document.createElement("button"), note = document.createElement("small");
    button.dataset.family = String(i);
    button.textContent = name;
    note.textContent = description;
    button.append(note);
    button.onclick = () => {
      selectedCity = 0;
      id.value = String(familySeed(id.validity.valid ? id.valueAsNumber : seed, i));
      destination();
      byId("sail").scrollIntoView({ block: "nearest" });
    };
    byId("destinations").append(button);
  });
  id.oninput = destination;
  byId("shuffle").onclick = () => {
    id.value = String(familySeed(1 + Math.floor(Math.random() * (2 ** 31 - 2)), (id.validity.valid ? id.valueAsNumber : seed) % 8));
    destination();
  };
  byId("sail").onsubmit = e => { e.preventDefault(); visit(id.valueAsNumber, "", selectedCity); };
  resume.onclick = () => visit(id.valueAsNumber, "resume", selectedCity);
  byId("atlas").onclick = () => {
    if (!state.view) return;
    life?.stop();
    release();
    destination();
    byId("closure").textContent = guidance[state.view.survey[34]!]!;
    chart(map, field, cam, state.view.survey, false);
    atlas.showModal();
    atlas.scrollTop = 0;
  };
  byId("home").onclick = () => locate(home.x, home.z, true);
  byId("center").onclick = () => { const s = state.view!.survey; locate(s[6]!, s[7]!); };
  byId("survey").onclick = () => {
    life?.stop();
    if (!facts.open) choose(-1);
    facts.open = !facts.open;
    if (facts.open) {
      if (state.view) report(state.view);
      requestAnimationFrame(() => { byId("facts").scrollTop = byId("sample").offsetTop - 86; });
    }
  };

  let previous: Int32Array | undefined;
  const table = (name: string, rows: Record<string, string | number>) => {
    const parent = byId(name);
    let i = 0;
    for (const [label, value] of Object.entries(rows)) {
      if (!parent.children[i]) parent.append(document.createElement("dt"), document.createElement("dd"));
      parent.children[i++]!.textContent = label;
      parent.children[i++]!.textContent = String(value);
    }
  };
  function report(v: View) {
    const s = v.survey;
    const u = v.urban;
    if (u && city) {
      const district = byId("district"), x = cam.x * 1024 / side, z = cam.z * 1024 / side;
      const label = expanded ? neighborhood(x, z, side) || districtAt(city, side, u, cam.x, cam.z) :
        v.civic && x >= 576 && x <= 624 && z >= 640 && z <= 784 ? "Mission Bay" :
        v.civic && x >= 432 && x <= 624 && z >= 560 && z <= 608 ? "SoMa" : districtAt(city, side, u, cam.x, cam.z);
      if (district.textContent !== label) district.textContent = label;
      const floors = `${u[0]} new ${u[0] === 1 ? "floor" : "floors"}`;
      const workers = `${u[1]} active ${u[1] === 1 ? "robot" : "robots"}`;
      const site = u[8]! > 0 && u[9]! > 0;
      worksite.disabled = workJump.disabled = !site;
      byId("skyline").textContent = `Day ${u[6]} · ${floors}`;
      byId("site-action").textContent = site ? "Visit construction" : "No active site";
      byId("city-report").textContent = `${workers} · ${floors} · ${u[5]} ${u[5] === 1 ? "building" : "buildings"} completed`;
      if (facts.open) table("builders", {
        Day: u[6]!, "Active robots": u[1]!, "New floors": u[0]!, "New buildings": u[5]!,
        "Recycled floors": u[182]!, "Residential floors": u[183]!, "Workplace floors": u[184]!,
        "Stored materials": u[2]!, "Power reserves": u[7]!, "Blocked sites": u[3]!, "Building plots": u[4]!,
      });
    }
    const change = (message: string) => {
      const events = byId("changes"), row = document.createElement("li");
      row.textContent = clock(v.stat[Stat.time]!) + " · " + message;
      events.prepend(row);
      if (events.children.length > 6) events.lastChild?.remove();
    };
    if (previous) {
      if (previous[10]! > s[10]!) {
        change(`${status[s[34]!]} at ${s[32]}, ${s[33]}. See the atlas.`);
        toast("Delivery route blocked · Open the atlas to find it.");
      }
      if (previous[10]! < s[10]!) change("Route reopened.");
      if (previous[14]! < s[14]!) change("A building lost support.");
      if (previous[8]! < s[8]!) change("A new building opened.");
      if (previous[17]! < s[17]!) change("A new generation of birds hatched.");
    }
    previous = s;
    if (facts.open) {
      table("trade", { Crossing: status[s[34]!]!, [city ? "Districts" : "Towns"]: s[15]!, Buildings: `${s[8]} / ${s[9]}`, "Open routes": `${s[10]} / ${s[11]}`, "Queued cargo": s[12]!, Delivered: s[13]!, Collapses: s[14]! });
      table("life", { Saplings: s[21]!, "Birds feeding": s[18]!, "Mean foot width": s[16] + "%", Generation: s[17]!, "Births / deaths": `${s[19]} / ${s[20]}` });
      table("sample", { Position: `${s[24]}, ${s[25]}`, Surface: ["Ground", "Asphalt", "Center line", "Edge line", "Deck", "Cobbles", "Crosswalk", "Sidewalk", "Plaza", "Wharf"][s[31]!]!, "Water depth": (s[26]! / 96).toFixed(2), Sand: Math.round(s[27]! / 2.55) + "%", Saturation: s[28] + "%", "Pore pressure": s[29]!, "Slip angle": Math.round(Math.atan(s[30]! / 96) * 180 / Math.PI) + "°" });
    }
  }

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
  const paint = (e: PointerEvent, kind = tool) => {
    if (audible) sound.tap(kind);
    send({ t: "paint", kind, r: kind === Act.remove ? 1 : reach(), ray: pic.ray(e.clientX, e.clientY), stroke });
  };
  let nextStamp = 0, pinch = false, active = -1;
  const release = () => {
    painting = null;
    releaseSticks();
    pointer = null;
    touch.clear();
    held.clear();
    pinch = stamped = false;
    look = 0;
  };
  canvas.onpointerdown = (e) => {
    life?.stop();
    canvas.setPointerCapture(e.pointerId);
    touch.set(e.pointerId, e);
    if (touch.size > 1) {
      pinch = true;
      painting = null;
      return;
    }
    stamped = false;
    if (fleet?.mounted || e.shiftKey || tool < 0 || e.button === 1) return;
    active = e.button === 2 ? Act.remove : tool;
    stroke++;
    painting = e;
    nextStamp = performance.now() + (e.pointerType === "touch" ? 190 : 100);
    if (e.pointerType !== "touch") paint(e, active);
  };
  let stamped = false;
  canvas.onpointermove = (e) => {
    if (e.pointerType !== "touch") pointer = e;
    const was = touch.get(e.pointerId);
    if (!was) return;
    const x = e.clientX - was.clientX, y = e.clientY - was.clientY;
    if (fleet?.mounted) look -= x * .007;
    else if (painting) painting = e;
    else if (touch.size === 2) {
      const other = [...touch.values()].find(p => p.pointerId !== e.pointerId)!;
      const gap = (p: PointerEvent) => Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
      zoom(gap(e) / gap(was));
      pan(x / 2, y / 2);
    } else if (!pinch) {
      if (e.shiftKey || e.buttons > 1) pan(x, y);
      else orbit(x, y);
    }
    touch.set(e.pointerId, e);
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = e => {
    if (!touch.delete(e.pointerId)) return;
    if (e.type === "pointerup" && painting && !pinch && !stamped && e.pointerType === "touch") paint(e, active);
    painting = null;
    stamped = false;
    if (!touch.size) pinch = false;
  };
  canvas.onpointerleave = () => { pointer = null; };
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.addEventListener("wheel", e => {
    life?.stop();
    e.preventDefault();
    if (!fleet?.mounted) zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : e.ctrlKey ? .01 : .0015)));
  }, { passive: false });
  canvas.onkeydown = e => {
    if (fleet?.mounted) return;
    const turn = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (turn) { life?.stop(); orbit(turn[0]!, turn[1]!); }
    else if (e.key === "Enter" && tool >= 0) send({ t: "paint", kind: tool, r: reach(), ray: pic.ray(innerWidth / 2, innerHeight / 2), stroke: ++stroke });
    else if (e.key === " ") pace(rate ? 0 : 1);
    else return;
    e.preventDefault();
  };
  addEventListener("keydown", e => {
    if (region?.active) return;
    if (e.metaKey || e.ctrlKey || e.altKey) held.clear();
    if (e.metaKey || e.ctrlKey || e.altKey || notes.open || atlas.open || life?.dialog.open || !settled) return;
    const n = Number(e.key), key = e.key.toLowerCase();
    if ((key.length === 1 && "wasdqe+=-".includes(key)) || key === "escape") life?.stop();
    if (e.repeat && (key === "e" || key === "home")) return;
    if (fleet?.mounted) {
      if (key === "escape") exit(true);
      else if (key === "e") exit(false);
      else if (key === "home") recover();
      else if ("wasdrf ".includes(key) && key.length === 1) { held.add(key); e.preventDefault(); }
      return;
    }
    if (key === "escape") { choose(-1); facts.open = false; }
    else if (key === "m") byId("atlas").click();
    else if (key === "c" && life) byId("companies").click();
    else if (key === "e" && fleet) {
      const dist = (r: Ride) => { const p = fleet!.position(r); return Math.hypot(p[0] - cam.x, p[2] - cam.z); };
      const rides: Ride[] = ["truck", "skiff", "glider"];
      const nearest = rides.sort((a,b) => dist(a) - dist(b))[0]!;
      if (dist(nearest) < 22) ride(nearest); else held.add(key);
    }
    else if ("wasdq".includes(key) && key.length === 1) held.add(key);
    else if (n >= 1 && n <= tools.length) choose(Number(tools[n - 1]!.value));
    else if (key === "[") adjust(-1);
    else if (key === "]") adjust(1);
    else if (key === "+" || key === "=") zoom(1.2);
    else if (key === "-") zoom(1 / 1.2);
    else if (key === "home") {
      e.preventDefault();
      locate(home.x, home.z, true);
    }
  });
  addEventListener("keyup", e => held.delete(e.key.toLowerCase()));
  addEventListener("blur", () => { release(); sound.quiet(); });
  document.addEventListener("visibilitychange", release);

  // ---- wind ----
  const pen = dial.getContext("2d")!;
  const gust = (x: number, y: number, power: number) => {
    const l = Math.hypot(x, y) || 1, up = Math.hypot(pic.U[0], pic.U[2]) || 1;
    const along = (i: 0 | 2) => Math.round(((pic.R[i] * x) / l - ((pic.U[i] / up) * y) / l) * power);
    send({ t: "act", kind: Act.wind, x: along(0), z: along(2), stroke });
  };
  const aimDial = (e: PointerEvent) => {
    const b = dial.getBoundingClientRect(), x = ((e.clientX - b.x) / b.width) * 2 - 1, y = ((e.clientY - b.y) / b.height) * 2 - 1;
    gust(x, y, Math.min(30, 8 + Math.hypot(x, y) * 24));
  };
  dial.onpointerdown = (e) => {
    stroke++;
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
    stroke++;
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
  const regionButton = byId<HTMLButtonElement>("to-region");
  function workshop() {
    enterRegion = false;
    region?.activate(false);
    pace(rate);
    canvas.focus();
    pic.cut();
  }
  async function openRegion() {
    if (loadingRegion) return;
    loadingRegion = regionButton.disabled = true;
    regionButton.textContent = "Loading…";
    byId<HTMLButtonElement>("to-earth").disabled=true;
    byId("to-earth").textContent="Loading…";
    try {
      if (!region) {
        const module = await import("./region/region");
        region = await module.region(seed, () => !!rate, () => pace(rate ? 0 : 1), workshop);
      }
      enterRegion = true;
    } catch {
      workshop();
      toast("Map unavailable. Choose Earth to retry.");
    } finally {
      loadingRegion = regionButton.disabled = false;
      regionButton.textContent = "Earth";
      byId<HTMLButtonElement>("to-earth").disabled=false;
      byId("to-earth").textContent="Earth";
    }
  }
  byId("earth-atlas").onclick = () => {
    byId<HTMLDialogElement>("chart").close();
    void openRegion();
  };
  if (!city) {
    byId("to-earth").hidden=false;
    byId("to-earth").onclick=openRegion;
  }
  const openMap=(expanded || planet || !!city) && !journey && !params.has("view") && params.get("map") !== "workshop";
  if (expanded || planet || (city && !journey)) {
    byId("company-tools").hidden = false;
    if(!expanded)byId("companies").hidden=true;
    regionButton.hidden = false;
    regionButton.onclick = openRegion;
    if (openMap) void openRegion();
  }
  const fixed = Number(new URLSearchParams(location.search).get("detail"));
  const ratio = Math.min(devicePixelRatio || 1, 2.5), start = firstStep(innerWidth * innerHeight * ratio * ratio, small), sharpen = sharpness(start);
  pic.detail = fixed > 0 && fixed <= 1 ? fixed : steps[start]!;
  let last = performance.now();
  const keep = (a: number[], n: number) => {
    a.push(n);
    if (a.length > 300) a.shift();
  };
  function frame(now: number) {
    if (broken) { requestAnimationFrame(frame); return; }
    const gap = now - last;
    last = now;
    if (gap < 500) keep(state.gaps, gap);
    if (pending) {
      const v = pending;
      pending = null;
      field.take(v);
      try {
        if (!pic.take(v)) {
          fail("Making room for more structures");
          refresh();
          send({ t: "drawn", buffer: v.buffer }, [v.buffer]);
          requestAnimationFrame(frame);
          return;
        }
      } catch (e) { fail(String(e)); return; }
      arrived = now;
      keep(state.costs, v.cost);
      if (!state.view) {
        Object.assign(cam, want, { y: v.level + 3 });
      }
      if (!v.left && !settled) {
        if (!fleet) {
          fleet = pic.fleet = new Fleet(field, v.survey);
          const [x,,z] = fleet.position("truck");
          if (city && v.urban) {
            Object.assign(home, cityView(field, city, v.urban, innerWidth / innerHeight, "home"));
            framing = home;
          } else Object.assign(home, overlook(field, x, z, innerWidth < 600));
          Object.assign(cam, home);
          Object.assign(want, home);
          if (journey?.vehicles) fleet.restore(journey.vehicles);
          displayRide();
          if (params.has("resume") && !journey) toast("The save is unavailable. This is a fresh map.");
        }
        settled = true;
        readyToShow = true;
      }
      state.view = v;
      pic.aim = v.aim && tool >= 0 ? [...v.aim, reach()] : [0, 0, 0, 0];
      send({ t: "drawn", buffer: v.buffer }, [v.buffer]);
    }
    // The first image needs all terrain and the final camera pose.
    // Keep the loading screen through both downloads. A failed map request
    // releases the Workshop, with its retry button and save state intact.
    if (!settled || (openMap && loadingRegion && !notice.hidden)) { requestAnimationFrame(frame); return; }
    if (readyToShow) {
      readyToShow = false;
      notice.hidden = true;
      document.body.classList.add("ready");
      pace(rate);
    }
    const step = Math.min(gap, 60) / 1000, go = want.far * step * 0.9;
    const axis = (plus: string, minus: string) => Number(held.has(plus)) - Number(held.has(minus));
    const v = state.view;
    // Geography and the worker download concurrently. Switch canvases only
    // in a frame that can draw a complete city. The Workshop owns #notice.
    if (enterRegion && region && v && notice.hidden) {
      enterRegion = false;
      if (!life?.dialog.open && !notes.open && !atlas.open && !fleet?.mounted) {
        release();
        life?.stop();
        choose(-1);
        sound.quiet();
        region.activate(true);
        pace(rate);
      }
    }
    if (region?.active && v) {
      state.frames++;
      try { region.frame(step); }
      catch (err) {
        console.error(err);
        workshop();
        toast("The map stopped drawing. Choose Earth to retry.");
      }
      requestAnimationFrame(frame);
      return;
    }
    const ahead = rate ? Math.min(1, ((now - arrived) / 1000) * ticksPerSecond * rate) : 0;
    const target = v && life?.frame(v, ahead);
    if (target) {
      framing = target;
      Object.assign(want, target);
    }
    if (fleet && v && settled && !document.hidden) {
      const power = throttle.active ? throttle.y : axis("w", "s") || throttle.y;
      if (audible && rate && document.hasFocus() && state.frames % 3 === 0) {
        sound.update(fleet.mounted, fleet.speed, power, Math.hypot(v.stat[Stat.windX]!, v.stat[Stat.windZ]!), v.stat[Stat.storm]!, field.surface(cam.x, cam.z).water, v.stat[Stat.fire]!);
      }
      if (rate && !atlas.open && !notes.open) fleet.update(step, {
        throttle: power, steer: axis("d", "a") || steer.x,
        brake: held.has(" ") || (throttle.active && power === 0), lift: axis("r", "f") || steer.y,
      }, v.stat[Stat.windX]!, v.stat[Stat.windZ]!);
      if (fleet.mounted) {
        if (!touch.size) look *= Math.exp(-step * 5);
        Object.assign(cam, fleet.camera(innerWidth / innerHeight, look));
        if (now - lastChart > 240) {
          lastChart = now;
          chart(byId<HTMLCanvasElement>("radar"), field, cam, v.survey, true);
          const speed = Math.round(fleet.speed);
          byId("speed").textContent = `${rideNames[fleet.mounted]} · ${speed} v/s`;
          const distance = Math.round(Math.hypot(v.survey[6]! - cam.x, v.survey[7]! - cam.z));
          byId("route").textContent = fleet.blocked ? "Path blocked" : fleet.mounted === "glider" ? `Height ${Math.round(fleet.altitude)}` : `${city ? "District" : "Town"} · ${distance} voxels`;
        }
      }
    }
    if (!fleet?.mounted) {
      if (held.size) {
        walk(axis("d", "a") * go, axis("w", "s") * go);
        want.yaw += axis("q", "e") * step * 1.4;
      }
      // Pan, zoom and terrain height must describe the same frame, even
      // when the simulation is paused or sending a large batch of edits.
      // Orbit a landmark at its own height until the player pans away.
      if (framing && (framing.x !== want.x || framing.z !== want.z)) framing = undefined;
      if (framing && followSite && v?.urban) framing.y = workHeight(v.urban, framing);
      want.y = framing?.y ?? field.orbitLevel(want.x, want.z) + Math.min(10, 2 + want.far / 18);
      free.update(cam, want, field, step);
    }
    if (painting && now >= nextStamp && (active < Act.slab || active === Act.pave || (painting.pointerType === "touch" && !stamped))) {
      paint(painting, active);
      stamped = true;
      nextStamp = now + 100;
    }
    if (state.frames % 3 === 0) {
      send({ t: "gaze", at: [cam.x, cam.y, cam.z], eye: pic.O, ray: pointer && (tool >= 0 || facts.open) ? pic.ray(pointer.clientX, pointer.clientY) : null });
    }

    if (!life?.space) {
      pic.draw(now, ahead, field);
      if (pic.cost) keep(state.gpu, pic.cost);
    }
    if (state.view && state.frames++ % 6 === 0) {
      panel(state.view.stat);
      life?.update(state.view);
      if (settled) report(state.view);
    }
    if (!fixed && settled && gap < 500) pic.detail = steps[sharpen(gap, pic.cost)]!;
    requestAnimationFrame(frame);
  }
  choose(-1);
  pace(new URLSearchParams(location.search).has("hold") ? 0 : 1);
  send({ t: "start", seed, shift, ...(city ? { city } : {}), ...(journey ? { journey } : {}) });
  requestAnimationFrame(frame);
  Object.assign(window, { island: { state, get pic() { return pic; }, get fleet() { return fleet; }, get region() { return region; }, send, want } });
}
