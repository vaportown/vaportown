// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { frontage } from "./architecture";
import { type Venue } from "./venues";
import { localTemperatureAt } from "@vaportown/seascape/local-weather";
import { Waterfront } from "./beaches";
import { Footfall } from "./footfall";
import { surveyCounts,surveySource } from "./counts";
import { Lighthouses } from "./lighthouses";
import { updateRoomLights,venueLight } from "./room-lights";
import { localClock,openAt } from "./local-time";
import { Tides } from "./tides";
import { uvOffset } from "./imagery";
import { Buildings,extendSurvey } from "./buildings";
import { Terrain } from "./terrain";
import { Roads } from "./roads";
import { Controls } from "./controls";
import { City } from "./blocks";
import { Earth } from "./earth";
import { updateStreetLamps } from "./street-lamps";
import { updateRoofMap } from "./roof-map";
import { lighting } from "./daylight";
import { ActiveTravel } from "./active-travel";
import { Transit } from "./transit";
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
  {name:"San Mateo Bridge",...project(-122.233,37.591),range:1700,height:38,pitch:.34,yaw:.68},
  {name:"Dumbarton Bridge",...project(-122.111,37.517),range:1570,height:24,pitch:.31,yaw:-.7},
  {name:"Richmond San Rafael Bridge",...project(-122.43,37.934),range:2050,height:54,pitch:.39,yaw:.4},
  {name:"Carquinez Bridge",...project(-122.226,38.061),range:1300,height:48,pitch:.35,yaw:1.06},
  {name:"Benicia Martinez Bridge",...project(-122.122,38.039),range:1760,height:50,pitch:.32,yaw:.74},
  {name:"Mission Bay Dog Park",...project(-122.399161,37.770678),range:62,height:1,pitch:.58,yaw:.78},
  {name:"City Hall",...project(-122.419226,37.779277),range:205,height:34,pitch:.40,yaw:1.38},
  {name:"Ferry Building",...project(-122.393418,37.795552),range:246,height:24,pitch:.36,yaw:-.56},
  {name:"Salesforce Tower",...project(-122.39691,37.78978),range:556,height:154,pitch:.41,yaw:.87},
  {name:"Aquatic Park",x:-2051,z:-767,range:77,height:2,pitch:.57,yaw:2.72},
  {name:"Crissy Field East Beach",x:-5070,z:-640,range:95,height:2,pitch:.51,yaw:2.39},
  {name:"Ocean Beach",x:-9992,z:3240,range:134,height:2,pitch:.48,yaw:-.27},
  {name:"Coit Tower",...project(-122.40583,37.8024),range:203,height:24,pitch:.38,yaw:-.62},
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
  const selected=highlights.find(p=>fold(p.name).replaceAll(" ","-")===params.get("city"));
  const bayFirst=start?inBay(start):!!tour || !!(selected && inBay(selected)) ||
    (params.get("city")==="san-francisco" && params.get("map")!=="earth");
  const loadBay=()=>Promise.all([Terrain.load(),Buildings.load(),Roads.load()] as const);
  const initial=bayFirst?await loadBay():await loadRelief();
  const weather=new Weather();
  const tides=new Tides();
  const footfall=new Footfall();
  let local=localClock({lat:0,lon:0},weather.time),footRevision=-1;
  let demandTime=-1;
  const canvas=node<HTMLCanvasElement>("panorama");
  const renderer=new T.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,powerPreference:"high-performance"});
  const camera=new T.PerspectiveCamera(47,1,.2,20000);
  const scene=new T.Scene();
  const horizon=new T.Color(0xc0d7e1);
  scene.fog=new T.FogExp2(horizon,.0004);
  scene.background=horizon;
  const direction=new T.Vector3();
  const sky=new T.Mesh(new T.SphereGeometry(1,32,16),new T.ShaderMaterial({
    uniforms:{weather:weather.clouds,solar:{value:direction},veil:weather.veil,skyHorizon:{value:horizon}},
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
    const [terrain,survey,roads]=data instanceof WorldMap?[data,data.buildings,data.roads] as const:data;
    const detailMap=world??new WorldMap();
    if(terrain instanceof Terrain)terrain.survey=detailMap.survey;
    const earth=new Earth(terrain,world?undefined:roads,world,detailMap);
    const buildings=world?survey:extendSurvey(survey,detailMap.buildings,(x,z)=>!!district(x,z));
    const city=new City(terrain,buildings,roads,seed,world,{
      texture:earth.imagery.texture,anchor:earth.imagery.anchor,
      uv:(x,z)=>uvOffset(detailMap.position(x,z),detailMap.position(0,0)),
    },detailMap);
    const controls=new Controls(canvas,camera,terrain,roads,buildings,!!world);
    controls.active=false;
    controls.deck=(x,z)=>city.deck(x,z);
    controls.obstacle=b=>city.obstacle(b);
    const traffic=new Traffic(roads,terrain,buildings);
    traffic.mobility=detailMap.mobility;
    if(!world)traffic.directions=detailMap.roads;
    const trails=new ActiveTravel(roads,terrain,buildings);
    trails.paths=(x,z,r)=>detailMap.paths(x,z,r,local);
    const transit=world?undefined:new Transit(terrain);
    if(transit)transit.deck=(x,z)=>city.deck(x,z);
    traffic.parks=(x,z,radius)=>detailMap.parks(x,z,radius);
    traffic.hubs=(x,z,radius)=>detailMap.nearby(x,z,radius).map(v=>{
      const intensity=v.hours?Number(openAt(v.hours,local)):
        v.use==="landmark"||v.use==="park"?(local.hour>=6&&local.hour<=21?1:.12):
        venueLight(v.use,local.hour,local.weekday);
      return {...v,intensity};
    });
    trails.deck=traffic.deck=(r,x,z)=>city.deck(x,z,r);
    const ground=(x:number,z:number)=>Math.max(0,terrain.height(x,z));
    const group=new T.Group();
    const waterfront=new Waterfront(terrain,roads,buildings,world);
    const lights=new Lighthouses(terrain,buildings,detailMap);
    controls.fixtureFloor=(x,z,margin)=>{
      lights.prepare(controls.x,controls.z);
      return lights.clearance(x,z,margin);
    };
    group.add(earth,city,traffic,trails,waterfront,lights);
    if(transit)group.add(transit);
    if(!world) group.add(landmarks(ground,city.lights));
    return {lights,waterfront,world,ground,earth,city,traffic,trails,transit,controls,group,roads,detailMap};
  }
  let bay=Array.isArray(initial)?environment(initial):undefined;
  let relief=Array.isArray(initial)?undefined:initial;
  let abroad=relief?environment(new WorldMap(relief)):undefined;
  let layer=(bay??abroad)!;
  let {world,ground,earth,city,traffic,trails,transit,controls,group,roads,detailMap}=layer;
  scene.add(group);
  let revision=-1,trip=0,loading=false;
  let lastName="",nameX=Infinity,nameZ=Infinity;
  let destination:Position={lat:37.78993,lon:-122.3971};
  const book=new Gazetteer();
  const globe=new Globe(canvas,p=>void travel(p));
  let globeReady:Promise<void>|undefined;
  let again:(()=>void)|undefined;
  const status=node<HTMLButtonElement>("map-status");
  status.onclick=()=>{if(again)again();else detailMap.retry();};
  const message=(text:string,retry?:()=>void)=>{
    again=retry;
    label("map-status",text);
    status.disabled=!retry;
    status.hidden=!text;
  };
  function switchTo(target:typeof layer){
    if(layer===target)return;
    controls.active=false;
    detailMap.stop();transit?.stop();tides.stop();footfall.stop();
    scene.remove(group);
    earth.stop();
    layer=target;
    ({world,ground,earth,city,traffic,trails,transit,controls,group,roads,detailMap}=layer);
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
    node("osm").hidden=on;
    node("photo-credit").hidden=true;
    if(on) {
      earth.stop();
      detailMap.stop();transit?.stop();tides.stop();footfall.stop();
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
      traffic.reset();trails.reset();
      tides.stop();footfall.stop();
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
    demandTime=-1;
    Object.assign(controls,{x,z,range,y,yaw,pitch,orbiting:false,cruising:false});
    if(list.open) list.close();
    canvas.focus({preventScroll:true});
  }
  function visit(place:typeof visits[number]){
    jump(place.x,place.z,place.range,ground(place.x,place.z)+place.height,place.yaw,place.pitch);
  }
  function home(){
    if(globe.active || !world) backToBay(()=>visit(visits[0]!));
    else void travel(destination);
  }
  canvas.addEventListener("home",home);
  node("globe").onclick=()=>{if(globe.active && !bay && !lastName) home();else void showGlobe();};
  const sources=node<HTMLDialogElement>("source-menu");
  function describeTerrain(){
    const {lon,lat}=position();
    const survey=globe.active?"":detailMap.surveyCredit(lon,lat);
    label("terrain-source",globe.active?"Terrain · NOAA global relief":
      survey?"Ground survey at center · "+survey:world?"Terrain · Global relief and available elevation tiles":"Terrain · Bay Area elevation grid");
  }
  node("credits").onclick=()=>{describeTerrain();sources.showModal();};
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
  function row(title:string,sub:string,go:()=>void) {
    const button=document.createElement("button");
    const text=document.createElement("span"),caption=document.createElement("small");
    text.append(title);
    caption.textContent=sub;
    text.append(caption);
    button.append(text);
    button.onclick=go;
    rows.push(button);
    dest.append(button);
  }
  function visitPlace(v:Venue){
    const home=city.buildings.nearest(v.x,v.z,0)??detailMap.buildings.nearest(v.x,v.z,0);
    if(home && v.use!=="park" && v.use!=="landmark" && !v.inside){
      const road=roads.nearest(home.x,home.z,47);
      if(road){
        const face=frontage(home,road);
        const range=Math.min(38,Math.max(15,road.width+8));
        jump(face.x,face.z,range,ground(home.x,home.z)+3,Math.atan2(face.v,-face.u),.35);
        return;
      }
    }
    const range=v.feature?Math.max(150,Math.min(710,v.feature)):86;
    jump(v.x,v.z,range,ground(v.x,v.z)+6);
  }
  function results(){
    rows.length=0;
    dest.replaceChildren();
    const q=fold(find.value);
    const match=(title:string,sub:string)=>fold(title+" "+sub).includes(q);
    const places=book.find(q);
    const locationRow=(p:Destination)=>row(p.name,p.area+" · "+coordinates(p),()=>void travel(p,p.range,p.name));
    const destinations=()=>{
      for(const p of visits)if(match(p.name,"Bay Area"))
        row(p.name,"Bay Area",()=>backToBay(()=>visit(p)));
      for(const p of places)if(highlights.includes(p))locationRow(p);
    };
    // Keep typed city searches predictable. On opening the atlas surface
    // destinations that are within walking distance of the camera first.
    if(q)destinations();
    if(!globe.active){
      const {x,z}=controls;
      const distance=(p:{x:number;z:number})=>Math.hypot(p.x-x,p.z-z);
      const nearby=detailMap.nearby(x,z,900,true).filter(v=>v.name && match(v.name,v.kind+" "+v.use));
      nearby.sort((a,b)=>distance(a)-distance(b)||a.name.localeCompare(b.name));
      for(const v of nearby.slice(0,q?12:4)){
        const sub=v.kind+" · "+Math.round(distance(v))+" m away"+
          (v.hours?(openAt(v.hours,local)?" · Within mapped hours":" · Outside mapped hours"):"");
        row(v.name,sub,()=>visitPlace(v));
      }
    }
    if(!q)destinations();
    for(const p of [...districts,...towns].sort((a,b)=>a.name.localeCompare(b.name))) {
      const sub="inside" in p?"San Francisco":"Bay Area";
      if(match(p.name,sub)) row(p.name,sub,()=>backToBay(()=>jump(p.x,p.z,p.style==="highrise"?480:205)));
    }
    for(const p of places) if(!highlights.includes(p)) locationRow(p);
    node("list-empty").hidden=rows.length>0;
    dest.scrollTop=0;
  }
  function loadBook(){
    if(book.entries.length)return;
    label("index-state","Loading city names…");
    void book.load().then(()=>{
      node("index-state").hidden=true;
      if(list.open&&find.value)results();
    }).catch(()=>label("index-state","City list unavailable. Enter coordinates or reopen the atlas to retry."));
  }
  function search() {
    if(list.open)return;
    find.value="";
    label("list-title","World atlas");
    find.placeholder=globe.active?"City, landmark, or coordinates":"City, landmark, nearby place, or coordinates";
    node("index-state").hidden=!!book.entries.length;
    loadBook();
    results();
    list.showModal();
    if(!matchMedia("(pointer:coarse)").matches) find.focus();
  }
  find.oninput=results;
  find.onkeydown=e=>{if(e.key==="Enter") rows[0]?.click();};
  node("places").onclick=search;
  node("list-close").onclick=()=>list.close();
  document.addEventListener("keydown",e=>{
    if(!opened || document.querySelector("dialog[open]") || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const key=e.key.toLowerCase();
    if(key==="m") search();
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
      trip++;loading=false;message("");earth.stop();detailMap.stop();transit?.stop();tides.stop();footfall.stop();weather.feed.stop();globe.suspend();
      for(const id of ["weather-menu","source-menu"])node<HTMLDialogElement>(id).close();
    }
    document.body.classList.toggle("regional",on);
    node("region").hidden=!on;
    if(on) canvas.focus({preventScroll:true});
  }
  const retryMap=()=>{detailMap.retry();message("");};
  function info() {
    if(sources.open)describeTerrain();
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
    }else{
      const area=district(x,z)?.name??town(x,z)?.name??"Bay Area";
      label("locality",range>6500?"San Francisco Bay":area.split("/")[0]!);
    }
    if(!loading&&(!again||again===retryMap)){
      if(detailMap.incomplete) message("Partial map · Retry",retryMap);
      else message(world&&detailMap.pending?"Loading map…":"");
    }
    const near=range<1300&&traffic.counters.some(q=>(x-q.x)**2+(z-q.z)**2<365**2);
    const source=footfall.counts.length?(near?footfall.description:""):
      footfall.description || (near?surveySource(position()):"");
    label("activity-status",source || "Pedestrian activity estimated from nearby places and local time");
    label("transit-status",transit?.description??"");
    node("transit-status").hidden=!transit?.description;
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
    const canTravel=!loading&&(!again||again===retryMap);
    if(canTravel && range>=218000){controls.range=130000;void showGlobe();}
    else if(canTravel && ((world && Math.hypot(x,z)>62000)||(!world&&(x< -78000||x>110000||z< -102000||z>118000)))){
      const {yaw,pitch}=controls;
      void travel(p,range).then(()=>Object.assign(controls,{yaw,pitch}));
      return;
    }
    detailMap.update(x,z,range);
    if(revision!==detailMap.revision){
      revision=detailMap.revision;
      earth.reset();
      city.refresh();traffic.invalidate();trails.invalidate();
      if(list.open)results();
    }
    if(world){
      const kind=ecology(p.lon,p.lat);
      earth.climate.value.set(kind==="arid"?1:kind==="tropical"?-.88:kind==="boreal"?-.32:0,
        kind==="polar"?-350:5400-54*Math.abs(p.lat),1);
    }
    if(!document.hidden)weather.update(p,camera,range,playing()?dt:0);
    local=localClock(p,weather.time);
    updateRoomLights(local.hour,local.weekday);
    city.setTime(local);
    if(range<1300)footfall.update(p,weather.time);
    else if(footfall.description)footfall.stop();
    const slot=local.weekday*1440+Math.floor(local.hour*60);
    if(footRevision!==footfall.revision||slot!==demandTime||(range<1300&&traffic.moved(x,z))){
      const obs=footfall.counts.length?footfall.counts:surveyCounts(p,local.hour,local.weekday);
      traffic.counters=obs.map(o=>({...detailMap.projection(o.lon,o.lat),rate:o.perMinute}))
        .filter(q=>(x-q.x)**2+(z-q.z)**2<600**2);
      if(footRevision!==footfall.revision||Math.abs(slot-demandTime)>5)traffic.demandChanged();
      if(Math.floor(slot/60)!==Math.floor(demandTime/60))trails.invalidate();
      label("clock-status",local.time+" · "+local.zone.replaceAll("_"," "));
      footRevision=footfall.revision;demandTime=slot;
    }
    const conditions=weather.current;
    const fog=conditions?.fogAmount??0;
    const night=lighting(p,weather.time,conditions?.cloudCover??.2,direction,sun,ambient,horizon,conditions);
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
    const tide=tides.update(p,weather.time,dt);
    label("tide-status",tides.description);
    node("tide-status").hidden=!tides.description;
    earth.update(x,z,range,direction,night,elapsed,tide);
    city.update(x,z,range);
    layer.lights.update(x,z,range,night,elapsed,camera.position);
    layer.waterfront.update(x,z,range,elapsed,tide,night,conditions,localTemperatureAt(weather.feed.series,weather.time),revision,camera.position);
    updateRoofMap(city,x,z,range,night);
    city.lights.update(night,elapsed);
    updateStreetLamps(city.lights,x,z,night,range);
    traffic.people.setLocation(p);
    traffic.update(x,z,range,elapsed,night,city.terraces,conditions?.rainAmount??0);
    trails.update(x,z,range,elapsed,night,conditions?.rainAmount??0);
    transit?.update(x,z,range,weather.time,night,elapsed);
    if(frameCount++%4===0) info();
    flight.update(x,z,range,elapsed,city,conditions,night,tide);
    renderer.render(scene,camera);
  }
  if(start)await travel(start);
  else if(bayFirst && !selected)visit(tour??visits[0]!);
  else{
    loadBook();
    if(selected)await travel(selected,selected.range,selected.name);
    else await showGlobe();
  }
  activate(false);
  return {activate,frame,renderer,weather,globe,get trails(){return trails;},get transit(){return transit;},get traffic(){return traffic;},get waterfront(){return layer.waterfront;},get controls(){return controls;},get earth(){return earth;},get city(){return city;},get active(){return opened;},
    get overviewReady(){return world?world.chartReady:earth.overviewReady;}};
}
