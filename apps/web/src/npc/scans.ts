import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { athlete, clasp, rigStance, scanMotions, stance, stretch } from "./stance";
import { tissue } from "./contact";

const poses: Record<string, [number,number,number,number]> = {
  [athlete]: [0, 0, 1.63, -.045],
  [stretch]: [0, .04, 1.58, .15],
  [clasp]: [0, .01, 1.73, 0],
};

export function scanViewer(scene: T.Scene, redraw: () => void, bind: (group?: T.Group) => void) {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-scan]"));
  const status = document.getElementById("scanStatus")!;
  let current: T.Group | undefined;
  let pending: AbortController | undefined;
  let selected = buttons[0]!;
  const face = new T.Vector3();
  const controls = document.getElementById("stance")!;
  const tools = Array.from(controls.querySelectorAll<HTMLButtonElement>(".tools button"));
  for (const tool of tools) tool.onclick = () => {
    for (const item of tools) {
      item.setAttribute("aria-pressed",String(item===tool));
      document.getElementById(item.getAttribute("aria-controls")!)!.hidden = item!==tool;
    }
  };
  const play = document.getElementById("squatPlay") as HTMLButtonElement;
  const motion = document.getElementById("scanMotion") as HTMLSelectElement;
  const range = document.getElementById("scanRange") as HTMLInputElement;
  const layer = document.getElementById("layer") as HTMLSelectElement;
  const hair = document.getElementById("hairLag") as HTMLInputElement;
  let rest = stance(0).targets;
  let legs = rest;
  const depth = document.getElementById("squatDepth") as HTMLInputElement;
  const rate = document.getElementById("squatTempo") as HTMLInputElement;
  let rig: ReturnType<typeof rigStance> | undefined;
  let playing = false, phase = 0, changed = false;
  function toggle(on: boolean) {
    playing = on;
    play.textContent = on ? "Pause" : "Play";
  }
  play.onclick = () => toggle(!playing);
  rate.oninput = () => {document.getElementById("bpm")!.textContent = rate.value;};
  const stepping = () => motion.value==="walk" || motion.value==="march";
  motion.onchange = () => {
    toggle(false);
    phase = 0;
    depth.value = "0";
    play.disabled = rate.disabled = depth.disabled = motion.value==="chair";
    document.getElementById("scanPhase")!.textContent = stepping() ? "Stride" :
      motion.value==="squat" ? "Squat depth" : depth.disabled ? "Hold" : "Excursion";
    changed = true;
  };
  range.oninput = () => {
    document.getElementById("extent")!.textContent = `${range.value}%`;
    changed = true;
  };
  layer.onchange = () => {
    document.getElementById("legend")!.hidden = layer.value!=="muscle";
    changed = true;
  };
  hair.onchange = () => {changed=true;};
  depth.oninput = () => {
    toggle(false);
    phase = stepping() ? depth.valueAsNumber*Math.PI/50 : Math.acos(1 - depth.valueAsNumber/50);
    changed = true;
  };
  function resetRig() {
    tools[0]!.click();
    bind();
    rig?.dispose();
    rig = undefined;
    controls.hidden = true;
    toggle(false);
    phase = 0;
    changed = false;
    depth.value = "0";
  }
  function dispose(group?: T.Group) {
    if (!group) return;
    scene.remove(group);
    group.traverse(node => {
      if (!(node instanceof T.Mesh)) return;
      node.geometry.dispose();
      const material = node.material as T.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    });
  }
  async function show(button: HTMLButtonElement) {
    selected = button;
    pending?.abort();
    const request = new AbortController();
    pending = request;
    const id = button.dataset.scan!;
    const [yaw,x,y,z] = poses[id]!;
    status.textContent = `Loading ${id}...`;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
    resetRig();
    dispose(current);
    current = undefined;
    redraw();
    try {
      const response = await fetch(`/npc/${id}.glb`, {signal:request.signal});
      if (!response.ok) throw Error("Scan unavailable");
      const { scene: group } = await new GLTFLoader().parseAsync(await response.arrayBuffer(),"");
      if (request.signal.aborted) { dispose(group); return; }
      group.rotation.y = yaw;
      group.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        node.castShadow = true;
        const material = node.material as T.MeshStandardMaterial;
        // Original textures already contain studio illumination.
        material.color.setScalar(material.map ? .19 : .65);
        material.emissiveMap = material.map;
        material.emissive.setScalar(material.map ? .54 : 0);
        if (material.map) material.map.anisotropy = 4;
      });
      face.set(x,y,z).applyQuaternion(group.quaternion);
      const available = scanMotions(id);
      for (const option of Array.from(motion.options)) {
        option.disabled = option.hidden = !available.includes(option.value);
      }
      if (!available.includes(motion.value)) motion.value = "squat";
      motion.dispatchEvent(new Event("change"));
      hair.closest("label")!.hidden = id!==athlete;
      rest = legs = stance(0,"squat",1,undefined,id).targets;
      rig = rigStance(group, face,id);
      bind(group);
      controls.hidden = false;
      current = group;
      scene.add(group);
      status.textContent = id;
      redraw();
    } catch {
      if (!request.signal.aborted) status.textContent = "Scan unavailable. Select it again to retry.";
    }
  }
  for (const button of buttons) button.onclick = () => show(button);
  return {
    face,
    response(center: T.Vector3) {
      // Classify front and back relative to each asymmetric limb, not the scene origin.
      const distance = (a:T.Vector3,b:T.Vector3) => new T.Line3(a,b)
        .closestPointToPoint(center,true,new T.Vector3()).distanceTo(center);
      const distances = rest.map(leg => Math.min(distance(leg.ankle,leg.knee),distance(leg.hip,leg.knee)));
      const i = distances[0]! < distances[1]! ? 0 : 1;
      const leg = rest[i]!;
      if (center.y>.86 || distances[i]!>.17) return tissue(center.x,center.y,center.z,"squat",0);
      const lower = distance(leg.ankle,leg.knee)<distance(leg.hip,leg.knee);
      const axis = lower ? new T.Line3(leg.ankle,leg.knee) : new T.Line3(leg.knee,leg.hip);
      const u = axis.closestPointToPointParameter(center,true);
      const z = center.z-axis.at(u,new T.Vector3()).z;
      const y = lower ? T.MathUtils.lerp(.107,.51,u) : T.MathUtils.lerp(.51,.91,u);
      return tissue(center.x,y,z,"squat",legs[i]!.flexion);
    },
    tick(dt: number) {
      if (!rig || (!playing && !changed)) return false;
      if (playing) phase = (phase + dt * rate.valueAsNumber * Math.PI/30) % (2*Math.PI);
      const fraction = stepping() ? phase/(2*Math.PI) : (1-Math.cos(phase))/2;
      legs = rig.update(fraction,motion.value,range.valueAsNumber/100,layer.value,
        playing && hair.checked && !changed ? dt : 0);
      document.getElementById("knees")!.textContent =
        `L ${Math.round(legs[1]!.flexion)}° / R ${Math.round(legs[0]!.flexion)}°`;
      depth.value = String(100*fraction);
      changed = false;
      return true;
    },
    enter: () => show(selected),
    exit() {
      pending?.abort();
      resetRig();
      rate.value = "32";
      motion.value = "squat";
      motion.dispatchEvent(new Event("change"));
      range.value = "100";
      range.dispatchEvent(new Event("input"));
      layer.value = "off";
      layer.dispatchEvent(new Event("change"));
      hair.checked = true;
      document.getElementById("bpm")!.textContent = rate.value;
      dispose(current);
      current = undefined;
    },
  };
}
