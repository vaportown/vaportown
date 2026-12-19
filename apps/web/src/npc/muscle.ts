import * as T from "three";

// Oriented tetrahedra relative to the first vertex reduce cancellation for
// small structures far from the origin. Only report this on closed surfaces.
export function volume(p: Float32Array, index: ArrayLike<number>) {
  const x=p[0]!, y=p[1]!, z=p[2]!;
  let sum=0;
  for(let i=0;i<index.length;i+=3) {
    const a=3*index[i]!, b=3*index[i+1]!, c=3*index[i+2]!;
    const bx=p[b]!-x, by=p[b+1]!-y, bz=p[b+2]!-z;
    const cx=p[c]!-x, cy=p[c+1]!-y, cz=p[c+2]!-z;
    sum+=(p[a]!-x)*(by*cz-bz*cy)+(p[a+1]!-y)*(bz*cx-bx*cz)+(p[a+2]!-z)*(bx*cy-by*cx);
  }
  return Math.abs(sum)/6;
}

function enclosed(p:T.BufferAttribute|T.InterleavedBufferAttribute,index:ArrayLike<number>) {
  const welded=new Map<string,number>();
  const ids:number[]=[];
  for(let i=0;i<p.count;i++) {
    const key=`${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
    if(!welded.has(key)) welded.set(key,welded.size);
    ids.push(welded.get(key)!);
  }
  const edges=new Map<number,number>();
  for(let i=0;i<index.length;i++) {
    const a=ids[index[i]!]!, b=ids[index[i%3===2 ? i-2 : i+1]!]!;
    if (a===b) continue;
    const key=Math.min(a,b)*welded.size+Math.max(a,b);
    const previous=edges.get(key);
    const direction=a<b ? 1 : -1;
    if (previous!==undefined && previous!==-direction) return false;
    edges.set(key,previous===undefined ? direction : 0);
  }
  return !Array.from(edges.values()).some(Boolean);
}

const clamp=(n:number)=>Number.isFinite(n) ? T.MathUtils.clamp(n,0,1) : 0;

// Area-weighted normals and bounds in two packed passes. Repeated attribute
// access in the generic normal builder dominates the bilateral flexion loop.
function refresh(g:T.BufferGeometry, p:Float32Array, index:ArrayLike<number>) {
  const normal=g.getAttribute("normal");
  const n=normal.array as Float32Array;
  n.fill(0);
  for(let i=0;i<index.length;i+=3) {
    const a=index[i]!*3, b=index[i+1]!*3, c=index[i+2]!*3;
    const u=p[b]!-p[a]!, v=p[b+1]!-p[a+1]!, w=p[b+2]!-p[a+2]!;
    const r=p[c]!-p[a]!, s=p[c+1]!-p[a+1]!, t=p[c+2]!-p[a+2]!;
    const x=v*t-w*s, y=w*r-u*t, z=u*s-v*r;
    for(let j=i;j<i+3;j++) {
      const k=index[j]!*3;
      n[k]=n[k]!+x;
      n[k+1]=n[k+1]!+y;
      n[k+2]=n[k+2]!+z;
    }
  }
  const bounds=g.boundingBox!.makeEmpty();
  for(let i=0;i<n.length;i+=3) {
    const x=n[i]!,y=n[i+1]!,z=n[i+2]!;
    const d=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[i]=x*d;
    n[i+1]=y*d;
    n[i+2]=z*d;
    bounds.min.x=Math.min(bounds.min.x,p[i]!);
    bounds.min.y=Math.min(bounds.min.y,p[i+1]!);
    bounds.min.z=Math.min(bounds.min.z,p[i+2]!);
    bounds.max.x=Math.max(bounds.max.x,p[i]!);
    bounds.max.y=Math.max(bounds.max.y,p[i+1]!);
    bounds.max.z=Math.max(bounds.max.z,p[i+2]!);
  }
  normal.needsUpdate=true;
  bounds.getBoundingSphere(g.boundingSphere??=new T.Sphere());
}

// Build one independent deformable body for each source mesh. The reference
// pose is in meters, Y up. The knee axis is estimated from the condyles.
export function bindStructure(mesh:T.Mesh) {
  const g=mesh.geometry.clone();
  const source=g.getAttribute("position");
  const p=new T.Float32BufferAttribute(new Float32Array(source.count*3),3);
  const point=new T.Vector3();
  for (let i=0;i<p.count;i++) {
    point.fromBufferAttribute(source,i).applyMatrix4(mesh.matrixWorld);
    p.setXYZ(i,point.x,point.y,point.z);
  }
  const index=g.index!.array;
  if (mesh.matrixWorld.determinant()<0) {
    for(let i=0;i<index.length;i+=3) {
      const a=index[i]!;
      index[i]=index[i+1]!;
      index[i+1]=a;
    }
  }
  g.setAttribute("position",p);
  g.deleteAttribute("normal");
  g.computeVertexNormals();
  g.computeBoundingBox();
  const box=g.boundingBox!.clone();
  const center=box.getCenter(new T.Vector3());
  const sourceName:string=mesh.userData.source_name;
  const name=sourceName.split(".")[0]!.replace(" muscle","");
  const kind:string=mesh.userData.kind;
  const tendon=/tendon|tract|retinaculum/i.test(name);
  const muscle=kind==="muscle" && !tendon;
  const marker=kind==="origin" || kind==="insertion";
  const position=p.array as Float32Array;
  const rest=position.slice();
  let reference:number|undefined;
  function restVolume() {
    return reference ??= muscle && enclosed(source,index) ? volume(rest,index) : 0;
  }
  const length=box.max.y-box.min.y;
  const axis=new T.Vector3(), transverse=new T.Vector3();
  // The local axis follows the long dimension of this particular muscle,
  // not the vertical axis of the viewer.
  const covariance=new T.Matrix3().set(0,0,0,0,0,0,0,0,0);
  const mean=new T.Vector3();
  for(let i=0;i<p.count;i++) mean.add(point.fromBufferAttribute(p,i));
  mean.divideScalar(p.count);
  for(let i=0;i<p.count;i++) {
    point.fromBufferAttribute(p,i).sub(mean);
    for(let a=0;a<3;a++) for(let b=0;b<3;b++) {
      const k=3*a+b;
      covariance.elements[k]=covariance.elements[k]!+point.getComponent(a)*point.getComponent(b);
    }
  }
  axis.set(.03,1,.02);
  for(let i=0;i<12;i++) axis.applyMatrix3(covariance).normalize();
  let min=Infinity,max=-Infinity;
  for(let i=0;i<p.count;i++) {
    const d=point.fromBufferAttribute(p,i).dot(axis);
    min=Math.min(min,d);
    max=Math.max(max,d);
  }
  const span=max-min;
  const lowerBone=/^(Tibia|Fibula)$/.test(name) || box.max.y<.34;
  const rigid=kind==="bone" || marker;
  const pivotY=.441, pivotZ=-.027;
  const transition=name==="Plantaris" ? .19 : .077;
  const weights=new Float32Array(p.count);
  const axial=new Float32Array(p.count);
  const envelope=new Float32Array(p.count);
  const sine=new Float32Array(p.count);
  const cosine=new Float32Array(p.count);
  const radial=new Float32Array(rest.length);
  for(let i=0;i<p.count;i++) {
    point.fromBufferAttribute(p,i);
    const t=point.dot(axis);
    axial[i]=clamp((t-min)/span);
    envelope[i]=Math.sin(Math.PI*axial[i]!)**2;
    transverse.copy(point).sub(mean).addScaledVector(axis,mean.dot(axis)-t).toArray(radial,3*i);
    weights[i]=rigid ? (name==="Patella" ? .44 : lowerBone || (marker && center.y<pivotY) ? 1 : 0) :
      1-T.MathUtils.smoothstep(point.y,pivotY-transition,pivotY+transition);
  }
  const rigidWeight=weights.every(w=>w===weights[0]) ? weights[0]! : undefined;
  const fixed=rigidWeight===0;
  const transform=new T.Matrix4();
  let previousAngle=-1, previousDrive=-1, previousDepth=0;
  const footprint=new Float32Array(p.count);
  const inward=new T.Vector3();
  function probe(hit:T.Vector3,normal:T.Vector3) {
    // Bind the indentation to the sampled surface, with a wider footprint
    // along the muscle axis. Reject the opposite wall of a thin structure.
    const normals=g.getAttribute("normal");
    const n=new T.Vector3();
    inward.copy(normal).normalize().negate();
    if (rigidWeight!==undefined) {
      const inverse=transform.clone().invert();
      hit=hit.clone().applyMatrix4(inverse);
    }
    previousDepth=NaN;
    for(let i=0;i<p.count;i++) {
      const facing=Math.max(0,n.fromBufferAttribute(normals,i).dot(normal));
      const delta=point.fromBufferAttribute(p,i).sub(hit);
      const longitudinal=delta.dot(axis);
      const r2=(delta.lengthSq()-.55*longitudinal**2)/.036**2;
      footprint[i]=Math.max(0,1-r2)**3*facing;
    }
  }
  function update(degrees:number,drive:number,indentation=0) {
    const kneeAngle=fixed ? 0 : clamp(degrees/65)*65*Math.PI/180;
    if(rigidWeight!==undefined) {
      const a=kneeAngle*rigidWeight;
      transform.makeRotationX(a).setPosition(0,
        pivotY*(1-Math.cos(a))+pivotZ*Math.sin(a),pivotZ*(1-Math.cos(a))-pivotY*Math.sin(a));
    }
    const angle=rigidWeight===undefined ? kneeAngle : 0;
    const strength=muscle ? clamp(drive) : 0;
    const depth=muscle && Number.isFinite(indentation) ? T.MathUtils.clamp(indentation,-.002,.006) : 0;
    if (angle===previousAngle && strength===previousDrive && depth===previousDepth) return;
    previousAngle=angle;
    previousDrive=strength;
    previousDepth=depth;
    const s=Math.sin(angle),c=Math.cos(angle);
    for(let i=0;i<p.count;i++) {
      const w=weights[i]!;
      sine[i]=w===0 ? 0 : w===1 ? s : Math.sin(w*angle);
      cosine[i]=w===0 ? 1 : w===1 ? c : Math.cos(w*angle);
    }
    const project=(correction:number) => {
      for(let i=0;i<p.count;i++) {
        const j=i*3, u=axial[i]!;
        const cos=cosine[i]!,sin=sine[i]!;
        // Axial displacement and its derivative both vanish at the endpoints.
        // Compensate local shortening by the inverse square root of stretch.
        const q=2*Math.PI*u, w=envelope[i]!;
        const offset=strength ? strength*.16*span*Math.sin(q)*w/(2*Math.PI) : 0;
        const stretch=strength ? 1+strength*.16*(Math.cos(q)*w+.5*Math.sin(q)**2) : 1;
        const expansion=(1+correction*w)/Math.sqrt(stretch)-1;
        const y=rest[j+1]!+axis.y*offset+radial[j+1]!*expansion-pivotY;
        const z=rest[j+2]!+axis.z*offset+radial[j+2]!*expansion-pivotZ;
        const load=depth*footprint[i]!;
        position[j]=rest[j]!+axis.x*offset+radial[j]!*expansion+load*inward.x;
        position[j+1]=pivotY+y*cos-z*sin+load*inward.y;
        position[j+2]=pivotZ+y*sin+z*cos+load*inward.z;
      }
    };
    if (!angle && !strength && !depth) position.set(rest);
    else {
      project(0);
      if (muscle && (strength || depth || (length>0 && box.min.y<pivotY+.077 && box.max.y>pivotY-.077))) {
        const target=restVolume();
        let scale=0;
        for(let step=0;target>0 && step<16;step++) {
          const residual=volume(position,index)/target-1;
          if(Math.abs(residual)<.0005) break;
          scale=T.MathUtils.clamp(scale-.66*residual,-.3,.3);
          project(scale);
        }
      }
    }
    p.needsUpdate=true;
    refresh(g,position,index);
  }
  return {name,kind,marker,muscle,tendon,axis,geometry:g,center,update,probe,restVolume,transform,
    currentVolume:()=>volume(position,index), right:sourceName.endsWith("r")};
}
