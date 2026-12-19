import * as T from "three";

export const kneeShift=(ratio:number,motion:string)=>
  ["table","cat","heels","hero"].includes(motion) ? 0 : (ratio-1)*.023;

// Cross-sections in the MPFB bind pose: fore/aft, half width and upper height.
const shoeSections=[
  [-.044,.008,.065],[-.036,.029,.094],[-.015,.038,.113],[.018,.044,.119],
  [.05,.046,.114],[.076,.046,.098],[.104,.05,.078],[.128,.055,.063],
  [.153,.055,.052],[.18,.05,.046],[.205,.037,.04],[.219,.018,.033],[.222,.002,.027],
] as const;

export function trainers(model:T.Object3D,tint:T.Color) {
  const material=new T.MeshStandardMaterial({roughness:.72,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.tint={value:tint};
    shader.vertexShader="varying vec3 shoe;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nshoe=position;");
    shader.fragmentShader="uniform vec3 tint; varying vec3 shoe;\n"+shader.fragmentShader.replace(
      "#include <color_fragment>",`#include <color_fragment>
      float x=abs(shoe.x-.199);
      vec3 knit=mix(vec3(.065),tint,.27);
      if(shoe.z<-.018 || abs(shoe.z-.058+shoe.y*.8)<.015) knit=tint;
      if(shoe.y>.063 && x<.024 && shoe.z>.053 && shoe.z<.119 &&
        abs(fract((shoe.z+x*.29)*65.)-.5)<.125) knit=vec3(.82);
      if(shoe.y<.022) knit=vec3(.81,.82,.78);
      if(shoe.y<.005) knit=vec3(.035);
      diffuseColor.rgb=knit;`);
  };
  const geometry=new T.BufferGeometry(),points:number[]=[],indices:number[]=[];
  const steps=24;
  shoeSections.forEach(([z,r,h],i)=>{
    for(let j=0;j<steps;j++) {
      const t=2*Math.PI*j/steps;
      const a=Math.sin(t),b=Math.cos(t);
      const x=.199+r*Math.sign(a)*Math.sqrt(Math.abs(a));
      const y=h*.5*(1+Math.sign(b)*Math.abs(b)**.55);
      points.push(x,y,z);
      const u=i*steps+j,v=i*steps+(j+1)%steps;
      if(i) indices.push(u,v,v-steps,u,v-steps,u-steps);
    }
  });
  for(const start of [0,(shoeSections.length-1)*steps]) {
    for(let i=1;i<steps-1;i++) indices.push(start,start+i,start+i+1);
  }
  geometry.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const shoes=["LeftFoot","RightFoot"].map((joint,i)=>{
    const bone=model.getObjectByName(joint)!;
    const mesh=new T.Mesh(geometry,material);
    mesh.scale.x=i ? -1 : 1;
    mesh.updateMatrix();
    mesh.applyMatrix4(bone.matrixWorld.clone().invert());
    bone.add(mesh);
    return mesh;
  });
  return (visible:boolean)=>{for(const shoe of shoes) shoe.visible=visible;};
}

// The moving shin already translates its weighted vertices. Subtract that
// component before applying a continuous hip-knee-ankle length adjustment.
export function segmentField(g:T.BufferGeometry,skeleton:T.Skeleton) {
  const position=g.getAttribute("position");
  const bones=g.getAttribute("skinIndex"), weights=g.getAttribute("skinWeight");
  const shift=new T.BufferAttribute(new Float32Array(position.count*3),3);
  const sides=["Left","Right"].map(side=>{
    const ids=["UpLeg","Leg","Foot"].map(name=>skeleton.bones.findIndex(b=>b.name===side+name));
    const [hip,knee,ankle]=ids.map(i=>new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[i]!.clone().invert())) as
      [T.Vector3,T.Vector3,T.Vector3];
    const axis=ankle.clone().sub(hip).normalize();
    return {axis,hip,knee,ankle,shin:ids[1]!};
  });
  for(let i=0;i<position.count;i++) {
    const {axis,hip,knee,ankle,shin}=sides[position.getX(i)>0 ? 0 : 1]!;
    const y=position.getY(i);
    let factor=Math.max(0,Math.min((hip.y-y)/(hip.y-knee.y),(y-ankle.y)/(knee.y-ankle.y)));
    for(let j=0;j<4;j++) if(bones.getComponent(i,j)===shin) factor-=weights.getComponent(i,j);
    shift.setXYZ(i,axis.x*factor,axis.y*factor,axis.z*factor);
  }
  g.setAttribute("segmentOffset",shift);
}

