// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// NOAA CO-OPS harmonic reference stations, type R. Rebuild with
// scripts/island/region/tides.mjs from the JSON inventory:
// https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions
// https://api.tidesandcurrents.noaa.gov/api/prod/
import stations from "./tide-stations.json";
import {wrap,type Position} from "./places";

export type Gauge={id:string;name:string;lat:number;lon:number;km:number};
const day=86400000, step=360000, deg=Math.PI/180;
export function closestGauge(p:Position,previous?:Gauge){
  let best:Gauge|undefined;
  const scale=Math.cos(p.lat*deg);
  for(const [id,name,lat,lon] of stations as [string,string,number,number][]){
    if(Math.abs(lat-p.lat)>.185)continue;
    const km=111.2*Math.hypot(lat-p.lat,wrap(lon-p.lon)*scale);
    if(km<=20 && (!best || km<best.km))best={id,name,lat,lon,km};
  }
  if(previous && best && best.id!==previous.id){
    const km=111.2*Math.hypot(previous.lat-p.lat,wrap(previous.lon-p.lon)*scale);
    if(km<=20 && km-best.km<.35)return {...previous,km};
  }
  return best;
}

const stamp=(ms:number)=>new Date(ms).toISOString().slice(0,16).replace("T"," ");
const date=(ms:number)=>stamp(ms).slice(0,10).replaceAll("-","");
export function tideURL(id:string,start:number){
  if(!/^\d{7}$/.test(id))throw Error("Invalid station");
  const query=new URLSearchParams({product:"predictions",application:"VaporWorld",begin_date:date(start),
    end_date:date(start+3*day),datum:"MSL",station:id,time_zone:"gmt",units:"metric",interval:"6",format:"json"});
  return "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?"+query;
}
type Series={start:number;levels:Float32Array};
export function parseTides(raw:unknown,start:number):Series|undefined{
  const rows=(raw as {predictions?:unknown})?.predictions;
  if(!Array.isArray(rows)||rows.length!==960 || !Number.isFinite(start) || Math.abs(start)>8e15)return;
  const levels=new Float32Array(rows.length);
  for(let i=0;i<rows.length;i++){
    const row=rows[i];
    if(row?.t!==stamp(start+i*step) || typeof row.v!=="string" || !/^-?\d{1,2}(?:\.\d{1,5})?$/.test(row.v) || Math.abs(+row.v)>18)return;
    levels[i]=+row.v;
  }
  return {levels,start};
}
export function prediction(s:Series,at:number){
  const p=(at-s.start)/step, i=Math.floor(p),a=s.levels[i],b=s.levels[i+1];
  if(a===undefined||b===undefined)return;
  // No overshoot at high or low water. Find the next turning point by
  // following the six-minute samples, including rounded plateaus.
  const meters=a+(b-a)*(p-i);
  let j=i+1;
  while(j<s.levels.length && s.levels[j]===a) j++;
  if(j===s.levels.length)return {meters};
  const rising=s.levels[j]!>a;
  while(j+1<s.levels.length && (rising?s.levels[j+1]!>=s.levels[j]!:s.levels[j+1]!<=s.levels[j]!))j++;
  return {meters,rising,turn:j+1<s.levels.length?s.start+j*step:undefined,peak:s.levels[j]};
}
async function fetchTides(id:string,start:number,signal:AbortSignal){
  const reply=await fetch(tideURL(id,start),{credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal});
  if(!reply.ok||!reply.body) return;
  const reader=reply.body.getReader(),decoder=new TextDecoder();
  let json="";
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if(json.length+value.length>80000){await reader.cancel();return;}
    json+=decoder.decode(value,{stream:true});
  }
  return parseTides(JSON.parse(json+decoder.decode()),start);
}
const meters=(n:number)=>(n>0?"+":"")+n.toFixed(2)+" m";
export class Tides {
  private station:Gauge|undefined;
  private series:Series|undefined;
  private pending:AbortController|undefined;
  private next=0;
  private due=0;
  private start=-1;
  private last=-1;
  private target=0;
  level=0;
  private text="";
  get description(){return this.text;}
  stop(){
    this.pending?.abort();this.pending=undefined;
    this.station=undefined;this.series=undefined;
    this.next=this.target=this.level=this.due=0;
    this.text="";
  }
  update(p:Position,at:number,dt:number,now=Date.now()){
    if(now>=this.next || Math.abs(at-this.last)>60000){
      this.next=now+650;
      this.last=at;
      const g=closestGauge(p,this.station), start=Math.floor(now/day)*day;
      if(g?.id!==this.station?.id||this.start!==start){
        this.pending?.abort();this.pending=undefined;this.series=undefined;
        this.start=start;this.due=now+260;
      }
      this.station=g;
    }
    const g=this.station;
    if(g && now>=this.due && !this.series && !this.pending){
      const c=this.pending=new AbortController();
      const timer=setTimeout(()=>c.abort(),9500);
      void fetchTides(g.id,this.start,c.signal).then(series=>{
        if(!c.signal.aborted&&this.pending===c)this.series=series;
      }).catch(()=>{}).finally(()=>{
        clearTimeout(timer);
        if(this.pending===c){this.pending=undefined;this.due=Date.now()+120000;}
      });
    }
    const v=this.series && prediction(this.series,at);
    this.target=v?.meters??0;
    this.level+=(this.target-this.level)*(1-Math.exp(-Math.min(.1,dt)*5));
    this.text=!g?"":!v?(this.pending || this.due-now<=300?"Loading tide prediction…":"Tide prediction unavailable"):
      "Predicted tide "+meters(v.meters)+" relative to local mean sea level"+
      (v.turn?" · Next "+(v.rising?"high ":"low ")+meters(v.peak!)+" at "+stamp(v.turn).slice(11)+" UTC":"")+
      " · NOAA "+g.name+" ("+g.km.toFixed(1)+" km)";
    return this.level;
  }
}
