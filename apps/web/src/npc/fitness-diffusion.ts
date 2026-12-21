import * as T from "three";

// Portrait faces and the studio lights share this additional layer.
// Use the full scene's shadows and exclude the eyes, teeth, lashes,
// hair and accessories from both passes of the diffusion filter.
export const portraitLayer=1;
const diffuseOnly={value:0};

// Reuse the depth of the first surface seen by the key light. With
// front-face shadow casters the difference to the shaded point estimates
// the distance travelled *inside* a backlit ear, nose, or finger. The
// shadow matrix scales the depth to the light range of each framing.
// Related method https://graphics.unizar.es/papers/Real-Time-Realistic-Skin-Translucency.pdf
const transmittedLight=`
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_BASIC)
    vec3 lamp=directionalLights[0].direction;
    float reverseLight=smoothstep(-.08,.78,-dot(nonPerturbedNormal,lamp));
    vec3 sourceRay=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
    if(reverseLight>.001 && all(greaterThan(sourceRay,vec3(0.))) && all(lessThan(sourceRay,vec3(1.)))) {
      vec2 radius=.58/directionalLightShadows[0].shadowMapSize;
      vec3 transport=vec3(0.);
      for(int i=0;i<4;i++) {
        vec2 uv=sourceRay.xy+radius*vec2(i<2?-1.:1.,i%2==0?-1.:1.);
        float occluder=texture2D(directionalShadowMap[0],uv).r;
        float travel=(sourceRay.z-occluder)*lightRange;
        // Reject unoccupied texels and attenuate across detached blockers.
        transport+=smoothstep(.00018,.00136,travel)*exp(-max(0.,travel)*vec3(167.,411.,677.));
      }
      float tint=1.-.61*tissueTone.x;
      vec3 scattered=transport*directionalLights[0].color*sqrt(max(vec3(.0),diffuseColor.rgb));
      scattered*=reverseLight*vec3(.115,.069,.048)*tint;
      totalDiffuse+=scattered;
      outgoingLight+=scattered;
    }
  #endif
  // The fill behind the head has no depth map. Confine that estimate
  // to the thin helix and lobe, where both surfaces turn towards light.
  #if NUM_DIR_LIGHTS > 1
    vec3 sidePoint=vec3(abs(browPoint.x),browPoint.yz);
    float ear=smoothstep(.064,.078,sidePoint.x)*smoothstep(1.568,1.61,sidePoint.y)
      *(1.-smoothstep(1.676,1.707,sidePoint.y))*(1.-smoothstep(.069,.09,sidePoint.z));
    float rear=smoothstep(.09,.86,-dot(nonPerturbedNormal,directionalLights[1].direction));
    vec3 shine=ear*rear*directionalLights[1].color*vec3(.093,.024,.012)*diffuseColor.rgb;
    outgoingLight+=shine;
    totalDiffuse+=shine;
  #endif
`;

export function skinLight(shader:T.WebGLProgramParametersWithUniforms) {
  shader.vertexShader="varying float lightRange;\n"+shader.vertexShader.replace(
    "#include <shadowmap_vertex>",`#include <shadowmap_vertex>
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      mat4 projector=directionalShadowMatrix[0];
      lightRange=1./length(vec3(projector[0].z,projector[1].z,projector[2].z));
    #else
      lightRange=0.;
    #endif`);
  shader.uniforms.portraitDiffuse=diffuseOnly;
  shader.fragmentShader="varying float lightRange; uniform float portraitDiffuse;\n"+shader.fragmentShader.replace(
    "#include <opaque_fragment>",transmittedLight+`#include <opaque_fragment>
     if(portraitDiffuse>.5) gl_FragColor=vec4(totalDiffuse,vViewPosition.z);`);
}

