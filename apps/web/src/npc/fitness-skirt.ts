import { seatedDrape, seatedSupport, seatWaist } from "./fitness-sew-seat";
import { draftPattern } from "./fitness-sew-pattern";
import { type Impact, panelImpacts } from "./fitness-impact";
import { strainLimit } from "./fitness-strain";
import { contactSurface } from "./fitness-contact-surface";
import { MathUtils, Matrix4, Vector3, type BufferGeometry, type Skeleton } from "three";
import { solveCloth, textiles, type ClothFrame, type Grid } from "./fitness-cloth";
import type { RigPath } from "./fitness-inertia";
import type { garmentSurface } from "./fitness-surface";

const tau=2*Math.PI,center=.025,waist=1.01;
const smooth=MathUtils.smoothstep;
const angle=(x:number,z:number)=>MathUtils.euclideanModulo(Math.atan2(x,z-center)/tau,1);

// Recover the circumference of the cut at a series of heights. Low-pass
// the pleats for simulation. Their residual depth stays in the render mesh.
export function skirtGrid(g:BufferGeometry) {
  const p=g.getAttribute("position");
  let hem=waist;
  for(let i=0;i<p.count;i++) hem=Math.min(hem,p.getY(i));
  if(!(hem>.01 && hem<.78)) throw Error("Invalid skirt length");
  const rows=Math.max(9,Math.ceil((waist-hem)/.048)+1);
  const columns=hem<.45 ? 32 : 28;
  const h=(waist-hem)/(rows-1);
  const points=new Float32Array(rows*columns*3);
  const radial=new Float64Array(rows*columns),weight=radial.slice();
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i),v=(waist-p.getY(i))/h;
    if(v< -1.5) continue;
    const u=angle(x,z)*columns;
    const radius=Math.hypot(x,z-center);
    for(let j=Math.max(0,Math.ceil(v-2));j<=Math.min(rows-1,v+2);j++) {
      for(let k=Math.ceil(u-2);k<=u+2;k++) {
        const id=j*columns+(k+columns)%columns;
        const w=Math.exp(-1.13*(j-v)**2-.97*(k-u)**2);
        radial[id]=radial[id]!+w*radius;
        weight[id]=weight[id]!+w;
      }
    }
  }
  for(let i=0;i<radial.length;i++) {
    const theta=i%columns*tau/columns;
    // A high-low or diagonal hem has no cloth in some of the
    // lowest sectors. Extend the nearest measured radius into the
    // proxy there. Only the original triangles are drawn.
    let j=i;
    while(j>=columns && !weight[j]) j-=columns;
    const r=radial[j]!/weight[j]!;
    if(!(r>.04 && r<.85)) throw Error("Invalid garment circumference");
    points[3*i]=r*Math.sin(theta);
    points[3*i+1]=waist-Math.floor(i/columns)*h;
    points[3*i+2]=center+r*Math.cos(theta);
  }
  return {points,columns,hem,rows,draft:draftPattern(points,columns,"skirt")};
}

// A skirt bridges the two legs. Sweep a chain of cross-sections through
// the moving pelvis, thighs, and shins. Measure each section on the
// wearer's shaped mesh rather than assuming a common hip or thigh radius.
export function legSections(body:BufferGeometry) {
  const p=body.getAttribute("position"),ix=body.index!;
  const levels=[.933,.882,.837,.785,.735,.685,.634,.589,.541,.494,.448,.4,.352,.305,.258,.21,.166,.128];
  return levels.map(y=>{
    let width=0,back=Infinity,front=-Infinity;
    for(let i=0;i<ix.count;i+=3) for(let k=0;k<3;k++) {
      const a=ix.getX(i+k),b=ix.getX(i+(k+1)%3);
      if(p.getY(a)>y || p.getY(b)<=y) continue;
      const f=(y-p.getY(a))/(p.getY(b)-p.getY(a));
      const x=MathUtils.lerp(p.getX(a),p.getX(b),f);
      const z=MathUtils.lerp(p.getZ(a),p.getZ(b),f);
      width=Math.max(width,Math.abs(x));
      back=Math.min(back,z);
      front=Math.max(front,z);
    }
    const radius=(front-back)/2;
    if(!(radius>.016 && radius<.28)) throw Error("Missing leg section");
    const x=Math.max(.024,width-radius),z=(front+back)/2;
    return {left:new Vector3(x,y,z),right:new Vector3(-x,y,z),radius:radius+.013+.01*smooth(y,.43,.65)*(1-smooth(y,.77,.91)),
      pelvis:smooth(y,.817,.964),shin:1-smooth(y,.439,.596)};
  });
}

