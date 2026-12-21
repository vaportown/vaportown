import * as T from "three";

// Interpolate a site on the visible skin in bind space. Retain the
// triangle and coordinates so the fibre follows the expression without
// a new ray cast (or a change of face) when the actor looks away.
export interface Attachment {a:number;b:number;c:number;u:number;v:number}
type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute;
export function sampleSite(out:T.Vector3,p:Attribute,{a,b,c,u,v}:Attachment) {
  const w=1-u-v;
  return out.set(
    p.getX(a)*w+p.getX(b)*u+p.getX(c)*v,
    p.getY(a)*w+p.getY(b)*u+p.getY(c)*v,
    p.getZ(a)*w+p.getZ(b)*u+p.getZ(c)*v);
}

export function frontSites(g:T.BufferGeometry,low:number,high:number) {
  const p=g.getAttribute("headRest"),index=g.index!;
  const cells=new Map<number,number[]>();
  const cell=(x:number)=>Math.floor(x*220);
  for(let i=0;i<index.count;i+=3) {
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    const y0=Math.min(p.getY(a),p.getY(b),p.getY(c)),y1=Math.max(p.getY(a),p.getY(b),p.getY(c));
    if(y1<low || y0>high || Math.max(p.getZ(a),p.getZ(b),p.getZ(c))<.047) continue;
    const left=cell(Math.min(p.getX(a),p.getX(b),p.getX(c)));
    const right=cell(Math.max(p.getX(a),p.getX(b),p.getX(c)));
    for(let y=cell(y0);y<=cell(y1);y++) for(let x=left;x<=right;x++) {
      const key=y*128+x;
      if(!cells.has(key)) cells.set(key,[]);
      cells.get(key)!.push(i);
    }
  }
  return (x:number,y:number)=>{
    const bin=cells.get(cell(y)*128+cell(x));
    let depth=.047,best:Attachment|undefined;
    if(bin) for(const i of bin) {
      const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
      const X=x-p.getX(a),Y=y-p.getY(a);
      const dx=p.getX(b)-p.getX(a),dy=p.getY(b)-p.getY(a);
      const ex=p.getX(c)-p.getX(a),ey=p.getY(c)-p.getY(a);
      const det=dx*ey-dy*ex;
      if(det<1e-12) continue;
      const u=(X*ey-Y*ex)/det,v=(Y*dx-X*dy)/det;
      if(u<0 || v<0 || u+v>1) continue;
      const z=(1-u-v)*p.getZ(a)+u*p.getZ(b)+v*p.getZ(c);
      if(z>depth) {
        depth=z;
        best={a,b,c,u,v};
      }
    }
    return best;
  };
}

// A ribbon's width in a portrait can be smaller than a sensor pixel.
// Expand it towards the viewer and reduce coverage by the same ratio.
// Adjacent segments share tangents so a bend cannot open a bright gap.
export function faceFibres(name:string,skin:T.SkinnedMesh,head:number,count:number,steps:number) {
  const rows=count*(steps+1);
  const geometry=new T.BufferGeometry();
  function field(name:string,size:number) {
    const data=new T.BufferAttribute(new Float32Array(rows*2*size),size).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name,data);
    return data;
  }
  const p=field("position",3),n=field("normal",3),axis=field("axis",3),color=field("color",4),radius=field("strand",1);
  const index=[];
  for(let i=0;i<rows;i++) if(i%(steps+1)) {
    const j=i*2;
    index.push(j-2,j-1,j,j,j-1,j+1);
  }
  geometry.setIndex(index);
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false});
  const viewport={value:new T.Vector2()};
  material.onBeforeCompile=shader=>{
    shader.uniforms.viewportSize=viewport;
    shader.vertexShader=`
      uniform vec2 viewportSize;
      attribute vec3 axis;
      attribute float strand;
      varying vec3 follicle;
      varying vec2 coverage;
    `+shader.vertexShader.replace("#include <project_vertex>",`#include <project_vertex>
      vec3 fibre=mat3(modelViewMatrix)*axis;
      follicle=normalize(fibre);
      vec2 direction=fibre.xy;
      if(isPerspectiveMatrix(projectionMatrix)) direction-=mvPosition.xy*fibre.z/mvPosition.z;
      vec2 side=vec2(-direction.y,direction.x)/max(length(direction),1.e-10);
      float diameter=abs(strand)*length(modelViewMatrix[0].xyz)*viewportSize.y*projectionMatrix[1][1]/gl_Position.w;
      float envelope=max(1.28,diameter+.45);
      gl_Position.xy+=sign(strand)*envelope*side*gl_Position.w/viewportSize;
      coverage=vec2(sign(strand),diameter/envelope);
    `);
    shader.fragmentShader="varying vec3 follicle; varying vec2 coverage;\n"+shader.fragmentShader.replace(
      "#include <normal_fragment_begin>","$&\nnormal*=faceDirection;").replace(
      "#include <opaque_fragment>",`
        vec3 reflected=vec3(0.);
        #if NUM_DIR_LIGHTS > 0
          vec3 light=directionalLights[0].direction;
          vec3 halfway=normalize(light+normalize(vViewPosition));
          float h=dot(normalize(follicle),halfway);
          float highlight=pow(max(0.,1.-h*h),31.)*max(.0,dot(normal,light));
          reflected=.0034*highlight*directionalLights[0].color;
        #endif
        outgoingLight=.24*diffuseColor.rgb+.81*outgoingLight+reflected;
        float fade=clamp(2.4-2.4*abs(coverage.x),0.,1.);
        diffuseColor.a*=min(1.,1.21*coverage.y*fade);
        #include <opaque_fragment>`);
  };
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;
  mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;
  mesh.matrix.copy(skin.skeleton.boneInverses[head]!);
  skin.skeleton.bones[head]!.add(mesh);
  mesh.onBeforeRender=renderer=>{renderer.getDrawingBufferSize(viewport.value);};
  function tint(i:number,hue:T.Color,alpha:number,r:number) {
    color.setXYZW(2*i,hue.r,hue.g,hue.b,alpha);
    color.setXYZW(2*i+1,hue.r,hue.g,hue.b,alpha);
    radius.setX(2*i,-r);
    radius.setX(2*i+1,r);
  }
  function paint() {
    radius.needsUpdate=color.needsUpdate=true;
  }
  const tangent=new T.Vector3(),v=new T.Vector3();
  function point(i:number,center:T.Vector3,normal:T.Vector3) {
    p.setXYZ(2*i,center.x,center.y,center.z);
    p.setXYZ(2*i+1,center.x,center.y,center.z);
    n.setXYZ(2*i,normal.x,normal.y,normal.z);
    n.setXYZ(2*i+1,normal.x,normal.y,normal.z);
  }
  function finish() {
    for(let i=0;i<rows;i++) {
      const k=i%(steps+1);
      tangent.fromBufferAttribute(p,2*(k===steps ? i : i+1)).sub(v.fromBufferAttribute(p,2*(k===0 ? i : i-1))).normalize();
      axis.setXYZ(2*i,tangent.x,tangent.y,tangent.z);
      axis.setXYZ(2*i+1,tangent.x,tangent.y,tangent.z);
    }
    p.needsUpdate=n.needsUpdate=axis.needsUpdate=true;
  }
  return {mesh,point,tint,paint,finish};
}
