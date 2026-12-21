// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { bounded, elevationImage } from "./relief";
import { wcsProvider, wcsTile } from "./lidar-wcs";

const edge = 256, count = edge * edge, bytes = count * 4 + count / 8;
const metres = 40075016.68557849;
const key = (x:number,y:number) => y * 131072 + x;
const mix = (a:number,b:number,t:number) => a + t*(b-a);
const smooth = (x:number) => x*x*(3-2*x);

// Extents are request hints only. The service's validity mask decides
// coverage, including holes inside a survey and islands near a border.
export function lidarProvider(lon:number,lat:number) {
  if (!(Math.abs(lon)<=180 && Math.abs(lat)<85.05112878)) return;
  if ((lon>=129.4 && lon<=146 && lat>=30 && lat<=45.6 && lon>lat*.72+102.3) ||
      (lon>=122.9 && lon<=131.4 && lat>=24 && lat<=30))return "gsi";
  const local=wcsProvider(lon,lat);
  if(local)return local;
  if ((lon>=-125 && lon<=-66.9 && lat>=24.3 && lat<=49.5) ||
      (lon>=-68.1 && lon<=-64.4 && lat>=17.4 && lat<=18.7) ||
      (lon>=-160.7 && lon<=-154.6 && lat>=18.8 && lat<=22.4) ||
      ((lon<=-129.8 || lon>=172) && lat>=51 && lat<=71.5) ||
      (lon>=144.5 && lon<=146.2 && lat>=13 && lat<=20.7) ||
      (lon>=-171 && lon<=-168 && lat>=-14.6 && lat<=-14)) return "usgs";
}

// Match the native sample interval as closely as the Web Mercator
// pyramid allows. PNOA's five-metre source cannot gain detail at z17.
export const lidarZoom = (provider:string) => provider==="pnoa" || provider==="gsi5"?15:17;
export function surveyBounds(zoom:number,x:number,y:number) {
  const n=2**zoom;
  if ((zoom!==15 && zoom!==17) || !Number.isInteger(x) || !Number.isInteger(y) ||
      x<0 || x>=n || y<0 || y>=n) throw RangeError("Invalid survey tile");
  const step=metres/n;
  return [x-n/2,n/2-y-1,x+1-n/2,n/2-y].map(c=>(c*step).toFixed(4)).join(",");
}

// ArcGIS exportImage BIP, one little-endian F32 band followed by one
// validity bit per cell, most significant bit first. Zero is an elevation.
export function decodeSurvey(data:Uint8Array) {
  if(data.length!==bytes) throw Error("Incomplete elevation survey");
  const view=new DataView(data.buffer,data.byteOffset,data.length);
  const out=new Float32Array(count);
  for(let i=0;i<count;i++) {
    if(!(data[4*count+(i>>3)]! & (128>>(i&7)))) {out[i]=NaN;continue;}
    const v=view.getFloat32(4*i,true);
    if(!(v>=-500 && v<=9000))throw Error("Invalid survey elevation");
    out[i]=v;
  }
  return out;
}

