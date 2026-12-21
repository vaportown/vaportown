// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Building, Use } from "./buildings";
import type { Style } from "./districts";

const rooms=["residential","office","hotel","civic"] as const;
type Room=typeof rooms[number];
const uses:Use[]=["cafe","shop","public","hotel","transit","worship","museum","clinic","school","theatre"];
const unit=(x:number)=>Math.min(1,Math.max(0,x));
const ease=(t:number)=>t*t*(3-2*t);

// Local activity estimates. A night shift belongs to the preceding day.
// All curves reach their common minimum before 04:00, including weekends.
function span(h:number,start:number,end:number,r=.48) {
  return ease(unit(.5+(h-start)/(2*r)))*ease(unit(.5+(end-h)/(2*r)));
}
function weekend(hour:number,day:number) {
  const current=(day+(hour<4?6:7))%7;
  return current===0 || current===6;
}

// Untagged hours are estimates, never claims about a specific establishment.
// Sunday is zero. The incoming hour is local and includes fractional minutes.
export function venueLight(use:Use,hour:number,weekday:number) {
  if(!Number.isFinite(hour)||!Number.isFinite(weekday))return 0;
  const h=hour<4?hour+24:hour, rest=weekend(hour,weekday);
  switch(use) {
    case "cafe":return span(h,rest?7.5:6.5,rest?20.5:18.75);
    case "shop":return span(h,rest?10:9,rest?19:20);
    case "public":return span(h,8.25,18.25)*(rest?.13:1);
    case "hotel":return .48+.52*span(h,6.5,23.75);
    case "transit":return .18+.82*span(h,5,25.5);
    case "worship":return span(h,7.75,17.75)*(rest?1:.48);
    case "museum":return span(h,9.5,17.75);
    case "clinic":return .12+.88*span(h,7,rest?16:19);
    case "school":return span(h,7,17.25)*(rest?.04:1);
    case "theatre":return span(h,rest?11:15,24.25);
  }
}

// Estimated fraction of occupied rooms by early, regular and late shift.
// Keep a sparse night crew and light the hotel lobby separately from suites.
export function roomActivity(type:Room,hour:number,weekday:number,shift:-1|0|1) {
  const h=hour<4?hour+24:hour, rest=weekend(hour,weekday);
  const late=shift===1;
  switch(type) {
    case "residential":{
      const offset=shift*.97+(rest?.8:0);
      return .017+.36*span(h,6.15+offset,8.7+offset,.82)+
        .61*span(h,17.7+shift,22.85+shift*1.68+(rest?.55:0),1.32);
    }
    case "office":return .026+(rest?.1:.79)*span(h,8.3+shift*1.3,late?21.3:18.25+shift,1.12)+
      (late?.12:0)*span(h,16.75,25.15,1.18);
    case "hotel":return .042+.34*span(h,7+shift,10.3+shift,.94)+
      .61*span(h,18.7+shift*1.45,23.45+shift*1.77,1.22);
    case "civic":return .023+(rest?.13:.73)*span(h,7.9+shift,17.35+shift*1.45,.82)+
      (late?.15:0)*span(h,17,21.5,.91);
  }
}

// The first two bits choose an upper-floor profile. The next four identify
// a ground-floor tenant. A zero high byte requests the local time estimate,
// leaving all values from closed to open available to a mapped schedule.
export function roomCode(b:Pick<Building,"height"|"occupancy"|"use"|"openLight">,style:Style,grounded:boolean) {
  const use=b.use;
  const kind:Room=b.occupancy??(use==="hotel"?"hotel":
    use && use!=="cafe" && use!=="shop" && (style!=="highrise" || b.height<36)?"civic":
    style==="highrise" || style==="loft"?"office":"residential");
  const tag=grounded && use?uses.indexOf(use)+1:0;
  const open=b.openLight;
  const level=tag && open!==undefined && Number.isFinite(open)?1+Math.round(unit(open)*254):0;
  return rooms.indexOf(kind)+tag*4+level*64;
}

const shifts=new Float32Array(rooms.length*3);
const lobbies=new Float32Array(uses.length+1);
lobbies[0]=-1;
export const roomUniforms={roomShifts:{value:shifts},venueLights:{value:lobbies}};
let tick=-1;
export function updateRoomLights(hour:number,weekday:number) {
  if(!Number.isFinite(hour)||!Number.isFinite(weekday)||hour<0||hour>=24||
     !Number.isInteger(weekday)||weekday<0||weekday>6)return;
  const second=Math.floor(hour*3600), key=weekday*86400+second;
  if(key===tick)return;
  tick=key;
  for(let i=0;i<rooms.length;i++){
    for(const shift of [-1,0,1] as const)shifts[i*3+shift+1]=roomActivity(rooms[i]!,second/3600,weekday,shift);
  }
  for(let i=0;i<uses.length;i++)lobbies[i+1]=venueLight(uses[i]!,second/3600,weekday);
}
updateRoomLights(20,1);

export const roomVertex=`
  attribute float roomCode;
  uniform vec3 roomShifts[${rooms.length}];
  uniform float venueLights[${lobbies.length}];
  vec4 lightingSchedule(float code) {
    int tag=int(mod(floor(code*.25),16.));
    float overrideLevel=floor(code/64.);
    float ground=overrideLevel>0. ? (overrideLevel-1.)/254. : venueLights[tag];
    return vec4(roomShifts[int(mod(code,4.))],ground);
  }
`;