export function skirtPath(grid:Grid,legs:ReturnType<typeof legSections>,path:RigPath):ClothFrame[] {
  const index=(name:string)=>path.indices.get(name)!;
  const hips=index("Hips");
  const thigh=[index("LeftUpLeg"),index("RightUpLeg")];
  const shin=[index("LeftLeg"),index("RightLeg")];
  const foot=[index("LeftFoot"),index("RightFoot")];
  const hands=[index("LeftHand"),index("RightHand")];
  const wrists=[index("LeftForeArm"),index("RightForeArm")];
  const a=new Vector3(),b=new Vector3();
  return path.frames.map(pose=>{
    const guide=new Float32Array(grid.points.length);
    const pelvis=pose[hips]!;
    for(let i=0;i<guide.length;i+=3) a.fromArray(grid.points,i).applyMatrix4(pelvis).toArray(guide,i);
    const capsules=new Float32Array((legs.length+6)*7);
    legs.forEach((ring,j)=>{
      for(let side=0;side<2;side++) {
        const v=side ? ring.right : ring.left;
        a.copy(v).applyMatrix4(pose[thigh[side]!]!);
        if(ring.pelvis) a.lerp(b.copy(v).applyMatrix4(pelvis),ring.pelvis);
        if(ring.shin) a.lerp(b.copy(v).applyMatrix4(pose[shin[side]!]!),ring.shin);
        a.toArray(capsules,7*j+3*side);
      }
      capsules[7*j+6]=ring.radius;
    });
    for(let s=0;s<2;s++) {
      const matrix=pose[foot[s]!]!;
      const k=(legs.length+s)*7;
      a.set(s ? -.196 : .196,.049,.011).applyMatrix4(matrix).toArray(capsules,k);
      a.set(s ? -.198 : .198,.033,.167).applyMatrix4(matrix).toArray(capsules,k+3);
      capsules[k+6]=.078;
      // Keep the palm on the outside as wind brings a skirt against it.
      const sign=s ? -1 : 1;
      const knuckle=pose[hands[s]!]!;
      a.set(sign*.482,1.076,.194).applyMatrix4(knuckle).toArray(capsules,k+14);
      a.set(sign*.535,.982,.304).applyMatrix4(knuckle).toArray(capsules,k+17);
      capsules[k+20]=.052;
      a.set(sign*.439,1.124,.129).applyMatrix4(pose[wrists[s]!]!).toArray(capsules,k+28);
      a.set(sign*.483,1.075,.194).applyMatrix4(knuckle).toArray(capsules,k+31);
      capsules[k+34]=.041;
    }
    return {guide,capsules};
  });
}

// Sample the panel in its moving waist frame. Each proxy point supplies
// a translation and normal change. The latter rotates the small authored
// folds as the cloth swings, preserving their depth at the hem.
function directions(points:Float32Array,columns:number) {
  const out=new Float32Array(points.length);
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  for(let i=0;i<points.length;i+=3) {
    const first=Math.floor(i/(3*columns))*columns*3,col=(i-first)/3;
    const left=first+(col+columns-1)%columns*3,right=first+(col+1)%columns*3;
    const top=i<columns*3 ? i : i-3*columns;
    const bottom=i+3*columns>=points.length ? i : i+3*columns;
    a.fromArray(points,right).sub(c.fromArray(points,left));
    b.fromArray(points,top).sub(c.fromArray(points,bottom));
    a.cross(b).normalize().toArray(out,i);
  }
  return out;
}

