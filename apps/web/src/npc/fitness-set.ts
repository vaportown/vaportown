import { locations } from "./fitness-location";
import type { lightFields } from "./fitness-environment";
import { portraitLayer } from "./fitness-diffusion";
import { softboxes, softShadow } from "./fitness-light";
import * as T from "three";

// The same photometric ratios drive the head and the full figure. Keep
// the key a fixed distance from the centre of the shadow frustum while
// orbiting the virtual softboxes. The values are artistic presets.
const lights={
  studio:{angle:0,elevation:30,key:0xfff1df,power:4.09,edge:0xffe6cc,rim:3.56,
    sky:0xfffaff,ground:0xd2e0da,fill:.315,environment:.239,softness:.23,probe:"studio_small_08",longitude:.65},
  softbox:{angle:.097,elevation:28,key:0xfff6ed,power:3.27,edge:0xfff8f1,rim:1.56,
    sky:0xf8f9ff,ground:0xeadcd0,fill:.226,environment:.158,softness:.37,probe:"studio_small_08",longitude:.65},
  window:{angle:1.64,elevation:22,key:0xe7f0ff,power:4.51,edge:0xffede2,rim:2.54,
    sky:0xe3efff,ground:0xffead5,fill:.52,environment:.30,softness:.33,probe:"artist_workshop",longitude:.542},
  work:{angle:.33,elevation:63,key:0xf5fbff,power:3.42,edge:0xd3f6ff,rim:2.47,
    sky:0xe6f2ff,ground:0xdfebf0,fill:.79,environment:.342,softness:.39,probe:"studio_country_hall",longitude:.729},
  sun:{angle:-.47,elevation:18,key:0xffc793,power:6.85,edge:0xffd4ad,rim:4.1,
    sky:0xb5d2ff,ground:0xfdd4ab,fill:.96,environment:.287,softness:.064,probe:"studio_country_hall",longitude:.26},
  stage:{angle:-.32,elevation:19,key:0xffeadd,power:4.46,edge:0xafd6ff,rim:6.86,
    sky:0xb7d5ff,ground:0xfcd7c4,fill:.19,environment:.193,softness:.146,probe:"ferndale_studio_08",longitude:.148},
  factory:{angle:1.79,elevation:30,key:0xfff6ea,power:3.48,edge:0xebf5ff,rim:1.88,
    sky:0xf0f6ff,ground:0xe8ded2,fill:.56,environment:.31,softness:.236,probe:locations.factory.probe,longitude:.628},
  hall:{angle:-.506,elevation:15,key:0xf0f6ff,power:3.21,edge:0xffead5,rim:2.18,
    sky:0xe6f2ff,ground:0xf4cda7,fill:.383,environment:.365,softness:.28,probe:locations.hall.probe,longitude:.65},
  plaza:{angle:1.036,elevation:28,key:0xfff0da,power:6.05,edge:0xe2edff,rim:1.52,
    sky:0xc0dbff,ground:0xd1c2bf,fill:.91,environment:.371,softness:.037,probe:locations.plaza.probe,longitude:.605},
  path:{angle:.552,elevation:22,key:0xffe7c7,power:5.28,edge:0xe1eeff,rim:1.37,
    sky:0xc5ddff,ground:0xd4d5ac,fill:.98,environment:.29,softness:.086,probe:locations.path.probe,longitude:.595},
} as const;
export type Lighting=keyof typeof lights;

