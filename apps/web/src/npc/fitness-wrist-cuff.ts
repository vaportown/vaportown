import { wristRoom } from "./fitness-jewelry-size";
import type { Jewelry } from "./fitness-jewelry-presets";
import { MathUtils, Vector4, type BufferGeometry } from "three";
import { along, forearmStation, radial, side as lateral } from "./fitness-forearm";
import { fabrics } from "./fitness-fabric-presets";

type Station={i:number;u:number;y:number;z:number;r:number};

// Compare the two surfaces after shortening. The new cloth station can
// sit over a wider part of the muscle. Work in the forearm frame, with
// the same mirrored coordinates on each arm.
function sections(g:BufferGeometry,side:number) {
  const p=g.getAttribute("position"),points:Station[]=[];
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),height=p.getY(i),depth=p.getZ(i);
    if(x*side<.267 || height>1.295) continue;
    const u=forearmStation(x,height,depth);
    if(u<-.246 || u>.002) continue;
    const a=side*x-.48022,b=height-1.07843,c=depth-.19063;
    const y=a*radial[0]+b*radial[1]+c*radial[2];
    const z=a*lateral[0]+b*lateral[1]+c*lateral[2];
    const r=Math.hypot(y,z);
    if(r>.009 && r<.112) points.push({i,u,y,z,r});
  }
  return points;
}

function sleeveClearance(g:BufferGeometry,skin:BufferGeometry,side:number) {
  const cloth=sections(g,side),arm=sections(skin,side);
  const pressure:(Station & {depth:number})[]=[];
  const boundary=new Float64Array(cloth.length);
  const fade=(u:number)=>MathUtils.smoothstep(u,-.226,-.179)*(1-MathUtils.smoothstep(u,-.054,-.02));
  for(let j=0;j<cloth.length;j++) {
    const a=cloth[j]!;
    if(!fade(a.u)) continue;
    // The longitudinal penalty bridges sparse skin samples without
    // projecting the thick upper forearm onto the wrist.
    let radius=0;
    const ny=a.y/a.r,nz=a.z/a.r;
    for(let k=0;k<arm.length;k++) {
      const b=arm[k]!;
      const h=a.u-b.u;
      if(Math.abs(h)<.045) radius=Math.max(radius,ny*b.y+nz*b.z-h*h/.165);
    }
    // The imported sleeve travels as far as the brachioradialis
    // under load. Allow for the bend of that muscle between sparse
    // fit samples, with no added thickness near the opening.
    radius+=.0032*(1-MathUtils.smoothstep(a.u,-.181,-.125));
    boundary[j]=radius;
    const depth=Math.min(.009,radius+.001-a.r);
    if(depth>0) pressure.push({...a,depth});
  }
  // Move the lining and nearby outer folds together. A pointwise
  // projection would flatten the cloth against the skin.
  const p=g.getAttribute("position");
  const controls=new Float32Array(6*cloth.length);
  let count=0;
  for(let j=0;j<cloth.length;j++) {
    const {i,u,y,z,r}=cloth[j]!;
    const contact=fade(u);
    if(!contact) continue;
    let amount=-.001;
    for(const b of pressure) {
      const du=u-b.u,dy=y-b.y,dz=z-b.z;
      amount=Math.max(amount,b.depth-2.4*du*du-13*(dy*dy+dz*dz));
    }
    const shift=contact*(amount<.001 ? 250*(amount+.001)**2 : amount);
    const dx=side*(y*radial[0]+z*lateral[0])/r;
    const dy=(y*radial[1]+z*lateral[1])/r;
    const dz=(y*radial[2]+z*lateral[2])/r;
    const x0=p.getX(i)+shift*dx,y0=p.getY(i)+shift*dy,z0=p.getZ(i)+shift*dz;
    p.setXYZ(i,x0,y0,z0);
    const travel=Math.max(0,r+shift-boundary[j]!-.001);
    if(travel>=.024) continue;
    controls[count++]=i;
    controls[count++]=dx;
    controls[count++]=dy;
    controls[count++]=dz;
    controls[count++]=dx*x0+dy*y0+dz*z0-travel;
    controls[count++]=contact;
  }
  // The panel solve can carry a well-fitted sleeve back through the
  // forearm. Preserve tangential motion and outward folds. Intercept
  // only the inward component that exhausts the measured clearance.
  const limits=controls.subarray(0,count);
  return ()=>{
    for(let k=0;k<limits.length;k+=6) {
      const i=limits[k]!,dx=limits[k+1]!,dy=limits[k+2]!,dz=limits[k+3]!;
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const d=limits[k+4]!-(x*dx+y*dy+z*dz);
      if(d<=0) continue;
      const correction=limits[k+5]!*.92*d*d/(d+.0007);
      p.setXYZ(i,x+correction*dx,y+correction*dy,z+correction*dz);
    }
  };
}

