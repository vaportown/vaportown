import { MathUtils, Matrix4, Vector3, type BufferGeometry, type SkinnedMesh } from "three";
import type { Profile } from "./roster";

const tau=2*Math.PI;
const {clamp,smoothstep:smooth,lerp}=MathUtils;
export const longWaveStyle=18;
export const shavedStyle=19;
export const thinningStyle=20;

// The same density field governs strand count, shaft size, and the
// amount of scalp visible through the layer beneath them. Keep the
// side and occipital coverage as the centre opens out.
export function crownDensity(p:Profile) {
  const spread=[1,1.186,.838,.662][p.density]!;
  const density=[.175,.024,.336,.608][p.density]!;
  const shift=.063*Math.sin(.73+p.face*1.44);
  const sex=p.sex;
  return (a:number,b:number)=>{
    if(b>1.559) return 1;
    const x=Math.sin(b)*Math.sin(a),z=Math.sin(b)*Math.cos(a);
    const across=x-shift-.039*Math.sin(4.7*z+shift)-.021*Math.sin(16*z-2.);
    const crown=across/(.71*spread);
    const part=(z+.203)/(.979+.178*sex);
    const center=crown*crown+part*part;
    const nape=smooth(z,-.969,-.654);
    const width=.18+.139*Math.cos(z*6.9)+.292*sex;
    const thinning=(1-smooth(center,.239*spread,1.28))*nape;
    const lane=1-smooth(Math.abs(across),.036,.085+width*.55);
    const parting=lane*(1-smooth(Math.abs(z-.19),.281,.722));
    const gap=Math.min(1,thinning*(.795+.205*sex)+parting*(.49-.254*sex));
    const rim=sex ? 1 : 1-.562*smooth(z,.568,.817);
    return 1-gap*rim*(1-density);
  };
}

export const scalpCenter=new Vector3(0,1.673,.054);
export const tressRandom=(initial:number)=>{
  let seed=initial>>>0;
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
};

// Lateral part position in the unit sphere used to map the scalp.
// Both the follicles and the undercoat follow this curve.
export function partLine(style:number,t:number) {
  const origin=style===11 ? .309 : style===14 ? -.122 : style===longWaveStyle ? -.201 : .071;
  return origin*(1-.63*t)+.024*Math.sin(1+t*17)+.006*Math.sin(t*59+.33);
}

export function scalpLine(azimuth:number,sex:number) {
  const u=Math.acos(Math.cos(azimuth));
  // Crown to nape angle. The first rise below the temples follows the
  // sideburn. The depression after it leaves space around the pinna.
  const f=.981+.019*Math.cos(azimuth*8)+.014*Math.sin(azimuth*13);
  return f+.317*smooth(u,.375,.91)+.403*smooth(u,.865,1.129)
    -.162*smooth(u,1.22,1.52)+.412*smooth(u,1.84,2.295)+.26*smooth(u,2.21,2.845)
    -.064*sex*Math.exp(-((u-.633)**2)/.091)+.009*Math.sin(68*azimuth+.2);
}

// Use an additional strip of fine growth along the temples. The
// dense comb stays above the ear. Only the soft edge, tapered hairs,
// and their root shadow extend below the cut.
export function templeFade(a:number,sex:number) {
  const u=Math.abs(a);
  return (sex ? .106 : .049)*smooth(u,.936,1.174)*(1-smooth(u,1.228,1.696));
}

export const exposedGrowth=(p:Profile)=>p.style<11 || p.style===13 || p.style>=shavedStyle;

// A frontal peak, receding corners, and the point in front of each
// ear can vary independently. Keep a continuous boundary across the
// centre and the rear seam for the clipped shadow and the fibres.
export function growthBoundary(p:Profile) {
  const sparse=p.style===thinningStyle;
  const face=p.face,sex=p.sex;
  if(!exposedGrowth(p)) return (a:number)=>scalpLine(a,sex);
  const pitch=face*1.79+p.forehead*.486+.218*sex;
  const peak=[.013,.033,.003,.027,.011,.052,.019,.039][face]!;
  const corner=[.043,.067,.015,.057,.091,.041,.053,.074][face]!+.014*p.age;
  const temple=[-.01,.037,-.004,.022,.034,.015,-.016,.045][face]!;
  // Rest guides query the rim at every segment. Fit its periodic
  // contour once while building the cut, then interpolate at the seam.
  const count=1024;
  const contour=Float32Array.from({length:count},(_,i)=>{
    const a=tau*(i/count-.5),u=Math.abs(a);
    const edge=scalpLine(a,sex);
    if(u>1.69) return edge;
    const rise=Math.exp(-((u-.53)**2)/.051);
    const recession=corner*(.67+.33*sex)*rise;
    const fore=1-smooth(u,.75,.966);
    const ridge=peak*Math.exp(-((a-.039*Math.sin(pitch))**2)/.011);
    const off=peak*.73+Math.max(0,p.age-1)*.013;
    const side=smooth(u,.64,.983)*(1-smooth(u,1.194,1.61));
    const notch=.073*smooth(u,.722,.933)*(1-smooth(u,.993,1.19));
    const fine=.012*Math.sin(15*a+pitch)+.009*Math.sin(32*a+.46*pitch)+.005*Math.cos(73*a-pitch);
    const front=sparse ? (.059*sex+.019)*fore+(.223*sex+.019)*rise : 0;
    const shift=fore*(ridge-off)-front-recession+side*temple-notch+fine*(1-smooth(u,1.38,1.69));
    return edge+Math.min(.011,shift);
  });
  return (a:number)=>{
    const u=(a/tau+.5)*count,i=Math.floor(u);
    return lerp(contour[i&(count-1)]!,contour[(i+1)&(count-1)]!,u-i);
  };
}

