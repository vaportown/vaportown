import { softShadow } from "./fitness-light";
import * as T from "three";
import { mohawkStyle } from "./fitness-hair-presets";
import { sideGrowth } from "./fitness-hair-styles";
import { treatment } from "./fitness-hair-dye";
import { crownDensity, templeFade, exposedGrowth, growthBoundary, shavedStyle, thinningStyle, longWaveStyle, partLine, scalpCenter, type Surface } from "./fitness-follicles";
import type { Profile } from "./roster";

// A shallow undercoat aligned to the same angular growth boundary as
// the fibres. Centred on the edited head, it stays under the longer
// strands at the temples and shows between the roots of a close cut.
const roots=`
  varying vec4 vGrowth;
  uniform vec3 scalpTone;
  uniform vec3 clippedGrowth;
  float rootNoise(vec2 p) {
    return fract(sin(dot(p,vec2(31.714,17.137)))*3684.616);
  }
  float stalks(vec2 p) {
    vec2 i=floor(p);
    vec2 d=fract(p);
    float stem=rootNoise(i);
    float offset=.145+.71*stem;
    float centre=offset+(d.y-.5)*(.55*stem-.27);
    float hair=1.-smoothstep(.036,.246,abs(d.x-centre));
    return hair*(1.-smoothstep(.061,.55,abs(d.y-.52)));
  }
`;

const shade=`
  float u=vGrowth.x,v=vGrowth.y,d=vGrowth.z;
  float lateral=smoothstep(.085,.265,abs(u-.5));
  float depth=d/mix(1.,1.46,lateral);
  float parted=max(0.,clippedGrowth.z);
  float strand=.292,variation=1.;
  if(clippedGrowth.x>.1) {
    // Clipped hairs turn just above the ear. Draw their roots as
    // cross-sections to keep upright strokes out of the fibres.
    // An equal-area disc preserves their spacing across the pole.
    float angle=(u-.5)*6.2831853;
    vec2 cap=vec2(sin(angle),cos(angle))*(296.*sin(.5*v));
    vec2 cell=floor(cap);
    float grain=rootNoise(cell);
    vec2 pupil=fract(cap)-.5+.55*(vec2(grain,rootNoise(cell+.423))-.5);
    vec2 size=fwidth(cap);
    float weight=1.-smoothstep(1.16,2.49,max(size.x,size.y));
    float follicle=1.-smoothstep(.052,.296,length(pupil));
    strand+=weight*(.51*follicle-.088);
    variation+=weight*(grain-.5)*.63;
  } else {
    vec2 seed=vec2(u*831.+.59*sin(v*9.+u*31.416)-2.7*sin(v*3.),v*23.);
    seed.y+=rootNoise(vec2(floor(seed.x),.13))*.92;
    float weight=1.-smoothstep(.94,2.95,length(fwidth(seed)));
    float a=stalks(seed);
    float b=stalks(seed*vec2(.813,1.136)+vec2(.217,.41));
    float visible=mix(.9,.32,smoothstep(.002,.014,depth))*(1.-.89*parted);
    strand=mix(strand,a+.72*b,weight*visible);
    variation=mix(variation,.83+.34*rootNoise(floor(seed*.44)),weight*visible);
  }
  // A translucent edge follows each follicle into the scalp. Break
  // its length with two frequencies and reserve scalp between stubble.
  float edge=depth+(strand-.362)*.0046+(.5-rootNoise(vec2(floor(u*417.),floor(v*72.))))*.00171;
  if(clippedGrowth.z<.5) {
    // A band of clipped hairs above the ear has an uneven lower
    // edge. Vary it along both scalp axes so the fade doesn't form
    // vertical streaks in profile.
    vec2 rootPatch=vec2(u*118.,v*21.);
    vec2 cell=floor(rootPatch),s=smoothstep(0.,1.,fract(rootPatch));
    float breakup=mix(mix(rootNoise(cell),rootNoise(cell+vec2(1.,0.)),s.x),
      mix(rootNoise(cell+vec2(0.,1.)),rootNoise(cell+1.),s.x),s.y);
    edge+=lateral*(breakup-.48)*.005;
  }
  float fade=smoothstep(-.00074,.72*clippedGrowth.y,edge);
  if(fade<.035) discard;
  // A part opens and closes as neighbouring follicles cross it.
  // Vary the margin along the fore-aft axis, including over the pole.
  float z=cos((u-.5)*6.2831853)*sin(v);
  float turn=.0027*sin(135.*z)+.00157*cos(384.*z);
  float partWidth=.0121+.0048*sin(42.*z)+.00251*cos(162.*z);
  float line=1.-smoothstep(.0005,partWidth,abs(vGrowth.w+.0061*strand+turn));
  line*=smoothstep(-.24,.18,z)*(1.-smoothstep(.98,1.11,v));
  float skin=clippedGrowth.x+.021+.56*(1.-smoothstep(-.0004,clippedGrowth.y,edge));
  skin=mix(skin,.495,line*(.81-.16*strand+.143*sin(z*215.)));
  // Show the registered scalp between the clipped ends. On a thin
  // crown the skin is visible through the same gaps as the strands.
  if(clippedGrowth.z<-.5) {
    float cover=clamp(vGrowth.w,0.,1.);
    float stubs=clippedGrowth.z< -1.5 ? (.051+.331*max(.0,strand-.179)) : 1.;
    if(clippedGrowth.z< -2.5) {
      fade*=smoothstep(.048,.759,cover);
      skin+=(1.-cover)*.124;
    } else fade*=cover*cover*stubs*stubs;
    if(fade<.002) discard;
  }
  float coverage=sqrt(fade)*(.67+.33*fade);
  diffuseColor.a*=coverage*(.33+.67*coverage);
  diffuseColor.rgb=mix(diffuseColor.rgb*(1.-parted*.416)*variation*(.68+.81*strand),
    scalpTone,clamp(skin*(1.-.32*strand),.0,.94));
`;

