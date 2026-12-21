import * as T from "three";

// At the bottom of the armhole the cloth bends across several bones
// inside a very small patch. Recover the normals from the deformed
// triangles in this patch, including both sides of every UV seam.
export function sleeveNormals(g:T.BufferGeometry,weld:number[],skeleton:T.Skeleton,field:boolean,jacket=false) {
  const p=g.getAttribute("position"),n=g.getAttribute("normal"),faces=g.index!;
  const cut=g.getAttribute("cutPosition");
  const chart=g.getAttribute("panelCut"),ids=g.getAttribute("skinIndex"),load=g.getAttribute("skinWeight");
  const smooth=T.MathUtils.smoothstep;
  const strength=new Float32Array(weld.length);
  for(let i=0;i<weld.length;i++) {
    if(field) {
      const layer=Math.round(chart.getW(i));
      if(layer!==1 && layer!==2) continue;
    }
    const x=Math.abs(cut.getX(i)),y=cut.getY(i),z=cut.getZ(i);
    const a=smooth(x,.129,.165)*(1-smooth(x,.239,.305))*smooth(y,1.197,1.24)*
      (1-smooth(y,1.324,1.402))*(1-smooth(Math.abs(z-.014),.077,.133));
    const j=weld[i]!;
    strength[j]=Math.max(a,strength[j]!);
  }
  const lookup=new Int32Array(weld.length).fill(-1);
  const vertices:number[]=[],triangles:number[]=[];
  const point=(i:number)=>{
    if(lookup[i]!<0) {lookup[i]=vertices.length;vertices.push(i);}
    return lookup[i]!;
  };
  for(let k=0;k<faces.count;k+=3) {
    // Snap fasteners have their own tangent frames outside the patch.
    const i=weld[faces.getX(k)],j=weld[faces.getX(k+1)],l=weld[faces.getX(k+2)];
    if(i===undefined || j===undefined || l===undefined) continue;
    if(strength[i] || strength[j] || strength[l]) triangles.push(point(i),point(j),point(l));
  }
  const seamCopy:number[]=[],seamSource:number[]=[];
  for(let i=0;i<weld.length;i++) if(weld[i]!==i && strength[weld[i]!]) {
    seamCopy.push(i);seamSource.push(weld[i]!);
  }
  const {bones,boneInverses}=skeleton;
  const palette=new Map<number,T.Matrix4>();
  const bind:T.Matrix4["elements"][]=[];
  const index=Uint32Array.from(vertices),ix=Uint32Array.from(triangles);
  const xyz=new Float64Array(3*index.length),normal=xyz.slice();
  const inverse=new Float32Array(9*index.length);
  const source=p.array,dest=n.array as Float32Array;
  const weights=new Float32Array(4*index.length),gain=new Float32Array(index.length);
  const sides=new Uint8Array(index.length);
  for(let j=0;j<index.length;j++) {
    const i=index[j]!;
    sides[j]=Number(cut.getX(i)>0);
    gain[j]=strength[i]!;
    for(let k=0;k<4;k++) {
      const id=ids.getComponent(i,k);
      if(!palette.has(id)) palette.set(id,new T.Matrix4());
      bind.push(palette.get(id)!.elements);
      weights[4*j+k]=load.getComponent(i,k);
    }
  }
  const lift=[0,0],bend=jacket || field ? jacketBend(index,ix,source as Float32Array,sides,gain) : undefined;
  const joint=(name:string)=>bones.findIndex(b=>b.name===name);
  const hip=joint("Hips"),chest=joint("Spine2");
  const joints=["Right","Left"].map(side=>[joint(side+"Arm"),joint(side+"ForeArm")] as const);
  const axis=new T.Vector3(),v=new T.Vector3(),q=new T.Vector3();
  const frame=new T.Matrix4(),amount=[0,0];
  // The shoulder to elbow direction is relative to the spine. This
  // covers forward reach in a squat, even with the trunk inclined.
  return ()=>{
    axis.setFromMatrixPosition(bones[chest]!.matrixWorld).sub(q.setFromMatrixPosition(bones[hip]!.matrixWorld)).normalize();
    for(let j=0;j<2;j++) {
      const [arm,elbow]=joints[j]!;
      v.setFromMatrixPosition(bones[elbow]!.matrixWorld).sub(q.setFromMatrixPosition(bones[arm]!.matrixWorld)).normalize();
      amount[j]=smooth(axis.dot(v),-.807,-.318);
      if(bend) lift[j]=smooth(axis.dot(v),-.43,.55);
    }
    if(!amount[0] && !amount[1]) return;
    // Work in the moving pelvis frame to remove character placement
    // and scale, which are applied to the transported normals later.
    frame.multiplyMatrices(bones[hip]!.matrixWorld,boneInverses[hip]!).invert();
    for(const [id,m] of palette) m.multiplyMatrices(frame,bones[id]!.matrixWorld).multiply(boneInverses[id]!);
    normal.fill(0);
    for(let t=0;t<index.length;t++) if(amount[sides[t]!]) {
      const base=3*index[t]!,x=source[base]!,y=source[base+1]!,z=source[base+2]!;
      let a=0,b=0,c=0,d=0,e=0,f=0,h=0,j=0,k=0,tx=0,ty=0,tz=0;
      for(let r=4*t;r<4*t+4;r++) {
        const m=bind[r]!,w=weights[r]!;
        if(w===0) continue;
        a+=w*m[0]; b+=w*m[4]; c+=w*m[8]; tx+=w*m[12];
        d+=w*m[1]; e+=w*m[5]; f+=w*m[9]; ty+=w*m[13];
        h+=w*m[2]; j+=w*m[6]; k+=w*m[10]; tz+=w*m[14];
      }
      const i=t*3;
      xyz[i]=a*x+b*y+c*z+tx;xyz[i+1]=d*x+e*y+f*z+ty;xyz[i+2]=h*x+j*y+k*z+tz;
      // The shader applies the weighted rotation after this pass.
      // The adjugate returns the normal to bind coordinates. The
      // scale of the determinant cancels during normalization.
      const l=t*9;
      inverse[l]=e*k-f*j;inverse[l+1]=c*j-b*k;inverse[l+2]=b*f-c*e;
      inverse[l+3]=f*h-d*k;inverse[l+4]=a*k-c*h;inverse[l+5]=c*d-a*f;
      inverse[l+6]=d*j-e*h;inverse[l+7]=b*h-a*j;inverse[l+8]=a*e-b*d;
      // Retain the rigid normal if the blend collapses a direction.
      const det=a*inverse[l]!+b*inverse[l+3]!+c*inverse[l+6]!;
      if(bend) bend.determinant[t]=det;
      if(det<.016) inverse.fill(0,l,l+9);
    }
    bend?.apply(xyz,inverse,lift);
    for(let k=0;k<ix.length;k+=3) {
      if(!amount[sides[ix[k]!]!]) continue;
      const i=3*ix[k]!,j=3*ix[k+1]!,l=3*ix[k+2]!;
      const x=xyz[j]!-xyz[i]!,y=xyz[j+1]!-xyz[i+1]!,z=xyz[j+2]!-xyz[i+2]!;
      const s=xyz[l]!-xyz[i]!,t=xyz[l+1]!-xyz[i+1]!,u=xyz[l+2]!-xyz[i+2]!;
      const nx=y*u-z*t,ny=z*s-x*u,nz=x*t-y*s;
      normal[i]=normal[i]!+nx;normal[i+1]=normal[i+1]!+ny;normal[i+2]=normal[i+2]!+nz;
      normal[j]=normal[j]!+nx;normal[j+1]=normal[j+1]!+ny;normal[j+2]=normal[j+2]!+nz;
      normal[l]=normal[l]!+nx;normal[l+1]=normal[l+1]!+ny;normal[l+2]=normal[l+2]!+nz;
    }
    for(let i=0;i<index.length;i++) {
      const id=index[i]!,blend=gain[i]!*amount[sides[i]!]!;
      if(!blend) continue;
      const t=9*i,x=normal[i*3]!,y=normal[i*3+1]!,z=normal[i*3+2]!;
      const nx=inverse[t]!*x+inverse[t+1]!*y+inverse[t+2]!*z;
      const ny=inverse[t+3]!*x+inverse[t+4]!*y+inverse[t+5]!*z;
      const nz=inverse[t+6]!*x+inverse[t+7]!*y+inverse[t+8]!*z;
      const area=nx*nx+ny*ny+nz*nz;
      if(area<1.e-18) continue;
      const j=id*3,f=blend/Math.sqrt(area),rest=1-blend;
      const u=dest[j]!*rest+nx*f,v=dest[j+1]!*rest+ny*f,w=dest[j+2]!*rest+nz*f;
      const length=u*u+v*v+w*w;
      if(length<1.e-6) continue;
      const scale=blend===1 ? 1 : 1/Math.sqrt(length);
      dest[j]=u*scale;dest[j+1]=v*scale;dest[j+2]=w*scale;
    }
    for(let k=0;k<seamCopy.length;k++) {
      const i=seamCopy[k]!*3,j=seamSource[k]!*3;
      if(bend && (lift[0] || lift[1])) {
        source[i]=source[j]!;source[i+1]=source[j+1]!;source[i+2]=source[j+2]!;
      }
      dest[i]=dest[j]!;dest[i+1]=dest[j+1]!;dest[i+2]=dest[j+2]!;
    }
    n.needsUpdate=true;
  };
}

