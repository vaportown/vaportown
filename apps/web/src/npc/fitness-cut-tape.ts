import { Float32BufferAttribute, MathUtils, Vector3, type BufferGeometry, type Skeleton } from "three";
import { legSegments } from "./fitness-knee-light";
import { sleeveAxis } from "./fitness-panels";
import type { Pattern } from "./fitness-patterns";

const {smoothstep:smooth,lerp,clamp}=MathUtils;
const {abs,min,max,hypot,round,PI}=Math;
const tau=2*PI;

// Grade the tape on the finished garment, after the hem and cuff
// adjustments. A single solid colour can then be replaced in the
// viewer without recalculating the fall of the cloth.
export function trimPins(g:BufferGeometry,skeleton:Skeleton,pattern:Pattern) {
  const pos=g.getAttribute("position");
  const pins=new Float32BufferAttribute(new Float32Array(4*pos.count),4);
  g.setAttribute("trimPin",pins);
  const {bones,boneInverses}=skeleton;
  const q=new Vector3();
  const {cut}=pattern;
  const trunk=cut==="shirt" || cut==="jacket" || cut==="tee";
  if(trunk) {
    const joint=(name:string)=>new Vector3().setFromMatrixPosition(
      boneInverses[bones.findIndex(b=>b.name===name)]!.clone().invert());
    const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
    const arm=bones.map(b=>/Arm|Hand/.test(b.name));
    for(const sign of [-1,1]) {
      const side=sign>0 ? "Left" : "Right";
      const axis=sleeveAxis(joint(side+"Arm"),joint(side+"ForeArm"),joint(side+"Hand"));
      if(!axis) continue;
      let end=0;
      const selected:number[]=[];
      for(let i=0;i<pos.count;i++) {
        if(pos.getX(i)*sign<.135) continue;
        let support=0;
        for(let k=0;k<4;k++) if(arm[ids.getComponent(i,k)]) support+=weights.getComponent(i,k);
        if(support<.127) continue;
        const s=axis.station(q.fromBufferAttribute(pos,i));
        const r=axis.at(s).origin.distanceTo(q);
        if(s<(pattern.shape==="bodice" ? -.029 : .021) || r>.247) continue;
        selected.push(i);
        end=max(end,s);
        pins.setXYZW(i,s,0,0,-smooth(support,.127,.593));
      }
      if(pattern.shape!=="bodice") {
        for(const i of selected) pins.setX(i,end-pins.getX(i));
        continue;
      }
      // An opening is cut at an angle to the upper arm. Register
      // each sector on its own rim to keep the turn parallel to it.
      const n=32;
      const hem=new Float32Array(n);
      const at=new Float32Array(selected.length);
      for(let j=0;j<selected.length;j++) {
        const i=selected[j]!,s=pins.getX(i);
        const frame=axis.at(s);
        q.fromBufferAttribute(pos,i).sub(frame.origin);
        const t=n+n*Math.atan2(q.dot(frame.front),q.dot(frame.side))/tau;
        at[j]=t;
        if(s<.084 || pins.getW(i)>-.85) continue;
        const cell=round(t);
        for(let k=-2;k<=2;k++) {
          const c=(cell+k)%n;
          hem[c]=max(hem[c]!,s-.0014*abs(t-cell-k));
        }
      }
      const row=hem.slice();
      for(let k=0;k<n;k++) {
        const a=hem[(k+n-1)%n]||end,b=hem[k]||end,c=hem[(k+1)%n]||end;
        row[k]=.273*(a+c)+.454*b;
      }
      for(let j=0;j<selected.length;j++) {
        const i=selected[j]!,t=at[j]!,k=Math.floor(t);
        const local=lerp(row[k%n]!,row[(k+1)%n]!,t-k);
        pins.setX(i,max(0,local-pins.getX(i)));
      }
    }
    return;
  }
  const leg=cut==="trousers" || cut==="shorts" || cut==="one-piece";
  const legs=legSegments(skeleton);
  const columns=48;
  const low=new Float32Array(leg ? 2*columns : columns).fill(1.1);
  const closest=new Int16Array(pos.count).fill(-1);
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(y>1.074 || abs(x)>.629) continue;
    const n=Number(x<0),sign=x<0 ? -1 : 1;
    let u=x,v=z-.025;
    if(leg) {
      const {hip,knee,ankle}=legs[n]!;
      const a=y>knee.y ? hip : knee,b=y>knee.y ? knee : ankle;
      q.lerpVectors(b,a,clamp((y-b.y)/(a.y-b.y),0,1));
      u-=q.x;
      v=z-q.z;
    }
    const r=max(.015,hypot(u,v));
    const dir=Math.atan2(u,v);
    const col=(columns+round(dir*columns/tau))%columns;
    const start=leg ? columns*n : 0;
    const k=start+col;
    for(let j=-1;j<=1;j++) {
      const id=start+(col+columns+j)%columns;
      low[id]=min(low[id]!,y+.0014*abs(j));
    }
    closest[i]=k;
    const side=smooth(sign*u/r,.422,.782)*(1-smooth(y,1.022,1.073));
    const stripe=.958*v-.286*sign*u;
    pins.setXYZW(i,y,stripe,side,1);
  }
  for(let i=0;i<pos.count;i++) {
    const j=closest[i]!;
    if(j<0) continue;
    const x=j%columns,k=j-x;
    const left=low[k+(x+columns-1)%columns]!,right=low[k+(x+1)%columns]!;
    const edge=lerp(low[j]!,(left+right)*.5,.314);
    pins.setX(i,pins.getX(i)-edge);
  }
}