export function undercoat(surface:Surface,p:Profile,quality:number) {
  const shaved=p.style===shavedStyle,thin=p.style===thinningStyle;
  const faded=p.style>=mohawkStyle;
  const buzz=p.sex===1 && p.style===1 || shaved;
  const cover=thin ? crownDensity(p) : undefined;
  const shadeMask=shaved ? [.76,.46,.88,1][p.density]! : 1;
  const parted=p.style===11 || p.style===12 || p.style===14 || p.style===16 || p.style===longWaveStyle;
  const exposed=exposedGrowth(p);
  const n=[64,128,228][quality]!,rows=[16,26,38][quality]!;
  const positions:number[]=[],growth:number[]=[],indices:number[]=[];
  const point=new T.Vector3();
  // Follow the slope of the growth boundary. Vertical distance
  // alone leaves a sharp line where it turns down at the temple.
  const border=growthBoundary(p);
  const cheekAt=(a:number)=>{
    const t=(Math.abs(a)-1.163)/.152;
    return exposed && Math.abs(t)<1 ? (1-t*t)**1.28 : 0;
  };
  const rim=(a:number)=>border(a)-.0011+(exposed ? templeFade(a,p.sex) : 0)+cheekAt(a)*(buzz ? .087 : p.sex ? .158 : .076);
  const lanes=Array.from({length:n+1},(_,i)=>{
    const u=i/n,angle=(u-.5)*Math.PI*2;
    const limit=rim(angle),cheek=cheekAt(angle);
    const slope=(rim(angle+.044)-rim(angle-.044))/.088;
    const width=1/Math.sqrt(1+.663*slope*slope);
    return {u,angle,limit,cheek,width};
  });
  for(let j=0;j<=rows;j++) for(let i=0;i<=n;i++) {
    const {u,angle,limit,cheek,width}=lanes[i]!;
    const pole=limit*(1-(1-j/rows)**1.34);
    const depth=(limit-pole)*.093;
    const taper=T.MathUtils.smoothstep(depth,.001,.009);
    const height=(shaved ? .00019 : buzz ? .00096 : faded ? .00054 : .00076)*(.36+.64*taper);
    surface(angle,pole,height,point);
    positions.push(point.x,point.y,point.z);
    // Signed distance between the left and right wisps, measured
    // on the sphere used to comb the part before any lift is added.
    const z=Math.sin(pole)*Math.cos(angle);
    const t=(.814-z)/1.266;
    const x=partLine(p.style,t);
    const gap=parted ? Math.sin(pole)*Math.sin(angle)-x : 1;
    const growthMask=faded ? sideGrowth(p,Math.sin(angle)*Math.sin(pole),Math.cos(pole),Math.cos(angle)*Math.sin(pole)) :
      shaved ? shadeMask : cover?.(angle,pole)??gap;
    growth.push(u,pole,depth*(1-.22*cheek)*Math.max(.631,width),growthMask);
    if(i<n && j<rows) {
      const k=(n+1)*j+i;
      indices.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2);
    }
  }
  const g=new T.BufferGeometry();
  const vertices=new Float32Array(positions);
  const locations=new T.BufferAttribute(vertices,3);
  const nape=surface.motion?.attach(vertices);
  if(nape) locations.setUsage(T.DynamicDrawUsage);
  if(nape) for(let i=0;i<locations.count;i++) nape.add(point.fromBufferAttribute(locations,i),i*3);
  g.setAttribute("position",locations);
  g.setAttribute("growth",new T.Float32BufferAttribute(growth,4));
  g.setIndex(indices);
  g.computeVertexNormals();
  const normal=g.getAttribute("normal");
  // Unite the duplicated UV seam and the zero-area wedges at the
  // pole. Independent normals here show as a light stripe on a fade.
  const v=new T.Vector3(),w=new T.Vector3();
  for(let j=1;j<=rows;j++) {
    const a=(n+1)*j,b=a+n;
    v.fromBufferAttribute(normal,a).add(w.fromBufferAttribute(normal,b)).normalize();
    normal.setXYZ(a,v.x,v.y,v.z);
    normal.setXYZ(b,v.x,v.y,v.z);
  }
  v.setScalar(0);
  for(let i=0;i<=n;i++) v.add(w.fromBufferAttribute(normal,i));
  v.normalize();
  for(let i=0;i<=n;i++) normal.setXYZ(i,v.x,v.y,v.z);
  if(buzz || thin || faded) {
    // A dense layer of clipped hairs spreads light across the small
    // scalp facets. Blend the measured normals towards the curvature
    // of the cranium while leaving the edge positions unchanged.
    for(let i=0;i<normal.count;i++) {
      w.fromBufferAttribute(locations,i).sub(scalpCenter);
      w.set(1.54*w.x,w.y,.94*w.z).normalize();
      v.fromBufferAttribute(normal,i).lerp(w,.648).normalize();
      normal.setXYZ(i,v.x,v.y,v.z);
    }
  }
  const material=new T.MeshStandardMaterial({
    roughness:.83,blending:T.CustomBlending,
    blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  });
  material.customProgramCacheKey=()=>"groom-base";
  const tone=new T.Color();
  const clipped=new T.Vector3(buzz ? .132 : .0,buzz ? .022 : parted ? .0208 : .0151,shaved ? -2 : faded ? -3 : thin ? -1 : parted ? 1 : 0);
  const paint=treatment(g);
  material.onBeforeCompile=s=>{
    paint.shader(s);
    softShadow(s);
    s.uniforms.scalpTone={value:tone};
    s.uniforms.clippedGrowth={value:clipped};
    s.vertexShader="attribute vec4 growth; varying vec4 vGrowth;\n"+s.vertexShader
      .replace("#include <begin_vertex>","vGrowth=growth;\n#include <begin_vertex>");
    s.fragmentShader=roots+s.fragmentShader
      .replace("#include <color_fragment>",shade)
      .replace("#include <opaque_fragment>","outgoingLight-=.76*totalSpecular;\n#include <opaque_fragment>");
  };
  const mesh=new T.Mesh(g,material);
  mesh.name="Hair roots";
  mesh.renderOrder=1;
  mesh.receiveShadow=true;
  return {
    mesh,dye:paint.apply,
    update() {if(nape?.apply()) locations.needsUpdate=true;},
    tint(color:number,skin:T.Color) {
      material.color.setHex(color).multiplyScalar(.58);
      tone.setRGB(.698*skin.r,.511*skin.g,.397*skin.b);
    },
    dispose() {g.dispose();material.dispose();},
  };
}
