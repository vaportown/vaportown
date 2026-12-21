import { BufferAttribute, Matrix4, MathUtils, Quaternion, Vector3, type SkinnedMesh, type BufferGeometry } from "three";
import type { RigPath } from "./fitness-inertia";

const rows=12;
const smooth=MathUtils.smoothstep;
type Contact={point:Vector3;links:[string,number][]};

// Sample the posterior envelope of the actual fitted meshes, retaining
// the skinning weights so the curve bends with the spine and pelvis.
export function backProfile(surfaces:SkinnedMesh[],margin=.004) {
  const bands:Contact[]=[];
  const p=new Vector3();
  for(const mesh of surfaces) {
    const geo=mesh.geometry,pos=geo.getAttribute("position");
    const ids=geo.getAttribute("skinIndex"),weights=geo.getAttribute("skinWeight");
    for(let i=0;i<pos.count;i++) {
      p.fromBufferAttribute(pos,i);
      if(Math.abs(p.x)>.143 || p.y<.85 || p.y>1.536 || p.z>.015) continue;
      const bin=Math.floor((p.y-.85)/.023);
      if(bands[bin] && bands[bin]!.point.z<=p.z-margin) continue;
      const point=p.clone();
      point.z-=margin;
      const links:[string,number][]=[];
      for(let j=0;j<4;j++) {
        const weight=weights.getComponent(i,j);
        if(weight>0) links.push([mesh.skeleton.bones[ids.getComponent(i,j)]!.name,weight]);
      }
      bands[bin]={point,links};
    }
  }
  return bands.filter(Boolean);
}

function collisions(track:RigPath,back:Contact[],spine:number) {
  const a=new Vector3(),b=new Vector3();
  const samples=back.map(({point,links})=>({point,
    bones:links.map(([name,w])=>[track.indices.get(name)??spine,w] as const)}));
  return track.frames.map(matrices=>{
    const inverse=matrices[spine]!.clone().invert();
    const z=new Float32Array(76).fill(.034);
    // Project into thoracic coordinates. Taking the most posterior hit
    // at each height handles folds in this curve during a deep squat.
    let y0=0,z0=0;
    for(let i=0;i<samples.length;i++) {
      const {point,bones}=samples[i]!;
      a.setScalar(0);
      for(const [j,w] of bones) a.addScaledVector(b.copy(point).applyMatrix4(matrices[j]!),w);
      a.applyMatrix4(inverse);
      const y=(a.y-.816)*100;
      if(i) {
        const low=Math.max(0,Math.floor(Math.min(y0,y))),high=Math.min(z.length-1,Math.ceil(Math.max(y0,y)));
        for(let k=low;k<=high;k++) {
          const u=y===y0 ? 0 : MathUtils.clamp((k-y0)/(y-y0),0,1);
          z[k]=Math.min(z[k]!,z0+(a.z-z0)*u);
        }
      }
      y0=y;z0=a.z;
    }
    // Bridge sparse scanlines around the neck and the lower back.
    // Limit slope in the sampled envelope to avoid sharp contact ridges.
    for(let i=1;i<z.length;i++) z[i]=Math.min(z[i]!,z[i-1]!+.010);
    for(let i=z.length-2;i>=0;i--) z[i]=Math.min(z[i]!,z[i+1]!+.010);
    return z;
  });
}

export type GuideSettings={top:number;bottom:number;columns:number;bound:boolean;braid:boolean};
export function restGuides({top,bottom,columns,bound,braid}:GuideSettings) {
  return Array.from({length:columns*(rows+1)},(_,i)=>{
    const u=columns===1 ? 0 : 2*(i%columns)/(columns-1)-1;
    const t=Math.floor(i/columns)/rows,y=top+(bottom-top)*t;
    const x=u*.132;
    let z=bound ? -.094-.027*Math.sin(t*Math.PI*.8) :
      -.055-.037*smooth(t,0,.37)+.021*smooth(t,.5,1);
    if(!bound && !braid) z+=u*u*(.009+.024*(1-smooth(t,0,.18)));
    return new Vector3(x,y,z);
  });
}

function between(a:Matrix4,b:Matrix4,t:number,out:Matrix4) {
  const f=a.elements,g=b.elements;
  for(let i=0;i<16;i++) out.elements[i]=f[i]!+(g[i]!-f[i]!)*t;
}

const gap=(z:Float32Array,y:number)=>{
  const k=MathUtils.clamp((y-.816)*100,0,z.length-1.001),a=Math.floor(k);
  return z[a]!+(z[a+1]!-z[a]!)*(k-a);
};

