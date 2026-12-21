import { clothPrint } from "./fitness-cloth-print";
import type { Profile } from "./roster";
import { clothGrain } from "./fitness-fabric-grain";
import * as T from "three";
import { neckline, panelContact, seamBinding } from "./fitness-sew-surface";

const smooth=T.MathUtils.smoothstep;
const curve=(points:number[][])=>new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)));

function collarMaterial(study:{value:number},grain:ReturnType<typeof clothGrain>,textile:{value:number},printing:ReturnType<typeof clothPrint>) {
  const material=new T.MeshPhysicalMaterial({
    side:T.DoubleSide,roughness:.76,sheen:.26,sheenColor:0xbdb5ac,sheenRoughness:.74,
  });
  material.onBeforeCompile=shader=>{
    grain.shader(shader);
    shader.uniforms.study=study;
    shader.uniforms.textile=textile;
    shader.vertexShader="varying vec2 patternUV;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\npatternUV=uv;");
    shader.fragmentShader="varying vec2 patternUV; uniform float study,textile;\n"+shader.fragmentShader.replace(
      "#include <color_fragment>",`#include <color_fragment>
      float s=patternUV.x, t=patternUV.y;
      float d=min(s,t);
      float aa=max(.00018,.54*fwidth(d));
      float seam=1.-smoothstep(.00014,.00023+aa,abs(d-.0034));
      float along=d==s?t:s;
      float line=.5+.5*cos(2210.*along);
      float stitch=seam*mix(.44,line,1.-smoothstep(.00055,.0018,fwidth(along)));
      vec2 thread=patternUV*vec2(1120.,1350.);
      float visible=1.-smoothstep(.29,.81,length(fwidth(thread)));
      float weave=visible*(cos(thread.x*6.283)+sin(thread.y*6.283));
      float edge=1.-smoothstep(-aa,.0015+aa,d);
      float crease=1.-smoothstep(.00042,.00092+aa,abs(d-.0034));
      vec3 finishYarn=clothSurface(patternUV,textile,abs(dot(normalize(vViewPosition),normalize(vNormal))));
      diffuseColor.rgb*=finishYarn.x*(1.-.21*crease+.38*stitch-.24*edge+.03*weave);`).replace(
      "#include <opaque_fragment>",`if(study>.5) outgoingLight=vec3(.035,.15,.34)*(.45+.55*abs(normal.z));
      #include <opaque_fragment>`);
    printing.shader(shader,"patternUV","1.-.76*edge");
  };
  return material;
}