// Project the rendered pleats, not just the simulation grid. Fine folds
// may be deeper than the thickness of an entire collision capsule.
// Use the supporting plane facing the coarse panel so a pleat can never
// snap to the far side of a moving leg.
function fineContact(rings:number,extra:number) {
  const divisions=2;
  const data=new Float64Array(((rings-1)*divisions+1+extra)*10);
  function sample(a:Float32Array,b:Float32Array,t:number) {
    for(let k=0;k<data.length;k+=10) {
      const index=k/10/divisions;
      const joint=index<=rings-1;
      const i=(joint ? Math.floor(index) : rings-1+k/10-(rings-1)*divisions)*7;
      const next=joint ? i+7 : i;
      const f=joint ? index-i/7 : 0;
      const mix=(j:number)=>MathUtils.lerp(
        MathUtils.lerp(a[i+j]!,b[i+j]!,t),MathUtils.lerp(a[next+j]!,b[next+j]!,t),f);
      let d=0;
      for(let j=0;j<3;j++) {
        const x=mix(j);
        const v=mix(j+3)-x;
        data[k+j]=x;
        data[k+j+3]=v;
        d+=v*v;
      }
      data[k+6]=1/Math.max(d,.000001);
      const r=mix(6)+.009;
      data[k+7]=r;
      data[k+8]=Math.min(data[k+1]!,data[k+1]!+data[k+4]!)-r;
      data[k+9]=Math.max(data[k+1]!,data[k+1]!+data[k+4]!)+r;
    }
  }
  // The rendered patella transfers through a curved arc between the
  // thigh and shin rotations. Reserve the cap of that arc above the
  // lower leg even when the edge pass has pulled a pleat inward.
  function knee(v:Vector3,hang=false) {
    const k=8*divisions*10;
    const z=v.z-data[k+2]!;
    if(z<-.012) return;
    const dx=data[k+3]!;
    const t=MathUtils.clamp((v.x-data[k]!)/Math.min(-.01,dx),0,1);
    // A ring centred at the distal thigh is narrower than the shin
    // below it. Use the lateral extent of both ends of the joint.
    const shank=k+10*divisions;
    const extend=.008+.61*Math.abs(data[shank]!-data[k]!);
    const gap=v.x-data[k]!-t*dx;
    const x=Math.sign(gap)*Math.max(0,Math.abs(gap)-extend);
    const y=v.y-data[k+1]!-t*data[k+4]!;
    const d=x*x+y*y+z*z;
    // The fitted knee section already includes ease. Over the front
    // of a short, seated skirt let the last row settle towards the
    // cap where both collision envelopes overlap.
    const fall=hang ? smooth(z,.034,.081)*(1-smooth(Math.abs(x),.036,.091)) : 0;
    const r=data[k+7]!+.010-.011*fall;
    if(fall && d>r*r) {
      const distance=Math.sqrt(d),gap=distance-r;
      const f=-.87*fall*(1-smooth(gap,.026,.077))*gap/distance;
      v.x+=f*x;v.y+=f*y;v.z+=f*z;
    }
    if(d<r*r && d>1.e-7) {
      const f=(r/Math.sqrt(d)-1)*smooth(z,-.012,.024);
      v.x+=f*x;v.y+=f*y;v.z+=f*z;
    }
  }
  function palm(v:Vector3) {
    const k=data.length-(v.x<0 ? 30 : 40);
    const dx=v.x-data[k]!,dz=v.z-data[k+2]!;
    if(Math.abs(dx)>.107 || dz<-.126 || dz>.203) return;
    const t=MathUtils.clamp(dz/Math.max(.05,data[k+5]!),0,1);
    const gap=dx-t*data[k+3]!;
    const fall=(1-smooth(Math.abs(gap),.047,.107))*smooth(dz,-.126,-.034)*(1-smooth(dz,.127,.203));
    const y=data[k+1]!+t*data[k+4]!-.029+.013*t-Math.min(0,dz)*.43;
    if(v.y>y) v.y+=fall*(y-v.y);
  }
  function project(v:Vector3,base:Vector3,weight:number,seat=false) {
    const px=v.x,py=v.y,pz=v.z;
    const sx=base.x-px,sy=base.y-py,sz=base.z-pz;
    const extent=Math.sqrt(sx*sx+sy*sy+sz*sz);
    const slack=seat ? .014-.016*smooth(pz,.085,.234) : 0;
    for(let k=0;k<data.length;k+=10) {
      if(v.y<data[k+8]! || v.y>data[k+9]!) continue;
      const dx=data[k+3]!,dy=data[k+4]!,dz=data[k+5]!;
      const ax=data[k]!,ay=data[k+1]!,az=data[k+2]!;
      let x=v.x-ax,y=v.y-ay,z=v.z-az;
      const t=Math.max(0,Math.min(1,(x*dx+y*dy+z*dz)*data[k+6]!));
      const r=data[k+7]!-slack;
      if(r<=0) continue;
      if((x-t*dx)**2+(y-t*dy)**2+(z-t*dz)**2>=r*r) continue;
      let nx=base.x-ax,ny=base.y-ay,nz=base.z-az;
      const u=Math.max(0,Math.min(1,(nx*dx+ny*dy+nz*dz)*data[k+6]!));
      nx-=u*dx;ny-=u*dy;nz-=u*dz;
      if(k>=data.length-40) {
        const sign=ax>0 ? -1 : 1;
        if(nx*sign<.023) nx=sign*.023;
      }
      const d=Math.max(.00001,Math.sqrt(nx*nx+ny*ny+nz*nz));
      nx/=d;ny/=d;nz/=d;
      x-=u*dx;y-=u*dy;z-=u*dz;
      const push=weight*(r-x*nx-y*ny-z*nz);
      v.x+=nx*push;
      v.y+=ny*push;
      v.z+=nz*push;
    }
    const dx=v.x-px,dy=v.y-py,dz=v.z-pz;
    const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
    const limit=.062+.85*extent;
    if(d>limit) {
      const f=limit/d;
      v.set(px+f*dx,py+f*dy,pz+f*dz);
    }
    v.y=Math.max(v.y,.004);
  }
  return {sample,project,palm,knee};
}

