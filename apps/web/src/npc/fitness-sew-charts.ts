import { BufferAttribute, type BufferGeometry, MathUtils, Vector3 } from "three";

type Position=ReturnType<BufferGeometry["getAttribute"]>;

// UV islands in the source pattern can be rotated or sampled at
// different scales. Recover the two material axes of each island and
// its mean metric in metres. Keep duplicate vertices across real seams
// so a sleeve can run along the arm while a yoke runs across the back.
export function panelCharts(g:BufferGeometry) {
  const uv=g.getAttribute("uv"),ix=g.index!;
  const count=uv.count,parent=new Uint32Array(count);
  for(let i=0;i<count;i++) parent[i]=i;
  const out=new BufferAttribute(new Float32Array(count*3),3);
  g.setAttribute("panelCut",out);
  function root(i:number):number {
    while(parent[i]!==i) {
      parent[i]=parent[parent[i]!]!;
      i=parent[i]!;
    }
    return i;
  }
  // Index incomplete edges by their first corner. Pair the second
  // occurrence in place so a shared cut has no perimeter segment.
  // Walking the remaining slots in insertion order preserves tie
  // handling on coincident and non-manifold material boundaries.
  const head=new Int32Array(count).fill(-1),next=new Int32Array(ix.count);
  const mate=new Uint32Array(ix.count),faces=ix.array;
  const perimeter:number[]=[];
  for(let i=0;i<faces.length;i+=3) for(let j=0;j<3;j++) {
    const a=faces[i+j]!,b=faces[i+(j+1)%3]!;
    parent[root(b)]=root(a);
    const left=Math.min(a,b),right=Math.max(a,b);
    let prev=-1,other=head[left]!;
    while(other>=0 && mate[other]!==right) {
      prev=other;
      other=next[other]!;
    }
    if(other<0) {
      mate[i+j]=right;
      next[i+j]=head[left]!;
      head[left]=i+j;
    } else {
      if(prev<0) head[left]=next[other]!;
      else next[prev]=next[other]!;
      next[other]=next[i+j]=-2;
    }
  }
  for(let i=0;i<faces.length;i+=3) for(let j=0;j<3;j++) if(next[i+j]!==-2)
    perimeter.push(Math.min(faces[i+j]!,faces[i+(j+1)%3]!),mate[i+j]!,faces[i+(j+2)%3]!);
  const ids=new Uint32Array(count),island=new Uint32Array(count);
  let groups=0;
  for(let i=0;i<count;i++) {
    const key=root(i);
    if(!ids[key]) ids[key]=++groups;
    island[i]=ids[key]!-1;
  }
  const metric=Array.from({length:groups},()=>[0,0,0,0,0,0] as [number,number,number,number,number,number]);
  const align=alignGrain(count,ix.array);
  const du=new Vector3(),dv=new Vector3(),x=new Vector3(),y=new Vector3(),p=new Vector3();
  return (position:Position)=>{
    for(const m of metric) m.fill(0);
    for(let i=0;i<ix.count;i+=3) {
      const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
      const bu=uv.getX(b)-uv.getX(a),bv=uv.getY(b)-uv.getY(a);
      const cu=uv.getX(c)-uv.getX(a),cv=uv.getY(c)-uv.getY(a);
      const det=bu*cv-bv*cu;
      if(Math.abs(det)<1.e-12) continue;
      p.fromBufferAttribute(position,a);
      x.fromBufferAttribute(position,b).sub(p);
      y.fromBufferAttribute(position,c).sub(p);
      du.copy(x).multiplyScalar(cv).addScaledVector(y,-bv).divideScalar(det);
      dv.copy(y).multiplyScalar(bu).addScaledVector(x,-cu).divideScalar(det);
      // Reject splinters on folded pocket facings. Their parameter
      // gradients are ill-conditioned even when the main panel is flat.
      if(du.lengthSq()+dv.lengthSq()>240) continue;
      const area=Math.abs(det),m=metric[island[a]!]!;
      const axis=p.y>1.035 && Math.abs(p.x)>.209 ? Math.sign(p.x)*.87 : 0;
      m[0]=m[0]+area;
      m[1]=m[1]+area*du.lengthSq();
      m[2]=m[2]+area*dv.lengthSq();
      m[3]=m[3]+area*du.dot(dv);
      m[4]=m[4]+area*(du.y-axis*du.x);
      m[5]=m[5]+area*(dv.y-axis*dv.x);
    }
    for(const m of metric) {
      const [area,uu,vv,cross,a,b]=m;
      const angle=Math.atan2(b,a),c=Math.cos(angle),s=Math.sin(angle);
      const scale=Math.max(1.e-12,area);
      const warp=Math.sqrt((c*c*uu+2*c*s*cross+s*s*vv)/scale);
      const weft=Math.sqrt(Math.max(0,uu*vv-cross*cross))/scale/Math.max(.01,warp);
      m[0]=-s*MathUtils.clamp(weft,.1,6);
      m[1]=c*MathUtils.clamp(weft,.1,6);
      m[2]=c*MathUtils.clamp(warp,.1,6);
      m[3]=s*MathUtils.clamp(warp,.1,6);
    }
    for(let i=0;i<count;i++) {
      const m=metric[island[i]!]!;
      const a=uv.getX(i),b=uv.getY(i);
      out.setXYZ(i,m[0]*a+m[1]*b,m[2]*a+m[3]*b,.021);
    }
    align(position,uv,out);
    // Store the distance to a piece edge in the adjacent triangle.
    // Use the altitude, since the third point can be anywhere along
    // the edge. The seam stitch lies just inside that cut.
    for(let i=0;i<perimeter.length;i+=3) {
      const a=perimeter[i]!,b=perimeter[i+1]!,k=perimeter[i+2]!;
      out.setZ(a,0); out.setZ(b,0);
      const x=out.getX(b)-out.getX(a),y=out.getY(b)-out.getY(a);
      const v=out.getX(k)-out.getX(a),w=out.getY(k)-out.getY(a);
      const d=Math.abs(x*w-y*v)/Math.max(.00001,Math.sqrt(x*x+y*y));
      out.setZ(k,Math.min(out.getZ(k),d));
    }
    out.needsUpdate=true;
    return island;
  };
}


