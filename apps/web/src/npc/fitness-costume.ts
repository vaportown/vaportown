import { Color, type BufferAttribute, type Object3D, type SkinnedMesh, type WebGLProgramParametersWithUniforms } from "three";
import { type Profile } from "./roster";
import { waistHeight, costumeTint, ornamented } from "./fitness-costume-book";
import { belt } from "./fitness-costume-belt";
import { cape } from "./fitness-costume-cape";
import { overskirt, tierFinish, waistStay } from "./fitness-costume-tier";
import { cutSurface, gradeLayer } from "./fitness-cut-surface";
import { drafting } from "./fitness-cut-draft";
import { cutChart } from "./fitness-cut-chart";
import { layerMotion } from "./fitness-cut-motion";
import { hemContact, type HemSource } from "./fitness-cut-guard";
import { fabrics } from "./fitness-fabric-presets";
import { toneAt } from "./fitness-cloth-presets";
import { printAt } from "./fitness-print-book";
import { fitKey } from "./fitness-size";
import { bodyKey } from "./fitness-physique";
import { collarKey } from "./fitness-garment-key";
import { patterns } from "./fitness-patterns";
import type { bindContours } from "./fitness-layers";

export function costumePattern(p:Profile) {
  const d=drafting();
  const join=waistHeight(p,0);
  const tierEnds:number[]=[];
  const hem=Math.min(belt(d,p),overskirt(d,p,tierEnds));
  const waistCount=d.count;
  const end=Math.min(hem,cape(d,p));
  const start=p.capelet ? 1.49 : join;
  const free=!!(p.ribbon || p.peplum || p.capelet);
  return {geometry:d.build(),tierEnds,waistCount,start,end:Math.min(end,start-.014),depth:.014,free,open:false};
}

// The surface carries one attribute per trim piece, so a single
// skinned draw can shade goldwork, pale piping, stones, and the cloth
// beneath them. Only the ground cloth accepts ink or transmits light.
const edgeShader=`
  {
    float code=floor(bandTrim.z+.5);
    float border=0.;
    if(costumeEdge>=2. && code!=1. && code!=4. && code!=5. && code<6.) {
      float width=costumeEdge==2. ? .009 : costumeEdge==5. ? .022 : .0034;
      border=1.-smoothstep(width-aa,width+aa,rim);
      if(costumeEdge==4.) border+=1.-smoothstep(.001,.00165+aa,abs(rim-.0095));
      if(costumeEdge==3. || costumeEdge==5.) code=border>.5 ? 3. : code;
      if(costumeEdge==6.) border=0.;
    }
    if(code>0.) {
      vec3 colour=code==5. ? costumeCloth :
        (code==3. || code==4. || code==8.) ? costumeLining : costumeBraid;
      bool metalwork=code==1. || code==4.;
      float variation=metalwork ? 1. : sheetGrain.x;
      if(code==5.) {
        vec2 cell=floor(seamUV*2093.);
        float crease=fract(sin(dot(cell,vec2(12.731,17.311)))*435.233);
        variation*=.981+.046*crease;
      }
      diffuseColor.rgb=colour*(gl_FrontFacing ? 1. : .704)*variation*bandTrim.x;
      diffuseColor.a=1.;
      metalnessFactor=metalwork ? .874 : code==8. ? .172 : 0.;
      roughnessFactor=metalwork ? .235 : code==5. ? .373 : code==8. ? .218 : code>=6. ? .138 : .498;
      if(code==6.) {
        vec3 v=normalize(vViewPosition);
        float blaze=pow(abs(dot(v,normal)),16.);
        diffuseColor.rgb=mix(diffuseColor.rgb*1.07,costumeCloth,blaze*.51);
        totalEmissiveRadiance+=colour*.064;
      }
      if(!metalwork && code<=5.) diffuseColor.rgb+=vec3(.081,.072,.063)*stitch;
    }
    if(border>0. && costumeEdge!=3. && costumeEdge!=5.) {
      vec2 yarn=seamUV*713.;
      float glint=.923+.11*sin(yarn.y+1.467*yarn.x);
      diffuseColor.rgb=mix(diffuseColor.rgb,costumeBraid*tint*glint,min(border,1.));
      roughnessFactor=mix(roughnessFactor,.327,border);
      metalnessFactor=mix(metalnessFactor,.612,border);
      diffuseColor.a=mix(diffuseColor.a,1.,border);
    }
  }
`;

