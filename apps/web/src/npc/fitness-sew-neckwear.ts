import { cover } from "./fitness-sew-cover";
import { setBlade } from "./fitness-sew-tie";
import { Box3, MathUtils, Vector3, type BufferGeometry } from "three";
import { type Envelope } from "./fitness-envelope";
import { Piece } from "./fitness-sew-canvas";

const {smoothstep:smooth,lerp,clamp}=MathUtils;
const tau=2*Math.PI;

// The inner collar edge is a curved strip. Measure ease around the
// neck, then take the same tuck through the outer leaf and the adjacent
// jacket stand. Otherwise an adjustment to the rim can split the seam.
function stand(g:BufferGeometry,body:Envelope) {
  const p=g.getAttribute("position"),chart=g.getAttribute("panelCut");
  const n=32;
  const distance=new Float32Array(n).fill(.026),weight=new Float32Array(n);
  const v=new Vector3(),normal=new Vector3();
  const at=(x:number,z:number)=>MathUtils.euclideanModulo(n*Math.atan2(x,z-.026)/tau,n);
  for(let i=0;i<p.count;i++) {
    if(chart.getW(i)!==Piece.Shirt || p.getY(i)<1.431) continue;
    v.fromBufferAttribute(p,i);
    if(Math.hypot(v.x,v.z-.026)>.104) continue;
    const d=body(v,normal);
    if(!Number.isFinite(d) || Math.abs(normal.y)>.69) continue;
    const row=Math.round(at(v.x,v.z))%n;
    distance[row]=Math.min(distance[row]!,Math.max(0,d-.0064));
    weight[row]=1;
  }
  const pull=new Float32Array(n+1);
  for(let i=0;i<n;i++) {
    let value=0,total=0;
    for(let j=-3;j<=3;j++) {
      const r=(i+j+n)%n;
      if(!weight[r]) continue;
      const f=1/(1+j*j);
      value+=f*distance[r]!;total+=f;
    }
    if(total) pull[i]=Math.min(.015,value/total);
  }
  pull[n]=pull[0]!;
  for(let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i);
    const r=Math.hypot(v.x,v.z-.026);
    if(v.y<1.398 || r>.147 || r<.021) continue;
    const a=at(v.x,v.z),j=Math.floor(a);
    const lead=smooth(v.z,.051,.103);
    const taper=1-smooth(r,.089,.147);
    const rise=smooth(v.y,1.408,1.511-.041*lead);
    const s=1-lerp(pull[j]!,pull[j+1]!,a-j)*rise*taper/r;
    p.setXYZ(i,v.x*s,v.y,.026+(v.z-.026)*s);
  }
}

// A tie is cut to the collar. Sizing up a jacket should not widen the
// blade with the chest. Measure both hems at closely spaced stations,
// easing the transition to the section held under the coat fronts.
function gradeTie(g:BufferGeometry,blade:number[],base:number) {
  const p=g.getAttribute("position");
  const low=new Float32Array(35).fill(1),high=new Float32Array(35).fill(-1);
  const scale=new Float32Array(35),center=scale.slice();
  for(const i of blade) {
    const row=clamp(Math.round(125*(base-p.getY(i))),0,34);
    low[row]=Math.min(low[row]!,p.getX(i));
    high[row]=Math.max(high[row]!,p.getX(i));
  }
  for(let i=0;i<scale.length;i++) {
    const t=i*.008;
    const width=.0255+.014*smooth(t,0,.033)+.015*smooth(t,.025,.122)+.009*smooth(t,.137,.217);
    let span=0,mid=0,total=0;
    for(let j=Math.max(0,i-2);j<=Math.min(34,i+2);j++) {
      const a=low[j]!,b=high[j]!;
      if(b-a<.015) continue;
      const w=3-Math.abs(i-j);
      span+=w*(b-a);
      mid+=w*(b+a)*.5;
      total+=w;
    }
    const free=smooth(t,.002,.042)*(1-smooth(t,.193,.249));
    scale[i]=total ? lerp(1,Math.min(1,width*total/span),free) : 1;
    center[i]=mid/(total||1);
  }
  for(const i of blade) {
    const t=base-p.getY(i),u=clamp(125*t,0,33.999),j=Math.floor(u);
    const at=lerp(center[j]!,center[j+1]!,u-j);
    const span=lerp(scale[j]!,scale[j+1]!,u-j);
    const press=.0073*smooth(t,.004,.044)*(1-smooth(t,.073,.148));
    p.setX(i,at+span*(p.getX(i)-at));
    p.setZ(i,p.getZ(i)-press);
  }
}

