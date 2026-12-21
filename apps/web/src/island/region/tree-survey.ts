// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// SF Public Works street tree inventory, DataSF tkzw-k3nq (PDDL).
// scripts/island/region/trees.mjs packs the coordinates in the Bay projection.
export const treeForms=["other","plane","box","fig","gum","magnolia","plum","olive","acacia",
  "ginkgo","cypress","pine","palm","date","bottlebrush","jacaranda","oak","pear","juniper"] as const;
export type TreeForm=typeof treeForms[number];
export const blockSize=224;
const cell=(v:number)=>Math.floor(v/blockSize);
const key=(i:number,j:number)=>i*256+j;
const limit=800_000;

// Group by the same half-open cells as City, even for negative coordinates.
// One 32-bit word per site. Lower 20 bits hold local quarter-metre x and z,
// five bits select a crown family, and seven bits record trunk size.
export class TreeSurvey {
  private cells=new Map<number,number>();
  private constructor(private view:DataView) {}
  static decode(bytes:Uint8Array){
    if(bytes.length<12 || bytes.length>limit || bytes.length%4)return;
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(v.getUint32(0)!==0x53465431 || v.getUint32(4,true)!==bytes.length)return;
    const index=new TreeSurvey(v);
    for(let p=8;p<bytes.length;){
      const i=v.getInt8(p),j=v.getInt8(p+1),n=v.getUint16(p+2,true);
      const id=key(i,j);
      if(i< -50 || i>24 || j< -25 || j>51 || !n || n>320 || p+4+n*4>bytes.length ||
        index.cells.has(id))return;
      index.cells.set(id,p);
      p+=4;
      let last=-1;
      for(let k=0;k<n;k++,p+=4){
        const site=v.getUint32(p,true);
        if((site&1023)>=4*blockSize || ((site>>>10)&1023)>=4*blockSize ||
          ((site>>>20)&31)>=treeForms.length || (site&0xfffff)<=last)return;
        last=site&0xfffff;
      }
    }
    return index;
  }
  static async load(){
    return TreeSurvey.from(await fetch("/world-data/street-trees-sf-v1.bin",{signal:AbortSignal.timeout(12000)}));
  }
  static async from(response:Response){
    if(!response.ok || !response.body)return;
    const reader=response.body.pipeThrough(new DecompressionStream("gzip")).getReader();
    const bytes=new Uint8Array(limit);
    let size=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)return TreeSurvey.decode(bytes.subarray(0,size));
      if(size+value.length>limit){await reader.cancel();return;}
      bytes.set(value,size);
      size+=value.length;
    }
  }
  visit(i:number,j:number,emit:(x:number,z:number,form:TreeForm,size:number)=>void){
    if(!Number.isInteger(i) || !Number.isInteger(j) || Math.abs(j)>127)return;
    const p=this.cells.get(key(i,j));
    if(!p)return;
    const n=this.view.getUint16(p+2,true);
    for(let k=0;k<n;k++){
      const v=this.view.getUint32(p+4+k*4,true);
      emit(i*blockSize+(v&1023)/4,j*blockSize+((v>>>10)&1023)/4,treeForms[(v>>>20)&31]!,v>>>25);
    }
  }
  // Keep procedural slots beyond the survey, including opposite sides
  // of a cell edge. Rows sort by z, so most checks stop after a few sites.
  near(x:number,z:number,r:number){
    if(!(r>0 && r<=32 && Math.abs(x)<12000 && Math.abs(z)<12000))return false;
    for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
      const p=this.cells.get(key(i,j));
      if(!p)continue;
      const n=this.view.getUint16(p+2,true);
      const u=i*blockSize-x,w=j*blockSize-z;
      for(let k=0;k<n;k++){
        const v=this.view.getUint32(p+4+k*4,true);
        const dz=w+((v>>>10)&1023)/4;
        if(dz>r)break;
        if(dz>=-r && (u+(v&1023)/4)**2+dz*dz<=r*r)return true;
      }
    }
    return false;
  }
}
