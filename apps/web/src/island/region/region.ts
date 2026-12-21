// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { identity } from "../company-art";
import { Buildings } from "./buildings";
import { Terrain } from "./terrain";
import { Roads } from "./roads";
import { Controls } from "./controls";
import { City } from "./blocks";
import { Earth } from "./earth";
import { updateRoofMap } from "./roof-map";
import { lighting } from "./daylight";
import { Traffic } from "./streets";
import { landmarks } from "./landmarks";
import { district, districts, town, towns } from "./districts";
import { Flight } from "./murmuration";
import { Globe } from "./globe";
import { WorldMap } from "./stream";
import { loadRelief } from "./relief";
import { Weather, cloudShader } from "./weather";
import { Gazetteer, coordinates, fold, highlights, parsePoint, type Position, type Destination } from "./places";
import { ecology } from "./vernacular";
import { project, inverse } from "./coordinates";
import { approach, type Site } from "./sites";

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
  {name:"Lombard Street",...project(-122.4189,37.80213),range:165,height:4,pitch:1.08,yaw:.12},
  {name:"Transamerica Pyramid",...project(-122.402777,37.795203),range:452,height:115,pitch:.42,yaw:-.7},
  {name:"Sutro Tower",...project(-122.4528,37.7552),range:720,height:114,pitch:.25,yaw:-.75},
];

