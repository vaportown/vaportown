import { MathUtils, type BufferGeometry, type Skeleton, type Vector3 } from "three";
import type { Pattern } from "./fitness-patterns";
import type { Profile } from "./roster";

const {lerp,smoothstep:smooth,clamp}=MathUtils;
export const waistColumns=48;
const center=.025,columns=waistColumns,rows=41,step=.012,base=.736;
export const azimuth=(x:number,z:number)=>columns*(.5+Math.atan2(x,z-center)/(2*Math.PI));
const wrap=(i:number)=>(i+columns)%columns;
const key=(x:number,y:number)=>wrap(x)+columns*y;

// Project the triangles onto a cylinder around the waist. Use the outer
// crossing at pleats, and wrap the seam behind the wearer. Trousers need
// a continuous boundary even if vertices around the belt are quite sparse.
export function shell(g:BufferGeometry,keep:(i:number)=>boolean,contact=false) {
  const p=g.getAttribute("cutPosition")??g.getAttribute("position");
  const samples=new Float32Array(columns*rows),filtered=samples.slice();
  const top=new Float32Array(columns).fill(-1),bottom=new Float32Array(columns).fill(rows);
  const u=new Float32Array(p.count),v=u.slice(),r=u.slice();
  const active=new Uint8Array(p.count);
  const list:number[]=[];
  for(let i=0;i<p.count;i++) {
    const h=p.getY(i);
    if(h<base-.1 || h>base+(rows-1)*step+.1 || !keep(i)) continue;
    active[i]=1;
    list.push(i);
  }
  const ix:number[]=[];
  const source=g.index!.array;
  for(let i=0;i<source.length;i+=3) {
    const a=source[i]!,b=source[i+1]!,c=source[i+2]!;
    if(active[a] && active[b] && active[c]) ix.push(a,b,c);
  }
  // For a group view, collapse nearby bind vertices onto a shared
  // contact sample. Preserve the triangle connectivity and update
  // those samples from the current animation, including at the hem.
  function reduced() {
    const buckets=new Map<number,number>();
    const assigned=new Int32Array(p.count),score:number[]=[],points:number[]=[],faces:number[]=[];
    for(const id of list) {
      const x=p.getX(id)/.023,y=p.getY(id)/.020,z=p.getZ(id)/.023;
      const a=Math.round(x),b=Math.round(y),c=Math.round(z);
      const k=a+256*(b+256*c);
      let slot=buckets.get(k);
      if(slot===undefined) {
        slot=buckets.size;
        buckets.set(k,slot);
        score.push(Infinity);
      }
      assigned[id]=slot;
      const d=(a-x)**2+(b-y)**2+(c-z)**2;
      if(d<score[slot]!) {
        points[slot]=id;
        score[slot]=d;
      }
    }
    for(let i=0;i<ix.length;i+=3) {
      const a=assigned[ix[i]!]!,b=assigned[ix[i+1]!]!,c=assigned[ix[i+2]!]!;
      if(a!==b && b!==c && a!==c) faces.push(points[a]!,points[b]!,points[c]!);
    }
    return {points,faces};
  }
  let proxy:ReturnType<typeof reduced>|undefined;
  const above=new Float64Array(columns),below=above.slice();
  function update(read?:(i:number)=>Vector3,crowd=false) {
    if(crowd && !proxy) proxy=reduced();
    const points=crowd ? proxy!.points : list;
    const faces=crowd ? proxy!.faces : ix;
    samples.fill(0);
    filtered.fill(0);
    bottom.fill(rows);
    top.fill(-1);
    for(const i of points) {
      const q=read?.(i);
      const x=q ? q.x : p.getX(i),y=q ? q.y : p.getY(i),z=q ? q.z : p.getZ(i);
      u[i]=azimuth(x,z);
      v[i]=(y-base)/step;
      r[i]=Math.sqrt(x*x+(z-center)*(z-center));
      if(contact) {
        // A nearly horizontal fold can fit between two sample heights.
        // Cover the vertex's cell as well as rasterizing the triangle,
        // so a belly fold cannot pierce the shirt during flexion.
        const a=Math.floor(u[i]!),b=Math.floor(v[i]!);
        for(let col=a;col<=a+1;col++) for(let row=b;row<=b+1;row++) {
          if(row<0 || row>=rows) continue;
          const id=key(col,row);
          const gap=.003*Math.abs(u[i]!-col)+.002*Math.abs(v[i]!-row);
          samples[id]=Math.max(samples[id]!,r[i]!-gap);
        }
      }
    }
    for(let i=0;i<faces.length;i+=3) {
      const a=faces[i]!,b=faces[i+1]!,c=faces[i+2]!;
      if(!r[a] || !r[b] || !r[c]) continue;
      const x=u[a]!,y=v[a]!;
      let dx=u[b]!-x,ex=u[c]!-x;
      dx-=Math.round(dx/columns)*columns;
      ex-=Math.round(ex/columns)*columns;
      const dy=v[b]!-y,ey=v[c]!-y;
      const det=dx*ey-ex*dy;
      if(Math.abs(det)<1e-8) continue;
      const left=Math.ceil(x+Math.min(0,dx,ex)),right=x+Math.max(0,dx,ex);
      const low=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),high=Math.min(rows-1,y+Math.max(0,dy,ey));
      for(let col=left;col<=right;col++) for(let row=low;row<=high;row++) {
        const j=((col-x)*ey-ex*(row-y))/det,k=(dx*(row-y)-(col-x)*dy)/det;
        if(j<-.00001 || k<-.00001 || j+k>1.00001) continue;
        const id=key(col,row);
        samples[id]=Math.max(samples[id]!,r[a]!*(1-j-k)+r[b]!*j+r[c]!*k);
        top[wrap(col)]=Math.max(top[wrap(col)]!,row);
        bottom[wrap(col)]=Math.min(bottom[wrap(col)]!,row);
      }
    }
    for(let col=0;col<columns;col++) for(let row=0;row<rows;row++) {
      const i=key(col,row),mid=samples[i]!;
      if(!mid) continue;
      const x=(samples[key(col-1,row)]!||mid)+(samples[key(col+1,row)]!||mid);
      const y=(samples[i-columns]||mid)+(samples[i+columns]||mid);
      const average=mid*.42+.105*x+.185*y;
      filtered[i]=contact ? Math.max(average,mid-.001) : average;
    }
    for(let i=0;i<columns;i++) {
      let low=0,high=0;
      for(let k=-2;k<=2;k++) {
        const w=3-Math.abs(k),j=wrap(i+k);
        high+=w*top[j]!;
        low+=w*bottom[j]!;
      }
      above[i]=base+high/9*step;
      below[i]=base+low/9*step;
    }
  }
  update();
  const read=(col:number,height:number)=>{
    const x=wrap(col);
    if(top[x]!<0) return 0;
    const y=clamp((height-base)/step,bottom[x]!,top[x]!);
    const a=Math.floor(y),b=Math.ceil(y);
    return lerp(filtered[x+columns*a]!,filtered[x+columns*b]!,y-a);
  };
  function rim(values:Float64Array,x:number) {
    const i=Math.floor(x);
    return lerp(values[wrap(i)]!,values[wrap(i+1)]!,x-i);
  }
  return {
    update,
    at(x:number,y:number) {
      const a=Math.floor(x);
      return lerp(read(a,y),read(a+1,y),x-a);
    },
    upper:(x:number)=>rim(above,x),
    lower:(x:number)=>rim(below,x),
  };
}

