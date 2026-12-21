import { MathUtils, Matrix4, Vector3, type BufferGeometry, type Skeleton } from "three";
import { lapSurface } from "./fitness-sew-lap";
import { waistPalette, type LapPose } from "./fitness-lap";

const {atan2,hypot,max,min,abs,floor}=Math;
const {smoothstep:smooth,clamp}=MathUtils;
const columns=52,rows=39,low=.54,step=.015;
const count=rows*columns;
const cell=(i:number,j:number)=>j*columns+(i+columns)%columns;
const angle=(x:number,z:number)=>atan2(x,z-.025)*columns/(2*Math.PI)+columns*.5;
export type HemSource={geometry:BufferGeometry;free:boolean;trousers?:boolean};

// Moving leg panels need two distinct contact frames. The inner
// trousers follow two independent thighs, but the outer facing spans
// their gap. It cannot be skinned to two opposing bone transforms in
// the middle of a step. Compare the posed surfaces and transport the
// excess along the facing normal before returning to the cut frame.
export function hemContact(g:BufferGeometry,skeleton:Skeleton,under:HemSource[],pose:LapPose,tierEnds:readonly number[]=[]) {
  const {bones,boneInverses}=skeleton;
  const pelvis=bones.findIndex(b=>b.name==="Hips");
  const inverse=new Matrix4();
  const palette=waistPalette(skeleton,pose);
  const rest=g.getAttribute("cutPosition"),pos=g.getAttribute("position");
  // A flared panel can extend past the width of a torso query.
  // Keep both sides of the same pleat in the contact field.
  const cloth=palette.select(g,low,true,tierEnds.length ? Infinity : undefined);
  const radius=new Float32Array(count).fill(Infinity);
  const outside=new Int32Array(count).fill(-1);
  const monitors:number[]=[];
  const values=new Float32Array(count),temp=values.slice();
  const receivers:number[]=[],corners:number[]=[],mix:number[]=[];
  for(const {id} of cloth.points) {
    const x=rest.getX(id),y=rest.getY(id),z=rest.getZ(id);
    if(y>1.097 || y<low+.001) continue;
    const r=hypot(x,z-.025);
    const s=angle(x,z),h=(y-low)/step,a=floor(s),b=floor(h);
    if(r<.057) continue;
    receivers.push(id);
    for(let j=b;j<=b+1;j++) for(let i=a;i<=a+1;i++) {
      const key=cell(i,j);
      const w=(1-abs(s-i))*(1-abs(h-j));
      const score=r+.016*(1-w);
      if(radius[key]!>score) {
        if(outside[key]===-1) monitors.push(key);
        outside[key]=id;
        radius[key]=score;
      }
      corners.push(key);
      mix.push(w);
    }
  }
  if(!receivers.length) return;
  const support=under.map(({geometry,free,trousers})=>{
    const lining=palette.select(geometry,low-.024,free);
    const cut=geometry.getAttribute("cutPosition")??geometry.getAttribute("position");
    const inmost=new Int32Array(count).fill(-1);
    const maximum=new Float32Array(count);
    for(const {id} of lining.points) {
      const x=cut.getX(id),h=cut.getY(id),z=cut.getZ(id);
      if(h>1.11) continue;
      const s=angle(x,z),v=(h-low)/step,r=hypot(x,z-.025);
      if(r<.042) continue;
      const i=floor(s),j=floor(v);
      for(let b=max(0,j);b<=min(rows-1,j+1);b++) for(let a=i;a<=i+1;a++) {
        const key=cell(a,b),score=r-.008*((a-s)**2+(b-v)**2);
        if(outside[key]!<0 || maximum[key]!>=score) continue;
        maximum[key]=score;
        inmost[key]=id;
      }
    }
    return {lining,inmost,lap:trousers ? lapSurface(geometry,true) : undefined};
  });
  const current=new Vector3(),inside=new Vector3();
  const trousers=support.find(s=>s.lap);
  const belt=tierEnds[0]??0;
  const layered=tierEnds.length>2 || belt>0;
  // The front of a buckle or a stay tilts up as one piece. Applying
  // a different lift to each tiny facet can fold the lower edge back
  // on itself. Let the sides and loose ties move independently.
  const band=new Float32Array(belt);
  if(belt) {
    const trim=g.getAttribute("border");
    for(const {id} of cloth.points) if(id<belt)
      band[id]=smooth(rest.getZ(id),-.066,.085)*(1-smooth(trim.getW(id),.25,.8))*
        (1-smooth(rest.getY(id),1.14,1.17));
  }
  const legs=trousers || layered ? ["Left","Right"].map(side=>({
    hip:bones.find(b=>b.name===side+"UpLeg")!,
    knee:bones.find(b=>b.name===side+"Leg")!,
  })) : [];
  // Recover the moving lap plane from the currently posed femora,
  // including stride, instead of presuming a given animation phase.
  function lapTilt() {
    let tilt=0;
    for(const {hip,knee} of legs) {
      current.setFromMatrixPosition(knee.matrixWorld).applyMatrix4(inverse);
      inside.setFromMatrixPosition(hip.matrixWorld).applyMatrix4(inverse);
      current.sub(inside);
      tilt=max(tilt,atan2(current.z,-current.y));
    }
    return clamp(.247+.68*tilt,.247,1.163);
  }
  const dx=new Float32Array(rest.count),dz=dx.slice();
  for(const id of receivers) {
    const x=rest.getX(id),z=rest.getZ(id)-.025;
    const fall=1-smooth(rest.getY(id),.966,1.097);
    const r=hypot(x,z);
    dx[id]=fall*x/r;
    dz[id]=fall*z/r;
  }
  // A raised contact at a belt buckle or at the leading knee props
  // up the neighbouring centimetres of fabric as well.
  function spread(passes:number,warp:number,weft:number) {
    for(let pass=0;pass<passes;pass++) {
      for(const key of monitors) {
        const c=key%columns;
        const l=values[c===0 ? key+columns-1 : key-1]!;
        const r=values[c+1===columns ? key-columns+1 : key+1]!;
        const a=values[key-columns]??0,b=values[key+columns]??0;
        temp[key]=max(values[key]!-.00038,.221*(l+r+a+b)+.116*values[key]!,
          max(a,b)-warp,max(l,r)-weft);
      }
      values.set(temp);
    }
  }
  function padAt(i:number) {
    let pad=0;
    for(let k=i*4;k<i*4+4;k++) pad+=mix[k]!*values[corners[k]!]!;
    return pad;
  }
  const travel=new Float32Array(receivers.length);
  const sweep=travel.slice(),feather=travel.slice();
  const front:number[]=[];
  if(trousers || layered) for(let i=0;i<receivers.length;i++) {
    const id=receivers[i]!,z=rest.getZ(id),h=rest.getY(id);
    const gain=smooth(z,.009,.082)*(1-smooth(h,.986,1.071));
    if(!gain) continue;
    front.push(i);
    feather[i]=gain;
    sweep[i]=tierEnds.length ? smooth(z,.006,.082)*(1-smooth(h,1.013,1.073)) : smooth(z,.016,.096)*(1-smooth(h,.966,1.06));
  }
  const tiers:{lap:ReturnType<typeof lapSurface>;targets:number[]}[]=[];
  for(let k=1;k<tierEnds.length;k++) {
    const start=tierEnds[k-1]!,next=tierEnds[k]!,end=tierEnds[k+1];
    // The belt is drafted first, but any flounce folded onto the
    // lap can lift the lower edge of the belt over it.
    const targets=front.filter(i=>end===undefined ? receivers[i]!<belt :
      receivers[i]!>=next && receivers[i]!<end);
    if(targets.length) tiers.push({lap:lapSurface(g,true,id=>id>=start && id<next),targets});
  }
  return ()=>{
    inverse.multiplyMatrices(bones[pelvis]!.matrixWorld,boneInverses[pelvis]!).invert();
    palette.update(inverse);
    for(const key of monitors) {
      const id=outside[key]!;
      current.copy(cloth.articulated(id));
      let pad=0;
      for(const {lining,inmost} of support) {
        const i=inmost[key]!;
        if(i<0) continue;
        inside.copy(lining.articulated(i)).sub(current);
        const shift=cloth.displace(inside.x,inside.y,inside.z);
        const distance=dx[id]!*shift.x+dz[id]!*shift.z;
        // Neighbouring folds can lie far apart along the warp after
        // flexion. Only their component across this contact plane
        // can apply pressure to a point on the other side of the seam.
        const lateral=max(0,shift.lengthSq()-distance*distance);
        pad=max(pad,distance+.010-.302*max(0,Math.sqrt(lateral)-.023));
      }
      values[key]=clamp(pad,0,.098);
    }
    spread(4,.0076,.0096);
    for(let i=0;i<receivers.length;i++) {
      const pad=padAt(i);
      if(pad<1.e-6) continue;
      const id=receivers[i]!;
      pos.setXYZ(id,pos.getX(id)+pad*dx[id]!,pos.getY(id),pos.getZ(id)+pad*dz[id]!);
    }
    // A leg can sweep under an entirely different part of the cloth
    // on rising. A second projection in the posed lap frame removes
    // these contacts, including those between the original fit rays.
    if(!front.length) return;
    const tilt=lapTilt();
    if(trousers?.lap) project(trousers.lap,trousers.lining.articulated,tilt,front,.011);
    // A small layer higher on the waist reaches the thigh later. Give
    // it the already lifted panel as its support, in sewing order.
    for(const {lap,targets} of tiers) project(lap,cloth.articulated,tilt,targets,.008);
  };
  function project(lap:ReturnType<typeof lapSurface>,read:(i:number)=>Vector3,tilt:number,targets:number[],clearance:number) {
    const up=Math.sin(tilt),forward=Math.cos(tilt);
    lap.update(read,tilt);
    values.fill(0);
    let pressed=false,bandLift=0;
    for(const i of targets) {
      const id=receivers[i]!;
      current.copy(cloth.articulated(id));
      lap.project(inside.copy(current),clearance,sweep[i]!);
      inside.sub(current);
      const d=travel[i]=up*inside.y+forward*inside.z;
      if(d<1.e-6) continue;
      pressed=true;
      if(id<belt && band[id]!>.999) bandLift=max(bandLift,d);
      for(let j=4*i;j<4*i+4;j++) {
        const k=corners[j]!;
        values[k]=max(values[k]!,d-.0052*(1-mix[j]!));
      }
    }
    if(!pressed) return;
    // Carry the lift into adjacent courses. Preserve the actual
    // contact at each point, even on the return of a turned edge.
    spread(6,.005,.0061);
    if(bandLift) for(let id=0;id<belt;id++) if(band[id]) lift(id,bandLift*band[id]!);
    for(const i of targets) {
      const id=receivers[i]!;
      const carried=id<belt ? bandLift*band[id]! : 0;
      const rise=max(travel[i]!,padAt(i)*feather[i]!)-carried;
      if(rise>1.e-6) lift(id,rise);
    }
    function lift(id:number,rise:number) {
      cloth.articulated(id);
      const d=cloth.displace(0,rise*up,rise*forward);
      pos.setXYZ(id,pos.getX(id)+d.x,pos.getY(id)+d.y,pos.getZ(id)+d.z);
    }
  }
}
