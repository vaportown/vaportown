import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { rigStance } from "./stance";

const poses: Record<string, [number,number,number,number]> = {
  "HSR0081-Body-074": [0, 0, 1.63, -.045],
  "HSR0102-Body-073": [0, .04, 1.58, .15],
  "HSR0042-Body-018": [0, .01, 1.73, 0],
};

export function scanViewer(scene: T.Scene, redraw: () => void, bind: (group?: T.Group) => void) {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-scan]"));
  const status = document.getElementById("scanStatus")!;
  let current: T.Group | undefined;
  let pending: AbortController | undefined;
  let selected = buttons[0]!;
  const face = new T.Vector3();
  const controls = document.getElementById("stance")!;
  const play = document.getElementById("squatPlay")!;
  const depth = document.getElementById("squatDepth") as HTMLInputElement;
  const rate = document.getElementById("squatTempo") as HTMLInputElement;
  let rig: ReturnType<typeof rigStance> | undefined;
  let playing = false, phase = 0, changed = false;
  function toggle(on: boolean) {
    playing = on;
    play.textContent = on ? "Pause" : "Play squat";
  }
  play.onclick = () => toggle(!playing);
  rate.oninput = () => {document.getElementById("bpm")!.textContent = rate.value;};
  depth.oninput = () => {
    toggle(false);
    phase = Math.acos(1 - depth.valueAsNumber/50);
    changed = true;
  };
  function resetRig() {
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
      if (id === "HSR0081-Body-074") {
        rig = rigStance(group, face);
        bind(group);
        controls.hidden = false;
      }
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
    get squatFraction() { return (1 - Math.cos(phase))/2; },
    tick(dt: number) {
      if (!rig || (!playing && !changed)) return false;
      if (playing) phase = (phase + dt * rate.valueAsNumber * Math.PI/30) % (2*Math.PI);
      const fraction = (1-Math.cos(phase))/2;
      rig.update(fraction);
      depth.value = String(100*fraction);
      changed = false;
      return true;
    },
    enter: () => show(selected),
    exit() {
      pending?.abort();
      resetRig();
      rate.value = "32";
      document.getElementById("bpm")!.textContent = rate.value;
      dispose(current);
      current = undefined;
    },
  };
}
