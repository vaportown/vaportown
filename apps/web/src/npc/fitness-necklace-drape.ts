import { MathUtils, Vector3 } from "three";
import type { RigPath } from "./fitness-inertia";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import { swing } from "./fitness-jewelry-swing";
import type { Impact } from "./fitness-impact";
import { incline, type necklaceSupport } from "./fitness-necklace-support";
import type { Profile } from "./roster";

const {smoothstep,clamp}=MathUtils;
const {PI,sin,cos,max,min,abs}=Math;
type Support=ReturnType<typeof necklaceSupport>;

const half=54,last=2*half;
function route(support:Support,profile:Profile,gap:number,clearance:number,extra:number,loaded:boolean) {
  const points=Array.from({length:last+1},()=>new Vector3());
  const touch=points.map(()=>new Vector3());
  const wall=points.map(()=>new Vector3()),normal=points.map(()=>new Vector3());
  const contour=points.map(()=>new Vector3()),rays=points.map(()=>new Vector3());
  const nearby=new Vector3(),tangent=new Vector3(),q=new Vector3(),distance=new Float64Array(last+1);
  // Seat the rear arc on the neck and the longer front arc on the
  // garment. A load at the centre moves the curvature into the bail.
  const seat=support.rise;
  const drop=seat-(support.collar ? 1.48 : 1.466);
  // The articulated plates turn through a smaller angle per join
  // than a fine cable. Grade the bend through a few more contacts.
  const resistance=[0,.04,.12,.1,.36,.52,.25,.1,.96,.04][profile.necklace]!;
  const passes=3+Math.floor(4*resistance);
  const margin=[0,.00175,.00183,.00202,.00151,.00154,.00135,.00155,.00112,.00155][profile.necklace]!;
  const split=.504,join=Math.ceil(half*split);
  const courses=points.map((_,i)=>{
    const progress=min(i,last-i)/half;
    const front=min(1,progress/split);
    const tail=max(0,(progress-split)/(1-split));
    const turn=1.012*front+(PI-1.012)*tail;
    return {
      theta:i<half ? turn : -turn,h:0,angle:0,
      end:1-smoothstep(turn,.02,1.41),
      tilt:.74*(1-smoothstep(turn,.45,1.33)),
      sag:1-(loaded ? .67*front+.33*front*front : front*front),
      give:(loaded ? .18 : .094)*front*(1-front),
      height:seat-drop*(1-smoothstep(turn,.434,1.568))-.004*smoothstep(turn,1.766,PI),
      swing:1-smoothstep(progress,.01,.615),
      contact:smoothstep(turn,1.015,1.622)*(1-.19*smoothstep(turn,2.32,PI)),
    };
  });
  function place(depth:number,dx:number,dz:number,moving:boolean,reuse=false,release=0) {
    // Only the front drop changes during the length solve. Reuse
    // the supported nape until a lateral swing or the next pose.
    for(let i=0;i<last;i++) {
      if(reuse && min(i,last-i)>=join) continue;
      const {theta,end,sag,give,height,tilt}=courses[i]!;
      const h=height-depth*(sag+release*give);
      const where=theta+Math.atan(dx*end/.085);
      courses[i]!.angle=where;
      courses[i]!.h=h;
      const wallPoint=support.read(where,h,contour[i]!,moving);
      const norm=rays[i]!.set(sin(where),incline(where),cos(where)).normalize();
      if(tilt) norm.lerp(q.set(0,0,1),tilt).normalize();
      // Press a rounded link against adjacent parts of a raised seam.
      // Intersect the wire centre with all four neighbouring half-spaces.
      let guard=0;
      for(let j=0;j<4;j++) {
        const t=where+(j===0 ? -.047 : j===1 ? .047 : 0);
        const y=h+(j===2 ? -.005 : j===3 ? .005 : 0);
        support.read(t,y,nearby,moving);
        nearby.sub(wallPoint);
        const d=nearby.dot(norm);
        guard=max(guard,d-(nearby.lengthSq()-d*d)/(.012+gap*2));
      }
      const edge=support.collar ? .76 : .35;
      wallPoint.addScaledVector(norm,min(.0055,edge*guard));
    }
    // Approximate the clearance envelope of a short arc of chain.
    // A link on a shelf edge also supports each of its neighbours.
    for(let i=0;i<last;i++) {
      if(reuse && min(i,last-i)>=join+4) continue;
      const axis=normal[i]!.copy(rays[i]!),base=contour[i]!;
      const u=min(i,last-i)/half;
      const offset=loaded && u<.05 ? 0 : 2;
      tangent.subVectors(contour[(i+offset)%last]!,contour[(i+last-offset)%last]!).normalize();
      axis.addScaledVector(tangent,-.59*axis.dot(tangent)).normalize();
      const radius=gap+(u>.39 ? .006 : .013)+.005*resistance;
      let lift=0;
      for(let j=-4;j<=4;j++) if(j) {
        q.subVectors(contour[(i+last+j)%last]!,base);
        const n=q.dot(axis);
        lift=max(lift,n-(q.lengthSq()-n*n)/(3.5*radius));
      }
      const wallPoint=wall[i]!.copy(base);
      const seat=gap-courses[i]!.contact*min(gap*.53,margin);
      wallPoint.addScaledVector(axis,seat+.74*min(.009,lift));
    }
    for(let i=0;i<last;i++) {
      points[i]!.copy(wall[i]!);
      points[i]!.z+=dz*courses[i]!.swing;
    }
    // The wire spans hollows between buttons, ribs and lapels. Relax
    // the free arc, projecting only the inward correction at a contact.
    for(let pass=0;pass<15;pass++) for(let j=0;j<last;j++) {
      const i=pass%2 ? last-1-j : j;
      if(loaded && !i) continue;
      const point=points[i]!,base=wall[i]!,axis=normal[i]!;
      q.addVectors(points[(i+1)%last]!,points[(i+last-1)%last]!).multiplyScalar(.5);
      point.lerp(q,.53);
      q.subVectors(point,base);
      const back=q.dot(axis);
      if(back<0) point.addScaledVector(axis,-back);
    }
    // The joins have a finite turning radius. Smooth sub-link bends
    // while the pendant remains supported by the centre connector.
    for(let pass=0;pass<passes;pass++) for(let j=0;j<last;j++) {
      const i=pass%2 ? last-1-j : j;
      if(!i && loaded) continue;
      const point=points[i]!,l=points[(i+last-1)%last]!,r=points[(i+1)%last]!;
      const a=point.distanceTo(l),b=point.distanceTo(r);
      q.lerpVectors(l,r,a/max(.00001,a+b));
      point.lerp(q,.46);
    }
    if(moving) {
      if(!reuse) for(let i=0;i<last;i++) {
        const {angle,h,contact}=courses[i]!;
        if(contact) support.seatLink(angle,h,points[i]!,normal[i]!,clearance,touch[i]!).multiplyScalar(contact);
      }
      for(let i=1;i<last;i++) if(courses[i]!.contact) {
        const axis=normal[i]!;
        q.addVectors(touch[i-1]!,touch[i+1]!).multiplyScalar(.242).addScaledVector(touch[i]!,.516);
        // The next two links share the lift at a collar edge.
        let push=touch[i]!.dot(axis);
        for(let j=1;j<=2;j++) push=max(push,(j===1 ? .84 : .51)*
          max(touch[i-j]!.dot(axis),touch[i+j]!.dot(axis)));
        if(push>0) q.addScaledVector(axis,.916*(push-q.dot(axis)));
        points[i]!.add(q);
      }
    }
    points[last]!.copy(points[0]!);
    normal[last]!.copy(normal[0]!);
    for(let i=1;i<=last;i++) distance[i]=distance[i-1]!+points[i]!.distanceTo(points[i-1]!);
    return distance[last]!;
  }
  const base=place(0,0,0,false);
  const target=base+[.0015,.045,.102,.189,.342][profile.neckLength]!+extra;
  let low=0,high=.298;
  for(let k=0;k<10;k++) {
    const middle=.5*(low+high);
    if(place(middle,0,0,false,true)<target) low=middle;
    else high=middle;
  }
  const rest=.5*(low+high),fall=rest+drop;
  const loose=target-base;
  const radius=fall*Math.sqrt(loose/(loose+.045))*(1-.39*resistance);
  const move=(drive:Vector3)=>{
    let length=target;
    // During an unloading step the arc flattens and separates from
    // the chest. A change of orientation alone has unit acceleration.
    const release=clamp(1-Math.hypot(drive.x,min(0,drive.y),drive.z)+.53*max(0,drive.y),-.85,1.25);
    let dx=clamp(drive.x,-.84,.84)*radius*(.524+.072*release);
    let dz=clamp(drive.z-.041,0,1.19)*radius*.79+.125*radius*max(release,0);
    // One arc-length constraint is shared by both sides, allowing the
    // chain to slide around the nape when a pendant swings sideways.
    const least=-.21*drop,most=min(.302,rest+.034);
    let depth=clamp(rest-.55*dz-.18*abs(dx),least,most);
    let prior=depth,value=0,reuse=false;
    for(let i=0;i<9;i++) {
      length=place(depth,dx,dz,true,reuse,release);
      const error=target-length;
      if(abs(error)<.0007) break;
      const k=reuse && abs(length-value)>.0004 ? (depth-prior)/(length-value) : .46;
      prior=depth;
      value=length;
      depth=clamp(depth+error*(k<=0 ? .42 : clamp(k,.18,1.27)),least,most);
      reuse=true;
      if(depth===least && error<0) {
        reuse=false;
        const scale=max(.12,1+error/max(.012,dz+.38*abs(dx)));
        dx*=scale;
        dz*=scale;
      }
    }
    return length;
  };
  function sample(u:number,point:Vector3,tangent:Vector3,out:Vector3) {
    const d=MathUtils.euclideanModulo(u,1)*distance[last]!;
    let left=0,right=last;
    while(right-left>1) {
      const mid=(left+right)>>1;
      if(distance[mid]!>d) right=mid;
      else left=mid;
    }
    const t=(d-distance[left]!)/max(1.e-8,distance[right]!-distance[left]!);
    point.lerpVectors(points[left]!,points[right]!,t);
    out.lerpVectors(normal[left]!,normal[right]!,t).normalize();
    tangent.subVectors(points[right]!,points[left]!);
    if(!loaded || left && right!==last) {
      q.subVectors(points[(right+1)%last]!,points[(left+last-1)%last]!);
      tangent.lerp(q.multiplyScalar(.333),.65);
    }
    tangent.normalize();
  }
  return {move,sample,points,target,fall};
}

export function drape(support:Support,p:Profile,gauge:number) {
  // A flat plate has less depth than a spherical pearl of equal width.
  const section=[0,.49,.42,.46,.54,.555,.41,.565,.21,.47][p.necklace]!;
  const gap=.00124+section*gauge;
  const innerDepth=[0,.417,.402,.326,.46,.507,.251,.452,.134,.418][p.necklace]!;
  const depth=.00042+innerDepth*gauge;
  const outer=route(support,p,gap+(p.necklace===9 ? .0022 : 0),depth+(p.necklace===9 ? .0032 : 0),p.necklace===9 ? .047 : 0,p.pendant>0);
  const inner=p.necklace===9 ? route(support,p,max(gap-.0011,.0025),depth*.76,0,false) : undefined;
  const force=swing(max(.061,outer.fall)),drive=new Vector3();
  function move(path:RigPath|undefined,phase:number,seconds:number,wind:number,events:readonly Impact[],transition?:TransitionTissue) {
    support.update();
    force(drive,support.frame,path,phase,seconds,wind,events,transition);
    outer.move(drive);
    inner?.move(drive);
  }
  return {outer,inner,move,drive};
}
