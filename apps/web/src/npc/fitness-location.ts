import * as T from "three";
import type { Probe } from "./fitness-environment";
import { blurRadius, type Optics } from "./fitness-optics";

// Approximate capture heights and far ends of the usable floor in metres.
// Power is the level of the plate relative to unit mean probe radiance.
export const locations={
  plaza:{probe:"modern_buildings_2",height:1.59,radius:10,power:.658},
  factory:{probe:"machine_shop_02",height:1.54,radius:7,power:.71},
  hall:{probe:"events_hall_interior",height:1.52,radius:9,power:.694},
  path:{probe:"ballawley_park",height:1.53,radius:13,power:.725},
} as const satisfies Record<string,{probe:Probe;height:number;radius:number;power:number}>;
export type Place=keyof typeof locations;
export function placeFor(mode:string) {
  return Object.hasOwn(locations,mode) ? locations[mode as Place] : undefined;
}

// The same crop changes the subject and the rays used to sample the room.
// Multiple subjects keep their parallel projection and use a virtual lens
// for the surroundings only.
export function rays(camera:T.OrthographicCamera|T.PerspectiveCamera,span:number,frame:T.Vector4) {
  const m=camera.projectionMatrix.elements;
  if("isPerspectiveCamera" in camera && camera.isPerspectiveCamera) {
    frame.set(1/m[0],1/m[5],m[8]/m[0],m[9]/m[5]);
    return camera.position.length();
  }
  const distance=Math.max(1.1,1.94*span);
  frame.set(1/m[0],1/m[5],-m[12]/m[0],-m[13]/m[5]).multiplyScalar(1/distance);
  return distance;
}

async function loadPlate(name:Probe,signal:AbortSignal) {
  const res=await fetch("/npc/location-"+name+".webp",{signal});
  if(!res.ok) throw Error("Missing backdrop");
  const src=URL.createObjectURL(await res.blob());
  const picture=new Image();
  try {
    picture.src=src;
    await picture.decode();
    if(picture.naturalWidth!==4096 || picture.naturalHeight!==2048) throw Error("Unexpected backdrop size");
    const texture=new T.Texture(picture);
    texture.wrapS=T.RepeatWrapping;
    texture.needsUpdate=true;
    return texture;
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function onLocation(scene:T.Scene,redraw:()=>void,notice:HTMLElement) {
  const uniforms={
    plate:{value:null as T.Texture|null},frame:{value:new T.Vector4()},
    rotation:{value:new T.Matrix3()},offset:{value:0},floorFit:{value:new T.Vector3()},
    disc:{value:0},power:{value:1},
  };
  const material=new T.ShaderMaterial({
    depthWrite:false,depthTest:false,uniforms,
    vertexShader:`
      varying vec3 direction;
      uniform vec4 frame;
      uniform mat3 rotation;
      void main(){
        direction=rotation*vec3(position.xy*frame.xy+frame.zw,-1.);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform sampler2D plate;
      uniform vec3 floorFit;
      uniform float power,offset,disc;
      vec3 decode(vec3 color){
        return (exp2(12.*color)-1.)/64.;
      }
      void main(){
        // Reproject the floor hit from the capture height. Fade back to
        // the distant sphere at walls, keeping the horizon stationary.
        vec3 ray=normalize(direction);
        float range=floorFit.x*length(ray.xz)/max(.0001,-ray.y);
        float floorWeight=1.-smoothstep(floorFit.z*.55,floorFit.z,range);
        ray.y*=mix(1.,floorFit.y/floorFit.x,floorWeight);
        ray=normalize(ray);
        vec2 uv=vec2(atan(ray.z,ray.x)*.159154943+.5+offset,asin(clamp(ray.y,-1.,1.))*.318309886+.5);
        vec3 light;
        if(disc<.55){
          // Take derivatives before wrapping the longitude at the seam.
          vec2 dx=dFdx(uv),dy=dFdy(uv);
          dx.x-=round(dx.x);
          dy.x-=round(dy.x);
          light=decode(textureGrad(plate,uv,dx,dy).rgb);
        } else {
          vec2 shrink=vec2(1./max(.14,length(ray.xz)),1.);
          vec2 stepUV=shrink*disc/vec2(4096.,2048.);
          float lod=max(0.,log2(disc*.57));
          vec2 axis=vec2(.976,.218);
          light=vec3(0.);
          for(int i=0;i<12;i++){
            vec2 d=axis*stepUV*sqrt((float(i)+.5)/12.);
            light+=decode(textureLod(plate,uv+d,lod).rgb);
            axis=mat2(-.737369,.67549,-.67549,-.737369)*axis;
          }
          light/=12.;
        }
        gl_FragColor=vec4(light*power,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),material);
  sky.frustumCulled=false;
  sky.visible=false;
  sky.renderOrder=-100;
  scene.add(sky);
  let pending:AbortController|undefined;
  let active:Probe|undefined;
  // Start and cancel on selection, even when two changes fall between
  // consecutive frames. A failed image must be retriable in that case.
  let place:ReturnType<typeof placeFor>;
  function select(mode:string) {
    place=placeFor(mode);
    if(place?.probe!==active) {
      active=place?.probe;
      pending?.abort();
      uniforms.plate.value?.dispose();
      uniforms.plate.value=null;
      notice.textContent="";
      delete notice.dataset.ready;
      if(active) {
        const {signal}=pending=new AbortController();
        notice.textContent="Loading backdrop…";
        loadPlate(active,signal).then(texture=>{
          if(signal.aborted) {texture.dispose();return;}
          uniforms.plate.value=texture;
          notice.textContent="";
          notice.dataset.ready=mode;
          redraw();
        }).catch(()=>{
          if(!signal.aborted) notice.textContent="Backdrop unavailable. Change the light to retry.";
        });
      }
    }
  }
  function frame(camera:T.PerspectiveCamera|T.OrthographicCamera,span:number,height:number,shot?:Optics) {
    sky.visible=!!uniforms.plate.value && !!place;
    if(!place || !sky.visible) return;
    const distance=rays(camera,span,uniforms.frame.value);
    camera.updateMatrix();
    uniforms.rotation.value.setFromMatrix4(camera.matrix);
    uniforms.offset.value=scene.environmentRotation.y/(Math.PI*2);
    uniforms.power.value=place.power;
    const above=height-distance*Math.sin(camera.rotation.x);
    uniforms.floorFit.value.set(T.MathUtils.clamp(above,.58,3),place.height,place.radius);
    // The angular extent in the source only depends on optical framing.
    // A digital crop enlarges the same blur along with the subject.
    uniforms.disc.value=shot?.aperture ? Math.min(52,blurRadius(shot,2048/Math.PI*span/distance,1)) : 0;
  }
  return {select,frame};
}
