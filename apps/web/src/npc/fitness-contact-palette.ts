import { Matrix4, type BufferGeometry, type SkinnedMesh, type Vector3 } from "three";

// Evaluate the same weighted points as the vertex shader. The cut and
// weights stay fixed until a refit, so each active joint needs one matrix
// product per frame even when several courses press against the arm.
export function contactPalette(g:BufferGeometry,skin:SkinnedMesh,samples?:Set<number>) {
  const {bones,boneInverses}=skin.skeleton;
  const p=g.getAttribute("position"),weights=g.getAttribute("skinWeight");
  const index=g.getAttribute("skinIndex");
  const used=new Map<number,Matrix4>();
  const transforms:Array<Matrix4["elements"]>=[];
  // Pack only occupied influences. Far-apart vertex indices would
  // otherwise turn the lookup into a sparse array on every frame.
  const first=new Uint32Array(p.count),count=new Uint8Array(p.count);
  const gains:number[]=[];
  // Sleeves use the full pattern. Straps touch a sparse subset of the
  // skin, including points with moving neck morphs.
  const targets=g.morphTargetsRelative ? g.morphAttributes.position??[] : [];
  const influences=skin.morphTargetInfluences??[];
  const bends=new Map<number,number[]>();
  function prepare(i:number) {
    for(let j=0;j<targets.length;j++) {
      const v=targets[j]!;
      if(v.getX(i) || v.getY(i) || v.getZ(i)) {
        if(!bends.has(i)) bends.set(i,[]);
        bends.get(i)!.push(j);
      }
    }
    first[i]=transforms.length;
    for(let k=0;k<4;k++) {
      const w=weights.getComponent(i,k);
      if(!w) continue;
      const id=index.getComponent(i,k);
      if(!used.has(id)) used.set(id,new Matrix4());
      transforms.push(used.get(id)!.elements);
      gains.push(w);
      count[i]=count[i]!+1;
    }
  }
  if(samples) samples.forEach(prepare);
  else for(let i=0;i<p.count;i++) prepare(i);
  const read=(i:number,out:Vector3)=>{
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const bend=bends.size ? bends.get(i) : undefined;
    if(bend) for(const j of bend) {
      const v=targets[j]!,gain=influences[j]??0;
      x+=gain*v.getX(i);
      y+=gain*v.getY(i);
      z+=gain*v.getZ(i);
    }
    let a=0,b=0,c=0;
    const stop=first[i]!+count[i]!;
    for(let k=first[i]!;k<stop;k++) {
      const w=gains[k]!,m=transforms[k]!;
      a+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
      b+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
      c+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
    }
    return out.set(a,b,c);
  };
  return (mesh:SkinnedMesh)=>{
    for(const [id,m] of used)
      m.multiplyMatrices(mesh.bindMatrixInverse,bones[id]!.matrixWorld).multiply(boneInverses[id]!).multiply(mesh.bindMatrix);
    return read;
  };
}
