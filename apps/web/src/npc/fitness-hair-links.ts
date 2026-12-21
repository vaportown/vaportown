import { MathUtils, Matrix4, Vector3 } from "three";
import type { RigPath } from "./fitness-inertia";
import type { Lock } from "./fitness-locks";
import { combContact, type HairShell } from "./fitness-hair-contact";
import { headPath } from "./fitness-hair-load";

const {smoothstep:smooth,lerp}=MathUtils;
const gravity=9.80665;
const tau=2*Math.PI;

type Link={
  rest:Vector3;
  bind:Vector3;
  offset:Vector3;
  slope:Vector3;
  basis?:Vector3;
  t:number;
  length:number;
  stiffness:number;
  p:Vector3;
  v:Vector3;
};
type Chain={
  base:Vector3;
  links:Link[];
  radius:number;
  route:number;
  cheek:number;
  drag:number;
  wave:number;
  gain:number;
  exposure:number;
  transport:number;
  offset:number;
};

// Follow-the-leader on a short chain of material points for every
// hanging lock. Retain the high frequency rest shape between links
// (curls, alternating braid lobes) for the final length projection.
function chain(lock:Lock,count:number,offset:number,dt:number,long:boolean):Chain {
  const {rest,pin,kind}=lock;
  const base=rest[pin]!;
  const links:Link[]=[];
  const braid=kind==="plait",tail=kind==="tail";
  const drop=base.y-rest.at(-1)!.y;
  const compliance=smooth(drop,.29,.494);
  const lengthScale=1.+4.1*smooth(drop,.227,.308);
  const reach=rest.length-1-pin;
  let k=pin;
  for(let j=1;j<=count;j++) {
    const end=pin+Math.round(reach*j/count);
    const v=rest[end]!.clone().sub(rest[k]!);
    const t=(end-pin)/reach;
    const taper=1-smooth(t,.15,.73);
    // Angular shape memory is strongest where the comb or elastic
    // turns the hair. A long, unsupported end settles under gravity.
    const spring=braid ? 36+71*taper : tail ? 11+54*taper :
      lengthScale*lerp(139+683*taper,12+285*taper**2,compliance);
    const stiffness=1-Math.exp(-spring*(lock.memory??1)*(.89+.24*lock.grain)*dt*dt);
    links.push({rest:v,t,bind:rest[end]!,length:v.length(),stiffness,p:rest[end]!.clone(),
      v:new Vector3(),offset:new Vector3(),slope:new Vector3()});
    k=end;
  }
  if(lock.transport) for(let j=0;j<count;j++) {
    const before=links[j-1],next=links[j+1],link=links[j]!;
    link.basis=new Vector3().subVectors(next?.bind??link.bind,before?.bind??base)
      .divideScalar((next?.t??1)-(before?.t??0));
  }
  // A bob can turn inwards at the jaw. Choose the side of a raised
  // arm from the upper section, before that terminal curl. The ends
  // of long layers already lie on the intended side of the shoulder.
  const end=rest.at(-1)!;
  const side=kind==="fall" ? Math.sign(long ? end.z-.041 : .78*base.z+.22*end.z-.097) : 0;
  const route=long && drop>.196 ? side : 0;
  return {base,links,route,cheek:route ? 0 : side,radius:braid ? .021 : Math.min(.009,lock.radius*.74),
    // The long rear layer slides over the back and under other
    // locks. Its extra damping limits a snap over the passing wrist.
    drag:Math.exp(-(braid ? 2.59 : 2.12+1.35*lock.grain+(route<0 ? .79 : 0))*dt),
    wave:braid ? 0 : .48*lock.wave+12*base.x+29*base.z,
    exposure:lock.exposure??1,transport:lock.transport??0,gain:braid ? .18 : .316+.148*lock.grain+.022*Math.sin(lock.wave),offset};
}