const endpoint="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage";
// The service also publishes radar and legacy contours. Restrict the mosaic
// to the two product titles for USGS one-metre bare-earth lidar DEMs.
const mosaic=encodeURIComponent(JSON.stringify({
  mosaicMethod:"esriMosaicAttribute",sortField:"Best",sortValue:"0",ascending:true,
  where:"title LIKE 'USGS 1 Meter %' OR title LIKE 'USGS one meter %'",
})).replaceAll("'","%27");
const rule=encodeURIComponent(JSON.stringify({rasterFunction:"None"}));
// Geospatial Information Authority of Japan. Elevation PNGs encode
// signed 24-bit centimetres. Only DEM1A and DEM5A are laser surveys.
export function gsiHeights(pixels:Uint8ClampedArray){
  if(pixels.length!==4*count)throw Error("Incomplete GSI tile");
  const out=new Float32Array(count);
  for(let i=0;i<count;i++){
    const k=4*i;
    const cm=(pixels[k]!<<16)|(pixels[k+1]!<<8)|pixels[k+2]!;
    out[i]=cm===0x800000 || pixels[k+3]!==255 ? NaN : ((cm<<8)>>8)/100;
  }
  return out;
}
export async function surveyTile(provider:string,x:number,y:number,signal:AbortSignal) {
  const bbox=surveyBounds(lidarZoom(provider),x,y);
  if(provider==="gsi" || provider==="gsi5"){
    const layer=provider==="gsi"?"dem1a_png/17":"dem5a_png/15";
    const url="https://cyberjapandata.gsi.go.jp/xyz/"+layer+"/"+x+"/"+y+".png";
    return gsiHeights(await elevationImage(url,signal));
  }
  if(provider!=="usgs")return wcsTile(provider,bbox,signal);
  const url=endpoint+"?bbox="+bbox+"&bboxSR=3857&imageSR=3857&size=256,256&pixelType=F32"+
    "&interpolation=RSP_BilinearInterpolation&renderingRule="+rule+"&f=image&format=bip&mosaicRule="+mosaic;
  const r=await fetch(url,{signal,credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
  if(!r.ok || !r.body || !/^application\/octet-stream\b/i.test(r.headers.get("content-type")??""))
    throw Error("Elevation survey unavailable");
  return decodeSurvey(await bounded(r.body,bytes));
}

type Patch = {height:Float32Array; support:Uint8Array | undefined};
// Feather holes over eight pixels so a dry canal bed or the edge of a
// survey cannot leave a vertical step against the coarser regional model.
function patch(height:Float32Array,bridgeBuildings:boolean):Patch | null {
  if(height.length!==count)throw Error("Invalid survey dimensions");
  let missing=0;
  for(const h of height) {
    if(Number.isNaN(h))missing++;
    else if(!(h>=-500 && h<=9000))throw Error("Invalid survey elevation");
  }
  if(missing===count)return null;
  if(!missing)return {height,support:undefined};
  // AHN removes buildings. A return to city-scale elevations under each
  // roof would raise the ground several metres between two pavements.
  // Interpolate short, enclosed runs from their measured endpoints. Keep
  // open water and larger gaps on the base map, and record inferred cells.
  const inferred=bridgeBuildings ? new Uint8Array(count):undefined;
  if(inferred){
    height=height.slice();
    for(const stride of [1,edge]){
      for(let row=0;row<edge;row++){
        let start=-1;
        const origin=stride===1?row*edge:row;
        for(let j=0;j<edge;j++){
          const end=origin+j*stride;
          if(Number.isNaN(height[end]) || inferred[end])continue;
          if(start>=0 && j-start>1 && j-start<=48){
            const left=origin+start*stride;
            for(let p=start+1;p<j;p++){
              const ix=origin+p*stride;
              const estimate=mix(height[left]!,height[end]!, (p-start)/(j-start));
              height[ix]=inferred[ix]?(height[ix]!+estimate)/2:estimate;
              inferred[ix]=1;
            }
          }
          start=j;
        }
      }
    }
  }
  const support=new Uint8Array(count);
  for(let i=0;i<count;i++)if(!Number.isNaN(height[i]))
    support[i]=Math.min(i%edge?1+support[i-1]!:8,i>=edge?1+support[i-edge]!:8,8);
  for(let i=count-1;i>=0;i--)support[i]=Math.min(support[i]!,
    (i+1)%edge?1+support[i+1]!:8,i<count-edge?1+support[i+edge]!:8);
  if(inferred)for(let i=0;i<count;i++)if(inferred[i])support[i]=support[i]!|128;
  return {height,support};
}

export class Lidar {
  private readonly tiles=new Map<number,Patch | null>();
  private readonly staged=new Map<number,Patch | null>();
  private n=0;
  discard(){this.staged.clear();}
  private source="";
  constructor(private readonly loadTile=surveyTile) {}

  select(provider:string) {
    if(this.source===provider)return false;
    const changed=this.active;
    this.source=provider;
    this.n=provider?2**lidarZoom(provider):0;
    this.tiles.clear();
    this.staged.clear();
    return changed;
  }
  get active(){return this.tiles.size>0;}
  has(x:number,y:number){
    const k=key(x,y);
    if(this.staged.has(k))return true;
    const t=this.tiles.get(k);
    if(t===undefined)return false;
    this.tiles.delete(k);
    this.tiles.set(k,t);
    return true;
  }

  async load(x:number,y:number,signal:AbortSignal) {
    signal.throwIfAborted();
    const provider=this.source;
    if(!provider || this.has(x,y))return;
    const data=await this.loadTile(provider,x,y,signal);
    signal.throwIfAborted();
    if(this.source===provider){
      this.staged.set(key(x,y),patch(data,provider==="ahn"));
      if(this.staged.size>16)this.staged.delete(this.staged.keys().next().value!);
    }
  }
  // Change the ground only on a frame that also refits its meshes.
  publish(){
    let changed=false;
    for(const [id,tile] of this.staged){
      this.tiles.set(id,tile);
      if(tile)changed=true;
      if(this.tiles.size>24){
        const first=this.tiles.keys().next().value!;
        if(this.tiles.get(first))changed=true;
        this.tiles.delete(first);
      }
    }
    this.staged.clear();
    return changed;
  }

  covered(lon:number,lat:number){return Number.isFinite(this.sample(lon,lat,NaN));}
  credit(lon:number,lat:number){
    if(!this.covered(lon,lat))return "";
    if(this.source.startsWith("gsi"))return this.source==="gsi"?"GSI DEM1A":"GSI DEM5A";
    return this.source==="usgs"?"USGS 3DEP":this.source==="ahn"?"AHN":this.source==="hrdem"?"NRCan HRDEM":"PNOA-LiDAR";
  }
  private neighbour(x:number,y:number){
    return this.tiles.get(key(x&(this.n-1),y));
  }

  // Continue the distance transform through tile borders, including a
  // missing corner of the diagonal tile. Keep the original values intact
  // so eviction and out-of-order arrivals never leave a stale feather.
  private support(x:number,y:number,c:number,r:number,local:number){
    const dx=c<128?c+1:edge-c,dy=r<128?r+1:edge-r;
    const col=x+(c<128?-1:1),row=y+(r<128?-1:1);
    const u=c<128?255:0,v=r<128?255:0;
    if(dx<local){
      const p=this.neighbour(col,y)?.support;
      if(p)local=Math.min(local,dx+(p[r*edge+u]!&127));
    }
    if(dy<local){
      const p=this.neighbour(x,row)?.support;
      if(p)local=Math.min(local,dy+(p[v*edge+c]!&127));
    }
    if(dx+dy<local){
      const p=this.neighbour(col,row)?.support;
      if(p)local=Math.min(local,dx+dy+(p[v*edge+u]!&127));
    }
    return local;
  }

  sample(lon:number,lat:number,base:number) {
    if(!this.active || !(Math.abs(lat)<85.05112878 && Math.abs(lon)<=180))return base;
    const n=this.n,u=(lon/360+.5)*n,v=(.5-Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI))*n;
    const x=Math.floor(u),y=Math.floor(v),tile=this.neighbour(x,y);
    if(!tile)return base;
    const a=(u-x)*edge,b=(v-y)*edge;
    const i=Math.floor(a-.5),j=Math.floor(b-.5),dx=a-.5-i,dy=b-.5-j;
    const gapX=Math.min(a,edge-a),gapY=Math.min(b,edge-b),fade=28;
    let distance=fade;
    if(gapX<fade || gapY<fade){
      const col=x+(a<128?-1:1),row=y+(b<128?-1:1);
      if(gapX<fade && !this.neighbour(col,y))distance=gapX;
      if(gapY<fade && !this.neighbour(x,row))distance=Math.min(distance,gapY);
      if(gapX<fade && gapY<fade && !this.neighbour(col,row))
        distance=Math.min(distance,Math.hypot(gapX,gapY));
    }
    if(!distance)return base;
    const k=j*edge+i,h=tile.height;
    let value:number;
    if(!tile.support && gapX>=8 && gapY>=8){
      value=mix(mix(h[k]!,h[k+1]!,dx),mix(h[k+edge]!,h[k+edge+1]!,dx),dy);
    }else{
      const point=(c:number,r:number)=>{
        const tx=x+Math.floor(c/edge),ty=y+Math.floor(r/edge);
        const near=this.neighbour(tx,ty);
        if(!near)return base;
        const index=(r&255)*edge+(c&255),level=near.height[index]!;
        const confidence=near.support?.[index]??8;
        if(Number.isNaN(base))return confidence&128?NaN:level;
        const t=this.support(tx,ty,c&255,r&255,confidence&127)/8;
        return t?mix(base,level,smooth(t)):base;
      };
      value=mix(mix(point(i,j),point(i+1,j),dx),mix(point(i,j+1),point(i+1,j+1),dx),dy);
    }
    if(Number.isNaN(base))return value;
    // Bound disagreements at cliff edges and between vertical datums.
    // Sea, lakes and low-lying city streets are handled by the caller.
    const difference=Math.max(-32,Math.min(32,value-base));
    return base+smooth(distance/fade)*difference;
  }
}
