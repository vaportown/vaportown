import { BufferAttribute, ShaderChunk, type BufferGeometry, type WebGLProgramParametersWithUniforms } from "three";
import type { Profile } from "./roster";
import { Vector2, type DataTexture } from "three";
import { clothPrint } from "./fitness-cloth-print";
import { clothLoad } from "./fitness-fabric-load";
import { clothGrain, fabricMap } from "./fitness-fabric-grain";
import { fabrics } from "./fitness-fabric-presets";

// Find actual open edges and sewn UV splits on the base training set.
// Mark them once in the material frame. A posed neckline, cuff or folded
// waist has no single world height at which to draw a horizontal stripe.
export function bindJersey(g:BufferGeometry,texel=0) {
  if(g.hasAttribute("binding")) return;
  const p=g.getAttribute("position"),ix=g.index!.array;
  const welded=new Map<string,number>();
  const ids=new Uint32Array(p.count);
  const seams=new Map<number,number>();
  const n=p.count;
  for(let i=0;i<n;i++) {
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1.e5)).join("/");
    if(!welded.has(key)) welded.set(key,welded.size);
    ids[i]=welded.get(key)!;
  }
  const edge=new Float32Array(n).fill(.046),seam=edge.slice(),arm=edge.slice();
  const uv=g.getAttribute("uv");
  const duplicates:number[]=[];
  const continuous=(a:number,b:number)=>Math.max(
    Math.abs(uv.getX(a)-uv.getX(b)),Math.abs(uv.getY(a)-uv.getY(b)))<texel;
  const pair=(i:number)=>ix[i%3===2 ? i-2 : i+1]!;
  const borders=new Set<number>();
  for(let i=0;i<ix.length;i++) {
    const a=ix[i]!,b=pair(i),k=Math.min(a,b)*n+Math.max(a,b);
    if(!borders.delete(k)) borders.add(k);
  }
  for(const k of borders) {
    const a=ids[Math.floor(k/n)]!,b=ids[k%n]!;
    const key=Math.min(a,b)*n+Math.max(a,b);
    const other=seams.get(key);
    if(other===undefined) seams.set(key,k);
    else {
      seams.delete(key);
      // A split normal is not a sewn line. Some daywear panels have
      // thousands of duplicate edges in one continuous print. Match
      // both UV endpoints in surface order, allowing one atlas texel.
      if(texel) {
        const i=Math.floor(k/n),j=k%n;
        let u=Math.floor(other/n),v=other%n;
        if(ids[u]!==ids[i]) [u,v]=[v,u];
        if(continuous(i,u) && continuous(j,v)) {
          duplicates.push(i,u,j,v);
          continue;
        }
      }
      seam[Math.floor(k/n)]=seam[k%n]=0;
      seam[Math.floor(other/n)]=seam[other%n]=0;
      if((uv.getY(Math.floor(k/n))<.431)!==(uv.getY(Math.floor(other/n))<.431)) {
        arm[Math.floor(k/n)]=arm[k%n]=0;
        arm[Math.floor(other/n)]=arm[other%n]=0;
      }
    }
  }
  for(const k of seams.values()) edge[Math.floor(k/n)]=edge[k%n]=0;
  for(let pass=0;pass<6;pass++) {
    for(let j=0;j<ix.length;j++) {
      const i=pass%2===0 ? j : ix.length-j-1;
      const a=ix[i]!,b=pair(i);
      if(edge[a]===edge[b] && seam[a]===seam[b] && arm[a]===arm[b]) continue;
      const dx=p.getX(a)-p.getX(b),dy=p.getY(a)-p.getY(b),dz=p.getZ(a)-p.getZ(b);
      const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
      edge[a]=Math.min(edge[a]!,edge[b]!+d);
      edge[b]=Math.min(edge[b]!,edge[a]!+d);
      seam[a]=Math.min(seam[a]!,seam[b]!+d);
      seam[b]=Math.min(seam[b]!,seam[a]!+d);
      arm[a]=Math.min(arm[a]!,arm[b]!+d);
      arm[b]=Math.min(arm[b]!,arm[a]!+d);
    }
    // Continue the distance field across the surviving chart.
    for(let i=0;i<duplicates.length;i+=2) {
      const a=duplicates[i]!,b=duplicates[i+1]!;
      edge[a]=edge[b]=Math.min(edge[a]!,edge[b]!);
      seam[a]=seam[b]=Math.min(seam[a]!,seam[b]!);
    }
  }
  const shared=new Float32Array(welded.size).fill(.046);
  for(let i=0;i<n;i++) shared[ids[i]!]=Math.min(shared[ids[i]!]!,arm[i]!);
  const binding=new BufferAttribute(new Float32Array(3*n),3);
  for(let i=0;i<n;i++) binding.setXYZ(i,edge[i]!,seam[i]!,shared[ids[i]!]!);
  g.setAttribute("binding",binding);
}

