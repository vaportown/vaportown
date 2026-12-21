// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Selected NOAA ENC Direct harbor LIGHTS records, WGS84. HEIGHT is the
// light's focal elevation in metres, not the height of the tower. SIGSEQ
// alternates light and dark seconds, starting at the first visible phase.
// https://encdirect.noaa.gov/arcgis/rest/services/encdirect/enc_harbour/MapServer/11
export interface Station {
  name:string; area:string; lon:number; lat:number; focal:number;
  sequence:number[]; sector?:[number,number]; red?:boolean;
  // Approximate architecture for the local terrain mesh.
  style:"octagon"|"square"|"house"|"iron"|"granite"|"round"; rise:number;
}
export const stations:Station[]=[
  // Snap the chart point (-122.422142, 37.826229) to the 26 m mapped
  // tower. Placing both independently draws two towers 14 m apart.
  {name:"Alcatraz Island Light",area:"San Francisco Bay",lon:-122.422296,lat:37.826256,focal:65.2,sequence:[.5,4.5],style:"octagon",rise:24},
  {name:"Yerba Buena Light",area:"San Francisco Bay",lon:-122.362248,lat:37.807283,focal:29,sequence:[3,1],style:"octagon",rise:7},
  {name:"Point Bonita Light",area:"Marin Headlands",lon:-122.529518,lat:37.815589,focal:37.8,sequence:[3,1],style:"house",rise:8},
  {name:"El Morro Light",area:"San Juan · Puerto Rico",lon:-66.123537,lat:18.471004,focal:51.5,sequence:[1.3,8.7,1.3,8.7,1.3,18.7],sector:[61,281],style:"square",rise:15},
  {name:"Coney Island Light",area:"Brooklyn · New York",lon:-74.011785,lat:40.576597,focal:22.9,sequence:[.5,4.5],red:true,style:"iron",rise:21},
  {name:"Boston Light",area:"Little Brewster Island",lon:-70.890074,lat:42.328015,focal:31.1,sequence:[1,9],style:"round",rise:25},
  {name:"Graves Light",area:"Boston Harbor",lon:-70.869130,lat:42.365115,focal:29.9,sequence:[.1,1.8,.1,10],style:"granite",rise:30},
  {name:"Portland Head Light",area:"Cape Elizabeth · Maine",lon:-70.207864,lat:43.623104,focal:30.8,sequence:[.4,3.6],style:"round",rise:23},
  {name:"Cape Elizabeth Light",area:"Cape Elizabeth · Maine",lon:-70.200058,lat:43.566072,focal:39.3,sequence:[.3,2.2,.3,2.2,.3,2.2,.3,7.2],style:"round",rise:19},
];

export function signal(station:Station,elapsed:number,bearing:number){
  if(!Number.isFinite(elapsed+bearing))return 0;
  if(station.sector){
    // Seaward observer looking toward the light, clockwise from true north.
    const [start,end]=station.sector;
    if(((bearing-start)%360+360)%360>(end-start+360)%360)return 0;
  }
  const intervals=station.sequence,period=intervals.reduce((a,b)=>a+b,0);
  let t=elapsed%period;
  if(t<0)t+=period;
  for(let i=0;i<intervals.length;i++){
    const duration=intervals[i]!;
    if(t<duration)return i%2?0:Math.min(1,(duration-t)/.04);
    t-=duration;
  }
  return 0;
}
