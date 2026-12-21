import type { Profile } from "./roster";
import { shavedStyle } from "./fitness-follicles";

// The natural hair colour belongs to the person. Salon colour is
// independent, so changing a treatment never recolours the brows.
export const crestHeights=["By cut","Low","Raised","Tall"];
export const sideFades=["By cut","Soft taper","High fade","Razor"];
export const grooming=["Polished","Loose","Textured","Wind-tousled"] as const;
export const hairTextures=["By cut","Smooth","Tousled","Crimped"];
export const dyeColors=["None","Blue black","Platinum","Rose gold","Auburn","Cherry","Scarlet","Tangerine","Lemon","Lime",
  "Emerald","Turquoise","Cobalt","Indigo","Lilac","Violet","Magenta","Bubblegum","Blush","Ice blue","Steel"];
export const dyePatterns=["Full","Roots","Tips","Ombré","Highlights","Front pieces","Underlayer","Split","Crest","Stripes"];
export const dyeAmounts=["Standard","Tint","Rich","Saturated"];

export const mohawkStyle=21;
export const shapedCuts=["Mohawk","Mullet","Faux hawk","Pompadour","Wolf cut","Side shave","Curtain fringe","Curly mullet"];

export function hairOption(key:keyof Profile,p:Profile):boolean {
  const visible=p.surface===0 && p.style!==shavedStyle;
  if(key==="dye") return visible;
  if(key==="dyePattern" || key==="dyeAmount") return visible && p.dye!==0;
  if(key==="hairTexture" || key==="grooming") return visible && !(p.sex && p.style===1);
  if(key==="crest" || key==="sideFade") return visible && p.style>=mohawkStyle;
  return true;
}
