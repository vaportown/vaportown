// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { districtCenter, skylines } from "./atlas";
import { bayCapacity, bayStops, bayView, landings, phases, taxiLoad } from "./bay";
import { colonyNames, firstPolicy, launchPower, type CivicPolicy } from "./civic-types";
import type { Ground } from "./ground";
import { bayOffset, clock, Stat, type View } from "./model";
import { FlightMap } from "./flight-map";
import type { Camera } from "./render";
import { skyTarget, type SkySubject } from "./sky-life";
import { launchClock } from "./sky-traffic";

const node = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => node<HTMLInputElement>(id);
const buttons = (selector: string) => document.querySelectorAll<HTMLButtonElement>(selector);
const label = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
const write = (id: string, text: string) => label(node(id), text);
const names = skylines[2].districts;
const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const n = fmt.format;
const speed = { 1: "Street", 4: "Watch", 16: "Rush" };
const delays = ["", "Enable substation construction", "Restore housing demand", "Running flight trials",
  "Reconnect freight routes", "Repair the spire supports", "Clear the worksite"];
type Shot = SkySubject | "earth" | "bay";

function rows(id: string, values: Record<string, string | number>) {
  const list = node(id);
  let i = 0;
  for (const [title, value] of Object.entries(values)) {
    if (i === list.children.length) list.append(document.createElement("dt"), document.createElement("dd"));
    label(list.children[i++]!, title);
    label(list.children[i++]!, typeof value === "number" ? n(value) : value);
  }
}

/** Keep the camera and UI entirely downstream of the worker. Only an
 * explicit policy change or jump enters the city journal. */