const knitted=`
  vec2 t=jerseyCut.xy;
  if(t.y>.43) t*=vec2(1.65,1.73);
  else t*=vec2(1.15,1.23);
  float neck=1.-smoothstep(.125,.173,x);
  neck*=smoothstep(1.35,1.43,h);
  float border=mix(.016,.018,neck);
  float waistRib=float(!upper && bottomStyle<=1.)*smoothstep(.97,1.009,h);
  border=mix(border,.0097,waistRib);
  float cuff=jerseyCut.z,overlock=jerseyCut.w;
  if(!upper && bottomStyle<=1. && x<.054)
    overlock=mix(overlock,min(x,.046),smoothstep(.752,.855,h));
  float fold=1.-smoothstep(.00054,.0029,abs(cuff-border));
  float turned=1.-smoothstep(border-.0015,border+.0013,cuff);
  float seam=1.-smoothstep(.0001,.0024,overlock);
  float wideSeam=1.-smoothstep(.0001,.0062,overlock);
  float aa=min(.0019,.56*(fwidth(cuff)+fwidth(overlock)))+.000054;
  float needle=min(abs(cuff-border+.0041),abs(cuff-border+.00078));
  needle=min(needle,abs(overlock-.0023));
  float stitch=1.-smoothstep(.00019,.00048+aa,needle);
  float tread=(t.y+.59*t.x)*274.;
  stitch*=.72+.28*sin(tread*6.283)*(1.-smoothstep(.26,.69,fwidth(tread)));
  float knit=1.-smoothstep(.0003,.0035,max(fwidth(fitP.y),fwidth(fitP.x)));
  float rib=sin(2350.*(t.x-.13*t.y))*turned*neck*knit;
  float beltThread=atan(fitP.x,fitP.z-.025)*365.;
  rib+=.58*waistRib*sin(beltThread)*(1.-smoothstep(.89,2.85,fwidth(beltThread)));
  float side=smoothstep(.057,.157,x)*(1.-smoothstep(.174,.244,x));
  float belt=exp(-pow(abs(h-1.039)/.126,2.));
  float phase=fitP.x*14.+fitP.z*8.;
  float collapse=(h-.173*x+.011*sin(19.*x)+.0045*sin(phase))*143.+4.*fitP.z;
  vec4 strain=clothStrain(fitP,upper ? .011 : .061);
  float pressure=smoothstep(.009,.287,strain.x);
  float tuck=exp(-pow(abs(h-1.091)/.108,2.))*smoothstep(.055,.14,fitP.z);
  float crest=.49+.24*cos(h*39.+1.9*fitP.z)+.27*sin(h*64.-phase*1.78);
  float tension=crest*(side*belt+.54*tuck)
    *float(upper && topStyle==0.)*(.42+.86*pressure);
  // The side seam holds the hem as the front panel shortens. Separate
  // the two oblique folds that run into the compressed waistband.
  float shortY=smoothstep(.009,.29,strain.y);
  float shear=clamp(strain.w*2.,-.62,.62);
  float fan=212.*h+54.*x-28.*fitP.z+1.32*sin(38.*x-17.*h+phase*.37);
  float wrinkle=sin(collapse+.69*shear+.32*sin(fan))+.21*sin(2.*collapse+.78);
  float gather=.58*sin(fan)*shortY+.79*sin(172.*x+37.*h-12.*fitP.z)*shear;
  float buckle=(wrinkle+gather)*tension;
  float across=smoothstep(.004,.237,strain.z);
  float nape=smoothstep(1.177,1.266,h)*(1.-smoothstep(1.32,1.446,h));
  float diagonal=111.*h+81.*x-32.*fitP.z+1.341*sin(57.*x-19.*h);
  float armfold=side*nape*(.19+.87*pressure)*(.64+.43*sin(62.*h+76.*x))
    *sin(diagonal)*float(upper && topStyle==0.);
  buckle+=armfold*.89+across*tuck*.67*sin(151.*x-.42*cos(39.*h));
  float rear=1.-smoothstep(-.054,.018,fitP.z);
  float legFold=exp(-pow(abs(h-.802)/.081,2.))*pressure*float(!upper);
  buckle+=legFold*(.7-.33*rear)*sin(163.*h+48.*x+2.11*sin(24.*x));
  // A triangle nearly tangent to the eye can cover several pleats
  // in one pixel. Use the fitted cloth footprint, independent of the
  // small thread-width limit used by the overlock stitch.
  float footprint=max(length(dFdx(fitP)),length(dFdy(fitP)));
  buckle*=1.-smoothstep(.004,.019,footprint);
  float jerseyCos=abs(dot(normalize(vNormal),normalize(vViewPosition)));
  vec3 fibre=upper ? clothSurface(t,jerseyFabric,jerseyCos)
    : sampleWeave(lowerMap,lowerGauge,t,lowerFabric,jerseyCos);
  float jerseyRelief=fibre.y+.000118*rib-.00063*fold+.00037*turned
    -.00047*seam+.00019*wideSeam+.00022*stitch+.00149*buckle;
  float tone=fibre.x*(1.-.145*fold-.093*turned-.159*seam+.038*wideSeam+.041*rib+.192*stitch);
  if(upper) tone*=1.-.13*smoothstep(.213,.244,x)*smoothstep(1.244,1.32,h)*(1.-smoothstep(1.32,1.405,h));
  diffuseColor.rgb*=tone*(1.+.135*buckle);
`;

