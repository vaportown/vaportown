import type { FabricLayer } from "./fitness-fabric-presets";
import { matchPrint, printAt, printed, printFamilies, printSlots, solidPrint, type PrintField } from "./fitness-print-book";
import { blockColors } from "./fitness-print-colors";
import { block } from "./fitness-print-block";
import type { Profile } from "./roster";

const labels:Record<PrintField,string>={
  "":"Design",Color:"Inks",Angle:"Rotation",Scale:"Print size",Repeat:"Repeat",
  Finish:"Method",Strength:"Intensity",Seed:"Variation",
};
const names={top:"Top",bottom:"Bottom",outer:"Outer layer"};
const layers=Object.keys(names) as FabricLayer[];
const small=new Map<number,ImageData>();

// Use the same separations as the material. The picker previews one
// unrotated repeat on the selected layer with its current set of inks.
function thumbnail(pattern:number,colors:ReturnType<typeof blockColors>) {
  let source=small.get(pattern);
  const n=108;
  if(!source) {
    source=block(pattern,0,n).getContext("2d")!.getImageData(0,0,n,n);
    small.set(pattern,source);
  }
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=n;
  const c=canvas.getContext("2d")!;
  const out=c.createImageData(n,n);
  const tint=colors.map(color=>color.clone().convertLinearToSRGB().toArray());
  for(let i=0;i<source.data.length;i+=4) {
    const a=source.data[i]!,b=source.data[i+1]!,d=source.data[i+2]!,base=255-a-b-d;
    for(let j=0;j<3;j++) out.data[i+j]=base*tint[0]![j]!+a*tint[1]![j]!+b*tint[2]![j]!+d*tint[3]![j]!;
    out.data[i+3]=255;
  }
  c.putImageData(out,0,0);
  return canvas.toDataURL();
}

function fabricLibrary() {
  const dialog=document.createElement("dialog");
  dialog.id="print-gallery";
  const header=document.createElement("div"),heading=document.createElement("h2");
  heading.id="print-title";
  dialog.setAttribute("aria-labelledby",heading.id);
  const close=document.createElement("button");
  close.type="button";
  close.textContent="Close";
  close.onclick=()=>dialog.close();
  const tiles=document.createElement("div");
  header.append(heading,close);
  dialog.append(header,tiles);
  document.body.append(dialog);
  let frame=0;
  dialog.onclose=()=>cancelAnimationFrame(frame);
  return (p:Profile,layer:FabricLayer,choose:(n:number)=>void)=>{
    const queue:[HTMLButtonElement,number][]=[];
    const colors=blockColors(p,layer),live=printAt(p,layer);
    heading.textContent=names[layer]+" prints";
    tiles.replaceChildren();
    let i=0;
    for(const [title,designs] of printFamilies) {
      const section=document.createElement("div"),label=document.createElement("h3");
      label.textContent=title;
      section.className="print-family";
      section.append(label);
      for(const [name] of designs) {
        const n=++i,button=document.createElement("button");
        button.type="button";
        button.textContent=name;
        button.value=String(n);
        button.setAttribute("aria-pressed",String(n===live.pattern));
        button.onclick=()=>{dialog.close();choose(n);};
        section.append(button);
        queue.push([button,n]);
      }
      tiles.append(section);
    }
    function paint() {
      if(!dialog.open) return;
      const end=performance.now()+7;
      do {
        const tile=queue.shift();
        if(!tile) return;
        const [button,n]=tile;
        button.style.setProperty("--print",'url("'+thumbnail(n,colors)+'")');
      } while(performance.now()<end);
      frame=requestAnimationFrame(paint);
    }
    cancelAnimationFrame(frame);
    dialog.showModal();
    dialog.scrollTop=0;
    frame=requestAnimationFrame(paint);
  };
}

export function printEditor(editor:HTMLElement) {
  const picker=document.createElement("label"),select=document.createElement("select");
  picker.textContent="Garment";
  picker.className="site-select";
  select.id="print-layer";
  picker.append(select);
  const layer=()=>select.value as FabricLayer;
  const fields=new Map<keyof Profile,{layer:FabricLayer;key:PrintField}>();
  for(const name of layers) {
    select.add(new Option(names[name],name));
    for(const [k] of printSlots) if(k.startsWith(printed[name]))
      fields.set(k,{layer:name,key:k.slice(printed[name].length) as PrintField});
  }
  const library=fabricLibrary();
  const control=(key:keyof Profile)=>document.getElementById(key) as HTMLSelectElement;
  let current:Profile;
  function show(key:keyof Profile,p:Profile) {
    const field=fields.get(key);
    if(!field) return true;
    if(p.surface || layer()!==field.layer) return false;
    const id=p[printed[field.layer]];
    return field.key==="" || id>0 && id<solidPrint;
  }
  select.onchange=()=>{
    for(const key of fields.keys()) control(key).parentElement!.hidden=!show(key,current);
  };
  return {
    show,
    name:(k:keyof Profile)=>fields.has(k) ? labels[fields.get(k)!.key] : undefined,
    start(heading:HTMLElement) {
      const button=document.createElement("button");
      button.textContent="Browse prints";
      button.type="button";
      button.id="browse-prints";
      button.onclick=()=>{
        const name=layer();
        library(current,name,n=>{
          const choice=control(printed[name]);
          choice.value=String(n);
          choice.dispatchEvent(new Event("change"));
          choice.focus({preventScroll:true});
        });
      };
      heading.append(button);
      editor.append(picker);
    },
    choices(key:keyof Profile,control:HTMLSelectElement) {
      if(fields.get(key)?.key!=="") return false;
      control.add(new Option("By cut","0"));
      control.add(new Option("Solid",String(solidPrint)));
      if(key!=="print") control.add(new Option("Match top",String(matchPrint)));
      let id=0;
      for(const [title,designs] of printFamilies) {
        const group=document.createElement("optgroup");
        group.label=title;
        for(const [label] of designs) group.append(new Option(label,String(++id)));
        control.add(group);
      }
      return true;
    },
    update(p:Profile,onePiece:boolean) {
      current=p;
      picker.hidden=!!p.surface;
      select.options[0]!.text=onePiece ? "One piece" : "Top";
      select.options[1]!.disabled=onePiece;
      select.options[2]!.disabled=!p.outer;
      if(select.options[select.selectedIndex]!.disabled) select.value="top";
    },
  };
}
