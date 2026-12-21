import { MathUtils, Vector3, type Matrix4 } from "three";
import { toteBounds } from "./fitness-crate";

// Sections caught between the chin and a carried tote approach it
// from above or behind. Continue the lid around its rear rim, so a
// falling tip slides toward the wearer before turning downward again.
export function toteContact() {
  const up=new Vector3(),back=new Vector3(),right=new Vector3();
  const normal=new Vector3(),slide=new Vector3(),v=new Vector3();
  let y=0,z=0,x=0,pressure=0;
  const {top,rear,bottom,front,right:half}=toteBounds;
  function set(matrix:Matrix4) {
    const m=matrix.elements;
    up.set(m[1],m[5],m[9]).normalize();
    back.set(-m[2],-m[6],-m[10]).normalize();
    right.set(m[0],m[4],m[8]).normalize();
    y=m[13]-top;
    z=rear-m[14];
    x=m[12];
    pressure=0;
  }
  const r=.0179;
  function edge(u:number,b:number) {
    const sum=Math.sqrt((u-b)**2+r*r);
    const a=.5+.5*(u-b)/sum;
    normal.copy(up).multiplyScalar(a).addScaledVector(back,1-a);
    slide.copy(up).multiplyScalar(a-1).addScaledVector(back,a);
    return .5*(u+b+sum);
  }
  function relief(p:Vector3,u:number,b:number) {
    const outside=Math.max(Math.abs(p.dot(right)+x)-half,bottom-top-u,rear-front-b);
    return MathUtils.smoothstep(outside,.019,.139)*.25;
  }
  // Distance between the rim and each fitted chest capsule. Project
  // along the width of the lid, then measure the remaining gap.
  function chest(a:Vector3,d:Vector3,radius:number) {
    const u=up.dot(a)+y,b=back.dot(a)+z,du=up.dot(d),db=back.dot(d);
    const t=MathUtils.clamp(-(u*du+b*db)/(du*du+db*db+1.e-9),0,1);
    const gap=Math.hypot(u+t*du,b+t*db)-radius;
    pressure=Math.max(pressure,1-MathUtils.smoothstep(gap,.013,.074));
  }
  function roll(p:Vector3,tangent:Vector3,side:number) {
    const u=up.dot(p)+y,b=back.dot(p)+z;
    if(u>.184 || b>.184) return;
    // The gap closes briefly on the way down. Start the parting
    // above the lid, before a lock could snap across the sternum in
    // search of the shorter route around the opposite corner.
    if(pressure && side) {
      const carry=pressure*(1-MathUtils.smoothstep(Math.max(u,b),.028,.174))*
        MathUtils.smoothstep(Math.min(u,b),-.086,-.017);
      const at=right.dot(p)+x;
      const sign=Math.sign(side);
      const drift=Math.min(1.32,Math.max(-.4,(.192-sign*at)*15.5));
      const push=drift*tangent.length()-sign*right.dot(tangent);
      if(push>0) tangent.addScaledVector(right,sign*push*carry);
    }
    // At a near-normal landing the tangential velocity alone cannot
    // decide which way to slide. Guide the turn toward the rear edge.
    const depth=edge(u,b)+relief(p,u,b);
    if(depth>.117) return;
    const carry=1-MathUtils.smoothstep(depth,.012,.117);
    const advance=.74*tangent.length()-tangent.dot(slide);
    if(advance>0) tangent.addScaledVector(slide,carry*advance);
  }
  // The smoothed maximum of the top and rear clearances is convex.
  // Its tangent plane supports the entire link, including the case
  // where both ends are outside but the middle passes through the rim.
  function bound(p:Vector3,parent:Vector3,length:number,radius:number,out:Vector3) {
    const margin=.0128+.82*radius;
    const u=up.dot(p)+y,b=back.dot(p)+z;
    if(u>=margin+length || b>=margin+length) return -1;
    const a=up.dot(parent)+y,c=back.dot(parent)+z;
    if(Math.min(a,u)>=margin || Math.min(b,c)>=margin) return -1;
    const gap=margin-relief(p,u,b);
    const middle=edge(.5*(a+u),.5*(b+c));
    let height=middle-.5*normal.dot(v.subVectors(p,parent));
    if(height<gap) height=edge(a,c);
    const scale=normal.length();
    out.copy(normal).divideScalar(scale);
    return MathUtils.clamp((gap-height)/(length*scale),-1,1);
  }
  function project(p:Vector3,parent:Vector3,length:number,radius:number) {
    const limit=bound(p,parent,length,radius,normal);
    if(limit<=-1) return 0;
    const depth=limit-v.subVectors(p,parent).dot(normal)/length;
    if(depth<1.e-7) return 0;
    v.projectOnPlane(normal);
    if(v.lengthSq()<1.e-14) v.copy(slide);
    p.copy(parent).addScaledVector(normal,length*limit)
      .addScaledVector(v.normalize(),length*Math.sqrt(1-limit*limit));
    return Math.min(1,depth);
  }
  return {set,project,roll,bound,chest};
}
