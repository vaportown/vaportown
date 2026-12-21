import { mountedBlade } from "./fitness-sew-tie";
import { canStage, stageCloth } from "./fitness-sew-queue";
import { sleeveNormals } from "./fitness-sew-crease";
import { draftPattern } from "./fitness-sew-pattern";
import { tucked } from "./fitness-hem";
import { type Impact, panelImpacts } from "./fitness-impact";
import { ribBalance } from "./fitness-sew-rib";
import { waistband, type LapPose } from "./fitness-lap";
import { MathUtils, Matrix4, Vector3, type BufferGeometry, type Skeleton } from "three";
import { solveCloth, textiles } from "./fitness-cloth";
import type { RigPath } from "./fitness-inertia";
import { patterns, type Pattern } from "./fitness-patterns";
import type { garmentSurface } from "./fitness-surface";
import type { Profile } from "./roster";

const smooth=MathUtils.smoothstep,tau=2*Math.PI;
type Zone="sleeve"|"trunk"|"leg";
type Sample={id:number;u:number;s:number;r:number;amount:number};
type Measure={zone:Zone;origin:Vector3;along:Vector3;side:Vector3;front:Vector3;samples:Sample[];bend?:ReturnType<typeof sleeveAxis>};

// The elbow is bent in the bind pose. A straight shoulder-to-wrist
// centreline can pass through the cloth on the inside of the bend.
// Round the joint over a short quadratic arc and keep a common normal
// to its plane, so warp threads never change angular order at the join.
export function sleeveAxis(origin:Vector3,elbow:Vector3,hand:Vector3) {
  const upper=elbow.clone().sub(origin);
  const elbowAt=upper.length();
  upper.normalize();
  const lower=hand.clone().sub(elbow).normalize();
  const change=lower.clone().sub(upper);
  const side=new Vector3().crossVectors(upper,lower);
  if(side.lengthSq()<1.e-7) return;
  side.normalize();
  if(side.x<0) side.negate();
  const center=new Vector3(),along=new Vector3(),front=new Vector3(),offset=new Vector3();
  const arc={origin:center,along,side,front};
  const width=Math.min(.082,.68*elbowAt);
  function at(s:number) {
    const x=s-elbowAt,t=MathUtils.clamp(.5+.5*x/width,0,1);
    const advance=x>width ? x : width*t*t;
    center.copy(origin).addScaledVector(upper,s).addScaledVector(change,advance);
    along.copy(upper).addScaledVector(change,t);
    front.crossVectors(along,side).normalize();
    return arc;
  }
  function station(p:Vector3) {
    const h=offset.subVectors(p,elbow).dot(upper);
    if(h< -width) return elbowAt+h;
    const r=offset.dot(lower);
    if(r>width) return elbowAt+r;
    let s=elbowAt+.5*(h+r);
    // Solve the perpendicular projection using the first and second
    // derivatives of the same arc, with no lookup-table quantisation.
    for(let k=0;k<4;k++) {
      at(s);
      offset.subVectors(p,center);
      const den=along.lengthSq()-offset.dot(change)*.5/width;
      const step=offset.dot(along)/Math.max(.21,den);
      s+=step;
      if(Math.abs(step)<1.e-7) break;
    }
    return s;
  }
  return {at,station};
}

