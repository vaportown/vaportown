import { inkOptions, inked, inscription, layers, lettering, markOptions, wordLimit, type Layer } from "./fitness-ink-presets";
import type { Profile } from "./roster";

type Control=keyof Profile;
const titles:Partial<Record<Control,string>>={
  ink:"Coverage",inkArt:"Theme",inkFlow:"Layout",inkSeed:"Variation",inkPalette:"Ink palette",
  inkLine:"Technique",inkAge:"Ink density",inkType:"Typeface",
};
const markNames={Site:"Location",Ink:"Color",Size:"Size",Angle:"Rotation",Offset:"Position"};
type Field=keyof typeof markNames;

export function inkEditor(editor:HTMLElement,change:(text:string)=>void) {
  const select=document.createElement("select"),picker=document.createElement("label");
  picker.textContent="Individual piece";
  picker.className="site-select";
  select.id="ink-layer";
  picker.append(select);
  const fields=new Map<Control,{layer:Layer;title:string}>();
  let wearer:Profile;
  for(const [i,id] of layers.entries()) {
    select.add(new Option("Piece "+(i+1),id));
    fields.set(id,{layer:id,title:"Design"});
    for(const field of Object.keys(markNames) as Field[])
      fields.set(`${id}${field}`,{layer:id,title:markNames[field]});
  }
  select.onchange=()=>{
    for(const key of fields.keys()) document.getElementById(key)!.parentElement!.hidden=!show(key,wearer);
  };
  const words=document.createElement("label"),input=document.createElement("input");
  words.className="inscription";
  words.textContent="Lettering";
  input.id="inscription";
  input.type="text";
  input.autocomplete="off";
  input.spellcheck=false;
  input.placeholder="Memento";
  input.maxLength=wordLimit*2;
  input.dir="auto";
  const hint=document.createElement("small");
  hint.id="lettering-hint";
  hint.textContent=`All three pieces share this text. Pose links include up to ${wordLimit} characters.`;
  input.setAttribute("aria-describedby",hint.id);
  input.onchange=()=>change(input.value);
  input.onkeydown=e=>{if(e.key==="Enter" && !e.isComposing){e.preventDefault();input.blur();}};
  words.append(input,hint);

  function show(key:Control,p:Profile) {
    if(!Object.hasOwn(inkOptions,key)) return true;
    if(p.surface) return false;
    const field=fields.get(key);
    if(field) {
      const {layer}=field;
      if(select.value!==layer) return false;
      if(key===layer) return true;
      const design=markOptions[layer][p[layer]]!;
      if(key===layer+"Angle" && ["Armband","Double band"].includes(design)) return false;
      return !!p[layer];
    }
    if(key==="ink") return true;
    if(key==="inkType") return lettering(p);
    if(key==="inkPalette" || key==="inkAge" || key==="inkLine") return inked(p);
    return !!p.ink;
  }
  return {
    show,
    name:(key:Control)=>titles[key]??fields.get(key)?.title,
    start(key:Control){
      if(key==="mark") editor.append(picker);
      if(key==="inkType") editor.append(words);
    },
    update(p:Profile) {
      wearer=p;
      picker.hidden=!!p.surface;
      words.hidden=!!p.surface || !lettering(p);
      if(input.value!==inscription(p)) input.value=inscription(p);
      for(const [i,id] of layers.entries()) {
        const label=`${i+1} · ${markOptions[id][p[id]]}`+
          (p[id] ? " · "+markOptions.markSite[p[`${id}Site`]] : "");
        if(select.options[i]!.text!==label) select.options[i]!.text=label;
      }
    },
  };
}
