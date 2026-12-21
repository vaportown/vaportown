import { type Ink, marksFor } from "./fitness-ink-presets";

// All distances are millimetres on the neutral mesh. The back and the
// outsides of the limbs occupy the middle of their charts. Their hidden
// edges meet at the sternum and on the inner arm or leg, respectively.
export const sheet=[
  [890,710],[338,156],[254,690],[254,690],[405,933],[405,933],[145,224],[145,224],
] as const;
export type Span={start:number;end:number;kind:"sleeve"|"leg"|"front"|"back"|"open"|"closed"|"extension"};
export type Stamp=ReturnType<typeof marksFor>[number] & {x:number;y:number;diameter:number};
export type Panel={id:number;w:number;h:number;marks:Stamp[];span?:Span};

function place(site:string) {
  const right=site.startsWith("Right"),q=right ? -1 : 1;
  function trunk(x:number,y:number,size:number){return [0,x,y,size] as const;}
  function neck(x:number,y:number,size:number){return [1,x,y,size] as const;}
  function arm(x:number,y:number,size:number){return [right ? 3 : 2,.5+q*x,y,size] as const;}
  function leg(x:number,y:number,size:number){return [right ? 5 : 4,.5+q*x,y,size] as const;}
  switch(site.replace(/^(Left|Right) /,"").toLowerCase()) {
    case "shoulder":return arm(-.055,100,76);
    case "upper arm":return arm(-.017,208,94);
    case "forearm":return arm(-.058,430,94);
    case "wrist":return arm(-.078,531,46);
    case "hand":return arm(0,619,53);
    case "upper back":return trunk(.5,170,168);
    case "lower back":return trunk(.5,495,126);
    case "spine":return trunk(.5,289,117);
    case "shoulder blade":return trunk(.5-q*.109,193,95);
    case "nape":return neck(.5,74,54);
    case "neck":return neck(.5-q*.239,81,48);
    case "throat":return neck(0,91,49);
    case "collarbone":return trunk(.085*q,124,78);
    case "chest":return trunk(0,171,140);
    case "ribs":return trunk(.193*q,323,101);
    case "stomach":return trunk(0,406,102);
    case "hip":return trunk(.154*q,506,98);
    case "thigh":return leg(-.17,251,132);
    case "knee":return leg(-.25,453,96);
    case "calf":return leg(.204,612,122);
    case "shin":return leg(-.25,605,107);
    case "ankle":return leg(-.02,801,59);
    case "foot":return [right ? 7 : 6,.5,113,65] as const;
    default:throw Error("Unknown tattoo location");
  }
}

export function plan(p:Ink) {
  const list=new Map<number,Panel>();
  function panel(id:number) {
    let out=list.get(id);
    if(!out) {
      const [w,h]=sheet[id]!;
      out={id,w,h,marks:[]};
      list.set(id,out);
    }
    return out;
  }
  function span(id:number,kind:Span["kind"],start:number,end:number) {
    panel(id).span={kind,start,end};
  }
  const k=p.ink;
  if(k>=10) span(0,k===10 || k===12 ? "back" : k===11 ? "front" : k<=14 ? "open" : "closed",
    31,k===11 ? 284 : 704);
  for(const side of [0,1]) {
    if(k===1+side || k===3 || k===4+side || k===6 || k>=12)
      span(2+side,"sleeve",13,k===4+side ? 277 : k===6 || k===12 ? 437 : k===16 ? 654 : 551);
    if(k===7+side || k===9 || k>=14) span(4+side,"leg",k>=14 ? 21 : 125,k===16 ? 924 : 827);
    if(k===16) span(6+side,"extension",23,189);
  }
  for(const mark of marksFor(p)) {
    const [id,center,along,size]=place(mark.site);
    const tile=panel(id),{w,h}=tile;
    const shift=[0,-.127,.127,.5,.25,0,0][mark.offset]!;
    const lateral=mark.site.startsWith("Right") ? -1 : 1;
    const angle=center+shift*lateral;
    const x=w*(angle-Math.floor(angle));
    const y=Math.max(15,Math.min(h-15,along+(mark.offset===5 ? -size*.41 : mark.offset===6 ? size*.41 : 0)));
    tile.marks.push({...mark,x,y,diameter:Math.min(size*mark.size,w*.78)});
  }
  return Array.from(list.values());
}

// Try the lower left corner of each space below or beside a placed
// rectangle. Eight fixed chart sizes keep the search bounded. At the
// overview, two to four texels cover a millimetre of drawn line.
export function layout(panels:Panel[]) {
  if(!panels.length) return;
  const order=panels.slice().sort((a,b)=>b.h-a.h || b.w-a.w || a.id-b.id);
  const gap=10;
  let best=Infinity,out:{width:number;height:number;scale:number;tiles:{panel:Panel;x:number;y:number}[]}|undefined;
  for(const limit of [440,584,711,830,932,1150,1250,1480,1775,2150]) {
    const tiles:{panel:Panel;x:number;y:number}[]=[];
    let width=0,height=0;
    for(const panel of order) {
      let x=0,y=Infinity;
      for(const xx of [gap,...tiles.map(t=>t.x+t.panel.w+2*gap)]) {
        if(xx+panel.w+gap>limit) continue;
        let row=gap;
        for(const t of tiles)
          if(t.x+t.panel.w+2*gap>xx && xx+panel.w+2*gap>t.x) row=Math.max(row,t.y+t.panel.h+2*gap);
        if(row<y){x=xx;y=row;}
      }
      if(!Number.isFinite(y)) break;
      tiles.push({panel,x,y});
      width=Math.max(width,x+panel.w+gap);
      height=Math.max(height,y+panel.h+gap);
    }
    const score=height*width+.042*Math.max(width,height)**2;
    if(tiles.length!==order.length || score>=best) continue;
    const scale=Math.min(5.5,2560/Math.max(width,height),Math.sqrt(4100000/(width*height)));
    best=score;
    out={width:Math.ceil(width*scale),height:Math.ceil(height*scale),scale,tiles};
  }
  return out;
}
