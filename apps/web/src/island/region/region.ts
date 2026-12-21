// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { identity } from "../company-art";
import type { View } from "../model";
import { Buildings } from "./buildings";
import { Terrain } from "./terrain";
import { Roads } from "./roads";
import { Controls } from "./controls";
import { City } from "./blocks";
import { Earth } from "./earth";
import { Events } from "./events";
import { Growth, projectSite } from "./growth";
import { Traffic } from "./streets";
import { landmarks } from "./landmarks";
import { district, districts, town, towns } from "./districts";
import { project } from "./coordinates";
import { approach, type Site } from "./sites";
import type { Hazard } from "./hazards";

const node=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E;
function label(id:string,value:string) {
  const el=node(id);
  if(el.textContent!==value) el.textContent=value;
}
const nice=(m:number)=>m>=1000 ? m/1000+" km":m+" m";
const visits=[
  {name:"San Francisco skyline",...project(-122.3971,37.78993),range:755,height:116,pitch:.49,yaw:-.91},
  {name:"San Francisco Bay",...project(-122.255,37.656),range:102000,height:0,pitch:1.5,yaw:0},
  {name:"Golden Gate Bridge",...project(-122.4784,37.8199),range:2320,height:82,pitch:.25,yaw:1.06},
  {name:"Bay Bridge",...project(-122.366,37.798),range:1830,height:60,pitch:.24,yaw:-.82},
  {name:"Painted Ladies",...project(-122.4327,37.77625),range:99,height:6,pitch:.39,yaw:-1.4},
  {name:"Bay city",...projectSite,range:437,height:52,pitch:.46,yaw:2.14},
  {name:"Transamerica Pyramid",...project(-122.402777,37.795203),range:452,height:115,pitch:.42,yaw:-.7},
  {name:"Sutro Tower",...project(-122.4528,37.7552),range:720,height:114,pitch:.25,yaw:-.75},
];