export function bindContours(model:T.Object3D) {
  const load={value:new T.Vector4()};
  const definition={value:0};
  const shift={value:0};
  const legs=["Left","Right"].map(side=>["UpLeg","Leg","Foot","ToeBase"].map(name=>model.getObjectByName(side+name)!));
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  function bend(start:T.Object3D,mid:T.Object3D,end:T.Object3D) {
    b.setFromMatrixPosition(mid.matrixWorld);
    a.setFromMatrixPosition(start.matrixWorld).sub(b);
    c.setFromMatrixPosition(end.matrixWorld).sub(b);
    return Math.PI-a.angleTo(c);
  }
  return {load,definition,shift,update(){
    legs.forEach(([hip,knee,foot,toe],i)=>{
      const flexion=bend(hip!,knee!,foot!);
      const ankle=bend(knee!,foot!,toe!);
      load.value.setComponent(i,T.MathUtils.smoothstep(flexion,.04,1.65));
      load.value.setComponent(i+2,T.MathUtils.smoothstep(ankle,.87,1.65));
    });
  }};
}

// Distance weights come from the registered atlas, not a force measurement.
// Use the same continuous field on the base suit and its outer layers.
export function contourShader(shader:T.WebGLProgramParametersWithUniforms,field:ReturnType<typeof bindContours>) {
  shader.uniforms.legLoad=field.load;
  shader.uniforms.definition=field.definition;
  shader.uniforms.kneeShift=field.shift;
  shader.vertexShader=`attribute vec3 proximity,segmentOffset;
    uniform float kneeShift;
    uniform vec4 legLoad;
    uniform float definition;
    ${shader.vertexShader}`.replace("#include <begin_vertex>",`#include <begin_vertex>
    vec2 effort=position.x>0.?legLoad.xz:legLoad.yw;
    float h=position.y;
    float side=sign(position.x);
    vec2 center=vec2(side*(.196-.096*h),.02+.025*(1.-smoothstep(.0,.43,abs(h-.51))));
    vec2 radial=position.xz-center;
    float rise=dot(proximity,vec3(.006*effort.x,.003*(1.-effort.x),.005*effort.y));
    float size=definition*dot(proximity,vec3(.008,.006,.007));
    float envelope=smoothstep(.13,.22,h)*(1.-smoothstep(.76,.89,h))*smoothstep(.014,.06,abs(position.x));
    transformed.xz+=radial/max(length(radial),.028)*(rise+size)*envelope;
    transformed+=segmentOffset*kneeShift;`);
}