export function studioSet(renderer:T.WebGLRenderer,scene:T.Scene,lighting?:ReturnType<typeof lightFields>) {
  const environment=renderer.extensions.has("EXT_color_buffer_float") ? lighting : undefined;
  if(!environment) softboxes(renderer,scene);
  const key=new T.DirectionalLight(),rim=new T.DirectionalLight(),fill=new T.HemisphereLight();
  for(const lamp of [key,rim,fill]) lamp.layers.enable(portraitLayer);
  scene.add(key,rim,fill);
  renderer.shadowMap.enabled=true;
  // The area filter reads raw blocker depths before comparison.
  renderer.shadowMap.type=T.BasicShadowMap;
  key.shadow.mapSize.setScalar(1536);
  key.shadow.bias=-.00009;

  // The deck only receives shadows. Keep the backdrop transparent and
  // fade long shadows before they reach the shadow camera's far plane.
  const receiver=new T.ShadowMaterial({color:0x181921,opacity:.31,depthWrite:false});
  receiver.onBeforeCompile=shader=>{
    softShadow(shader);
    shader.vertexShader="varying vec2 floorXY;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\nfloorXY=position.xy;");
    shader.fragmentShader="varying vec2 floorXY;\n"+shader.fragmentShader.replace(
      "#include <tonemapping_fragment>",
      "gl_FragColor.a*=1.-smoothstep(.32,1.82,length(floorXY));\n#include <tonemapping_fragment>");
  };
  const floor=new T.Mesh(new T.PlaneGeometry(4,4),receiver);
  floor.rotation.x=-Math.PI/2;
  floor.receiveShadow=true;
  floor.renderOrder=-3;
  scene.add(floor);
  const axis=new T.Vector3(0,1,0);
  const radians=T.MathUtils.degToRad;
  return (mode:Lighting,view:string,single:boolean,level:number|undefined,resolution=1536)=>{
    const portrait=view.startsWith("face");
    const preset=lights[mode]??lights.studio;
    const azimuth=preset.angle-(portrait && !Object.hasOwn(locations,mode) ? .742 : .689);
    const elevation=radians(preset.elevation-(portrait ? 3 : 0));
    key.position.setFromSphericalCoords(4.44,Math.PI/2-elevation,azimuth);
    key.color.setHex(preset.key);
    key.intensity=preset.power*(portrait ? .935 : .97);
    rim.position.set(1,2,-2).applyAxisAngle(axis,preset.angle);
    rim.color.setHex(preset.edge);
    rim.intensity=preset.rim*(portrait ? 1.18 : 1);
    fill.color.setHex(preset.sky);
    fill.groundColor.setHex(preset.ground);
    fill.intensity=preset.fill*(portrait ? .855 : 1)+(environment || scene.environment ? 0 : 1.82*preset.environment);
    if(environment || Object.hasOwn(locations,mode)) {
      // The equirectangular +Z direction sits at u=.75. Aim a window
      // or softbox in the capture along the shadow-casting key light.
      if(environment) scene.environment=environment(preset.probe);
      scene.environmentRotation.y=azimuth+2*Math.PI*(preset.longitude-.75);
    } else scene.environmentRotation.y=preset.angle;
    scene.environmentIntensity=preset.environment*(environment ? 1 : 1.64);

    floor.visible=single && level!==undefined;
    floor.position.y=(level??0)-.002;
    receiver.opacity=mode==="plaza" || mode==="path" ? .74 : mode==="hall" || mode==="factory" ? .52 :
      mode==="sun" ? .42 : mode==="work" ? .21 : .3;
    const light=key.shadow.camera;
    const extent=portrait ? (single ? .25 : .54) : view==="feet" ? .94 : view==="detail" ? .92 : 1.63;
    light.left=light.bottom=-extent;
    light.right=light.top=extent;
    light.near=portrait ? 3 : 2.1;
    light.far=portrait ? 6 : 7.7;
    light.updateProjectionMatrix();
    key.shadow.radius=preset.softness*(portrait ? .71 : 1)*(light.far-light.near)/(light.right-light.left);
    key.shadow.intensity=mode==="sun" || mode==="plaza" ? .93 : portrait ? .81 : .82;
    key.shadow.normalBias=portrait ? .00085 : .0021;
    if(resolution && key.shadow.mapSize.x!==resolution) {
      key.shadow.map?.depthTexture?.dispose();
      key.shadow.map?.dispose();
      key.shadow.map=null;
      key.shadow.mapSize.setScalar(resolution);
    }
    key.castShadow=resolution>0 && (portrait || single);
  };
}
