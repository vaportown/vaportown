import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { bindStructure } from "./muscle";
import { Contact } from "./contact";

const el=(id:string)=>document.getElementById(id)!;
const input=(id:string)=>el(id) as HTMLInputElement;
const part=el("part") as HTMLSelectElement;
const canvas=el("anatomy") as HTMLCanvasElement;
const progress=el("progress");

function surface(body:ReturnType<typeof bindStructure>) {
  const color=body.kind==="origin" ? 0xffad12 : body.marker ? 0x15bddd :
    body.tendon ? 0xeddabe : body.muscle ? 0x953d32 : 0xe4d1ad;
  const material=new T.MeshStandardMaterial({color,roughness:.53,side:T.DoubleSide});
  if(body.marker) {
    material.depthTest=material.depthWrite=false;
    material.transparent=true;
    material.emissive.setHex(color).multiplyScalar(.45);
  }
  if(body.muscle) material.onBeforeCompile=shader=>{
    // Directional surface grain follows the estimated long axis, not measured fibers.
    shader.uniforms.axis={value:body.axis};
    shader.vertexShader="varying vec3 localP;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nlocalP=position;");
    shader.fragmentShader="varying vec3 localP;\nuniform vec3 axis;\n"+shader.fragmentShader.replace(
      "#include <color_fragment>",`#include <color_fragment>
      vec3 radial = localP - axis*dot(localP,axis);
      vec3 phase = radial*vec3(3180.,2900.,3400.) + 1.9*sin(localP.yzx*53.);
      vec3 attenuation = 1.-smoothstep(vec3(.25),vec3(3.),fwidth(phase));
      float grain = dot(sin(phase),attenuation)*.065;
      diffuseColor.rgb *= 1.+grain+.065*sin(dot(radial,vec3(657.,382.,861.)));`);
  };
  return material;
}

async function region(name:string) {
  const response=await fetch(`/npc/${name}.bin`);
  if(!response.ok || !response.body) throw Error("Missing atlas");
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const {scene:source}=await new GLTFLoader().parseAsync(bytes,"");
  source.updateMatrixWorld(true);
  return source.children;
}

