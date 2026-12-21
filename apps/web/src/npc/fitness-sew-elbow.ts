import { MathUtils, Matrix4, Vector3, type BufferGeometry, type Skeleton, type SkinnedMesh } from "three";
import { contactPalette } from "./fitness-contact-palette";

const smooth=MathUtils.smoothstep;
const {max,min,abs}=Math;

function armAxes(skeleton:Skeleton,side:string) {
  const {bones,boneInverses}=skeleton;
  const point=(i:number)=>new Vector3().setFromMatrixPosition(boneInverses[i]!.clone().invert());
  const joint=(name:string)=>bones.findIndex(b=>b.name===side+name);
  const upper=joint("Arm"),lower=joint("ForeArm"),hand=joint("Hand"),pivot=point(lower);
  const u=pivot.clone().sub(point(upper)).normalize();
  const v=point(hand).sub(pivot).normalize();
  return {upper,lower,hand,pivot,axis:u.clone().add(v).normalize(),front:v.sub(u).normalize()};
}

// The cut bends where the wearer bends. A sharp transfer to the
// forearm can draw the inside of a jacket through the flexor crease.
// Grade the motion along the bisector of the actual joint, with a
// wider turn on the inside and a sharper one over the olecranon.
export function gradeElbows(g:BufferGeometry,skeleton:Skeleton) {
  const joints=["Left","Right"].map(side=>armAxes(skeleton,side));
  const p=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
  const q=new Vector3();
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i);
    if(Math.abs(x)<.16 || p.getY(i)>1.404) continue;
    const {upper,lower,pivot,axis,front}=joints[Number(x<0)]!;
    q.fromBufferAttribute(p,i).sub(pivot);
    const s=q.dot(axis);
    if(Math.abs(s)>=.102 || q.lengthSq()>=.196**2) continue;
    let a=-1,b=-1,free=-1;
    for(let k=0;k<4;k++) {
      const id=ids.getComponent(i,k);
      if(id===upper) a=k;
      else if(id===lower) b=k;
      else if(!w.getComponent(i,k)) free=k;
    }
    const u=a<0 ? 0 : w.getComponent(i,a);
    const v=b<0 ? 0 : w.getComponent(i,b);
    const total=u+v;
    if(total<=.78 || free<0 && (a<0 || b<0)) continue;
    const depth=q.dot(front);
    const span=.064+.014*smooth(depth,-.027,.048);
    const target=total*smooth(s+.009-.09*depth,-span,span);
    const amount=smooth(total,.78,.968)*(1-smooth(Math.abs(s),.071,.102))*(1-smooth(q.length(),.141,.196));
    const value=MathUtils.lerp(v,target,amount);
    if(value===v) continue;
    if(a<0) ids.setComponent(i,a=free,upper);
    if(b<0) ids.setComponent(i,b=free,lower);
    w.setComponent(i,a,total-value);
    w.setComponent(i,b,value);
  }
  ids.needsUpdate=w.needsUpdate=true;
}

