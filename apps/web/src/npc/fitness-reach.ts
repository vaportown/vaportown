import { fitKey } from "./fitness-size";
import { tierContact } from "./fitness-kinetic-tier";
import type { LapPose } from "./fitness-lap";
import { standingPose, stanceAvailable, stanceKey, type StandingPose } from "./fitness-kinetic-stance";
import { firstTop, tops, patterns } from "./fitness-patterns";
import { crownAllowance } from "./fitness-locks";
import { toteBounds } from "./fitness-crate";
import { handle } from "./fitness-hands";
import { gaitAt, gaitSmooth } from "./fitness-gait";
import { running, walking } from "./fitness-motion";
import { MathUtils, Matrix4, Quaternion, Vector3, type SkinnedMesh } from "three";
import { fittedTop, fittedBottom } from "./fitness-underwear";
import { bodyKey } from "./fitness-physique";
import { hinge, type FootPlacement } from "./fitness-capture";
import type { Profile } from "./roster";

const axis=()=>new Vector3();
const unit=()=>new Quaternion();
const holding=(motion:string)=>motion==="pickup" || motion==="carry" || motion==="hoist";
export type ReachTrack={held:boolean;clearance:number;opening:number;rotations:Vector3[][];palms:Vector3[][];relax:Vector3[]|undefined};

// Keep one dominant hand, elbow and upper-arm contact for each stance
// sample. A plain low pass can lose the brief clearance over a pocket.
// Re-evaluate separation after smoothing and spread its correction over
// adjacent samples before the hand reaches the cloth. Evaluate the same
// cubic basis as the renderer, including the last-to-first interval.
type Guard={depth:number;lever:Vector3;offset:Vector3;radius:number};
function guard():Guard {
  return {depth:0,lever:axis(),offset:axis(),radius:0};
}
function clearPath(path:Vector3[],rows:Guard[][]) {
  const q=unit(),angle=axis(),normal=axis(),lever=axis();
  const n=path.length,spread=3.64;
  const kernel=Array.from({length:12},(_,i)=>Math.exp(-.5*(i/spread)**2));
  for(let pass=0;pass<2;pass++) for(let k=0;k<n;k++) {
    const i=pass ? n-1-k : k;
    for(const c of rows[i]!) {
      if(!c.depth) continue;
      gaitAt(path,i/n,angle);
      const a=angle.length();
      q.setFromAxisAngle(angle.normalize(),a);
      lever.copy(c.lever).applyQuaternion(q);
      normal.addVectors(lever,c.offset);
      const depth=c.radius-normal.length();
      if(depth<=.0005) continue;
      angle.crossVectors(lever,normal.normalize());
      angle.multiplyScalar(depth/(angle.lengthSq()+.0018)).clampLength(0,.056);
      path[i]!.add(angle);
      for(let j=1;j<kernel.length;j++) {
        path[(i+j)%n]!.addScaledVector(angle,kernel[j]!);
        path[(i+n-j)%n]!.addScaledVector(angle,kernel[j]!);
      }
    }
  }
  return path;
}

// Keep skin samples in their actual bind frame, including the offsets of
// the fingers. A wrist point alone misses the knuckles during a stride.
function points(mesh:SkinnedMesh,include:(x:number,y:number,z:number)=>boolean) {
  const g=mesh.geometry;
  const p=g.getAttribute("position"),n=g.getAttribute("normal");
  const bones=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const matrices=new Map<number,Matrix4>();
  const items:Site[]=[];
  for(let i=0;i<p.count;i++) {
    if(!include(p.getX(i),p.getY(i),p.getZ(i))) continue;
    const transforms=[];
    for(let k=0;k<4;k++) {
      const w=weights.getComponent(i,k);
      if(!w) continue;
      const id=bones.getComponent(i,k);
      if(!matrices.has(id)) matrices.set(id,new Matrix4());
      transforms.push({m:matrices.get(id)!,w,id});
    }
    items.push({index:i,bind:axis(),poses:transforms,v:axis(),normal:axis(),r:0,shell:0,release:0,proximal:0});
  }
  const a=axis();
  const {skeleton}=mesh;
  return {
    items,
    fit() {
      for(const item of items) {
        item.bind.fromBufferAttribute(p,item.index);
        item.normal.fromBufferAttribute(n,item.index);
      }
    },
    update(selection:typeof items) {
      for(const [i,m] of matrices) m.multiplyMatrices(skeleton.bones[i]!.matrixWorld,skeleton.boneInverses[i]!);
      for(const s of selection) {
        s.v.setScalar(0);
        for(const {m,w} of s.poses) s.v.addScaledVector(a.copy(s.bind).applyMatrix4(m),w);
      }
    },
  };
}
type Transform={m:Matrix4;w:number;id:number};
type Attachment={root:Transform[];center:Vector3;gain:number;gap:number};
type Site={index:number;bind:Vector3;poses:Transform[];v:Vector3;normal:Vector3;r:number;shell:number;release:number;proximal:number;attach?:Attachment};

// Fit interior spheres to samples of the wearer. The nearest opposing
// surface limits each radius. Keep a sphere only where the larger ones
// leave part of the surface uncovered.
function packing(source:Site[]) {
  const d=axis();
  for(const s of source) {
    let r=.088;
    for(const q of source) {
      d.subVectors(s.bind,q.bind);
      const a=d.lengthSq();
      if(a<.00036 || a>.031) continue;
      const b=2*d.dot(s.normal);
      if(b>.014) r=Math.min(r,a/(b-.012));
    }
    s.r=Math.max(.024,r);
  }
  const selected:Site[]=[];
  for(const s of [...source].sort((a,b)=>b.r-a.r)) {
    if(selected.some(q=>s.bind.distanceToSquared(q.bind)<(q.r+.005)**2)) continue;
    s.bind.addScaledVector(s.normal,-s.r);
    selected.push(s);
  }
  return selected;
}

