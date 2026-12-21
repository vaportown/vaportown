import * as T from "three";
import { blurRadius, type Optics } from "./fitness-optics";

// Resolve diffusion and ambient occlusion before this pass, then gather
// linear samples from the lens disc. Keep the focal plane sharp when a
// background sample has a much larger blur radius. The transparent studio
// backdrop has no surface, so it cannot tint the silhouette.
export function focusPass(vertexShader:string,depth:T.DepthTexture,screen:T.Camera) {
  const source=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const uniforms={
    image:{value:source.texture},depths:{value:depth},pixel:{value:new T.Vector2()},
    limits:{value:new T.Vector2()},infinityRadius:{value:0},focalDepth:{value:1},
  };
  const material=new T.ShaderMaterial({
    depthWrite:false,depthTest:false,uniforms,vertexShader,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D image,depths;
      uniform vec2 limits,pixel;
      uniform float infinityRadius,focalDepth;
      float radius(float d) {
        float inverseDepth=mix(1./limits.x,1./limits.y,d);
        return clamp(infinityRadius*(1.-focalDepth*inverseDepth),-19.,19.);
      }
      void main() {
        float center=texture2D(depths,coord).r;
        vec4 c=texture2D(image,coord);
        float coc=radius(center);
        float extent=abs(coc);
        if(extent>.47 && center<.99999 && c.a>.01) {
          vec2 axis=vec2(.97,.243);
          vec4 sum=c;
          float weights=1.;
          for(int i=0;i<36;i++) {
            float r=extent*sqrt((float(i)+.5)/36.);
            vec2 uv=coord+pixel*axis*r;
            float d=texture2D(depths,uv).r;
            float disc=radius(d);
            float valid=1.-step(.99999,d);
            // A nearer sample must reach this pixel with its own disc.
            // Don't pull the background through the edge of a cheek.
            float overlap=mix(abs(disc),extent,smoothstep(-.93,.08,disc-coc));
            float occlusion=1.-smoothstep(1.,3.8,disc-coc);
            float weight=valid*occlusion*(1.-smoothstep(overlap-.66,overlap+.66,r));
            sum+=weight*texture2D(image,uv);
            weights+=weight;
            axis=mat2(-.737369,.67549,-.67549,-.737369)*axis;
          }
          vec4 blend=sum/weights;
          c.rgb=mix(c.rgb,blend.rgb*(c.a/max(blend.a,.0001)),smoothstep(.47,1.3,extent));
        }
        gl_FragColor=vec4(c.rgb/max(.0001,c.a),c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb*=gl_FragColor.a;
      }`,
  });
  const lens=new T.Mesh(new T.PlaneGeometry(2,2),material);
  lens.frustumCulled=false;
  return function draw(renderer:T.WebGLRenderer,quad:T.Mesh,size:T.Vector2,camera:T.PerspectiveCamera,shot:Optics) {
    const zoom=camera.view?.enabled ? camera.view.fullHeight/camera.view.height : 1;
    uniforms.focalDepth.value=shot.focus;
    uniforms.infinityRadius.value=blurRadius(shot,size.y,zoom);
    uniforms.limits.value.set(camera.near,camera.far);
    uniforms.pixel.value.set(1/size.x,1/size.y);
    source.setSize(size.x,size.y);
    renderer.setRenderTarget(source);
    try {renderer.render(quad,screen);} finally {renderer.setRenderTarget(null);}
    renderer.render(lens,screen);
  };
}