// Measure each finished sleeve along the wearer's forearm. A slanted
// opening can project past the wrist on only one side of the arm.
// Take up excess length gradually above the cuff, preserving the turned
// edge, the slope of the opening, and the spacing of the last buttons.
export function sleeveLength(g:BufferGeometry,skin:BufferGeometry,wear?:Jewelry) {
  const p=g.getAttribute("position");
  const project=([1,-1] as const).map(side=>{
    let end=-Infinity;
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i);
      if(side*x>.34 && y<1.22) end=Math.max(end,forearmStation(x,y,p.getZ(i)));
    }
    const retreat=wristRoom(wear,side===1 ? 0 : 1);
    const reduction=retreat ? MathUtils.clamp(end+retreat,0,.102) : MathUtils.clamp(end-.004,0,.056);
    if(reduction) for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(side*x<.29 || y>1.275) continue;
      const u=forearmStation(x,y,z);
      const amount=reduction*(retreat ? MathUtils.smoothstep(u,-.219,end-.035) :
        MathUtils.smoothstep(u,-.181,-.017));
      if(!amount)continue;
      let dx=0,dy=0,dz=0;
      if(retreat && u>-.209 && u<end-.029) {
        // The turned edge stays intact. Ease spare length into the
        // forearm upstream of it with two shallow oblique folds.
        const a=side*x-.48022,b=y-1.07843,c=z-.19063;
        const angle=Math.atan2(a*lateral[0]+b*lateral[1]+c*lateral[2],
          a*radial[0]+b*radial[1]+c*radial[2]);
        const gather=MathUtils.smoothstep(u,-.209,-.123)*(1-MathUtils.smoothstep(u,end-.091,end-.029));
        const shift=.068*reduction*gather*(.59+.41*Math.cos(126*(u-end)+1.46*Math.sin(angle)));
        const q=shift/Math.max(.014,Math.hypot(a-u*along[0],b-u*along[1],c-u*along[2]));
        dx=q*side*(a-u*along[0]);dy=q*(b-u*along[1]);dz=q*(c-u*along[2]);
      }
      p.setXYZ(i,x-side*amount*along[0]+dx,y-amount*along[1]+dy,z-amount*along[2]+dz);
    }
    return sleeveClearance(g,skin,side);
  });
  p.needsUpdate=true;
  return ()=>{for(const fit of project) fit();};
}

// Local model for the last third of a sleeve. Let the wrist turn inside
// the cuff. A wider opening and a slick lining transmit less of the roll.
// The final two lengths are radial clearance at full roll and sleeve
// retraction per radian of wrist flexion, both in metres.
export function cuffFit() {
  const fit={value:new Vector4()};
  return {
    fit,
    set(fabric:number,ease:number,fitted=false) {
      const f=fabrics[fabric]!.response;
      const grip=Math.min(1,Math.max(0,f.friction*1.16));
      const tight=fitted ? 1 : [.53,.79,.33,.08][ease]!;
      const contact=.64*tight+.36*grip;
      const supple=1/(1+.16*f.flexion);
      if(fitted) fit.value.set(.917+.054*grip,.976+.016*supple,.00262-.00049*grip,.00142-.00058*supple);
      else fit.value.set(.746+.173*contact,.851+.102*supple,
        .00355-.00125*contact,.0064-.0026*supple);
    },
  };
}
