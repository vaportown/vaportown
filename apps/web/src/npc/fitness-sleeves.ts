import { wristRoom } from "./fitness-jewelry-size";
import type { Jewelry } from "./fitness-jewelry-presets";
import { sleeveOptics } from "./fitness-fabric-visibility";
import { cuffFit } from "./fitness-wrist-cuff";
import type { wristMotion } from "./fitness-wrist";
import { clothPrint } from "./fitness-cloth-print";
import { clothGrain } from "./fitness-fabric-grain";
import { fabrics } from "./fitness-fabric-presets";
import type { bindContours, outerLayer } from "./fitness-layers";
import { slideShader } from "./fitness-flex";
import { sleevePattern } from "./fitness-sew-extension";
import * as T from "three";

export function sleeves(skin:T.SkinnedMesh,tint:T.Color,field:ReturnType<typeof bindContours>,shirt:T.SkinnedMesh,wrists:ReturnType<typeof wristMotion>) {
  const material=new T.MeshPhysicalMaterial({side:T.DoubleSide,roughness:.8});
  const shade={value:1},workTape={value:0},grain=clothGrain(),printing=clothPrint("top");
  const end={value:new T.Vector2()},load={value:new T.Vector2()},softness={value:1};
  const grip=cuffFit();
  const vertex=(shader:T.WebGLProgramParametersWithUniforms,depth:boolean)=>{
    slideShader(shader,field);
    wrists.bind(shader,depth,grip.fit);
    shader.uniforms.cuff=end;
    shader.uniforms.textile=field.weave;
    shader.uniforms.shade=shade;
    shader.uniforms.bend=load;
    shader.uniforms.softness=softness;
    shader.vertexShader=`
      attribute vec4 sleeveAxis;
      attribute vec3 seamPoint,seamTravel;
      varying vec4 sleeve;
      varying vec4 orientation;
      varying vec3 foldTravel;
      uniform vec2 bend;
      uniform float softness;
      uniform vec2 cuff;
      `+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
        // The first course receives the cap's exact deformation.
        #define position seamPoint
        float compression=position.x>0.?bend.x:bend.y;
        float hem=position.x>0. ? cuff.x : cuff.y;
        float inner=smoothstep(-.52,.39,sleeveAxis.y);
        float distal=smoothstep(.025,.045,hem-uv.x);
        float slack=exp(-pow(abs(uv.x)/.062,2.))*sleeveAxis.z*distal;
        float crease=uv.x*(175.+18.*softness)+4.*sleeveAxis.x+1.2*sleeveAxis.y;
        float tuck=exp(-pow(abs(hem-uv.x-.055)/.023,2.))*sleeveAxis.z;
        float relief=slack*inner*compression*(.0034+.00279*cos(crease)+.00143*sin(1.62*crease));
        transformed+=normal*softness*(relief+.0021*tuck*sin(10.*sleeveAxis.x+3.1*crease));
        sleeve=vec4(uv,compression,sleeveAxis.w);
        orientation=vec4(sleeveAxis.xyz,hem);`)
      .replace("#include <project_vertex>",`#undef position
        transformed+=seamTravel;
        foldTravel=mat3(modelViewMatrix)*seamTravel;
        #include <project_vertex>`);
  };
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  depth.onBeforeCompile=shader=>vertex(shader,true);
  material.onBeforeCompile=shader=>{
    vertex(shader,false);
    shader.uniforms.workTape=workTape;
    grain.shader(shader);
    shader.fragmentShader=`
      varying vec4 sleeve;
      varying vec4 orientation;
      varying vec3 foldTravel;
      uniform float shade,textile,softness,workTape;
      `+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float cuff=orientation.w;
      float d=cuff-sleeve.x;
      float aa=clamp(.55*fwidth(d)+.00015,.00018,.004);
      float turn=.344*sleeve.y;
      float rib=cos(1700.*turn)*(1.-smoothstep(.001,.003,fwidth(turn)));
      float band=1.-smoothstep(.032-aa,.032+aa,d);
      float facing=exp(-pow(abs(d-.028)/(.0017+aa),2.));
      float line=min(abs(d-.0033),abs(d-.0255));
      float seam=.36*min(sleeve.y,1.-sleeve.y);
      float join=exp(-pow(abs(seam)/(.0013+aa),2.));
      float sewing=.7+.3*sin(1953.*turn)*min(1.,.0008/aa);
      float piping=(1.-smoothstep(.00029,.00073+aa,min(line,abs(seam-.0031))))*sewing;
      vec3 finishYarn=clothSurface(vec2(turn,sleeve.x),textile,abs(dot(normalize(vViewPosition),normalize(vNormal))));
      float edge=exp(-pow(abs(d-.001)/.00165,2.));
      float elbow=exp(-pow(abs(sleeve.x)/.081,2.))*sleeve.z*orientation.z;
      float wave=244.*sleeve.x+4.61*orientation.x+1.49*sin(39.*sleeve.x+2.9*orientation.y);
      float around=.35+.65*smoothstep(-.614,.562,orientation.y);
      float buckle=around*elbow*(.68*sin(wave)+.32*sin(1.8*wave+.4));
      buckle*=(1.-smoothstep(.003,.013,aa))*(1.-band);
      float height=finishYarn.y+.00012*band*rib-.00049*facing+.00076*edge
        +.00042*band-.00037*join-.00016*piping+.00142*buckle*softness;
      diffuseColor.rgb*=shade*(1.-.071*band-.24*facing-.133*join+.068*edge
        +.05*band*rib+.14*buckle+.17*piping)*finishYarn.x*sleeve.w;
      ${sleeveOptics}`)
      .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+finishYarn.z,.19,1.);`)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
        vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
        vec3 axis=cross(tx,ty);
        axis*=inversesqrt(max(1.e-24,dot(axis,axis)));
        normal=normalize(mix(normal,axis,1.-smoothstep(.13,.52,dot(axis,normal))));
        vec3 u=cross(ty,normal),v=cross(normal,tx);
        float det=dot(tx,u);
        vec3 ds=(dFdx(height)+dot(normal,dFdx(foldTravel)))*u+(dFdy(height)+dot(normal,dFdy(foldTravel)))*v;
        ds*=sign(det)/max(1.e-10,abs(det));
        normal=normalize(normal-ds/max(1.,1.42*length(ds)));`);
    printing.shader(shader,"vec2(turn,sleeve.x)","(1.-.85*band)*(1.-workTape)");
  };
  const arms=["Left","Right"].map(side=>["Arm","ForeArm","Hand"].map(name=>
    skin.skeleton.bones.find(b=>b.name===side+name)!));
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  let cut:ReturnType<typeof sleevePattern>|undefined,mesh:T.SkinnedMesh|undefined;
  return {
    print:printing.set,
    apply(length:number,style:number,loft:number,roughness:number,jacket?:ReturnType<typeof outerLayer>,elbow?:T.SkinnedMesh,wear?:Jewelry) {
      if(mesh) mesh.visible=!!length;
      if(!length) return;
      const span=[0,-.035,.112,.236][length]!;
      // Along the sleeve chart the wrist pivot is 250 mm from the elbow.
      const left=Math.min(span,.25-wristRoom(wear,0));
      const right=Math.min(span,.25-wristRoom(wear,1));
      end.value.set(left,right);
      cut=sleevePattern(skin,shirt,span,loft,style===4 ? undefined : jacket,elbow,end.value);
      if(!mesh) {
        mesh=new T.SkinnedMesh(cut.geometry,material);
        mesh.name="Sleeves";
        mesh.castShadow=mesh.receiveShadow=true;
        mesh.customDepthMaterial=depth;
        mesh.frustumCulled=false;
        mesh.bind(skin.skeleton,skin.bindMatrix);
        skin.parent!.add(mesh);
      } else {
        mesh.geometry.dispose();
        mesh.geometry=cut.geometry;
      }
      const f=fabrics[field.weave.value]!;
      grip.set(field.weave.value,0,true);
      softness.value=.58+.49*f.flex;
      shade.value=style===1 ? .55 : .99;
      workTape.value=Number(style===4);
      grain.set(field.weave.value);
      material.color.copy(tint);
      material.roughness=roughness;
      material.sheen=f.sheen;
      material.sheenRoughness=f.sheenRoughness;
      material.sheenColor.copy(tint).lerp(new T.Color(0xfff4e5),.31);
    },
    move() {
      if(!mesh?.visible) return;
      cut!.move(mesh);
      arms.forEach(([shoulder,elbow,wrist],i)=>{
        b.setFromMatrixPosition(elbow!.matrixWorld);
        a.setFromMatrixPosition(shoulder!.matrixWorld).sub(b);
        c.setFromMatrixPosition(wrist!.matrixWorld).sub(b);
        load.value.setComponent(i,1-T.MathUtils.smoothstep(a.angleTo(c),1.1,3.08));
      });
    },
  };
}