export const tucked=(pattern:Pattern)=>!!pattern.waisted || !pattern.shape && !pattern.hem && (pattern.panel===7 || pattern.panel===10);

// The source edge rises when a shirt inherits the normal displacement of
// a fuller hip. Restore its length, then redistribute the radial correction
// over the back panel. Keep the cut's small-scale folds and bound seams.
export function fitHem(g:BufferGeometry,body:BufferGeometry,skeleton:Skeleton,pattern:Pattern,p:Profile,under?:BufferGeometry) {
  const knit=pattern.panel===8 || pattern.panel===10;
  if(!knit && pattern.cut!=="shirt" && pattern.cut!=="tee") return;
  const pos=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),load=g.getAttribute("skinWeight");
  const limb=skeleton.bones.map(b=>/Arm|Hand/.test(b.name));
  const trunk=(i:number)=>{
    let arm=0;
    for(let j=0;j<4;j++) if(limb[ids.getComponent(i,j)!]) arm+=load.getComponent(i,j);
    return arm<.2;
  };
  const shirt=shell(g,trunk),baseBody=shell(body,()=>true);
  const garment=under ? shell(under,()=>true) : undefined;
  const tuck=!!under && tucked(pattern);
  const ease=[0,-.003,.006,.012][p.ease]!;
  const layer=(x:number,y:number)=>{
    const skin=baseBody.at(x,y);
    const inner=garment?.at(x,y)??0;
    const top=garment?.upper(x)??0;
    const band=1-smooth(y,top-.004,top+.063);
    const free=skin+(garment ? .012 : .006)+ease*.78;
    if(tuck) return lerp(free,Math.min(free,inner-.006),band);
    return Math.max(free,lerp(free,inner+.008+.23*ease,band));
  };
  for(let i=0;i<pos.count;i++) {
    const y=pos.getY(i);
    if(y<.813 || y>1.222 || !trunk(i)) continue;
    const x=pos.getX(i),z=pos.getZ(i);
    const angle=azimuth(x,z),r=Math.hypot(x,z-center);
    if(r<.055) continue;
    const rear=1-smooth(z,-.02,.042);
    const edge=shirt.lower(angle);
    const goal=pattern.hem ? Math.max(.888,pattern.hem) : pattern.panel===8 ? .912 : tuck ? .967 : .94;
    const target=tuck ? Math.min(goal,(garment?.upper(angle)??1)-.039) : goal;
    const drop=knit ? clamp(edge-target,0,.113) : 0;
    const h=y-drop*(1-smooth(y,edge,edge+.174));
    const at=layer(angle,h);
    const hanging=Math.max(at,layer(angle,h-.04)-.032,layer(angle,h-.08)-.067);
    const follow=tuck ? 1-smooth(h,1.046,1.145) : .35;
    const weight=(1-smooth(h,1.023,1.192))*smooth(h,.812,.884);
    const wanted=lerp(at,hanging,tuck ? 0 : rear);
    const shift=wanted-shirt.at(angle,y);
    const pull=Math.max(rear*(knit ? .91 : .63),follow);
    const change=clamp(shift,-.061,.072)*weight*(shift<0 ? pull : 1);
    const ratio=1+change/r;
    pos.setXYZ(i,x*ratio,h,center+(z-center)*ratio);
  }
  pos.needsUpdate=true;
}
