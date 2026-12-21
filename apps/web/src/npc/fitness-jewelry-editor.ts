import { fingers, wrists, jewelryOptions, necklaceOptions, piercingOptions, pierced } from "./fitness-jewelry-presets";
import type { Profile } from "./roster";

type Control=keyof Profile;
type Site=typeof fingers[number]|typeof wrists[number];

const captions:Partial<Record<Control,string>>={
  metal:"Set metal",finish:"Metal finish",gem:"Set stone",leftEar:"Left lobe",rightEar:"Right lobe",
  leftHelix:"Left helix",rightHelix:"Right helix",leftNose:"Left nostril",rightNose:"Right nostril",
  septum:"Septum",leftBrow:"Left eyebrow",rightBrow:"Right eyebrow",piercingSize:"Jewelry size",
  piercingMetal:"Metal",piercingGem:"Stone",necklace:"Chain",neckLength:"Length",
  neckGauge:"Gauge",pendant:"Pendant",neckMetal:"Metal",neckGem:"Stone",
};

// A separate edit cursor for digits and wrists avoids ten repeated rows
// of controls. Moving a cursor has no effect on the pose or playback.
export function jewelryEditor(editor:HTMLElement) {
  const sites=new Map<Control,{name:Site;label:string;selector:HTMLSelectElement}>();
  const menus:{first:Site;label:HTMLLabelElement;refresh(p:Profile):void}[]=[];
  function menu(list:readonly Site[],title:string,id:string,style:string,current:Site) {
    const label=document.createElement("label");
    label.textContent=title;
    label.className="site-select";
    const selector=document.createElement("select");
    selector.id=id;
    label.append(selector);
    const names=list.map(site=>{
      const value=site.replace(/[A-Z]/g,m=>" "+m.toLowerCase());
      return value[0]!.toUpperCase()+value.slice(1);
    });
    for(const [i,site] of list.entries()) {
      selector.add(new Option(names[i],site));
      sites.set(site,{name:site,selector,label:style});
      sites.set(`${site}Metal`,{name:site,selector,label:"Metal"});
      sites.set(`${site}Gem`,{name:site,selector,label:"Stone"});
      sites.set(`${site}Size`,{name:site,selector,label:"Width"});
    }
    selector.value=current;
    function choose() {
      for(const [key,field] of sites) if(field.selector===selector) {
        const row=document.getElementById(key)!.parentElement!;
        row.hidden=!show(key,wearer);
      }
    }
    let wearer:Profile;
    selector.onchange=choose;
    menus.push({first:list[0]!,label,refresh(p) {
      wearer=p;
      label.hidden=!!p.surface;
      list.forEach((site,i)=>{
        const chosen=p[site];
        const text=names[i]+(chosen ? " · "+jewelryOptions[site][chosen] : "");
        if(selector.options[i]!.text!==text) selector.options[i]!.text=text;
      });
    }});
  }
  menu(fingers,"Finger","ring-site","Ring","leftRing");
  menu(wrists,"Wrist","bracelet-site","Bracelet","leftWrist");

  function show(key:Control,p:Profile) {
    if(!Object.hasOwn(jewelryOptions,key)) return true;
    if(p.surface) return false;
    const site=sites.get(key);
    if(site) {
      if(site.selector.value!==site.name) return false;
      const style=p[site.name];
      if(!style) return key===site.name;
      if(site.label==="Stone") return site.name.endsWith("Wrist")
        ? [5,6,9].includes(style) : [3,4,5,6,9].includes(style);
    }
    if(Object.hasOwn(necklaceOptions,key) && key!=="necklace" && !p.necklace) return false;
    if(Object.hasOwn(piercingOptions,key) && key.startsWith("piercing")) return pierced(p);
    return true;
  }
  return {
    start(first:Control) {
      const menu=menus.find(m=>m.first===first);
      if(menu) editor.append(menu.label);
    },
    update(p:Profile){for(const menu of menus) menu.refresh(p);},
    name(key:Control){return sites.get(key)?.label??captions[key];},
    show,
  };
}
