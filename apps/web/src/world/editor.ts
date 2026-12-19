// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  beards,
  colors,
  colorKey,
  colorsOf,
  eyes,
  faces,
  limitFor,
  names,
  preset,
  scales,
  shapeKey,
  shapeOf,
  styles,
  tones,
  type Colors,
  type Scale,
  type Shape,
} from "./look";
import { decode, encode, focus, initial, type Settings } from "./score";

const storage = "vapor.world.character";
type Look = Pick<Settings, "shape" | "colors">;
const look = ({ shape, colors }: Settings): Look => ({ shape, colors });
export function saved(): Look | undefined {
  try {
    const stored = decode(localStorage.getItem(storage) ?? "");
    if (stored) return look(stored);
  } catch {
    // An unavailable local store must never prevent opening the viewer.
  }
}

const labels: Record<Scale, string> = {
  shoulders: "Shoulders",
  chest: "Chest",
  waist: "Waist",
  hips: "Hips",
  thighs: "Thighs",
  arms: "Upper arms",
  jaw: "Jaw",
  nose: "Nose",
  mouth: "Mouth",
  brows: "Brows",
};

const id = <T extends HTMLElement = HTMLElement>(key: string) => document.getElementById(key) as T;
const roll = (n: number) => Math.floor(Math.random() * n);
const sign = (n: number) => (n > 0 ? "+" : "") + n;

