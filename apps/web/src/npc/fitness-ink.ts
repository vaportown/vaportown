import * as T from "three";
import { type Ink, tattooKey } from "./fitness-ink-presets";
import { layout, plan } from "./fitness-ink-map";
import { printSheet } from "./fitness-ink-art";
import { inkProjection } from "./fitness-ink-projection";

// The ink texture belongs to the wearer, not a mesh. All skin patches
// and detail levels share it. Identical copies in the lineup can too.
function raster(choice:Ink) {
  const packing=layout(plan(choice))!;
  const canvas=printSheet(choice,packing);
  const map=new T.CanvasTexture(canvas);
  map.name="Body art";
  map.flipY=false;
  map.premultiplyAlpha=true;
  map.anisotropy=4;
  const frames=Array.from({length:8},()=>new T.Vector4(0,0,0,0));
  const u=packing.scale/packing.width,v=packing.scale/packing.height;
  for(const {x,y,panel} of packing.tiles)
    frames[panel.id]!.set(x*u,y*v,panel.w*u,panel.h*v);
  return {map,frames,users:0};
}
const prints=new Map<string,ReturnType<typeof raster>>();

export function tattoos() {
  const empty=Array.from({length:8},()=>new T.Vector4(0,0,0,0));
  const atlas={value:null as T.CanvasTexture|null},frames={value:empty},strength={value:new T.Vector2()};
  let active="";
  function release() {
    const previous=prints.get(active);
    if(previous && --previous.users===0) {
      previous.map.dispose();
      prints.delete(active);
    }
    active="";
    atlas.value=null;
    frames.value=empty;
    strength.value.set(0,0);
  }
  function apply(p:Ink & {surface:number}) {
    const key=p.surface ? "" : tattooKey(p);
    if(typeof document==="undefined") return;
    function density() {
      strength.value.set([.884,.971,.736,.586,.438][p.inkAge]!,[.08,0,.27,.58,1][p.inkAge]!);
    }
    if(active===key) {
      if(key) density();
      return;
    }
    release();
    if(!key) return;
    const tile=prints.get(key)??raster(p);
    prints.set(key,tile);
    tile.users++;
    atlas.value=tile.map;
    frames.value=tile.frames;
    density();
    active=key;
  }
  function bind(shader:T.WebGLProgramParametersWithUniforms,limb:boolean) {
    Object.assign(shader.uniforms,{inkAtlas:atlas,inkFrames:frames,inkStrength:strength});
    // The dermal microdetail blends into the portrait at the neck.
    // Pigment continues over that blend, up to the jaw.
    const exposure=limb ? "max(amountOnBody,smoothstep(1.494,1.503,browPoint.y))" : "amountOnBody";
    shader.fragmentShader=inkProjection+shader.fragmentShader.replace("#include <normal_fragment_begin>",
      `diffuseColor.rgb=skinInk(diffuseColor.rgb,${limb ? "browPoint" : "limbRest"},${exposure});
      #include <normal_fragment_begin>`);
  }
  return {apply,bind,release};
}
