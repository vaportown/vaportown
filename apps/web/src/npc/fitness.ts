import { speaking } from "./fitness-kinetic-dialogue";
import { shoeOption } from "./fitness-shoes";
import { cutOption } from "./fitness-cut-book";
import { hatOption } from "./fitness-headwear";
import { hatOptions, lookbookSet } from "./roster";
import { costumeOption } from "./fitness-costume-book";
import { makeupVisible } from "./fitness-makeup-book";
import { inspection } from "./fitness-inspect";
import { printEditor } from "./fitness-print-editor";
import { inkEditor } from "./fitness-ink-editor";
import { inscribe, inscription, inkOptions } from "./fitness-ink-presets";
import { jewelryEditor } from "./fitness-jewelry-editor";
import { browFibres } from "./fitness-brows";
import { sharedMorphs } from "./fitness-morph";
import { preload } from "./fitness-texture";
import { irisIrradiance } from "./fitness-caustics";
import { dermalTexture } from "./fitness-dermis";
import { standingImpact } from "./fitness-momentum";
import { motionSwitch } from "./fitness-kinetic-transition";
import { scenes, sceneSet } from "./fitness-scenes";
import { onPalms } from "./fitness-hand-floor";
import { activityOption } from "./fitness-activity-book";
import { stanceAvailable } from "./fitness-kinetic-stance";
import { compatible } from "./fitness-kinetic-mouth";
import { handContact } from "./fitness-hands";
import { headGesture } from "./fitness-gesture";
import { linkDialog, poseLink, readPose, setChoice } from "./fitness-link";
import { fitOption } from "./fitness-size";
import { sizeTable } from "./fitness-size-table";
import { actorScale } from "./fitness-physique";
import { recovery } from "./fitness-recovery";
import { canChooseBra, fittedTop, braFor, lowerPanel } from "./fitness-underwear";
import { patterns } from "./fitness-patterns";
import { hatRoom, hatWidth } from "./fitness-headwear";
import { crownAllowance } from "./fitness-locks";
import { hairLengths, hairOption, mohawkStyle } from "./fitness-hair";
import { loadOutfits, type Outfits } from "./fitness-wardrobe";
import { loadHead, type Head } from "./fitness-head";
import { footingFor, pathFor, posesFor, settlePose } from "./fitness-inertia";
import { cameraOptions } from "./fitness-optics";
import { handFrame, orbit, tracking } from "./fitness-camera";
import { loadLighting } from "./fitness-environment";
import { onLocation, placeFor } from "./fitness-location";
import { studioSet, type Lighting } from "./fitness-set";
import { studioLight } from "./fitness-light";
import { loadCaptures, type Captures } from "./fitness-capture";
import { crate } from "./fitness-crate";
import { cycleSeconds, running, walking } from "./fitness-motion";
import * as T from "three";
import { loadTraining, type Training } from "./fitness-body";
import type { NeutralSurfaces } from "./fitness-surface";
import { floorContact, footShadow } from "./fitness-ground";
import { bindLook } from "./fitness-look";
import { kneeShift } from "./fitness-layers";
import { cloneRig, lineupLoader, loadLegs, registerLegs } from "./fitness-rig";
import { makePose } from "./pose";
import { outfits as wardrobe, dress, alternatives, sections, shoeOptions, label, movements, nameOf, names, castMember, sample, traits, type Profile } from "./roster";

const el=(id:string)=>document.getElementById(id)!;
const canvas=document.querySelector("canvas")!;
const status=el("status");
const time=el("time") as HTMLInputElement;
const duration=el("duration") as HTMLSelectElement;
const speed=el("speed") as HTMLSelectElement;
const group=el("set") as HTMLSelectElement;
const people=el("people") as HTMLSelectElement;
const layer=el("layer") as HTMLButtonElement;
const compare=el("compare") as HTMLSelectElement;
const sync=el("sync") as HTMLInputElement;
const region=el("tracking") as HTMLSelectElement;
const focus=tracking(region);
const compact=matchMedia("(max-width:900px)");
const preset=(set:number,cast:number)=>names[0]!.map((_,i)=>castMember(i,set,cast));
const count=names[0]!.length;

function actor(template:T.Group,weights:Uint8Array,training:Training,captures:Captures,head:Head,outfits:Outfits,panels:NeutralSurfaces) {
  const {model,skin}=cloneRig(template);
  const load=crate();
  const pose=makePose(model,captures,load);
  const gestures=headGesture(model);
  const look=bindLook(model,weights,training,head,outfits,panels);
  model.add(load);
  const slot=new T.Group();
  slot.add(model);
  const root=model.getObjectByName("Hips")!;
  const eyes=["LeftEye","RightEye"].map(name=>model.getObjectByName(name)!);
  const supports=["Left","Right"].flatMap((side,i)=>["Foot","ToeBase","Leg","HandMiddle1"].map((name,j)=>({
    sole:j<2 ? 2*i+j : -1,
    joint:model.getObjectByName(side+name)!,
    height:name==="Foot" ? .073 : name==="Leg" ? .049 : .021,
    width:name==="HandMiddle1" ? .21 : .255,
  })));
  const transition=motionSwitch(model,skin,look);
  return {slot,model,look,pose,skin,eyes,root,supports,gestures,transition,follow:focus.bind(model)};
}

