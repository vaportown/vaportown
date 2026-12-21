import { MathUtils, Vector3 } from "three";
import { piece, type Maker } from "./fitness-sole-pattern";

const {smoothstep:smooth,lerp}=MathUtils;
const {sin,cos,PI}=Math;
const tau=PI*2;
const signed=(u:number,n:number)=>Math.sign(u)*Math.abs(u)**n;

// A moulded footbed, midsole and contact band follow the same oblique
// outline around the toes. Widths and heights are independent so a
// thicker sole never widens the upper or raises the foot inside it.
export function outsole(m:Maker) {
  const {grid,last}=m;
  const {id,open,raised,soleStyle,sport,formal,edge,bed,rise}=last;
  const wedge=id===29;
  const lugged=soleStyle===3 || !soleStyle && (id===10 || id===23 || id===25);
  const lug=lugged ? 4.3 : 0;
  const cup=id===7 ? 6.2 : id===8 ? 12 : open ? id===32 || id===31 || id===39 ? 1.39 : 2.61 : 3.4;
  const layer=id===7 ? piece.cork : formal || raised || last.flat ? piece.wall : piece.foam;
  const wall=raised && !wedge ? last.plate : rise;
  const recess=last.sport ? 2.9 : 1.6;
  const columns=96;
  const lip=(x:number,z:number)=>bed(x,z)+cup*(1+(id===8 ? .69 : .32)*(1-smooth(z,-4,68)));
  const low=(z:number)=>last.bottom(z)+(raised && !wedge ? last.drop : 0)+lug;
  function radial(u:number,v:number,inset=0) {
    const p=edge(v,inset);
    p.x=lerp(3,p.x,u);
    p.z=lerp(90,p.z,u);
    return p;
  }
  grid(18,columns,open ? piece.bed : piece.inner,(u,v)=>{
    const q=radial(u,v,1.46);
    q.y=lerp(bed(q.x,q.z)-.08,lip(q.x,q.z),smooth(u,.859,1));
    return q;
  },{loop:true});
  // Radius on both edges of the contact band. The cork or foam
  // sits above it with a compressed welt under the footbed.
  const thickness=Math.min(5.1,(wall-lug)*.31);
  function section(f:number,offset:number,q:number) {
    const p=edge(q,offset);
    p.y=lerp(lip(p.x,p.z),low(p.z)+thickness,f);
    return p;
  }
  function strip(material:number,rows:number[][],shade=1) {
    grid(rows.length-1,columns,material,(u,v)=>{
      const [offset,f,dy]=rows[Math.round(u*(rows.length-1))]!;
      const p=section(f!,offset!,v);
      p.y+=dy!;
      return p;
    },{loop:true,shade,flex:wedge ? u=>1-rows[Math.round(u*(rows.length-1))]![1]! : undefined});
  }
  strip(open ? piece.bed : piece.edge,[[1.46,0,0],[.53,0,.1],[-.34,0,-.37],[-.53,0,-1.19],[-.39,0,-1.61]]);
  strip(layer,[[-.39,0,-1.61],[-.083,.05,-1.21],[-.24,.17,-.413],[-.57,.41,0],
    [-.76,.76,.12],[-.39,.95,.25],[.046,1,0],[.31,1,-.417]]);
  if(last.canvas || id===8 || sport && id!==12) {
    const at=last.canvas ? .36 : .608;
    strip(piece.accent,[[-.47,at,.93],[-.92,at,.75],[-.92,at,-.76],[-.48,at,-.94]],.89);
  }
  strip(piece.sole,[[.31,1,-.417],[-.31,1,-.53],[-.476,1,-1.064],[-.276,1,-thickness*.73],
    [.21,1,-thickness*.904],[recess,1,-thickness]]);
  grid(18,columns,piece.sole,(u,v)=>{
    const q=radial(1-u,v,recess);
    q.y=low(q.z);
    return q;
  },{loop:true,flex:wedge ? ()=>0 : undefined});
  if(lugged) tread(m,lug);
  if(raised && !wedge) heel(m);
}

function tread({grid,last}:Maker,h:number) {
  // Lugs turn outwards in the forefoot, inwards at heel strike.
  // Each block has a bevel and shares the contact height of its
  // neighbours all the way through the change of rocker slope.
  for(let row=0;row<14;row++) {
    const z=last.back+12+(last.toe-last.back-24)*row/13;
    const width=last.width(z)-7;
    const half=width*.251;
    if(half<3) continue;
    for(let j=0;j<4;j++) {
      const x=last.mid(z)+.5*width*(j-1.5);
      const dir=(j<2 ? -1 : 1)*(z>92 ? 1 : -1);
      grid(4,16,piece.tread,(u,v)=>{
        const f=u<.6 ? 1-.16*u : 4*(1-u)*.884;
        const i=Math.floor(4*u);
        const a=tau*v;
        const dx=f*(half-1.3)*signed(sin(a),.46);
        const dz=f*5.647*signed(cos(a),.48)+dir*.291*dx;
        const t=z+dz;
        return new Vector3(x+dx,last.bottom(t)+[.46+h,h*.45,.43,.0,0][i]!,t);
      },{loop:true});
    }
  }
}

function heel({last,grid}:Maker) {
  const {id,plate,rise}=last;
  const block=id===27 || id===31 || id===39;
  const center=last.sex ? -6 : 2;
  const narrow=block ? id===27 ? 25 : id===39 ? 12.57 : 17 : 5.2;
  const cap=Math.min(7,.177*(rise-plate));
  const columns=36;
  function point(t:number,v:number) {
    const a=tau*v;
    const f=block ? .366 : .889;
    const w=lerp(31,narrow,1-(1-t)**(block ? 1.4 : 3.14));
    const r=lerp(32,block ? narrow*.95 : 6,1-(1-t)**(block ? 1.12 : 2.379));
    const x=5+w*signed(sin(a),f);
    const z=center+11*t+signed(cos(a),f)*r;
    const roof=1-plate-last.drop*smooth(z,2,144);
    const y=lerp(roof,cap-rise,t);
    return new Vector3(x,y,z);
  }
  grid(19,columns,piece.upper,point,{loop:true,level:true});
  grid(4,columns,piece.sole,(u,v)=>{
    const p=point(1,v),w=u===1 ? 0 : u>.61 ? .93 : 1.019;
    p.x=lerp(5,p.x,w);
    p.z=lerp(center+11,p.z,w);
    p.y=-rise+cap*Math.max(0,1-u*1.5);
    return p;
  },{loop:true,level:true,shade:.58});
}
