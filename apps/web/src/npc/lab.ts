import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { bindArms } from "./arm";
import { gallery } from "./gallery";
import { Contact, FabricPatch, tissue } from "./contact";
import { makePose } from "./pose";
import { scanViewer } from "./scans";
import { finish, lightStudio } from "./studio";

const element = (id: string) => document.getElementById(id)!;
const input = (id: string) => element(id) as HTMLInputElement;
const sceneCanvas = element("scene") as HTMLCanvasElement;
const trace = (element("trace") as HTMLCanvasElement).getContext("2d")!;
const move = element("move") as HTMLSelectElement;
const bend = input("bend");
const load = input("load");
const play = element("play") as HTMLButtonElement;
const status = element("message");

async function start() {
  const renderer = new T.WebGLRenderer({ canvas: sceneCanvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = T.AgXToneMapping;
  renderer.toneMappingExposure = 1.32;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, .03, 25);
  const orbit = new OrbitControls(camera, sceneCanvas);
  orbit.minDistance = .75;
  orbit.maxDistance = 6;
  orbit.maxPolarAngle = Math.PI * .58;
  orbit.zoomToCursor = true;
  lightStudio(renderer, scene);
  for (const r of [.54, .58, .77]) {
    const ring = new T.Mesh(new T.RingGeometry(r, r + .003, 120),
      new T.MeshBasicMaterial({ color: 0x688d7f, side: T.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
  }
  const { scene: model } = await new GLTFLoader().loadAsync("/npc/athlete.glb");
  scene.add(model);
  const pose = makePose(model);
  const head = model.getObjectByName("Head")!;
  const blink: Array<(amount: number) => void> = [];
  let portrait = false;
  let scanning = false;
  const joints = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"];
  const chains = [joints];
  for (const side of ["Left", "Right"]) {
    chains.push(["Hips", ...["UpLeg", "Leg", "Foot", "ToeBase"].map(s => side + s)]);
    chains.push(["Spine2", ...["Shoulder", "Arm", "ForeArm", "Hand"].map(s => side + s)]);
  }
  const endpoints = chains.flatMap(chain => chain.slice(1).flatMap((name, i) =>
    [model.getObjectByName(chain[i]!)!, model.getObjectByName(name)!]));
  const lines = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array(endpoints.length * 3), 3);
  lines.setAttribute("position", points);
  const bones = new T.LineSegments(lines, new T.LineBasicMaterial({ color: 0xffce60, depthTest: false }));
  const markers = new T.Points(lines, new T.PointsMaterial({ color: 0xffea9b, sizeAttenuation: false, size: 6, depthTest: false }));
  bones.frustumCulled = markers.frustumCulled = false;
  bones.add(markers);
  bones.renderOrder = 5;
  scene.add(bones);
  const meshes: T.SkinnedMesh[] = [];
  const bases = new Map<T.SkinnedMesh, T.BufferAttribute>();
  const normals = new Map<T.SkinnedMesh, T.BufferAttribute>();
  model.traverse(node => {
    if (!(node instanceof T.SkinnedMesh)) return;
    node.frustumCulled = false;
    const material = node.material as T.MeshStandardMaterial;
    finish(node);
    for (const [name, index] of Object.entries(node.morphTargetDictionary ?? {})) {
      if (name.startsWith("eyeBlink")) blink.push(amount => { node.morphTargetInfluences![index] = amount; });
    }
    if (!material.name.includes("casualsuit") && !material.name.endsWith(".body")) return;
    meshes.push(node);
    snapshot(node);
  });
  function snapshot(node: T.SkinnedMesh) {
    // The GLB interleaves positions, normals and UVs. Read by stride before
    // taking independent snapshots for reversible local deformation.
    for (const [key, store] of [["position", bases], ["normal", normals]] as const) {
      const source = node.geometry.getAttribute(key);
      const copy = new T.BufferAttribute(new Float32Array(source.count * 3), 3);
      for (let i = 0; i < source.count; i++) copy.setXYZ(i, source.getX(i), source.getY(i), source.getZ(i));
      store.set(node, copy);
    }
  }
  if (meshes.length !== 2) throw Error("Unexpected model layers");
  const updateArms = bindArms(model, bases);
  const scanMeshes: T.SkinnedMesh[] = [];
  const dot = new T.Mesh(new T.SphereGeometry(.012, 20, 12),
    new T.MeshBasicMaterial({ color: 0xff6a30 }));
  dot.renderOrder = 6;
  dot.visible = false;
  scene.add(dot);
  const ray = new T.Raycaster();
  const center = new T.Vector3();
  const history = new Float32Array(480);
  let cursor = 0, playing = false, phase = 0, angle = 0;
  let pointer: number | null = null, held = false, originX = 0, originY = 0;
  let spring = new Contact();
  let fabric: FabricPatch | undefined;
  const support = element("support") as HTMLSelectElement;
  support.onchange = () => clear();
  const across = new T.Vector3(), along = new T.Vector3();
  let dirty = true, moving = false, impulse = 0;
  const patches: { mesh: T.SkinnedMesh; indices: number[]; weights: number[] }[] = [];
  const cyclic = () => !["squat","curl","raise"].includes(move.value);
  const amplitude = input("amplitude");
  const speed = input("speed");
  let anchor: (() => T.Vector3) | undefined;

  function response() {
    return scanning
      ? scans.response(center)
      : tissue(center.x,center.y,center.z,move.value,angle);
  }

  function view(azimuth: number) {
    portrait = false;
    const raising = scanning || ["raise","chair","calf"].includes(move.value);
    const seated = !scanning && ["heels","hero"].includes(move.value);
    const table = !scanning && ["table","cat"].includes(move.value);
    const target = table ? .42 : seated ? .52 : raising ? .89 : .84;
    orbit.target.set(0, target, seated ? -.14 : table ? -.03 : 0);
    const distance = Math.max(table ? 2.6 : seated ? 2.52 : raising ? 4.4 : 3.88,
      (table ? 3.2 : raising ? 3.36 : 2.05) / camera.aspect);
    camera.position.set(distance * Math.sin(azimuth), target + .45, orbit.target.z + distance * Math.cos(azimuth));
    orbit.update();
    dirty = true;
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = sceneCanvas;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  resize();
  new ResizeObserver(resize).observe(sceneCanvas);
  orbit.addEventListener("change", () => { dirty = true; });
  view(.42);
  function setPose() {
    const before = head.getWorldPosition(new T.Vector3());
    const sample = playing && cyclic() ? phase * 50 / Math.PI : bend.valueAsNumber;
    angle = pose(move.value, sample, amplitude.valueAsNumber / 100);
    updateArms();
    if (patches.length) deform();
    if (portrait) {
      const delta = head.getWorldPosition(new T.Vector3()).sub(before);
      orbit.target.add(delta);
      camera.position.add(delta);
      orbit.update();
    }
    endpoints.forEach((node, i) => {
      const p = node.getWorldPosition(new T.Vector3());
      points.setXYZ(i, p.x, p.y, p.z);
    });
    points.needsUpdate = true;
    element("degrees").textContent = bend.disabled ? "Hold" : cyclic() ? `${bend.value}%` : `${Math.round(angle)}°`;
    dirty = true;
  }
  function deform() {
    for (const { mesh, indices, weights } of patches) {
      const base = bases.get(mesh)!;
      const original = normals.get(mesh)!;
      const { position, normal } = mesh.geometry.attributes;
      const point = new T.Vector3(), n = new T.Vector3(), tangent = new T.Vector3();
      const radius = response().radius;
      indices.forEach((id, i) => {
        const w = weights[i]!;
        let displacement = spring.depth * w + spring.inner * (Math.sqrt(w) - w);
        n.fromBufferAttribute(original, id);
        point.fromBufferAttribute(base, id);
        tangent.subVectors(point, center).projectOnPlane(n);
        if (fabric) {
          const u = tangent.dot(across)/radius, v = tangent.dot(along)/radius;
          displacement = fabric.sample(u,v)*T.MathUtils.smoothstep(w,0,.01);
        }
        point.addScaledVector(n, -displacement);
        const slope = (6 * (spring.depth - spring.inner) * w ** (2 / 3) + 3 * spring.inner * w ** (1 / 6)) / radius ** 2;
        n.addScaledVector(tangent, -slope).normalize();
        normal!.setXYZ(id, n.x, n.y, n.z);
        position!.setXYZ(id, point.x, point.y, point.z);
      });
      position!.needsUpdate = true;
      normal!.needsUpdate = true;
    }
  }
  function clear() {
    held = moving = false;
    impulse = 0;
    spring = new Contact();
    fabric = undefined;
    deform();
    patches.length = 0;
    anchor = undefined;
    dot.visible = false;
    history.fill(0);
    element("region").textContent = "Choose a point";
    dirty = true;
  }
  function press(x: number, y: number) {
    const layers = scanning ? scanMeshes : meshes;
    if (!layers.length) return;
    clear();
    camera.updateMatrixWorld();
    for (const mesh of layers) mesh.computeBoundingSphere();
    ray.setFromCamera(new T.Vector2(x, y), camera);
    const hit = ray.intersectObjects(layers, false)[0];
    if (!hit?.face) return;
    const mesh = hit.object as T.SkinnedMesh;
    const { a, b, c } = hit.face;
    const vertex = (i: number) => mesh.getVertexPosition(i, new T.Vector3()).applyMatrix4(mesh.matrixWorld);
    const bary = new T.Triangle(vertex(a), vertex(b), vertex(c)).getBarycoord(hit.point, new T.Vector3());
    if (!bary) return;
    anchor = () => vertex(a).multiplyScalar(bary.x).addScaledVector(vertex(b), bary.y).addScaledVector(vertex(c), bary.z);
    const base = bases.get(mesh)!;
    const local = (i: number) => new T.Vector3().fromBufferAttribute(base, i);
    center.copy(local(a)).multiplyScalar(bary.x).addScaledVector(local(b), bary.y).addScaledVector(local(c), bary.z);
    const m = response();
    if (scanning && Number(support.value)>0 && center.y>.19 && center.y<.86) {
      fabric = new FabricPatch();
      const normal = new T.Triangle(local(a),local(b),local(c)).getNormal(new T.Vector3());
      across.crossVectors(Math.abs(normal.y)>.95 ? new T.Vector3(1,0,0) : new T.Vector3(0,1,0),normal).normalize();
      along.crossVectors(normal,across);
    }
    element("region").textContent = m.region;
    // Bind the footprint in rest space so it moves with the limb, not the camera.
    for (const layer of layers) {
      const positions = bases.get(layer)!;
      const indices: number[] = [], weights: number[] = [];
      const p = new T.Vector3();
      for (let i = 0; i < positions.count; i++) {
        const d = p.fromBufferAttribute(positions, i).distanceToSquared(center) / m.radius ** 2;
        if (d >= 1) continue;
        indices.push(i);
        weights.push((1 - d) ** 3);
      }
      patches.push({ mesh: layer, indices, weights });
    }
    dot.visible = held = moving = true;
    impulse = 10;
  }
  function release() { pointer = null; held = false; }
  sceneCanvas.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) { release(); return; }
    pointer = e.pointerId;
    originX = e.clientX;
    originY = e.clientY;
    const r = sceneCanvas.getBoundingClientRect();
    press(2 * (originX - r.left) / r.width - 1, 1 - 2 * (originY - r.top) / r.height);
  });
  sceneCanvas.addEventListener("pointermove", e => {
    if (pointer === e.pointerId && Math.hypot(e.clientX - originX, e.clientY - originY) > 6) {
      release();
      clear();
    }
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) sceneCanvas.addEventListener(event, release);
  window.addEventListener("blur", release);
  sceneCanvas.addEventListener("keydown", e => {
    if (e.code === "Space") { e.preventDefault(); if (!e.repeat) press(0, 0); }
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const offset = camera.position.clone().sub(orbit.target);
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") offset.applyAxisAngle(new T.Vector3(0, 1, 0), e.key === "ArrowLeft" ? -.16 : .16);
      else offset.y += e.key === "ArrowUp" ? .2 : -.2;
      camera.position.copy(orbit.target).add(offset);
      orbit.update();
    }
  });
  sceneCanvas.addEventListener("keyup", e => { if (e.code === "Space") release(); });
  sceneCanvas.addEventListener("blur", release);
  function toggle(on: boolean) { playing = on; play.textContent = on ? "Pause" : "Play"; }
  play.onclick = () => toggle(!playing);
  bend.oninput = () => {
    toggle(false);
    phase = cyclic() ? bend.valueAsNumber * Math.PI / 50 : Math.acos(1 - 2 * bend.valueAsNumber / Number(bend.max));
    setPose();
  };
  load.oninput = () => { element("level").textContent = `${load.value}%`; };
  function changeMovement() {
    toggle(false);
    phase = 0;
    bend.value = "0";
    bend.max = cyclic() ? "100" : move.value === "squat" ? "85" : move.value === "curl" ? "115" : "130";
    element("joint").textContent = cyclic() ? "Cycle" : move.value === "squat" ? "Knee flexion" : move.value === "curl" ? "Elbow flexion" : "Arm elevation";
    const still = ["table","chair"].includes(move.value);
    element("travel").hidden = !cyclic() || still;
    play.disabled = bend.disabled = still;
    element("tempo").hidden = still;
    setPose();
  }
  move.onchange = () => { clear(); changeMovement(); view(cyclic() ? 1.22 : orbit.getAzimuthalAngle()); };
  speed.oninput = () => {element("rate").textContent = `${speed.value}×`;};
  amplitude.oninput = () => {element("amount").textContent = `${amplitude.value}%`; setPose();};
  const quality = element("quality") as HTMLSelectElement;
  function resolution() {
    renderer.setPixelRatio(quality.value === "auto" ? Math.min(devicePixelRatio, 1.5) : Number(quality.value));
    resize();
  }
  quality.onchange = resolution;
  resolution();
  const scans = scanViewer(scene, () => view(.25), group => {
    clear();
    for (const mesh of scanMeshes) {
      bases.delete(mesh);
      normals.delete(mesh);
    }
    scanMeshes.length = 0;
    group?.traverse(node => {
      if (!(node instanceof T.SkinnedMesh)) return;
      snapshot(node);
      scanMeshes.push(node);
    });
  });
  const resetLook = gallery(model, bases, () => {clear();setPose();}, active => {
    if (active === scanning) return;
    scanning = active;
    toggle(false);
    clear();
    model.visible = !active;
    element("pressHint").hidden = active;
    if (active) void scans.enter();
    else { scans.exit(); view(.42); }
  });
  input("skeleton").onchange = () => { dirty = true; };
  element("reset").onclick = () => {
    clear();
    input("skeleton").checked = false;
    move.value = "squat";
    resetLook();
    speed.value = "1";
    amplitude.value = "70";
    element("rate").textContent = "1×";
    element("amount").textContent = "70%";
    quality.value = "auto";
    resolution();
    load.value = "60";
    input("scanLoad").value = "60";
    support.value = "0";
    element("level").textContent = "60%";
    changeMovement();
    view(.42);
  };
  for (const [name, a] of [["front", 0], ["side", Math.PI / 2], ["back", Math.PI]] as const) element(name).onclick = () => view(a);
  element("face").onclick = () => {
    portrait = true;
    orbit.target.copy(head.getWorldPosition(new T.Vector3())).y += .042;
    if (scanning) orbit.target.copy(scans.face);
    camera.position.copy(orbit.target).add(new T.Vector3(.21, .032, .76));
    orbit.update();
  };
  for (const id of ["in", "out"]) element(id).onclick = () => {
    camera.position.lerp(orbit.target, id === "in" ? .2 : -.25);
    orbit.update();
  };
  setPose();
  status.textContent = "";
  let last = performance.now(), remainder = 0, tail = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let previousBlink = 0;
  const benchmark = element("measure") as HTMLButtonElement;
  const result = element("timing");
  let intervals: number[] | undefined, previousRender = 0;
  function finishBenchmark() {
    intervals = undefined;
    benchmark.disabled = false;
  }
  benchmark.onclick = () => {
    intervals = [];
    previousRender = 0;
    benchmark.disabled = true;
    result.textContent = "Measuring 120 frames...";
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && intervals) {
      finishBenchmark();
      result.textContent = "Interrupted. Run again in the foreground.";
    }
  });
  function frame(now: number) {
    const dt = Math.min(.08, (now - last) / 1000);
    last = now;
    if (scanning && scans.tick(dt)) {
      if (portrait) {
        camera.position.add(scans.face.clone().sub(orbit.target));
        orbit.target.copy(scans.face);
        orbit.update();
      }
      dirty = true;
    }
    const t = now % 11300;
    const elapsed = t - (t >= 10100 ? 10100 : t >= 6580 ? 6580 : 2400);
    const amount = reduced.matches || elapsed > 215 ? 0 :
      T.MathUtils.smoothstep(elapsed, 0, 72) * (1 - T.MathUtils.smoothstep(elapsed, 94, 215));
    if (amount !== previousBlink) {
      blink.forEach(update => update(amount));
      previousBlink = amount;
      dirty = true;
    }
    if (playing) {
      const tempo = move.value === "walk" ? 5.4 : ["heels","hero","pulse"].includes(move.value) ? 3.9 : 1.6;
      phase = (phase + dt * tempo * speed.valueAsNumber) % (2 * Math.PI);
      bend.value = String(cyclic() ? phase * 50 / Math.PI : Number(bend.max) * (1 - Math.cos(phase)) / 2);
      setPose();
    }
    if (held || impulse > 0) tail = 2.8;
    if (moving) {
      const m = response();
      const pressure = (scanning ? input("scanLoad") : load).valueAsNumber / 100;
      remainder += dt;
      while (remainder >= 1 / 240) {
        const load = held || impulse > 0 ? pressure : 0;
        if (fabric) fabric.step(spring,m,load,Number(support.value));
        else spring.step(m,load);
        if (impulse > 0) impulse--;
        history[cursor] = spring.depth;
        cursor = (cursor + 1) % history.length;
        remainder -= 1 / 240;
      }
      deform();
      tail -= dt;
      moving = held || tail > 0;
      dirty = true;
    }
    if (dirty || intervals) {
      bones.visible = !scanning && input("skeleton").checked;
      if (anchor) dot.position.copy(anchor());
      element("depth").textContent = `${(Math.abs(spring.depth) < .00005 ? 0 : spring.depth * 1000).toFixed(1)} mm`;
      if (scanning) {
        element("scanDepth").textContent = element("depth").textContent;
        element("deepDepth").textContent = `${(Math.abs(spring.inner)<.00005 ? 0 : spring.inner*1000).toFixed(1)} mm`;
        element("scanRegion").textContent = anchor ? response().region : "None";
        element("fabricDepth").textContent = fabric ? `${(fabric.depth*1000).toFixed(1)} mm` :
          support.value==="0" ? "Off" : "Ready";
      }
      trace.clearRect(0, 0, 600, 138);
      trace.strokeStyle = "#729987";
      trace.fillStyle = "#729987";
      trace.fillRect(0, 106, 600, 1);
      trace.beginPath();
      for (let i = 0; i < 480; i++) trace.lineTo(i * 1.25, 106 - 5500 * history[(i + cursor) % 480]!);
      trace.strokeStyle = "#c8f5a6";
      trace.lineWidth = 3;
      trace.stroke();
      renderer.render(scene, camera);
      if (intervals) {
        if (previousRender) intervals.push(now-previousRender);
        previousRender = now;
        if (intervals.length === 150) {
          const times = intervals.slice(30).sort((a,b)=>a-b);
          const fps = 120000/times.reduce((a,b)=>a+b,0);
          result.textContent = `${sceneCanvas.width} × ${sceneCanvas.height} · ${fps.toFixed(1)} fps · ` +
            `median ${times[59]!.toFixed(1)} ms · p95 ${times[113]!.toFixed(1)} ms`;
          finishBenchmark();
        }
      }
      dirty = false;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch(() => {
  status.textContent = "The model couldn’t load. Check your connection and WebGL 2 support.";
  const retry = document.createElement("button");
  retry.textContent = "Retry";
  retry.onclick = () => location.reload();
  status.append(retry);
});