// The fitted surface and the source atlas are subdivided differently.
// Direct interpolation of the atlas makes straight ribs zigzag at each
// triangle. Integrate an orthogonal grain frame over each cut piece by
// minimizing the weighted edge residuals in two dimensions.
function alignGrain(count:number,ix:ArrayLike<number>) {
  const mass=new Float32Array(count);
  const weight=new Float32Array(ix.length);
  const u=new Float32Array(count),v=u.slice(),su=u.slice(),sv=u.slice();
  const p=new Vector3(),x=new Vector3(),y=new Vector3(),normal=new Vector3();
  const warp=new Vector3(),weft=new Vector3();
  return (position:Position,uv:Position,target:BufferAttribute)=>{
    mass.fill(0);
    su.fill(0);
    sv.fill(0);
    for(let k=0;k<ix.length;k+=3) {
      const a=ix[k]!,b=ix[k+1]!,c=ix[k+2]!;
      p.fromBufferAttribute(position,a);
      x.fromBufferAttribute(position,b).sub(p);
      y.fromBufferAttribute(position,c).sub(p);
      normal.crossVectors(x,y).normalize();
      const arm=MathUtils.smoothstep(Math.abs(p.x),.178,.239)*MathUtils.smoothstep(p.y,1.01,1.23);
      warp.set(-.88*arm*Math.sign(p.x),1,0);
      weft.crossVectors(warp,normal).normalize();
      warp.crossVectors(normal,weft);
      const det=(uv.getX(b)-uv.getX(a))*(uv.getY(c)-uv.getY(a))-
        (uv.getY(b)-uv.getY(a))*(uv.getX(c)-uv.getX(a));
      if(det>0) weft.negate();
      for(let j=k;j<k+3;j++) {
        const i=ix[j]!,other=j===k+2 ? a : ix[j+1]!;
        const dx=position.getX(i)-position.getX(other);
        const dy=position.getY(i)-position.getY(other);
        const dz=position.getZ(i)-position.getZ(other);
        const w=1/Math.max(.003,Math.sqrt(dx*dx+dy*dy+dz*dz));
        const du=(weft.x*dx+weft.y*dy+weft.z*dz)*w;
        const dv=(warp.x*dx+warp.y*dy+warp.z*dz)*w;
        weight[j]=w;
        mass[i]=mass[i]!+w;
        mass[other]=mass[other]!+w;
        su[i]=su[i]!+du;
        su[other]=su[other]!-du;
        sv[i]=sv[i]!+dv;
        sv[other]=sv[other]!-dv;
      }
    }
    const data=target.array;
    for(let pass=0;pass<12;pass++) {
      u.set(su);
      v.set(sv);
      // Visit each triangle once. Keep the directed edge order and
      // Float32 accumulation at every corner, including degenerate UVs.
      for(let j=0;j<ix.length;j+=3) {
        const a=ix[j]!,b=ix[j+1]!,c=ix[j+2]!;
        const ab=weight[j]!,bc=weight[j+1]!,ca=weight[j+2]!;
        const ax=data[3*a]!,ay=data[3*a+1]!,bx=data[3*b]!,by=data[3*b+1]!,cx=data[3*c]!,cy=data[3*c+1]!;
        u[a]=u[a]!+ab*bx;v[a]=v[a]!+ab*by;
        u[b]=u[b]!+ab*ax;v[b]=v[b]!+ab*ay;
        u[b]=u[b]!+bc*cx;v[b]=v[b]!+bc*cy;
        u[c]=u[c]!+bc*bx;v[c]=v[c]!+bc*by;
        u[c]=u[c]!+ca*ax;v[c]=v[c]!+ca*ay;
        u[a]=u[a]!+ca*cx;v[a]=v[a]!+ca*cy;
      }
      for(let i=0;i<count;i++) if(mass[i]!>0) {
        data[3*i]=u[i]!/mass[i]!;
        data[3*i+1]=v[i]!/mass[i]!;
      }
    }
  };
}