// Adapt the separable screen-space method of Jimenez et al.
// https://graphics.unizar.es/papers/Separable-Subsurface-Scattering.pdf
// The RGB weights and offsets in metres are artistic settings. Write
// each tap as a difference from the centre. A constant field stays
// constant, including at a silhouette or rejected depth sample.
const profile=[
  [.00032,.125,.153,.139],
  [.00081,.119,.087,.052],
  [.00149,.088,.043,.018],
  [.00255,.058,.012,.005],
  [.00417,.024,.004,.001],
];
const scatter=`
  uniform float metres;
  uniform vec2 pixel;
  uniform vec4 weights[5];
  vec3 diffuseAt(sampler2D image,vec2 uv,vec2 direction,vec4 center) {
    vec3 blurred=center.rgb;
    for(int i=0;i<5;i++) {
      vec4 w=weights[i];
      vec2 delta=direction*pixel*(w.x/metres);
      vec4 a=texture2D(image,uv+delta);
      vec4 b=texture2D(image,uv-delta);
      float radius=.0012+w.x*2.4;
      vec2 depth=abs(vec2(a.a,b.a)-center.a);
      vec2 match=1.-smoothstep(vec2(.18*radius),vec2(radius),depth);
      vec2 contrast=abs(vec2(a.g,b.g)-center.g)/(vec2(a.g,b.g)+center.g+.025);
      match*=1.-.93*smoothstep(vec2(.046),vec2(.198),contrast);
      blurred+=w.yzw*(match.x*(a.rgb-center.rgb)+match.y*(b.rgb-center.rgb));
    }
    return blurred;
  }
`;
export const skinResolve=scatter+`
  uniform sampler2D faceLight,softLight;
  // Return only the change to diffuse radiance. The specular response
  // and the color of anything in front of the face stay untouched.
  vec3 transmitted(vec2 uv,float depth,vec3 lit) {
    vec4 face=texture2D(faceLight,uv);
    float visible=1.-smoothstep(.00044,.00125,abs(depth-face.a));
    if(visible<.001) return vec3(0.);
    vec3 result=diffuseAt(softLight,uv,vec2(0.,1.),texture2D(softLight,uv));
    // Preserve coverage of wisps and lashes that blend over skin but
    // share its resolved depth. Their contribution is not diffused.
    float uncovered=smoothstep(.47,.98,(lit.g+.002)/(face.g+.002));
    vec3 limit=.003+.17*face.rgb;
    return clamp(result-face.rgb,-limit,limit)*visible*.73*uncovered;
  }
`;

export function skinPass(renderer:T.WebGLRenderer,screen:T.Camera,vertexShader:string,
    uniforms:{metres:{value:number};pixel:{value:T.Vector2}}) {
  const layer=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType});
  const first=layer(),second=layer();
  second.depthBuffer=false;
  const values={
    faceLight:{value:first.texture},softLight:{value:second.texture},
    weights:{value:profile.flat()},
  };
  const material=new T.ShaderMaterial({
    uniforms:{...uniforms,faceLight:values.faceLight,weights:values.weights},
    vertexShader,depthTest:false,depthWrite:false,
    fragmentShader:scatter+`
      varying vec2 coord;
      uniform sampler2D faceLight;
      void main() {
        vec4 center=texture2D(faceLight,coord);
        vec3 soft=center.a>0. ? diffuseAt(faceLight,coord,vec2(1.,0.),center) : vec3(0.);
        gl_FragColor=vec4(soft,center.a);
      }`,
  });
  const strip=new T.Mesh(new T.PlaneGeometry(2,2),material);
  strip.frustumCulled=false;
  return {
    values,
    draw(scene:T.Scene,camera:T.Camera,size:T.Vector2) {
      first.setSize(size.x,size.y);
      second.setSize(size.x,size.y);
      const mask=camera.layers.mask,auto=renderer.shadowMap.autoUpdate;
      try {
        renderer.shadowMap.autoUpdate=false;
        camera.layers.set(portraitLayer);
        diffuseOnly.value=1;
        renderer.setRenderTarget(first);
        renderer.render(scene,camera);
        renderer.setRenderTarget(second);
        renderer.render(strip,screen);
      } finally {
        diffuseOnly.value=0;
        camera.layers.mask=mask;
        renderer.shadowMap.autoUpdate=auto;
      }
    },
  };
}
