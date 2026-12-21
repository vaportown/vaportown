import type { Optics } from "./fitness-optics";
import { focusPass } from "./fitness-depth";
import { skinPass, skinResolve } from "./fitness-diffusion";
import * as T from "three";

// Orthographic scene units are metres. Compare the horizons on opposite
// sides of a pixel so a sloped plane does not shadow itself. Sampling the
// actual depth attachment keeps the silhouette, cutouts and pose in sync.
export function studioLight(renderer:T.WebGLRenderer) {
  const extent=new T.Vector2();
  const size=new T.Vector2();
  // Resolve program inputs before drawing the first mesh. Otherwise
  // WebGL can wait for the previous mesh's uploads and draw to finish
  // each time Three asks for a new program's uniforms. Keep shader error
  // reporting enabled. Compile against the target of the color pass.
  const draw=(scene:T.Scene,camera:T.Camera,batch?:T.Object3D)=>{
    if(batch) {
      renderer.compile(batch,camera,scene);
      for(const program of renderer.info.programs??[]) program.getUniforms();
    }
    renderer.render(scene,camera);
  };
  // Keep the direct renderer available for machines without float color.
  if(!renderer.extensions.has("EXT_color_buffer_float"))
    return (scene:T.Scene,camera:T.Camera,_use?:boolean,_shot?:Optics,batch?:T.Object3D)=>draw(scene,camera,batch);
  const gl=renderer.getContext() as WebGL2RenderingContext;
  const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES) as Int32Array;
  const target=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),
    samples:Math.min(4,samples[0]??0),
  });
  const uniforms={
    colorMap:{value:target.texture},depthMap:{value:target.depthTexture},
    pixel:{value:extent},metres:{value:1},perspectiveNear:{value:0},depthRange:{value:1},radius:{value:.07},
  };
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 coord;
      void main() { coord=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:skinResolve+`varying vec2 coord;
      uniform sampler2D colorMap,depthMap;
      uniform float depthRange,radius,perspectiveNear;
      float linearDepth(float d) {
        if(perspectiveNear==0.) return d*depthRange;
        return perspectiveNear*(perspectiveNear+depthRange)/(perspectiveNear+depthRange*(1.-d));
      }
      float horizon(vec2 dir,float center) {
        float angle=-1.;
        for(int ring=1;ring<=4;ring++) {
          float t=float(ring)*.25;
          float stepPx=max(1.,t*t*radius/metres);
          vec2 offset=round(dir*stepPx);
          float distanceM=length(offset)*metres;
          float dz=center-linearDepth(texture2D(depthMap,coord+offset*pixel).x);
          float slope=dz*inversesqrt(max(1.e-12,dz*dz+distanceM*distanceM));
          float nearField=1.-smoothstep(.22*radius,1.4*radius,abs(dz));
          angle=max(angle,mix(-1.,slope,nearField));
        }
        return angle;
      }
      void main() {
        vec4 sampleColor=texture2D(colorMap,coord);
        float center=texture2D(depthMap,coord).x;
        float shade=0.;
        if(center<.99999 && sampleColor.a>.5) {
          center=linearDepth(center);
          vec2 dir=vec2(1.,0.);
          for(int i=0;i<6;i++) {
            float arc=horizon(dir,center)+horizon(-dir,center);
            shade+=max(0.,arc-.155);
            dir=mat2(.8660254,.5,-.5,.8660254)*dir;
          }
        }
        // Unpremultiply for tone mapping and restore canvas coverage.
        vec3 lit=sampleColor.rgb/max(.0001,sampleColor.a);
        if(perspectiveNear>0. && sampleColor.a>.995)
          lit=max(vec3(0.),lit+transmitted(coord,center,lit));
        gl_FragColor=vec4(lit*exp(-shade*vec3(.072,.088,.11)),sampleColor.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb*=gl_FragColor.a;
      }`,
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  const screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const bokeh=focusPass(material.vertexShader,target.depthTexture!,screen);
  const skin=skinPass(renderer,screen,material.vertexShader,uniforms);
  Object.assign(material.uniforms,skin.values);
  return (scene:T.Scene,camera:T.OrthographicCamera|T.PerspectiveCamera,enabled=true,shot?:Optics,batch?:T.Object3D)=>{
    if(!enabled) {draw(scene,camera,batch);return;}
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x,size.y);
    extent.set(1/size.x,1/size.y);
    const perspective=camera instanceof T.PerspectiveCamera;
    const base=perspective ? 2*camera.position.length()*Math.tan(T.MathUtils.degToRad(camera.fov*.5)) : camera.top-camera.bottom;
    const span=camera.view?.enabled ? base*camera.view.height/camera.view.fullHeight : base;
    uniforms.perspectiveNear.value=perspective ? camera.near : 0;
    uniforms.metres.value=span/size.y;
    uniforms.radius.value=Math.min(.083,span*.09);
    uniforms.depthRange.value=camera.far-camera.near;
    renderer.setRenderTarget(target);
    try {
      draw(scene,camera,batch);
      if(perspective) skin.draw(scene,camera,size);
    } finally {renderer.setRenderTarget(null);}
    if(perspective && shot?.aperture) bokeh(renderer,quad,size,camera,shot);
    else renderer.render(quad,screen);
  };
}