export async function region(seed:number, playing:()=>boolean,toggle:()=>void,exit:()=>void) {
  const [terrain,buildings,roads]=await Promise.all([Terrain.load(),Buildings.load(),Roads.load()]);
  const canvas=node<HTMLCanvasElement>("panorama");
  const renderer=new T.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,powerPreference:"high-performance"});
  const camera=new T.PerspectiveCamera(47,1,.2,20000);
  const scene=new T.Scene();
  const horizon=new T.Color(0xc0d7e1);
  scene.fog=new T.FogExp2(horizon,.0004);
  scene.background=horizon;
  const sky=new T.Mesh(new T.SphereGeometry(1,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;
      void main(){
        vec3 d=normalize(p);
        vec3 col=mix(vec3(.527,.68,.75),vec3(.12,.38,.64),smoothstep(0.,.74,d.y));
        col+=vec3(.52,.32,.12)*pow(max(dot(d,normalize(vec3(-.75,1.,.55))),0.),16.);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder=-20;
  sky.frustumCulled=false;
  const sun=new T.DirectionalLight(0xffe3bc,2.72);
  sun.castShadow=true;
  sun.shadow.mapSize.set(innerWidth>800?2048:1024,innerWidth>800?2048:1024);
  sun.shadow.bias=-.00017;
  sun.shadow.normalBias=.27;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const earth=new Earth(terrain,roads),city=new City(terrain,buildings,roads,seed);
  const controls=new Controls(canvas,camera,terrain,roads,buildings);
  controls.sites=city.offices.sites;
  const growth=new Growth(),traffic=new Traffic(roads,terrain),events=new Events(city,seed);
  const ground=(x:number,z:number)=>Math.max(0,terrain.height(x,z));
  scene.add(sky,new T.HemisphereLight(0xfff6ec,0x938493,1.17),sun,sun.target,earth,
    landmarks(ground),city,growth,traffic,events);
  let width=0,height=0,elapsed=0,frameCount=0,opened=false;
  const list=node<HTMLDialogElement>("gazetteer"),menu=node<HTMLDialogElement>("hazard-menu");
  const find=node<HTMLInputElement>("find-place");
  const dest=node("region-list");
  function jump(x:number,z:number,range:number,y=ground(x,z)+5,yaw=-.55,pitch=.62){
    Object.assign(controls,{x,z,range,y,yaw,pitch,orbiting:false,cruising:false});
    if(list.open) list.close();
    if(menu.open) menu.close();
    canvas.focus({preventScroll:true});
  }
  function visit(place:typeof visits[number]){
    jump(place.x,place.z,place.range,ground(place.x,place.z)+place.height,place.yaw,place.pitch);
  }
  function office(s:Site){
    const {angle,range}=approach(s,buildings,city.offices.omit);
    jump(s.x,s.z,range,s.ground+4.5,angle,.105);
  }
  function home(){visit(visits[0]!);}
  canvas.addEventListener("home",home);
  node("skyline-home").onclick=home;
  node("zoom-in").onclick=()=>{controls.cruising=false;controls.range*=.63;};
  node("zoom-out").onclick=()=>{controls.cruising=false;controls.range*=1.58;};
  node("circle").onclick=()=>{controls.cruising=false;controls.orbiting=!controls.orbiting;};
  node("glide").onclick=()=>{controls.cruising=!controls.cruising;};
  node("region-pause").onclick=toggle;
  node("region-speed").onclick=()=>{
    events.speed=events.speed===1?2:events.speed===2?4:1;
    if(!playing()) toggle();
  };
  node("workshop").onclick=exit;
  const rows:{button:HTMLButtonElement;key:string}[]=[];
  function row(title:string,sub:string,go:()=>void,icon?:string) {
    const button=document.createElement("button");
    const text=document.createElement("span"),caption=document.createElement("small");
    text.append(title);
    caption.textContent=sub;
    text.append(caption);
    if(icon) button.append(identity(icon));
    button.append(text);
    button.onclick=go;
    rows.push({button,key:(title+" "+sub).toLowerCase()});
    dest.append(button);
  }
  function search(companies:boolean) {
    rows.length=0;
    dest.replaceChildren();
    find.value="";
    node("list-empty").hidden=true;
    label("list-title",companies?"Companies":"Bay Area");
    find.placeholder=companies?"Company, city, or street":"Neighborhood or landmark";
    if(companies) {
      const sorted=[...city.offices.sites].sort((a,b)=>a.o.name.localeCompare(b.o.name));
      for(const s of sorted) row(s.o.title,s.o.address+" · "+s.o.area,()=>office(s),s.o.name);
    } else {
      for(const p of visits) row(p.name,p.name==="Bay city"?"Construction off Mission Bay":"Bay Area",()=>visit(p));
      for(const p of [...districts,...towns].sort((a,b)=>a.name.localeCompare(b.name))) {
        row(p.name,"inside" in p?"San Francisco":"Bay Area",()=>jump(p.x,p.z,p.style==="highrise"?480:205));
      }
    }
    list.showModal();
    dest.scrollTop=0;
    if(!matchMedia("(pointer:coarse)").matches) find.focus();
  }
  find.oninput=()=>{
    const q=find.value.trim().toLowerCase();
    for(const r of rows) r.button.hidden=!r.key.includes(q);
    node("list-empty").hidden=rows.some(r=>!r.button.hidden);
    dest.scrollTop=0;
  };
  find.onkeydown=e=>{if(e.key==="Enter") rows.find(r=>!r.button.hidden)?.button.click();};
  node("places").onclick=()=>search(false);
  node("firms").onclick=()=>search(true);
  node("list-close").onclick=()=>list.close();
  node("event-close").onclick=()=>menu.close();
  node("hazards").onclick=()=>menu.showModal();
  node<HTMLInputElement>("recurring").onchange=e=>{events.automatic=(e.target as HTMLInputElement).checked;};
  const triggers=Array.from(menu.querySelectorAll<HTMLButtonElement>("[data-event]"));
  for(const button of triggers) button.onclick=()=>{
    if(events.current) return;
    if(controls.range>1000) jump(controls.x,controls.z,370);
    controls.cruising=false;
    events.trigger(button.dataset.event as Hazard);
    if(!playing()) toggle();
    menu.close();
  };
  node("incident").onclick=node("find-event").onclick=()=>{
    const c=events.current;
    if(c) jump(c.x,c.z,360,c.ground+30,-.61,.63);
    else events.error="";
  };
  document.addEventListener("keydown",e=>{
    if(!opened || menu.open || list.open || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const key=e.key.toLowerCase();
    if(key==="c" || key==="m") search(key==="c");
    if(key===" " && e.target===canvas){e.preventDefault();toggle();}
  });
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();exit();});
  function activate(on:boolean) {
    if(menu.open) menu.close();
    if(list.open) list.close();
    opened=controls.active=on;
    document.body.classList.toggle("regional",on);
    node("region").hidden=!on;
    if(on) canvas.focus({preventScroll:true});
  }
  function info(v:View) {
    const {x,z,range,cruising,orbiting}=controls;
    const area=district(x,z)?.name??town(x,z)?.name??"Bay Area";
    label("locality",range>6500?"San Francisco Bay":area.split("/")[0]!);
    label("road-label",range<900?roads.nearest(x,z,70)?.name??"":"");
    node("glide").setAttribute("aria-pressed",String(cruising));
    node("circle").setAttribute("aria-pressed",String(orbiting));
    label("region-pause",playing()?"Pause":"Play");
    label("region-speed",events.speed+"×");
    const units=2*range*Math.tan(camera.fov*Math.PI/360)/height;
    const order=10**Math.floor(Math.log10(units*90));
    const distance=(units*90>=order*5?5:units*90>=order*2?2:1)*order;
    label("metres",nice(distance));
    node("metres").style.width=distance/units+"px";
    const c=events.current;
    node("incident").hidden=!c && !events.error;
    label("incident",events.status());
    node("find-event").hidden=!c;
    for(const t of triggers) t.disabled=!!c;
    const stats=v.civic;
    if(stats) label("city-pulse",`Day ${stats.day} · ${stats.population.toLocaleString()} residents · ${stats.drones} drones`);
    label("recovery",events.status()+(c?` · ${c.impacts} impacts · ${c.cascades} secondary falls`:""));
  }
  function frame(dt:number,v:View) {
    if(width!==innerWidth || height!==innerHeight) {
      width=innerWidth;height=innerHeight;
      renderer.setPixelRatio(Math.min(1.65,devicePixelRatio||1));
      renderer.setSize(width,height,false);
      camera.aspect=width/height;
    }
    // The street-level view needs room for a full entrance in portrait.
    const narrow=Math.max(47,Math.atan(.52/camera.aspect)*360/Math.PI);
    camera.fov=T.MathUtils.lerp(narrow,47,T.MathUtils.smoothstep(controls.range,28,108));
    controls.update(dt);
    const {x,y,z,range}=controls;
    const step=playing()&&!document.hidden?dt:0;
    elapsed+=step*events.speed;
    sky.position.copy(camera.position);
    sky.scale.setScalar(camera.far*.75);
    const span=T.MathUtils.clamp(range*.95,115,900);
    const shadows=sun.shadow.camera;
    if(span!==shadows.right) {
      Object.assign(shadows,{left:-span,right:span,top:span,bottom:-span,near:10,far:4400});
      shadows.updateProjectionMatrix();
    }
    const snap=span*2/sun.shadow.mapSize.x;
    sun.target.position.set(Math.round(x/snap)*snap,Math.round(y/snap)*snap,Math.round(z/snap)*snap);
    sun.position.copy(sun.target.position).addScaledVector(direction,1400);
    sun.castShadow=range<2500;
    (scene.fog as T.FogExp2).density=1/Math.max(2200,range*2.15);
    earth.update(x,z,range);
    city.update(x,z,range);
    growth.update(v,elapsed);
    traffic.update(x,z,range,elapsed);
    events.update(x,z,range,step,.68+.08*(v.policy?.crews??4));
    if(frameCount++%4===0) info(v);
    renderer.render(scene,camera);
  }
  const direction=new T.Vector3(-.75,1,.55);
  home();
  activate(false);
  return {activate,frame,controls,events,city,renderer, get active(){return opened;},
    get overviewReady(){return earth.overviewReady;}};
}
