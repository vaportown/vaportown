// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Street-vector masks are 512 squares in each z14 Mercator tile.
// They store separate codes for sea (255), rivers (254), and pools (253).
const tiles=16384, size=512;
type Atlas=ReadonlyMap<number,{mask:Uint8Array|undefined}>;
const oceans=new WeakMap<Uint8Array,boolean>();

function sample(atlas:Atlas,i:number,j:number,x:number,y:number){
  const col=(i+(x>>9)) & (tiles-1), row=j+(y>>9);
  if(row<0 || row>=tiles)return;
  return atlas.get(col*tiles+row)?.mask?.[(y&511)*size+(x&511)];
}

// Distance to the nearest saltwater pixel edge, rather than its centre.
// Normalise over 24 metres and bound the search near the Mercator limit.
// One means ordinary land. A missing adjacent tile cannot create a coast.
export function shoreFraction(atlas:Atlas,mask:Uint8Array,i:number,j:number,
  x:number,y:number,lat:number,sand:number){
  if(!(x>=0 && x<size && y>=0 && y<size && Math.abs(lat)<86))return 1;
  const reach=Math.min(8,24*size*tiles/(40075017*Math.cos(lat*Math.PI/180)));
  const left=Math.floor(x-reach),right=Math.floor(x+reach);
  const top=Math.floor(y-reach),bottom=Math.floor(y+reach);
  const interior=left>=0 && right<size && top>=0 && bottom<size;
  if(interior){
    // Entire tiles can be inland sand. Never scan the desert per vertex.
    let ocean=oceans.get(mask);
    if(ocean===undefined){ocean=mask.includes(255);oceans.set(mask,ocean);}
    if(!ocean)return 1;
  }
  let best=reach*reach,u=0,v=0;
  for(let b=top;b<=bottom;b++){
    const dz=Math.max(0,Math.abs(b+.5-y)-.5);
    if(dz*dz>=best)continue;
    for(let a=left;a<=right;a++){
      if((interior?mask[b*size+a]:sample(atlas,i,j,a,b))!==255)continue;
      const dx=Math.max(0,Math.abs(a+.5-x)-.5);
      const d=dx*dx+dz*dz;
      if(d<best){best=d;u=a+.5-x;v=b+.5-y;}
    }
  }
  if(best>=reach*reach)return 1;
  // Stop at a mapped seawall, paving, or another water body on the
  // direct path to the nearest sea pixel. Do not erode a back beach.
  const n=Math.ceil(Math.max(Math.abs(u),Math.abs(v)));
  for(let k=1;k<n;k++){
    const a=Math.floor(x+u*k/n),b=Math.floor(y+v*k/n);
    const c=interior?mask[b*size+a]:sample(atlas,i,j,a,b);
    if(c===255)break;
    if(c!==sand)return 1;
  }
  return Math.sqrt(best)/reach;
}
