import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { loadTraining, type Training } from "./fitness-body";
import { bindLook } from "./fitness-look";
import { kneeShift } from "./fitness-layers";
import { loadLegs, registerLegs } from "./fitness-rig";
import { makePose } from "./pose";
import { label, movements, nameOf, names, profile, sample, traits, type Profile } from "./roster";

const el=(id:string)=>document.getElementById(id)!;
const canvas=document.querySelector("canvas")!;
const status=el("status");
const time=el("time") as HTMLInputElement;
const speed=el("speed") as HTMLSelectElement;
const group=el("set") as HTMLSelectElement;
const people=el("people") as HTMLSelectElement;
const layer=el("layer") as HTMLButtonElement;
const sync=el("sync") as HTMLInputElement;
const compact=matchMedia("(max-width:900px)");
const preset=(set:number,cast:number)=>names[0]!.map((_,i)=>profile(i,set,cast));
const count=names[0]!.length;

function actor(template:T.Group,weights:Uint8Array,training:Training) {
  const model=clone(template);
  let skin:T.SkinnedMesh|undefined;
  model.traverse(node=>{
    if(!(node instanceof T.SkinnedMesh)) return;
    node.geometry=node.geometry.clone();
    node.material=node.material.clone();
    if(node.material.name.endsWith(".body")) skin=node;
  });
  if(!skin) throw Error("Missing skin");
  const pose=makePose(model);
  const look=bindLook(model,weights,training);
  const slot=new T.Group();
  slot.add(model);
  const root=model.getObjectByName("Hips")!;
  const eyes=["LeftEye","RightEye"].map(name=>model.getObjectByName(name)!);
  return {slot,look,pose,skin,eyes,root};
}

