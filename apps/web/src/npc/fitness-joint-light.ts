import * as T from "three";

// Reuse the welded topology across actors but keep the slope fields
// private. Changing a wearer's proportions changes the tangent plane.
const adjacency=new WeakMap<number[],{starts:Uint32Array,values:Uint32Array}>();
export function rings(weld:number[],faces:T.BufferAttribute) {
  const saved=adjacency.get(weld);
  if(saved) return saved;
  const neighbors=weld.map(()=>new Set<number>());
  for(let i=0;i<faces.count;i+=3) for(let k=0;k<3;k++) {
    const a=weld[faces.getX(i+k)]!,b=weld[faces.getX(i+(k+1)%3)]!;
    neighbors[a]!.add(b);
    neighbors[b]!.add(a);
  }
  const starts=new Uint32Array(weld.length+1);
  for(let i=0;i<weld.length;i++) starts[i+1]=starts[i]!+neighbors[i]!.size;
  const values=new Uint32Array(starts[weld.length]!);
  let count=0;
  for(const ring of neighbors) for(const i of ring) values[count++]=i;
  const result={starts,values};
  adjacency.set(weld,result);
  return result;
}

// The derivative of a bone weight lives in the tangent plane. Estimate
// both components by fitting a plane through the one-ring neighbours.
// A UV split may reorder the bone slots, so compare joint IDs, never the
// slot number. The first weight is implicit since their sum is constant.
export function jointGradients(g:T.BufferGeometry,weld:number[],source:"skinWeight"|"proximity"|"hand"|"trunk"="skinWeight") {
  const hand=source==="hand",bones=source!=="proximity";
  const tag=source==="trunk" ? -3 : hand ? -2 : bones ? -1 : 2;
  const p=g.getAttribute("position"),n=g.getAttribute("normal");
  const ids=g.getAttribute("skinIndex"),weights=g.getAttribute(bones ? "skinWeight" : source),faces=g.index!;
  const dx=new T.BufferAttribute(new Float32Array(p.count*4),4);
  const dy=new T.BufferAttribute(new Float32Array(p.count*3),3);
  g.setAttribute("jointX",dx);
  g.setAttribute("jointY",dy);
  const pad=hand ? g.getAttribute("volar") : undefined;
  const slope=pad ? new T.BufferAttribute(new Float32Array(p.count*4),4) : undefined;
  if(slope) g.setAttribute("fingerSlope",slope);
  const {starts,values}=rings(weld,faces);
  const edge=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),normal=new T.Vector3(),origin=new T.Vector3();
  const ax=new Float64Array(5),ay=new Float64Array(5);
  function weight(i:number,id:number) {
    for(let k=0;k<4;k++) if(ids.getComponent(i,k)===id) return weights.getComponent(i,k);
    return 0;
  }
  return ()=>{
    for(let i=0;i<weld.length;i++) {
      if(weld[i]!==i) continue;
      origin.fromBufferAttribute(p,i);
      normal.fromBufferAttribute(n,i);
      if(Math.abs(normal.y)>.85) u.set(1,0,0);
      else u.set(0,1,0);
      u.cross(normal).normalize();
      v.crossVectors(normal,u);
      let xx=0,xy=0,yy=0;
      ax.fill(0);ay.fill(0);
      for(let slot=starts[i]!;slot<starts[i+1]!;slot++) {
        const j=values[slot]!;
        edge.fromBufferAttribute(p,j).sub(origin);
        const x=u.dot(edge),y=v.dot(edge);
        xx+=x*x;xy+=x*y;yy+=y*y;
        for(let k=0;k<3;k++) {
          const w=weights.getComponent(i,bones ? k+1 : k);
          if(bones && w===0) continue;
          const dw=(bones ? weight(j,ids.getComponent(i,k+1)) : weights.getComponent(j,k))-w;
          ax[k]=ax[k]!+x*dw;
          ay[k]=ay[k]!+y*dw;
        }
        if(pad) {
          const rigidity=pad.getZ(j)-pad.getZ(i),rise=pad.getW(j)-pad.getW(i);
          ax[3]=ax[3]!+x*rigidity;ay[3]=ay[3]!+y*rigidity;
          ax[4]=ax[4]!+x*rise;ay[4]=ay[4]!+y*rise;
        }
      }
      const det=xx*yy-xy*xy;
      const inverse=det>1.e-17 ? 1/det : 0;
      for(let k=0;k<3;k++) {
        dx.setComponent(i,k,(yy*ax[k]!-xy*ay[k]!)*inverse);
        dy.setComponent(i,k,(xx*ay[k]!-xy*ax[k]!)*inverse);
      }
      dx.setW(i,tag);
      slope?.setXYZW(i,(yy*ax[3]!-xy*ay[3]!)*inverse,(xx*ay[3]!-xy*ax[3]!)*inverse,
        (yy*ax[4]!-xy*ay[4]!)*inverse,(xx*ay[4]!-xy*ax[4]!)*inverse);
    }
    for(let i=0;i<weld.length;i++) if(weld[i]!==i) {
      const j=weld[i]!;
      dx.setXYZW(i,dx.getX(j),dx.getY(j),dx.getZ(j),tag);
      dy.setXYZ(i,dy.getX(j),dy.getY(j),dy.getZ(j));
      slope?.copyAt(i,slope,j);
    }
    dx.needsUpdate=dy.needsUpdate=true;
    if(slope) slope.needsUpdate=true;
  };
}