const w=128,h=60,max=2.512;
const ix=(x:number,y:number)=>clamp(y,0,h)*w+((x%w)+w)%w;
const rays=Array.from({length:w*(h+1)},(_,i)=>{
  const a=i%w*tau/w,b=Math.floor(i/w)*max/h;
  return new Vector3(Math.sin(a)*Math.sin(b),Math.cos(b),Math.cos(a)*Math.sin(b));
});
const az=(v:Vector3)=>Math.atan2(v.x,v.z)*w/tau;
const polar=(v:Vector3)=>Math.acos(clamp(v.y/v.length(),-1,1))*h/max;

// Rasterize the edited scalp in angular coordinates. The reciprocal
// depth formula is the barycentric intersection of a ray with the
// original triangle. A nearest-vertex estimate can lift short roots
// above a sparse strip of skin by several millimetres.
export function scalpGrid(skin:BufferGeometry,mesh?:SkinnedMesh,pos=skin.getAttribute("position")) {
  const index=skin.index;
  const motion=mesh && rootMotion(mesh);
  const bins=new Float32Array(rays.length);
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  const x=new Vector3(),y=new Vector3(),z=new Vector3();
  const count=index?.count??pos.count;
  const at=(i:number)=>index ? index.getX(i) : i;
  for(let i=0;i+2<count;i+=3) {
    const p=at(i);
    if(pos.getY(p)<1.535) continue;
    a.fromBufferAttribute(pos,p).sub(scalpCenter);
    b.fromBufferAttribute(pos,at(i+1)).sub(scalpCenter);
    c.fromBufferAttribute(pos,at(i+2)).sub(scalpCenter);
    x.crossVectors(b,c);
    y.crossVectors(c,a);
    z.crossVectors(a,b);
    const det=a.dot(x);
    if(Math.abs(det)<1.e-15) continue;
    const pa=polar(a),pb=polar(b),pc=polar(c);
    const min=Math.max(0,Math.floor(Math.min(pa,pb,pc))-1);
    const last=Math.min(h,Math.ceil(Math.max(pa,pb,pc)));
    if(min>last) continue;
    const u=az(a),v=az(b),s=az(c);
    const left=v+w*Math.round((u-v)/w),right=s+w*Math.round((u-s)/w);
    const first=min<2 ? 0 : Math.floor(Math.min(u,left,right));
    const end=min<2 ? w-1 : Math.ceil(Math.max(u,left,right));
    for(let row=min;row<=last;row++) for(let col=first;col<=end;col++) {
      const k=ix(col,row),r=rays[k]!;
      const f=x.dot(r),g=y.dot(r),t=z.dot(r);
      if((f< -1.e-12 || g< -1.e-12 || t< -1.e-12) && (f>1.e-12 || g>1.e-12 || t>1.e-12)) continue;
      const distance=det/(f+g+t);
      if(!(distance>.055 && distance<.137)) continue;
      if(!bins[k] || distance<bins[k]!) {
        bins[k]=distance;
        // f, g, z·r are the three oriented sub-volumes of this ray.
        if(motion && r.y<.564 && r.z<.24) {
          const total=f+g+t;
          motion.hit(k,p,at(i+1),at(i+2),f/total,g/total);
        }
      }
    }
  }
  // Fill UV seams and degenerate pole triangles from their neighbours.
  for(let row=0;row<=h;row++) for(let col=0;col<w;col++) {
    const k=ix(col,row);
    if(bins[k]) continue;
    let depth=0,n=0;
    for(let u=-1;u<=1;u++) for(let v=-1;v<=1;v++) {
      const d=bins[ix(col+u,row+v)]!;
      if(d) {depth+=d;n++;}
    }
    bins[k]=n ? depth/n : .1;
  }
  const surface=(a:number,b:number,loft=0,target=new Vector3())=>{
    const x=a/tau*w,y=clamp(b,0,max-.0001)*h/max;
    const i=Math.floor(x),j=Math.floor(y);
    const near=lerp(bins[ix(i,j)]!,bins[ix(i+1,j)]!,x-i);
    const far=lerp(bins[ix(i,j+1)]!,bins[ix(i+1,j+1)]!,x-i);
    const radius=loft+lerp(near,far,y-j);
    return target.set(Math.sin(a)*Math.sin(b),Math.cos(b),Math.cos(a)*Math.sin(b)).multiplyScalar(radius).add(scalpCenter);
  };
  return Object.assign(surface,{motion});
}

