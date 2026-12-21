import { type BufferGeometry, type Object3D, type Skeleton, type SkinnedMesh } from "three";
import { actorScale } from "./fitness-physique";
import { patterns } from "./fitness-patterns";
import { sections, torsoFaces, type Section } from "./fitness-sew";
import { teePanel } from "./fitness-size";
import { fittedBottom, fittedTop } from "./fitness-underwear";
import type { Profile } from "./roster";

type Attribute=ReturnType<BufferGeometry["getAttribute"]>;
type Layer={geometry:BufferGeometry;points?:Attribute;side?:"tee"|"pants"};
export type FitRow={site:"Chest"|"Bust"|"Waist"|"Hips";height:number;body:number;worn?:number};
const first=.761,last=1.346,step=.005;

function measureBands(layer:Layer,skeleton:Skeleton,scale:ReturnType<typeof actorScale>,planes?:ReadonlyMap<number,Section[number]["hull"]>) {
  const {geometry:g,side}=layer;
  const pos=layer.points??g.getAttribute("cutPosition")??g.getAttribute("position");
  let faces=torsoFaces(g,skeleton,first-.105,last+.127,planes ? .28 : .14,pos);
  if(side) {
    const uv=g.getAttribute("uv");
    // The imported sports outfit has two separate UV islands. An
    // unworn half of this mesh must not contribute to the reading.
    const selected:number[]=[];
    for(let j=0;j<faces.length;j+=3) {
      const id=faces[j]!;
      const upper=teePanel(pos.getY(id),uv.getY(id));
      if(upper===(side==="tee")) selected.push(id,faces[j+1]!,faces[j+2]!);
    }
    faces=selected;
  }
  return sections(pos,faces,first,last,step,0,undefined,scale,planes);
}

// Measure the standing model at 5 mm rig intervals. Find each landmark
// on the supported torso first, then walk a taut tape around both cuts
// at that same plane. Sampling follows the cut, not the moving drape.
// The displayed difference is a geometric estimate of worn room. It
// excludes detachable trims, fabric inside pleats, and seam allowances.
function measureFit(body:SkinnedMesh,p:Profile,garments:Layer[]) {
  const scale=actorScale(p);
  const torso=measureBands({geometry:body.geometry},body.skeleton,scale);
  const report=new Map<number,FitRow>();
  const planes=new Map<number,Section[number]["hull"]>();
  function band(site:FitRow["site"],low:number,high:number,minimum=false) {
    let best:typeof torso[number]|undefined;
    for(const section of torso) {
      if(section.height<low || section.height>high) continue;
      if(!best || (minimum ? section.girth<best.girth : section.girth>best.girth)) best=section;
    }
    if(!best) return;
    report.set(best.height,{site,height:best.height*scale[1],body:best.girth});
    planes.set(best.height,best.hull);
  }
  band(p.sex ? "Chest" : "Bust",1.203,1.331);
  band("Waist",1.014,1.137,true);
  band("Hips",.784,.956);
  for(const panel of garments) {
    for(const {height,girth} of measureBands(panel,body.skeleton,scale,planes)) {
      // At the overlap use the outer circumference, never the sum.
      const row=report.get(height)!;
      row.worn=Math.max(row.worn??0,girth);
    }
  }
  return [...report.values()];
}

export function inspectCut(model:Object3D,body:SkinnedMesh,suit:SkinnedMesh,p:Profile,
    jacket:Attribute,shorts:Attribute) {
  const {top,bottom,complete}=patterns(p);
  const layers:Layer[]=[];
  const item=(name:string)=>{
    const m=model.getObjectByName(name) as SkinnedMesh|undefined;
    return m?.isSkinnedMesh && m.visible ? m.geometry : undefined;
  };
  function add(name:string) {
    const geometry=item(name);
    if(geometry) layers.push({geometry});
  }
  if(!p.surface) {
    if(top) add("Upper garment");
    else if(!fittedTop(p.top)) {
      const geometry=item("Jacket");
      layers.push(geometry ? {geometry,side:"tee",points:jacket} : {geometry:suit.geometry,side:"tee"});
    }
    if(bottom) add("Lower garment");
    else if(!complete && p.bottom!==0 && !fittedBottom(p.bottom)) {
      const geometry=item("Shorts");
      layers.push(geometry ? {geometry,side:"pants",points:shorts} : {geometry:suit.geometry,side:"pants"});
    }
  }
  return measureFit(body,p,layers);
}
