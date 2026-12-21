// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CatmullRomCurve3, Vector3 } from "three";
import { project } from "./coordinates";
import { marineSize } from "./marine-models";
import type { TerrainSource } from "./terrain";

export type VesselKind="cargo"|"ferry"|"sail";
export interface VesselPose {
  id:number; kind:VesselKind; x:number; y:number; z:number; yaw:number; speed:number; moored:boolean;
}

// Simplified circuits for the simulation. The charted portion of each
// ferry run follows NOAA Harbor.Ferry_Route_line. Terminal approaches,
// turnarounds, sailing courses, and timing are illustrative.
// https://encdirect.noaa.gov/arcgis/rest/services/encdirect/enc_harbour/MapServer/131
// https://www.sfbayferry.com/routes-schedules/oakland-alameda/
// https://www.goldengate.org/ferry/schedules-maps/
type Fix=[lon:number,lat:number,speed?:number,stop?:number];
const sausalito:Fix[]=[
  [-122.39025,37.79675,0,150],[-122.38957,37.79731,2.6],
  [-122.38259,37.80538],[-122.39285,37.82814],[-122.44515,37.85021],
  [-122.472,37.854,5],[-122.4764,37.8555,2.2],[-122.4772,37.8556,0,150],
  [-122.4771,37.85495,2],[-122.471,37.8527,5],
  [-122.4513,37.84639],[-122.39692,37.82062],[-122.38889,37.80555],
  [-122.39055,37.7979,3],[-122.3908,37.79718,1.5],
];
const oakland:Fix[]=[
  [-122.3899,37.79475,0,150],[-122.3894,37.7941,3],
  // Pass east of the westernmost suspension tower before turning for Oakland.
  [-122.3836,37.79101],[-122.3825,37.7909],[-122.3658,37.79303],[-122.34,37.7977,9],
  [-122.331,37.7979,7],[-122.320,37.79535,6],[-122.307,37.79272,5],
  [-122.298,37.79175,5],[-122.285,37.793,4],[-122.2794,37.79295,2],
  [-122.2789,37.79334,0,150],[-122.2795,37.7937,2],[-122.285,37.79366,4],
  [-122.298,37.79245,5],[-122.307,37.79326,5],[-122.320,37.79586,6],
  [-122.331,37.79841,7],[-122.34,37.79884,9],[-122.36617,37.79508],[-122.38134,37.79296],
  [-122.389,37.79535,3],
];

// Inbound south of Alcatraz and through the western suspension span.
// Return north of Harding Rock via the deep water lane. Check waypoints
// against the harbor chart, since Terrain has a synthetic -3 m water mask.
// https://www.law.cornell.edu/cfr/text/33/165.1181
// https://encdirect.noaa.gov/arcgis/rest/services/encdirect/enc_harbour/MapServer/227
const freight:Fix[]=[
  [-122.518,37.7999],[-122.492,37.8106],[-122.478,37.8177],[-122.464,37.8184],
  [-122.430,37.8176],[-122.406,37.8175],[-122.396,37.815],[-122.389,37.808],
  [-122.3828,37.7935],[-122.376,37.777],[-122.372,37.764,4],[-122.366,37.760,2.5],
  [-122.361,37.762,3.4],[-122.360,37.770,5],[-122.365,37.792],[-122.3723,37.803],
  [-122.382,37.815],[-122.396,37.833],[-122.415,37.842],[-122.441,37.8434],
  [-122.454,37.840],[-122.479,37.8212],[-122.498,37.815],[-122.518,37.8058],
  [-122.531,37.796,5],[-122.53,37.792,4],
];