// Use joint axes, not texture coordinates. The atlas jumps from a cuff
// to a pocket across UV seams. Several layers of one cuff should share a
// movement, and the shoulder and waist seams should stay attached.
function measure(g:BufferGeometry,skeleton:Skeleton,pattern:Pattern) {
  const {bones,boneInverses}=skeleton;
  const joint=(name:string)=>new Vector3().setFromMatrixPosition(
    boneInverses[bones.findIndex(b=>b.name===name)]!.clone().invert());
  const section=(zone:Zone,origin:Vector3,end:Vector3):Measure=>{
    const along=end.sub(origin).normalize();
    const side=new Vector3(-along.y,along.x,0).normalize();
    const front=new Vector3().crossVectors(along,side);
    return {zone,origin,along,side,front,samples:[]};
  };
  const trunk=section("trunk",new Vector3(0,1.349,.026),new Vector3(0,1,.026));
  const arms=["Left","Right"].map(s=>{
    const elbow=joint(s+"ForeArm"),hand=joint(s+"Hand");
    const origin=joint(s+"Arm").lerp(elbow,.29);
    const arm=section("sleeve",origin,hand.clone());
    // A straight projection through a folded elbow can place a
    // few sleeve points almost on the axis. Keep the warp and the
    // wrinkle field on the same continuous centreline.
    if(pattern.cut==="jacket" || pattern.cut==="tee" || pattern.cut==="shirt")
      arm.bend=sleeveAxis(origin,elbow,hand);
    return arm;
  });
  const legs=["Left","Right"].map(s=>section("leg",joint(s+"UpLeg").lerp(joint(s+"Leg"),pattern.cut==="shorts" ? -.015 : .30),joint(s+"Foot")));
  const bottom=pattern.cut==="trousers" || pattern.cut==="shorts";
  const suit=pattern.cut==="one-piece";
  const p=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const warpAxis=g.getAttribute("warpAxis");
  const arm=bones.map(b=>/Arm|Hand/.test(b.name));
  const buttoned=pattern.cut==="shirt" || pattern.panel===4 && pattern.cut==="jacket" || pattern.panel===9 && pattern.cut==="tee";
  const closures=buttoned ? g.getAttribute("panelCut") : undefined;
  // The turnback follows the hem after collision and adds no second
  // set of masses to the moving trouser panel.
  const pressed=bottom && pattern.panel<4 ? g.getAttribute("panelCut") : undefined;
  const v=new Vector3();
  for(let i=0;i<p.count;i++) {
    if(closures && closures.getZ(i)<-.5) continue;
    if(pressed && pressed.itemSize===4 && pressed.getW(i)<.5) continue;
    v.fromBufferAttribute(p,i);
    const sign=Number(v.x<0);
    let amount=1,place=trunk;
    if(bottom || (suit && v.y<.91)) place=legs[sign]!;
    else {
      let attached=0;
      for(let k=0;k<4;k++) if(arm[ids.getComponent(i,k)!]) attached+=weights.getComponent(i,k);
      if(attached>.48) {
        place=arms[sign]!;
        amount=smooth(attached,.48,.86);
      } else {
        amount=(1-smooth(attached,.06,.48))*(suit ? smooth(v.y,.935,1.155) : 1);
      }
    }
    const {bend,samples}=place;
    const h=bend?.station(v);
    const {origin,along,side,front}=h===undefined ? place : bend!.at(h);
    v.sub(origin);
    const s=h??v.dot(along);
    if(warpAxis && place!==trunk) {
      const follow=place.zone==="sleeve" ? amount : smooth(s,-.075,.052);
      warpAxis.setXYZ(i,-along.x*follow,1.-follow*(1.+along.y),-along.z*follow);
    }
    if(s<0 || !amount) continue;
    const a=v.dot(side),b=v.dot(front),r=Math.hypot(a,b);
    if(r<.008) continue;
    samples.push({id:i,u:MathUtils.euclideanModulo(Math.atan2(a,b)/tau,1),s,r,amount});
  }
  return [trunk,...legs,...arms].filter(z=>z.samples.length>=24);
}