// The neckband is sewn to the actual opening vertex by vertex. Above
// it the turn of the collar rolls over the stand, then the leaf rests
// against the shirt. Width, length and spread follow the edited body.
export function shirtCollar(suit:T.SkinnedMesh,tint:T.Color,study:{value:number}) {
  const source=suit.geometry;
  const rim=neckline(source);
  const grain=clothGrain(),textile={value:0};
  const printing=clothPrint("top");
  const material=collarMaterial(study,grain,textile,printing);
  const neck=suit.skeleton.bones.findIndex(b=>b.name==="Neck");
  const spine=suit.skeleton.bones.findIndex(b=>b.name==="Spine2");
  const half=rim.length/2,steps=half*3,rows=23;
  const n=2*(steps+1)*(rows+1);
  const points=new T.BufferAttribute(new Float32Array(3*n),3);
  const cut=new T.BufferAttribute(new Float32Array(2*n),2);
  const triangles:number[]=[];
  for(let base=0;base<n;base+=n/2) for(let j=1;j<=steps;j++) for(let i=1;i<=rows;i++) {
    const id=base+j*(rows+1)+i,prev=id-rows-1;
    if(base) triangles.push(prev-1,id-1,prev,prev,id-1,id);
    else triangles.push(prev-1,prev,id-1,prev,id,id-1);
  }
  const geometry=new T.BufferGeometry().setIndex(triangles);
  geometry.setAttribute("position",points);
  geometry.setAttribute("uv",cut);
  const binding=seamBinding(geometry,source);
  const collar=new T.SkinnedMesh(geometry,material);
  collar.name="Collar";
  collar.bind(suit.skeleton,suit.bindMatrix);
  collar.frustumCulled=false;
  suit.parent!.add(collar);

  return (style:number,roughness:number,shirt:T.BufferAttribute,fabric=0,profile?:Profile)=>{
    collar.visible=style===3 || style===5;
    if(!collar.visible) return;
    if(profile) printing.set(profile);
    textile.value=fabric;
    grain.set(fabric);
    const contact=panelContact(source,shirt,1.289,1.60,.197);
    const read=(i:number)=>new T.Vector3().fromBufferAttribute(shirt,i);
    const width=Math.max(...rim.map(i=>Math.abs(shirt.getX(i))));
    const front=read(rim[0]!),back=read(rim[half]!);
    const opening=style===3 ? .014 : .018;
    const depth=front.z-back.z,mid=back.z+depth*.50;
    const rise=style===3 ? .036 : .026;
    const high=Math.max(...rim.map(i=>shirt.getY(i)))+rise*.69;
    const top=front.y+rise;
    const line=curve([
      [opening,top,front.z+.004],
      [width*.69,T.MathUtils.lerp(top,high,.39),front.z-depth*.105],
      [width*.88,high-.006,mid+.004],
      [width*.73,high,back.z+depth*.095],
      [0,high,back.z-.009],
    ]);
    const fall=style===3 ? .061 : .049;
    const edge=curve([
      [width*.66,front.y-fall,front.z+.043],
      [width*1.13,front.y+.003,front.z+.007],
      [width+.034,high-.045,mid+.007],
      [width+.003,back.y-.024,back.z-.021],
      [0,back.y-.029,back.z-.037],
    ]);
    let id=0;
    for(const sign of [-1,1]) {
      const key=(i:number)=>rim[(rim.length+sign*i)%rim.length]!;
      const prior=new T.Vector3();
      let length=0;
      for(let j=0;j<=steps;j++) {
        const u=j/steps,station=Math.min(half-1,Math.floor(j/3));
        const f=j/3-station;
        const start=read(key(station)).lerp(read(key(station+1)),f);
        const angle=u*Math.PI;
        const normal=new T.Vector3(sign*Math.sin(angle),0,Math.cos(angle));
        const roll=line.getPoint(u),p=edge.getPoint(u);
        roll.x*=sign;
        p.x*=sign;
        const dir=new T.Vector3(.27*normal.x,.29+.83*Math.sin(angle),1.14*normal.z).normalize();
        const hit=contact(p,dir);
        if(hit) p.copy(hit.point);
        p.addScaledVector(dir,.005);
        if(j) length+=prior.distanceTo(p);
        prior.copy(p);
        const turn=new T.Vector3().subVectors(p,roll);
        const span=turn.length();
        const stand=new T.Vector3().subVectors(roll,start);
        const lip=roll.clone().addScaledVector(normal,.003).add(new T.Vector3(0,.003,0));
        const a=roll.clone().addScaledVector(stand,-.14);
        const b=roll.clone().addScaledVector(normal,.006).addScaledVector(turn,.075);
        const rise=new T.QuadraticBezierCurve3(start,start.clone().lerp(a,.52).addScaledVector(normal,.003),a);
        const fold=new T.CubicBezierCurve3(a,lip.clone().addScaledVector(normal,-.004),lip.clone().addScaledVector(normal,.004),b);
        const middle=b.clone().lerp(p,.54).addScaledVector(normal,.008).addScaledVector(dir,.003);
        const leaf=new T.QuadraticBezierCurve3(b,middle,p);
        for(let i=0;i<=rows;i++) {
          const t=Math.max(0,(i-10)/(rows-11));
          const q=i<=5 ? rise.getPoint(i/5) : i<=10 ? fold.getPoint((i-5)/5) : leaf.getPoint(Math.min(1,t));
          if(i===rows) q.addScaledVector(dir,-.0024);
          points.setXYZ(id,q.x,q.y,q.z);
          cut.setXY(id,length,(1-t)*span);
          const follow=smooth(i,0,6);
          const tail=hit ? smooth(t,0,1) : 0;
          binding.anchor(key(station),(1-f)*(1-follow));
          binding.anchor(key(station+1),f*(1-follow));
          binding.bone(neck,follow*(1-tail)*.54);
          binding.bone(spine,follow*(1-tail)*.46);
          if(hit && tail>0) binding.transfer(hit,tail);
          binding.write(id++);
        }
      }
    }
    binding.update();
    points.needsUpdate=cut.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    material.color.copy(tint).multiplyScalar(style===3 ? .93 : .69);
    material.sheenColor.copy(tint).lerp(new T.Color(0xfff4e5),.22);
    material.roughness=roughness;
  };
}
