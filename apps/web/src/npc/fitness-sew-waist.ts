import type { BufferGeometry, Vector3 } from "three";
import { deformationField } from "./fitness-fit";

type Position=ReturnType<BufferGeometry["getAttribute"]>;
type Pin={id:number;gain:number};

// Broad, flat regions have many near-identical contacts. For a group
// view, sample one real point near each cell centre, then transport its
// displacement through all the original vertex weights. Sewing detail
// is retained on the draw mesh and does not multiply contact queries.
function contacts(p:Position,pins:Pin[],spacing:number) {
  const samples:Pin[]=[],slots=new Map<number,number>();
  const scores:number[]=[];
  const index=new Uint32Array(pins.length);
  for(let i=0;i<pins.length;i++) {
    const pin=pins[i]!,id=pin.id;
    const x=p.getX(id)/spacing,y=p.getY(id)/spacing,z=p.getZ(id)/spacing;
    const a=Math.round(x),b=Math.round(y),c=Math.round(z);
    const key=a+1024*(b+1024*c);
    let slot=slots.get(key);
    if(slot===undefined) {
      slot=slots.size;
      slots.set(key,slot);
      scores.push(Infinity);
    }
    const d=(x-a)**2+(y-b)**2+(z-c)**2;
    if(d<scores[slot]!) {
      samples[slot]=pin;
      scores[slot]=d;
    }
    index[i]=slot*3;
  }
  return {samples,index};
}

export function waistField(p:Position,pins:Pin[],scratch:Vector3) {
  const cell=.035;
  const at=new Uint32Array(pins.length*8),mix=new Float32Array(at.length);
  const {bind,nodes}=deformationField(cell,at,mix);
  const data=p.array;
  // When a seated lap lifts the hem, the upper release crosses the
  // abdomen. Keep its slope continuous at full support. A hard clamp
  // pulls a single course up against the next one in a deep bend.
  const anchor=Float32Array.from(pins,({id,gain:w})=>p.getY(id)>1.044 ? w*(2-w) : Math.min(1,2*w));
  for(let j=0;j<pins.length;j++) bind(scratch.fromBufferAttribute(p,pins[j]!.id),j);
  const inverse=new Float32Array(nodes.length),shift=new Float32Array(3*nodes.length);
  const from:number[]=[],to:number[]=[],bias:number[]=[];
  for(let i=0;i<nodes.length;i++) {
    const a=nodes[i]!;
    inverse[i]=1/Math.max(.00001,a.mass);
    for(const j of a.near) {
      const b=nodes[j]!;
      from.push(3*i);
      to.push(3*j);
      bias.push((b.mass+.2)/(a.mass+b.mass+.4));
    }
  }
  const dense={samples:pins,index:Uint32Array.from(pins,(_,i)=>3*i)};
  const grouped=contacts(p,pins,.032);
  const displacements=new Float32Array(3*pins.length);
  function scatter(crowd:boolean) {
    const ids=(crowd ? grouped : dense).index;
    shift.fill(0);
    for(let i=0;i<ids.length;i++) {
      const j=ids[i]!;
      const x=displacements[j]!,y=displacements[j+1]!,z=displacements[j+2]!;
      if(x===0 && y===0 && z===0) continue;
      for(let k=i*8;k<i*8+8;k++) {
        const id=at[k]!,w=mix[k]!;
        shift[id]=shift[id]!+x*w;
        shift[id+1]=shift[id+1]!+y*w;
        shift[id+2]=shift[id+2]!+z*w;
      }
    }
    for(let i=0;i<inverse.length;i++) {
      const q=i*3,w=inverse[i]!;
      shift[q]=shift[q]!*w;
      shift[q+1]=shift[q+1]!*w;
      shift[q+2]=shift[q+2]!*w;
    }
    // Limit displacement gradients across the seam. A common motion
    // field keeps buttons and piping on the patch underneath them.
    const limit=cell*.368;
    for(let pass=0;pass<(crowd ? 2 : 3);pass++) for(let i=0;i<from.length;i++) {
      const a=from[i]!,b=to[i]!;
      const x=shift[a]!-shift[b]!,y=shift[a+1]!-shift[b+1]!,z=shift[a+2]!-shift[b+2]!;
      const square=x*x+y*y+z*z;
      if(square<limit*limit) continue;
      const scale=1-limit/Math.sqrt(square),w=scale*bias[i]!;
      shift[a]=shift[a]!-x*w;
      shift[a+1]=shift[a+1]!-y*w;
      shift[a+2]=shift[a+2]!-z*w;
      shift[b]=shift[b]!+x*(scale-w);
      shift[b+1]=shift[b+1]!+y*(scale-w);
      shift[b+2]=shift[b+2]!+z*(scale-w);
    }
    transport();
  }
  function transport() {
    for(let i=0;i<pins.length;i++) {
      let x=0,y=0,z=0;
      for(let j=i*8;j<i*8+8;j++) {
        const k=at[j]!,w=mix[j]!;
        x+=shift[k]!*w;
        y+=shift[k+1]!*w;
        z+=shift[k+2]!*w;
      }
      const support=anchor[i]!;
      const id=pins[i]!.id*3;
      data[id]=data[id]!+support*x;
      data[id+1]=data[id+1]!+support*y;
      data[id+2]=data[id+2]!+support*z;
    }
  }
  // Individual projections can push the inside and outside of a
  // turned edge to opposite sides of a lap fold. Carry the strongest
  // contacts through the same deformation field as the waist. Project
  // each nearby node on its supporting half-space, then extend from
  // loaded to unloaded nodes, limiting the displacement gradient.
  function press() {
    shift.fill(0);
    let active=false;
    for(let i=0;i<pins.length;i++) {
      const j=i*3,x=displacements[j]!,y=displacements[j+1]!,z=displacements[j+2]!;
      const d=x*x+y*y+z*z;
      if(d<1e-14) continue;
      active=true;
      const release=.003/Math.sqrt(d);
      for(let k=i*8;k<i*8+8;k++) {
        const a=at[k]!;
        const t=1-release*(1-mix[k]!)-(x*shift[a]!+y*shift[a+1]!+z*shift[a+2]!)/d;
        if(t<=0) continue;
        shift[a]=shift[a]!+t*x;
        shift[a+1]=shift[a+1]!+t*y;
        shift[a+2]=shift[a+2]!+t*z;
      }
    }
    if(!active) return;
    const limit=cell*.435;
    for(let pass=0;pass<4;pass++) for(let i=0;i<from.length;i++) {
      const a=from[i]!,b=to[i]!;
      const x=shift[a]!-shift[b]!,y=shift[a+1]!-shift[b+1]!,z=shift[a+2]!-shift[b+2]!;
      const d=x*x+y*y+z*z;
      if(d<=limit*limit || x*shift[a]!+y*shift[a+1]!+z*shift[a+2]!<d*.5) continue;
      const t=1-limit/Math.sqrt(d);
      const bias=.076*t;
      shift[a]=shift[a]!-bias*x;
      shift[a+1]=shift[a+1]!-bias*y;
      shift[a+2]=shift[a+2]!-bias*z;
      shift[b]=shift[b]!+(t-bias)*x;
      shift[b+1]=shift[b+1]!+(t-bias)*y;
      shift[b+2]=shift[b+2]!+(t-bias)*z;
    }
    transport();
  }
  return {dense,grouped,displacements,scatter,press};
}
