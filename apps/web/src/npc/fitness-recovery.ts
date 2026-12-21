import { Vector3 } from "three";
import { directions, impactClock, probes } from "./fitness-impact";

const el=(id:string)=>document.getElementById(id)!;

export function recovery(phase:()=>number,pause:()=>void,invalidate:()=>void) {
  const clock=impactClock();
  const panel=el("impact-controls") as HTMLDetailsElement;
  const button=el("impulse") as HTMLButtonElement;
  const direction=el("direction") as HTMLSelectElement;
  const target=el("kick-target") as HTMLSelectElement;
  const strength=el("kick") as HTMLSelectElement;
  const slider=el("recovery") as HTMLInputElement;
  const label=el("recovery-time");
  const clear=el("clear-impact") as HTMLButtonElement;
  const signals=el("signals");
  const tips=el("hair-shift");
  const subtitle=el("signal-label");
  for(const [i,[name]] of directions.entries()) direction.add(new Option(name,String(i)));
  target.add(new Option("Whole body","0"));
  probes.forEach(({name},i)=>target.add(new Option(name,String(i+1))));
  const tmp=new Vector3();
  const probesUI=probes.map(({name,left,right})=>{
    const row=document.createElement("div");
    const number=document.createElement("span");
    const bar=document.createElement("i");
    row.append(name,number,bar);
    signals.append(row);
    return (points:Vector3[],scale:Vector3)=>{
      const mm=(i:number)=>tmp.copy(points[i]!).multiply(scale).length()*1000;
      const distance=Math.max(mm(left),mm(right));
      const next=distance.toFixed(1);
      if(number.textContent!==next) {
        number.textContent=next;
        bar.style.setProperty("--amount",Math.min(100,distance*100/32).toFixed(1)+"%");
      }
    };
  });
  let source="";
  function time() {
    const ms=Math.round(clock.age*1000);
    slider.valueAsNumber=ms;
    label.textContent=ms+" ms";
    clear.disabled=!clock.active.length && !clock.age;
  }
  function cancel() {
    clock.clear();
    time();
    invalidate();
  }
  function strike() {
    clock.strike(Number(direction.value),Number(strength.value),phase(),Number(target.value));
    time();
    invalidate();
  }
  slider.oninput=()=>{
    pause();
    const t=slider.valueAsNumber/1000;
    if(!clock.active.length && !clock.age) strike();
    clock.scrub(t);
    time();
    invalidate();
  };
  panel.ontoggle=invalidate;
  button.onclick=strike;
  clear.onclick=cancel;
  direction.onchange=cancel;
  strength.onchange=cancel;
  target.onchange=cancel;
  return {
    get events(){return clock.active;},
    pause(){clock.scrub(clock.age);},
    cancel,
    save(params:URLSearchParams) {
      params.set("direction",direction.value);
      params.set("kick",strength.value);
      if(target.value!=="0") params.set("kick-target",target.value);
      for(const e of clock.active) params.append("impact",e.age+","+e.phase);
    },
    restore(events:{age:number;phase:number}[]) {
      if(!events.length || panel.hidden || button.disabled) return;
      for(const [i,event] of events.entries()) {
        clock.strike(Number(direction.value),Number(strength.value),event.phase,Number(target.value));
        clock.scrub(event.age-(events[i+1]?.age??0));
      }
      panel.open=true;
      time();
      invalidate();
    },
    reset() {
      strength.value=".44";
      direction.value="0";
      target.value="0";
      panel.open=false;
      cancel();
    },
    configure(key:string,portrait:boolean,enabled:boolean,name:string) {
      // Keep a paused response while switching angles, magnification,
      // wardrobe, or hair on the same performance.
      if(key!==source || !enabled) cancel();
      source=key;
      button.disabled=slider.disabled=!enabled;
      button.title=enabled ? (portrait ? "Move the hair with an impulse" : "") :
        "Choose a motion level or an outfit with hanging fabric";
      subtitle.textContent=name+" · Simulated shift in mm. Paired regions show the larger value. Hair shows the extra shift from the impulse.";
    },
    update(points:Vector3[],scale:Vector3,hairTipShift:number) {
      if(!panel.open || panel.hidden) return;
      for(const update of probesUI) update(points,scale);
      const mm=(hairTipShift*1000).toFixed(1);
      if(tips.textContent!==mm) tips.textContent=mm;
    },
    advance(dt:number) {
      if(!clock.running) return;
      clock.advance(dt);
      time();
      invalidate();
    },
  };
}
