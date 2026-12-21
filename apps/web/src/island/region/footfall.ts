// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// City of Melbourne, Pedestrian Counting System. Adapted to 15-minute
// averages of outdoor footpath crossings. CC BY 4.0.
// https://data.melbourne.vic.gov.au/explore/dataset/pedestrian-counting-system-past-hour-counts-per-minute/
// https://data.melbourne.vic.gov.au/explore/dataset/pedestrian-counting-system-sensor-locations/
// https://creativecommons.org/licenses/by/4.0/
import type { Position } from "./places";

const minute=60000,period=15,lag=30*minute,limit=192;
const root="https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/pedestrian-counting-system-";
const readings=root+"past-hour-counts-per-minute",locations=root+"sensor-locations";
const central=(lon:number,lat:number)=>lon>=144.92 && lon<=144.995 && lat>=-37.835 && lat<=-37.785;
const integer=(n:unknown,lo:number,hi:number):n is number=>typeof n==="number" && Number.isInteger(n) && n>=lo && n<=hi;
type Count=Position & {perMinute:number};
type Sample={count:Count;until:number};
type Snapshot={end:number;samples:Sample[]};
type Request=(url:string,init:RequestInit)=>Promise<Response>;

function stamp(input:unknown){
  if(typeof input!=="string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00(?:Z|\+00:00)$/.test(input))return NaN;
  const time=Date.parse(input);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,19)===input.slice(0,19)?time:NaN;
}

// Drop ambiguous groups, including duplicate IDs in the location inventory.
function groups(data:unknown){
  const rows=new Map<number,Record<string,unknown>>();
  if(!Array.isArray(data) || data.length>=limit)return rows;
  const seen=new Set<number>();
  for(const r of data){
    const id=r?.location_id;
    if(!integer(id,1,1000000))continue;
    if(seen.has(id))rows.delete(id);
    else rows.set(id,r);
    seen.add(id);
  }
  return rows;
}

function combine(sites:unknown,data:unknown,end:number):Snapshot {
  const active=groups(sites),samples:Sample[]=[];
  for(const [id,row] of groups(data)){
    const site=active.get(id);
    if(site?.status!=="A" || site.location_type!=="Outdoor")continue;
    const {latitude:lat,longitude:lon}=site;
    if(typeof lat!=="number" || typeof lon!=="number" || !central(lon,lat))continue;
    const {passages,minutes,low,high}=row;
    const first=stamp(row.first),last=stamp(row.latest);
    // The city documents duplicate records for some counters and omits
    // zero-traffic minutes. Reject duplicates and divide by elapsed minutes.
    if(!integer(minutes,1,period) || minutes!==row.samples ||
       !(first>=end-period*minute && last<end && last-first>=(minutes-1)*minute) ||
       !integer(low,0,1000) || !integer(high,low,1000) ||
       !integer(passages,low*minutes,high*minutes))continue;
    samples.push({count:{lat,lon,perMinute:passages/period},until:last+minute+lag});
  }
  return {end,samples};
}

async function read(request:Request,url:string,signal:AbortSignal):Promise<unknown>{
  const reply=await request(url,{signal,credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
  if(!reply.ok || !reply.body)return;
  const reader=reply.body.getReader(),decoder=new TextDecoder();
  let bytes=0,json="";
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    bytes+=value.length;
    if(bytes>65536 || signal.aborted){await reader.cancel();return;}
    json+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(json+decoder.decode());
}

const cut=(t:number)=>"date'"+new Date(t).toISOString()+"'";
async function load(request:Request,at:number,signal:AbortSignal):Promise<Snapshot|undefined>{
  // The rolling dataset can contain older batches. Locate the last closed
  // minute first, then ask the server to aggregate only the chosen window.
  const latest=new URLSearchParams({select:"sensing_datetime",where:"sensing_datetime<"+cut(Math.floor(at/minute)*minute),
    order_by:"sensing_datetime desc",limit:"1"});
  const raw=await read(request,readings+"/records?"+latest,signal) as {results?:unknown}|undefined;
  const rows=raw?.results;
  if(!Array.isArray(rows) || rows.length!==1 || signal.aborted)return;
  const end=stamp(rows[0]?.sensing_datetime)+minute;
  if(!(end<=at && at-end<lag))return;
  const inventory=new URLSearchParams({select:"location_id,latitude,longitude,location_type,status",
    where:"location_type='Outdoor' and status='A'",order_by:"location_id",limit:String(limit)});
  const totals=new URLSearchParams({
    select:"location_id,sum(total_of_directions) as passages,count(*) as samples,count(distinct sensing_datetime) as minutes,"+
      "min(sensing_datetime) as first,max(sensing_datetime) as latest,min(total_of_directions) as low,max(total_of_directions) as high",
    where:"sensing_datetime>="+cut(end-period*minute)+" and sensing_datetime<"+cut(end),
    group_by:"location_id",limit:String(limit),
  });
  const [sites,data]=await Promise.all([
    read(request,locations+"/exports/json?"+inventory,signal),
    read(request,readings+"/exports/json?"+totals,signal),
  ]);
  return combine(sites,data,end);
}

export class Footfall {
  private pending:AbortController|undefined;
  private cache:Snapshot|undefined;
  private shown:Snapshot|undefined;
  private due=0;
  private expires=0;
  counts:Count[]=[];
  revision=0;
  description="";

  constructor(private readonly now:()=>number=Date.now,private readonly request:Request=fetch){}

  stop(){
    this.pending?.abort();
    this.pending=undefined;
    this.shown=undefined;
    if(this.counts.length){this.counts=[];this.revision++;}
    this.description="";
  }

  private display(at:number){
    const series=this.cache;
    if(series && series.end<=at && at<series.end+lag){
      if(this.shown===series && at<this.expires)return;
      const active=series.samples.filter(s=>at<s.until);
      if(active.length){
        this.shown=series;
        this.expires=Math.min(...active.map(s=>s.until));
        this.counts=active.map(s=>s.count);
        this.revision++;
        this.description="Simulated foot traffic · "+active.length+" City of Melbourne counters · 15 min ending "+
          new Date(series.end).toISOString().slice(11,16)+" UTC";
        return;
      }
    }
    this.shown=undefined;
    if(this.counts.length){this.counts=[];this.revision++;}
    this.description=this.pending?"Simulated foot traffic · Checking counters…":"Simulated foot traffic · No recent counts";
  }

  update(p:Position,at:number){
    if(!central(p.lon,p.lat)){
      if(this.description || this.pending)this.stop();
      return;
    }
    const now=this.now();
    // Weather refreshes its clock twice a second. Forecast hours, paused
    // visits and clock jumps must never inherit a future count.
    if(!(at<=now && now-at<5000)){
      if(this.pending || this.shown)this.stop();
      this.description="Simulated foot traffic · Outside live time";
      return;
    }
    if(this.pending || now<this.due){this.display(at);return;}
    // Keep the cooldown and a valid window across travel and slider changes.
    this.due=now+10*minute;
    const c=this.pending=new AbortController();
    const timer=setTimeout(()=>c.abort(),14000);
    this.display(at);
    return load(this.request,at,c.signal).then(series=>{
      if(!c.signal.aborted && this.pending===c && series?.samples.length &&
        (!this.cache || series.end>=this.cache.end))this.cache=series;
    }).catch(()=>c.abort()).finally(()=>{
      clearTimeout(timer);
      if(this.pending===c){
        this.pending=undefined;
        this.display(this.now());
      }
    });
  }
}