export function editor(v: Settings, update: () => void, tell: (text: string, ms: number) => void) {
  const edit = id("edit"),
    panel = id("editor"),
    viewer = id("viewer");
  const preview = id<HTMLInputElement>("preview"),
    remember = id<HTMLInputElement>("remember");
  const choices = [preset(0), preset(1)];
  const sliders = new Map<Scale, HTMLInputElement>();
  const picks: {
    field: "style" | "face" | keyof Colors;
    buttons: HTMLButtonElement[];
    title: HTMLElement;
    names: string[];
  }[] = [];
  const tabs = Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-tab]"));
  const bodies = Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-body]"));
  let tab = 0,
    shape = shapeOf(v.shape),
    c = colorsOf(v.colors);
  let previous: Pick<Settings, "level" | "focus" | "yaw" | "tilt" | "zoom" | "wear"> | undefined;
  let wasSaved = false;
  function change() {
    v.shape = shapeKey(shape);
    v.colors = colorKey(c);
    sync();
    update();
  }
  function sync() {
    shape = shapeOf(v.shape);
    c = colorsOf(v.colors);
    choices[shape.body] = look(v);
    const name = names[shape.body]!;
    id("editing").textContent = "Edit " + name;
    id("restore").textContent = "Reset " + name;
    for (const [i, b] of bodies.entries()) b.setAttribute("aria-pressed", String(i === shape.body));
    for (const { field, buttons, names, title } of picks) {
      const selected = field === "style" || field === "face" ? shape[field] : c[field];
      title.textContent = names[selected]!;
      for (const [i, b] of buttons.entries()) b.setAttribute("aria-pressed", String(i === selected));
    }
    for (const [field, slider] of sliders) {
      const n = shape[field];
      slider.value = String(n);
      slider.style.setProperty("--value", 50 + (50 * n) / limitFor(field) + "%");
      slider.nextElementSibling!.textContent = sign(n);
    }
  }
  function pick(field: "style" | "face" | keyof Colors, label: string, options: string[], chips?: string[]) {
    const target = id(field);
    const heading = document.createElement("h3");
    heading.textContent = label;
    const title = document.createElement("span");
    heading.append(title);
    const group = document.createElement("div");
    group.className = chips ? "chips" : "picks";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", label);
    const buttons = options.map((name, i) => {
      const b = document.createElement("button");
      b.dataset[field] = String(i);
      if (chips) {
        b.style.setProperty("--color", chips[i]!);
        b.title = name;
        b.setAttribute("aria-label", name);
      } else b.textContent = name;
      b.onclick = () => {
        if (field === "style" || field === "face") shape[field] = i;
        else c[field] = i;
        change();
      };
      group.append(b);
      return b;
    });
    target.append(heading, group);
    picks.push({ field, buttons, names: options, title });
  }
  pick("face", "Face shape", faces);
  pick("style", "Hairstyle", styles);
  pick("beard", "Facial hair", beards);
  for (const [field, label, palette] of [
    ["tone", "Skin tone", tones],
    ["hair", "Hair color", colors],
    ["eyes", "Eye color", eyes],
  ] as const) {
    pick(
      field,
      label,
      palette.map((t) => t[0]),
      palette.map((t) => t[1]),
    );
  }
  for (const field of scales) {
    const label = document.createElement("label"),
      slider = document.createElement("input"),
      value = document.createElement("span");
    slider.type = "range";
    slider.min = String(-limitFor(field));
    slider.max = String(limitFor(field));
    slider.id = field;
    value.setAttribute("aria-hidden", "true");
    label.append(labels[field], slider, value);
    slider.oninput = () => {
      shape[field] = +slider.value;
      change();
    };
    sliders.set(field, slider);
    id(scales.indexOf(field) < 6 ? "body-fields" : "face-fields").append(label);
  }
  for (const [i, button] of bodies.entries())
    button.onclick = () => {
      Object.assign(v, choices[i]);
      sync();
      update();
    };
  function top() {
    document.querySelector("aside")!.scrollTop = 0;
    window.scrollTo(0, 0);
  }
  function wardrobe() {
    const wear = previous!.wear;
    v.wear = tab === 0 && preview.checked ? 0 : wear || 1;
  }
  function section(i: number) {
    if (!previous) return;
    if (tab === 0 || i === 0) {
      focus(v, i ? 1 : 0);
      v.level = i ? 10 : 8;
      v.yaw = i ? -0.24 : 0.21;
      v.zoom = i ? 1.125 : 1;
    }
    tab = i;
    for (const [j, b] of tabs.entries()) b.setAttribute("aria-pressed", String(i === j));
    for (const [j, key] of ["body", "face", "hair"].entries()) id(key + "-tab").hidden = i !== j;
    wardrobe();
    top();
    update();
  }
  for (const [i, button] of tabs.entries()) button.onclick = () => section(i);
  preview.onchange = () => {
    wardrobe();
    update();
  };
  edit.onclick = () => {
    const { level, focus, yaw, tilt, zoom, wear } = v;
    previous = { level, focus, yaw, tilt, zoom, wear };
    sync();
    const s = saved();
    remember.checked = wasSaved = s?.shape === v.shape && s.colors === v.colors;
    preview.checked = !wear;
    panel.hidden = false;
    viewer.hidden = true;
    edit.setAttribute("aria-expanded", "true");
    section(0);
    tabs[0]!.focus({ preventScroll: true });
  };
  function leave(apply: boolean) {
    if (!previous) return;
    if (apply) {
      try {
        if (remember.checked) localStorage.setItem(storage, encode({ ...initial(), ...look(v) }));
        else if (wasSaved) localStorage.removeItem(storage);
      } catch {
        tell("Device storage is unavailable. Copy a pose link to keep this character.", 4500);
      }
      Object.assign(v, previous);
    }
    previous = undefined;
    panel.hidden = true;
    viewer.hidden = false;
    edit.setAttribute("aria-expanded", "false");
    edit.focus({ preventScroll: true });
    top();
    if (apply) update();
  }
  id("done").onclick = () => leave(true);
  id("restore").onclick = () => {
    Object.assign(v, preset(shape.body));
    sync();
    update();
  };
  id("shuffle").onclick = () => {
    for (const k of scales) {
      const n = limitFor(k) + 1;
      shape[k] = roll(n) - roll(n);
    }
    shape.face = roll(faces.length);
    shape.style = roll(styles.length);
    c = { tone: roll(tones.length), hair: roll(colors.length), eyes: roll(eyes.length), beard: roll(beards.length) };
    change();
  };
  function fallback() {
    // A saved or linked Theo can fail before the editor first opens.
    // Keep that look for the retry and switch back to the last Mira.
    choices[1] = look(v);
    Object.assign(v, choices[0]);
    sync();
  }
  return { fallback, leave };
}
