import * as T from "three";
import { contourShader, type bindContours } from "./fitness-layers";
import { actorScale } from "./fitness-physique";
import { jointGradients } from "./fitness-joint-light";
import { trunkLight } from "./fitness-trunk-light";
import type { Profile } from "./roster";

type Field=ReturnType<typeof bindContours>;
const smooth=T.MathUtils.smoothstep;

// A two-layer elastic pouch over the upper spine. The object inside has
// fixed metric dimensions even on a shorter or wider wearer. The outer
// flange follows the three garment vertices directly under each stitch.
// https://support.catapultsports.com/hc/en-us/article_attachments/360007134595#page=19
const halfWidth=.034,halfHeight=.053;
const width=35,height=55;

function pocketMaterial(field:Field,color:T.Color) {
  const cloth=new T.MeshPhysicalMaterial({roughness:.79,specularIntensity:.34,sheen:.32,sheenRoughness:.65,sheenColor:0x9498aa});
  cloth.customProgramCacheKey=()=>"tracker-pocket";
  cloth.onBeforeCompile=shader=>{
    contourShader(shader,field);
    trunkLight(shader,true);
    shader.uniforms.baseFabric={value:color};
    shader.vertexShader="varying vec2 pouch;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\npouch=uv;");
    shader.fragmentShader=`
      varying vec2 pouch;
      uniform vec3 baseFabric;
      float pocketLine(float d,float r) { return exp(-d*d/(r*r)); }
    `+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      vec2 q=abs(pouch);
      vec2 d=q-vec2(24.,43.);
      float border=10.-length(max(d,vec2(0.)))-min(max(d.x,d.y),0.);
      float edge=1.-smoothstep(1.7,5.,border);
      float seam=pouch.y-32.-.08*q.x;
      float flap=1.-smoothstep(.23,1.14,abs(seam));
      float flapEnd=smoothstep(-.3,.16,seam);
      float aa=length(fwidth(pouch));
      float weave=1.-smoothstep(.27,.92,aa);
      float detail=1.-smoothstep(.67,2.48,aa);
      float hem=pocketLine(border-2.6,.75);
      float thread=mix(pouch.x,pouch.y,smoothstep(-.8,.8,d.x-d.y));
      float phase=2.31*thread+.28*sin(.21*thread);
      float tack=smoothstep(-.73,-.23,sin(phase));
      float stitch=pocketLine(border-2.56,.42)*tack;
      stitch+=pocketLine(seam-2.18,.41)*smoothstep(-.71,-.17,sin(pouch.x*2.41));
      float rib=sin(8.7*pouch.x+.76*sin(5.95*pouch.y))*sin(5.95*pouch.y);
      float twill=sin(5.8*pouch.x+6.5*pouch.y+.24*sin(pouch.x*7.6));
      float yarn=mix(.57*rib+.44*twill,.8*sin(6.1*pouch.y)+.2*twill,flapEnd);
      float pulse=sin(1.65*pouch.x-.9*pouch.y+.25*sin(.14*pouch.x));
      float tape=1.-smoothstep(1.44,1.96,abs(pouch.y+29.5));
      tape*=1.-smoothstep(10.6,11.2,abs(pouch.x+.27*(pouch.y+29.5)));
      tape*=.79-.44*detail*step(.66,sin(2.1*pouch.x+.58*pouch.y));
      float tension=pocketLine(border-10.,6.4)*.68;
      float fold=sin((q.x-q.y)*.85+.6*sin(q.x*.8))*.22*tension;
      vec3 base=mix(vec3(.023,.029,.042),baseFabric,.094);
      vec3 nylon=mix(base,baseFabric*.49+vec3(.004,.008,.01),edge);
      nylon*=1.+.35*weave*yarn+.058*detail*pulse-.82*flap-.43*hem+.31*flapEnd+fold;
      nylon*=1.-.39*pocketLine(seam+1.,2.4)-.47*pocketLine(border,.94);
      nylon+=vec3(.17,.18,.16)*detail*stitch;
      diffuseColor.rgb=mix(nylon,vec3(.47,.53,.54),tape);
      float ridge=.000053*weave*yarn+.000045*detail*pulse-.00041*flap+.00012*stitch;
      ridge+=.00058*fold+.00028*flapEnd;`)
      .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        roughnessFactor-=.26*tape+.081*weave*yarn;`)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
        vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
        vec3 rx=cross(py,normal),ry=cross(normal,px);
        float det=dot(px,rx);
        vec3 tilt=(dFdx(ridge)*rx+dFdy(ridge)*ry)*sign(det)/max(1.e-11,abs(det));
        normal=normalize(normal-tilt/max(1.,length(tilt)*1.67));`);
  };
  return cloth;
}

// Project upwards along the back of the jersey in the fitted pose. A
// point on the curved boundary has an inward offset from the rectangular
// grid. Interpolate its depth and skin weights on the same triangle.
export function trackerPocket(vest:T.SkinnedMesh,field:Field,color:T.Color) {
  const g=vest.geometry;
  const cloth=g.getAttribute("position"),chart=g.getAttribute("pattern");
  const parentIds=g.getAttribute("skinIndex"),parentWeights=g.getAttribute("skinWeight");
  const geo=new T.BufferGeometry(),count=width*height;
  const position=new T.BufferAttribute(new Float32Array(3*count),3);
  const index=new T.Uint16BufferAttribute(new Uint16Array(4*count),4);
  const weights=new T.BufferAttribute(new Float32Array(4*count),4);
  const coords=new T.BufferAttribute(new Float32Array(2*count),2);
  const panel:number[]=[],triangles:number[]=[];
  const spine=vest.skeleton.bones.findIndex(b=>b.name==="Spine2");
  for(let k=0;k<g.index!.count;k+=3) {
    const a=g.index!.getX(k),b=g.index!.getX(k+1),c=g.index!.getX(k+2);
    if(chart.getW(a)<0 || chart.getZ(a)>.005 || Math.abs(chart.getX(a))>.081 ||
      chart.getY(a)<1.199 || chart.getY(a)>1.438) continue;
    panel.push(a,b,c);
  }
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const i=y*width+x;
    // Round the four corners without leaving detached stitch vertices.
    const u=halfWidth*(2*x/(width-1)-1),v=halfHeight*(2*y/(height-1)-1);
    const a=Math.max(0,Math.abs(u)-halfWidth+.010);
    const b=Math.max(0,Math.abs(v)-halfHeight+.010);
    const scale=Math.hypot(a,b) ? 1-Math.max(a,b)/Math.hypot(a,b) : 0;
    coords.setXY(i,1000*(u-Math.sign(u)*a*scale),1000*(v-Math.sign(v)*b*scale));
    if(y && x) triangles.push(i-width-1,i-1,i,i-width-1,i,i-width);
  }
  geo.setIndex(triangles);
  geo.setAttribute("skinIndex",index);
  geo.setAttribute("skinWeight",weights);
  geo.setAttribute("position",position);
  geo.setAttribute("uv",coords);
  const mesh=new T.SkinnedMesh(geo,pocketMaterial(field,color));
  mesh.name="Performance pocket";
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  mesh.bind(vest.skeleton,vest.bindMatrix);
  vest.add(mesh);
  mesh.updateMatrixWorld(true);
  const ids=Array.from({length:count},(_,i)=>i);
  let slopes:ReturnType<typeof jointGradients>|undefined;
  const influence=new Map<number,number>();
  const slope=new Float32Array(count);

  const support=(i:number,x:number,y:number,rigid:number)=>{
    let a=0,b=0,c=0,u=0,v=0,found=false;
    for(let t=0;t<panel.length;t+=3) {
      a=panel[t]!;b=panel[t+1]!;c=panel[t+2]!;
      const x0=cloth.getX(a),y0=cloth.getY(a);
      const bx=cloth.getX(b)-x0,by=cloth.getY(b)-y0;
      const cx=cloth.getX(c)-x0,cy=cloth.getY(c)-y0;
      const det=bx*cy-cx*by;
      if(det>=-1.e-11) continue;
      u=((x-x0)*cy-(y-y0)*cx)/det;
      if(u<-.00001 || u>1.00001) continue;
      v=(bx*(y-y0)-by*(x-x0))/det;
      if(v>=-.00001 && u+v<=1.00001) {found=true;break;}
    }
    if(!found) return false;
    const w=1-u-v;
    slope[i]=w*cloth.getZ(a)+u*cloth.getZ(b)+v*cloth.getZ(c);
    position.setXYZ(i,x,y,slope[i]!);
    influence.clear();
    if(rigid>0) influence.set(spine,rigid);
    for(const j of [a,b,c]) {
      const k=(j===a ? w : j===b ? u : v)*(1-rigid);
      for(let ch=0;ch<4;ch++) {
        const joint=parentIds.getComponent(j,ch);
        const f=parentWeights.getComponent(j,ch)*k;
        if(f>0) influence.set(joint,(influence.get(joint)??0)+f);
      }
    }
    const top=[...influence].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=top.reduce((s,entry)=>s+entry[1],0);
    for(let k=0;k<4;k++) {
      index.setComponent(i,k,top[k]?.[0]??0);
      weights.setComponent(i,k,(top[k]?.[1]??0)/total);
    }
    return true;
  };
  return (profile:Profile)=>{
    const [sx,sy,sz]=actorScale(profile);
    let closest=Infinity,center=1.322;
    for(const i of panel) {
      const d=Math.hypot(chart.getX(i),chart.getY(i)-1.322);
      if(d<closest) {closest=d;center=cloth.getY(i);}
    }
    const lift=new Float32Array(count);
    for(let i=0;i<count;i++) {
      const x=coords.getX(i),y=coords.getY(i);
      const a=Math.abs(x)-14.,b=Math.abs(y)-33.;
      const hood=Math.hypot(Math.max(0,a),Math.max(0,b))+Math.min(0,Math.max(a,b))-7.5;
      const pad=1-smooth(hood,-4.25,9.);
      lift[i]=pad;
      if(!support(i,.001*x/sx,center+.001*y/sy,pad)) {
        mesh.visible=false;
        return;
      }
    }
    // The device face stays planar. Its cover eases into a narrow
    // turned hem which follows the jersey on all four sides.
    const mid=(count-1)/2;
    const tilt=(slope[mid+width*17]!-slope[mid-width*17]!)/coords.getY(mid+width*17)/2;
    for(let i=0;i<count;i++) {
      const x=coords.getX(i),y=coords.getY(i);
      const a=Math.abs(x)-24,b=Math.abs(y)-43;
      const edge=10-Math.hypot(Math.max(0,a),Math.max(0,b))-Math.min(0,Math.max(a,b));
      const rise=.14+.55*smooth(edge,.08,1.77)+.41*Math.exp(-(((edge-1.7)/1.17)**2));
      const face=slope[mid]!+tilt*y-.0168/sz;
      const rim=slope[i]!-.001*rise/sz;
      const cover=.0011*smooth(y-.08*Math.abs(x),31.5,33.5)*(1-smooth(y,39,49))*smooth(edge,2,9);
      const z=T.MathUtils.lerp(rim,Math.min(rim,face),lift[i]!)-cover/sz;
      position.setZ(i,z);
    }
    position.needsUpdate=index.needsUpdate=weights.needsUpdate=true;
    geo.computeVertexNormals();
    slopes??=jointGradients(geo,ids,"trunk");
    slopes();
    mesh.visible=true;
    return position;
  };
}