export async function region(seed:number, playing:()=>boolean,toggle:()=>void,exit:()=>void) {
  const title=document.title;
  const params=new URLSearchParams(location.search);
  const start=parsePoint((params.get("lat")??"")+","+(params.get("lon")??""));
  const inBay=(p:Position)=>Math.abs(p.lon+122.4)<.82 && Math.abs(p.lat-37.8)<.8;
  const tour=visits.find(p=>fold(p.name).replaceAll(" ","-")===params.get("city"));
  const bayFirst=start?inBay(start):!!tour || (params.get("city")==="san-francisco" && params.get("map")!=="earth");
  const loadBay=()=>Promise.all([Terrain.load(),Buildings.load(),Roads.load()] as const);
  const initial=bayFirst?await loadBay():await loadRelief();
  const weather=new Weather();
  const canvas=node<HTMLCanvasElement>("panorama");
  const renderer=new T.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,powerPreference:"high-performance"});
  const camera=new T.PerspectiveCamera(47,1,.2,20000);
  const scene=new T.Scene();
  const horizon=new T.Color(0xc0d7e1);
  scene.fog=new T.FogExp2(horizon,.0004);
  scene.background=horizon;
  const direction=new T.Vector3();
  const sky=new T.Mesh(new T.SphereGeometry(1,32,16),new T.ShaderMaterial({
    uniforms:{weather:weather.clouds,solar:{value:direction}},
    side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:cloudShader+`varying vec3 p;
      void main(){
        vec3 d=normalize(p);
        gl_FragColor=vec4(skyWeather(d),1.);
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
  const ambient=new T.HemisphereLight(0xfff6ec,0x938493,1.17);
  const flight=new Flight(seed);
  scene.add(sky,ambient,sun,sun.target,weather.rain,flight);
  function environment(data:Awaited<ReturnType<typeof loadBay>>|WorldMap){
    const world=data instanceof WorldMap?data:undefined;
    const [terrain,buildings,roads]=data instanceof WorldMap?[data,data.buildings,data.roads] as const:data;
    const earth=new Earth(terrain,world?undefined:roads,world);
    const city=new City(terrain,buildings,roads,seed,world);
    const controls=new Controls(canvas,camera,terrain,roads,buildings,!!world);
    controls.active=false;
    controls.sites=city.offices.sites;
    const traffic=new Traffic(roads,terrain);
    const ground=(x:number,z:number)=>Math.max(0,terrain.height(x,z));
    const group=new T.Group();
    group.add(earth,city,traffic);
    if(!world) group.add(landmarks(ground));
    return {world,ground,earth,city,traffic,controls,group,roads,buildings};
  }
  let bay=Array.isArray(initial)?environment(initial):undefined;
  let relief=Array.isArray(initial)?undefined:initial;
  let abroad=relief?environment(new WorldMap(relief)):undefined;
  let layer=(bay??abroad)!;
  let {world,ground,earth,city,traffic,controls,group,roads,buildings}=layer;
  scene.add(group);
  let revision=-1,trip=0,loading=false;
  let lastName="",nameX=Infinity,nameZ=Infinity;
  let destination:Position={lat:37.78993,lon:-122.3971};
  const book=new Gazetteer();
  const globe=new Globe(canvas,p=>void travel(p));
  let globeReady:Promise<void>|undefined;
  let again:(()=>void)|undefined;
  const status=node<HTMLButtonElement>("map-status");
  status.onclick=()=>{if(again)again();else world?.retry();};
  const message=(text:string,retry?:()=>void)=>{
    again=retry;
    label("map-status",text);
    status.disabled=!retry;
    status.hidden=!text;
  };
  function switchTo(target:typeof layer){
    if(layer===target)return;
    controls.active=false;
    world?.stop();
    scene.remove(group);
    earth.stop();
    layer=target;
    ({world,ground,earth,city,traffic,controls,group,roads,buildings}=layer);
    controls.active=opened && !globe.active;
    revision=-1;
    scene.add(group);
  }
  function setGlobe(on:boolean){
    globe.active=on;
    controls.active=opened && !on;
    document.body.classList.toggle("globe",on);
    node("earth-tools").hidden=!on;
    node("globe").setAttribute("aria-pressed",String(on));
    label("globe",on?(bay || lastName?"Return":"San Francisco"):"Globe");
    node("osm").hidden=on || !world;
    node("photo-credit").hidden=true;
    if(on) {
      earth.stop();
      world?.stop();
      loadBook();
      weather.feed.stop();
      label("locality","Earth");
    }
    frameCount=0;
    canvas.setAttribute("aria-label",on?"Earth. Drag or use the arrow keys to spin. Tap a location or press Enter to visit the center.":"Drag to travel, Shift-drag to orbit, and scroll to zoom. Press Home to return.");
    if(opened) canvas.focus({preventScroll:true});
  }
  const position=()=>world?world.position(controls.x,controls.z):inverse(controls.x,controls.z);
  async function showGlobe(){
    if(globe.active && (bay || lastName)){trip++;loading=false;message("");setGlobe(false);return;}
    const n=++trip;
    loading=true;
    message("Loading globe…");
    try{
      relief??=await loadRelief();
      await (globeReady??=globe.prepare(relief));
      if(n!==trip)return;
      globe.center=opened?position():{lon:-66.1167,lat:18.46543};
      setGlobe(true);
      message("");
    }catch{
      globeReady=undefined;
      if(n===trip)message("Globe unavailable · Retry",showGlobe);
    }finally{if(n===trip)loading=false;}
  }
  function backToBay(run:()=>void){
    const n=++trip;
    if(list.open)list.close();
    const enter=()=>{
      switchTo(bay!);setGlobe(false);loading=false;message("");run();
    };
    if(bay){enter();return;}
    loading=true;
    message("Loading Bay Area…");
    void loadBay().then(result=>{
      if(n!==trip)return;
      bay=environment(result);enter();
    }).catch(()=>{
      if(n===trip){loading=false;message("Bay Area unavailable · Retry",()=>backToBay(run));}
    });
  }
  async function travel(p:Position,range=485,name=""){
    if(list.open)list.close();
    if(inBay(p)){
      backToBay(()=>{const {x,z}=project(p.lon,p.lat);jump(x,z,range);});
      return;
    }
    const n=++trip;
    loading=true;
    message("Loading terrain…");
    try{
      relief??=await loadRelief();
      if(n!==trip)return;
      abroad??=environment(new WorldMap(relief));
      switchTo(abroad);
      setGlobe(false);
      earth.stop();
      world!.focus(p);
      city.refresh(true);
      destination=p;
      lastName=name || book.nearby(p)?.name || coordinates(p);
      nameX=nameZ=0;
      jump(0,0,innerWidth<500 && range>1000?range*1.1:range,ground(0,0)+4,-.58,.56);
      controls.followTerrain();
      message("");
    }catch{
      if(n===trip) message("Terrain unavailable · Retry",()=>void travel(p,range,name));
    }finally{if(n===trip)loading=false;}
  }
  let width=0,height=0,elapsed=0,frameCount=0,opened=false;
  const list=node<HTMLDialogElement>("gazetteer");
  const find=node<HTMLInputElement>("find-place");
  const dest=node("region-list");
  function jump(x:number,z:number,range:number,y=ground(x,z)+5,yaw=-.55,pitch=.62){
    frameCount=0;
    Object.assign(controls,{x,z,range,y,yaw,pitch,orbiting:false,cruising:false});
    if(list.open) list.close();
    canvas.focus({preventScroll:true});
  }
  function visit(place:typeof visits[number]){
    jump(place.x,place.z,place.range,ground(place.x,place.z)+place.height,place.yaw,place.pitch);
  }
  function office(s:Site){
    const {angle,range}=approach(s,buildings,city.offices.omit);
    jump(s.x,s.z,range,s.ground+4.5,angle,.105);
  }
  function home(){
    if(globe.active || !world) backToBay(()=>visit(visits[0]!));
    else void travel(destination);
  }
  canvas.addEventListener("home",home);
  node("globe").onclick=()=>{if(globe.active && !bay && !lastName) home();else void showGlobe();};
  node("credits").onclick=()=>node<HTMLDialogElement>("source-menu").showModal();
  node("source-close").onclick=()=>node<HTMLDialogElement>("source-menu").close();
  node("drop").onclick=()=>void travel(globe.center);
  node("surprise").onclick=()=>{
    const p=book.surprise();
    void travel(p,510,p.name);
  };
  node("skyline-home").onclick=home;
  function zoom(scale:number){
    if(globe.active){globe.zoom(1/scale);return;}
    controls.cruising=false;controls.range*=scale;
  }
  node("zoom-in").onclick=()=>zoom(.63);
  node("zoom-out").onclick=()=>zoom(1.58);
  node("circle").onclick=()=>{controls.cruising=false;controls.orbiting=!controls.orbiting;};
  node("glide").onclick=()=>{controls.cruising=!controls.cruising;};
  node("region-pause").onclick=toggle;
  node("workshop").onclick=exit;
  const rows:HTMLButtonElement[]=[];
  function row(title:string,sub:string,go:()=>void,icon?:string) {
    const button=document.createElement("button");
    const text=document.createElement("span"),caption=document.createElement("small");
    text.append(title);
    caption.textContent=sub;
    text.append(caption);
    if(icon) button.append(identity(icon));
    button.append(text);
    button.onclick=go;
    rows.push(button);
    dest.append(button);
  }
  let firms=false;
  function results(){
    rows.length=0;
    dest.replaceChildren();
    const q=fold(find.value);
    const match=(title:string,sub:string)=>fold(title+" "+sub).includes(q);
    if(firms) {
      const sorted=[...city.offices.sites].sort((a,b)=>a.o.name.localeCompare(b.o.name));
      for(const s of sorted) {
        const sub=s.o.address+" · "+s.o.area;
        if(match(s.o.title,sub)) row(s.o.title,sub,()=>office(s),s.o.name);
      }
    }else{
      for(const p of visits) {
        const sub="Bay Area";
        if(match(p.name,sub)) row(p.name,sub,()=>backToBay(()=>visit(p)));
      }
      const places=book.find(q);
      const locationRow=(p:Destination)=>row(p.name,p.area+" · "+coordinates(p),()=>void travel(p,p.range,p.name));
      for(const p of places) if(highlights.includes(p)) locationRow(p);
      for(const p of [...districts,...towns].sort((a,b)=>a.name.localeCompare(b.name))) {
        const sub="inside" in p?"San Francisco":"Bay Area";
        if(match(p.name,sub)) row(p.name,sub,()=>backToBay(()=>jump(p.x,p.z,p.style==="highrise"?480:205)));
      }
      for(const p of places) if(!highlights.includes(p)) locationRow(p);
    }
    node("list-empty").hidden=rows.length>0;
    dest.scrollTop=0;
  }
  function loadBook(){
    if(book.entries.length)return;
    label("index-state","Loading city names…");
    void book.load().then(()=>{
      node("index-state").hidden=true;
      if(list.open&&!firms&&find.value)results();
    }).catch(()=>label("index-state","City list unavailable. Enter coordinates or reopen the atlas to retry."));
  }
  function search(companies:boolean) {
    if(list.open)return;
    firms=companies;
    find.value="";
    label("list-title",companies?"Companies":"World atlas");
    find.placeholder=companies?"Company, city, or street":"City, landmark, or latitude, longitude";
    node("index-state").hidden=companies||!!book.entries.length;
    if(!companies)loadBook();
    results();
    list.showModal();
    if(!matchMedia("(pointer:coarse)").matches) find.focus();
  }
  find.oninput=results;
  find.onkeydown=e=>{if(e.key==="Enter") rows[0]?.click();};
  node("places").onclick=()=>search(false);
  node("firms").onclick=()=>world||globe.active?backToBay(()=>{visit(visits[0]!);search(true);}):search(true);
  node("list-close").onclick=()=>list.close();
  document.addEventListener("keydown",e=>{
    if(!opened || document.querySelector("dialog[open]") || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const key=e.key.toLowerCase();
    if(key==="c") node("firms").click();
    if(key==="m") search(false);
    if(key===" " && !globe.active && e.target===canvas){e.preventDefault();toggle();}
  });
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();exit();});
  function activate(on:boolean) {
    document.title=on?"Earth · Vapor World":title;
    if(list.open) list.close();
    opened=on;
    controls.active=on && !globe.active;
    document.body.classList.toggle("globe",on && globe.active);
    if(!on){
      trip++;loading=false;message("");earth.stop();world?.stop();weather.feed.stop();globe.suspend();
      for(const id of ["weather-menu","source-menu"])node<HTMLDialogElement>(id).close();
    }
    document.body.classList.toggle("regional",on);
    node("region").hidden=!on;
    if(on) canvas.focus({preventScroll:true});
  }
  const retryMap=()=>{world?.retry();message("");};
  function info() {
    const {x,z,range,cruising,orbiting}=controls;
    label("photo-credit",earth.imagery.credit);
    node("photo-credit").hidden=!earth.imagery.credit;
    if(world) {
      const p=position();
      if(Math.hypot(x-nameX,z-nameZ)>1400){
        lastName=book.nearby(p)?.name??coordinates(p);
        nameX=x;nameZ=z;
      }
      label("locality",lastName);
      if(!loading&&(!again||again===retryMap)){
        if(world.incomplete) message("Partial map · Retry",retryMap);
        else message(world.pending?"Loading map…":"");
      }
    }else{
      const area=district(x,z)?.name??town(x,z)?.name??"Bay Area";
      label("locality",range>6500?"San Francisco Bay":area.split("/")[0]!);
    }
    label("road-label",range<900?roads.nearest(x,z,70)?.name??"":"");
    node("glide").setAttribute("aria-pressed",String(cruising));
    node("circle").setAttribute("aria-pressed",String(orbiting));
    label("region-pause",playing()?"Pause":"Play");
    const units=2*range*Math.tan(camera.fov*Math.PI/360)/height;
    const order=10**Math.floor(Math.log10(units*90));
    const distance=(units*90>=order*5?5:units*90>=order*2?2:1)*order;
    label("metres",nice(distance));
    node("metres").style.width=distance/units+"px";
    node<HTMLButtonElement>("glide").disabled=!!world && (range>4200 || !world.roads.nearest(x,z,450));
  }
  function frame(dt:number) {
    if(width!==innerWidth || height!==innerHeight) {
      width=innerWidth;height=innerHeight;
      renderer.setPixelRatio(Math.min(1.65,devicePixelRatio||1));
      renderer.setSize(width,height,false);
      camera.aspect=width/height;
    }
    if(globe.active){
      label("position",coordinates(globe.focus));
      globe.draw(renderer);
      label("photo-credit",globe.sourced?"NASA GIBS":"");
      node("photo-credit").hidden=!globe.sourced;
      return;
    }
    // The street-level view needs room for a full entrance in portrait.
    const narrow=Math.max(47,Math.atan(.52/camera.aspect)*360/Math.PI);
    camera.fov=T.MathUtils.lerp(narrow,47,T.MathUtils.smoothstep(controls.range,28,108));
    controls.update(dt);
    const {x,y,z,range}=controls;
    const p=position();
    if(!loading && !again && range>=218000){controls.range=130000;void showGlobe();}
    if(!loading && !again && ((world && Math.hypot(x,z)>62000)||(!world&&(x< -78000||x>110000||z< -102000||z>118000)))){
      const {yaw,pitch}=controls;
      void travel(p,range).then(()=>Object.assign(controls,{yaw,pitch}));
      return;
    }
    if(world){
      world.update(x,z,range);
      if(revision!==world.revision){
        revision=world.revision;
        earth.reset();city.refresh();traffic.reset();
      }
      const kind=ecology(p.lon,p.lat);
      earth.climate.value.set(kind==="arid"?1:kind==="tropical"?-.88:kind==="boreal"?-.32:0,
        kind==="polar"?-350:5400-54*Math.abs(p.lat),1);
    }
    if(!document.hidden)weather.update(p,camera,range,playing()?dt:0);
    const conditions=weather.current;
    const fog=conditions?.fogAmount??0;
    const night=lighting(p,weather.time,conditions?.cloudCover??.2,direction,sun,ambient,horizon);
    const step=playing()&&!document.hidden?dt:0;
    elapsed+=step;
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
    sun.castShadow=range<2500 && direction.y>.02;
    (scene.fog as T.FogExp2).color.copy(horizon);
    (scene.fog as T.FogExp2).density=(1+fog*5)/Math.max(2200,range*2.15);
    earth.update(x,z,range,direction,night,elapsed);
    city.update(x,z,range);
    updateRoofMap(city,x,z,range,night);
    traffic.update(x,z,range,elapsed,night);
    if(frameCount++%4===0) info();
    flight.update(x,z,range,elapsed,city,conditions,night);
    renderer.render(scene,camera);
  }
  if(start)await travel(start);
  else if(bayFirst)visit(tour??visits[0]!);
  else{
    loadBook();
    const selected=highlights.find(p=>fold(p.name).replaceAll(" ","-")===params.get("city"));
    if(selected)await travel(selected,selected.range,selected.name);
    else await showGlobe();
  }
  activate(false);
  return {activate,frame,renderer,weather,globe,get controls(){return controls;},get earth(){return earth;},get city(){return city;},get active(){return opened;},
    get overviewReady(){return world?world.chartReady:earth.overviewReady;}};
}
