import { type Matrix4, MathUtils, Quaternion, Vector3 } from "three";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import type { RigPath } from "./fitness-inertia";
import type { Impact } from "./fitness-impact";
import type { Groom, Lock } from "./fitness-locks";
import { scalpCenter } from "./fitness-follicles";
import { hangingLinks } from "./fitness-hair-links";
import { bend, hairLoad } from "./fitness-hair-load";
import { combContact, jawClearance, type HairShell } from "./fitness-hair-contact";

const smooth=MathUtils.smoothstep;
const lengthTable=(lock:Lock)=>lock.rest.map((p,j)=>j===0 ? 0 : p.distanceTo(lock.rest[j-1]!));

// A compressed guide can put the next point behind the parent. In
// that case a pure length projection would fold the lock back on
// itself. Keep the authored bend plus an allowance per metre of hair.
function bendLimits({kind,rest,pin}:Lock) {
  if(kind!=="fall" && kind!=="tail" && kind!=="plait") return;
  const limits=new Float32Array(rest.length);
  const a=new Vector3(),b=new Vector3();
  for(let j=Math.max(2,pin+1);j<rest.length;j++) {
    a.subVectors(rest[j-1]!,rest[j-2]!);
    b.subVectors(rest[j]!,rest[j-1]!);
    const allowance=.103+4.2*(a.length()+b.length());
    const bend=a.angleTo(b);
    limits[j]=Math.cos(Math.min(1.17,bend+allowance));
  }
  return limits;
}

// Bind the braid as a centreline and a swept cross-section rather than
// enabling the constituent plaits to slide through one another.
function carrier(locks:Lock[]) {
  const plaits=locks.flatMap((v,i)=>v.kind==="plait" ? [i] : []);
  if(!plaits.length) return;
  const first=locks[plaits[0]!]!;
  const rest=first.rest.map((_,k)=>{
    const p=new Vector3();
    for(const ix of plaits) p.add(locks[ix]!.rest[k]!);
    return p.divideScalar(plaits.length);
  });
  // A lobe near a crossing can be much wider than the elastic or
  // the tassel. Its furthest guide sweeps this radius when the whole
  // braid rotates against the neck.
  const width=rest.map((p,j)=>{
    let r2=0;
    for(const ix of plaits) r2=Math.max(r2,p.distanceToSquared(locks[ix]!.rest[j]!));
    return Math.max(.014,.022-.008*smooth(j/(rest.length-1),.53,.941),Math.sqrt(r2)+.0021);
  });
  return {plaits,line:{...first,rest},width};
}

// The compressed root of a ponytail fans out below its elastic.
// Restore only the relative cross-section, leaving the common swing
// and the direction of gravity entirely to the simulated chains.
function volume(locks:Lock[]) {
  const tails=locks.filter(l=>l.kind==="tail");
  if(!tails.length) return [];
  const center=tails[0]!.rest.map((_,j)=>{
    const p=new Vector3();
    for(const line of tails) p.add(line.rest[j]!);
    return p.divideScalar(tails.length);
  });
  return locks.map(lock=>lock.kind==="tail" ?
    lock.rest.map((p,j)=>p.clone().sub(center[j]!).multiplyScalar(.76)) : undefined);
}