// Style 1 is shorts over the tights, style 2 a zip jacket over the tee.
export function outerLayer(suit:T.SkinnedMesh,field:ReturnType<typeof bindContours>,tint:T.Color,kind:1|2) {
  const material=new T.MeshStandardMaterial({roughness:.73,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  const style={value:kind};
  const geometry=suit.geometry.clone();
  // Offset in bind space before skinning, so the fitted layer shares the
  // underlying seam weights but retains its own hem, silhouette and material.
  material.onBeforeCompile=shader=>{
    contourShader(shader,field);
    shader.uniforms.layerStyle=style;
    shader.uniforms.tint={value:tint};
    shader.vertexShader="uniform float layerStyle; varying vec3 panel;\n"+shader.vertexShader.replace(
      "#include <skinning_vertex>",`panel=position;
      float d=layerStyle==1. ? .007+.012*(1.-smoothstep(.71,.89,position.y))
                            : .007+.008*(1.-smoothstep(1.07,1.28,position.y));
      transformed+=normal*d;
      #include <skinning_vertex>`);
    shader.fragmentShader="uniform float layerStyle; uniform vec3 tint; varying vec3 panel;\n"+
      shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float x=abs(panel.x), y=panel.y;
      float low=layerStyle==1. ? .694+.032*smoothstep(.143,.21,x) : 1.005-.024*smoothstep(.02,.14,x);
      if(y<low || (layerStyle==1. && y>1.012)) discard;
      float hem=y-low;
      vec3 fabric=tint;
      if(layerStyle==1.) {
        if(y>.969) fabric*=.46;
        if(x>.20-.12*(y-.73) && panel.z<.072) fabric*=.52;
      } else {
        if(x>.176 || y>1.397-.52*x || hem<.039) fabric*=.5;
        if(panel.z>.07 && x<.009) fabric=vec3(.048);
        if(panel.z>.07 && x<.0025) fabric=vec3(.55);
        if(panel.z>.09 && abs(x-.105-(y-1.175)*.34)<.003 && y>1.09 && y<1.21) fabric*=.25;
      }
      float trim=1.-smoothstep(.0015,.003+fwidth(hem),abs(hem-.012));
      diffuseColor.rgb=mix(fabric,vec3(.86,.83,.73),trim*.86);`);
  };
  const shell=new T.SkinnedMesh(geometry,material);
  shell.name=kind===1 ? "Shorts" : "Jacket";
  shell.frustumCulled=false;
  shell.bind(suit.skeleton,suit.bindMatrix);
  suit.parent!.add(shell);
  return (visible:boolean)=>{
    shell.visible=visible;
    for(const name of ["position","normal","proximity"]) geometry.setAttribute(name,suit.geometry.getAttribute(name));
  };
}

// Hair cards overlap in space. Classify whole connected cards by whether
// they descend past the nape instead of cutting across the scalp.
export function tailMask(geometry:T.BufferGeometry) {
  const p=geometry.getAttribute("position"),ix=geometry.index!;
  const roots=Uint32Array.from({length:p.count},(_,i)=>i);
  function find(i:number):number {
    while(roots[i]!==i) {
      roots[i]=roots[roots[i]!]!;
      i=roots[i]!;
    }
    return i;
  }
  for(let i=0;i<ix.count;i+=3) {
    const first=find(ix.getX(i));
    roots[find(ix.getX(i+1))]=first;
    roots[find(ix.getX(i+2))]=first;
  }
  const mask=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++) if(p.getY(i)<1.525) mask[find(i)]=1;
  return new T.BufferAttribute(Float32Array.from(roots,(_,i)=>mask[find(i)]!),1);
}

export function hairPiece(model:T.Object3D) {
  const head=model.getObjectByName("Head")!;
  const root=new T.Group();
  root.position.set(0,1.707,-.077);
  root.updateMatrix();
  root.applyMatrix4(head.matrixWorld.clone().invert());
  head.add(root);
  const rest=root.quaternion.clone();
  const material=new T.MeshStandardMaterial({roughness:.69});
  material.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec2 fiberUV;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nfiberUV=uv;");
    shader.fragmentShader="varying vec2 fiberUV;\n"+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float band=fiberUV.y*115.+fiberUV.x*32.;
      float light=sin(band)+.45*sin(band*2.8);
      diffuseColor.rgb*=.84+.22*light*(1.-smoothstep(.7,3.,fwidth(band)));`);
  };
  const swing=new T.Quaternion();
  const axis=new T.Vector3(0,0,1);
  const variants=[new T.Group(),new T.Group()];
  root.add(...variants);
  const clasp=new T.Mesh(new T.SphereGeometry(.026,24,16),new T.MeshStandardMaterial({color:0x382820}));
  clasp.scale.set(1,.53,1);
  clasp.position.set(0,-.006,-.006);
  variants[0]!.add(clasp);
  for(let strand=0;strand<3;strand++) {
    for(const [i,group] of variants.entries()) {
      const points=Array.from({length:121},(_,k)=>{
        const u=k/120;
        const angle=u*Math.PI*(i ? 5 : 7)+strand*2*Math.PI/3;
        const radius=i ? .043*Math.sin(Math.PI*u)**.6 : .021*(1-.61*u);
        return i ? new T.Vector3(radius*Math.sin(angle),radius*Math.cos(angle)-.015,-.086*u)
          : new T.Vector3(radius*Math.sin(angle),-.316*u,-.047*Math.sin(Math.PI*u*.67)+radius*.52*Math.sin(2*angle));
      });
      const curve=new T.CatmullRomCurve3(points);
      const geometry=new T.TubeGeometry(curve,116,i ? .017 : .012,12,false);
      if(!i) {
        const pos=geometry.getAttribute("position");
        for(let j=0;j<pos.count;j++) {
          const u=geometry.getAttribute("uv").getX(j);
          const center=curve.getPointAt(u);
          const v=new T.Vector3().fromBufferAttribute(pos,j).lerp(center,.53*u);
          pos.setXYZ(j,v.x,v.y,v.z);
        }
        geometry.computeVertexNormals();
      }
      const piece=new T.Mesh(geometry,material);
      piece.frustumCulled=false;
      group.add(piece);
    }
  }
  return {
    apply(style:number,length:number,color:number) {
      variants.forEach((group,i)=>group.visible=style===i+1);
      variants[0]!.scale.y=1-.225*length;
      variants[1]!.scale.setScalar(1-.1*length);
      material.color.setHex(color).multiplyScalar(.26);
    },
    move(phase:number,amount:number) {
      const angle=variants[0]!.visible ? Math.sin(phase*2*Math.PI-.45)*amount : 0;
      root.quaternion.copy(rest).multiply(swing.setFromAxisAngle(axis,angle));
    },
  };
}
