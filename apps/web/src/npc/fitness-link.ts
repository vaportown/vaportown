import { fingers, wrists } from "./fitness-jewelry-presets";
import { inscribe, inscription, layers } from "./fitness-ink-presets";
import { sceneParams, scenes } from "./fitness-scenes";
import { castMember, lookbookSet, traits, type Profile } from "./roster";
import { impactDuration } from "./fitness-impact";

const controls=Object.keys(traits) as (keyof Profile)[];
// A fully styled portrait has independent settings for each finger,
// wrist and tattoo. One URL-safe digit per option leaves room for the
// camera, lettering and impact history under the fragment length limit.
// These site and column orders are part of the file format. Start a
// new group name when changing either. Named controls take precedence.
const digits="0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
const groups={
  e1:["chestEase","waistEase","hipEase"],
  c1:["costumeTrim","costumeAccent","costumeDetail","costumePalette","costumeFabric","costumePrint",
    "waistPiece","waistLevel","beltWidth","clasp","claspPlace","ribbon","peplum","tierLength","tierSpread",
    "tierCount","tierEdge","capelet","capeDrop","capeSpread","fringe","fringeLength"],
  s1:["stance","stanceSide","stanceWeight","stanceArm"],
  p1:(["print","bottomPrint","outerPrint"] as const).flatMap(k=>[
    `${k}Color`,`${k}Scale`,`${k}Repeat`,`${k}Angle`,`${k}Finish`,`${k}Strength`,`${k}Seed`,
  ] as const),
  m1:["lipColor","lipFinish","shadowColor","liner","glitter","glitterColor","glitterFinish","glitterSize",
    "glitterAmount","faceGems","jewelColor","jewelScale","makeupSide"],
  a1:["action","actionSide","actionTone","plume","fanLeaf","fanOpen","neckLight","partyColor","pulse"],
  j1:[...fingers,...wrists].flatMap(k=>[k,`${k}Metal`,`${k}Gem`,`${k}Size`] as const),
  i1:layers.flatMap(k=>[k,`${k}Site`,`${k}Ink`,`${k}Size`,`${k}Angle`,`${k}Offset`] as const),
} satisfies Record<string,(keyof Profile)[]>;
const grouped=new Set<keyof Profile>(Object.values(groups).flat());
const named=controls.filter(k=>!grouped.has(k));
const views=["one","detail","feet","face"];

// Save catalogue choices, optional lettering, and simulation
// coordinates in the fragment. The link carries no mesh data.
export function poseLink(view:string,person:number,set:number,cast:number,p:Profile,phase:number,seconds:number) {
  const params=new URLSearchParams({
    view,person:String(person),set:String(set),cast:String(cast),
    phase:String(phase),seconds:String(seconds),
  });
  for(const key of named) params.set(key,String(p[key]));
  for(const [group,keys] of Object.entries(groups)) {
    params.set(group,keys.map(k=>digits[p[k]]).join(""));
  }
  if(inscription(p)) params.set("inscription",inscription(p));
  return params;
}

export function readPose(hash:string) {
  if(!hash.startsWith("#") || hash.length>4096) return;
  const query=new URLSearchParams(hash.slice(1));
  const indexOfScene=scenes.findIndex(s=>s.id===query.get("scene"));
  const params=indexOfScene===-1 ? query : sceneParams(indexOfScene);
  const view=params.get("view");
  if(!view || !views.includes(view)) return;
  function number(key:string,min:number,max:number,fallback:number) {
    const raw=params.get(key),n=Number(raw);
    return raw?.trim() && n>=min && n<=max ? n : fallback;
  }
  function index(key:string,count:number,fallback:number) {
    const n=number(key,0,count-1,fallback);
    return Number.isInteger(n) ? n : fallback;
  }
  const set=index("set",lookbookSet+1,3),cast=index("cast",3,0),person=index("person",9,0);
  const profile=castMember(person,set,cast);
  for(const key of controls) profile[key]=index(key,traits[key].length,profile[key]);
  for(const [group,keys] of Object.entries(groups)) {
    const packed=params.get(group);
    if(!packed || packed.length!==keys.length) continue;
    const values=keys.map((k,i)=>digits.indexOf(packed[i]!));
    if(values.some((n,i)=>n<0 || n>=traits[keys[i]!].length)) continue;
    keys.forEach((k,i)=>{if(!params.has(k)) profile[k]=values[i]!;});
  }
  inscribe(profile,params.get("inscription")??"");
  const phase=number("phase",0,1,.28),seconds=number("seconds",0,1e7,-1);
  const yaw=number("yaw",-1e6,1e6,.22),tilt=number("tilt",-.38,.71,0);
  const zoom=number("zoom",1,5,1),x=number("x",0,1,0),y=number("y",0,1,0);
  const events:{age:number;phase:number}[]=[];
  // Each event may be older than the displayed recovery window when
  // impulses overlap. Successive ages must be in descending order.
  const impacts=params.getAll("impact");
  if(impacts.length<=6) for(const pair of impacts) {
    const fields=pair.split(",");
    const age=Number(fields[0]),at=Number(fields[1]);
    const prev=events.at(-1)?.age;
    if(fields.length!==2 || fields.some(x=>!x.trim()) ||
      !(age>=0 && age<2*impactDuration && at>=0 && at<=1) ||
      (prev!==undefined && !(prev>=age && prev-age<impactDuration))) {
      events.length=0;
      break;
    }
    events.push({age,phase:at});
  }
  if((events.at(-1)?.age??0)>=impactDuration) events.length=0;
  return {
    params,view,set,cast,person,profile,phase,seconds,events,target:index("kick-target",7,0),
    camera:{yaw,tilt,zoom,x,y},study:view!=="face" && params.get("study")==="1",
  };
}

// Resolve menu values against the options in the loaded version.
export function setChoice(control:HTMLSelectElement,value:string|null) {
  control.selectedIndex=0;
  if(value!==null && Array.from(control.options).some(o=>o.value===value)) control.value=value;
}

export function linkDialog(snapshot:()=>URLSearchParams) {
  const dialog=document.getElementById("pose-dialog") as HTMLDialogElement;
  const input=document.getElementById("pose-url") as HTMLInputElement;
  const copy=document.getElementById("copy-pose")!;
  const message=document.getElementById("copy-status")!;
  function select() {
    input.focus();
    input.select();
  }
  document.getElementById("pose-link")!.onclick=()=>{
    const url=new URL(location.pathname,location.origin);
    url.hash=snapshot().toString();
    input.value=url.href;
    message.textContent="";
    dialog.showModal();
    select();
  };
  copy.onclick=async()=>{
    select();
    try {
      await navigator.clipboard.writeText(input.value);
      message.textContent="Link copied";
    } catch {
      message.textContent="Copy the selected link to keep this pose.";
    }
  };
}