export function armContact(skin:SkinnedMesh,body:SkinnedMesh) {
  const {skeleton}=skin;
  const studio=new Matrix4(),base=new Matrix4(),releaseTurn=unit();
  const torso=points(body,(x,y)=>y>.53 && y<1.326 && (y<1.276 || Math.abs(x)<.133));
  const front=points(body,(x,y,z)=>z>.044 && y>.815 && y<1.36);
  const knuckles=["LeftHandMiddle1","RightHandMiddle1"].map(name=>skeleton.getBoneByName(name)!);
  let shape:Site[]=[],full:Site[]|undefined,jacket=false;
  let space=0,lap=0,room=0,breadth=0,kneel=0,upperArm=0,liftSpace=0;
  const bins=new Int32Array(32*32*32);
  const grid=(x:number,y:number,z:number)=>(x&31)+((y&31)<<5)+((z&31)<<10);
  const width=.092;
  const next:number[]=[],sites:Site[]=[];
  function index(obstacles:Site[],padding=space,dressed=false) {
    bins.fill(-1);
    let cursor=0;
    for(const q of obstacles) {
      const r=q.r+(dressed ? Math.max(space,q.shell+.041) : padding),v=q.v;
      // Intersect the sphere with a transverse grid cell before
      // indexing its depth range. Broad sleeves otherwise visit
      // many cells that intersect only the sphere's bounding box.
      const endX=Math.floor((v.x+r)/width),endY=Math.floor((v.y+r)/width);
      for(let x=Math.floor((v.x-r)/width);x<=endX;x++) {
        const dx=Math.max(0,Math.abs((x+.5)*width-v.x)-width*.5);
        for(let y=Math.floor((v.y-r)/width);y<=endY;y++) {
          const dy=Math.max(0,Math.abs((y+.5)*width-v.y)-width*.5);
          const square=r*r-dx*dx-dy*dy;
          if(square<=0) continue;
          const depth=Math.sqrt(square),endZ=Math.floor((v.z+depth)/width);
          for(let z=Math.floor((v.z-depth)/width);z<=endZ;z++) {
            const bin=grid(x,y,z);
            next[cursor]=bins[bin]!;
            sites[cursor]=q;
            bins[bin]=cursor++;
          }
        }
      }
    }
  }
  // Assign the fitted panel to its closest body or arm sample in the
  // bind pose. A visible pocket can be much farther from the torso
  // than a shirt. The sleeve has its own depth and swings with the arm.
  function measure(mesh:SkinnedMesh,sleeves:Site[]) {
    // Near the armpit both surfaces can compress. A flexed elbow
    // brings the distal cuff up against the ribs, where it needs
    // the outer depth of the fabric rather than that relaxed gap.
    const all=shape.concat(sleeves);
    for(const q of all) {
      q.v.copy(q.bind);
      q.shell=0;
      const x=Math.abs(q.bind.x);
      const near=MathUtils.smoothstep(x,.239,.302),far=MathUtils.smoothstep(x,.359,.452);
      q.release=.282*near+.668*far;
      q.proximal=.558*near*(1-far);
    }
    index(all,.09);
    // Panel simulation moves position in place. Always read the neutral
    // cut, including after a re-fit or a seek from a different action.
    const p=mesh.geometry.getAttribute("cutPosition")??mesh.geometry.getAttribute("position");
    const bones=mesh.geometry.getAttribute("skinIndex"),weights=mesh.geometry.getAttribute("skinWeight");
    const arm=mesh.skeleton.bones.map(b=>b.name.endsWith("Arm") || b.name.endsWith("Hand"));
    const point=axis();
    for(let i=0;i<p.count;i++) {
      const y=p.getY(i);
      if(y<.823 || y>1.347) continue;
      let w=0;
      for(let j=0;j<4;j++) if(arm[bones.getComponent(i,j)!]) w+=weights.getComponent(i,j);
      const sleeve=w>.55;
      point.fromBufferAttribute(p,i);
      const bin=grid(Math.floor(point.x/width),Math.floor(y/width),Math.floor(point.z/width));
      let nearest:Site|undefined;
      let gap=sleeve ? .044 : .09;
      for(let k=bins[bin]!;k!==-1;k=next[k]!) {
        const q=sites[k]!;
        if(sleeve!==(q.r===0)) continue;
        const d=point.distanceTo(q.bind)-q.r;
        if(d>=gap) continue;
        nearest=q;
        gap=d;
      }
      if(nearest && gap>nearest.shell) nearest.shell=gap;
    }
  }

  // A full skirt or breech can be much wider than the thigh. Sample
  // both side seams of the fitted pattern in transverse bands. Follow
  // each row with its own skin weights so the exclusion moves with the
  // swinging thigh. Keep the sphere center inside the thigh even on the
  // widest pattern, so a hand initially within the fabric moves outward.
  function volume(mesh:SkinnedMesh) {
    const fabric=mesh.geometry.getAttribute("cutPosition")??mesh.geometry.getAttribute("position");
    const rows=16,start=.552,stride=.026;
    const bands=Array.from({length:rows*2},()=>({x:0,z:0,y:0,skin:0,anchor:undefined as Site|undefined}));
    const band=(x:number,y:number)=>{
      const i=Math.round((y-start)/stride);
      return i<0 || i>=rows ? undefined : bands[i+(x>0 ? rows : 0)];
    };
    for(let i=0;i<fabric.count;i++) {
      const x=fabric.getX(i),y=fabric.getY(i);
      const b=band(x,y);
      if(!b || Math.abs(x)<=Math.abs(b.x)) continue;
      b.x=x;
      b.y=y;
      b.z=fabric.getZ(i);
    }
    for(const s of torso.items) {
      const {x,y}=s.bind,b=band(x,y);
      if(b && Math.abs(x)>b.skin) {
        b.skin=Math.abs(x);
        b.anchor=s;
      }
    }
    const extra:Site[]=[];
    for(const {anchor,skin,x,y,z} of bands) {
      if(!anchor || skin<.082 || Math.abs(x)-skin<.021) continue;
      const center=MathUtils.clamp(.555*skin,.081,.124);
      const r=Math.abs(x)-center+.017-space;
      extra.push({...anchor,bind:new Vector3(Math.sign(x)*center,y,MathUtils.clamp(z,-.032,.07)),
        r,v:axis(),shell:0});
    }
    return extra;
  }

  const normal=axis(),sum=axis(),lever=axis(),spin=axis(),swing=unit(),local=unit(),world=unit();
  const sample=axis();
  const sides=["Left","Right"].map((key,i)=>{
    // A hand resting on the thigh can bring the inner upper arm
    // against the side of the vest, well above the elbow.
    const samples=points(skin,(x,y)=>{
      const side=i ? -x : x;
      return side>.253 && y<1.37 || side>.191 && y>1.14 && y<1.332;
    });
    // A palm needs the exposed surface of the lap, not the inscribed
    // spheres used for fast arm sweeps. Keep only this thigh and knee.
    const thigh=points(body,(x,y,z)=>x*(i ? -1 : 1)>0 && y>.402 && y<.876 && z>-.030);
    const vertices=new Map(thigh.items.map(site=>[site.index,site.v]));
    const triangles:[Vector3,Vector3,Vector3][]=[];
    const ix=body.geometry.index!;
    for(let j=0;j<ix.count;j+=3) {
      const a=vertices.get(ix.getX(j)),b=vertices.get(ix.getX(j+1)),c=vertices.get(ix.getX(j+2));
      if(a && b && c) triangles.push([a,b,c]);
    }
    const arm=skeleton.getBoneByName(key+"Arm")!;
    const knee=skeleton.getBoneByName(key+"Leg")!;
    // Around the axilla, skin follows both the arm and the rib cage.
    // Taper the required gap as the skin approaches the fixed chest.
    for(const s of samples.items) {
      const root=s.poses.filter(({id})=>/Shoulder|Spine/.test(skeleton.bones[id]!.name));
      if(root.length) {
        const gain=1-root.reduce((q,m)=>q+m.w,0);
        const gap=.28+.72*MathUtils.smoothstep(gain,.72,.99);
        s.attach={root,center:axis(),gain,gap};
      }
    }
    const elbow=skeleton.getBoneByName(key+"ForeArm")!;
    const sign=i ? -1 : 1;
    const hand=skeleton.getBoneByName(key+"Hand")!;
    const pivot=axis(),along=axis();
    let probes:Site[]=[],palm:Site[]=[],carrying:Site[]=[];
    let spread=0;
    // Moving a bulky sleeve clear of the ribs can leave the forearm
    // flaring out past the elbow. Let gravity settle a lowered forearm
    // about the existing hinge. Preserve wrist articulation.
    // Reserve a few degrees of lateral tilt and limit the *additional*
    // flexion. These are rig limits, informed by upright alignment
    // (PMID 35428333), not prescribed anatomical angles.
    const upper=axis(),lower=axis(),joint=axis(),hingeAxis=axis();
    function settle(change:Quaternion,tier?:typeof skirt,catalogue=false) {
      joint.setFromMatrixPosition(elbow.matrixWorld);
      upper.subVectors(joint,pivot).applyQuaternion(change);
      lower.setFromMatrixPosition(hand.matrixWorld).sub(joint).applyQuaternion(change);
      const free=MathUtils.smoothstep(-lower.y,.173,.227)*MathUtils.smoothstep(-upper.y,.127,.19)*
        MathUtils.smoothstep(sign*upper.x,.032,.1)*(catalogue ? 1 : MathUtils.smoothstep(sign*lower.x,.008,.057));
      if(!free) return 0;
      hingeAxis.crossVectors(upper,lower).normalize();
      const fall=Math.atan2(-lever.crossVectors(hingeAxis,lower).y,-lower.y);
      // In a relaxed catalogue pose the cuffs turn back toward the
      // hips. Take up to six degrees at the elbow, only where the
      // hinge carries the hand inward. The wrist follows the forearm.
      const inward=Math.atan2(sign*lower.x,-lower.y);
      const angle=free*(catalogue
        ? MathUtils.smoothstep(-sign*hingeAxis.z,.31,.73)*MathUtils.clamp(inward+.064,0,.102)
        : .213*Math.tanh((fall-.035)/.213));
      if(angle<=0) return 0;
      swing.setFromAxisAngle(hingeAxis,angle);
      joint.addVectors(pivot,upper);
      let fraction=1;
      // Sweep the chord to the hanging pose. Add the sagitta to the
      // exclusion radius so the rotating point remains outside as well.
      for(const s of probes) {
        if(Math.abs(s.bind.x)<.379) continue;
        const v=s.v;
        lever.subVectors(v,joint);
        spin.copy(lever).applyQuaternion(swing).sub(lever);
        const length=spin.lengthSq();
        if(length<.000004) continue;
        const sag=lever.length()*(1-Math.cos(angle*.5));
        if(tier) {
          // A settling sleeve can reach the upper tier after the
          // initial sweep. Limit its free swing to the first contact.
          const pad=Math.min(.018,s.shell)+sag;
          sample.copy(v).addScaledVector(spin,fraction);
          if(tier.depth(sample,normal,pad)>0) {
            let lo=0,hi=fraction;
            for(let j=0;j<5;j++) {
              const mid=.5*(lo+hi);
              sample.copy(v).addScaledVector(spin,mid);
              if(tier.depth(sample,normal,pad)>0)hi=mid;
              else lo=mid;
            }
            fraction=lo;
            if(!fraction)return 0;
          }
        }
        sample.addVectors(v,spin);
        const bin=grid(Math.floor(sample.x/width),Math.floor(sample.y/width),Math.floor(sample.z/width));
        for(let k=bins[bin]!;k!==-1;k=next[k]!) {
          const q=sites[k]!;
          // The thickest chest facing or pocket can set the shell of
          // an entire hip sphere. Limit that overhang for a resting
          // cuff, retaining the full body and sleeve clearances.
          const shell=catalogue ? Math.min(.045,q.shell) : q.shell;
          const radius=q.r+Math.max(space,shell+Math.min(.028,s.shell)+.005)+sag;
          if(sample.distanceToSquared(q.v)>=radius*radius) continue;
          normal.subVectors(v,q.v);
          const b=normal.dot(spin);
          if(b>=0) continue;
          const c=Math.max(0,normal.lengthSq()-radius*radius);
          fraction=Math.min(fraction,c/(-b+Math.sqrt(Math.max(0,b*b-length*c))));
          if(fraction<.002) return 0;
        }
      }
      return fraction*angle;
    }

    // Constrain the swivel itself. A large abdomen can push an elbow
    // past the tote corner even when the grip remains in place. Limit
    // each trial to the safe interval containing the recorded pose.
    function aroundTote(box:Vector3,angle:number) {
      const {bottom,top,rear,front,left,right}=toteBounds;
      const clearance=.004+.24*space;
      const distance=(v:Vector3)=>{
        const x=v.x-box.x,y=v.y-box.y,z=v.z-box.z;
        return Math.max(bottom-y,y-top,rear-z,z-front,sign*(x-(sign>0 ? right : left)));
      };
      const at=(t:number)=>distance(sample.copy(lever).applyQuaternion(swing.setFromAxisAngle(along,t)).add(pivot));
      samples.update(carrying);
      for(const {v} of carrying) {
        lever.subVectors(v,pivot);
        const minimum=Math.min(clearance,distance(v));
        if(at(angle)>=minimum) continue;
        let a=0,b=angle;
        for(let j=0;j<8;j++) {
          const mid=(a+b)*.5;
          if(at(mid)<minimum) b=mid;
          else a=mid;
        }
        angle=a;
      }
      return angle;
    }
    return {
      fit() {
        samples.fit();
        thigh.fit();
        const width=thigh.items.reduce((w,s)=>s.bind.y>.59 && s.bind.y<.758 ? Math.max(w,Math.abs(s.bind.x)) : w,0);
        spread=.047+Math.max(0,width-.168)*.59;
        probes=[];
        palm=[];
        carrying=[];
        for(const s of samples.items) {
          const {x,y,z}=s.bind;
          if(y>1.187 && y<1.28 && Math.abs(x)>.239 && Math.abs(x)<.35) upperArm=Math.max(upperArm,-z);
          if(s.attach && s.attach.gain<.50) continue;
          if(Math.abs(s.bind.x)<.452 && s.bind.z<.21) carrying.push(s);
          if((Math.abs(s.bind.x)>.45 || (Math.abs(s.bind.x)>.41 && s.bind.z>.214)) &&
              !palm.some(q=>s.bind.distanceToSquared(q.bind)<.000047)) palm.push(s);
          if(!probes.some(q=>s.bind.distanceToSquared(q.bind)<.00032)) probes.push(s);
        }
      },
      // Rest the hand on the moving thigh. Test the whole palm and
      // fingers against the supporting surface before solving the elbow.
      support() {
        samples.update(palm);
        thigh.update(thigh.items);
        const rest=axis().setFromMatrixPosition(knee.matrixWorld).add(new Vector3(sign*spread,0,-.147));
        const shift=rest.clone().sub(pivot.setFromMatrixPosition(hand.matrixWorld));
        let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,y0=Infinity;
        for(const {v} of palm) {
          x0=Math.min(x0,v.x); x1=Math.max(x1,v.x);
          z0=Math.min(z0,v.z); z1=Math.max(z1,v.z);
          y0=Math.min(y0,v.y);
        }
        // Cast vertical rays through the palm samples onto the moving
        // triangles. Project in x/z before solving barycentric height.
        for(const [a,b,c] of triangles) {
          const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z;
          const det=bx*cz-cx*bz;
          if(det>=-1e-9) continue;
          const left=Math.min(a.x,b.x,c.x)-shift.x,right=Math.max(a.x,b.x,c.x)-shift.x;
          const near=Math.min(a.z,b.z,c.z)-shift.z,far=Math.max(a.z,b.z,c.z)-shift.z;
          if(right<x0 || left>x1 || near>z1 || far<z0 || Math.max(a.y,b.y,c.y)+lap-y0+pivot.y<=rest.y) continue;
          for(const {v} of palm) {
            if(v.x<left || v.x>right || v.z<near || v.z>far) continue;
            const x=v.x+shift.x-a.x,z=v.z+shift.z-a.z;
            const u=(x*cz-z*cx)/det,w=(z*bx-x*bz)/det;
            if(u<0 || w<0 || u+w>1) continue;
            const y=a.y+u*(b.y-a.y)+w*(c.y-a.y);
            rest.y=Math.max(rest.y,y+lap-v.y+pivot.y);
          }
        }
        return rest;
      },
      place(target:Vector3) {
        hand.getWorldQuaternion(world);
        pivot.setFromMatrixPosition(arm.matrixWorld);
        const a=axis().setFromMatrixPosition(elbow.matrixWorld);
        const wrist=axis().setFromMatrixPosition(hand.matrixWorld);
        const pole=new Vector3(sign*.182,-.18,-.122);
        const joint=hinge(pivot,target,pole,a.distanceTo(pivot),a.distanceTo(wrist));
        const tilt=(bone:typeof arm,from:Vector3,to:Vector3)=>{
          swing.setFromUnitVectors(from.normalize(),to.normalize());
          bone.parent!.getWorldQuaternion(local).invert();
          bone.quaternion.premultiply(swing.premultiply(local).multiply(local.invert()));
          bone.updateMatrixWorld(true);
        };
        tilt(arm,a.sub(pivot),joint.clone().sub(pivot));
        tilt(elbow,wrist.setFromMatrixPosition(hand.matrixWorld).sub(joint),a.subVectors(target,joint));
        hand.quaternion.copy(elbow.getWorldQuaternion(swing).invert()).multiply(world);
        hand.updateMatrixWorld(true);
      },
      sleeves:()=>probes,
      // The outer layer follows the lining and wind after the cached
      // gait solve. Only release a hand if a moving fold reaches it.
      // Pose the palm in the unscaled rig so orbit and zoom cannot
      // affect which way the shoulder turns.
      release(tier:ReturnType<typeof tierContact>,motion:string) {
        if(standing?.waist && standing.support===sign && stanceAvailable(motion))return false;
        samples.update(palm);
        for(const s of palm) s.v.applyMatrix4(studio);
        pivot.setFromMatrixPosition(arm.matrixWorld).applyMatrix4(studio);
        const change=releaseTurn.identity();
        for(let pass=0;pass<4;pass++) {
          let total=0;
          sum.setScalar(0);
          for(const {v} of palm) {
            // Leave 11 mm at rest. A 5 mm margin inside the gait
            // allowance keeps ordinary weave motion off the shoulder.
            const depth=tier.depth(v,normal,-.005);
            if(depth<=0) continue;
            lever.subVectors(v,pivot);
            spin.crossVectors(lever,normal);
            const w=depth*depth;
            total+=w;
            sum.addScaledVector(spin,w*depth/(spin.lengthSq()+.0015));
          }
          if(total<1e-7 || !sum.lengthSq()) break;
          const angle=Math.min(.081,1.08*sum.length()/total);
          swing.setFromAxisAngle(sum.normalize(),angle);
          change.premultiply(swing);
          for(const s of palm) s.v.sub(pivot).applyQuaternion(swing).add(pivot);
        }
        if(change.w>1-1e-9)return false;
        base.multiplyMatrices(studio,arm.parent!.matrixWorld).decompose(sample,local,lever);
        arm.quaternion.premultiply(change.multiply(local).premultiply(local.invert()));
        arm.updateMatrixWorld(true);
        return true;
      },
      capture(held:boolean,box?:Vector3,dressed=false,row?:Guard[],relax?:Vector3,tier?:typeof skirt,catalogue=false) {
        const armSites=box ? carrying : probes;
        samples.update(armSites);
        pivot.setFromMatrixPosition(arm.matrixWorld);
        along.setFromMatrixPosition(hand.matrixWorld).sub(pivot);
        const flex=dressed ? 1-MathUtils.smoothstep(along.lengthSq(),.098,.182) : 0;
        along.normalize();
        // The gradient of distance under a small rotation is r cross n.
        // A swivel about the shoulder-to-wrist axis preserves both grips.
        // For fractional arm influence g the exact pivot is
        // g*shoulder + sum(w_i*static_i). Accumulate it once since
        // neither the torso nor the shoulder socket moves on a swivel.
        for(const s of armSites) if(s.attach) {
          const {root,center,gain}=s.attach;
          center.copy(pivot).multiplyScalar(gain);
          for(const {m,w} of root) center.addScaledVector(sample.copy(s.bind).applyMatrix4(m),w);
        }
        const change=unit();
        // The palm stays planted while the upper arm clears the vest.
        // The available lever is short at the armpit, so the seated
        // swivel can need more iterations than a free arm swing.
        const limit=held && !box ? 16 : 5;
        for(let k=0;k<limit;k++) {
          sum.setScalar(0);
          let total=0;
          for(const s of armSites) {
            // When swivelling around a pinned wrist the palm stays
            // fixed. Including it would incorrectly steer the elbow.
            if(held && (Math.abs(s.bind.x)>.452 || s.bind.z>.21)) continue;
            const v=s.v;
            lever.subVectors(v,s.attach?.center??pivot);
            if(box) {
              // The wrist is pinned to its handle. A swivel about the
              // shoulder-wrist line clears the forearm from the tote lip.
              const {bottom,top,rear,front,left,right}=toteBounds;
              const y=v.y-box.y,z=v.z-box.z;
              const outer=Math.max(bottom-y,y-top,rear-z,z-front);
              const gap=sign*(v.x-box.x-(sign>0 ? right : left));
              const depth=(space*.46+.0015-gap)*(1-MathUtils.smoothstep(outer,.003,.029));
              if(depth>0) {
                spin.crossVectors(lever,normal.set(sign,0,0)).projectOnVector(along);
                const w=depth*depth;
                sum.addScaledVector(spin,w*depth/(spin.lengthSq()+.00042));
                total+=w;
              }
            }
            if(tier) {
              const depth=tier.depth(v,normal,dressed ? Math.min(.018,s.shell) : 0);
              if(depth>0) {
                spin.crossVectors(lever,normal);
                if(row && k===0 && spin.lengthSq()>.0081) {
                  // A sphere tangent to the active section protects
                  // the contact from being lost in gait smoothing.
                  const c=row[Math.abs(s.bind.x)>.431 ? 0 : 1]!;
                  if(depth>c.depth) {
                    c.radius=.263;
                    c.depth=depth;
                    c.lever.copy(lever);
                    c.offset.copy(normal).multiplyScalar(c.radius-depth).sub(lever);
                  }
                }
                const w=depth*depth;
                sum.addScaledVector(spin,w*depth/(spin.lengthSq()+.0015));
                total+=w;
              }
            }
            const amount=dressed ? s.release+flex*s.proximal : 0;
            const allowance=dressed ? Math.min(.032,s.shell)+.009-space : 0;
            const bin=grid(Math.floor(v.x/width),Math.floor(v.y/width),Math.floor(v.z/width));
            for(let i=bins[bin]!;i!==-1;i=next[i]!) {
              const q=sites[i]!;
              const gap=amount ? space+amount*Math.max(0,q.shell+allowance) : space;
              const radius=q.r+gap*(s.attach?.gap??1);
              const r=v.distanceToSquared(q.v);
              if(r>=radius*radius || r<1e-12) continue;
              const h=Math.sqrt(r);
              const depth=radius-h;
              normal.subVectors(v,q.v).divideScalar(h);
              spin.crossVectors(lever,normal);
              if(held) spin.projectOnVector(along);
              if(row && k===0 && spin.lengthSq()>.0081) {
                const x=Math.abs(s.bind.x);
                const c=row[x>.431 ? 0 : x>.356 ? 1 : 2]!;
                if(depth>c.depth) {
                  c.radius=radius;
                  c.depth=depth;
                  c.lever.copy(lever);
                  c.offset.copy(v).sub(q.v).sub(lever);
                }
              }
              const w=depth*depth;
              sum.addScaledVector(spin,w*depth/(spin.lengthSq()+.0015));
              total+=w;
            }
          }
          if(total<1e-7) break;
          if(sum.lengthSq()===0) break;
          const amount=Math.min(sum.length()/total*1.12,held ? .10 : .21);
          swing.setFromAxisAngle(sum.normalize(),amount);
          change.premultiply(swing);
          for(const s of armSites) {
            const center=s.attach?.center??pivot;
            s.v.sub(center).applyQuaternion(swing).add(center);
          }
        }
        if(relax) relax.setComponent(i,settle(change,tier,catalogue));
        const delta=new Vector3(change.x,change.y,change.z);
        const angle=2*Math.atan2(delta.length(),change.w);
        if(held) {
          const turn=angle*Math.sign(delta.dot(along));
          return new Vector3(box && turn ? aroundTote(box,turn) : turn,0,0);
        }
        return delta.setLength(angle);
      },
      apply(rotations:Vector3[],held:boolean,t:number,bend:number) {
        gaitAt(rotations,t,spin);
        const angle=held ? spin.x : spin.length();
        if(Math.abs(angle)<1e-7 && bend<1e-7) return;
        if(held) {
          hand.getWorldQuaternion(world);
          pivot.setFromMatrixPosition(arm.matrixWorld);
          spin.setFromMatrixPosition(hand.matrixWorld).sub(pivot);
        }
        arm.parent!.getWorldQuaternion(local).invert();
        swing.setFromAxisAngle(spin.normalize(),angle);
        arm.quaternion.premultiply(swing.premultiply(local).multiply(local.invert()));
        if(held) hand.quaternion.copy(hand.parent!.getWorldQuaternion(swing).invert()).multiply(world);
        arm.updateMatrixWorld(true);
        if(bend>1e-7) {
          pivot.setFromMatrixPosition(arm.matrixWorld);
          joint.setFromMatrixPosition(elbow.matrixWorld);
          upper.subVectors(joint,pivot);
          lower.setFromMatrixPosition(hand.matrixWorld).sub(joint);
          hingeAxis.crossVectors(upper,lower).normalize();
          arm.getWorldQuaternion(local).invert();
          hingeAxis.applyQuaternion(local);
          elbow.quaternion.premultiply(swing.setFromAxisAngle(hingeAxis,bend));
          elbow.updateMatrixWorld(true);
        }
      },
    };
  });
  let key="",lastSurface="";
  let standing:StandingPose|undefined;
  let relaxedSuit=false;
  let skirt:ReturnType<typeof tierContact>|undefined;
  let placed:{source:FootPlacement|undefined;extra:number;opening:number;apply:FootPlacement}|undefined;
  function contact(source?:FootPlacement,extra=0,opening=0) {
    const standard=!extra && !opening && !breadth && !kneel;
    if(standard && !standing) return source;
    if(placed && placed.source===source && placed.extra===extra && placed.opening===opening) return placed.apply;
    const apply:FootPlacement=(...args)=>source?.(...args);
    // For an otherwise unmodified pose retain even absent fields. A
    // zero liftSpace and an unspecified liftSpace have different uses.
    if(standard) Object.assign(apply,source);
    else {
      apply.clearance=extra;
      apply.opening=opening;
      apply.liftSpace=liftSpace;
      apply.breadth=breadth;
      apply.kneel=kneel;
      apply.rise=source?.rise??0;
      if(source?.skirt) apply.skirt=true;
    }
    if(standing) apply.stance=standing;
    placed={source,extra,opening,apply};
    return apply;
  }
  const center=axis(),other=axis(),relaxed=axis();
  function boxPosition() {
    center.setFromMatrixPosition(knuckles[0]!.matrixWorld)
      .lerp(other.setFromMatrixPosition(knuckles[1]!.matrixWorld),.5);
    center.z-=handle.depth;
    return center;
  }
  let face:ReturnType<typeof points>|undefined,crown=.025;
  function headPatch() {
    face??=points(skin,(x,y)=>y>1.47 && Math.abs(x)<.132);
    face.fit();
    return face;
  }
  // In Chair the arms hold their span while the head can turn.
  // Include the whole sweep of the fitted nose in the shoulder solve.
  // A fixed span avoids pushing each elbow away on every passing frame.
  function faceSweep(pose:(time:number,contact?:FootPlacement)=>void,support?:FootPlacement) {
    const face=headPatch();
    if(!face.items.length) return shape;
    const tip=face.items.reduce((a,b)=>b.bind.z>a.bind.z ? b : a);
    const nose={...tip,bind:tip.bind.clone(),v:axis(),r:.023};
    nose.bind.z-=nose.r;
    const sweep:Site[]=[],patch=[nose];
    for(let k=0;k<24;k++) {
      pose(k/24,support);
      face.update(patch);
      if(!sweep.some(q=>q.v.distanceToSquared(nose.v)<.000025))
        sweep.push({...nose,v:nose.v.clone()});
    }
    return shape.concat(sweep);
  }
  // Scan the torso during a carry and the gesturing head during an
  // overhead lift. Keep one separation for the cycle so the box does
  // not slide along the abdomen or forehead as the contact changes.
  function clearance(count:number,pose:(time:number)=>void,overhead:boolean) {
    const patch=overhead ? headPatch() : front;
    const room=overhead ? crown : space+.011;
    let dz=0;
    for(let i=0;i<count;i+=2) {
      pose(i/count);
      boxPosition();
      patch.update(patch.items);
      for(const {v} of patch.items) {
        const {bottom,top,rear,left,right}=toteBounds;
        const x=v.x-center.x,y=v.y-center.y;
        if(x<left-room || x>right+room || y<bottom-room || y>top+room) continue;
        dz=Math.max(dz,v.z-center.z-rear+room);
      }
    }
    return dz;
  }
  return {
    contact,
    get key(){return key;},
    get crown(){return crown;},
    fit(p:Profile,topMesh?:SkinnedMesh,lowerMesh?:SkinnedMesh,costume?:SkinnedMesh) {
      // Reserve the front of the moving hair shell and eyewear without
      // rebuilding unrelated arm trajectories when the style changes.
      crown=Math.max(crownAllowance(p)+.007,p.glasses ? .033 : .025);
      const fitted=!!topMesh?.visible && tops[p.top-firstTop]?.cut==="jacket";
      const {top:upper,bottom,complete}=patterns(p);
      const lower=complete ? topMesh : lowerMesh;
      const cut=complete ? upper : bottom;
      const wide=!!lower?.visible && !p.surface && (p.legVolume>1 || p.hipEase>2 ||
        cut?.shape==="jump" || cut?.shape==="breeches" || cut?.shape==="lowrise" ||
        !!cut?.shape && (cut.cut==="skirt" || cut.cut==="dress"));
      // The graded costume cut includes every pleat and the fitted belt.
      // A change in belt height or spread also invalidates the arm path.
      const tier=p.peplum && !p.surface && costume?.visible ? costume : undefined;
      const surface=[bodyKey(p),fitKey(p)||p.stature,p.top,p.support,p.sleeves,p.bottom,p.ease,p.surface,p.footwear,
        p.hemLength,p.sleeveShape,p.sleeveVolume,fitted ? p.fabric : "",
        wide ? [p.legVolume,p.legLength,p.bottomFabric,p.fabric] : "",tier?.geometry.id].join(",");
      const suit=p.stance===2 && p.stanceArm===1 && !tier && !p.surface && !p.outer &&
        (upper?.cut==="jacket" || upper?.cut==="shirt") && bottom?.cut==="trousers";
      const value=surface+":"+stanceKey(p)+(suit ? ":relaxed" : "");
      if(key===value) return;
      key=value;
      relaxedSuit=suit;
      placed=undefined;
      if(lastSurface===surface) {
        // Swapping the load-bearing side or relaxing the arm changes
        // the solve, but leaves the fitted collision surfaces intact.
        standing=standingPose(p,breadth,body,topMesh,lowerMesh,tier);
        return;
      }
      lastSurface=surface;
      torso.fit();
      front.fit();
      // Measure the two surfaces that close against one another. The
      // signed distances include changes to abdominal and thigh depth.
      let abdomen=0,thigh=0;
      for(const {bind:{x,y,z}} of torso.items) {
        if(y>.99 && y<1.13 && Math.abs(x)<.114) abdomen=Math.max(abdomen,z);
        if(y>.69 && y<.81 && Math.abs(x)<.15) thigh=Math.max(thigh,z);
      }
      // Thicker thighs increase preferred step width (PMID 22939753).
      // Use medial clearance on the fitted surface, independent of the
      // sex and mass controls. Distances and bounds belong to this rig.
      const band=[.061,.038,.023],vertices=body.geometry.getAttribute("position");
      let rear=0,frontThigh=0,calf=0;
      for(let i=0;i<vertices.count;i++) {
        const y=vertices.getY(i),z=vertices.getZ(i);
        if(y>.714 && y<.78) {
          rear=Math.max(rear,-z);
          frontThigh=Math.max(frontThigh,z);
        }
        if(y>.278 && y<.41) calf=Math.max(calf,-z);
        const t=(vertices.getY(i)-.61)/.05,k=Math.round(t);
        if(k>=0 && k<3 && Math.abs(t-k)<.30) band[k]=Math.min(band[k]!,Math.abs(vertices.getX(i)));
      }
      // Folded knee depth follows the fitted thigh and calf surfaces.
      // Use the posterior thickness as well as the full thigh section.
      // The knee stays planted while the pelvis settles onto the shins.
      const depth=rear+.52*frontThigh+calf;
      kneel=MathUtils.clamp(.60*(depth-.174),0,.081);
      const gap=.25*band[0]!+.6*band[1]!+.4*band[2]!;
      breadth=.027*MathUtils.smoothstep(.051-gap,0,.032);
      standing=standingPose(p,breadth,body,topMesh,lowerMesh,tier);
      skirt=tier ? tierContact(tier) : undefined;
      room=MathUtils.smoothstep(abdomen+thigh,.254,.443);
      const top=fittedTop(p.top) ? 2 : p.top;
      space=top>=3 || top===1 ? .028 : .014;
      const extra=wide ? volume(lower!) : [];
      shape=packing(torso.items);
      full=extra.length ? shape.concat(extra) : undefined;
      upperArm=0;
      for(const side of sides) side.fit();
      jacket=fitted;
      if(jacket) measure(topMesh!,sides.flatMap(side=>side.sleeves()));
      // The upper arm reaches across the advancing thigh. Include the
      // rear of both triceps in the lane needed for a low grip. This
      // varies even among wearers with the same waist circumference.
      liftSpace=MathUtils.smoothstep(frontThigh+1.82*upperArm,.174,.280);
      lap=(!fittedBottom(p.bottom) && p.bottom>=3) || top>=16 ? .017 : .004;
    },
    capture(motion:string,count:number,pose:(time:number,contact?:FootPlacement)=>void,source?:FootPlacement):ReachTrack|undefined {
      // Keep the palms on the floor in supported poses.
      if(!key || motion==="table" || motion==="cat") return;
      const extra=holding(motion) ? clearance(count,pose,motion==="hoist") : 0;
      const opening=motion==="pickup" && !source?.skirt ? room : 0;
      const support=contact(source,extra,opening);
      const seated=motion==="heels" || motion==="hero";
      // These two supported cycles contain one slow shift of weight.
      // Interpolate the wrist and swivel between contact samples.
      if(seated) count=Math.min(count,24);
      const quiet=jacket && (motion==="idle" || motion==="listen");
      if(quiet) count=Math.min(count,36);
      const palms=seated ? sides.map(()=>[] as Vector3[]) : [];
      const held=holding(motion) || seated;
      // Keep planted hands and prop grips fixed. Their clothing
      // is fitted around the authored hand pose.
      const free=!held && motion!=="chair";
      const tier=free ? skirt : undefined;
      const projected=free && full;
      const obstacles=motion==="chair" ? faceSweep(pose,support) : projected || shape;
      const dressed=jacket && !held;
      const upright=["idle","scan","talk","explain","lean","listen","shrug"].includes(motion);
      const catalogue=relaxedSuit && stanceAvailable(motion);
      const rest=dressed && upright || catalogue ? Array.from({length:count},axis) : undefined;
      const guards=dressed && running(motion) || (projected || tier) && (walking(motion) || running(motion))
        ? sides.map(()=>Array.from({length:count},()=>[guard(),guard(),guard()])) : undefined;
      const tracks=sides.map(()=>[] as Vector3[]);
      for(let i=0;i<count;i++) {
        pose(i/count,support);
        const box=holding(motion) ? boxPosition() : undefined;
        torso.update(projected || shape);
        tier?.update();
        index(obstacles,space,dressed);
        sides.forEach((side,j)=>{
          if(seated) {
            const wrist=side.support();
            palms[j]!.push(wrist);
            side.place(wrist);
          }
          tracks[j]!.push(side.capture(held,box,dressed,guards?.[j]?.[i],rest?.[i],tier,catalogue));
        });
      }
      // A change in active contact from fingertip to palm can swing
      // the elbow sharply. Smooth the periodic rotations once at fit time.
      const sigma=seated ? .6 : quiet ? .65 : guards && running(motion) ? 2.63 : running(motion) ? 1.04 : 1.72;
      const relax=rest ? gaitSmooth(rest,sigma) : undefined;
      return {held,clearance:extra,opening,relax,palms:palms.map(path=>gaitSmooth(path,.53)),rotations:tracks.map((track,j)=>{
        const smooth=gaitSmooth(track,sigma);
        return guards ? clearPath(smooth,guards[j]!) : smooth;
      })};
    },
    drape(motion:string,pose:LapPose) {
      if(!skirt || !motion || holding(motion) || ["table","cat","chair","heels","hero"].includes(motion))return false;
      studio.copy(pose.world).invert();
      skirt.drape(pose,studio);
      let changed=false;
      for(const side of sides) if(side.release(skirt,motion)) changed=true;
      return changed;
    },
    apply(track:ReachTrack|undefined,phase:number) {
      if(!track) return;
      if(track.relax) gaitAt(track.relax,phase,relaxed);
      sides.forEach((side,j)=>{
        const path=track.palms[j];
        if(path) side.place(gaitAt(path,phase,axis()));
        side.apply(track.rotations[j]!,track.held,phase,track.relax ? relaxed.getComponent(j) : 0);
      });
    },
  };
}
