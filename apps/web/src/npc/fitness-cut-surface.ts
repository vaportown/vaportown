import {
  type WebGLProgramParametersWithUniforms, type BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute,
  MeshDepthMaterial, MeshPhysicalMaterial, RGBADepthPacking, SkinnedMesh, Uint16BufferAttribute,
} from "three";
import { type bindContours, contourShader, segmentField } from "./fitness-layers";
import { paintTextile } from "./fitness-cloth-design";
import { type FabricLayer } from "./fitness-fabric-presets";
import { pin, type CutChart } from "./fitness-cut-chart";

type Field=ReturnType<typeof bindContours>;
export function gradeLayer(g:BufferGeometry,chart:CutChart,skin:SkinnedMesh,thickness:number) {
  const map=g.getAttribute("chart"),border=g.getAttribute("border");
  const n=map.count,a=pin();
  const pos=new Float32BufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage);
  const relief=new Float32BufferAttribute(new Float32Array(n*3),3);
  const ids=new Uint16BufferAttribute(new Uint16Array(n*4),4);
  const mass=new Float32BufferAttribute(new Float32Array(n*4),4);
  const axis=new Float32Array(3*n);
  for(let i=0;i<n;i++) {
    const h=map.getY(i),angle=map.getX(i);
    chart.anchor(angle,h,a,true);
    const rim=border.getY(i);
    const edge=.00084*Math.exp(-((rim-.003)**2)/.000008);
    // Keep the yoke on the shoulder. Ease builds below the shoulder
    // seam, instead of suspending the neckline by the same gap as the
    // looser chest, waist and skirt.
    const cut=map.getZ(i);
    const loaded=Math.min(.012,Math.max(0,cut-.002));
    const drop=Math.max(0,Math.min(1,(h-1.328)/.113));
    const pressure=.953*drop*drop*(3-2*drop);
    a.point.addScaledVector(a.axis,cut-loaded*pressure+edge+thickness*.5);
    pos.setXYZ(i,a.point.x,a.point.y,a.point.z);
    relief.setXYZ(i,a.relief.x,a.relief.y,a.relief.z);
    a.axis.toArray(axis,3*i);
    for(let j=0;j<4;j++) {
      ids.setComponent(i,j,a.bones[j]!);
      mass.setComponent(i,j,a.weights[j]!);
    }
  }
  g.setAttribute("position",pos);
  g.setAttribute("uv",g.getAttribute("cutUV"));
  g.setAttribute("cutPosition",pos.clone());
  g.setAttribute("proximity",relief);
  g.setAttribute("skinIndex",ids).setAttribute("skinWeight",mass);
  segmentField(g,skin.skeleton,false);
  g.computeVertexNormals();
  return axis;
}

export function cutSurface(skin:SkinnedMesh,field:Field,layer:FabricLayer,
    finish?:(shader:WebGLProgramParametersWithUniforms)=>void) {
  const material=new MeshPhysicalMaterial({side:DoubleSide,roughness:.91,metalness:0});
  const paint=paintTextile(material,layer);
  const wrapped={value:0},free={value:1};
  material.customProgramCacheKey=()=>"garment-layer-"+layer+(finish ? "-trim" : "");
  material.onBeforeCompile=shader=>{
    shader.vertexShader="attribute vec3 cutPosition;\n"+shader.vertexShader;
    contourShader(shader,field,wrapped,free);
    shader.vertexShader="attribute vec2 cutUV;attribute vec4 border;varying vec2 seamUV;varying vec3 bandTrim;\n"+
      shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nseamUV=cutUV;bandTrim=border.xyz;");
    shader.fragmentShader="varying vec2 seamUV;varying vec3 bandTrim;\n"+shader.fragmentShader;
    paint.shader(shader,"seamUV");
    shader.fragmentShader=shader.fragmentShader.replace("#include <metalnessmap_fragment>",`
      #include <metalnessmap_fragment>
      float rim=bandTrim.y;
      float aa=clamp(.51*fwidth(rim),.00007,.004);
      float binding=1.-smoothstep(.005-aa,.006+aa,rim);
      float piping=1.-smoothstep(.00025,.00076+aa,abs(rim-.0024));
      float stitch=1.-smoothstep(.00006,.00032+aa,abs(rim-.00416));
      float run=(seamUV.x+seamUV.y)*281.;
      stitch*=.5+.44*cos(6.283185*run)/(1.+fwidth(run));
      float tint=bandTrim.x*mix(1.,.734,binding);
      diffuseColor.rgb*=tint*(gl_FrontFacing ? 1. : .61);
      diffuseColor.rgb+=vec3(.113,.105,.09)*(stitch+.61*piping);
      float closure=clamp(bandTrim.z,0.,1.);
      vec3 alloy=mix(vec3(.396,.322,.209),vec3(.593,.53,.407),piping);
      diffuseColor.rgb=mix(diffuseColor.rgb,alloy*bandTrim.x,closure);
      roughnessFactor=mix(roughnessFactor,.307,closure);
      metalnessFactor=mix(metalnessFactor,.923,closure);
      diffuseColor.a=mix(diffuseColor.a,1.,closure);
    `);
    finish?.(shader);
  };
  const depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking});
  depth.customProgramCacheKey=()=>"garment-layer-depth";
  depth.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace("#ifdef USE_DISPLACEMENTMAP",
      "#if defined(USE_DISPLACEMENTMAP) || defined(USE_SKINNING)");
    shader.vertexShader="attribute vec3 cutPosition;\n"+shader.vertexShader;
    contourShader(shader,field,wrapped,free);
  };
  return {
    set:paint.set,
    panel(g:BufferGeometry) {
      const mesh=new SkinnedMesh(g,material);
      mesh.customDepthMaterial=depth;
      mesh.bind(skin.skeleton,skin.bindMatrix);
      mesh.name=layer==="outer" ? "Outer garment" : "Cut details";
      mesh.renderOrder=layer==="outer" ? 5 : 4;
      mesh.frustumCulled=false;
      mesh.castShadow=mesh.receiveShadow=true;
      skin.parent!.add(mesh);
      return mesh;
    },
    dispose(){material.dispose();depth.dispose();},
  };
}