// A raised jacket unfolds between the rib cage and the sleeve. The
// two pieces can move in opposite directions even across a short seam.
// Fair the bend after skinning, then undo the local joint transform so
// the render path can deform the corrected position and normal together.
function jacketBend(index:Uint32Array,faces:Uint32Array,source:Float32Array,
  sides:Uint8Array,gain:Float32Array) {
  const starts=new Uint32Array(index.length+1);
  for(const i of faces) starts[i+1]=starts[i+1]!+1;
  for(let i=0;i<index.length;i++) starts[i+1]=starts[i+1]!+starts[i]!;
  const at=starts.slice(),neighbor=new Uint32Array(faces.length);
  for(let j=0;j<faces.length;j++) {
    const i=faces[j]!,slot=at[i]!;
    neighbor[slot]=3*faces[j%3===2 ? j-2 : j+1]!;
    at[i]=slot+1;
  }
  const first=new Float64Array(3*index.length),second=first.slice();
  const determinant=new Float32Array(index.length);
  function apply(xyz:Float64Array,inverse:Float32Array,lift:number[]) {
    if(!lift[0] && !lift[1]) return;
    let p=xyz;
    for(let pass=0;pass<3;pass++) {
      const tmp=pass===1 ? second : first;
      for(let i=0;i<index.length;i++) {
        const a=3*i,s=.62*gain[i]!*lift[sides[i]!]!/Math.max(1,starts[i+1]!-starts[i]!);
        let u=0,v=0,h=0;
        if(s) for(let j=starts[i]!;j<starts[i+1]!;j++) {
          const k=neighbor[j]!;
          u+=p[k]!-p[a]!;
          v+=p[k+1]!-p[a+1]!;
          h+=p[k+2]!-p[a+2]!;
        }
        tmp[a]=p[a]!+s*u;
        tmp[a+1]=p[a+1]!+s*v;
        tmp[a+2]=p[a+2]!+s*h;
      }
      p=tmp;
    }
    for(let i=0;i<index.length;i++) {
      const d=determinant[i]!;
      if(d<=.024 || !gain[i] || !lift[sides[i]!]) continue;
      const t=9*i,a=3*i;
      const x=p[a]!-xyz[a]!,y=p[a+1]!-xyz[a+1]!,z=p[a+2]!-xyz[a+2]!;
      const u=(inverse[t]!*x+inverse[t+1]!*y+inverse[t+2]!*z)/d;
      const v=(inverse[t+3]!*x+inverse[t+4]!*y+inverse[t+5]!*z)/d;
      const h=(inverse[t+6]!*x+inverse[t+7]!*y+inverse[t+8]!*z)/d;
      // Cap the correction in cloth space. Fade it out where nearly
      // opposing rotations would amplify tiny changes in bend angle.
      const scale=T.MathUtils.smoothstep(d,.024,.116)/Math.sqrt(1+(u*u+v*v+h*h)/.009**2);
      const j=3*index[i]!;
      source[j]=source[j]!+u*scale;source[j+1]=source[j+1]!+v*scale;source[j+2]=source[j+2]!+h*scale;
      xyz[a]=xyz[a]!+x*scale;xyz[a+1]=xyz[a+1]!+y*scale;xyz[a+2]=xyz[a+2]!+z*scale;
    }
  }
  return {apply,determinant};
}
