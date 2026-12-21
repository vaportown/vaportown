import { BufferAttribute, DynamicDrawUsage, MathUtils, Matrix4, type SkinnedMesh } from "three";

const smooth=MathUtils.smoothstep;

// A sleeve cap has curved seams across both the shoulder and rib cage.
// Averaging the original normal by joint weight misses the change of
// direction *between* those joints. Recover the area normal on the strip
// of cloth through the underarm and share it across both copies of a seam.
export function gussetNormals(mesh:SkinnedMesh,layer?:{rest:BufferAttribute;delta:BufferAttribute}) {
  const g=mesh.geometry,p=g.getAttribute("position");
  const frame=new BufferAttribute(new Float32Array(p.count*4),4).setUsage(DynamicDrawUsage);
  g.setAttribute("sleeveFrame",frame);
  let active=false,patch:ReturnType<typeof patchFor>|undefined;
  function fit(visible:boolean) {
    if(!visible && active) {
      frame.array.fill(0);
      frame.needsUpdate=true;
    }
    active=visible;
    if(active) {
      patch=patchFor(mesh,frame,layer);
      patch();
    }
  }
  return {fit,move(){if(active && mesh.visible) patch!();}};
}

function patchFor(mesh:SkinnedMesh,frame:BufferAttribute,layer?:{rest:BufferAttribute;delta:BufferAttribute}) {
  const g=mesh.geometry,ix=g.index!.array,p=layer?.rest??g.getAttribute("position");
  const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const hem=g.getAttribute("binding");
  const {bones,boneInverses}=mesh.skeleton;
  const joints=new Map<number,Matrix4>();
  const columns:ArrayLike<number>[]=[];
  const sources:number[]=[],outputs:number[]=[],patch:number[]=[];
  const active=new Float32Array(p.count);
  const groups=new Map<string,number>();
  const links:number[][]=[];
  const slot=new Int32Array(p.count).fill(-1);
  frame.array.fill(0);
  function add(i:number) {
    if(slot[i]!>=0) return slot[i]!;
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const key=[x,y,z].map(t=>Math.round(t*1.e5)).join("/");
    if(!groups.has(key)) {
      groups.set(key,sources.length);
      links.push([]);
      sources.push(i);
      for(let j=0;j<4;j++) {
        const id=ids.getComponent(i,j);
        if(!joints.has(id)) joints.set(id,new Matrix4());
        columns.push(joints.get(id)!.elements);
      }
    }
    return slot[i]=groups.get(key)!;
  }
  for(let i=0;i<p.count;i++) {
    const x=Math.abs(p.getX(i)),y=p.getY(i);
    if(x<.117 || x>.32 || y<1.18 || y>1.426) continue;
    const rise=smooth(y,1.185,1.237)*(1-smooth(y,1.327,1.41));
    const panel=smooth(x,.119,.174)*(1-smooth(x,.258,.313));
    active[i]=rise*panel*(layer ? 1 : 1-smooth(hem.getZ(i),.029,.046));
    if(active[i]!>0) {
      add(i);
      outputs.push(i);
    }
  }
  for(let i=0;i<ix.length;i+=3) {
    const a=ix[i]!,b=ix[i+1]!,c=ix[i+2]!;
    if(!active[a] && !active[b] && !active[c]) continue;
    const x=add(a),y=add(b),z=add(c);
    patch.push(x,y,z);
    links[x]!.push(y,z);links[y]!.push(z,x);links[z]!.push(x,y);
  }
  const at=new Float32Array(3*sources.length),normal=at.slice();
  const support=layer ? at.slice() : undefined;
  const original=layer ? at.slice() : undefined;
  const body=g.getAttribute("position");
  function area(surface:Float32Array) {
    normal.fill(0);
    for(let i=0;i<patch.length;i+=3) {
      const a=3*patch[i]!,b=3*patch[i+1]!,c=3*patch[i+2]!;
      const x=surface[b]!-surface[a]!,y=surface[b+1]!-surface[a+1]!,z=surface[b+2]!-surface[a+2]!;
      const u=surface[c]!-surface[a]!,v=surface[c+1]!-surface[a+1]!,w=surface[c+2]!-surface[a+2]!;
      const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u;
      for(let j=i;j<i+3;j++) {
        const k=3*patch[j]!;
        normal[k]=normal[k]!+X;normal[k+1]=normal[k+1]!+Y;normal[k+2]=normal[k+2]!+Z;
      }
    }
  }
  // Where the sleeve and body meet under load, a small crease in the
  // lining can pull an offset triangle completely through its neighbor.
  // Bridge it on the outer fabric, then constrain the result to the
  // moving tangent plane of the backing layer.
  const inner:number[]=[];
  if(layer) for(let j=0;j<patch.length;j+=3) {
    const i=sources[patch[j]!]!;
    const x=Math.abs(body.getX(i)),y=body.getY(i);
    if(x>=.145 && x<=.287 && y>=1.202 && y<=1.35 && Math.abs(body.getZ(i)-.021)<.109)
      inner.push(j);
  }
  const near=new Int32Array(inner.length);
  function press(support:Float32Array,original:Float32Array,delta:BufferAttribute) {
    original.set(at);
    let count=0;
    for(let pass=0;pass<4;pass++) for(let j=0;j<(pass ? count : inner.length);j++) {
      const s=pass===0 ? inner[j]! : near[pass%2===0 ? j : count-1-j]!;
      const i=patch[s]!,k=patch[s+1]!,l=patch[s+2]!;
      const p=active[sources[i]!]!,q=active[sources[k]!]!,r=active[sources[l]!]!;
      const a=i*3,b=k*3,c=l*3;
      const x=support[b]!-support[a]!,y=support[b+1]!-support[a+1]!,z=support[b+2]!-support[a+2]!;
      const u=support[c]!-support[a]!,v=support[c+1]!-support[a+1]!,w=support[c+2]!-support[a+2]!;
      const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u;
      const d=X*X+Y*Y+Z*Z;
      if(d<4.e-12) continue;
      const h=1/Math.sqrt(d),A=X*h,B=Y*h,C=Z*h;
      const ax=at[a]!,ay=at[a+1]!,az=at[a+2]!;
      const bx=at[b]!,by=at[b+1]!,bz=at[b+2]!;
      const cx=at[c]!,cy=at[c+1]!,cz=at[c+2]!;
      const gap=(ax+bx+cx-support[a]!-support[b]!-support[c]!)*A+
        (ay+by+cy-support[a+1]!-support[b+1]!-support[c+1]!)*B+
        (az+bz+cz-support[a+2]!-support[b+2]!-support[c+2]!)*C;
      if(gap<.0027) {
        const lift=Math.min(.0019,.27*(.0027-gap));
        at[a]=ax+A*lift*p;at[a+1]=ay+B*lift*p;at[a+2]=az+C*lift*p;
        at[b]=bx+A*lift*q;at[b+1]=by+B*lift*q;at[b+2]=bz+C*lift*q;
        at[c]=cx+A*lift*r;at[c+1]=cy+B*lift*r;at[c+2]=cz+C*lift*r;
      }
      const area=A*((by-ay)*(cz-az)-(bz-az)*(cy-ay))+
        B*((bz-az)*(cx-ax)-(bx-ax)*(cz-az))+C*((bx-ax)*(cy-ay)-(by-ay)*(cx-ax));
      // Far from the contact band the first pass settles the cloth.
      // Repeat only constraints near a fold or a pressure point.
      if(!pass && (gap<.00312 || area<.46/h)) near[count++]=s;
      const loss=.344/h-area;
      if(loss<=0) continue;
      const ux=(by-cy)*C-(bz-cz)*B,uy=(bz-cz)*A-(bx-cx)*C,uz=(bx-cx)*B-(by-cy)*A;
      const vx=(cy-ay)*C-(cz-az)*B,vy=(cz-az)*A-(cx-ax)*C,vz=(cx-ax)*B-(cy-ay)*A;
      const wx=-ux-vx,wy=-uy-vy,wz=-uz-vz;
      const size=p*(ux*ux+uy*uy+uz*uz)+q*(vx*vx+vy*vy+vz*vz)+r*(wx*wx+wy*wy+wz*wz);
      const f=.83*loss/Math.max(size,1.e-7);
      at[a]=at[a]!+f*p*ux;at[a+1]=at[a+1]!+f*p*uy;at[a+2]=at[a+2]!+f*p*uz;
      at[b]=at[b]!+f*q*vx;at[b+1]=at[b+1]!+f*q*vy;at[b+2]=at[b+2]!+f*q*vz;
      at[c]=at[c]!+f*r*wx;at[c+1]=at[c+1]!+f*r*wy;at[c+2]=at[c+2]!+f*r*wz;
    }
    if(!count) return;
    for(const id of outputs) {
      const i=slot[id]!*3;
      delta.setXYZ(id,delta.getX(id)+at[i]!-original[i]!,delta.getY(id)+at[i+1]!-original[i+1]!,
        delta.getZ(id)+at[i+2]!-original[i+2]!);
    }
    delta.needsUpdate=true;
  }
  // Each selected joint supplies a single bind-to-pose matrix to all
  // vertices in the patch. No skin readback or per-frame allocation.
  return ()=>{
    for(const [id,matrix] of joints)
      matrix.multiplyMatrices(mesh.bindMatrixInverse,bones[id]!.matrixWorld)
        .multiply(boneInverses[id]!).multiply(mesh.bindMatrix);
    for(let i=0;i<sources.length;i++) {
      const id=sources[i]!,x=p.getX(id),y=p.getY(id),z=p.getZ(id);
      let X=0,Y=0,Z=0,a=0,b=0,c=0;
      const sx=body.getX(id),sy=body.getY(id),sz=body.getZ(id);
      for(let j=0;j<4;j++) {
        const w=weights.getComponent(id,j);
        if(!w) continue;
        const m=columns[i*4+j]!;
        X+=w*(x*m[0]!+y*m[4]!+z*m[8]!+m[12]!);
        Y+=w*(x*m[1]!+y*m[5]!+z*m[9]!+m[13]!);
        Z+=w*(x*m[2]!+y*m[6]!+z*m[10]!+m[14]!);
        if(support) {
          a+=w*(sx*m[0]!+sy*m[4]!+sz*m[8]!+m[12]!);
          b+=w*(sx*m[1]!+sy*m[5]!+sz*m[9]!+m[13]!);
          c+=w*(sx*m[2]!+sy*m[6]!+sz*m[10]!+m[14]!);
        }
      }
      if(support && layer) {
        support[3*i]=a; support[3*i+1]=b; support[3*i+2]=c;
        X+=layer.delta.getX(id);
        Y+=layer.delta.getY(id);
        Z+=layer.delta.getZ(id);
      }
      at[3*i]=X;at[3*i+1]=Y;at[3*i+2]=Z;
    }
    if(support && original && layer) press(support,original,layer.delta);
    area(at);
    for(const id of outputs) {
      const i=slot[id]!,k=i*3,r=links[i]!;
      let X=normal[k]!,Y=normal[k+1]!,Z=normal[k+2]!;
      const blend=.63/Math.max(1,r.length);
      for(const j of r) {
        X+=blend*normal[j*3]!;Y+=blend*normal[j*3+1]!;Z+=blend*normal[j*3+2]!;
      }
      const q=1/Math.max(1.e-14,Math.sqrt(X*X+Y*Y+Z*Z));
      frame.setXYZW(id,X*q,Y*q,Z*q,active[id]!);
    }
    frame.needsUpdate=true;
  };
}