export function jerseyShader(weave:{value:number},lowerFabric=weave) {
  const grain=clothGrain(),roughness={value:.84};
  const top=clothPrint("top"),bottom=clothPrint("bottom");
  const lowerGauge={value:new Vector2()},lowerMatte={value:.84};
  const lowerMap={value:null as DataTexture|null};
  let id=-1,lowerId=-1;
  const set=()=>{
    if(lowerId!==lowerFabric.value) {
      lowerId=lowerFabric.value;
      const fabric=fabrics[lowerId]!;
      lowerGauge.value.set(1/fabric.tile,fabric.height);
      lowerMap.value=fabricMap(lowerId);
      lowerMatte.value=fabric.roughness;
    }
    if(weave.value===id) return;
    id=weave.value;
    grain.set(id);
    roughness.value=fabrics[id]!.roughness;
  };
  return {
    set,
    update(p:Profile) {top.set(p);bottom.set(p);},
    shader(shader:WebGLProgramParametersWithUniforms) {
      set();
      clothLoad(shader);
      grain.shader(shader);
      Object.assign(shader.uniforms,{lowerGauge,lowerMap,lowerMatte,lowerFabric,jerseyFabric:weave,jerseyRoughness:roughness});
      shader.vertexShader="attribute vec3 binding; attribute vec4 sleeveFrame; varying vec4 jerseyCut;\n"+shader.vertexShader
        .replace("#include <defaultnormal_vertex>",`
          if(sleeveFrame.w>0.)
            objectNormal=normalize(mix(objectNormal,sleeveFrame.xyz,sleeveFrame.w));
          #include <defaultnormal_vertex>`)
        .replace("#include <begin_vertex>","#include <begin_vertex>\njerseyCut=vec4(uv,binding.xy);");
      shader.fragmentShader="uniform sampler2D lowerMap;uniform vec2 lowerGauge;uniform float jerseyFabric,jerseyRoughness,lowerMatte,lowerFabric; varying vec4 jerseyCut;\n"+shader.fragmentShader
        .replace("#include <roughnessmap_fragment>",`${knitted}
          #include <roughnessmap_fragment>
          roughnessFactor=clamp((upper ? jerseyRoughness : lowerMatte)+fibre.z+.038*turned,.31,1.);`)
        .replace("#include <normal_fragment_maps>",ShaderChunk.normal_fragment_maps.replace(
          "mapN.xy *= normalScale;",`mapN.xy*=normalScale;
            if(bottomStyle<=1.) mapN.xy*=.18+.82*smoothstep(.725,.918,h);`))
        .replace("#include <lights_physical_fragment>",`
          vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
          // At full arm elevation the original sleeve normal can tip
          // behind the posed surface, even though the seam is intact.
          // Use the deformed patch as a limit at that grazing angle.
          vec3 face=cross(tx,ty);
          face*=inversesqrt(max(dot(face,face),1.e-24));
          float correction=1.-smoothstep(.19,.61,dot(face,normal));
          vec3 towardEye=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
          float folded=smoothstep(.842,.942,h)*(1.-smoothstep(1.066,1.21,h));
          folded*=float(upper && bottomStyle>=5.)*smoothstep(.047,.153,fitP.z);
          // At a compressed waistband the short triangles turn much
          // faster than the averaged fabric normal. Avoid a hard flip
          // across a single edge near the silhouette.
          float reverse=1.-smoothstep(-.27,.12,dot(towardEye,normal));
          correction=mix(correction,min(correction,reverse),folded);
          normal=normalize(mix(normal,face,correction));
          vec3 du=cross(ty,normal),dv=cross(normal,tx);
          float area=dot(tx,du);
          vec3 slope=dFdx(jerseyRelief)*du+dFdy(jerseyRelief)*dv;
          slope*=sign(area)/max(abs(area),1.e-9);
          slope*=1.-folded*smoothstep(.003,.014,footprint);
          normal=normalize(normal-slope/max(1.,1.54*length(slope)));
          normal=normalize(normal+folded*towardEye*max(0.,.036-dot(towardEye,normal)));
          #include <lights_physical_fragment>`);
      top.shader(shader,"t","upper ? 1.-.82*turned : 0.");
      bottom.shader(shader,"t","upper ? 0. : 1.-.82*turned");
    },
  };
}