export function garmentPalette(path:RigPath,jointNames:string[][],weights:number[][]) {
  const base=new Matrix4();
  const joints=jointNames.map(names=>names.map(name=>{
    const index=path.indices.get(name);
    if(index===undefined) throw Error("Missing garment joint "+name);
    return index;
  }));
  const palette=(frame:Matrix4[],i:number)=>{
    const out=base.elements;
    const ids=joints[i]!,values=weights[i]!;
    if(!ids.length) {out.fill(0);return base;}
    if(ids.length===1) return base.copy(frame[ids[0]!]!);
    // Skinning is limited to four joints. Accumulate each matrix
    // element once in register order, preserving the blend order.
    const a=frame[ids[0]!]!.elements,w=values[0]!;
    const b=frame[ids[1]!]!.elements,x=values[1]!;
    if(ids.length===2) {
      for(let j=0;j<16;j++) out[j]=a[j]!*w+b[j]!*x;
    } else {
      const c=frame[ids[2]!]!.elements,y=values[2]!;
      const d=ids.length===4 ? frame[ids[3]!]!.elements : c,z=values[3]??0;
      for(let j=0;j<16;j++) out[j]=a[j]!*w+b[j]!*x+c[j]!*y+d[j]!*z;
    }
    return base;
  };
  return palette;
}

