import { markOptions, type Layer } from "./fitness-ink-presets";
import { earAt } from "./fitness-jewelry-presets";
import { landmarks } from "./fitness-camera";
import type { Profile } from "./roster";

type Shot={view:"detail"|"face"|"feet"|"one";tracking:number;yaw:number;tilt:number};
const detail=(region:typeof landmarks[number][0],yaw=0,tilt=0):Shot=>({
  view:"detail",tracking:landmarks.findIndex(r=>r[0]===region),yaw,tilt,
});

export function inkShot(p:Profile,selected:Layer):Shot {
  if(!p[selected] && p.ink) {
    if(p.ink===10 || p.ink===12) return detail("Torso",Math.PI);
    if(p.ink===11) return detail("Chest");
    if(p.ink>=13) return {view:"one",tracking:0,yaw:-.432,tilt:0};
    if(p.ink>=7) return detail("Knees",p.ink===8 ? .875 : -.875);
    const right=[2,5].includes(p.ink);
    return detail(right ? "Right elbow" : "Left elbow",right ? 1.05 : -1.05);
  }
  const site=markOptions.markSite[p[`${selected}Site`]]!;
  const right=site.startsWith("Right"),sign=right ? 1 : -1;
  switch(site.replace(/^(Left|Right) /,"").toLowerCase()) {
    case "wrist":return detail(right ? "Right wrist" : "Left wrist",sign*1.08);
    case "hand":return detail(right ? "Right hand" : "Left hand",sign*1.07);
    case "forearm":return detail(right ? "Right forearm" : "Left forearm",sign*1.12);
    case "upper arm":case "shoulder":return detail(right ? "Right upper arm" : "Left upper arm",sign*1.03);
    case "ankle":case "foot":return detail(right ? "Right foot" : "Left foot",sign*1.12,.34);
    case "thigh":return detail(right ? "Right thigh" : "Left thigh",sign*.34);
    case "knee":return detail("Knees",sign*.27);
    case "shin":case "calf":return detail(right ? "Right calf" : "Left calf",sign*(site.endsWith("calf") ? 2.636 : .346));
    case "hip":return detail("Hips",sign*.663);
    case "ribs":return detail("Torso",sign*.918);
    case "stomach":return detail("Abdomen");
    case "lower back":return detail("Waist",Math.PI);
    case "upper back":case "spine":case "shoulder blade":return detail("Shoulders",Math.PI);
    case "neck":return detail("Neck",sign*1.118);
    case "throat":return detail("Neck");
    case "nape":return detail("Neck",Math.PI);
    default:return detail("Chest");
  }
}

export function inspection(p:Profile,key:keyof Profile):Shot|undefined {
  const value=(id:string)=>(document.getElementById(id) as HTMLSelectElement).value;
  switch(key) {
    case "lipColor":return {view:"face",tracking:0,yaw:p.makeupSide===2 ? .28 : -.28,tilt:0};
    case "ink":return inkShot(p,value("ink-layer") as Layer);
    case "leftThumb":return detail(value("ring-site").startsWith("r") ? "Right hand" : "Left hand",
      value("ring-site").startsWith("r") ? 1.036 : -1.036);
    case "leftWrist":return detail(value("bracelet-site")==="rightWrist" ? "Right wrist" : "Left wrist",
      value("bracelet-site")==="rightWrist" ? 1.06 : -1.06);
    case "leftEar":{
      const left=earAt(p,0),right=earAt(p,1);
      const yaw=left.nose || right.nose || p.septum ? -.346 :
        left.lobe || left.helix || left.brow ? -.86 : .86;
      return {view:"face",tracking:0,yaw,tilt:0};
    }
    case "necklace":return detail(p.neckLength>=3 ? "Chest" : "Neck",-.245);
    case "footwear":return {view:"feet",tracking:0,yaw:-.744,tilt:.11};
  }
}