export function sanFrancisco(field: Ground, game: {
  view(): View; playing(): boolean; pause(): void; policy(p: CivicPolicy): void;
  prepare(): void; locate(camera: Camera): void; district(x: number, z: number): void;
  jump(): void; restore(): void; checkpoint(): boolean; focus(): void; seek(): void;
}) {
  const dialog = node<HTMLDialogElement>("council"), hud = node("following");
  const fast = node<HTMLButtonElement>("fast"), earth = node<HTMLCanvasElement>("earth");
  let flightMap: FlightMap | undefined;
  let policy = firstPolicy, initialized = false, page = "stories", shot: Shot | undefined;
  let tour = false, nextCut = 0, lastLaunch = -1, since = 0;
  let prior: Camera | undefined, group = 0;
  const scenes: SkySubject[] = ["colony", "lina", "taxi", "launch"];
  const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bay = (v: View, angle = 0) => bayView(v.urban!, field.side, innerWidth / innerHeight, angle, landing);
  let landing = 0;
  const showPage = (id: string) => {
    page = id;
    for (const b of buttons("[data-page]")) {
      const current = b.dataset.page === id;
      b.setAttribute("aria-pressed", String(current));
      node(b.dataset.page!).hidden = !current;
    }
    node("city-scroll").scrollTop = 0;
  };
  function policyLabels() {
    for (const key of ["housing", "crews", "fare"] as const) {
      const value = input(key).value;
      label(dialog.querySelector(`output[for="${key}"]`)!, key === "fare" ? "$" + value : key === "housing" ? value + "%" : value);
    }
    for (const b of buttons("[data-tempo]")) b.setAttribute("aria-pressed", String(+b.dataset.tempo! === policy.tempo));
    const text = speed[policy.tempo];
    label(fast, policy.tempo + "×");
    fast.setAttribute("aria-label", `${text} · Change city speed`);
    write("pace-note", `${text} · ${240 / policy.tempo} seconds per city day at full speed`);
  }
  const change = (patch: Partial<CivicPolicy>) => {
    policy = { ...policy, ...patch };
    game.policy(policy);
    policyLabels();
  };
  const begin = (v: View) => {
    policy = v.policy!;
    for (const k of ["housing", "crews", "fare", "priority"] as const) input(k).value = String(policy[k]);
    for (const k of ["reserve", "expand"] as const) input(k).checked = policy[k];
    policyLabels();
    node("city-life").hidden = false;
    node("bay").hidden = node("watch-bay").hidden = node("bay-plan").hidden = !v.urban![bayOffset];
    initialized = true;
    if (v.urban![bayOffset] && new URLSearchParams(location.search).get("view") === "bay" && !shot) select("bay");
  };
  function open() {
    game.prepare();
    node<HTMLButtonElement>("restore-year").disabled = !game.checkpoint();
    dialog.showModal();
    update(game.view());
  }
  function stop() {
    if (shot === undefined) return;
    shot = prior = undefined;
    tour = false;
    hud.hidden = earth.hidden = true;
    document.body.classList.remove("following", "in-space");
  }
  function select(target: Shot, auto = false, index = 0) {
    if (dialog.open) dialog.close();
    game.prepare();
    const v = game.view(), t = v.stat[Stat.tick]!;
    const inSpace = target === "earth";
    if (target === "colony") group = index;
    if (target === "bay") landing = index;
    const pose = target === "bay" ? bay(v) :
      skyTarget(inSpace ? "launch" : target, v, field, 0, group);
    game.locate(pose);
    prior = pose;
    shot = target;
    tour = auto;
    lastLaunch = v.civic!.launches;
    nextCut = t + (target === "launch" ? 485 : 330);
    since = t;
    document.body.classList.add("following");
    document.body.classList.toggle("in-space", inSpace);
    hud.hidden = false;
    earth.hidden = !inSpace;
    if (inSpace) flightMap ??= new FlightMap(earth);
    node("bay-rush").hidden = target !== "bay";
    node("next-shot").hidden = false;
    write("next-shot", inSpace ? "Yard" : target === "launch" ? "Orbit" : "Next");
    write("stop-shot", inSpace ? "Return" : "Stop");
    update(v);
  }
  function next() {
    const city = game.view().civic!;
    if (shot === "earth") return select("launch");
    if (shot === "bay") {
      const count = bayStops(game.view().urban![bayOffset]!);
      return select("bay", false, (landing + 1) % count);
    }
    if (shot === "launch" && !tour) return select("earth");
    if (shot === "colony" && !tour) return select("colony", false, (group + 1) % city.colonies);
    let i = shot ? (scenes.indexOf(shot) + 1) % scenes.length : 0;
    if (tour && scenes[i] === "taxi" && !city.taxis) i++;
    select(scenes[i]!, tour, (group + 1) % city.colonies);
  }
  node("city-life").onclick = () => { showPage("stories"); open(); };
  node("bay").onclick = node("watch-bay").onclick = () => select("bay");
  node("bay-rush").onclick = () => {
    change({ tempo: policy.tempo === 16 && game.playing() ? 4 : 16 });
    if (!game.playing()) game.pause();
  };
  node("focus-card").onclick = () => {
    showPage(shot === "bay" ? "policy" :
      shot === "earth" || shot === "launch" ? "flights" : "stories");
    open();
  };
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const b = dialog.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dialog.close();
  };
  node("stop-shot").onclick = () => { stop(); game.focus(); };
  node("next-shot").onclick = next;
  for (const b of buttons("[data-page]")) b.onclick = () => { showPage(b.dataset.page!); update(game.view()); };
  for (const b of buttons("[data-track]")) b.onclick = () => {
    const key = b.dataset.track;
    if (key === "tour") select("colony", true);
    else select(key as SkySubject | "earth");
  };
  for (const b of buttons("[data-tempo]")) b.onclick = () => change({ tempo: +b.dataset.tempo! as CivicPolicy["tempo"] });
  for (const k of ["housing", "crews", "fare"] as const) {
    input(k).oninput = policyLabels;
    input(k).onchange = () => change({ [k]: +input(k).value });
  }
  for (const k of ["reserve", "expand"] as const) input(k).onchange = () => change({ [k]: input(k).checked });
  input("priority").onchange = () => change({ priority: input("priority").value as CivicPolicy["priority"] });
  node("freeze").onclick = () => { game.pause(); update(game.view()); };
  fast.onclick = () => change({ tempo: policy.tempo === 1 ? 4 : policy.tempo === 4 ? 16 : 1 });
  node("year").onclick = () => game.jump();
  node("seek").onclick = () => {
    if (policy.tempo !== 16) change({ tempo: 16 });
    select("launch");
    game.seek();
  };
  node("concert").onclick = () => {
    input("priority").value = "transit";
    change({ priority: "transit" });
    update(game.view());
  };
  write("launch-power", n(launchPower));
  node("restore-year").onclick = () => game.restore();
  const wards = names.map((name, i) => {
    const b = document.createElement("button"), small = document.createElement("small");
    b.append(name, small);
    b.onclick = () => {
      dialog.close();
      const { x, z } = districtCenter(game.view().urban!, i);
      game.district(x, z);
    };
    node("wards").append(b);
    return small;
  });

  function update(v: View) {
    const c = v.civic;
    if (!c) return;
    if (!initialized) begin(v);
    const p = c.person, cost = 2 * (policy.fare + 2);
    const flight = c.flights?.find(f => f.passenger);
    const service = c.fog ? "Fog · Departures on hold" : c.reason;
    const swarm = `${n(c.drones)} drones · ${c.colonies} colonies`;
    const flock = c.flocks?.[group];
    const resident = `${p.name} · ${p.activity}`;
    const air = c.taxis ? `${c.taxis} taxis in service` : "Waiting for service";
    const date = `Day ${n(c.day)} · ${clock(v.stat[Stat.time]!)}`;
    write("census", n(c.population) + " people");
    const u = v.urban!, phase = u[bayOffset]!, stage = phases[phase];
    const kits = u[bayOffset+5]!, needed = u[bayOffset+6]!, load = taxiLoad(c.taxiShifts ?? 0);
    const status = phase === 8 ? "All crossings open" : delays[u[bayOffset+7]!] || kits + " / " + needed + " kits";
    if (stage) {
      if (shot === "bay") {
        node("next-shot").hidden = bayStops(phase) < 2;
        write("next-shot", bayStops(phase) === landing + 1 ? "Wide" : "Next");
      }
      label(node("bay").querySelector("small")!, stage);
      const meter = node("bay").querySelector("progress")!;
      const completed = phase + (needed ? Math.min(.99, kits / needed) : 0);
      if (meter.value !== completed) meter.value = completed;
      label(node("watch-bay").querySelector("small")!, stage + " · " + status);
      write("bay-rush", policy.tempo === 16 && game.playing() ? "Slow" : "Rush");
    }
    if (shot !== undefined) {
      const [title, body] =
        shot === "bay" ? [`${phase}/8 · ${landings[landing] || stage}`, status + " · Day " + n(c.day)] :
        shot === "lina" ? [resident, `${names[p.district]} · $${n(p.balance)} saved`] :
        shot === "colony" ? [`${colonyNames[flock?.role ?? 0]} · ${flock?.members ?? 0} drones`,
          `${names[flock?.district ?? 0]} · ${Math.round((flock?.battery ?? 1) * 100)}% charge`] :
        shot === "taxi" ? [air, `${date} · $${policy.fare} fare`] :
        shot === "earth" ? ["Low Earth orbit", `${date} · ${c.station} modules · ${c.returns} returns`] :
        ["Launch yard", v.launchAge !== undefined && launchClock(v) < 14 ?
          `Flight ${c.launches} · ${v.launchAge === 0 ? "Liftoff" : "Climbing"}` : service];
      label(hud.querySelector("strong")!, title);
      label(hud.querySelector("small")!, body);
    }
    if (!dialog.open) return;
    write("date", date + (c.fog ? " · Fog" : ""));
    write("freeze", game.playing() ? "Pause" : "Play");
    if (page === "stories") {
      const concert = node<HTMLButtonElement>("concert");
      concert.hidden = c.day > 1 || v.elapsed! >= 3600;
      concert.disabled = policy.priority === "transit";
      label(concert, concert.disabled ? "Transit has priority for tonight’s concert" : "Give transit priority for Mateo’s concert");
      label(dialog.querySelector("[data-track=lina] strong")!, "Follow " + p.name);
      label(dialog.querySelector("[data-track=lina] small")!, p.activity + " · " + names[p.district]);
      label(dialog.querySelector("[data-track=colony] small")!, swarm);
      label(dialog.querySelector("[data-track=taxi] small")!, air);
      rows("family", {
        [p.name + ", " + p.age]: p.family, Home: names[p.home]!, Workplace: names[p.work]!,
        "Daily wage": "$" + p.wage, "Daily rent": "$" + c.rent, Savings: "$" + n(p.balance),
      });
      const list = node("dispatches");
      c.events.forEach((event, i) => {
        if (!list.children[i]) list.append(document.createElement("li"));
        label(list.children[i]!, "Day " + n(event.day) + " · " + event.text);
      });
    } else if (page === "policy") {
      if (stage) {
        const district = bayCapacity(phase);
        rows("bay-ledger", {
          "Open": stage, "Homes / jobs": n(district.homes) + " / " + n(district.jobs),
          "Taxi shifts": c.taxiShifts ?? 0, "Power per taxi": load + " home loads",
        });
        write("bay-status", phase === 8 ? status : "Next · " + phases[phase + 1] + " · " + status);
      }
      rows("economy", {
        Residents: c.population, "Births / deaths": n(c.births) + " / " + n(c.deaths),
        "Employed / jobs": n(c.employed) + " / " + n(c.jobs), Commuters: c.commuters ?? 0,
        "Households served": n(c.served) + " / " + n(c.households), "Waiting for service": c.waiting,
        "Homes / grid capacity": n(c.homes ?? 0) + " / " + n(c.grid),
        "Kits / freight": c.kits + " / " + c.freight, "New floors": v.urban![0]!,
      });
      write("constraint", service);
      c.districts.forEach((d, i) => label(wards[i]!, `${n(d.population)} people · ${n(d.jobs)} jobs · ${n(d.waiting)} waiting`));
    } else if (page === "flights") {
      label(dialog.querySelector("[data-track=launch] small")!, service);
      node<HTMLProgressElement>("victory").value = c.goal;
      write("rotations", c.goal === 7 ? "Service sustained through fog. A ticket home earned." :
        `${c.goal} on-time rotations · ${c.fogDays ?? 0} fog days · $${cost} return fare with connections`);
      rows("flights-log", {
        Passenger: flight ? `${p.name} · Flight ${flight.id}` : "On the ground",
        "Weekly fare budget": "$" + Math.floor(1.4 * p.wage),
        "Launches / returns": n(c.launches) + " / " + n(c.returns),
        "Station modules": c.station, "Lunar returns": c.lunar ?? 0,
      });
    }
  }

  function frame(v: View, ahead: number): Camera | undefined {
    if (!v.civic || shot === undefined) return;
    const tick = v.stat[Stat.tick]!;
    if (tour && !dialog.open) {
      if (v.civic.launches > lastLaunch && tick - since > 60) select("launch", true);
      else if (tick >= nextCut) next();
    }
    if (shot === "earth") {
      flightMap!.draw(v, ahead);
      return;
    }
    if (shot === "bay") return bay(v, quiet ? 0 : .52 * Math.sin((tick + ahead - since) / 345));
    const pose = skyTarget(shot, v, field, ahead, group);
    if (prior) {
      // A district transfer is a cut. Crossing the map at street height
      // would send the player through every wall in between.
      const turn = pose.yaw - prior.yaw;
      pose.yaw -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
      if (Math.hypot(pose.x - prior.x, pose.y - prior.y, pose.z - prior.z) > 24) game.locate(pose);
    }
    prior = pose;
    return pose;
  }

  return { dialog, stop, frame, update, resetPolicy: () => begin(game.view()),
    get space() { return shot === "earth"; } };
}
