// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CanvasTexture, SRGBColorSpace, Vector3 } from "three";
import { wrap, type Position } from "./places";
import { mercator } from "./stream";

const aerial="https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/";
const sentinel="https://wmts.terrascope.be/?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=esa-worldcover-s2rgbnir-10m-2021-v2_tcc&STYLE=default&FORMAT=image/png&TIME=2021-01-01&TILEMATRIXSET=EPSG:3857";
const size=256, side=3;

// Never select the USGS layer for an entire hemisphere. Outside its regional
// coverage use the Sentinel-2 composite and cap it at the native matrix.
function domestic({lat,lon}:Position) {
  return (lon>=-125 && lon<=-66.9 && lat>=24.4 && lat<=49.5) ||
    (lon>=-67.96 && lon<=-64.5 && lat>=17.5 && lat<=18.65) ||
    (lon>=-160.5 && lon<=-154.5 && lat>=18.8 && lat<=22.4) ||
    (lon>=-168 && lon<=-141 && lat>=55 && lat<=71.5);
}

function windowAt(p:Position,range:number,globalOnly=false) {
  if(!Number.isFinite(p.lon+p.lat+range) || p.lat>83 || p.lat< -60 || range<=0)return;
  const national=!globalOnly && domestic(p) && range<8000;
  const tileWidth=Math.max(250,range*1.45);
  const z=Math.max(8,Math.min(national?16:14,Math.floor(Math.log2(40075017*Math.cos(p.lat*Math.PI/180)/tileWidth))));
  const n=2**z;
  const col=Math.floor((.5+wrap(p.lon)/360)*n),row=Math.floor(mercator(p.lat)*n);
  return {col,row,z,n,national};
}
type Grid=NonNullable<ReturnType<typeof windowAt>>;
function tilesFor(grid:Grid){
  const {col,row,z,n,national}=grid;
  const tiles:{url:string;i:number;j:number}[]=[];
  for(let k=0;k<9;k++){
    const i=k%side,j=Math.floor(k/side);
    const x=(col+i-1+n)%n,y=row+j-1;
    if(y<0 || y>=n) continue;
    const url=national?aerial+z+"/"+y+"/"+x+"?blankTile=false":sentinel+"&TILEMATRIX="+z+"&TILECOL="+x+"&TILEROW="+y;
    tiles.push({url,i,j});
  }
  // Publish from the centre out. The corner pixels seldom reach the screen.
  const rank=(t:typeof tiles[number])=>Math.abs(t.i-1)+Math.abs(t.j-1);
  tiles.sort((a,b)=>rank(a)-rank(b));
  return {...grid,tiles};
}
export function imageryPlan(p:Position,range:number){
  const grid=windowAt(p,range);
  return grid && tilesFor(grid);
}

