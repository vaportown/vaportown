import * as T from "three";
import { fabric } from "./studio";

const palettes = {
  Skin: ["fffafa","ffdfbe","eab48b","c68057","995535","723b29"],
  Hair: ["9d806e","442923","c0784e","f7dcac","29222a","dedbd3"],
  Top: ["326f60","b34c39","7599ae","9e5b7a","e2a336","34394e"],
  Legs: ["293c42","42243c","355170","4b523a","28262c","614540"],
};
const cast = [
  ["Mina",0,0,0,0,100,100,0,0], ["Ari",4,4,4,4,106,97,1,2], ["Lou",1,3,2,2,94,105,0,1],
  ["Noa",3,1,3,1,103,94,1,0], ["Jules",2,2,5,3,97,108,0,2], ["Zuri",5,4,1,5,108,102,1,1],
] as const;
const el = (id: string) => document.getElementById(id)!;
const field = (id: string) => el(id) as HTMLInputElement;
const keys = Object.keys(palettes) as (keyof typeof palettes)[];

export function gallery(model: T.Object3D, bases: Map<T.SkinnedMesh,T.BufferAttribute>, refresh: () => void,
  reference: (active: boolean) => void) {
  const move = el("move") as HTMLSelectElement;
  const panels = ["motions","looks","contact","references"];
  function tab(id: string) {
    reference(id === "references");
    for (const name of panels) {
      const button = el(name);
      el(button.getAttribute("aria-controls")!).hidden = name !== id;
      button.setAttribute("aria-pressed", String(name === id));
    }
  }
  for (const id of panels) el(id).onclick = () => tab(id);
  const original = new Map(Array.from(bases, ([mesh, base]) => [mesh, base.clone()]));
  const hair = model.children.flatMap(n => n.getObjectsByProperty("isSkinnedMesh", true))
    .find(node => node instanceof T.SkinnedMesh && node.material.name.includes("ponytail")) as T.SkinnedMesh;
  const strands = hair.geometry.getAttribute("position");
  const restY = Float32Array.from({length: strands.count}, (_,i) => strands.getY(i));
  const colors: number[] = [];
  let selected = -1;
  function apply() {
    const width = field("build").valueAsNumber;
    const jaw = field("jaw").valueAsNumber;
    el("size").textContent = `${width}%`;
    el("shape").textContent = `${jaw}%`;
    const tint = (i: number) => "#" + palettes[keys[i]!]![colors[i]!]!;
    fabric.topTint.value.set(tint(2));
    fabric.legTint.value.set(tint(3));
    fabric.jersey.value = Number(field("pattern").value);
    const cut = Number(field("style").value);
    for (let i = 0; i < strands.count; i++) {
      const weight = T.MathUtils.smoothstep(-strands.getZ(i),.065,.105);
      strands.setY(i,restY[i]! + cut * weight * Math.max(0,1.68 - restY[i]!) * .55);
    }
    strands.needsUpdate = true;
    model.traverse(node => {
      if (!(node instanceof T.SkinnedMesh)) return;
      if (node.material.name.endsWith(".body")) node.material.color.set(tint(0));
      if (node.material.name.includes("ponytail")) node.material.color.set(tint(1));
    });
    for (const [mesh, source] of original) {
      const base = bases.get(mesh)!;
      const position = mesh.geometry.getAttribute("position");
      for (let i = 0; i < source.count; i++) {
        const x = source.getX(i), y = source.getY(i);
        const torso = T.MathUtils.smoothstep(y,.78,.98) * (1 - T.MathUtils.smoothstep(y,1.24,1.39)) *
          (1 - T.MathUtils.smoothstep(Math.abs(x),.15,.21));
        const face = Math.exp(-(((y - 1.566) / .035) ** 2));
        const shaped = x * (1 + ((width - 100) * torso + (jaw - 100) * face) / 100);
        position.setX(i, shaped);
        base.setX(i, shaped);
      }
      position.needsUpdate = true;
    }
    document.querySelectorAll("#cast button").forEach((b,i) => b.setAttribute("aria-pressed",String(i === selected)));
    document.querySelectorAll("#swatches .row").forEach((row,i) => row.querySelectorAll("button").forEach((b,j) =>
      b.setAttribute("aria-pressed",String(colors[i] === j))));
    el("share").textContent = "Copy look link";
    refresh();
  }
  function load(values: number[], index = -1) {
    selected = index;
    colors.splice(0,4,...values.slice(0,4));
    field("build").value = String(values[4]);
    field("jaw").value = String(values[5]);
    field("style").value = String(values[6]);
    field("pattern").value = String(values[7]);
    apply();
  }
  const choose = (i: number) => load(cast[i]!.slice(1).map(Number), i);
  const choices = Array.from(move.options, option => ({
    name: option.text, run: () => { tab("motions"); move.value = option.value; move.dispatchEvent(new Event("change")); },
  }));
  cast.forEach(([name],i) => {
    const button = document.createElement("button");
    const img = document.createElement("img");
    img.src = `/npc/look-${i}.webp`;
    img.alt = "";
    button.append(img, name);
    button.onclick = () => choose(i);
    el("cast").append(button);
    choices.push({name,run: () => {tab("looks"); choose(i);}});
  });
  keys.forEach((key,i) => {
    const row = document.createElement("div");
    row.className = "row";
    const label = document.createElement("span");
    label.textContent = key;
    row.append(label);
    palettes[key].forEach((color,j) => {
      const chip = document.createElement("button");
      chip.style.setProperty("--chip","#"+color);
      chip.setAttribute("aria-label",`${key} ${j+1}`);
      chip.onclick = () => {selected = -1; colors[i] = j; apply();};
      row.append(chip);
    });
    el("swatches").append(row);
  });
  for (const id of ["build","jaw","style","pattern"]) field(id).oninput = () => {selected = -1; apply();};
  el("shuffle").onclick = () => load([...keys.map(k => Math.floor(Math.random()*palettes[k].length)),
    92 + Math.floor(Math.random()*17),92 + Math.floor(Math.random()*17),Math.floor(Math.random()*2),Math.floor(Math.random()*3)]);
  el("share").onclick = async () => {
    const url = new URL(location.href);
    url.hash = "look=" + [...colors,field("build").value,field("jaw").value,field("style").value,field("pattern").value].join(",");
    history.replaceState(null,"",url);
    try { await navigator.clipboard.writeText(url.href); el("share").textContent = "Copied"; }
    catch { el("share").textContent = "Link in address bar"; }
  };
  const search = field("find");
  const results = el("results");
  search.oninput = () => {
    results.replaceChildren();
    const query = search.value.trim().toLowerCase();
    if (!query) return;
    for (const {name,run} of choices) {
      let i = 0;
      for (const c of name.toLowerCase()) if (c === query[i]) i++;
      if (i !== query.length) continue;
      const button = document.createElement("button");
      button.textContent = name;
      button.onclick = () => { search.value = ""; results.replaceChildren(); run(); search.focus(); };
      results.append(button);
    }
    if (!results.childElementCount) results.textContent = "No matches. Try a shorter name.";
  };
  search.onkeydown = e => {
    if (e.key === "Enter") results.querySelector("button")?.click();
    if (e.key === "ArrowDown") results.querySelector("button")?.focus();
  };
  const values = location.hash.slice(6).split(",").map(Number);
  if (/^#look=\d(,\d){3},\d{2,3},\d{2,3},[01],[012]$/.test(location.hash) &&
      keys.every((k,i) => values[i]! < palettes[k].length) && values.slice(4,6).every(v => v >= 92 && v <= 108)) load(values);
  else choose(0);
  return () => {choose(0); tab("motions"); search.value = ""; results.replaceChildren();};
}