export function hangingLinks(locks:Lock[],track:RigPath|undefined,period:number,
                            wind:number,shells:HairShell[],quality:number) {
  const bodies=combContact(shells);
  const frames=headPath(track);
  // A held posture with no airflow has a single equilibrium. Reusing
  // a partially settled warm-up as an animation makes straight hair
  // crawl across a stationary shoulder at the beginning of each loop.
  const still=!wind && !track?.distance && (!track || track.frames.every(row=>
    row.every((matrix,k)=>matrix.equals(track.frames[0]![k]!))));
  const matrices=still ? [frames[0]!] : period<1.18 && frames.length>=90 && frames.length%2===0 ?
    frames.filter((_,k)=>!(k%2)) : frames;
  const n=matrices.length;
  const long=locks.some(l=>l.kind==="fall" && l.rest.at(-1)!.y<1.32);
  const bob=!long && locks.some(l=>l.kind==="fall");
  const count=(bob ? [3,3,4] : [3,4,6])[quality]!;
  const dt=still ? 1/60 : period/n;
  const chains:Chain[]=[];
  const map:Map<number,Chain>=new Map();
  for(let k=0;k<locks.length;k++) {
    const lock=locks[k]!;
    if(lock.kind==="tail" || lock.kind==="fall" || lock.kind==="plait" && k===locks.length-1) {
      const section=chain(lock,count,chains.length*count*3,dt,long);
      chains.push(section);
      map.set(k,section);
    }
  }
  if(!chains.length) return;
  const stride=3*chains.length*count;
  const values=new Float32Array(n*stride);
  const gain=1/Math.max(dt,1.e-6);
  const inverse=new Matrix4(),chestFrame=new Matrix4(),priorFrame=new Matrix4();
  const spine=long ? track?.indices.get("Spine2") : undefined;
  const strideTime=frames.length/n;
  // A horizontal torso throughout the clip gives the temple layers
  // time to fall beside the cheek. Choose their side of the shoulder
  // once, before settling, so a nod or seek cannot change the part.
  // Leave the shorter cheek lengths and the nape on their own paths.
  const prone=spine!==undefined && track?.frames.every(row=>row[spine]!.elements[9]<-.834);
  if(prone) for(const line of chains) {
    if(line.route>=0 || line.base.z+.43*Math.abs(line.base.x)<=.052) continue;
    line.route=1;
    // Reorient the relaxed bend over the ear. Keep the original
    // material lengths and tangential spread into the lower layers.
    for(const {rest,length} of line.links) {
      rest.z=lerp(rest.z,Math.abs(rest.z),.86);
      rest.normalize().multiplyScalar(length);
    }
  }
  // Keep some inter-strand resistance through a turn reversal. A
  // compact bob moves with the head, while long layers slide against
  // the shoulder and settle more slowly after the same glance.
  const decay=Math.exp(-dt/(long ? .255 : .142));
  const resistance=long ? 5.2 : 4;
  const loaded=long ? 14.6 : 7.8;
  const memory=long ? 1.1 : 2.4;
  const minimum=long ? .31 : .24;
  let angular=0;
  const forward=MathUtils.clamp((track?.distance??0)/period,-6,10);
  const stream=long ? smooth(forward,.437,3.17) : 0;
  const relative=new Vector3(),upright=new Vector3(),slide=new Vector3(),slideUp=new Vector3();
  const freeFall=1-(prone ? .69 : .909)*smooth(Math.abs(wind),.591,3.48);
  const downBack=new Vector3();
  const target=new Vector3(),travel=new Vector3(),velocity=new Vector3();
  const prev=new Vector3(),shift=new Vector3(),correction=new Vector3();
  // Warm up from a previous cycle. Overlap the start and end of the
  // saved interval so the velocity also meets across a seek through zero.
  const pre=still ? 216 : Math.ceil(1.08/dt);
  const overlap=Math.min(n-1,Math.ceil(.47/dt));
  for(let i=-pre;i<n+overlap;i++) {
    const a=(i%n+n)%n,b=(a+n-1)%n;
    const matrix=matrices[a]!;
    const h=matrix.elements;
    inverse.copy(matrix).invert();
    // A deep forward bend unloads the styled rear curve. Gravity
    // can settle those layers on the back, even as the head rolls
    // forward and points their original direction above horizontal.
    const chest=spine===undefined ? undefined : track?.frames[a*strideTime]![spine];
    const back=chest ? smooth(-chest.elements[9],.51,.963)*(1-smooth(h[5],-.14,.632)) : 0;
    if(chest && back) downBack.setFromMatrixColumn(chest,1).transformDirection(inverse).negate();
    const m=inverse.multiply(matrices[b]!).elements;
    // The relative rotation's trace gives the chord swept per second.
    // Tight turns during a short gait cycle load the combed layers
    // together. Increase root memory and damp relative travel with
    // angular speed, keeping the ordinary bend and sway untouched.
    const spin=bob || long ? Math.sqrt(Math.max(0,3-m[0]-m[5]-m[10]))/dt : 0;
    angular=Math.max(spin,angular*decay);
    const turn=smooth(angular,3.3,loaded);
    const drag=1-Math.exp(-resistance*dt*angular*turn);
    // The contact surface moves with the chest. Compute its travel in
    // head coordinates so a turn does not pull every end over the arm.
    if(turn && track && spine!==undefined) {
      priorFrame.copy(track.frames[b*strideTime]![spine]!).invert().multiply(matrices[b]!);
      chestFrame.copy(matrix).invert().multiply(track.frames[a*strideTime]![spine]!).multiply(priorFrame);
    }
    const u=tau*a/n;
    const breeze=wind*(1+.12*Math.sin(u*2));
    const flow=.077*wind,eddy=.041*(Math.abs(wind)+Math.abs(forward));
    const blend=i<n ? 1 : 1-smooth(a,0,overlap);
    const row=a*stride;
    upright.set(h[1],h[5],h[9]).multiplyScalar(-gravity*dt*dt);
    bodies.pose(track,a/n);
    const floor=bodies.floor;
    if(floor) slideUp.set(floor.x,floor.y,floor.z);
    // Front lengths hang free of the chest in a forward bend. Keep
    // the transition gradual and retain some resistance in a gust.
    const inverted=long ? (1-smooth(h[5],.059,.805))*freeFall : 0;
    for(let k=0;k<chains.length;k++) {
      const line=chains[k]!;
      // A gust shelters some locks and reaches exposed ones sooner.
      // All terms scale with airflow. Still air adds no artificial sway.
      const gust=Math.sin(u*5+line.wave),lift=Math.sin(u*3-line.wave);
      const x=breeze+flow*gust+eddy*lift,y=eddy*Math.cos(u*4+.81*line.wave);
      const z=-forward+eddy*gust;
      relative.set(h[0]*x+h[1]*y+h[2]*z,h[4]*x+h[5]*y+h[6]*z,h[8]*x+h[9]*y+h[10]*z);
      // The outer layer catches more of the airstream than the hair
      // sheltered by the neck and shoulders. At rest all layers are
      // subject to the same gravity and crosswind.
      if(stream && line.route<0) relative.multiplyScalar(lerp(1,line.exposure,stream));
      // Jaw-length ends on the far side of the head sit in its wake.
      // The windward layer peels away without lifting the full bob.
      if(bob) {
        const downwind=line.base.x*relative.x+(line.base.z-.054)*relative.z;
        relative.multiplyScalar(1-.56*smooth(downwind,-.063,.238));
      }
      // Hair resting on clothing catches less crosswind than the
      // outer fibres. Keep a little loft in the exposed layer.
      const restOnBack=line.route<0 && back ? back*(.898-.163*smooth(line.exposure,.676,1.174)) : 0;
      if(restOnBack) relative.multiplyScalar(1-.79*restOnBack);
      let parent=line.base;
      let last:Vector3|undefined;
      for(let j=0;j<count;j++) {
        const link=line.links[j]!,{p,v,rest,length}=link;
        prev.copy(p).applyMatrix4(inverse);
        // Carry world displacement into the new scalp frame without
        // applying the translation twice.
        velocity.set(m[0]*v.x+m[4]*v.y+m[8]*v.z,m[1]*v.x+m[5]*v.y+m[9]*v.z,m[2]*v.x+m[6]*v.y+m[10]*v.z);
        travel.copy(relative).addScaledVector(velocity,-gain);
        velocity.multiplyScalar(line.drag).addScaledVector(travel,dt*dt*line.gain*Math.min(8,travel.length()));
        target.copy(prev).add(velocity);
        if(turn) target.lerp(line.route && spine!==undefined ? correction.copy(p).applyMatrix4(chestFrame) : p,drag);
        target.add(upright);
        const release=line.route>0 ? inverted*smooth(link.t,.048,.502) : restOnBack*smooth(link.t,.014,.41);
        const stiffness=(1-.968*release)*link.stiffness*(1+memory*turn)/(1+memory*turn*link.stiffness);
        shift.subVectors(target,parent).lerp(rest,stiffness);
        if(turn && length>1.e-8) {
          const extension=rest.dot(shift)/(length*length);
          if(extension<minimum) shift.addScaledVector(rest,.85*turn*(minimum-extension));
        }
        if(line.route && length>1.e-8) {
          // Resist compression of the long sections in the plane
          // of the collar when the head reverses direction.
          const extension=rest.dot(shift)/(length*length);
          if(extension<.48) shift.addScaledVector(rest,.24*(1-release)*(.48-extension));
          // Guide the rear layer along the spine. A straight descent
          // onto the neck can otherwise send the tip over the scalp.
          if(line.route<0 && back)
            shift.addScaledVector(downBack,back*Math.max(0,.51*length-shift.dot(downBack)));
          // Carry the approaching lock's comb direction onto the floor.
          // A nearly vertical contact otherwise has two equally valid
          // slide directions and can flip between them during a nod.
          if(floor && release && line.route>0) {
            const height=slideUp.dot(parent)+floor.w;
            const touch=1-smooth(height,.021,.032+1.43*length);
            if(touch) {
              slide.copy(rest).projectOnPlane(slideUp).normalize();
              const advance=shift.dot(slide);
              shift.addScaledVector(slide,touch*Math.max(0,.624*length-advance));
            }
          }
        }
        if(shift.lengthSq()<1.e-12) shift.copy(rest);
        p.copy(parent).addScaledVector(shift,length/Math.max(1.e-9,shift.length()));
        bodies.route(p,line.route,undefined,0,bob ? line.cheek : 0,bob);
        const impact=bodies.support(p,line.radius);
        correction.subVectors(p,target);
        // Transfer a fraction of the next particle's constraint impulse
        // back up the chain (dynamic FTL, Müller et al. 2012, eq. 9).
        if(last) last.addScaledVector(correction,-.39);
        v.subVectors(p,prev).multiplyScalar(1-.45*impact);
        if(i>=0) {
          const pos=row+line.offset+3*j;
          values[pos]=lerp(values[pos]!,p.x-link.bind.x,blend);
          values[pos+1]=lerp(values[pos+1]!,p.y-link.bind.y,blend);
          values[pos+2]=lerp(values[pos+2]!,p.z-link.bind.z,blend);
        }
        parent=p;
        last=v;
      }
    }
  }

  // Coupling neighbouring links weakly in position damps the
  // alternating curvature of a chain that brakes in compression.
  const quiet=new Float32Array(stride);
  for(let i=0;i<n;i++) {
    const row=i*stride;
    for(let j=0;j<stride;j++) {
      const k=j%(count*3),z=row+j;
      const a=k<3 ? 0 : values[z-3]!;
      const b=k+3<count*3 ? values[z+3]! : 2*values[z]!-a;
      quiet[j]=.285*(a+b)+.43*values[z]!;
    }
    values.set(quiet,row);
  }
  const zero=new Vector3(),tmp=new Vector3(),tmp2=new Vector3();
  const at=(phase:number,prior?:Chain[],amount=1)=>{
    const t=(phase-Math.floor(phase))*n;
    const left=(Math.floor(t)%n)*stride;
    const right=((Math.floor(t)+1)%n)*stride;
    const part=t-Math.floor(t);
    for(let k=0;k<chains.length;k++) {
      const line=chains[k]!;
      for(let j=0;j<count;j++) {
        const off=line.offset+j*3;
        const here=line.links[j]!.offset.fromArray(values,left+off).lerp(tmp.fromArray(values,right+off),part);
        if(prior) here.lerp(prior[k]!.links[j]!.offset,1-amount);
      }
      for(let j=0;j<count;j++) {
        const prev=line.links[j-1],next=line.links[j+1],link=line.links[j]!;
        const span=(next?.t??1)-(prev?.t??0);
        link.slope.subVectors(next?.offset??link.offset,prev?.offset??zero).divideScalar(span);
      }
    }
  };
  // Interpolate displacements of material points, not the positions
  // themselves, so the original strand curl survives the low-order solve.
  const curve=new Vector3(),relief=new Vector3(),startDir=new Vector3(),moved=new Vector3();
  const axis=new Vector3(),twist=new Vector3(),cross=new Vector3();
  const deflection=(line:Chain,t:number,target:Vector3,point?:Vector3)=>{
    let idx=Math.min(count-1,Math.floor(t*count));
    if(idx>0 && t<line.links[idx-1]!.t) idx--;
    else if(idx<count-1 && t>line.links[idx]!.t) idx++;
    const b=line.links[idx]!,a=line.links[idx-1];
    const start=a?.t??0,span=b.t-start;
    const u=(t-start)/span,v=1-u;
    const slope=a?.slope??tmp2.copy(b.offset).divideScalar(span);
    const f=u*u*(1+2*v),g=span*u*v*v,h=-span*u*u*v;
    target.lerpVectors(a?.offset??zero,b.offset,f).addScaledVector(slope,g).addScaledVector(b.slope,h);
    if(line.transport && point) {
      // Transport the small curls with the local bend of the hanging
      // chain. A translation alone keeps a curl pointing down as its
      // supporting section turns horizontally over the shoulder.
      const base=a?.bind??line.base;
      const source=a?.basis??tmp.copy(b.bind).sub(base).divideScalar(span);
      curve.lerpVectors(base,b.bind,f).addScaledVector(source,g).addScaledVector(b.basis!,h);
      relief.subVectors(point,curve);
      const df=6*u*v/span,dg=v*(1-3*u),dh=u*(3*u-2);
      startDir.subVectors(b.bind,base).multiplyScalar(df).addScaledVector(source,dg).addScaledVector(b.basis!,dh);
      moved.subVectors(b.offset,a?.offset??zero).multiplyScalar(df)
        .addScaledVector(slope,dg).addScaledVector(b.slope,dh).add(startDir);
      const scale=Math.sqrt(startDir.lengthSq()*moved.lengthSq());
      if(scale>1.e-11) {
        axis.crossVectors(startDir,moved).divideScalar(scale);
        twist.crossVectors(axis,relief);
        const dot=startDir.dot(moved)/scale;
        cross.crossVectors(axis,twist).divideScalar(Math.max(.46,1+dot));
        target.addScaledVector(twist.add(cross),line.transport);
      }
    }
    return target;
  };
  return {map,at,deflection,chains,bob};
}