export function moveGroom(groom:Groom) {
  const locks=groom.locks.slice();
  const loose=locks.some(lock=>lock.kind==="tail" || lock.kind==="plait" || lock.kind==="fall");
  const braid=carrier(locks);
  const spread=volume(locks);
  const rotation=new Quaternion(),restAxis=new Vector3(),drivenAxis=new Vector3();
  if(braid) locks.push(braid.line);
  // A shaved cut follows the registered scalp with no free length.
  // Its tips need skinning but no per-guide oscillator or bend data.
  const moving=locks.some(lock=>lock.pin!==groom.steps);
  const segments=moving ? locks.map(lengthTable) : [];
  const curves=moving ? locks.map(bendLimits) : [];
  const widths=locks.map((l,k)=>{
    if(l.pin===groom.steps || l.kind==="plait" && k!==locks.length-1) return;
    const core=Math.min(.008,.44*l.radius);
    return l.rest.map((_,j)=>{
      const t=(j-l.pin)/(l.rest.length-1-l.pin);
      return l.kind==="plait" ? braid!.width[j]!*smooth(t,0,.092) : core*smooth(t,0,.24);
    });
  });
  const stem=new Vector3(),priorGuide=new Vector3();
  const modes=moving ? locks.map(bend) : [];
  // Preserve the two oscillator modes for child fibres. Replaying a
  // seek samples the modes at that instant and needs no frame history.
  const response=groom.quality && moving ? new Float32Array(groom.locks.length*6) : undefined;
  const positions=locks.map(lock=>lock.pin===groom.steps ? lock.rest : lock.rest.map(v=>v.clone()));
  const visible=positions.slice(0,groom.locks.length);
  const primary=new Vector3(),secondary=new Vector3(),tangent=new Vector3(),off=new Vector3();
  const axis=new Vector3(),torsion=new Vector3();
  const guide=new Vector3(),offset=new Vector3();
  const carried=new Vector3(),normal=new Vector3();
  let bodies:HairShell[]=[];
  let contact=combContact(bodies),framed=false;
  const directions=Array.from({length:groom.steps+2},()=>new Vector3());
  const turn=new Float32Array(groom.steps+2);
  // When a landing presses a lock into the neck at close to a right
  // angle, one segment can absorb the whole change of direction.
  // Share the turn with its neighbours, then reapply both constraints.
  function softenContact(path:Vector3[],step:number[],pin:number,width:number[]) {
    const end=path.length-1;
    // A short end trapped between the jaw and neck can reverse
    // after projection. Fade in an extra pass only for a tight turn,
    // avoiding a visible pop as the last link leaves the capsule.
    let extra=0;
    for(let pass=0;pass<2 || extra && pass<5;pass++) {
      const weight=pass<2 ? 1 : extra;
      extra=0;
      for(let j=pin;j<=end;j++) {
        const dir=directions[j]!.subVectors(path[j]!,path[j-1]!).normalize();
        if(j>pin) turn[j]=weight*(1-smooth(dir.dot(directions[j-1]!),.14,.798));
      }
      for(let j=pin+1;j<=end;j++) {
        const left=j===pin+1 ? 0 : .345*turn[j]!,right=.381*turn[j+1]!;
        tangent.copy(directions[j]!).multiplyScalar(1-left-right)
          .addScaledVector(directions[j-1]!,left).addScaledVector(directions[j+1]!,right);
        if(tangent.lengthSq()<1.e-10) tangent.copy(directions[j]!);
        const v=path[j]!,prev=path[j-1]!,d=step[j]!;
        v.copy(prev).addScaledVector(tangent.normalize(),d);
        contact.project(v,prev,d,width[j]!,Math.max(d,step[j+1]??0));
        if(chin && pass>=1 && extra<1) {
          const dot=stem.subVectors(prev,path[j-2]!).dot(tangent.subVectors(v,prev));
          extra=Math.max(extra,1-smooth(dot/(step[j-1]!*d || 1),.059,.467));
        }
      }
    }
  }
  // Cache the incoming cycle and, only during a switch, the outgoing
  // one. Interpolate the free response before restoring link lengths
  // and resolving contact. Blending the final vertices instead would
  // contract a swinging ponytail or let the braid pass through a collar.
  function cycle(track:RigPath|undefined,period:number,air:number) {
    const force=hairLoad(locks,modes,track,period,air);
    const hanging=loose ? hangingLinks(locks,track,period,air,bodies,groom.quality) : undefined;
    const running=smooth((track?.distance??0)/period,2.1,4.42);
    return {force,hanging,track,period,air,running};
  }
  type Cycle=ReturnType<typeof cycle>;
  let current:Cycle|undefined,source:Cycle|undefined;
  let token:Vector3[]|undefined,held:Float64Array|undefined,state:Float64Array|undefined;
  let previousRun=0,heldRun=0;
  const fromA=new Vector3(),fromB=new Vector3();
  const matches=(clip:Cycle|undefined,path:RigPath|undefined,period:number,air:number)=>
    clip && clip.track===path && clip.period===period && clip.air===air;
  function sample(track:RigPath|undefined,phase:number,period:number,air:number,
                  impacts:readonly Impact[]=[],transition?:TransitionTissue,posed?:RigPath,tote?:Matrix4) {
    const bridge=transition && transition.amount<1 ? transition : undefined;
    if(!Number.isFinite(phase) || bridge && !Number.isFinite(bridge.phase+bridge.amount))
      throw RangeError("Invalid hair phase");
    if(!bridge) {
      token=source=held=undefined;
    } else if(!source || token!==bridge.from) {
      // A second switch can interrupt the first before either cycle
      // matches the screen. Retain its mixed link offsets and oscillator
      // modes. Each switch owns a fresh outgoing displacement array.
      const ready=matches(current,bridge.path,bridge.duration,air);
      held=token && ready ? state?.slice() : undefined;
      heldRun=previousRun;
      token=bridge.from;
      source=ready ? current : cycle(bridge.path,bridge.duration,air);
      state??=new Float64Array(6*locks.length);
    }
    if(!current || current===source || !matches(current,track,period,air)) current=cycle(track,period,air);
    if(!moving) return visible;
    const {force,hanging}=current;
    const amount=bridge?.amount??1;
    if(source && bridge && !held) source.hanging?.at(bridge.phase);
    hanging?.at(phase,source?.hanging?.chains,amount);
    if(loose) contact.pose(bridge && posed ? posed : bridge && amount===0 ? bridge.path : track,bridge && !amount ? bridge.phase : phase,tote);
    const running=source ? MathUtils.lerp(held ? heldRun : source.running,current.running,amount) : current.running;
    previousRun=running;
    // Longer segments from the coarser comb need a wider contact
    // patch to avoid crossing a forearm between two adjacent points.
    const grip=(.927-.083*groom.quality)*running;
    const lid=contact.lid;
    const gust=running*smooth(Math.abs(air),1.25,4.2);
    for(let k=0;k<locks.length;k++) {
      const lock=locks[k]!;
      if(lock.pin===groom.steps || (lock.kind==="plait" && k!==locks.length-1)) continue;
      const mode=modes[k]!,path=positions[k]!,rest=lock.rest,step=segments[k]!,curve=curves[k];
      const section=hanging?.map.get(k);
      const fan=spread[k];
      force(k,phase,impacts,primary,secondary,section ? .1 : 1);
      if(bridge && source && state) {
        if(held) {
          fromA.fromArray(held,6*k);
          fromB.fromArray(held,6*k+3);
        } else source.force(k,bridge.phase,impacts,fromA,fromB,section ? .1 : 1);
        primary.lerp(fromA,1-amount).toArray(state,6*k);
        secondary.lerp(fromB,1-amount).toArray(state,6*k+3);
      }
      const fall=lock.kind==="fall" || lock.kind==="tail" || lock.kind==="plait";
      const width=widths[k]!,radius=lock.kind==="plait" ? .022 : Math.min(.008,.44*lock.radius);
      const limit=mode.length*(fall ? 1.53 : .61);
      primary.multiplyScalar(1/Math.pow(1+(primary.lengthSq()/limit**2)**2,.25));
      secondary.multiplyScalar(1/Math.sqrt(1+secondary.lengthSq()/(.43*limit)**2));
      if(response && k<groom.locks.length) {
        primary.toArray(response,k*6);
        secondary.toArray(response,k*6+3);
      }
      axis.subVectors(rest.at(-1)!,rest[lock.pin]!).normalize();
      torsion.crossVectors(axis,secondary);
      const curl=lock.kind==="curl";
      if(curl) normal.subVectors(rest[0]!,scalpCenter).normalize();
      const incidence=curl ? normal.dot(axis) : 0;
      const flexion=curl ? smooth(incidence,.193,.794) : 0;
      let damping=1,turning=false;
      carried.setScalar(0);
      if(section) priorGuide.copy(rest[lock.pin]!);
      for(let j=lock.pin+1;j<path.length;j++) {
        const v=path[j]!,parent=path[j-1]!,d=step[j]!;
        if(d<1.e-8) {v.copy(parent);continue;}
        let pressure=0;
        const t=(j-lock.pin)/(path.length-1-lock.pin);
        const bend=fall ? 1.36*smooth(t,-.12,.62) : 1.95*t;
        const flex=2.2*t*(2.3*t-1.42);
        const twist=Math.sin(lock.wave+t*3.21)*smooth(t,.12,.87);
        off.copy(primary).multiplyScalar(bend).addScaledVector(secondary,flex)
          .addScaledVector(torsion,twist*(curl ? 1.15 : .42));
        tangent.subVectors(rest[j]!,rest[j-1]!);
        if(curl) {
          // A deflection normal to the growth axis rotates the entire
          // tangent frame. Apply the cross product (axis × off) × tangent
          // before the common length projection. This lets the coil bend
          // without pulling the inner half of each turn backwards.
          const axial=off.dot(axis);
          const inward=off.dot(normal)-axial*incidence;
          off.addScaledVector(normal,Math.min(0,inward)*(flexion-1));
          const stretch=MathUtils.clamp(.226*axial/mode.length,-.13,.17);
          const along=.785*tangent.dot(axis)/mode.length;
          const across=.785*tangent.dot(off)/mode.length;
          tangent.addScaledVector(off,along).addScaledVector(axis,d*stretch-across);
        } else tangent.addScaledVector(off,damping*d/mode.length);
        if(section && hanging) {
          hanging.deflection(section,t,offset,rest[j]!);
          carried.addScaledVector(off,damping*d/mode.length);
          guide.copy(rest[j]!).add(offset).add(carried);
          if(fan) guide.add(fan[j]!).sub(fan[lock.pin]!);
          pressure=contact.route(guide,section.route,rest[j]!,grip*smooth(t,.09,.48),section.cheek,hanging.bob);
          if(framed && rest[j]!.z>.027 && rest[j]!.y>1.535) {
            // Temple lengths rest against the bow before the
            // lower portion lifts away. Lateral comb restraint fades
            // over the cheek so a gust can lift the loose end.
            const seated=rest[j]!;
            const hold=smooth(seated.y,1.535,1.659)*(1-smooth(seated.y,1.68,1.725));
            guide.lerp(seated,(lock.fine ? .78 : .541)*hold*(1-pressure)*smooth(seated.z,.027,.085));
          }
          contact.support(guide,radius+.003);
          // Follow the slope of the guide and gradually return to
          // its position. Forcing a full return in a single segment
          // would kink a stretched strand around a contact point.
          tangent.subVectors(guide,priorGuide);
          priorGuide.sub(parent);
          // A head turn during a sprint can move the jaw past a
          // trailing section. Keep long lengths on the intended side
          // before the next link reaches the shoulder.
          const follow=section.route ? 1+1.13*gust+.6*running*contact.loft : 1;
          const slip=follow*Math.min(.209,.192*d/Math.max(1.e-9,priorGuide.length()));
          tangent.addScaledVector(priorGuide,pressure ? MathUtils.lerp(slip,.648,pressure) : slip);
          priorGuide.copy(guide);
        }
        if(section?.route===1 && contact.floor) contact.slide(parent,tangent);
        if(lid && section) lid.roll(parent,tangent,section.route>0 ? rest[lock.pin]!.x : 0);
        let size=tangent.length();
        if(size<1.e-9) {
          tangent.subVectors(rest[j]!,rest[j-1]!);
          size=d;
        }
        if(curve && j>1) {
          stem.subVectors(parent,path[j-2]!).normalize();
          const parallel=stem.dot(tangent),natural=curve[j]!;
          const limit=pressure ? MathUtils.lerp(natural,Math.min(.568,natural),pressure) : natural;
          if(parallel<limit*size) {
            const slope=limit/Math.sqrt(1-limit*limit);
            const shift=(slope*Math.sqrt(Math.max(0,size*size-parallel*parallel))-parallel);
            tangent.addScaledVector(stem,Math.max(shift,limit*.49*size-parallel));
            size=tangent.length();
          }
        }
        v.copy(parent).addScaledVector(tangent,d/size);
        // Contact friction reduces the remaining deflection below the
        // first point of support. A styled root stays attached to the scalp.
        // A short wisp follows the measured scalp through the ear
        // clearance. The broader head capsule would thrust its end
        // horizontally above the ear while the root remains attached.
        if(fall || lock.kind==="fringe") {
          const hit=contact.project(v,parent,d,width[j]!,Math.max(d,step[j+1]??0));
          damping=Math.max(.58,damping*(1-.23*hit));
          if(curve && (response || section?.route || hanging?.bob) && lock.pin && tangent.subVectors(v,parent).dot(stem)<.798*d) turning=true;
        }
      }
      if(turning) softenContact(path,step,lock.pin,width);
    }
    if(braid) {
      const driven=positions.at(-1)!;
      const center=braid.line.rest;
      for(let j=braid.line.pin+1;j<driven.length;j++) {
        const end=Math.min(j+1,driven.length-1);
        restAxis.subVectors(center[end]!,center[j-1]!).normalize();
        drivenAxis.subVectors(driven[end]!,driven[j-1]!).normalize();
        rotation.setFromUnitVectors(restAxis,drivenAxis);
        for(const k of braid.plaits)
          positions[k]![j]!.subVectors(locks[k]!.rest[j]!,center[j]!).applyQuaternion(rotation).add(driven[j]!);
      }
    }
    return visible;
  }
  const chin=loose && locks.some(l=>l.kind==="fall") &&
    !locks.some(l=>l.kind==="fall" && l.rest.at(-1)!.y<1.427);
  const fit=(all:HairShell[])=>{
    const shells=!loose ? all.filter(c=>c.bone==="Head") : chin ? jawClearance(all,locks) : all;
    if(bodies.length===shells.length && bodies.every((a,k)=>{
      const b=shells[k]!;
      return a.bone===b.bone && a.patch===b.patch && a.radius===b.radius && a.a.equals(b.a) && a.b.equals(b.b);
    })) return;
    bodies=shells;
    contact=combContact(shells);
    framed=shells.some(c=>c.bone==="Head" && c.patch);
    current=source=token=held=undefined;
  };
  return {fit,sample,response,get floor(){return contact.floor;}};
}