// Keep reflections fixed in studio space as the athlete turns. One filtered
// light field serves the cornea, tinted lenses, skin and all fabric finishes.
export function softboxes(renderer:T.WebGLRenderer,scene:T.Scene) {
  if(!renderer.extensions.has("EXT_color_buffer_float")) return;
  const studio=new T.Scene();
  studio.background=new T.Color(.025,.029,.035);
  const panel=new T.PlaneGeometry();
  const lamps:T.MeshBasicMaterial[]=[];
  function lamp(x:number,y:number,z:number,width:number,height:number,tint:number,power:number) {
    const light=new T.MeshBasicMaterial({color:tint,side:T.DoubleSide});
    light.color.multiplyScalar(power);
    lamps.push(light);
    const box=new T.Mesh(panel,light);
    box.position.set(x,y,z);
    box.scale.set(width,height,1);
    box.lookAt(0,0,0);
    studio.add(box);
  }
  lamp(-2.3,2.4,3,2.1,2.6,0xfff5eb,7.6);
  lamp(2.5,.8,2.1,.72,3.3,0xdfebff,3.4);
  lamp(1.8,1.7,-2,1.3,2.2,0xffe4c6,8.5);
  lamp(-1,4,-.6,3.6,.55,0xffffff,4.1);
  const generator=new T.PMREMGenerator(renderer);
  const probe=generator.fromScene(studio,.014,.1,10,{size:128});
  scene.environment=probe.texture;
  scene.environmentIntensity=.62;
  generator.dispose();
  panel.dispose();
  for(const light of lamps) light.dispose();
}

// Derivative-based UV tangents can have unequal lengths or collapse
// at a seam. Directional GGX needs orthogonal unit axes around the final
// shaded normal, including the small folds and the normal map.
export const fiberFrame=`
  #ifdef USE_ANISOTROPY
    vec3 axis=material.anisotropyT;
    axis-=normal*dot(normal,axis);
    if(dot(axis,axis)<1.e-7) {
      axis=cross(material.anisotropyB,normal);
      if(dot(axis,axis)<1.e-7)
        axis=cross(abs(normal.z)<.8 ? vec3(0.,0.,1.) : vec3(1.,0.,0.),normal);
    }
    material.anisotropyT=normalize(axis);
    material.anisotropyB=cross(normal,material.anisotropyT);
  #endif
`;

// Percentage-closer soft shadows (Fernando, 2005) for a directional
// softbox. With an orthographic light the width of the penumbra in UV
// space is proportional to the distance between blocker and receiver.
// WebGLRenderer exposes unfiltered depth in the red channel for a
// basic shadow map. Perform the blocker search before depth comparison.
const areaVisibility=`
float areaShadow(sampler2D depths, vec2 size, float intensity, float bias, float width, vec4 coord) {
  vec3 p=coord.xyz/coord.w;
  vec3 px=dFdx(p),py=dFdy(p);
  if(any(lessThan(p,vec3(0.))) || any(greaterThan(p,vec3(1.)))) return 1.;
  p.z+=bias;
  float texel=1./size.x;
  // Slope of receiver depth in light coordinates. Subtract the
  // receiver plane so a tangent to the rib cage cannot become its own
  // blocker as soon as a filter sample passes over the waistband.
  vec3 plane=cross(px,py);
  vec2 gradient=-(width*sign(plane.z))*plane.xy/max(abs(plane.z),1.e-12);
  gradient/=max(1.,length(gradient)/.81);
  float open=0.,weight=0.,gap=0.;
  mat2 spin=mat2(-.737369,.675490,-.675490,-.737369);
  float angle=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  // Jitter the blocker search over a fraction of a ring. Rotate the
  // visibility taps through a full turn to break up long edges.
  vec2 jitter=vec2(cos(angle),sin(angle));
  vec2 direction=vec2(.65,-.76);
  for(int i=0;i<12;i++) {
    float t=float(i)/12.;
    float radius=t*(.003+t*.038);
    vec2 offset=(direction+.23*jitter)*radius;
    float separation=(p.z-texture2D(depths,p.xy+offset).r)*width;
    float contact=separation+dot(gradient,offset);
    float w=smoothstep(0.,texel,contact)*smoothstep(.21*radius,1.46*radius+texel,separation);
    gap+=w*max(0.,separation);
    weight+=w;
    direction=spin*direction;
  }
  if(weight<.001) return 1.;
  float radius=clamp(gap/weight,1.3*texel,.035);
  direction=jitter;
  for(int j=0;j<24;j++) {
    float r=radius*sqrt((float(j)+.5)/24.);
    vec2 offset=direction*r;
    float z=texture2D(depths,p.xy+offset).r;
    float sep=(p.z-z)*width;
    float planeGap=sep+dot(gradient,offset);
    open+=1.-smoothstep(0.,1.27*texel,min(planeGap,sep+.15*r));
    direction=spin*direction;
  }
  return mix(1.,open/24.,intensity*smoothstep(.0,.85,weight));
}
`;
export function softShadow(shader:T.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader=shader.fragmentShader.replace("#include <shadowmap_pars_fragment>",`#include <shadowmap_pars_fragment>
#ifdef USE_SHADOWMAP
${areaVisibility}
#define getShadow areaShadow
#endif`);
}
