// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type {Position} from "./places";

export type Project=(lon:number,lat:number)=>{x:number;z:number};
const regions=[
  ["SanFrancisco",-122.53,37.7,-122.35,37.82],
  ["NewYork",-74.03,40.67,-73.93,40.8],
  ["SanJuan",-66.14,18.39,-66.025,18.49],
  ["Shanghai",121.42,31.18,121.56,31.29],
  ["Melbourne",144.92,-37.85,145.01,-37.77],
] as const;
export type District=typeof regions[number][0];
export function districtAt(p:Position):District|undefined{
  return regions.find(([,w,s,e,n])=>p.lon>=w&&p.lon<=e&&p.lat>=s&&p.lat<=n)?.[0];
}

async function download(path:string,signal:AbortSignal){
  const response=await fetch(path,{signal});
  if(!response.ok||!response.body||signal.aborted)return;
  const reader=response.body.pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder=new TextDecoder();
  let json="",bytes=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    bytes+=value.length;
    if(signal.aborted||bytes>9000000){await reader.cancel();return;}
    json+=decoder.decode(value,{stream:true});
  }
  if(!signal.aborted)return JSON.parse(json+decoder.decode()) as unknown;
}

// Separate lifetimes let the map retry one layer without discarding the
// others. Keep the old request from writing into a new projection, even
// if a decompressor finishes after an abort.
export abstract class DistrictFile<Bundle extends unknown[][]> {
  private region:District|undefined;
  private controller:AbortController|undefined;
  failed=false;
  get pending(){return !!this.controller;}
  constructor(private prefix:string,private tables:number){}
  abstract index(data:Bundle,project:Project,name:District):void;
  protected abstract empty():void;
  protected install(data:Bundle,project:Project,name:District,_signal:AbortSignal):void|Promise<void>{
    this.index(data,project,name);
  }
  stop(){
    this.controller?.abort();
    if(this.controller)this.region=undefined;
    this.controller=undefined;
  }
  clear(){
    this.stop();
    this.region=undefined;
    this.failed=false;
    this.empty();
  }
  retry(){if(this.failed)this.clear();}
  update(p:Position,project:Project,change:()=>void){
    const name=districtAt(p);
    if(name===this.region)return;
    if(this.region){this.clear();change();}
    if(!name)return;
    this.region=name;
    const c=this.controller=new AbortController();
    const timer=setTimeout(()=>c.abort(),20000);
    let ok=false;
    void download("/world-data/"+this.prefix+"-"+name+".bin",c.signal).then(async data=>{
      if(c!==this.controller||c.signal.aborted||!Array.isArray(data)||data.length!==this.tables||
         !data.every(t=>Array.isArray(t)&&t.length<150000))return;
      await this.install(data as Bundle,project,name,c.signal);
      if(c!==this.controller || c.signal.aborted)return;
      ok=true;
      change();
    }).catch(()=>{}).finally(()=>{
      clearTimeout(timer);
      if(c!==this.controller)return;
      this.controller=undefined;
      this.failed=!ok;
      if(!ok)this.empty();
    });
  }
}