export type Surface=ReturnType<typeof scalpGrid>;

interface Triplet {
  a:Vector3; b:Vector3; c:Vector3;
  u:number; v:number;
  shift:Vector3;
}

interface Attachment {
  at:number;
  line:number;
  knot:number;
  rest:Vector3;
  a:Vector3; b:Vector3; c:Vector3; d:Vector3;
  ra:number; rb:number; rc:number; rd:number;
}

// The head is rigid over the crown. At the nape the mesh blends the
// head, neck, and upper spine. Bring each contributing skin vertex into
// the comb's bind frame once, then interpolate the displacement at the
// same triangle hits used to measure the scalp. Pinned sections follow
// the skin even when their motion curves are cached.
function rootMotion(mesh:SkinnedMesh) {
  const skull=mesh.skeleton.bones.findIndex(b=>b.name==="Head");
  const indices=mesh.geometry.getAttribute("skinIndex");
  const weights=mesh.geometry.getAttribute("skinWeight");
  const points=mesh.geometry.getAttribute("position");
  if(skull<0 || !indices || !weights) return;
  const bone=mesh.skeleton.bones[skull]!,bind=mesh.skeleton.boneInverses[skull]!;
  const moving=(i:number)=>{
    for(let j=0;j<4;j++) if(indices.getComponent(i,j)!==skull && weights.getComponent(i,j)>.00001) return true;
    return false;
  };
  const sites=new Map<number,Triplet>();
  const vertices=new Map<number,Vector3>();
  const anchors:{id:number;delta:Vector3}[]=[];
  const relative=new Matrix4();
  const pos=new Vector3(),still=new Vector3();
  const vertex=(id:number)=>{
    let delta=vertices.get(id);
    if(!delta) {
      delta=moving(id) ? new Vector3() : still;
      if(delta!==still) anchors.push({id,delta});
      vertices.set(id,delta);
    }
    return delta;
  };
  const hit=(k:number,a:number,b:number,c:number,u:number,v:number)=>{
    const p=vertex(a),q=vertex(b),r=vertex(c);
    if(p===still && q===still && r===still) {
      sites.delete(k);
      return;
    }
    sites.set(k,{a:p,b:q,c:r,u,v,shift:new Vector3()});
  };
  function update() {
    relative.multiplyMatrices(bone.matrixWorld,bind).invert().multiply(mesh.matrixWorld);
    for(let i=0;i<anchors.length;i++) {
      const {id,delta}=anchors[i]!;
      mesh.getVertexPosition(id,delta);
      delta.applyMatrix4(relative).sub(pos.fromBufferAttribute(points,id));
    }
    for(const {a,b,c,u,v,shift} of sites.values()) {
      shift.copy(a).multiplyScalar(u).addScaledVector(b,v).addScaledVector(c,1-u-v);
    }
  }
  function attach(data:Float32Array) {
    const group:Attachment[]=[];
    const cell=(x:number,y:number)=>sites.get(ix(x,y))?.shift??still;
    function add(p:Vector3,at:number,line=-1,knot=0,weight=1) {
      if(p.z>.038 || p.y>1.731 || p.y<1.551 || weight<=0) return;
      pos.subVectors(p,scalpCenter);
      const x=az(pos),y=clamp(polar(pos),0,h-.0001),i=Math.floor(x),j=Math.floor(y);
      const a=cell(i,j),b=cell(i+1,j),c=cell(i,j+1),d=cell(i+1,j+1);
      if(a===still && b===still && c===still && d===still) return;
      const u=x-i,v=y-j;
      group.push({at,line,knot,rest:p.clone(),a,b,c,d,
        ra:weight*(1-u)*(1-v),rb:weight*u*(1-v),rc:weight*(1-u)*v,rd:weight*u*v});
    }
    function apply(live?:Vector3[][]) {
      for(let i=0;i<group.length;i++) {
        const {at,line,knot,rest,a,b,c,d,ra,rb,rc,rd}=group[i]!;
        const v=live ? live[line]![knot]! : rest;
        data[at]=v.x+a.x*ra+b.x*rb+c.x*rc+d.x*rd;
        data[at+1]=v.y+a.y*ra+b.y*rb+c.y*rc+d.y*rd;
        data[at+2]=v.z+a.z*ra+b.z*rb+c.z*rc+d.z*rd;
      }
      return group.length;
    }
    return {add,apply};
  }
  return {hit,attach,update};
}