// Resample each worn part onto cross-sections. The same stations
// define both the moving contact guide and the separate flat pieces
// that will be sewn to fit it. The display mesh keeps its fine detail.
export function garmentPanel(g:BufferGeometry,skeleton:Skeleton,m:Measure,profile:Profile) {
  const {zone,origin,along,side,front,samples}=m;
  const trunk=zone==="trunk",arm=zone==="sleeve";
  const length=samples.reduce((v,s)=>Math.max(v,s.s),0);
  if(length<.046) return;
  const columns=trunk ? 20 : arm ? 10 : 12;
  const rows=Math.max(4,Math.ceil(length/(arm ? .055 : .067))+1),count=rows*columns;
  const p=g.getAttribute("skinIndex"),load=g.getAttribute("skinWeight");
  const value=new Float64Array(count),mass=value.slice();
  // A source sample influences up to 36 nearby stations. Resolve
  // the four joint names once, then accumulate dense numeric weights.
  const names=new Map<string,number>();
  const slot=skeleton.bones.map(({name},i)=>{
    if(!names.has(name)) names.set(name,i);
    return names.get(name)!;
  });
  const stride=slot.length;
  const jointsAt=Array.from({length:count},()=>[] as number[]);
  const masses=new Float64Array(stride*count);
  const bones=new Int32Array(4),factors=new Float64Array(4);
  const address=(row:number,col:number)=>row*columns+(col+columns)%columns;
  const ease=[1,.61,1.32,1.7][profile.ease]!;
  const links=new Float32Array(samples.length*9);
  const cloth=g.getAttribute("warp").array as Float32Array;
  samples.forEach(({id,u,s,r,amount},i)=>{
    const x=u*columns,y=Math.min(rows-1.00001,s/length*(rows-1)),col=Math.floor(x),row=Math.floor(y);
    const height=s/length;
    const gain=amount*smooth(height,0,.32);
    const first=i*9;
    cloth[4*id]=Math.sin(u*tau)*r;
    cloth[4*id+1]=Math.cos(u*tau)*r;
    cloth[4*id+2]=s;
    links[first]=id*3;
    for(let j=0;j<4;j++) {
      const a=col+j%2,b=row+(j>>1);
      links[first+1+j]=3*address(b,a);
      links[first+5+j]=gain*(1-Math.abs(x-a))*(1-Math.abs(y-b));
    }
    let used=0;
    for(let c=0;c<4;c++) {
      const weight=load.getComponent(id,c);
      if(weight<.001) continue;
      bones[used]=slot[p.getComponent(id,c)]!;
      factors[used++]=weight;
    }
    for(let a=col-2;a<=col+3;a++) for(let b=Math.max(0,row-2);b<=Math.min(rows-1,row+3);b++) {
      const k=address(b,a);
      const w=amount*Math.exp(-.72*((a-x)**2+1.5*(b-y)**2));
      mass[k]=mass[k]!+w;
      value[k]=value[k]!+w*r;
      for(let c=0;c<used;c++) {
        const bone=bones[c]!,offset=k*stride+bone;
        if(!masses[offset]) jointsAt[k]!.push(bone);
        masses[offset]=masses[offset]!+w*factors[c]!;
      }
    }
  });
  const limits=new Float32Array(count),gaps=limits.slice();
  const points=new Float32Array(count*3),normals=points.slice();
  const jointNames:string[][]=[],weights:number[][]=[];
  const v=new Vector3(),radial=new Vector3();
  for(let i=0;i<count;i++) {
    const theta=i%columns*tau/columns,h=Math.floor(i/columns)/(rows-1);
    const frame=m.bend?.at(h*length);
    radial.copy(frame?.front??front).multiplyScalar(Math.cos(theta)).addScaledVector(frame?.side??side,Math.sin(theta));
    let nearest=i;
    if(mass[i]!<1e-7) {
      let d=Infinity;
      for(let k=0;k<count;k++) if(mass[k]!>=1e-7) {
        const dx=Math.abs(i%columns-k%columns);
        const score=Math.min(dx,columns-dx)**2+3*(Math.floor(i/columns)-Math.floor(k/columns))**2;
        if(score<d) {nearest=k;d=score;}
      }
    }
    if(!mass[nearest]) return;
    if(frame) v.copy(frame.origin);
    else v.copy(origin).addScaledVector(along,h*length);
    v.addScaledVector(radial,value[nearest]!/mass[nearest]!);
    v.toArray(points,i*3);
    radial.toArray(normals,i*3);
    const start=nearest*stride;
    const rank=jointsAt[nearest]!.slice().sort((a,b)=>masses[start+b]!-masses[start+a]!).slice(0,4);
    const total=rank.reduce((sum,index)=>sum+masses[start+index]!,0);
    jointNames.push(rank.map(index=>skeleton.bones[index]!.name));
    weights.push(rank.map(index=>masses[start+index]!/total));
    const free=arm ? .015 : trunk ? .024 : length<.22 ? .013 : .026;
    const cuff=trunk ? 1 : arm ? 1-.57*smooth(h,.85,1) : 1;
    const slack=ease*smooth(h,0,.28)*cuff;
    limits[i]=free*slack*(.48+.52*h);
    gaps[i]=slack*(arm ? .0028 : .004)*(1+.6*h);
  }
  const draft=draftPattern(points,columns,zone,profile.ease);
  const grid={columns,points,limits,gaps,draft};
  const posePalette=(path:RigPath)=>garmentPalette(path,jointNames,weights);
  function drivers(path:RigPath,palette:ReturnType<typeof posePalette>) {
    return path.frames.map(frame=>{
      const guide=new Float32Array(points.length),outward=new Float32Array(points.length);
      for(let i=0;i<count;i++) {
        const matrix=palette(frame,i);
        v.fromArray(points,i*3).applyMatrix4(matrix).toArray(guide,i*3);
        v.fromArray(normals,i*3).transformDirection(matrix).toArray(outward,i*3);
      }
      return {guide,capsules:new Float32Array(0),outward};
    });
  }
  function inputs(path:RigPath,seconds:number,fabric:number,wind:number,
    palette:ReturnType<typeof posePalette>):Parameters<typeof solveCloth> {
    return [grid,drivers(path,palette),textiles[fabric]!,seconds,{wind,travel:path.distance,gravity:9.80665}];
  }
  let staged:{path:RigPath;seconds:number;fabric:number;wind:number;take:NonNullable<ReturnType<typeof stageCloth>>}|undefined;
  function stage(path:RigPath,seconds:number,fabric:number,wind:number,signal:AbortSignal) {
    if(!canStage(signal)) return;
    staged?.take();
    const take=stageCloth(signal,inputs(path,seconds,fabric,wind,posePalette(path)));
    staged=take ? {path,seconds,fabric,wind,take} : undefined;
  }
  function solve(path:RigPath,seconds:number,fabric:number,wind:number) {
    const palette=posePalette(path);
    const pending=staged?.take();
    const match=staged && staged.path===path && staged.seconds===seconds && staged.fabric===fabric &&
      staged.wind===wind ? pending : undefined;
    staged=undefined;
    const params=match?.inputs??inputs(path,seconds,fabric,wind,palette),frames=params[1];
    const track=match?.track??solveCloth(...params);
    // Measure compression along the warp on the driven and free
    // surfaces. Filtering in panel space keeps the fine folds attached
    // as the large wrinkles propagate around a bending elbow or knee.
    const dist=(p:Float32Array,i:number,j:number)=>v.fromArray(p,i*3).distanceTo(radial.fromArray(p,j*3));
    const strain=track.map((positions,f)=>{
      const values=new Float32Array(count);
      for(let i=columns;i<count;i++) {
        const length=Math.max(.00001,draft.warp[i]!);
        const anchor=dist(frames[f]!.guide,i,i-columns);
        const actual=dist(positions,i,i-columns);
        const compression=1-(anchor*.75+actual*.25)/length;
        const value=MathUtils.clamp(compression,-.24,.48);
        values[i]=values[i]!+value*(i+columns<count ? .5 : 1);
        values[i-columns]=values[i-columns]!+value*.5;
      }
      return values;
    });
    const rest=new Vector3(),next=new Float32Array(points.length);
    for(let k=0;k<track.length;k++) {
      const f=track[k]!,frame=path.frames[k]!;
      for(let i=0;i<count;i++) {
        const mat=palette(frame,i);
        if(mat.determinant()<.05) v.setScalar(0);
        else v.fromArray(f,i*3).applyMatrix4(mat.invert()).sub(rest.fromArray(points,i*3)).clampLength(0,limits[i]!);
        v.toArray(f,i*3);
      }
      // Filter the displacement rather than the positions. This keeps
      // tailored creases and seams and removes one-cell solver noise.
      for(let pass=0;pass<2;pass++) {
        for(let i=0;i<count;i++) {
          const row=Math.floor(i/columns),col=i%columns;
          const a=address(row,col-1)*3,b=address(row,col+1)*3;
          const c=address(Math.max(0,row-1),col)*3,d=address(Math.min(rows-1,row+1),col)*3;
          const smooth=pass===0 ? .69 : .51;
          for(let j=0;j<3;j++) {
            const m=i*3+j;
            next[m]=!row ? 0 : MathUtils.lerp(f[m]!,(f[a+j]!+f[b+j]!+f[c+j]!+f[d+j]!)*.25,smooth);
          }
          v.fromArray(next,3*i);
          radial.fromArray(normals,3*i);
          v.addScaledVector(radial,Math.max(0,-gaps[i]!-v.dot(radial)));
          v.clampLength(0,limits[i]!).toArray(next,3*i);
        }
        f.set(next);
      }
    }
    const inverse=new Matrix4();
    const impulse=panelImpacts(grid,fabric,(phase,k)=>{
      const frame=Math.round((phase-Math.floor(phase))*path.frames.length)%path.frames.length;
      const pose=palette(path.frames[frame]!,k);
      return pose.determinant()<.05 ? inverse.identity() : inverse.copy(pose).invert();
    });
    return {track,strain,impulse};
  }
  const delta=points.slice();
  const stress=new Float32Array(count);
  function apply({track,strain,impulse}:ReturnType<typeof solve>,phase:number,rest:Float32Array,out:Float32Array,events:readonly Impact[]) {
    const t=(phase-Math.floor(phase))*track.length,i=Math.floor(t);
    const l=track[i]!,r=track[(i+1)%track.length]!;
    for(let j=0;j<delta.length;j++) delta[j]=MathUtils.lerp(l[j]!,r[j]!,t-i);
    if(events.length) {
      impulse(events,delta);
      for(let k=0;k<count;k++) {
        radial.fromArray(normals,3*k);
        v.fromArray(delta,3*k);
        v.addScaledVector(radial,Math.max(0,-gaps[k]!-v.dot(radial)));
        v.clampLength(0,limits[k]!).toArray(delta,3*k);
      }
    }
    const x0=strain[i]!,x1=strain[(i+1)%strain.length]!;
    for(let j=0;j<stress.length;j++) stress[j]=MathUtils.lerp(x0[j]!,x1[j]!,t-i);
    for(let j=0;j<links.length;j+=9) {
      const k=links[j]!|0;
      const a=links[j+1]!|0,b=links[j+2]!|0,c=links[j+3]!|0,d=links[j+4]!|0;
      const wa=links[j+5]!,wb=links[j+6]!,wc=links[j+7]!,wd=links[j+8]!;
      cloth[(k/3)*4+3]=wa*stress[a/3]!+wb*stress[b/3]!+wc*stress[c/3]!+wd*stress[d/3]!;
      out[k]=rest[k]!+wa*delta[a]!+wb*delta[b]!+wc*delta[c]!+wd*delta[d]!;
      out[k+1]=rest[k+1]!+wa*delta[a+1]!+wb*delta[b+1]!+wc*delta[c+1]!+wd*delta[d+1]!;
      out[k+2]=rest[k+2]!+wa*delta[a+2]!+wb*delta[b+2]!+wc*delta[c+2]!+wd*delta[d+2]!;
    }
  }
  return {solve,apply,draft,stage};
}