// The knot and blade are separate pieces. Keep the top of the blade
// inside the turn of the knot. Give it a central dimple, asymmetric
// underfolds and a gradual taper extending toward the waist.
function necktie(g:BufferGeometry,id:number) {
  if(id>2) return;
  const p=g.getAttribute("position"),chart=g.getAttribute("panelCut"),uv=g.getAttribute("uv");
  const knot:number[]=[],blade:number[]=[];
  const extent=new Box3(),point=new Vector3();
  for(let i=0;i<p.count;i++) if(chart.getW(i)===Piece.Tie) {
    if(uv.getY(i)<(id===2 ? .10 : .0755)) {
      knot.push(i);
      extent.expandByPoint(point.fromBufferAttribute(p,i));
    } else blade.push(i);
  }
  if(!knot.length || !blade.length) return;
  const center=extent.getCenter(point).x,top=extent.max.y,base=extent.min.y;
  const width=(extent.max.x-extent.min.x)*.5;
  if(width<.01 || top-base<.016) return;
  for(const i of knot) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const t=clamp((top-y)/(top-base),0,1);
    const u=clamp((x-center)/width,-1,1);
    const front=smooth(z,extent.min.z-.002,extent.min.z+.008+.009*t);
    const crown=(1-u*u)*(.53+.47*Math.sin(t*Math.PI));
    const span=lerp(.934,.78,smooth(t,.17,.85))-.097*(1-smooth(t,0,.24));
    const drop=(.0047*(1-u*u)+.0015*u)*(1-t)-.0016*t;
    chart.setW(i,Piece.Knot);
    const bow=(.0079*crown+.0028*(1-t)+.0021)*smooth(t+.16,0,.372);
    p.setXYZ(i,center+(x-center)*span,y+drop,z+front*bow);
  }
  for(const i of blade) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const t=base-y;
    const mid=center-.0024*smooth(t,.004,.054);
    const u=x-mid;
    const pinch=smooth(t,-.008,.026)*(1-smooth(t,.071,.153));
    const flare=1-smooth(t,.141,.214);
    const scale=1-.165*pinch-.125*flare+.087*(1-smooth(t,.008,.071));
    const dimple=Math.exp(-(((u+.0019)*115)**2));
    const roll=(1-smooth(t,.018,.091))*(.0047-.0061*dimple);
    const drift=.0021*Math.sin(23*t)*smooth(t,.032,.111);
    const underlap=smooth(t,.012,.042)*(1-smooth(t,.069,.096));
    const facing=id<2 ? .0049*smooth(t,.034,.081)+.0069*underlap : 0;
    p.setXYZ(i,mid+scale*u+drift,y+.003*(1-smooth(t,0,.028)),z+roll+.0018*flare-facing);
  }
  if(id===2) {
    gradeTie(g,blade,base);
    setBlade(g,blade,base);
  }
}

export function fitNeckwear(g:BufferGeometry,id:number,body:Envelope) {
  stand(g,body);
  necktie(g,id);
  const p=g.getAttribute("position"),warp=g.getAttribute("warp");
  g.getAttribute("cutPosition").array.set(p.array);
  for(let i=0;i<p.count;i++) if(p.getY(i)>1.12)
    warp.setXYZ(i,p.getX(i),p.getZ(i)-.025,1.24-p.getY(i));
}

// Capture shallow relief between the overlapping layers in the fitted
// pose. A front depth image records the highest crossing of each panel.
// Compare neighbouring samples to the tangent at the receiving point
// so that a sloping chest alone does not darken the material.
export function facingShade(g:BufferGeometry) {
  const p=g.getAttribute("position"),n=g.getAttribute("normal"),chart=g.getAttribute("panelCut");
  const step=.002,width=213,height=292;
  const left=-.212,low=1.006;
  const depth=cover(g,left,low,width,height,step);
  const stencil=Array.from({length:32},(_,i)=>{
    const r=[2,4,7,11][i>>3]!,a=tau*i/8+(i>>3)*.37;
    return [Math.round(r*Math.cos(a)),Math.round(r*Math.sin(a)),r*step] as const;
  });
  for(let i=0;i<p.count;i++) {
    const x=(p.getX(i)-left)/step,y=(p.getY(i)-low)/step,z=p.getZ(i);
    if(x<12 || x>=width-12 || y<12 || y>=height-12 || z<.022) continue;
    const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
    if(nz<=.075) continue;
    let sum=0;
    for(const [dx,dy,r] of stencil) {
      const u=Math.round(x)+dx,v=Math.round(y)+dy;
      const dz=depth[u+width*v]!-z;
      const rise=dz*nz+step*(nx*(u-x)+ny*(v-y));
      if(rise<.0004) continue;
      sum+=smooth(rise,.0004,r*.55+.003)*(1-smooth(dz,.024,.054));
    }
    const shade=smooth(nz,.075,.39)*smooth(z,.022,.064)*clamp(sum/15,0,1);
    // The integer holds the piece type. Keep the fitted obscurance
    // below half a tag so linear interpolation cannot change the type.
    chart.setW(i,chart.getW(i)+.375*shade);
  }
}