// In a deep bend two pieces of the sleeve enter the gap between the
// upper arm and the forearm. Measure its walls on the posed skin, using
// a frame that turns with the elbow. Projection along the angle bisector
// keeps each side of the fold on its own side of the moving crease.
const rows=26,columns=29,step=160;
function walls(arm:SkinnedMesh,basis:ReturnType<typeof armAxes>) {
  const g=arm.geometry,rest=g.getAttribute("headRest");
  const points:number[]=[],along:number[]=[];
  const {pivot,axis,front}=basis;
  const v=new Vector3();
  for(let i=0;i<rest.count;i++) {
    v.fromBufferAttribute(rest,i).sub(pivot);
    if(v.lengthSq()>.181**2 || v.dot(front)<.001) continue;
    points.push(i);
    along.push(v.dot(axis));
  }
  const pose=contactPalette(g,arm,new Set(points));
  const raw=new Float32Array(rows*columns*2),grid=raw.slice();
  const index=Uint32Array.from(points);
  function trace(frame:Matrix4) {
    const read=pose(arm);
    raw.fill(-.054);
    for(let i=0;i<index.length;i++) {
      read(index[i]!,v).applyMatrix4(frame);
      // A small parabolic contact patch on each measured point
      // continues beyond the silhouette. The last projected triangle
      // leaving a cell cannot pull the sleeve in a single frame.
      const side=along[i]!>0 ? 1 : 0;
      const x=(side ? -v.x : v.x)-.008*(1-smooth(abs(along[i]!),.001,.012));
      const y=v.y*step-5,z=v.z*step+14;
      const lo=max(0,Math.ceil(y-3)),hi=min(rows-1,y+3);
      const start=max(0,Math.ceil(z-3)),end=min(columns-1,z+3);
      for(let row=lo;row<=hi;row++) {
        const h=x-.0046*(row-y)**2;
        for(let col=start;col<=end;col++) {
          const point=2*(row*columns+col)+side;
          const bound=h-.0046*(col-z)**2;
          if(bound>raw[point]!) raw[point]=bound;
        }
      }
    }
    // Spread the pressure across the return of the fold.
    grid.set(raw);
    const stride=2*columns;
    for(let j=1;j<rows-1;j++) for(let k=2;k<stride-2;k++) {
      const i=j*stride+k;
      grid[i]=.44*raw[i]!+.14*(raw[i-2]!+raw[i+2]!+raw[i-stride]!+raw[i+stride]!);
    }
  }
  function sample(y:number,z:number,s:number) {
    const u=min(rows-1.001,max(0,y*step-5));
    const v=min(columns-1.001,max(0,z*step+14));
    const row=u|0,col=v|0,i=2*(row*columns+col),j=i+2*columns;
    const a=u-row,b=v-col;
    const p=(1-a)*((1-b)*grid[i]!+b*grid[i+2]!)+a*((1-b)*grid[j]!+b*grid[j+2]!);
    const q=(1-a)*((1-b)*grid[i+1]!+b*grid[i+3]!)+a*((1-b)*grid[j+1]!+b*grid[j+3]!);
    const half=max(.00048,-.5*(p+q)-.0039);
    const middle=.5*(p-q)*(1-smooth(half,.013,.036));
    return middle+min(half,.009)*s;
  }
  return {trace,sample};
}

