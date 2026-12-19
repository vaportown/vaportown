import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const poses: Record<string, [number,number,number,number]> = {
  "HSR0081-Body-074": [0, 0, 1.63, -.045],
  "HSR0102-Body-073": [0, .04, 1.58, .15],
  "HSR0042-Body-018": [0, .01, 1.73, 0],
};

export function scanViewer(scene: T.Scene, redraw: () => void) {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-scan]"));
  const status = document.getElementById("scanStatus")!;
  let current: T.Group | undefined;
  let pending: AbortController | undefined;
  let selected = buttons[0]!;
  const face = new T.Vector3();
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
    enter: () => show(selected),
    exit() {
      pending?.abort();
      dispose(current);
      current = undefined;
    },
  };
}