function costumeMaterial() {
  const costumeCloth={value:new Color()},costumeBraid={value:new Color()},costumeLining={value:new Color()};
  const costumeEdge={value:0};
  return {
    color:costumeCloth.value,
    shader(shader:WebGLProgramParametersWithUniforms) {
      Object.assign(shader.uniforms,{costumeCloth,costumeBraid,costumeLining,costumeEdge});
      shader.fragmentShader="uniform vec3 costumeCloth,costumeBraid,costumeLining;uniform float costumeEdge;\n"+
        shader.fragmentShader.replace("#include <lights_physical_fragment>",edgeShader+"\n#include <lights_physical_fragment>");
    },
    fit(p:Profile) {
      costumeEdge.value=p.peplum ? tierFinish(p) : 1;
      costumeBraid.value.setHex(costumeTint(p,"accent"));
      costumeLining.value.setHex(costumeTint(p,"detail"));
      const palette=p.costumePalette ? p.costumePalette-1 : p.palette;
      costumeCloth.value.setHex(toneAt({palette},"top"));
      const fabric=p.costumeFabric ? p.costumeFabric-1 : p.fabric;
      const q=printAt(p,p.costumePrint===1 ? "bottom" : p.costumePrint===2 ? "outer" : "top");
      return {...p,palette,fabric,print:p.costumePrint===3 ? 0 : q.pattern,printScale:q.scale,
        printColor:q.color,printAngle:q.angle,printRepeat:q.repeat,printFinish:q.finish,printStrength:q.weight,printSeed:q.seed};
    },
  };
}

type Motion=ReturnType<typeof layerMotion>;
type Field=ReturnType<typeof bindContours>;
export function costumes(model:Object3D,skin:SkinnedMesh,body:SkinnedMesh,field:Field) {
  const neck=collarKey(skin.geometry);
  const finish=costumeMaterial();
  let surface:ReturnType<typeof cutSurface>|undefined;
  let mesh:SkinnedMesh|undefined,move:Motion|undefined,key="",fabric=0;
  const piece=(name:string)=>{
    const m=model.getObjectByName(name) as SkinnedMesh|undefined;
    return m?.isSkinnedMesh && m.visible ? m : undefined;
  };
  function clear() {
    mesh?.removeFromParent();
    mesh?.geometry.dispose();
    surface?.dispose();
    surface=mesh=move=undefined;
    key="";
  }
  const pose={roll:field.roll.value,world:skin.matrixWorld,hinge:field.hinge};
  return {
    pose,
    get mesh(){return mesh;},
    apply(p:Profile,relaxed?:BufferAttribute) {
      if(p.surface || !ornamented(p)) {
        if(mesh) clear();
        return;
      }
      const shirt=piece("Upper garment"),lower=piece("Lower garment");
      const below=piece("Outer garment")??piece("Cut details");
      const style=finish.fit(p);
      surface??=cutSurface(skin,field,"top",finish.shader);
      surface.set(style,finish.color);
      fabric=style.fabric;
      const cut=[bodyKey(p),fitKey(p),neck(),p.top,p.bottom,p.ease,p.support,p.sleeves,p.sleeveShape,p.sleeveVolume,
        p.hemLength,p.legLength,p.legVolume,p.outer,p.outerLength,p.fabric,p.bottomFabric,p.outerFabric,
        p.waistPiece,p.waistLevel,p.beltWidth,p.clasp,p.claspPlace,p.ribbon,p.peplum,p.tierLength,
        p.tierCount,p.tierSpread,p.tierEdge,p.capelet,p.capeDrop,p.capeSpread,p.fringe,p.fringeLength,
        fabric,below?.geometry.id,shirt?.geometry.id,lower?.geometry.id].join("/");
      if(cut===key) return;
      const plan=costumePattern(p);
      const chart=cutChart(model,skin,body,p,relaxed,below);
      const axis=gradeLayer(plan.geometry,chart,skin,fabrics[fabric]!.response.thickness);
      const {top,bottom}=patterns(p);
      const under:HemSource[]=[{geometry:body.geometry,free:false}];
      if(shirt) under.push({geometry:shirt.geometry,free:top?.cut==="dress",trousers:top?.cut==="dress" || top?.cut==="one-piece"});
      if(lower) under.push({geometry:lower.geometry,free:bottom?.cut==="skirt",trousers:true});
      if(below) under.push({geometry:below.geometry,free:false});
      const guard=plan.end<.949 ? hemContact(plan.geometry,skin.skeleton,under,pose,plan.tierEnds) : undefined;
      move=layerMotion(plan,waistStay(p,plan,chart,axis),skin.skeleton,axis,plan.free,guard);
      if(mesh) {
        mesh.geometry.dispose();
        mesh.geometry=plan.geometry;
      } else {
        mesh=surface.panel(plan.geometry);
        mesh.name="Costume panels";
        mesh.renderOrder=6;
      }
      key=cut;
    },
    move(path:Parameters<Motion>[0],t:number,seconds:number,wind:number,events:Parameters<Motion>[5],crowd:boolean) {
      if(!move || !mesh) return;
      mesh.castShadow=!crowd;
      move(path,t,seconds,fabric,wind,events,crowd);
    },
  };
}