export function skirtMotion(surface:ReturnType<typeof garmentSurface>,body:BufferGeometry,skeleton:Skeleton,lap:ReturnType<typeof seatedSupport>,pencil=false) {
  const g=surface.geometry,grid=skirtGrid(g);
  const {points,columns,rows,hem}=grid;
  const legs=legSections(body);
  const relax=strainLimit(g,waist,hem);
  const p=g.getAttribute("position"),weight=g.getAttribute("skinWeight"),ix=g.getAttribute("skinIndex");
  const offset=g.getAttribute("segmentOffset"),contour=g.getAttribute("proximity");
  const hip=skeleton.bones.findIndex(b=>b.name==="Hips");
  const normal=directions(points,columns);
  const warp=g.getAttribute("warp");
  const compression=new Float32Array(points.length/3),cross=compression.slice();
  const dirX=new Float32Array(p.count),dirZ=dirX.slice();
  // Subtract the actual moved span, including impact and contact, from
  // the flat cut length. A shortening grain buckles perpendicular to
  // that grain. Adjacent panels share samples on their common seam.
  function strain(delta:Float32Array) {
    compression.fill(0);
    cross.fill(0);
    const count=compression.length;
    const stretch=(a:number,b:number,length:number)=>{
      const i=3*a,j=3*b;
      const x=points[i]!+delta[i]!-points[j]!-delta[j]!;
      const y=points[i+1]!+delta[i+1]!-points[j+1]!-delta[j+1]!;
      const z=points[i+2]!+delta[i+2]!-points[j+2]!-delta[j+2]!;
      return MathUtils.clamp(1-Math.sqrt(x*x+y*y+z*z)/Math.max(.001,length),-.24,.48);
    };
    for(let i=0;i<count;i++) {
      const left=i%columns ? i-1 : i+columns-1;
      const gather=.5*stretch(i,left,grid.draft.weft[i]!);
      cross[i]=cross[i]!+gather;
      cross[left]=cross[left]!+gather;
      if(i<columns) continue;
      const up=i-columns,buckle=stretch(i,up,grid.draft.warp[i]!);
      compression[i]=compression[i]!+buckle*(i+columns<count ? .5 : 1);
      compression[up]=compression[up]!+buckle*(up>=columns ? .5 : 1);
    }
  }
  const centerline=new Vector3(),loose=new Vector3();
  const bone=skeleton.bones[hip]!,parent=bone.parent!;
  const space=new Matrix4(),inverse=new Matrix4();
  const obstacles=fineContact(legs.length,6);
  // A fitted hem can ride above the knee and wrap onto the side of
  // the thigh. Include the kneecap and calf transition in its fine
  // contact surface as the bundled cloth folds over a flexed leg.
  const close=hem>.466;
  const standing=contactSurface(body,skeleton,close ? .417 : .54,1.085,close);
  let seated:ReturnType<typeof contactSurface>|undefined;
  let skin=standing;
  const stage=new Matrix4();
  const correction=new Float32Array(points.length);
  const scratch=new Float32Array(points.length);
  const pad=new Float32Array(points.length/3);
  let contacts:Float32Array[]=[];
  const rest=Float32Array.from(p.array),ref=rest.slice();
  const ids:number[]=[],corners:number[]=[],blend:number[]=[],laid:number[]=[],depth:number[]=[];
  const a=new Vector3(),b=new Vector3();
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(y>=waist) continue;
    const r=Math.max(.006,Math.hypot(x,z-center));
    dirX[i]=x/r;
    dirZ[i]=(z-center)/r;
    const f=1-smooth(y,.92,waist);
    // At full flexion the side panel rides upward. Feed that length
    // from below over a longer run of grain, so the first free row
    // cannot turn up above the row attached to the waist.
    const side=1-smooth(Math.abs(dirZ[i]!),.217,.732);
    const seated=MathUtils.lerp(f,1-smooth(y,.656,waist),side);
    const u=angle(x,z)*columns,v=Math.min(rows-1.00001,(waist-y)/(waist-hem)*(rows-1));
    const col=Math.floor(u),row=Math.floor(v);
    const left=(row*columns+col)*3,right=(row*columns+(col+1)%columns)*3;
    const s=u-col,t=v-row;
    const vertices=[left,right,left+3*columns,right+3*columns];
    const w=[(1-s)*(1-t),s*(1-t),(1-s)*t,s*t];
    a.set(x,y,z);
    for(let k=0;k<4;k++) {
      a.addScaledVector(b.fromArray(points,vertices[k]!),-w[k]!);
      corners.push(vertices[k]!);
      blend.push(f*w[k]!);
      laid.push(seated*w[k]!);
    }
    ref[3*i]=x-a.x;
    ref[3*i+1]=y-a.y;
    ref[3*i+2]=z-a.z;
    const excess=a.x*Math.sin(u*tau/columns)+a.z*Math.cos(u*tau/columns);
    depth.push(.032*Math.tanh(excess/.032));
    for(const index of vertices) pad[index/3]=Math.max(pad[index/3]!,Math.min(.022,-depth[depth.length-1]!));
    ids.push(i);
    // A single moving waistband replaces the opposing thigh weights
    // below the hips. Blend into the original panel at the waist seam.
    let best=0;
    for(let k=0;k<4;k++) {
      if(ix.getComponent(i,k)===hip) {best=k;break;}
      if(weight.getComponent(i,k)<weight.getComponent(i,best)) best=k;
    }
    let total=0;
    for(let k=0;k<4;k++) {
      const q=weight.getComponent(i,k)*(1-f);
      if(k!==best) total+=q;
      weight.setComponent(i,k,q);
    }
    ix.setComponent(i,best,hip);
    weight.setComponent(i,best,1-total);
    for(let k=0;k<3;k++) {
      offset.setComponent(i,k,offset.getComponent(i,k)*(1-f));
      contour.setComponent(i,k,contour.getComponent(i,k)*(1-f));
    }
  }
  let band:ReturnType<typeof seatWaist>|undefined;
  let source:RigPath|undefined,settings="",last=-1,coarse=false;
  let curves:Float32Array[]=[];
  const changes=new Float32Array(points.length*2);
  let impulse:ReturnType<typeof panelImpacts>|undefined;
  return (path:RigPath|undefined,phase:number,duration:number,fabric:number,wind=0,events:readonly Impact[]=[],crowd=false)=>{
    if(!path) return;
    const key=[duration,fabric,wind].join("/");
    if(path!==source || settings!==key) {
      const tracks=skirtPath(grid,legs,path);
      contacts=tracks.map(t=>t.capsules);
      const bind=skirtPath(grid,legs,{...path,frames:[path.frames[0]!.map(()=>new Matrix4())]})[0]!;
      const seat=seatedDrape(grid,tracks,legs.length);
      skin=seat ? (seated??=contactSurface(body,skeleton,.065,1.085,true)) : standing;
      if(seat) band??=seatWaist(g,skeleton,waist,rest);
      const space=solveCloth(seat??grid,tracks,textiles[fabric]!,duration,
        {wind,travel:path.distance,gravity:9.80665},seat ? undefined : bind);
      const anchor=path.indices.get("Hips")!;
      const inverse=new Matrix4();
      impulse=panelImpacts(grid,fabric,phase=>{
        const frame=Math.round((phase-Math.floor(phase))*path.frames.length)%path.frames.length;
        return inverse.copy(path.frames[frame]![anchor]!).invert();
      });
      curves=space.map((p,j)=>{
        const inverse=path.frames[j]![anchor]!.clone().invert();
        for(let i=0;i<p.length;i+=3) a.fromArray(p,i).applyMatrix4(inverse).toArray(p,i);
        const n=directions(p,columns);
        const values=new Float32Array(changes.length);
        for(let i=0;i<p.length;i++) {
          values[i]=p[i]!-points[i]!;
          values[i+p.length]=n[i]!-normal[i]!;
        }
        return values;
      });
      source=path;
      settings=key;
      last=-1;
    }
    const transport=skin===standing ? blend : laid;
    const refresh=skin!==standing && lap.changed();
    if(!refresh && !events.length && phase===last && coarse===crowd) return;
    coarse=crowd;
    last=events.length ? -1 : phase;
    const t=(phase-Math.floor(phase))*curves.length,i=Math.floor(t);
    const start=curves[i]!,end=curves[(i+1)%curves.length]!;
    for(let k=0;k<changes.length;k++) changes[k]=MathUtils.lerp(start[k]!,end[k]!,t-i);
    impulse?.(events,changes);
    obstacles.sample(contacts[i]!,contacts[(i+1)%curves.length]!,t-i);
    space.copy(parent.parent!.matrix).multiply(parent.matrix).multiply(bone.matrix).multiply(skeleton.boneInverses[hip]!);
    inverse.copy(space).invert();
    skin.update(stage.copy(parent.parent!.parent?.matrixWorld??stage.identity()).invert());
    if(skin!==standing) lap.update(stage);
    // Fit the sparse proxy to the current skin, including the joint
    // surfaces above the thighs. Leave room for inward folds in each cell.
    for(let k=0;k<points.length && points[k+1]!>.5;k+=3) {
      a.fromArray(points,k).add(b.fromArray(changes,k)).applyMatrix4(space);
      b.copy(a);
      skin.project(a,.023+pad[k/3]!);
      a.applyMatrix4(inverse).sub(b.applyMatrix4(inverse)).toArray(correction,k);
    }
    // Spread contact impulses across one cell without sacrificing the
    // clearance of the receiving point.
    for(let k=0;k<points.length && points[k+1]!>.5;k+=3) {
      const first=Math.floor(k/(3*columns))*3*columns;
      b.setScalar(0);
      for(const id of [first+(k-first+3*columns-3)%(3*columns),first+(k-first+3)%(3*columns),
        k<3*columns ? k : k-3*columns,k+3*columns<points.length ? k+3*columns : k]) {
        b.add(a.fromArray(correction,id));
      }
      a.fromArray(correction,k);
      b.multiplyScalar(.25);
      const d=a.lengthSq();
      if(a.dot(b)<d) b.addScaledVector(a,1-a.dot(b)/d);
      a.lerp(b,.78).toArray(scratch,k);
    }
    for(let k=0;k<points.length;k++) changes[k]=changes[k]!+scratch[k]!;
    strain(changes);
    for(let j=0;j<ids.length;j++) {
      const k=ids[j]!;
      a.fromArray(rest,k*3);
      centerline.fromArray(ref,k*3);
      loose.setScalar(0);
      const contact=1-smooth(a.y,.918,waist);
      let along=0,across=0;
      for(let m=4*j;m<4*j+4;m++) {
        const id=corners[m]!;
        along+=transport[m]!*compression[id/3]!;
        across+=transport[m]!*cross[id/3]!;
        loose.addScaledVector(b.fromArray(changes,id),transport[m]!);
        a.addScaledVector(b.fromArray(changes,points.length+id),transport[m]!*depth[j]!);
      }
      // The shader uses the direction of xy for orientation. Store
      // positive transverse compression in the excess unit length.
      const scale=1+Math.max(0,across);
      warp.setXY(k,dirX[k]!*scale,dirZ[k]!*scale);
      warp.setW(k,along);
      a.add(loose).applyMatrix4(space);
      centerline.add(loose).applyMatrix4(space);
      b.copy(a);
      obstacles.project(a,centerline,contact,skin!==standing);
      if(skin!==standing && a.y<.358) {
        obstacles.palm(a);
        lap.project(a,contact);
      }
      a.applyMatrix4(inverse);
      if(contact>.01) relax.hold(k,b.applyMatrix4(inverse),a);
      p.setXYZ(k,a.x,a.y,a.z);
    }
    const flexion=skin===standing ? 0 : textiles[fabric]!.flexion;
    relax.solve(space,crowd,flexion);
    // The edge solve itself can pull a fitted hem into the knee, even
    // when that vertex began above all its contact planes. Sample those
    // newly active constraints once, after the strain limit is applied.
    if(close || skin!==standing) {
      for(const k of ids) {
        const contact=1-smooth(rest[3*k+1]!,.871,.949);
        if(!contact) continue;
        b.fromBufferAttribute(p,k);
        a.copy(b).applyMatrix4(space);
        if(skin!==standing && (a.y>.35 || Math.abs(a.x)>.338 || a.z<-.305 || a.z>.392)) continue;
        if(skin===standing) skin.project(a,.018,contact);
        else {
          obstacles.palm(a);
          if(!crowd && (a.y>.109 || (close && a.z<-.11)) && a.z<.292) skin.project(a,.012,contact);
          obstacles.knee(a,pencil);
          lap.project(a,contact);
        }
        a.applyMatrix4(inverse);
        if(a.distanceToSquared(b)<2.25e-8) continue;
        if(skin!==standing) relax.hold(k,b,a);
        p.setXYZ(k,a.x,a.y,a.z);
      }
      if(skin!==standing) {
        relax.solve(space,true,flexion);
        // Edge limits can pull a previously clear fold into the
        // thigh. Finish on the contact constraint for every cut.
        for(const k of ids) {
          const y=rest[3*k+1]!;
          if(y>.989) continue;
          a.fromBufferAttribute(p,k).applyMatrix4(space);
          b.copy(a);
          if(close && y<=.843 && a.z>=.208) obstacles.knee(a,pencil);
          // With a full thigh the waistband can touch the upper
          // leg before the seated crease. Keep the upper contact
          // active to the first row of the reinforced band.
          lap.project(a,1-smooth(y,.932,.989));
          if(a.distanceToSquared(b)<1.e-8) continue;
          a.applyMatrix4(inverse);
          p.setXYZ(k,a.x,a.y,a.z);
        }
      }
    }
    band?.(stage,skin===standing ? undefined : skin);
    warp.needsUpdate=true;
    p.needsUpdate=true;
    if(!crowd) surface.normals(g);
  };
}