// A detached skin patch shares a program with the source body. An
// unbound jointX has the WebGL default w=1. The knee carries derivatives
// of muscle proximity, the arm derivatives of the trailing bone weights.
const legNormal=`
    if(jointX.w>1.5 && position.y>.179 && position.y<.611) {
      vec2 demand=position.x>0.?legLoad.xz:legLoad.yw;
      vec3 ref=abs(normal.y)>.85 ? vec3(1.,0.,0.) : vec3(0.,1.,0.);
      vec3 uAxis=normalize(cross(ref,normal));
      vec3 vAxis=cross(normal,uAxis);
      vec3 root=limbShift(position,proximity,demand,definition);
      const float stepSize=.0004;
      vec3 uField=limbShift(position+stepSize*uAxis,proximity+stepSize*jointX.xyz,demand,definition);
      vec3 vField=limbShift(position+stepSize*vAxis,proximity+stepSize*jointY,demand,definition);
      vec3 tilted=cross(uAxis+(uField-root)/stepSize,vAxis+(vField-root)/stepSize);
      float gate=smoothstep(.179,.224,position.y)*(1.-smoothstep(.575,.611,position.y));
      if(dot(tilted,tilted)>1.e-6) objectNormal=mix(objectNormal,normalize(tilted),gate);
    }
`;

// A skinning matrix alone describes a rigid neighbourhood. Add the
// differential of the bone blend, then the displacement of the scapula
// and shoulder cap, before transporting the fitted surface normal.
export function jointLight(shader:T.WebGLProgramParametersWithUniforms) {
  shader.vertexShader=shader.vertexShader.replace("vec3 restNormal=objectNormal;",legNormal+"vec3 restNormal=objectNormal;");
  shader.vertexShader="#define ARM_NORMAL_DERIVATIVE\nattribute vec4 jointX; attribute vec3 jointY;\n"+shader.vertexShader.replace(
    "#include <skinnormal_vertex>",`
    float shoulderSlope=0.;
    vec3 fittedNormal=objectNormal;
    #include <skinnormal_vertex>
    if(jointX.w==-1. && abs(position.x)>.084 && abs(position.x)<.467) {
      vec3 ref=abs(normal.y)>.85 ? vec3(1.,0.,0.) : vec3(0.,1.,0.);
      vec3 uAxis=normalize(cross(ref,normal));
      vec3 vAxis=cross(normal,uAxis);
      vec4 jointP=bindMatrix*vec4(position,1.);
      vec3 baseP=(boneMatX*jointP).xyz;
      mat3 relative=mat3(bindMatrixInverse)*mat3((boneMatY*jointP).xyz-baseP,
        (boneMatZ*jointP).xyz-baseP,(boneMatW*jointP).xyz-baseP);
      vec3 U=relative*jointX.xyz,V=relative*jointY;
      if(abs(position.x)<.382 && position.y>1.124) {
        vec3 initial=shoulderShift(position);
        U+=1000.*(shoulderShift(position+.001*uAxis)-initial);
        V+=1000.*(shoulderShift(position+.001*vAxis)-initial);
      }
      mat3 gradient=mat3(skinMatrix)+outerProduct(U,uAxis)+outerProduct(V,vAxis);
      vec3 result=mat3(cross(gradient[1],gradient[2]),cross(gradient[2],gradient[0]),
        cross(gradient[0],gradient[1]))*fittedNormal;
      float gain=smoothstep(.084,.138,abs(position.x))*(1.-smoothstep(.415,.467,abs(position.x)));
      if(dot(result,result)>1.e-6) {
        objectNormal=mix(objectNormal,normalize(result),gain);
        shoulderSlope=gain;
      }
    }`);
}