// Dynamic Follow-The-Leader, Müller, Kim, and Chentanez (2012), eq. 9.
// Project each segment to its rest length, then let its parent feel
// part of the impulse on the next velocity step. Run in studio metres.
// The actor's orbit and the order in which frames are viewed never feed
// the solver. Store guide transforms relative to the rigid scalp.
export function solveGuides(track:RigPath,back:Contact[],config:GuideSettings,duration:number,envelope?:Float32Array[],crosswind=0) {
  const {columns,bound,braid}=config;
  const f=track.frames,n=f.length,h=track.indices.get("Head"),chest=track.indices.get("Spine2");
  if(h===undefined || chest===undefined || !n || !Number.isFinite(crosswind) || !(duration>=.6 && duration<=6))
    throw RangeError("Invalid hair motion");
  const wall=envelope??collisions(track,back,chest);
  const rest=restGuides(config);
  const steps=Math.ceil(136*duration/n),dt=duration/(n*steps);
  const drag=Math.exp(-(braid ? 7.3 : 8.6)*dt);
  const airSpeed=Math.min(6,Math.max(0,track.distance/duration));
  const predicted=rest.map(v=>v.clone()),q=rest.map(v=>v.clone());
  const world=rest.map(v=>v.clone().applyMatrix4(f[0]![h]!));
  const velocity=rest.map(()=>new Vector3()),reaction=rest.map(()=>new Vector3());
  const lengths=rest.map((v,i)=>i<columns ? 0 : v.distanceTo(rest[i-columns]!));
  const head=new Matrix4(),torso=new Matrix4(),local=new Matrix4(),relative=new Matrix4();
  const a=new Vector3(),b=new Vector3(),delta=new Vector3();
  const windward=rest.slice(0,columns).map(()=>new Vector3());
  const warm=Math.ceil(1.52/duration);
  const samples:Vector3[][]=[];
  for(let k=-warm*n+1;k<=n;k++) {
    const to=((k%n)+n)%n,from=(to+n-1)%n;
    for(let step=1;step<=steps;step++) {
      const t=step/steps;
      between(f[from]![h]!,f[to]![h]!,t,head);
      between(f[from]![chest]!,f[to]![chest]!,t,torso);
      local.copy(torso).invert();
      relative.multiplyMatrices(local,head);
      for(let i=0;i<world.length;i++) {
        const s=Math.floor(i/columns)/rows;
        const p=predicted[i]!,r=rest[i]!;
        if(i<columns) {
          windward[i]!.copy(r).applyMatrix4(head);
          q[i]!.copy(r).applyMatrix4(relative);
          continue;
        }
        // Restore the styling close to the tie. Below the neck, reduce
        // the pull of the head so turning it can't lift the entire tail.
        const hold=(bound ? .058 : .025)+(bound ? .24 : .16)*(1-s);
        const drive=1-smooth(s,0,bound ? .74 : .43);
        const stiffness=(braid ? 43 : 53)+690*drive*drive;
        a.copy(r).applyMatrix4(head);
        b.copy(r).applyMatrix4(torso);
        b.lerp(a,hold+(1-hold)*drive).sub(world[i]!);
        p.copy(world[i]!).addScaledVector(velocity[i]!,dt*drag).addScaledVector(b,stiffness*dt*dt);
        p.y-=9.81*dt*dt;
        // The preview follows the actor. Use the forward distance per
        // stride to recover air velocity in this translating frame.
        const v=velocity[i]!,wind=airSpeed+v.z,side=v.x-crosswind;
        const friction=dt*dt*(braid ? .24 : .47)*Math.sqrt(side*side+wind*wind);
        p.z-=wind*friction;
        p.x-=side*friction;
        // Aerodynamic loading aligns a loose section behind its root.
        // The restoring moment scales with relative speed squared.
        const span=world[i]!.x-windward[i%columns]!.x;
        p.x-=dt*dt*airSpeed*airSpeed*span*(bound ? 5.2 : 8.4)*s;
        p.applyMatrix4(local);
        q[i]!.copy(p);
      }
      // Resist abrupt local changes in curvature. This three-point bend
      // constraint applies equal and opposite impulses to the neighbors.
      for(let i=columns;i+columns<q.length;i++) {
        const u=q[i-columns]!,v=q[i]!,w=q[i+columns]!;
        delta.copy(u).add(w).addScaledVector(v,-2).multiplyScalar(.102);
        if(i>=2*columns) u.addScaledVector(delta,-.5);
        w.addScaledVector(delta,-.5);
        v.add(delta);
      }
      // The outer guides of a continuous sheet of hair can slide a little
      // relative to the centre, but not collapse onto the same strand.
      if(columns>1) for(let i=columns;i<q.length;i++) {
        if(i%columns===0) continue;
        const d=rest[i]!.x-rest[i-1]!.x;
        delta.subVectors(q[i]!,q[i-1]!);
        const distance=Math.max(.0001,delta.length());
        delta.multiplyScalar(.27*(1-d/distance));
        q[i]!.sub(delta);
        q[i-1]!.add(delta);
      }
      for(let i=columns;i<q.length;i++) {
        const p=q[i]!,parent=q[i-columns]!,length=lengths[i]!;
        delta.subVectors(p,parent);
        if(delta.lengthSq()<1e-12) delta.set(0,-1,0);
        delta.normalize();
        // A section resists bending relative to the preceding segment.
        // Limit folding at the root and during a hard landing.
        a.subVectors(rest[i]!,rest[i-columns]!).normalize();
        if(i>=2*columns) {
          b.subVectors(parent,q[i-2*columns]!).normalize();
          a.lerp(b,.56).normalize();
        }

        const cosine=a.dot(delta),angle=bound ? .48 : .4;
        if(cosine<Math.cos(angle)) {
          delta.addScaledVector(a,-cosine).normalize().multiplyScalar(Math.sin(angle))
            .addScaledVector(a,Math.cos(angle)).normalize();
        }
        p.copy(parent).addScaledVector(delta,length);
        const s=Math.floor(i/columns)/rows;
        const radius=bound ? .031 : braid ? .014+.019*(1-s) : .024;
        // Work on the rest-length sphere. Projecting only in z stretches
        // the guide when the head and the chest turn in opposite directions.
        for(let pass=0;pass<2;pass++) {
          const limit=MathUtils.lerp(gap(wall[from]!,p.y),gap(wall[to]!,p.y),t)-radius;
          if(p.z<=limit || p.y>1.558) break;
          const dz=Math.max(-.83*length,limit-parent.z);
          const dx=p.x-parent.x,dy=Math.min(-.26*length,p.y-parent.y);
          const tangent=Math.hypot(dx,dy);
          const span=Math.sqrt(Math.max(0,length*length-dz*dz));
          p.x=parent.x+(tangent>1e-7 ? dx*span/tangent : 0);
          p.y=parent.y+(tangent>1e-7 ? dy*span/tangent : -span);
          p.z=parent.z+dz;
        }
        reaction[i]!.subVectors(p,predicted[i]!);
      }
      for(let i=0;i<q.length;i++) {
        const p=q[i]!;
        p.applyMatrix4(torso);
        if(i>=columns) {
          const v=velocity[i]!.subVectors(p,world[i]!);
          if(i+columns<q.length) {
            a.copy(reaction[i+columns]!).applyMatrix4(torso).sub(b.setFromMatrixPosition(torso));
            v.addScaledVector(a,braid ? -.7 : -.66);
          }
          v.divideScalar(dt).clampLength(0,7);
        }
        world[i]!.copy(p);
      }
    }
    if(k>0) {
      local.copy(head).invert();
      samples[to]=world.map(p=>p.clone().applyMatrix4(local));
    }
  }
  return samples;
}

