import * as T from "three";
import { handle } from "./fitness-hands";
import type { nailBed } from "./fitness-nail-bed";
import type { Profile } from "./roster";

type Bed=ReturnType<typeof nailBed>;

// A short free edge and a crescent beneath the proximal plate. Estimate
// the change in bed colour from pad contact, independently for each digit.
// https://www.cs.mcgill.ca/~sandre17/fingertip/
export function enamel(tone:{value:T.Vector4},pressure:Float32Array) {
  const finish={value:0};
  const material=new T.MeshPhysicalMaterial({
    roughness:.39,clearcoat:.11,clearcoatRoughness:.28,ior:1.51,specularIntensity:.65,
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.padContact={value:pressure};
    shader.uniforms.skinTone=tone;
    shader.uniforms.enamel=finish;
    shader.vertexShader=`
      uniform float padContact[10];
      attribute vec4 nailChart;
      varying vec4 nail;
      varying float pressed;
    `+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
      nail=nailChart;
      pressed=padContact[int(nail.w)];`);
    shader.fragmentShader=`
      varying vec4 nail;
      varying float pressed;
      uniform vec4 skinTone;
      uniform float enamel;
    `+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float x=nail.x,t=nail.y;
      float border=min(min(1.-abs(x),1.96*t),1.96*(1.-t));
      float digit=mod(nail.w,5.);
      float variation=sin(4.74*nail.w);
      float blur=min(.082,.47*fwidth(border));
      float polish=enamel<1.5 ? 0. : smoothstep(.014-blur,.062+blur,border)*(1.-smoothstep(.08,.5,nail.z));
      float pigment=skinTone.x;
      vec3 bed=mix(vec3(.617,.267,.234),vec3(.273,.087,.065),pigment);
      float depth=(1.-smoothstep(.51,1.,abs(x)))*smoothstep(.08,.62,t);
      bed*=vec3(.93+.13*depth,.98-.154*depth,.96-.095*depth);
      bed*=1.+.034*variation+.041*sin(2.71*x+.48*t+nail.w);
      float blanched=length(vec2(.83*x,2.28*(t-.701)));
      float pressure=pressed*(1.-smoothstep(.21,.73,blanched));
      bed*=vec3(1.+.052*pressed,1.-.134*pressed,1.-.159*pressed);
      vec3 milk=vec3(.824,.697,.577);
      bed=mix(bed,milk,.39*pressure);
      float arc=.11+.087*step(digit,.1)-.115*x*x+.027*variation+.013*x;
      float lunula=1.-smoothstep(arc-.046,arc+.049,t);
      float rim=t+.066*x*x+.006*sin(8.*x+nail.w)+.012*variation;
      float tip=smoothstep(.903-blur,.934+blur,rim);
      float flush=1.-smoothstep(.008,.047+blur,abs(rim-.884));
      bed*=1.-vec3(.055,.214,.153)*flush;
      bed=mix(bed,milk,.145*lunula+.54*tip);
      float line=151.*x+2.*sin(x*11.+nail.w)+.91*sin(3.*t);
      float fibre=(1.-smoothstep(.78,3.1,fwidth(line)))*sin(line);
      vec3 tint=enamel<2.5 ? vec3(.281,.006,.023) :
        enamel<3.5 ? vec3(.475,.193,.128) : vec3(.011,.017,.025);
      bed*=1.+fibre*.026;
      diffuseColor.rgb=mix(bed,tint,polish);
      float base=1.-smoothstep(.0,.171,border);
      diffuseColor.rgb*=1.-vec3(.29,.39,.47)*base*(1.-tip);
      diffuseColor.rgb*=mix(1.,.76,nail.z);`)
      .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        roughnessFactor+=.026*nail.z+.038*fibre+.017*skinTone.y+.042*base;`);
  };
  return {material,apply(profile:Profile) {
    finish.value=profile.nails;
    const polished=profile.nails!==0;
    material.roughness=polished ? .205 : .337;
    material.clearcoat=polished ? .68 : .164;
    material.clearcoatRoughness=polished ? .135 : .268;
  }};
}


// Ten closed plates share a single draw. Each has a convex face, a
// bevel, and a recessed underside.
export function nails(hand:T.SkinnedMesh,beds:Bed[],tone:{value:T.Vector4}) {
  const pressure=new Float32Array(10);
  const coat=enamel(tone,pressure);
  const geometry=new T.BufferGeometry(),indices:number[]=[];
  const rows=20,cols=18,stride=cols+1,face=(rows+1)*stride,per=face*2;
  const count=per*beds.length;
  const position=new T.BufferAttribute(new Float32Array(3*count),3);
  const chart=new T.BufferAttribute(new Float32Array(4*count),4);
  const ids=new T.BufferAttribute(new Uint16Array(4*count),4);
  const weights=new T.BufferAttribute(new Float32Array(4*count),4);
  const q=new T.Vector3();
  beds.forEach(({index},id)=>{
    const start=id*per;
    const quad=(a:number,b:number,c:number,d:number)=>{
      if(id<5) indices.push(a,b,c,a,c,d);
      else indices.push(a,c,b,a,d,c);
    };
    const edge=(a:number,b:number)=>quad(b,a,a+face,b+face);
    for(let row=0;row<=rows;row++) for(let col=0;col<=cols;col++) {
      const k=start+row*stride+col;
      const s=Math.sin(Math.PI*(col/cols-.5)),t=.5-.5*Math.cos(Math.PI*row/rows);
      for(let d=0;d<2;d++) {
        const i=k+face*d;
        chart.setXYZW(i,s,t,d,id);
        ids.setX(i,index);
        weights.setX(i,1);
      }
      if(row<rows && col<cols) {
        quad(k,k+stride,k+stride+1,k+1);
        quad(k+face,k+face+1,k+face+stride+1,k+face+stride);
      }
      if(col===0 && row<rows) edge(k,k+stride);
      if(row===rows && col<cols) edge(k,k+1);
      if(col===cols && row>0) edge(k,k-stride);
      if(row===0 && col>0) edge(k,k-1);
    }
  });
  geometry.setIndex(indices);
  geometry.setAttribute("position",position);
  geometry.setAttribute("skinIndex",ids);
  geometry.setAttribute("skinWeight",weights);
  geometry.setAttribute("nailChart",chart);
  const mesh=new T.SkinnedMesh(geometry,coat.material);
  mesh.name="Fingernails";
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  mesh.bind(hand.skeleton,hand.bindMatrix);
  hand.add(mesh);
  mesh.updateMatrixWorld(true);
  const inverse=new T.Matrix4();
  return {
    apply:coat.apply,
    refit() {
      for(const bed of beds) bed.refit();
      for(let i=0;i<count;i++) {
        const s=chart.getX(i),t=chart.getY(i),under=chart.getZ(i);
        const margin=Math.min(1-Math.abs(s),2*Math.min(t,1-t));
        const bevel=.094*(1-T.MathUtils.smoothstep(margin,0,.087));
        const depth=under ? .645-.067*t : bevel;
        beds[chart.getW(i)]!.at(s,t,depth,q);
        position.setXYZ(i,q.x,q.y,q.z);
      }
      position.needsUpdate=true;
      geometry.computeVertexNormals();
    },
    move(grip?:T.Object3D,floor?:T.Vector4) {
      pressure.fill(0);
      if(grip) inverse.copy(grip.matrixWorld).invert().multiply(hand.matrixWorld);
      else if(!floor) return;
      for(let j=0;j<beds.length;j++) {
        let amount=0;
        for(const i of beds[j]!.contact) {
          hand.getVertexPosition(i,q);
          if(floor) {
            const height=q.x*floor.x+q.y*floor.y+q.z*floor.z+floor.w;
            amount+=1-T.MathUtils.smoothstep(height,.0001,.0031);
            continue;
          }
          q.applyMatrix4(inverse);
          if(Math.abs(q.y)>.06) continue;
          const r=Math.hypot(Math.abs(q.x)-handle.knuckle+handle.inset,q.z+handle.back);
          amount+=1-T.MathUtils.smoothstep(r-handle.radius,-.0001,.0038);
        }
        pressure[j]=T.MathUtils.smoothstep(amount,.3,6);
      }
    },
  };
}