function bendPanel(mesh:SkinnedMesh,arm:SkinnedMesh,basis:ReturnType<typeof armAxes>) {
  const {pivot,axis,front}=basis;
  const g=mesh.geometry,p=g.getAttribute("position"),cut=g.getAttribute("cutPosition");
  const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const {bones,boneInverses}=mesh.skeleton;
  const panel:number[]=[],gain:number[]=[],spread:number[]=[],joint:number[]=[0],mass:number[]=[];
  const matrices=new Map<number,Matrix4>(),palette:Matrix4["elements"][]=[];
  const v=new Vector3();
  for(let i=0;i<p.count;i++) {
    v.fromBufferAttribute(cut,i).sub(pivot);
    if(v.lengthSq()>.177**2) continue;
    const s=v.dot(axis),depth=v.dot(front);
    const amount=depth>0 ? smooth(depth,.029,.060)*(1-smooth(abs(s),.092,.137)) :
      -smooth(-depth,.003,.022)*(1-smooth(abs(s),.056,.098));
    if(!amount) continue;
    let armWeight=0;
    for(let j=0;j<4;j++) {
      const id=ids.getComponent(i,j);
      if(id===basis.upper || id===basis.lower) armWeight+=weights.getComponent(i,j);
    }
    if(armWeight<.585) continue;
    for(let j=0;j<4;j++) {
      const w=weights.getComponent(i,j);
      if(!w) continue;
      const id=ids.getComponent(i,j);
      if(!matrices.has(id)) matrices.set(id,new Matrix4());
      mass.push(w);
      palette.push(matrices.get(id)!.elements);
    }
    joint.push(mass.length);
    panel.push(i);
    gain.push(amount*smooth(armWeight,.585,.915)*(1-smooth(v.length(),.149,.177)));
    spread.push(Math.tanh((s+.004)/.059));
  }
  const contact=walls(arm,basis);
  const transform=new Matrix4(),indices=Uint32Array.from(panel);
  const start=Uint32Array.from(joint),influence=Float32Array.from(mass);
  return (frame:Matrix4,load:number,back:number)=>{
    if(load) contact.trace(frame);
    transform.multiplyMatrices(frame,mesh.bindMatrixInverse);
    for(const [id,m] of matrices)
      m.multiplyMatrices(transform,bones[id]!.matrixWorld).multiply(boneInverses[id]!).multiply(mesh.bindMatrix);
    for(let j=0;j<indices.length;j++) {
      const i=indices[j]!,x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      let a=0,b=0,c=0,d=0,e=0,f=0,h=0,k=0,l=0,X=0,Y=0,Z=0;
      for(let u=start[j]!;u<start[j+1]!;u++) {
        const m=palette[u]!,w=influence[u]!;
        a+=w*m[0];b+=w*m[4];c+=w*m[8];X+=w*m[12];
        d+=w*m[1];e+=w*m[5];f+=w*m[9];Y+=w*m[13];
        h+=w*m[2];k+=w*m[6];l+=w*m[10];Z+=w*m[14];
      }
      X+=x*a+y*b+z*c;
      Y+=x*d+y*e+z*f;
      Z+=x*h+y*k+z*l;
      const pressure=gain[j]!*(gain[j]!<0 ? back : load);
      if(!pressure) continue;
      const axisX=e*l-f*k,axisY=f*h-d*l,axisZ=d*k-e*h;
      const det=a*axisX+b*axisY+c*axisZ;
      if(det<.04) continue;
      const scale=pressure*smooth(det,.04,.175)/det;
      if(pressure<0) {
        // The outer seam slides over the point of the elbow.
        const shift=.0048*scale*(1-smooth(abs(Z),.051,.105));
        p.setXYZ(i,x+shift*(k*c-l*b),y+shift*(l*a-h*c),z+shift*(h*b-k*a));
      } else {
        const taper=(1-smooth(abs(X),.024,.058))*(1-smooth(abs(Z),.060,.091))
          *smooth(Y,.027,.045)*(1-smooth(Y,.142,.175));
        if(!taper) continue;
        const delta=contact.sample(Y,Z,spread[j]!)-X;
        // Invert the blended transform only along the contact axis.
        // The tangential component, including cloth slip, stays free.
        const shift=scale*taper*max(-.034,min(.034,delta));
        p.setXYZ(i,x+shift*axisX,y+shift*axisY,z+shift*axisZ);
      }
    }
  };
}

export function foldElbows(mesh:SkinnedMesh,arm:SkinnedMesh) {
  const u=new Vector3(),v=new Vector3(),pivot=new Vector3();
  const x=new Vector3(),y=new Vector3(),z=new Vector3(),frame=new Matrix4();
  const {bones}=mesh.skeleton;
  const joint=(out:Vector3,i:number)=>out.setFromMatrixPosition(bones[i]!.matrixWorld).applyMatrix4(mesh.bindMatrixInverse);
  const sleeves=["Left","Right"].map(side=>{
    const basis=armAxes(mesh.skeleton,side);
    let solve:ReturnType<typeof bendPanel>|undefined;
    return ()=>{
      joint(pivot,basis.lower);
      joint(u,basis.upper).sub(pivot).normalize();
      joint(v,basis.hand).sub(pivot).normalize();
      const load=smooth(u.dot(v),-.108,.36),back=smooth(u.dot(v),-.68,.27);
      if(!back) return;
      x.subVectors(v,u).normalize();
      y.addVectors(u,v).normalize();
      z.crossVectors(x,y);
      frame.set(x.x,x.y,x.z,-x.dot(pivot),y.x,y.y,y.z,-y.dot(pivot),z.x,z.y,z.z,-z.dot(pivot),0,0,0,1);
      (solve??=bendPanel(mesh,arm,basis))(frame,load,back);
    };
  });
  return ()=>{for(const sleeve of sleeves) sleeve();};
}
