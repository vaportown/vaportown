import { layerOptions, palettes, toneAt } from "./fitness-cloth-presets";
import { patterns } from "./fitness-patterns";
import type { Profile } from "./roster";

// The border, base cloth, and metal can each be dyed independently.
// Palette overrides use the same one-based numbering on every layer.
export const costumeOptions={
  costumeAccent:["Gold",...palettes],
  costumeDetail:["Cream",...palettes],
  costumePalette:layerOptions.outerPalette,
  costumeFabric:layerOptions.outerFabric,
  costumePrint:["Match top","Match bottom","Match outer layer","Plain"],
};
export const beltOptions={
  waistPiece:["None","Leather belt","Double strap","Satin sash","Cummerbund","Obi","Waist cincher",
    "Utility belt","Medallion chain","Pearl chain","Braided cord"],
  waistLevel:["By cut","High waist","Natural waist","Low waist","Hip","Tilt left","Tilt right"],
  beltWidth:["By cut","Narrow","Medium","Wide","Extra wide"],
  clasp:["By cut","None","Roller buckle","Oval buckle","Sunburst","Jewel","Folded bow","Frog knot","Toggle pair","Shield"],
  claspPlace:["Front","Left","Right","Back"],
  ribbon:["None","Short","Twin streamers","Long","Fishtails"],
};
export const tierOptions={
  peplum:["None","Fluted peplum","Scalloped tiers","Pointed petals","Overlapping leaves",
    "Accordion pleats","Handkerchief","Lapped tassets","Split train","Court tails","Petal scales"],
  tierLength:["By cut","Ruffle","Short","Hip","Upper thigh","Mid-thigh","Above knee"],
  tierSpread:["By cut","Narrow","Soft flare","Full","Extended"],
  tierCount:["By cut","One","Two","Three"],
  tierEdge:["By cut","Self facing","Gold braid","Piped border","Twin braid","Contrast hem","Studded"],
};
export const capeOptions={
  capelet:["None","Round capelet","Striped poncho","Asymmetric shawl","Double mantle","Pleated ruff",
    "Wing collar","Sun collar","Feather fan","Armored yoke","Scalloped collar"],
  capeDrop:["By cut","Collar","Short","Chest","Elbow","Waist"],
  capeSpread:["By cut","Narrow","Soft flare","Full","Extended"],
  fringe:["None","Twisted cord","Brush tassels","Bead drops","Knotted fringe","Bugle beads"],
  fringeLength:["Short","Medium","Long"],
};
const all={...costumeOptions,...beltOptions,...tierOptions,...capeOptions};
export const festivalDefaults=Object.fromEntries(Object.keys(all).map(k=>[k,0])) as Record<keyof typeof all,number>;
export const ornamented=(p:Profile)=>!!(p.waistPiece || p.peplum || p.capelet);
export function costumeOption(k:keyof Profile,p:Profile) {
  if(!Object.hasOwn(all,k)) return true;
  if(p.surface) return false;
  if(k==="costumeAccent" && patterns(p).top?.shape==="bodice") return true;
  if(k==="costumeAccent" || k==="costumeDetail") return !!p.costumeTrim || ornamented(p);
  if(k==="waistLevel") return !!(p.waistPiece || p.peplum);
  if(k==="claspPlace") return !!p.waistPiece && (p.clasp!==1 || !!p.ribbon);
  if(k==="fringeLength") return !!p.capelet && !!p.fringe;
  if(Object.hasOwn(beltOptions,k)) return k==="waistPiece" || !!p.waistPiece;
  if(Object.hasOwn(tierOptions,k)) return k==="peplum" || !!p.peplum;
  if(Object.hasOwn(capeOptions,k)) return k==="capelet" || !!p.capelet;
  return ornamented(p);
}
export function costumeTint(p:Profile,key:"accent"|"detail") {
  const i=key==="accent" ? p.costumeAccent : p.costumeDetail;
  if(!i) return key==="accent" ? 0xe1ab47 : 0xfff0d3;
  return toneAt({palette:i-1},"top");
}
export function waistHeight(p:Profile,a:number) {
  const high=p.top===43 && (p.bottom===25 || p.bottom===28) && !p.hemLength;
  const waist=high ? 1.083 : 1.043;
  return [waist,1.101,1.051,1.006,.945,waist-.036*Math.sin(a),waist+.036*Math.sin(a)][p.waistLevel]!;
}
