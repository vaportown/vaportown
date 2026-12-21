import type { FitRow } from "./fitness-measure";
import { canChooseBra } from "./fitness-underwear";
import type { Profile } from "./roster";

type Fit={profile:Profile;name:string;look:{measure:(p:Profile)=>FitRow[];bustLift:number}};

const mm=(value:number)=>Math.round(value*1000);
function cm(value:number,signed=false) {
  const units=mm(value);
  const sign=units<0 ? "−" : signed && units>0 ? "+" : "";
  return sign+(Math.abs(units)/10).toFixed(1);
}
function room(row?:FitRow) {
  return row?.worn===undefined ? "n/a" : cm((mm(row.worn)-mm(row.body))/1000,true);
}

// Wait for the fitted meshes, including all preview slots. Opening a new
// comparison discards the previous set before a later frame can read it.
export function sizeTable() {
  const box=document.createElement("details");
  box.id="fit-measurements";
  const toggle=document.createElement("summary");
  toggle.textContent="Measurements in cm";
  const output=document.createElement("div");
  output.setAttribute("aria-live","polite");
  output.setAttribute("aria-atomic","true");
  box.append(toggle,output);
  const cache=new WeakMap<Profile,FitRow[]>();
  let choices:Fit[]=[];
  function draw() {
    if(!box.open || box.hidden || !choices.length) return;
    const table=document.createElement("table");
    const compared=choices.length>1;
    const headings=compared ? choices.map(q=>q.name) : ["Body","Garment","Room"];
    const header=table.createTHead().insertRow();
    for(const label of [compared ? "Room" : "Site",...headings]) {
      const th=document.createElement("th");
      th.scope="col";
      th.textContent=label;
      header.append(th);
    }
    const body=table.createTBody();
    function line(label:string,values:string[]) {
      const row=body.insertRow();
      const th=document.createElement("th");
      th.scope="row";
      th.textContent=label;
      row.append(th);
      for(const text of values) row.insertCell().textContent=text;
    }
    const reports=choices.map(({profile,look})=>{
      const saved=cache.get(profile);
      if(saved) return saved;
      const rows=look.measure(profile);
      cache.set(profile,rows);
      return rows;
    });
    for(const row of reports[0]!) {
      if(compared) line(row.site,reports.map(list=>room(list.find(q=>q.site===row.site))));
      else line(row.site,[cm(row.body),row.worn===undefined ? "n/a" : cm(row.worn),room(row)]);
    }
    const content:HTMLElement[]=[table];
    if(choices.every(({profile})=>canChooseBra(profile))) {
      const lifts=choices.map(({look})=>cm(look.bustLift,true));
      if(compared) line("Bust lift",lifts);
      else {
        const lift=document.createElement("p");
        lift.className="fit-lift";
        lift.textContent="Bust lift "+lifts[0]+" cm from the unsupported pose.";
        content.push(lift);
      }
    }
    const note=document.createElement("p");
    note.textContent="Room is garment circumference minus body circumference in the standing pose. The tape follows exposed skin across openings. Seams can limit the change. Measurements exclude outer layers and trim.";
    content.push(note);
    output.replaceChildren(...content);
  }
  box.ontoggle=draw;
  return {
    box,
    show(enabled:boolean) {
      choices=[];
      box.hidden=!enabled;
      if(box.open) output.replaceChildren();
    },
    set(items:Fit[]) {
      choices=items;
      draw();
    },
  };
}
