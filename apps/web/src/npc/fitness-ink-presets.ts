// Keep placement separate from the drawing. A sleeve and a small piece
// use the same set of motifs, inks and line treatments.
export const coverageNames=[
  "None","Left sleeve","Right sleeve","Both sleeves","Left half sleeve","Right half sleeve",
  "Three-quarter sleeves","Left leg","Right leg","Both legs","Back piece","Chest panels",
  "Back and sleeves","Upper body","Full suit · open chest","Full suit · closed chest",
  "Full suit with hands and feet",
];
export const motifs=[
  "Koi","Dragon","Peony","Chrysanthemum","Cherry blossom","Maple leaves","Breaking wave","Clouds",
  "Rose","Dagger","Swallow","Serpent","Moth","Wildflower","Fern","Sun and moon","Mountain",
  "Compass","Mandala","Sacred geometry","Knot","Chevron","Star","Heart","Lightning","Infinity",
];
const marks=["None",...motifs,"Lettering","Lettering in ribbon","Lettering in arc","Seal","Armband","Double band","Lace band"];
const pigments=["Carbon","Black and gray","Indigo","Vermilion","Rust and teal","Jewel tones","Botanical","Sepia","Blue black","Plum"];
const accent=["Match palette",...pigments];
const sites=[
  "Left upper arm","Right upper arm","Left forearm","Right forearm","Left wrist","Right wrist",
  "Left hand","Right hand","Left shoulder","Right shoulder","Upper back","Lower back","Spine",
  "Left shoulder blade","Right shoulder blade","Nape","Left neck","Right neck","Throat",
  "Left collarbone","Right collarbone","Chest","Left ribs","Right ribs","Stomach","Left hip","Right hip",
  "Left thigh","Right thigh","Left knee","Right knee","Left calf","Right calf",
  "Left shin","Right shin","Left ankle","Right ankle","Left foot","Right foot",
];
const angles=["Upright","15°","30°","45°","90°","135°","180°","−135°","−90°","−45°","−30°","−15°"];
const sizes=["Medium","Tiny","Small","Large","Extra large"];
const offset=["Centered","Forward","Back","Inner","Outer","Higher","Lower"];
export const layers=["mark","mark2","mark3"] as const;
export type Layer=typeof layers[number];
function places() {
  const controls={} as Record<`${Layer}${""|"Site"|"Ink"|"Size"|"Angle"|"Offset"}`,string[]>;
  for(const id of layers) Object.assign(controls,{
    [id]:marks,[id+"Site"]:sites,[id+"Ink"]:accent,[id+"Size"]:sizes,
    [id+"Angle"]:angles,[id+"Offset"]:offset,
  });
  return controls;
}
export const compositionOptions={
  ink:coverageNames,
  inkArt:["Koi and waves","Dragon and clouds","Flowers and wind","Old school","Botanical","Ornamental",
    "Geometry","Celestial","Blackwork","Patchwork"],
  inkFlow:["Connected","Open space","Medallions","Repeating"],
  inkSeed:Array.from({length:16},(_,i)=>String(i+1)),
  inkPalette:pigments,
  inkLine:["Illustrated","Fine line","Bold outline","Engraved","Dotwork","Watercolor","Silhouette"],
  inkAge:["Settled","Deep","Soft","Faded","Sun faded"],
  inkType:["Roman","Italic","Block","Monospaced","Lowercase","Cursive"],
};
export const markOptions=places();
export const inkOptions={...compositionOptions,...markOptions};
type Catalogue=Record<keyof typeof inkOptions,number>;
// The single line of type is optional data and never a catalogue index.
export type Ink=Catalogue & {inscription?:string};
export const unmarked=Object.fromEntries(Object.keys(inkOptions).map(k=>[k,k==="mark2Site" ? 3 : k==="mark3Site" ? 10 : 0])) as Catalogue;
export const inked=(p:Ink)=>!!(p.ink || p.mark || p.mark2 || p.mark3);
export const lettering=(p:Ink)=>layers.some(id=>p[id]>motifs.length && p[id]<=motifs.length+4);
export const wordLimit=26;
export function cleanInscription(value:string) {
  // Limit code points even for combining marks. Remove directional overrides
  // and lone surrogates, collapse line breaks and keep international scripts.
  return Array.from(value.slice(0,160).normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Cs}\s]+/gu," ").trim())
    .slice(0,wordLimit).join("").trim();
}
export const inscription=(p:Ink)=>p.inscription??"";
export function inscribe(p:Ink,value:string) {
  const text=cleanInscription(value);
  if(text) p.inscription=text;
  else delete p.inscription;
}
export function tattooKey(p:Ink) {
  if(!inked(p)) return "";
  const out=[p.ink,p.inkPalette,p.inkLine];
  if(p.ink) out.push(p.inkArt,p.inkFlow,p.inkSeed);
  for(const id of layers) if(p[id])
    out.push(p[id],p[`${id}Site`],p[`${id}Ink`],p[`${id}Size`],p[`${id}Offset`],p[`${id}Angle`]);
  return out.join(".")+(lettering(p) ? "/"+p.inkType+"/"+inscription(p) : "");
}
export function marksFor(p:Ink) {
  return layers.filter(id=>p[id]).map(id=>({
    design:marks[p[id]]!,site:sites[p[`${id}Site`]]!,palette:(p[`${id}Ink`] || p.inkPalette+1)-1,
    size:[1,.376,.665,1.38,1.89][p[`${id}Size`]]!,
    angle:([0,15,30,45,90,135,180,-135,-90,-45,-30,-15][p[`${id}Angle`]]!*Math.PI)/180,
    offset:p[`${id}Offset`],
  }));
}