// Scatter guide transforms over the panels. Cache material coordinates at
// fit time. UV splits share the same interpolation in physical space.
export function guidedHair(g:BufferGeometry,config:GuideSettings) {
  const {columns,top,bottom,bound}=config;
  const p=g.getAttribute("position"),normal=g.getAttribute("normal");
  const tail=g.getAttribute("tail");
  // A skinned ponytail shares these buffers with UVs and joint indices.
  // Snapshot and restore the two attributes without overwriting a stride.
  const points=new BufferAttribute(new Float32Array(p.count*3),3);
  const normals=new BufferAttribute(new Float32Array(p.count*3),3);
  const ids:number[]=[],nodes:number[]=[],blend:number[]=[];
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(y>=top || (bound && tail && !tail.getX(i))) continue;
    const along=MathUtils.clamp(rows*(top-y)/(top-bottom),0,rows-.00001);
    const across=columns===1 ? 0 : MathUtils.clamp((x/.264+.5)*(columns-1),0,columns-1.00001);
    const a=Math.floor(along),b=Math.floor(across),s=along-a,t=across-b;
    const w=smooth(top-y,0,bound ? .042 : .071)*(bound ? 1 :
      1-smooth(z,-.014,.051)*smooth(y,1.465,1.566));
    if(w<=0) continue;
    points.setXYZ(i,x,y,z);
    normals.setXYZ(i,normal.getX(i),normal.getY(i),normal.getZ(i));
    ids.push(i);
    nodes.push(a*columns+b);
    blend.push((1-t)*(1-s)*w,t*(1-s)*w,(1-t)*s*w,t*s*w,1-w);
  }
  const rest=restGuides(config);
  const offset=rest.map(()=>new Vector3()),orientation=rest.map(()=>new Quaternion());
  const a=new Vector3(),b=new Vector3(),v=new Vector3(),n=new Vector3();
  const toTorso=new Matrix4(),toHead=new Matrix4(),head=new Matrix4();
  const posterior=new Vector3(),section=new Vector3();
  let envelope:Float32Array[]=[];
  const stride=columns>1 ? [0,1,columns,columns+1] : [0,columns];
  let back:Contact[]=[],source:RigPath|undefined,period=0,breeze=0;
  let animation:Vector3[][]=[],moving=false,last=-1;
  return {
    fit(profile:Contact[]) {
      back=profile;
      source=undefined;
    },
    sample(track:RigPath|undefined,phase:number,duration:number,wind=0) {
      if(!track) {
        if(!moving) return;
        moving=false;
        for(const i of ids) {
          p.setXYZ(i,points.getX(i),points.getY(i),points.getZ(i));
          normal.setXYZ(i,normals.getX(i),normals.getY(i),normals.getZ(i));
        }
        p.needsUpdate=normal.needsUpdate=true;
        return;
      }
      if(track!==source || period!==duration || wind!==breeze) {
        envelope=collisions(track,back,track.indices.get("Spine2")!);
        animation=solveGuides(track,back,config,duration,envelope,wind);
        breeze=wind;
        source=track;
        period=duration;
        moving=false;
      }
      if(moving && phase===last) return;
      moving=true;
      last=phase;
      const t=Number.isFinite(phase) ? (phase-Math.floor(phase))*animation.length : 0;
      const j=Math.floor(t);
      const k=(j+1)%animation.length;
      const frame=animation[j]!,next=animation[k]!;
      const spine=track.indices.get("Spine2")!,skull=track.indices.get("Head")!;
      between(track.frames[j]![spine]!,track.frames[k]![spine]!,t-j,toHead);
      between(track.frames[j]![skull]!,track.frames[k]![skull]!,t-j,head);
      toTorso.copy(toHead).invert().multiply(head);
      toHead.copy(toTorso).invert();
      posterior.set(0,0,-1).transformDirection(toHead);
      const near=envelope[j]!,far=envelope[k]!,fraction=t-j;
      for(let i=0;i<offset.length;i++) {
        offset[i]!.copy(frame[i]!).lerp(next[i]!,t-j);
      }
      for(let i=0;i<offset.length;i++) {
        const lo=i<columns ? i : i-columns,hi=i>=rows*columns ? i : i+columns;
        a.subVectors(rest[hi]!,rest[lo]!).normalize();
        b.subVectors(offset[hi]!,offset[lo]!).normalize();
        orientation[i]!.setFromUnitVectors(a,b);
      }
      for(let j=0;j<ids.length;j++) {
        const idx=ids[j]!,start=nodes[j]!;
        a.fromBufferAttribute(points,idx);
        n.fromBufferAttribute(normals,idx);
        v.copy(a).multiplyScalar(blend[5*j+4]!);
        b.copy(n).multiplyScalar(blend[5*j+4]!);
        for(const step of stride) {
          const index=start+step;
          const w=blend[5*j+(columns===1 ? step*2 : step>=columns ? 2+step-columns : step)]!;
          const q=orientation[index]!;
          a.fromBufferAttribute(points,idx).sub(rest[index]!).applyQuaternion(q).add(offset[index]!);
          v.addScaledVector(a,w);
          b.addScaledVector(n.fromBufferAttribute(normals,idx).applyQuaternion(q),w);
        }
        // The guide represents the middle of a lock. Enforce a final
        // unilateral contact on the inner edge of the actual panels.
        section.copy(v).applyMatrix4(toTorso);
        const {x,y,z}=section;
        if(y<1.543 && y>.815 && Math.abs(x)<.227) {
          const limit=MathUtils.lerp(gap(near,y),gap(far,y),fraction)-.003;
          const gapZ=z-limit;
          if(gapZ>-.009) {
            const correction=gapZ>=.009 ? gapZ : (gapZ+.009)**2/.036;
            const fade=(1-smooth(y,1.484,1.543))*(1-smooth(Math.abs(x),.148,.227));
            v.addScaledVector(posterior,fade*correction);
          }
        }
        p.setXYZ(idx,v.x,v.y,v.z);
        b.normalize();
        normal.setXYZ(idx,b.x,b.y,b.z);
      }
      p.needsUpdate=normal.needsUpdate=true;
    },
  };
}