export function panelMotion(surface:ReturnType<typeof garmentSurface>,skeleton:Skeleton,pattern:Pattern,profile:Profile,under?:BufferGeometry,cuffs?:()=>void,base?:BufferGeometry,roll?:()=>void,pose?:LapPose) {
  const g=surface.geometry,p=g.getAttribute("position"),rest=Float32Array.from(p.array);
  const support=under??base;
  const ribbed=pattern.cut==="shirt" && pattern.panel===8;
  const band=ribbed ? ribBalance(g,surface.weld) : undefined;
  const layer=support ? waistband(g,support,skeleton,!!under && tucked(pattern),pattern.cut!=="jacket",profile.ease,under ? base : undefined,patterns(profile).bottom?.cut==="skirt",under ? pose : undefined,ribbed,pattern.waisted) : undefined;
  const zones=measure(g,skeleton,pattern).map(m=>garmentPanel(g,skeleton,m,profile)).filter(z=>z!==undefined);
  const sleeved=pattern.cut==="jacket" || pattern.cut==="tee" || pattern.cut==="shirt";
  const jacket=pattern.cut==="jacket" && pattern.panel===2;
  const strip=jacket ? mountedBlade(g) : undefined;
  let blade:ReturnType<NonNullable<typeof strip>["solve"]>;
  let crease:ReturnType<typeof sleeveNormals>|undefined;
  let source:RigPath|undefined,settings="",last=-1,coarse=false;
  let curves:ReturnType<(typeof zones)[number]["solve"]>[]=[];
  return (path:RigPath|undefined,phase:number,duration:number,fabric:number,wind=0,events:readonly Impact[]=[],crowd=false,preflight?:AbortSignal)=>{
    if(!path) return;
    const key=[duration,fabric,wind].join("/");
    const changed=path!==source || settings!==key;
    if(preflight) {
      if(changed) {
        for(const zone of zones) zone.stage(path,duration,fabric,wind,preflight);
        strip?.stage(path,duration,wind,preflight);
      }
      return;
    }
    if(changed) {
      curves=zones.map(z=>z.solve(path,duration,fabric,wind));
      blade=strip?.solve(path,duration,wind);
      source=path;
      settings=key;
      last=-1;
    }
    if(!events.length && phase===last && coarse===crowd) return;
    coarse=crowd;
    last=events.length ? -1 : phase;
    if(layer || cuffs || roll || jacket) p.array.set(rest);
    zones.forEach((z,i)=>z.apply(curves[i]!,phase,rest,p.array as Float32Array,events));
    layer?.(crowd);
    cuffs?.();
    blade?.(phase,events);
    roll?.();
    band?.();
    g.getAttribute("warp").needsUpdate=true;
    p.needsUpdate=true;
    if(!crowd) {
      surface.normals(g);
      if(sleeved) {
        crease??=sleeveNormals(g,surface.weld,skeleton,pattern.panel===4,jacket);
        crease();
      }
    }
  };
}
