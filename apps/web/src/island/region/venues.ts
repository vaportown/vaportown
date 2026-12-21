// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type {Hours} from "./local-time";
import {groundDistanceSquared,type Building,type Use} from "./buildings";
import {frontage} from "./architecture";
import type {Blocks} from "./mesh";
import type {Road} from "./roads";

// Categories from https://openmaptiles.org/schema/#poi. A place identifies
// a local activity, not the use of all floors or a unit's opening hours.
export type Venue={inside?:boolean;feature?:number;rank?:number;hours?:Hours;x:number;z:number;name:string;use:Use|"landmark"|"park";kind:string};
export function useOf(kind:string,sub:string):Venue["use"]|undefined{
  switch(sub || kind){
    case "cafe":case "restaurant":case "fast_food":case "bakery":case "pub":case "bar":case "ice_cream":return "cafe";
    case "bus_stop":case "subway_entrance":case "train_station":case "bus_station":case "subway":case "station":case "tram_stop":case "ferry_terminal":return "transit";
    case "church":case "mosque":case "temple":case "synagogue":case "place_of_worship":return "worship";
    case "museum": case "gallery":return "museum";
    case "cinema":case "theatre":case "arts_centre":return "theatre";
    case "school":case "college":case "university":return "school";
    case "townhall":case "library":case "post_office":case "courthouse":case "community_centre":return "public";
    case "monument":case "memorial":case "lighthouse":case "castle":case "viewpoint":case "fort":case "tower":return "landmark";
    case "hotel":case "hostel":case "motel":return "hotel";
    case "park":case "garden":case "playground":case "dog_park":return "park";
    case "doctors":case "dentist":case "clinic":case "veterinary":return "clinic";
    case "bank":case "hairdresser":case "laundry":case "dry_cleaning":case "alcohol":return "shop";
  }
  if(kind==="hospital"||kind==="pharmacy")return "clinic";
  if(kind==="shop"||kind==="grocery"||kind==="clothing_store")return "shop";
  if(kind==="attraction"||kind==="historic"||kind==="stadium")return "landmark";
  if(kind==="place_of_worship")return "worship";
}

export function mapColor(raw:unknown){
  if(typeof raw!=="string")return;
  const h=raw.trim().toLowerCase();
  if(/^#[\da-f]{6}$/.test(h))return parseInt(h.slice(1),16);
  if(/^#[\da-f]{3}$/.test(h))return parseInt([...h.slice(1)].map(c=>c+c).join(""),16);
  return Object.hasOwn(named,h)?named[h]:undefined;
}
// Approximate albedo for named architectural finishes. Literal hex
// values pass through untouched. Keep unknown colours unset.
const named:Record<string,number>={red:0xb65846,white:0xeeeae2,black:0x25282c,brown:0x80543a,
    gray:0x888888,grey:0x888888,yellow:0xeaca89,beige:0xdecba9,green:0x5b8165,blue:0x607eb4,
  lightgray:0xd3d3d3,lightgrey:0xd3d3d3,darkgray:0x606060,darkgrey:0x606060,
  slate:0x606c78,cream:0xfff3cf,rust:0xb7502c,sandstone:0xcda97c,silver:0xc0c0c0,
  seagreen:0x2e8b57,tan:0xd2b48c,teal:0x208080,maroon:0x802627,lightyellow:0xfff9c5,
  bronze:0xb47b43,sand:0xe3cc99,salmon:0xe38b79,brick:0xad4e3d,orange:0xe8943d,
  purple:0x784d86,aqua:0x55cacf,darkblue:0x274873};

// Use a local bin index so a dense shopping district doesn't require a
// quadratic comparison. Match to the occupied polygon, never to a courtyard.
export function entrances(homes:Building[],venues:Venue[]){
  const assigned=new Map<number,Venue>();
  const bins=new Map<number,Building[]>();
  const cell=(n:number)=>Math.floor(n/24);
  for(const h of homes){
    const w=cell(h.maxX)-cell(h.minX)+1,d=cell(h.maxZ)-cell(h.minZ)+1;
    if(w*d>196)continue;
    for(let i=cell(h.minX);i<=cell(h.maxX);i++)for(let j=cell(h.minZ);j<=cell(h.maxZ);j++){
      const k=i*32768+j,list=bins.get(k);
      if(list)list.push(h);else bins.set(k,[h]);
    }
  }
  for(const v of venues){
    if(v.use==="landmark"||v.use==="park"||v.inside||v.kind==="bus stop"||v.kind==="subway entrance")continue;
    const list=bins.get(cell(v.x)*32768+cell(v.z));
    if(!list)continue;
    for(const h of list){
      if(v.x<h.minX || v.x>h.maxX || v.z<h.minZ || v.z>h.maxZ || groundDistanceSquared(h,v.x,v.z,.01)>0)continue;
      // Prefer an identified tenant with mapped hours. A high floor or
      // an interior unit must never light a street-level storefront.
      const prev=assigned.get(h.id);
      const score=(a:Venue)=>(a.hours?4:0)+(a.name?2:0)+1/(1+(a.rank??1000));
      if(!prev || score(v)>score(prev))assigned.set(h.id,v);
      break;
    }
  }
  return assigned;
}

const awning={cafe:0x994635,shop:0x225249,hotel:0x433c53,public:0x745739,transit:0x184875,
  clinic:0x348b77,worship:0x9c7e45,museum:0x33444e,theatre:0x8b293b,school:0xc68a35};
export function entrance(b:Blocks,h:Building,y:number,road:Road|undefined){
  if(!h.use || !road || h.height<3.6)return;
  const {x,z,u,v,width}=frontage(h,road);
  if(width<3.2||b.occupied(h.id,x+v,z-u)||groundDistanceSquared(h,x-v*.15,z+u*.15,.01)>0)return;
  const w=Math.min(width*.84,h.use==="shop"?5.2:h.use==="cafe"?4.3:7.6);
  const box=(a:number,k:number,p:number,l:number,m:number,n:number,ink:number)=>
    b.box(x+u*a+v*p,y+k,z+v*a-u*p,l,m,n,ink,u,v);
  const tone=awning[h.use],cream=0xf9e6c5;
  if(h.use==="cafe"){
    for(let i=0;i<11;i++){
      const center=(i-5)*w/11,c=i%2?cream:tone;
      box(center,2.94,.6,w/11,.08,1.29,c);
      box(center,2.68,1.22,w/11,.27,.06,c);
    }
  }else{
    const marquee=h.use==="theatre"||h.use==="hotel";
    box(0,2.88,.61,w,.23,1.3,tone);
    box(0,2.83,1.22,w,.06,.08,cream);
    if(marquee)for(let i=-6;i<=6;i++)box(i*w/14,2.91,1.275,.092,.092,.07,0xffdf84);
    if(h.use==="clinic"){
      box(w*.33,3.38,.36,.54,.19,.25,tone);
      box(w*.33,3.2,.36,.19,.54,.25,tone);
    }
  }
}