class OutsideCoverage extends Error {}
export async function imageTile(url:string,signal:AbortSignal,size:number) {
  const r=await fetch(url,{signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
  if(r.status===404)throw new OutsideCoverage("Imagery unavailable");
  if(!r.ok || !r.body || !/^image\/(png|jpeg)\b/i.test(r.headers.get("content-type")??""))throw Error("Imagery unavailable");
  const reader=r.body.getReader(),chunks:BlobPart[]=[];
  let length=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    length+=value.length;
    if(length>size*size*5){await reader.cancel();throw Error("Oversized imagery tile");}
    chunks.push(new Uint8Array(value));
  }
  const image=await createImageBitmap(new Blob(chunks,{type:r.headers.get("content-type")!}));
  if(signal.aborted || image.width!==size || image.height!==size){
    image.close();throw Error("Invalid imagery tile");
  }
  return image;
}

// Keep the coordinates small enough for sub-texel precision near +180°.
// The same offset is applied to both ring vertices and the atlas anchor.
export const uvOffset=(p:Position,origin:Position)=>({
  u:wrap(p.lon-origin.lon)/360,v:mercator(p.lat)-mercator(origin.lat),
});

type Plan=NonNullable<ReturnType<typeof imageryPlan>>;
export class Imagery {
  readonly texture={value:null as CanvasTexture|null};
  readonly anchor={value:new Vector3()};
  private cache=new Map<string,ImageBitmap>();
  private failed=new Map<string,number>();
  private flight=new Map<string,AbortController>();
  private active?:Plan|undefined;
  private due=0;
  private changed=false;
  private national=false;
  private gap?:Grid|undefined;
  private revision=0;

  get credit(){
    return !this.anchor.value.z?"":this.national?"USDA / USGS":"ESA WorldCover 2021";
  }
  stop(){
    this.revision++;
    this.active=undefined;
    this.gap=undefined;
    this.anchor.value.setScalar(0);
    for(const c of this.flight.values()) c.abort();
    this.flight.clear();
    for(const image of this.cache.values())image.close();
    this.cache.clear();
    this.failed.clear();
    this.changed=false;
  }
  private async load(url:string,c:AbortController){
    const timer=setTimeout(()=>c.abort(),9000);
    const generation=this.revision;
    try{
      const image=await imageTile(url,c.signal,size);
      if(c.signal.aborted || generation!==this.revision){image.close();return;}
      this.cache.set(url,image);
      this.changed=true;
    }catch(error){
      if(this.flight.get(url)!==c)return;
      this.failed.set(url,performance.now()+90000);
      if(error instanceof OutsideCoverage && this.active?.national && this.active.tiles[0]?.url===url)
        this.gap=this.active;
    }finally{
      clearTimeout(timer);
      if(this.flight.get(url)===c)this.flight.delete(url);
    }
  }
  update(p:Position,origin:Position,range:number,now=performance.now()){
    let grid=windowAt(p,range);
    // The national service bounds include parts of Canada and Mexico.
    // A missing centre tile switches only this cell to the global layer.
    if(grid?.national && this.gap?.n===grid.n && this.gap.col===grid.col && this.gap.row===grid.row)
      grid=windowAt(p,range,true);
    if(!grid){if(this.active)this.stop();return;}
    let plan=this.active;
    if(!plan || plan.col!==grid.col || plan.row!==grid.row || plan.n!==grid.n || plan.national!==grid.national){
      plan=this.active=tilesFor(grid);
      this.due=now+220;
      const wanted=new Set(plan.tiles.map(t=>t.url));
      for(const [url,c] of this.flight) if(!wanted.has(url)){this.flight.delete(url);c.abort();}
      for(const url of this.failed.keys()) if(!wanted.has(url))this.failed.delete(url);
      for(const [url,image] of this.cache) if(!wanted.has(url) && this.cache.size>12){
        image.close();this.cache.delete(url);
      }
      this.changed=true;
    }
    if(!this.changed && now<this.due)return;
    if(now>=this.due)for(const {url} of plan.tiles){
      if(this.flight.size>=3)break;
      if(this.cache.has(url) || this.flight.has(url) || now<(this.failed.get(url)??0))continue;
      const c=new AbortController();
      this.flight.set(url,c);
      void this.load(url,c);
    }
    if(!this.changed)return;
    this.changed=false;
    // The previous atlas stays georeferenced while zoom requests settle.
    // On a trip to a new origin stop() clears it before the first frame.
    if(!plan.tiles.some(t=>this.cache.has(t.url)))return;
    if(plan.tiles.every(t=>this.cache.has(t.url)))this.due=Infinity;
    this.national=plan.national;
    if(!this.texture.value){
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=side*size;
      const texture=this.texture.value=new CanvasTexture(canvas);
      texture.flipY=false;
      texture.colorSpace=SRGBColorSpace;
      texture.anisotropy=4;
    }
    const ctx=this.texture.value.image.getContext("2d")!;
    ctx.clearRect(0,0,side*size,side*size);
    for(const {url,i,j} of plan.tiles){
      const image=this.cache.get(url);
      if(image)ctx.drawImage(image,i*size,j*size);
    }
    const {n,col,row}=plan;
    const x=wrap((col/n-.5)*360-origin.lon)/360;
    this.anchor.value.set(x-1/n,(row-1)/n-mercator(origin.lat),n/side);
    this.texture.value.needsUpdate=true;
  }
}