async function start() {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.toneMapping=T.AgXToneMapping;
  renderer.toneMappingExposure=1.22;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,30);
  camera.position.z=9;
  const key=new T.DirectionalLight(0xfff1df,3.4),rim=new T.DirectionalLight(0xffe6cc,3);
  key.position.set(-2,3,3);
  rim.position.set(1,2,-2);
  scene.add(key,rim,new T.HemisphereLight(0xfffaff,0xd2e0da,1.45));
  const [{scene:template},table,training]=await Promise.all([
    new GLTFLoader().loadAsync("/npc/athlete.glb"),
    fetch("/npc/contours.bin").then(async response=>{
      if(!response.ok) throw Error("Missing contour table");
      return new Uint8Array(await response.arrayBuffer());
    }),
    loadTraining(),
  ]);
  const actors=names[0]!.map(()=>actor(template,table,training));
  const shadowCanvas=document.createElement("canvas");
  shadowCanvas.width=shadowCanvas.height=128;
  const ctx=shadowCanvas.getContext("2d")!;
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,"#17373069");
  gradient.addColorStop(1,"#17373000");
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,128,128);
  const shadow=new T.Mesh(new T.PlaneGeometry(1.06,.125),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:new T.CanvasTexture(shadowCanvas),
  }));
  const shadows=actors.map(a=>{
    const ground=shadow.clone();
    scene.add(a.slot,ground);
    return ground;
  });
  const groups=new Map<string,Profile[]>();
  const roster=()=>{
    const key=group.value+"-"+people.value;
    if(!groups.has(key)) groups.set(key,preset(Number(group.value),Number(people.value)));
    return groups.get(key)!;
  };
  let active=0, view=compact.matches ? "three" : "nine", yaw=.22;
  let playing=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  let phase=.28,dirty=true,last=performance.now();
  let visible:number[]=[];
  let anatomy:ReturnType<typeof registerLegs>|undefined, showAnatomy=false;
  const motionFor=(i:number)=>roster()[sync.checked ? active : i]!.motion;
  const editors=new Map<keyof Profile,HTMLSelectElement>();
  const select=(index:number)=>{
    active=(index+count)%count;
    refresh();
  };
  function refresh() {
    document.querySelector("main")!.dataset.view=view;
    const count=view==="nine" ? 9 : view==="three" || view==="faces" ? 3 : 1;
    visible=Array.from({length:count},(_,i)=>Math.floor(active/count)*count+i);
    el("cast").replaceChildren(...visible.map(i=>{
      const button=document.createElement("button");
      button.textContent=nameOf(i,roster()[i]!);
      const movement=document.createElement("small");
      movement.textContent=view.startsWith("face") ? traits.eye[roster()[i]!.eye]! : traits.motion[motionFor(i)]!;
      button.append(movement);
      button.setAttribute("aria-pressed",String(active===i));
      button.onclick=()=>select(i);
      return button;
    }));
    for(const b of document.querySelectorAll<HTMLButtonElement>("#views button"))
      b.setAttribute("aria-pressed",String(b.value===view));
    const current=roster()[active]!;
    el("athlete").textContent=nameOf(active,current);
    for(const [key,control] of editors) {
      label(key,current).forEach((text,i)=>{control.options[i]!.text=text;});
      control.value=String(current[key]);
      // Long hair cards are hidden for men, so their length has no effect.
      control.parentElement!.hidden=key==="length" && current.sex===1;
    }
    if(view.startsWith("face")) showAnatomy=false;
    layer.setAttribute("aria-pressed",String(showAnatomy));
    anatomy?.removeFromParent();
    actors.forEach((a,i)=>{
      a.slot.visible=visible.includes(i);
      shadows[i]!.visible=a.slot.visible && !view.startsWith("face");
      a.look.anatomy.value=showAnatomy && i===active ? 1 : 0;
      if(showAnatomy && anatomy && i===active) {
        anatomy.shift.value=kneeShift(roster()[i]!.ratio,movements[motionFor(i)]!);
        anatomy.bind(a.skin.skeleton,a.skin.bindMatrix);
        a.skin.parent!.add(anatomy);
      }
    });
    dirty=true;
  }
  for(const key of Object.keys(traits) as (keyof Profile)[]) {
    const label=document.createElement("label");
    label.textContent=({sex:"Body",top:"Top",bottom:"Bottom",length:"Hair length",style:"Hair style",definition:"Muscle definition",ratio:"Leg segments",frame:"Proportions",eye:"Eyes",skin:"Skin tone"} as
      Partial<Record<keyof Profile,string>>)[key]??key[0]!.toUpperCase()+key.slice(1);
    const control=document.createElement("select");
    control.id=key;
    traits[key].forEach((value,i)=>control.add(new Option(value,String(i))));
    control.onchange=()=>{
      const p=roster()[active]!;
      p[key]=Number(control.value);
      if(key!=="motion") actors[active]!.look.apply(p);
      refresh();
    };
    editors.set(key,control);
    label.append(control);
    el("editor").append(label);
  }
  const apply=()=>{
    actors.forEach((a,i)=>a.look.apply(roster()[i]!));
    refresh();
  };
  group.onchange=apply;
  people.onchange=apply;
  sync.onchange=refresh;
  el("prev").onclick=()=>select(active-1);
  el("next").onclick=()=>select(active+1);
  el("reset").onclick=()=>{
    groups.delete(group.value+"-"+people.value);
    phase=.28;
    yaw=.22;
    sync.checked=false;
    showAnatomy=false;
    apply();
  };
  layer.onclick=async()=>{
    if(!anatomy) {
      layer.disabled=true;
      status.textContent="Fitting leg anatomy…";
      try {
        anatomy=registerLegs(await loadLegs(),actors[0]!.skin.skeleton);
        status.textContent="";
      } catch {
        status.textContent="Atlas unavailable. Select Leg anatomy to retry.";
        return;
      } finally {layer.disabled=false;}
    }
    showAnatomy=!showAnatomy;
    if(showAnatomy) view="one";
    refresh();
  };
  for(const button of document.querySelectorAll<HTMLButtonElement>("#views button"))
    button.onclick=()=>{view=button.value;refresh();};
  for(const button of document.querySelectorAll<HTMLButtonElement>("#angles button"))
    button.onclick=()=>{yaw=Number(button.value);dirty=true;};
  function toggle(on:boolean) {
    playing=on;
    el("play").textContent=on ? "Pause" : "Play";
  }
  el("play").onclick=()=>toggle(!playing);
  time.oninput=()=>{toggle(false);phase=time.valueAsNumber/1000;dirty=true;};
  let drag:{id:number;x:number;yaw:number}|undefined;
  canvas.onpointerdown=e=>{
    if(!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,yaw};
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId) return;
    yaw=drag.yaw+(e.clientX-drag.x)*.011;
    dirty=true;
  };
  canvas.onlostpointercapture=()=>{drag=undefined;};
  canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId || Math.abs(e.clientX-drag.x)>4) return;
    const rect=canvas.getBoundingClientRect();
    const i=Math.floor((e.clientX-rect.left)*visible.length/rect.width);
    if(visible[i]!==undefined) select(visible[i]!);
  };
  compact.onchange=()=>{if(compact.matches && view==="nine") {view="three";refresh();}};
  new ResizeObserver(()=>{dirty=true;}).observe(canvas);
  const point=new T.Vector3();
  function draw() {
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width || !height) return;
    if(renderer.getSize(new T.Vector2()).x!==width || renderer.getSize(new T.Vector2()).y!==height)
      renderer.setSize(width,height,false);
    const portrait=view.startsWith("face");
    const move=movements[roster()[active]!.motion]!;
    const seated=view==="one" && ["heels","hero"].includes(move);
    const table=view==="one" && ["cat","table"].includes(move);
    const base=portrait ? .39 : table ? 1.24 : seated ? 1.54 : 2.36;
    const span=portrait ? Math.max(base,visible.length*.265*height/width) :
      Math.max(base,visible.length*height/width*(table ? 1.91 : 1.1));
    const across=span*width/height;
    camera.top=span/2;
    camera.bottom=-span/2;
    camera.left=-across/2;
    camera.right=across/2;
    camera.updateProjectionMatrix();
    visible.forEach((i,k)=>{
      const {slot,pose,eyes,root}=actors[i]!;
      const p=roster()[i]!, motion=movements[motionFor(i)]!;
      // Pose targets are expressed in the athlete's own studio frame.
      slot.position.setScalar(0);
      slot.rotation.set(0,0,0);
      slot.scale.setScalar(1);
      slot.updateMatrixWorld(true);
      const t=phase+(sync.checked ? 0 : (i%3)*.103);
      if(portrait) pose("squat",0);
      else pose(motion,sample(motion,t),.86,kneeShift(p.ratio,motion));
      // Men stand 6% taller at each stature setting.
      const scale=[.905,1,1.069][p.stature]!*(p.sex ? 1.06 : 1);
      if(portrait) slot.scale.setScalar(1);
      else slot.scale.set(scale*(1+(p.build-1)*.048),scale,scale);
      slot.rotation.y=yaw;
      slot.updateMatrixWorld(true);
      actors[i]!.look.move(t,portrait ? "" : motion);
      const x=((k+.5)/visible.length-.5)*across;
      if(portrait) {
        point.copy(eyes[0]!.getWorldPosition(new T.Vector3())).lerp(eyes[1]!.getWorldPosition(new T.Vector3()),.5);
        slot.position.copy(point).negate();
        slot.position.x+=x;
        slot.position.y+=.023;
      } else {
        const center=root.getWorldPosition(point);
        const floor=-Math.min(span,base)*.448;
        // Keep the standing feet planted instead of following the pelvis
        // backwards in a squat. Center the longer floor poses separately.
        const offset=table ? 0 : seated ? -.13*Math.sin(yaw) : 0;
        slot.position.set(x-offset,floor,-center.z);
        shadows[i]!.position.set(x,floor,-1);
      }
    });
    renderer.render(scene,camera);
  }
  function frame(now:number) {
    if(playing) {
      phase=(phase+Math.min(.08,(now-last)/1000)*Number(speed.value)/3.2)%1;
      dirty=true;
    }
    last=now;
    if(dirty) {
      time.value=String(phase*1000);
      draw();
      dirty=false;
    }
    requestAnimationFrame(frame);
  }
  apply();
  toggle(playing);
  document.querySelector("fieldset")!.disabled=false;
  draw();
  status.textContent="";
  requestAnimationFrame(frame);
}
start().catch(error=>{
  console.error(error);
  status.textContent="Lineup unavailable. ";
  const retry=document.createElement("button");
  retry.textContent="Retry";
  retry.onclick=()=>location.reload();
  status.append(retry);
});
