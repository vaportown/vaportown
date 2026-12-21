import { Color, Vector3, type MeshPhysicalMaterial, type WebGLProgramParametersWithUniforms } from "three";
import { clothPrint } from "./fitness-cloth-print";
import { clothGrain } from "./fitness-fabric-grain";
import { fabrics, getFabricIndex, type FabricLayer } from "./fitness-fabric-presets";
import type { Profile } from "./roster";

// Normal-incidence coverage on the outer sheet. All translucent cuts
// retain their opaque lining. Grazing views intercept more yarn.
export function clothCoverage(id:number) {
  switch(id) {
    case 2:return .765;
    case 3:return .39;
    case 18:return .386;
    case 20:return .547;
    case 21:return .713;
    case 29:return .61;
    case 32:return .648;
    case 35:return .804;
    default:return 1;
  }
}

export function fabricSurface(m:MeshPhysicalMaterial,id:number,color:Color,coverage:number,weight=1) {
  const f=fabrics[id]!;
  const transparent=coverage<1;
  if(m.transparent!==transparent) {
    m.transparent=transparent;
    m.depthWrite=!transparent;
    m.needsUpdate=true;
  }
  m.roughness=Math.min(1,f.roughness*1.08);
  m.sheen=f.sheen;
  m.sheenRoughness=f.sheenRoughness;
  m.sheenColor.setHex(0xfff4e9).lerp(color,.35*weight+.53*weight*weight);
  m.anisotropy=f.anisotropy;
  m.anisotropyRotation=f.rotation;
  m.normalScale.setScalar(f.normal);
  m.metalness=id===35 ? .87 : id===26 ? .62 : id===24 ? .123 : 0;
}

// UVs supplied by the tailor are in metres in the cut's local frame.
// Share the same grain library as the torso, cuffs and trouser panels.
export function paintTextile(material:MeshPhysicalMaterial,layer:FabricLayer) {
  const grain=clothGrain(),paint=clothPrint(layer);
  const cloth={value:new Vector3(0,0,1)};
  const tint=new Color();
  return {
    shader(shader:WebGLProgramParametersWithUniforms,coord:string) {
      grain.shader(shader);
      shader.uniforms.sheetOptics=cloth;
      shader.fragmentShader="uniform vec3 sheetOptics;\n"+shader.fragmentShader.replace(
        "#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        vec2 sheetUV=${coord};
        float sheetCos=abs(dot(normalize(vViewPosition),normalize(vNormal)));
        vec3 sheetGrain=clothSurface(sheetUV,sheetOptics.x,sheetCos);
        diffuseColor.rgb*=sheetGrain.x;
        diffuseColor.a*=sheetAlpha(sheetUV,sheetOptics.x,sheetOptics.z,sheetCos);
        roughnessFactor=clamp(roughnessFactor+sheetGrain.z,.092,1.);
        `);
      paint.shader(shader,"sheetUV","1.-clamp(bandTrim.z,0.,1.)");
    },
    set(p:Profile,color:Color) {
      const id=getFabricIndex(p,layer),coverage=clothCoverage(id);
      paint.set(p);
      tint.copy(color);
      material.color.copy(tint);
      grain.set(id);
      cloth.value.set(id,fabrics[id]!.base,coverage);
      fabricSurface(material,id,tint,coverage);
    },
  };
}