async function start() {
  const [legs,feet]=await Promise.all([region("legs"),region("feet")]);
  const names=new Set(legs.map(n=>n.name));
  const scene=new T.Scene();
  const bodies=legs.concat(feet.filter(n=>!names.has(n.name))).map(node=>{
    if(!(node instanceof T.Mesh)) throw Error("Unexpected structure");
    const body=bindStructure(node);
    const mesh=new T.Mesh(body.geometry,surface(body));
    mesh.matrixAutoUpdate=false;
    mesh.renderOrder=body.marker ? 5 : 0;
    scene.add(mesh);
    return {...body,mesh};
  });
  const choices=bodies.filter(b=>!b.marker && !b.right).sort((a,b)=>a.name.localeCompare(b.name));
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.AgXToneMapping;
  renderer.toneMappingExposure=1.14;
  const key=new T.DirectionalLight(0xfff0e0,3.6);
  key.position.set(-1.4,2,2);
  key.target.position.set(0,.55,-.08);
  key.castShadow=true;
  key.shadow.mapSize.setScalar(canvas.clientWidth<500 ? 1024 : 2048);
  Object.assign(key.shadow.camera,{left:-.68,right:.68,bottom:-.71,top:.71,near:1.7,far:4.5});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=.0007;
  key.shadow.bias=-.00013;
  key.shadow.radius=3;
  for(const b of bodies) b.mesh.castShadow=b.mesh.receiveShadow=!b.marker;
  const rim=new T.DirectionalLight(0xffe7d6,3.2);
  rim.position.set(2,1,-2);
  scene.add(key,key.target,rim,new T.HemisphereLight(0xfffaf2,0xcddadc,.83));
  const camera=new T.PerspectiveCamera(29,1,.008,12);
  const controls=new OrbitControls(camera,canvas);
  controls.minDistance=.12;
  controls.maxDistance=5;
  controls.zoomToCursor=true;
  let dirty=true, playing=false, last=0, phase=0;
  let mode="context", selected=choices.find(b=>b.name==="Vastus lateralis")!;
  const flex=input("flex"), drive=input("drive"), search=input("search");
  const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>("#layers button"));
  const palpate=input("palpate");
  let loaded:typeof selected | undefined;
  let contact=new Contact(), held=false, tail=0, remainder=0;
  const dot=new T.Mesh(new T.SphereGeometry(.004,16,12),new T.MeshBasicMaterial({color:0x20332d}));
  scene.add(dot);
  dot.visible=false;
  function clearProbe() {
    loaded=undefined;
    dot.visible=held=false;
    contact=new Contact();
    tail=remainder=0;
  }
  function renderPose() {
    const angle=flex.valueAsNumber;
    const contraction=drive.valueAsNumber/100;
    for(const b of bodies) if(b.mesh.visible || b===selected) {
      b.update(angle,b.name===selected.name ? contraction : 0,b===loaded ? contact.depth : 0);
      b.mesh.matrix.copy(b.transform);
      b.mesh.matrixWorldNeedsUpdate=true;
    }
    el("angle").textContent=`${angle}°`;
    el("travel").textContent=`${(Math.abs(contact.depth)<.00005 ? 0 : contact.depth*1000).toFixed(1)} mm`;
    el("effort").textContent=`${drive.value}%`;
    const v=selected.restVolume();
    el("volume").textContent=v ? `${(v*1e6).toFixed(1)} cm³` : selected.muscle ? "Open mesh" : "—";
    el("error").textContent=v ? `${((selected.currentVolume()/v-1)*100).toFixed(2)}%` : "—";
    dirty=true;
  }
  function display() {
    clearProbe();
    const counts=[0,0];
    for(const button of buttons) button.setAttribute("aria-pressed",String(button.value===mode));
    for(const b of bodies) {
      const match=b.name===selected.name;
      const bone=b.kind==="bone";
      const visible=b.marker ? match && input("pins").checked && mode!=="skeleton" :
        bone || mode==="context" || (mode==="isolate" && match);
      b.mesh.visible=visible && (!b.right || input("both").checked);
      if (b.marker && b.mesh.visible) {
        const i=b.kind==="origin" ? 0 : 1;
        counts[i]=counts[i]!+1;
      }
      if (!b.marker) {
        const highlight=match && mode!=="skeleton";
        b.mesh.material.color.setHex(highlight ? 0xee6539 : bone ? 0xe8d9b7 : b.tendon ? 0xe7d9bf : 0x993e32);
        b.mesh.material.emissive.setHex(highlight ? 0x391105 : 0);
      }
    }
    el("attachment").replaceChildren();
    for(const [i,text] of ["Origin","Insertion"].entries()) {
      const label=document.createElement("span");
      label.textContent=`${text} ${counts[i]}`;
      el("attachment").append(label);
    }
    el("attachment").hidden=!input("pins").checked || mode==="skeleton" || !selected.muscle;
    el("missing").hidden=el("attachment").hidden || counts.every(Boolean);
    drive.disabled=!selected.muscle || mode==="skeleton";
    if(drive.disabled) drive.value="0";
    el("title").textContent=selected.name;
    el("cycle").textContent=playing ? "Pause" : "Play flexion";
    renderPose();
  }
  function orient(azimuth:number,distance=camera.position.distanceTo(controls.target)) {
    camera.position.copy(controls.target).add(new T.Vector3(Math.sin(azimuth),.07,Math.cos(azimuth)).multiplyScalar(distance));
    controls.update();
    dirty=true;
  }
  function full() {
    controls.target.set(input("both").checked ? 0 : .078,.575,0);
    orient(.43,Math.max(2.72,1.55/camera.aspect));
  }
  function focus() {
    const bounds=selected.geometry.boundingBox!.clone().applyMatrix4(selected.transform);
    bounds.getCenter(controls.target);
    const size=bounds.getSize(new T.Vector3());
    const distance=Math.max(.25,2.52*size.y,2.6*Math.hypot(size.x,size.z)/camera.aspect);
    orient(selected.center.z<-.035 ? 2.45 : selected.center.x>.10 ? .8 : -.48,distance);
  }
  function resize() {
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    camera.aspect=canvas.clientWidth/canvas.clientHeight;
    camera.updateProjectionMatrix();
    dirty=true;
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  controls.addEventListener("change",()=>{dirty=true;});
  function filter() {
    const query=search.value.toLowerCase().replace(/\s+/g,"");
    const options=choices.filter(b=>{
      let i=0;
      for(const c of b.name.toLowerCase()) if(c===query[i]) i++;
      return i===query.length;
    });
    part.replaceChildren(...options.map(b=>new Option(b.name,b.name)));
    part.disabled=!options.length;
    if (!options.length) part.add(new Option("No matching structure",""));
    else if (options.includes(selected)) part.value=selected.name;
    else choose(options[0]!);
  }
  function choose(b:typeof selected) {
    selected=b;
    part.value=b.name;
    drive.value="0";
    if(mode==="skeleton" && b.kind!=="bone") mode="isolate";
    display();
  }
  search.oninput=filter;
  part.onchange=()=>choose(choices.find(b=>b.name===part.value)!);
  const ray=new T.Raycaster();
  let down:T.Vector2|undefined;
  function pick(e:PointerEvent) {
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
    const hit=ray.intersectObjects(bodies.filter(b=>b.mesh.visible && !b.marker).map(b=>b.mesh),false)[0];
    const body=bodies.find(b=>b.mesh===hit?.object);
    if(!body || !hit || (palpate.checked && !body.muscle)) return;
    search.value="";
    filter();
    if(selected.name!==body.name) choose(choices.find(b=>b.name===body.name)!);
    if(palpate.checked && hit.face) {
      clearProbe();
      toggle(false);
      loaded=body;
      body.probe(hit.point,hit.face.normal);
      dot.position.copy(hit.point);
      dot.visible=held=true;
      canvas.setPointerCapture(e.pointerId);
    }
  }
  function release() {held=false;dot.visible=false;dirty=true;}
  palpate.onchange=()=>{
    controls.enabled=!palpate.checked;
    el("hint").hidden=!palpate.checked;
    clearProbe();
    renderPose();
  };
  canvas.addEventListener("pointerdown",e=>{
    down=e.isPrimary ? new T.Vector2(e.clientX,e.clientY) : undefined;
    if(palpate.checked && down) pick(e);
  });
  canvas.addEventListener("pointerup",e=>{
    if(palpate.checked) release();
    else if(down && down.distanceTo(new T.Vector2(e.clientX,e.clientY))<=4) pick(e);
    down=undefined;
  });
  canvas.addEventListener("pointercancel",release);
  canvas.addEventListener("lostpointercapture",release);
  window.addEventListener("blur",release);
  for(const button of buttons) button.onclick=()=>{mode=button.value;display();};
  input("both").onchange=()=>{display();full();};
  input("pins").onchange=display;
  el("zoom").onclick=focus;
  el("all").onclick=full;
  el("front").onclick=()=>orient(0);
  el("side").onclick=()=>orient(Math.PI/2);
  el("back").onclick=()=>orient(Math.PI);
  function toggle(on:boolean) {
    playing=on;
    el("cycle").textContent=on ? "Pause" : "Play flexion";
    phase=Math.acos(1-2*flex.valueAsNumber/65);
    last=performance.now();
  }
  el("cycle").onclick=()=>{clearProbe();toggle(!playing);};
  flex.oninput=()=>{clearProbe();toggle(false);renderPose();};
  drive.oninput=renderPose;
  el("reset").onclick=()=>{
    toggle(false);
    search.value="";
    flex.value="0";
    input("both").checked=true;
    input("pins").checked=true;
    palpate.checked=false;
    controls.enabled=true;
    el("hint").hidden=true;
    mode="context";
    filter();
    choose(choices.find(b=>b.name==="Vastus lateralis")!);
    full();
  };
  document.querySelector("fieldset")!.disabled=false;
  filter();
  input("both").checked=true;
  display();
  full();
  progress.textContent="";
  function frame(now:number) {
    const dt=Math.min(.08,Math.max(0,now-last)/1000);
    last=now;
    if(playing) {
      phase+=dt*1.5;
      flex.value=String(32.5*(1-Math.cos(phase)));
      renderPose();
    }
    if(loaded) {
      const effort=drive.valueAsNumber/100;
      const material={region:loaded.name,compliance:.005/(1+effort),frequency:5+3*effort,damping:.38,radius:.036};
      if(held) tail=1.5;
      else tail-=dt;
      remainder+=dt;
      while(remainder>=1/240) {
        contact.step(material,held ? 1 : 0);
        remainder-=1/240;
      }
      if(tail<=0) clearProbe();
      renderPose();
    }
    if(dirty) {renderer.render(scene,camera);dirty=false;}
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

start().catch(()=>{
  progress.textContent="Atlas unavailable.";
  const retry=document.createElement("button");
  retry.textContent="Retry";
  retry.onclick=()=>location.reload();
  progress.append(retry);
});