// Sample centripetal curves once in metres. Integrate the passage time
// between fixes using the mean speed, adding a dwell at each landing.
// A shared period lets departures stay staggered across crossing routes.
function circuit(kind:VesselKind,period:number,cruise:number,phases:number[],fixes:Fix[]){
  const curve=new CatmullRomCurve3(fixes.map(([lon,lat])=>{
    const p=project(lon,lat);
    return new Vector3(p.x,0,p.z);
  }),true);
  const count=fixes.length*24;
  const stations:{point:Vector3;speed:number;arrive:number;depart:number}[]=[];
  let seconds=0;
  for(let i=0;i<=count;i++){
    const n=Math.floor(i/24),t=i%24/24;
    const a=fixes[n%fixes.length]!,b=fixes[(n+1)%fixes.length]!;
    const speed=(a[2]??cruise)*(1-t)+(b[2]??cruise)*t;
    const point=curve.getPoint(i/count);
    const last=stations[i-1];
    if(last)seconds+=2*point.distanceTo(last.point)/(speed+last.speed);
    const arrive=seconds;
    if(!t && i<count)seconds+=a[3]??0;
    stations.push({point,speed,arrive,depart:seconds});
  }
  const ratio=seconds/period;
  function position(elapsed:number){
    const at=elapsed%period*ratio;
    let lo=0,hi=count;
    while(hi-lo>1){
      const mid=(hi+lo)>>1;
      if(stations[mid]!.arrive<=at)lo=mid;else hi=mid;
    }
    const a=stations[lo]!,b=stations[hi]!;
    const t=Math.max(0,at-a.depart)/(b.arrive-a.depart);
    const speed=a.speed+(b.speed-a.speed)*t;
    const progress=(lo+t*(a.speed+speed)/(a.speed+b.speed))/count;
    const {x,z}=curve.getPoint(progress);
    const tangent=curve.getTangent(progress);
    // Only the scheduled time alongside counts as moored. A vessel making
    // little or no way on the crossing still shows its running lights.
    return {x,z,yaw:Math.atan2(tangent.x,tangent.z),speed:speed*ratio,moored:at<a.depart};
  }
  return {kind,phases,position};
}

const routes=[
  circuit("cargo",7200,6.5,[570,2110,4700],freight),
  circuit("ferry",3600,12,[20,1820],oakland),
  circuit("ferry",3600,10,[760],sausalito),
  circuit("sail",1800,3,[100,475,990,1490],[
    [-122.457,37.8121],[-122.447,37.8128],[-122.436,37.811],
    [-122.429,37.8106],[-122.432,37.8094],[-122.449,37.8098],
  ]),
  circuit("sail",1800,3,[140,890,1260],[
    [-122.469,37.858],[-122.458,37.855],[-122.454,37.858],
    [-122.465,37.862],[-122.471,37.863],
  ]),
  circuit("sail",1800,3,[20,450,1200],[
    [-122.333,37.831],[-122.32,37.836],[-122.31,37.835],
    [-122.308,37.832],[-122.319,37.83],
  ]),
  circuit("sail",1800,3,[200,900,1350],[
    [-122.38,37.779],[-122.38,37.765],[-122.377,37.760],[-122.376,37.768],
  ]),
];

export function bayTraffic(terrain:TerrainSource){
  return {
    update(x:number,z:number,range:number,seconds:number,tide:number):readonly VesselPose[]{
      const poses:VesselPose[]=[];
      if(range>20000 || range<=0 || seconds<0 || !Number.isFinite(x+z+range+seconds+tide))return poses;
      const distance=range*3+900;
      if(Math.abs(x)>distance+13000 || Math.abs(z)>distance+8400)return poses;
      let id=0;
      for(const {kind,phases,position} of routes)for(const phase of phases){
        id++;
        const p=position(seconds+phase);
        if((p.x-x)**2+(p.z-z)**2>distance**2)continue;
        const {length,beam}=marineSize[kind];
        const u=Math.sin(p.yaw),v=Math.cos(p.yaw);
        let wet=true;
        for(const end of [-.5,0,.5])for(const side of [-.5,.5]){
          const a=p.x+length*end*u+beam*side*v,b=p.z+length*end*v-beam*side*u;
          if(!(terrain.height(a,b)<Math.min(tide-.2,0)))wet=false;
        }
        if(wet)poses.push({...p,id,kind,y:tide});
      }
      return poses;
    },
  };
}
export type BayTraffic=ReturnType<typeof bayTraffic>;