async function start() {
  const [{scene:template},table,training,captures,head,outfits,environment]=await Promise.all([
    lineupLoader().loadAsync("/npc/athlete.glb"),
    fetch("/npc/contours.bin").then(async response=>{
      if(!response.ok) throw Error("Missing contour table");
      return new Uint8Array(await response.arrayBuffer());
    }),
    loadTraining(),loadCaptures(),loadHead(),loadOutfits(),loadLighting().catch(()=>undefined),
  ]);
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.toneMapping=T.AgXToneMapping;
  renderer.toneMappingExposure=1.22;
  const render=studioLight(renderer);
  const portraitLens=new T.PerspectiveCamera(20,1,.27,3.8);
  portraitLens.position.z=1.04;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,30);
  camera.position.z=9;
  const illuminate=studioSet(renderer,scene,environment);
  const surroundings=onLocation(scene,()=>{dirty=true;},el("backdrop"));
  const lighting=el("lighting") as HTMLSelectElement;
  function setLight() {
    document.querySelector("main")!.dataset.light=lighting.value;
    surroundings.select(lighting.value);
    dirty=true;
  }
  const defaultLight=()=>Number(group.value)===lookbookSet ? "softbox" : "studio";
  let lightByGroup=true;
  lighting.onchange=()=>{lightByGroup=false;setLight();};
  const morphs=sharedMorphs(renderer);
  const upload=preload(renderer,[head.complexions,head.relief,head.scanAlbedo,
    head.scanSurface,head.limbs,dermalTexture(),irisIrradiance(),browFibres()]);
  const actors:ReturnType<typeof actor>[]=[];
  const applied:Profile[]=[];
  const footprint=floorContact(scene);
  let handprint:ReturnType<typeof floorContact>|undefined;
  const shadowCanvas=document.createElement("canvas");
  shadowCanvas.width=shadowCanvas.height=128;
  const ctx=shadowCanvas.getContext("2d")!;
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,"#17373069");
  gradient.addColorStop(1,"#17373000");
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,128,128);
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:new T.CanvasTexture(shadowCanvas),
  }));
  const shadows=names[0]!.map(()=>{
    const group=new T.Group();
    for(let i=0;i<9;i++) {
      const patch=shadow.clone();
      patch.material=shadow.material.clone();
      patch.renderOrder=-2;
      group.add(patch);
    }
    group.visible=false;
    scene.add(group);
    return group;
  });
  const groups=new Map<string,Profile[]>();
  const roster=()=>{
    const key=group.value+"-"+people.value;
    if(!groups.has(key)) groups.set(key,preset(Number(group.value),Number(people.value)));
    return groups.get(key)!;
  };
  let active=0, view=compact.matches ? "three" : "nine";
  let compactTrio=compact.matches;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let playing=!reduced.matches;
  const cancelSwitch=()=>{for(const a of actors) a?.transition.cancel();};
  const study=el("study") as HTMLInputElement;
  const motionMap=()=>study.checked && !view.startsWith("face");
  duration.onchange=()=>{cancelSwitch();impact.cancel();dirty=true;};
  study.onchange=()=>{el("legend").hidden=!motionMap();dirty=true;};
  const clocks=names[0]!.map((_,i)=>.28+(i%3)*.103);
  const elapsed=clocks.map(t=>t*cycleSeconds);
  let dirty=true,last=performance.now();
  const cameraSettings=cameraOptions(renderer,()=>{dirty=true;});
  const impactScale=new T.Vector3();
  const impact=recovery(()=>clocks[active]!,()=>toggle(false),()=>{dirty=true;});
  let visible:number[]=[];
  let anatomy:ReturnType<typeof registerLegs>|undefined, showAnatomy=false;
  let atlasRequest:AbortController|undefined;
  const motionFor=(i:number)=>roster()[sync.checked || compare.value ? active : i]!.motion;
  const period=(motion:string)=>Number(duration.value) || captures.get(motion)?.seconds || cycleSeconds;
  compare.onchange=()=>{
    if(compare.value) view=compare.value==="piercings" ||
      (["hair","color"].includes(compare.value) && view.startsWith("face")) ? "faces" : "three";
    refresh();
  };
  const outfit=el("outfit") as HTMLSelectElement;
  for(const name of Object.keys(wardrobe)) outfit.add(new Option(name,name));
  outfit.onchange=()=>{
    if(!outfit.value) return;
    roster()[active]=dress(roster()[active]!,outfit.value);
    compare.value="";
    view="one";
    outfit.value="";
    refresh();
  };
  const editors=new Map<keyof Profile,HTMLSelectElement>();
  const sizing=sizeTable();
  const fitChoices=["sizing","foundation"].map(id=>{
    const choice=compare.querySelector<HTMLOptionElement>('option[value="'+id+'"]')!;
    const button=document.createElement("button");
    button.type="button";
    button.textContent=id==="sizing" ? "Compare sizes" : "Compare bras";
    button.onclick=()=>{
      compare.value=compare.value===id ? "" : id;
      view=compare.value ? "three" : "one";
      sizing.box.open=true;
      refresh();
    };
    return {choice,button};
  });
  let fitNames:string[]=[];
  const jewelry=jewelryEditor(el("editor"));
  const textile=printEditor(el("editor"));
  const art=inkEditor(el("editor"),text=>{
    const person={...roster()[active]!};
    inscribe(person,text);
    roster()[active]=person;
    refresh();
  });
  const select=(index:number)=>{
    active=(index+count)%count;
    refresh();
  };
  const panels:NeutralSurfaces={suit:{},body:{},arms:{}};
  const pending:number[]=[],requested:Profile[]=[];
  let revision=0,linking=0,batchId=0;
  let preflight=new AbortController();
  const posed=new Set<number>();
  function prepare(i:number) {
    if(!actors[i]) {
      const created=actor(template,table,training,captures,head,outfits,panels);
      actors[i]=created;
      scene.add(created.slot);
      for(const mesh of created.look.morphs) morphs.add(created.slot,mesh);
    }
    const a=actors[i]!,profile=requested[i]!;
    if(applied[i]!==profile) {
      const prior=applied[i];
      if(!prior) a.look.apply(profile);
      else {
        const edits=(Object.keys(traits) as (keyof Profile)[]).filter(k=>k!=="motion" && profile[k]!==prior[k]);
        if(edits.some(k=>!Object.hasOwn(inkOptions,k))) a.look.apply(profile);
        else if(edits.length || inscription(profile)!==inscription(prior)) a.look.print(profile);
      }
      applied[i]=profile;
      revision++;
    }
    a.slot.visible=true;
    a.slot.traverseVisible(upload);
    a.look.anatomy.value=showAnatomy && i===active ? 1 : 0;
  }
  function progress() {
    const loading=pending.length>0;
    if(!loading && !sizing.box.hidden) {
      const slots=fitNames.length ? visible : [active];
      sizing.set(slots.map((i,k)=>({profile:applied[i]!,look:actors[i]!.look,name:fitNames[k]??""})));
    }
    const count=visible.length;
    if(!status.hasAttribute("data-fitting") && (!loading || status.textContent)) return;
    status.toggleAttribute("data-fitting",loading);
    status.textContent=loading ? "Fitting "+(count-pending.length)+" of "+count : "";
  }
  function refresh(change?:string|Event) {
    // A new selection owns the view even if atlas decoding has begun.
    if(atlasRequest) {
      atlasRequest.abort();
      atlasRequest=undefined;
      layer.disabled=false;
    }
    if(status.hasAttribute("data-atlas")) {
      status.removeAttribute("data-atlas");
      status.textContent="";
    }
    const current=roster()[active]!;
    const adjustable=fitOption("waistEase",current);
    for(const {choice,button} of fitChoices) {
      button.hidden=choice.hidden=choice.disabled=choice.value==="foundation" ? !canChooseBra(current) : !adjustable;
      if(choice.disabled && compare.value===choice.value) {
        compare.value="";
        view="one";
      }
      button.setAttribute("aria-pressed",String(choice.value===compare.value));
    }
    for(const [i,a] of actors.entries()) {
      if(!a) continue;
      if(typeof change==="string" && playing && !reduced.matches && a.slot.visible &&
         (i===active || sync.checked || compare.value)) a.transition.switchTo(change);
      else a.transition.cancel();
    }
    const natural=captures.get(movements[current.motion]!)?.seconds??cycleSeconds;
    duration.options[0]!.text="Auto ("+natural.toFixed(2)+" s)";
    const preview=alternatives(current,compare.value);
    const comparing=preview.length>0;
    fitNames=preview.map(q=>q.name);
    sizing.show(adjustable && (!comparing || ["sizing","foundation","ease"].includes(compare.value)));
    if(comparing) showAnatomy=false;
    if(comparing || view!=="three") compactTrio=false;
    sync.disabled=comparing;
    region.hidden=view!=="detail";
    layer.hidden=!region.hidden;
    main.dataset.view=view;
    if(Number(group.value)===sceneSet) main.dataset.scene=scenes[active]!.id;
    else delete main.dataset.scene;
    const count=view==="nine" ? 9 : view==="three" || view==="faces" ? 3 : 1;
    el("match").hidden=comparing || count===1;
    cameraControl.show(view,count===1);
    visible=Array.from({length:count},(_,i)=>Math.floor(active/count)*count+i);
    el("cast").replaceChildren(...visible.map((i,k)=>{
      const choice=preview[k];
      const button=document.createElement("button");
      button.textContent=choice?.name??nameOf(i,roster()[i]!);
      const movement=document.createElement("small");
      movement.textContent=choice ? "Apply" : view.startsWith("face") ? traits.eye[roster()[i]!.eye]! : traits.motion[motionFor(i)]!;
      button.append(movement);
      if(!choice) button.setAttribute("aria-pressed",String(active===i));
      button.onclick=()=>{
        if(!choice) return select(i);
        roster()[active]=choice.profile;
        compare.value="";
        view=view==="faces" ? "face" : "one";
        refresh();
      };
      return button;
    }));
    for(const b of document.querySelectorAll<HTMLButtonElement>("#views button"))
      b.setAttribute("aria-pressed",String(b.value===view));
    el("athlete").textContent=nameOf(active,current);
    const pieces=patterns(current);
    jewelry.update(current);
    art.update(current);
    textile.update(current,pieces.complete);
    const examine=el("inspect-action");
    examine.hidden=!current.action || !!current.surface;
    examine.textContent=compatible(movements[current.motion]!) ? current.action>=6 ? "Inspect" : "At lips" : "Try standing";
    for(const [key,control] of editors) {
      if(key==="chestEase") control.parentElement!.firstChild!.textContent=current.sex ? "Chest room" : "Bust room";
      if(key==="costumeAccent") {
        const contrast=pieces.top?.shape==="bodice" && !current.costumeTrim;
        control.parentElement!.firstChild!.textContent=contrast ? "Sleeve accent" : "Accent";
        control.options[0]!.text=contrast ? "Match top" : traits.costumeAccent[0]!;
      }
      // Only the styles, cuts, and hair lengths vary by wearer.
      if(key==="style" || key==="bra" || key==="top" || key==="length" || key==="density" || key==="gesture")
        label(key,current).forEach((text,i)=>{if(control.options[i]!.text!==text) control.options[i]!.text=text;});
      control.value=String(current[key]);
      if(key==="gesture") {
        const contact=handContact(movements[current.motion]!);
        control.disabled=!!contact;
        if(contact) {
          control.selectedIndex=0;
          control.options[0]!.text=contact==="grip" ? "Tote grip" : "Hands planted";
        }
      }
      control.parentElement!.hidden=!fitOption(key,current) || (current.surface===1 && ["wind","top","bottom","footwear","palette","fabric","glasses","hair","length","style","density","skin","freckles","beard","lines","nails","eye","pupil","gaze"].includes(key)) || (key==="length" && !hairLengths(current)) ||
        (key.startsWith("stance") && (!stanceAvailable(movements[current.motion]!) ||
          (key==="stanceSide" && !current.stance && !current.stanceArm) ||
          (key==="stanceWeight" && !current.stance))) ||
        !makeupVisible(key,current) || !hairOption(key,current) || !jewelry.show(key,current) || !art.show(key,current) || !textile.show(key,current) ||
        !costumeOption(key,current) ||
        !activityOption(key,current) || !cutOption(key,current) || (Object.hasOwn(hatOptions,key) && !hatOption(key,current)) ||
        ((key==="bottomFabric" || key==="bottomPalette") && (current.surface===1 || pieces.complete)) ||
        (Object.hasOwn(shoeOptions,key) && !shoeOption(key,current)) ||
        (key==="bottom" && pieces.complete) ||
        (key==="bra" && !canChooseBra(current)) ||
        (key==="trim" && (current.surface===1 || !(braFor(current.top) || lowerPanel(current)))) ||
        (key==="sleeves" && (current.surface===1 || fittedTop(current.top) || !!pieces.top)) ||
        ((key==="fabric" || key==="ease") && current.surface===1);
    }
    for(const h of el("editor").querySelectorAll("h3")) {
      let control=h.nextElementSibling;
      while(control?.tagName==="LABEL" && control.hasAttribute("hidden")) control=control.nextElementSibling;
      h.hidden=control?.tagName!=="LABEL";
    }
    for(const link of el("jump").querySelectorAll("button"))
      link.hidden=el(link.value).hidden;
    const portrait=view.startsWith("face");
    study.parentElement!.hidden=portrait;
    el("legend").hidden=!motionMap();
    const driven=(p:Profile)=>p.softness>0 || !p.surface;
    const performanceKey=[group.value,people.value,active,current.motion,current.headMotion,current.action,current.actionSide].join("/");
    impact.configure(performanceKey,portrait,comparing ? preview.some(v=>driven(v.profile)) : driven(current),
      preview[visible.indexOf(active)]?.name??nameOf(active,current));
    if(portrait || view==="detail" || view==="feet") showAnatomy=false;
    el("pose-link").hidden=count!==1 || showAnatomy;
    layer.setAttribute("aria-pressed",String(showAnatomy));
    anatomy?.removeFromParent();
    // Fit the active person first. Redraw between the other profiles
    // so switching to a close-up can cancel work on the rest of a row.
    // A fresh selection replaces the whole queue, including previews.
    pending.length=0;
    revision++;
    batchId++;
    preflight.abort();
    preflight=new AbortController();
    linking=0;
    posed.clear();
    for(const [k,i] of visible.entries()) {
      requested[i]=preview[k]?.profile??roster()[i]!;
      if(i!==active && applied[i]!==requested[i]) pending.push(i);
    }
    for(const [i,actor] of actors.entries()) {
      if(!actor) continue;
      actor.slot.visible=false;
      shadows[i]!.visible=false;
    }
    for(const i of visible) if(!pending.includes(i)) prepare(i);
    if(showAnatomy && anatomy) {
      const a=actors[active]!;
      anatomy.shift.value=kneeShift(roster()[active]!.ratio,movements[motionFor(active)]!);
      anatomy.bind(a.skin.skeleton,a.skin.bindMatrix);
      a.skin.parent!.add(anatomy);
    }
    progress();
    dirty=true;
  }
  for(const [title,keys] of sections) {
    const heading=document.createElement("h3");
    heading.textContent=title;
    heading.id="edit-"+keys[0];
    heading.tabIndex=-1;
    const link=document.createElement("button");
    link.textContent=title==="Muscle groups" ? "Muscles" : title;
    link.value=heading.id;
    link.onclick=()=>{
      if(keys[0]==="chestEase") sizing.box.open=true;
      const panel=heading.closest("fieldset")!;
      if(panel.scrollHeight>panel.clientHeight+1) {
        panel.scrollTop+=heading.getBoundingClientRect().top-panel.getBoundingClientRect().top-el("jump").offsetHeight-12;
      } else heading.scrollIntoView({block:"start"});
      heading.focus({preventScroll:true});
    };
    el("jump").append(link);
    el("editor").append(heading);
    if(keys[0]==="chestEase") heading.append(...fitChoices.map(({button})=>button));
    const first=keys[0]!;
    if(["ink","lipColor","leftEar","leftThumb","leftWrist","necklace","footwear"].includes(first)) {
      const inspect=document.createElement("button");
      inspect.type="button";
      inspect.id="inspect-"+first;
      inspect.textContent="Inspect";
      inspect.setAttribute("aria-label","Inspect "+title.toLowerCase());
      inspect.onclick=()=>{
        const shot=inspection(roster()[active]!,first)!;
        compare.value="";
        compactTrio=false;
        view=shot.view;
        region.value=String(shot.tracking);
        refresh();
        cameraControl.restore({...shot,x:0,y:0,zoom:1});
        if(!heading.closest("fieldset")!.scrollTop) canvas.scrollIntoView({block:"center"});
      };
      heading.append(inspect);
    }
    if(first==="action") {
      const inspect=document.createElement("button");
      inspect.id="inspect-action";
      inspect.type="button";
      inspect.setAttribute("aria-label","Pause to inspect this activity");
      inspect.onclick=()=>{
        const p=roster()[active]!;
        if(!compatible(movements[p.motion]!)) roster()[active]={...p,motion:movements.indexOf("idle")};
        toggle(false);
        impact.cancel();
        compare.value="";
        const item=p.action>=6;
        view=item ? "detail" : "face";
        if(item) region.value=String(7+p.actionSide);
        clocks[active]=item ? .35 : .472;
        elapsed[active]=clocks[active]!*period(movements[motionFor(active)]!);
        refresh();
        cameraControl.restore({yaw:(p.actionSide ? 1 : -1)*(item ? .36 : .69),tilt:-.04,x:0,y:0,zoom:1});
        if(!heading.closest("fieldset")!.scrollTop) canvas.scrollIntoView({block:"center"});
      };
      heading.append(inspect);
    }
    if(first==="print") textile.start(heading);
    jewelry.start(keys[0]!);
    for(const key of keys) addControl(key);
    if(first==="chestEase") el("editor").append(sizing.box);
  }
  function addControl(key:keyof Profile) {
    art.start(key);
    const label=document.createElement("label");
    label.textContent=jewelry.name(key)??art.name(key)??textile.name(key)??({chestEase:"Chest room",waistEase:"Waist room",hipEase:"Hip room",action:"Activity",actionSide:"Hand",actionTone:"Device color",plume:"Smoke or vapor",
      stanceSide:"Weight on",stanceWeight:"Shift",stanceArm:"Arm position",
      lipColor:"Lip color",lipFinish:"Lip finish",shadowColor:"Eye shadow",liner:"Eyeliner",glitterColor:"Glitter color",
      glitterFinish:"Glitter finish",glitterAmount:"Coverage",glitterSize:"Flake size",faceGems:"Face crystals",
      jewelScale:"Crystal size",jewelColor:"Crystal color",makeupSide:"Placement",
      neckLight:"Neck lights",fanLeaf:"Fan material",fanOpen:"Fan motion",partyColor:"Light color",
      sleeveVolume:"Sleeve volume",legVolume:"Leg volume",costumeTrim:"Edge detail",
      waistPiece:"Style",waistLevel:"Position",beltWidth:"Width",claspPlace:"Fastening side",ribbon:"Tie ends",
      peplum:"Overskirt",tierLength:"Length",tierSpread:"Volume",tierCount:"Layers",tierEdge:"Hem finish",
      capelet:"Style",capeDrop:"Length",capeSpread:"Volume",fringeLength:"Fringe length",
      costumePalette:"Color",costumeFabric:"Fabric",costumePrint:"Print source",
      costumeAccent:"Accent",costumeDetail:"Border",hatScale:"Scale",headwear:"Style",hatColor:"Color",hatAccent:"Accent",hatMaterial:"Material",hatFit:"Position",hatBrim:"Brim",hatTrim:"Trim",
      neckline:"Neckline",sleeveShape:"Sleeve cut",hemLength:"Top length",legLength:"Lower length",
      bottomFabric:"Bottom fabric",bottomPalette:"Bottom color",outer:"Outer layer",outerLength:"Layer length",
      outerFabric:"Layer fabric",outerPalette:"Layer color",fastening:"Closure",
      shoeColor:"Upper color",shoeAccent:"Accent color",shoeMaterial:"Upper material",
      soleColor:"Sole color",soleStyle:"Sole style",heelHeight:"Heel height",bra:"Bra under clothes",trim:"Underwear trim",hair:"Base hair color",crest:"Crest height",sideFade:"Side fade",hairTexture:"Hair texture",
      dye:"Hair dye",dyePattern:"Dye placement",dyeAmount:"Dye intensity",orbit:"Eye depth",opening:"Eye opening",corners:"Mouth corners",tip:"Nose tip",headMotion:"Head movement",gesture:"Hand action",nails:"Nail finish",adiposity:"Body fat",quads:"Quadriceps",back:"Upper back",core:"Abdominals",intersections:"Abdominal pattern",wind:"Crosswind",ease:"Garment fit",lines:"Face lines",beard:"Facial hair",damping:"Settling speed",support:"Chest support",spacing:"Eye spacing",surface:"View",softness:"Soft tissue motion",density:"Hair volume",volume:"Body volume",fabric:"Fabric",sex:"Body",top:"Top",bottom:"Bottom",length:"Hair length",style:"Hair style",definition:"Muscle definition",ratio:"Leg segments",frame:"Proportions",eye:"Iris color",pupil:"Pupil size",bridge:"Nose bridge",brows:"Brow shape",browHair:"Brow hair",skin:"Skin tone"} as
      Partial<Record<keyof Profile,string>>)[key]??key[0]!.toUpperCase()+key.slice(1);
    const control=document.createElement("select");
    control.id=key;
    if(!textile.choices(key,control)) traits[key].forEach((value,i)=>control.add(new Option(value,String(i))));
    control.onchange=()=>{
      roster()[active]={...roster()[active]!,[key]:Number(control.value)};
      if(key==="surface") compare.value="";
      refresh(key==="motion" ? movements[Number(control.value)] : undefined);
    };
    editors.set(key,control);
    label.append(control);
    el("editor").append(label);
  }
  group.onchange=()=>{
    if(lightByGroup) {lighting.value=defaultLight();setLight();}
    refresh();
  };
  people.onchange=refresh;
  sync.onchange=refresh;
  el("prev").onclick=()=>select(active-1);
  el("next").onclick=()=>select(active+1);
  el("reset").onclick=()=>{
    compare.value="";
    groups.delete(group.value+"-"+people.value);
    duration.value="0";
    impact.reset();
    study.checked=false;
    el("legend").hidden=true;
    clocks.forEach((_,i)=>{clocks[i]=.28+(i%3)*.103;elapsed[i]=clocks[i]!*cycleSeconds;});
    region.selectedIndex=0;
    for(const control of cameraSettings.controls) control.selectedIndex=0;
    lightByGroup=true;
    lighting.value=defaultLight();
    setLight();
    cameraControl.reset();
    sync.checked=false;
    showAnatomy=false;
    refresh();
  };
  layer.onclick=async()=>{
    if(!anatomy) {
      const request=new AbortController();
      atlasRequest=request;
      layer.disabled=true;
      status.removeAttribute("data-fitting");
      status.setAttribute("data-atlas","");
      status.textContent="Fitting leg anatomy…";
      try {
        const parts=await loadLegs(request.signal);
        if(request.signal.aborted) return;
        anatomy=registerLegs(parts,actors[active]!.skin.skeleton);
      } catch {
        if(!request.signal.aborted) status.textContent="Atlas unavailable. Select Leg anatomy to retry.";
        return;
      } finally {
        if(atlasRequest===request) {
          atlasRequest=undefined;
          layer.disabled=false;
        }
      }
    }
    compare.value="";
    showAnatomy=!showAnatomy;
    if(showAnatomy) view="one";
    refresh();
  };
  for(const button of document.querySelectorAll<HTMLButtonElement>("#views button"))
    button.onclick=()=>{compare.value="";view=button.value;compactTrio=false;refresh();};
  const cameraControl=orbit(canvas,()=>{dirty=true;},u=>{
    const index=visible[Math.floor(u*visible.length)];
    if(!compare.value && index!==undefined && index!==active) select(index);
  });
  region.onchange=()=>{cameraControl.recenter(focus.initialYaw());dirty=true;};
  function toggle(on:boolean) {
    playing=on;
    el("play").textContent=on ? "Pause" : "Play";
  }
  el("play").onclick=()=>toggle(!playing);
  function frameStep(direction:number) {
    cancelSwitch();
    toggle(false);
    impact.cancel();
    for(const [i,person] of roster().entries()) {
      const length=period(movements[person.motion]!);
      const phase=clocks[i]!+direction/(60*length);
      clocks[i]=phase-Math.floor(phase);
      const seconds=elapsed[i]!+direction/60;
      elapsed[i]=seconds<0 ? seconds+length : seconds;
    }
    dirty=true;
  }
  el("step-next").onclick=()=>frameStep(1);
  el("step-back").onclick=()=>frameStep(-1);
  time.oninput=()=>{
    cancelSwitch();
    toggle(false);
    impact.cancel();
    clocks.fill(time.valueAsNumber/1000);
    for(let i=0;i<clocks.length;i++) elapsed[i]=clocks[i]!*period(movements[motionFor(i)]!);
    dirty=true;
  };
  compact.onchange=()=>{
    if(compact.matches && view==="nine") {
      compactTrio=true;
      view="three";
      refresh();
    } else if(!compact.matches && compactTrio) {
      view="nine";
      refresh();
    }
  };
  new ResizeObserver(()=>{dirty=true;}).observe(canvas);
  const main=document.querySelector("main")!;
  const deck=document.querySelector("section")!;
  const sizes=new ResizeObserver(()=>{
    main.style.setProperty("--deck-height",deck.offsetHeight+"px");
    main.style.setProperty("--jump-height",el("jump").offsetHeight+"px");
  });
  sizes.observe(deck);
  sizes.observe(el("jump"));
  const point=new T.Vector3();
  // Compile only visible meshes. A clone of a dressed actor also
  // contains hidden garment cuts, the source eyes, and the atlas.
  const batch=new T.Object3D();
  batch.traverse=visit=>scene.traverseVisible(visit);
  let prepared=-1,displayed=-1;
  function draw() {
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width || !height) return;
    const mapping=motionMap();
    const diagram=showAnatomy || visible.some(i=>!!requested[i]!.surface);
    const quality=cameraSettings.configure(width,height,view,visible.length,diagram);
    // A resize or a texture callback can request a second draw before
    // the first shader links. Rendering that revision would synchronously
    // wait on the GPU and hold up every pending fit behind it.
    const warm=!quality.post && pending.length>0 && renderer.extensions.has("KHR_parallel_shader_compile");
    if(warm && prepared===revision && linking>0) return;
    const staging=warm && prepared!==revision;
    const portrait=view.startsWith("face");
    const move=movements[roster()[active]!.motion]!;
    const seated=view==="one" && ["heels","hero"].includes(move);
    const table=view==="one" && ["cat","table"].includes(move);
    const feet=view==="feet";
    const footroom=running(move) ? 1.66 : walking(move) || ["carry","jump","hero","heels","cat","table"].includes(move) ? 1.21 : .73;
    const stature=actorScale(roster()[active]!)[1];
    const headroom=["raise","hoist","jump"].includes(move);
    const full=table ? 1.24 : seated ? 1.51 : headroom ? 2.44 : 2.13;
    const extent=view==="one" ? full*(.33+.67*stature) : 2.36;
    const overhead=visible.some(i=>["raise","hoist","jump"].includes(movements[motionFor(i)]!));
    const place=placeFor(lighting.value);
    const fullLens=view==="one" && !!place;
    // Fit tall crests above the eyes, using one common scale for a
    // comparison. Keep every face on the same eye line.
    let loft=0,portraitWidth=.265;
    if(portrait) for(const i of visible) {
      const person=requested[i]!;
      const crest=person.style>=mohawkStyle ? crownAllowance(person) : 0;
      loft=Math.max(loft,person.headwear ? hatRoom(person,crest)-.021 : crest-.031);
      if(person.headwear) portraitWidth=Math.max(portraitWidth,hatWidth(person)+.015);
    }
    const studyPerson=requested[active]!;
    const held=view==="detail" && !studyPerson.surface && compatible(move)
      ? handFrame(studyPerson.action,studyPerson.actionSide,region.selectedIndex) : undefined;
    const framing=feet ? Math.max(move==="jump" ? 1.05 : running(move) ? .86 : .396,footroom*height/width) :
      view==="detail" ? held ? held.height*stature*Math.max(1,height/width) : focus.frame(width/height) : portrait ? Math.max(.373+1.16*loft,visible.length*portraitWidth*height/width) :
      Math.max(overhead && visible.length>1 ? 2.57 : extent,visible.length*height/width*(table ? 1.91 : overhead ? 1.81 : 1.1));
    const {span,base}=actors[active]!.transition.frame(fullLens ? framing*1.12 : framing,extent,elapsed[active]!);
    const optics=view==="face" ? cameraSettings.lens(span) : undefined;
    const {yaw,pitch}=cameraControl;
    const closeGround=feet || view==="detail" && (focus.foot() || focus.hand() && onPalms(move));
    const contactView=closeGround ? footShadow(pitch) : undefined;
    const floorVisible=contactView?.floor??(pitch>.019);
    let level:number|undefined;
    const across=span*width/height;
    camera.top=span/2;
    camera.bottom=-span/2;
    camera.left=-across/2;
    camera.right=across/2;
    camera.updateProjectionMatrix();
    // A portrait perspective gives the nose and jaw depth at conversational
    // distance. Comparisons retain the same scale in every column.
    const distance=optics?.distance??(fullLens ? 4.12*stature : 9);
    if(optics || fullLens) {
      portraitLens.aspect=width/height;
      portraitLens.far=Math.max(3.8,distance+2.3);
      portraitLens.fov=2*T.MathUtils.radToDeg(Math.atan(.5*span/distance));
      portraitLens.updateProjectionMatrix();
    }
    const lens=optics || fullLens ? portraitLens : camera;
    cameraControl.frame(lens,pitch,width,height,distance);
    footprint.clear();
    handprint?.clear();
    let matched=false;
    visible.forEach((i,k)=>{
      if(!actors[i]?.slot.visible) return;
      // A compile pass only discovers visible materials. Pose each new
      // actor once. A presentation pass always rebuilds every visible
      // pose, with the latest camera, lighting, and playback state.
      if(staging) {
        if(posed.has(i)) return;
        posed.add(i);
      }
      const {slot,pose,eyes,root,look,model,transition}=actors[i]!;
      const p=applied[i]!, motion=movements[motionFor(i)]!;
      // Pose targets are expressed in the athlete's own studio frame.
      slot.position.setScalar(0);
      slot.rotation.set(0,0,0);
      slot.scale.setScalar(1);
      slot.updateMatrixWorld(true);
      const clock=sync.checked || compare.value ? active : i;

      const shift=kneeShift(p.ratio,motion);
      const clip=captures.get(motion);
      const key=sync.checked || compare.value ? roster()[active]!.headMotion : p.headMotion;
      const gesture=key ? actors[i]!.gestures[key] : undefined;
      const playback=period(motion);
      const oral=!p.surface && p.action ? look.oralPlan.plan(p.action,p.actionSide,motion,playback) : undefined;
      const track=pathFor(model,pose,motion,shift,clip?.distance,look,clip?.seconds,gesture,playback,oral);
      const rig=posesFor(track)!;
      const take={motion,rig,phase:clocks[clock]!,seconds:playback};
      const t=transition.phase(take,elapsed[clock]!,matched && clock===active);
      if(clock===active) matched=true;
      clocks[clock]=take.phase=t;
      const hand=sync.checked || compare.value ? roster()[active]!.gesture : p.gesture;
      pose(motion,sample(motion,t),.86,shift,footingFor(look,track),{gesture:hand,phase:t,broad:!!p.sex});
      gesture?.apply(t,playback);
      settlePose(model,look,rig,t);
      oral?.apply(t);
      const mix=transition.apply(take,elapsed[clock]!);
      if(!portrait && (!mix || mix.amount===1) && (i===active || compare.value)) standingImpact(model,motion,p,impact.events);
      oral?.refresh();
      if(portrait) slot.scale.setScalar(1);
      else slot.scale.set(...actorScale(p));
      const scale=slot.scale.y;
      slot.rotation.y=yaw;
      slot.updateMatrixWorld(true);
      look.study.value=Number(mapping);
      const faceLens=look.move(t,motion,i===active || compare.value ? impact.events : -1,track,playback,{
        oral:oral?.state,seconds:elapsed[clock]!,speaking:speaking(motion),portrait,headMotion:key,cameraPitch:pitch,perspective:lens===portraitLens,
        crowd:quality.crowd,hands:quality.hands,feet:quality.feet,hairQuality:quality.hairQuality,
        preflight:staging ? preflight.signal : undefined,
      },mix);
      if(i===active) impact.update(look.displacements,portrait ? impactScale.set(...actorScale(p)) : slot.scale,look.hairTipShift);
      const x=((k+.5)/visible.length-.5)*across;
      const lift=look.lift();
      let floor:number|undefined;
      if(portrait) {
        point.copy(eyes[0]!.getWorldPosition(new T.Vector3())).lerp(eyes[1]!.getWorldPosition(new T.Vector3()),.5);
        slot.position.copy(point).negate();
        slot.position.x+=x;
        slot.position.y+=.023-.49*loft;
        if(optics) cameraSettings.aim(optics,eyes,slot.position,pitch,actors[i]!.skin!);
      } else if(view==="detail") {
        const target=held && oral ? point.set(0,held.offset,0).applyMatrix4(oral.state.prop).applyMatrix4(model.matrixWorld) :
          actors[i]!.follow(point);
        slot.position.copy(target).negate();
        // The tracking camera centers the joint, even in midair. Transform
        // the floor by the same translation, keeping shoe lift separate.
        if(contactView && (floorVisible || contactView.opacity>0)) floor=slot.position.y-lift;
      } else {
        const center=root.getWorldPosition(point);
        floor=feet ? -.34*span : -Math.min(span,base)*.448;
        // Keep the standing feet planted instead of following the pelvis
        // backwards in a squat. Center the longer floor poses separately.
        const offset=table ? 0 : seated ? -.13*Math.sin(yaw) : 0;
        // Center a sole close-up between the two ankle joints, including
        // when the feet reach behind the body in a kneeling pose.
        let offsetX=offset,offsetZ=table ? center.z : 0;
        if(feet) {
          const feet=actors[i]!.supports.filter(s=>s.joint.name.endsWith("Foot"));
          offsetX=feet.reduce((sum,s)=>sum+s.joint.matrixWorld.elements[12],0)/feet.length;
          offsetZ=feet.reduce((sum,s)=>sum+s.joint.matrixWorld.elements[14],0)/feet.length;
        }
        slot.position.set(x-offsetX,floor+lift,-offsetZ);
      }
      const ground=shadows[i]!;
      ground.visible=floor!==undefined;
      if(floor!==undefined) {
        // Keep contact patches horizontal in the orthographic view. A
        // raised foot loses its patch, even while the other stays planted.
        level=floor;
        const above=contactView?.horizontal??floorVisible;
        ground.position.set(x,floor,above ? 0 : -1);
        ground.rotation.x=above ? -Math.PI/2 : 0;
        const patches=ground.children as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>[];
        const ambient=patches[0]!;
        ambient.scale.set((table ? 1.55 : 1.04)*scale,(above ? .84 : .122)*scale,1);
        ambient.visible=!closeGround;
        ambient.material.opacity=place ? .85 : .58;
        slot.updateMatrixWorld(true);
        const imprint=floorVisible && visible.length===1 && !showAnatomy ? footprint.prepare(floor,scale) : undefined;
        const contacts=quality.crowd ? undefined : look.solePoints(imprint);
        if(imprint && quality.hands && onPalms(motion)) {
          handprint??=floorContact(scene,true);
          look.palms(handprint.prepare(floor,scale));
        }
        actors[i]!.supports.forEach(({joint,height,width,sole},index)=>{
          const patch=patches[index+1]!;
          // Sole samples are in world space and include the shoe's
          // lift. Keep the joint proxy for a crowd, hands and knees.
          const contact=contacts?.[sole];
          if(contact) point.copy(contact);
          else point.setFromMatrixPosition(joint.matrixWorld);
          const gap=contact ? (point.y-floor)/scale : (point.y-floor-lift)/scale-height;
          patch.visible=gap<.095;
          if(!patch.visible) return;
          patch.position.x=point.x-x;
          patch.position.y=above ? -point.z : (-1-point.z)*(contactView?.slope??0);
          const spread=T.MathUtils.smoothstep(gap,0,.084);
          if(contact && above) {
            // Project the long axis from heel to ball. Let the penumbra
            // broaden while the foot leaves the ground.
            const other=contacts![sole^1]!;
            patch.rotation.z=Math.atan2(contact.x-other.x,contact.z-other.z);
            const across=(sole%2 ? .192 : .163)+.114*spread;
            patch.scale.set(across*scale,(.252+.103*spread)*scale,1);
          } else {
            patch.rotation.z=0;
            patch.scale.set(width*scale,(above ? .29 : closeGround ? .019 : .041)*scale,1);
          }
          patch.material.opacity=contact ? (place ? 1 : .84)*(1-spread)**2 :
            (place ? 1 : .78)*(1-T.MathUtils.smoothstep(gap,0,.095));
          if(contactView) patch.material.opacity*=contactView.opacity*(above ? .77 : 1);
        });
      }
      faceLens?.(lens.position);
    });
    illuminate(lighting.value as Lighting,view,visible.length===1,floorVisible ? level : undefined,quality.shadows);
    const altitude=level===undefined ? portrait ? 1.58 : -(actors[active]?.slot.position.y??-1) : -level;
    surroundings.frame(lens,span,altitude,optics);
    if(staging) {
      const ticket=batchId;
      prepared=revision;
      linking++;
      const resume=()=>{
        // A later material can reuse a program that finished before the
        // first outfit. Wait for all programs in this lineup. A canceled
        // lineup cannot wake or block a different one.
        if(ticket===batchId && --linking===0 && pending.length) dirty=true;
      };
      morphs.draw(()=>renderer.compileAsync(batch,lens,scene)).then(resume,resume);
      return;
    }
    // Each visible panel has either consumed its track or solved it
    // locally. Release the batch worker, including any late responses.
    if(!pending.length && !preflight.signal.aborted) preflight.abort();
    morphs.draw(()=>render(scene,lens,quality.post && !diagram && !mapping,
      optics,displayed===revision ? undefined : batch));
    displayed=revision;
  }
  function frame(now:number) {
    const dt=Math.min(.12,Math.max(0,now-last)/1000)*Number(speed.value);
    if(pending.length && !dirty) {
      try {
        prepare(pending.shift()!);
        progress();
      } catch(error) {fail(error);return;}
      dirty=true;
    } else if(playing && !pending.length) {
      for(let i=0;i<clocks.length;i++) {
        const motion=movements[roster()[i]!.motion]!;
        clocks[i]=(clocks[i]!+dt/period(motion))%1;
        elapsed[i]=elapsed[i]!+dt;
      }
      dirty=true;
    }
    impact.advance(dt);
    last=now;
    if(dirty) {
      draw();
      time.value=String(clocks[active]!*1000);
      const clock=clocks[active]!*period(movements[motionFor(active)]!);
      el("clock").textContent=clock.toFixed(2)+" s";
      dirty=false;
    }
    requestAnimationFrame(frame);
  }
  linkDialog(()=>{
    toggle(false);
    impact.pause();
    // A share link represents one reproducible pose on the new clip.
    cancelSwitch();
    dirty=true;
    const params=poseLink(view,active,Number(group.value),Number(people.value),
      roster()[active]!,clocks[active]!,elapsed[active]!);
    for(const control of [lighting,region,duration,speed,...cameraSettings.controls]) params.set(control.id,control.value);
    if(motionMap()) params.set("study","1");
    cameraControl.save(params);
    impact.save(params);
    return params;
  });
  function openPose(hash=location.hash,revisit=false) {
    const shot=readPose(hash);
    if(!shot) return false;
    active=shot.person;
    group.value=String(shot.set);
    people.value=String(shot.cast);
    if(!revisit) roster()[active]=shot.profile;
    view=shot.view;
    compactTrio=false;
    compare.value="";
    sync.checked=showAnatomy=false;
    study.checked=shot.study;
    impact.reset();
    for(const control of [lighting,region,duration,speed,...cameraSettings.controls]) {
      setChoice(control,shot.params.get(control.id)??(control===speed ? "1" : null));
    }
    for(const id of ["direction","kick","kick-target"]) {
      const control=el(id) as HTMLSelectElement;
      setChoice(control,id==="kick-target" ? String(shot.target) : shot.params.get(id)??control.value);
    }
    lightByGroup=!shot.params.has("lighting");
    if(lightByGroup) lighting.value=defaultLight();
    setLight();
    clocks[active]=shot.phase;
    elapsed[active]=shot.seconds>=0 ? shot.seconds : shot.phase*period(movements[roster()[active]!.motion]!);
    toggle(false);
    refresh();
    cameraControl.restore(shot.camera);
    impact.restore(shot.events);
    return true;
  }
  status.textContent="";
  if(!openPose()) refresh();
  window.addEventListener("hashchange",()=>openPose());
  const chooser=el("scene-dialog") as HTMLDialogElement;
  const browse=el("scenes") as HTMLButtonElement;
  const list=el("scene-list");
  for(const [i,s] of scenes.entries()) {
    const card=document.createElement("button");
    card.dataset.scene=s.id;
    const image=document.createElement("span");
    image.style.backgroundPosition=(i%3)*50+"% "+Math.floor(i/3)*50+"%";
    const label=document.createElement("strong");
    label.textContent=s.title;
    const detail=document.createElement("small");
    detail.textContent=s.outfit;
    card.append(image,label,detail);
    card.onclick=()=>{
      chooser.close();
      openPose("#scene="+s.id,true);
      if(!s.pulse && !matchMedia("(prefers-reduced-motion: reduce)").matches) toggle(true);
      canvas.focus({preventScroll:true});
      window.scrollTo(0,0);
    };
    list.append(card);
  }
  browse.onclick=()=>{
    for(const [i,card] of Array.from(list.children).entries()) {
      card.setAttribute("aria-pressed",String(i===active && Number(group.value)===sceneSet));
    }
    chooser.showModal();
  };
  browse.disabled=false;
  toggle(playing);
  document.querySelector("fieldset")!.disabled=false;
  draw();
  requestAnimationFrame(frame);
}
function fail(error:unknown) {
  status.removeAttribute("data-fitting");
  console.error(error);
  status.textContent="Lineup unavailable. ";
  const retry=document.createElement("button");
  retry.textContent="Retry";
  retry.onclick=()=>location.reload();
  status.append(retry);
}
start().catch(fail);
