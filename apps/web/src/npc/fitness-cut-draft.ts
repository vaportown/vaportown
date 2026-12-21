import { BufferAttribute, BufferGeometry, MathUtils } from "three";
import { pin, type CutChart } from "./fitness-cut-chart";
import { clipLine } from "./fitness-cut-edge";

const tau=2*Math.PI;
const {min,max,sin,cos,abs,PI}=Math;
const {smoothstep:smooth}=MathUtils;
export const frontAngle=(angle:number)=>MathUtils.euclideanModulo(angle+PI,tau)-PI;
export type Station={
  a:number;h:number;d:number;
  tone?:number;metal?:number;motion?:number;rim?:number;clip?:number;
};
type Piece=(u:number,v:number)=>Station;

// The tailor works in the same angular and vertical coordinates as the
// fitting chart. Preserve the original widths and lengths separately as
// material coordinates. Pattern print, topstitch and grain then move
// with the cloth as a bias edge is wrapped around the torso.
export function drafting(chart?:CutChart) {
  const at=pin();
  // The garment below a button or placket can double in radius
  // from neck to chest. Convert a width on the tape to radians at
  // each station so the buttons and woven tape keep their size.
  function radius(a:number,h:number,d:number,nominal=.158) {
    if(!chart) return nominal;
    chart.anchor(a,h,at,false);
    const {x,z}=at.point;
    return max(.061,Math.hypot(x,z-.025)+d);
  }
  const atlas:number[]=[],indices:number[]=[],yarn:number[]=[],finish:number[]=[];
  function sheet(cols:number,rows:number,width:number,height:number,sample:Piece,turned:boolean|"loop"=true) {
    const vertices=(cols+1)*(rows+1),position=new Float32Array(vertices*3);
    const cloth=new Float32Array(vertices*2),edge=new Float32Array(vertices*4);
    const mask=new Float32Array(vertices);
    const triangles:number[]=[];
    let clipping=false;
    for(let r=0;r<=rows;r++) for(let c=0;c<=cols;c++) {
      const u=c/cols,v=r/rows,k=r*(cols+1)+c;
      const q=sample(u,v);
      position[k*3]=q.a;
      position[k*3+1]=q.h;
      position[k*3+2]=q.d;
      cloth[k*2]=u*width;
      cloth[k*2+1]=v*height;
      edge[k*4]=q.tone??1;
      edge[k*4+1]=q.rim??min(width*min(u,1-u),height*min(v,1-v),q.clip??1);
      edge[k*4+2]=q.metal??0;
      edge[k*4+3]=q.motion??1;
      mask[k]=q.clip??1;
      if(mask[k]!<0) clipping=true;
      if(r<rows && c<cols) {
        const j=k+cols+1;
        triangles.push(k,j,k+1,k+1,j,j+1);
      }
    }
    const g=new BufferGeometry().setIndex(triangles)
      .setAttribute("position",new BufferAttribute(position,3))
      .setAttribute("uv",new BufferAttribute(cloth,2))
      .setAttribute("border",new BufferAttribute(edge,4));
    if(clipping && mask.every(x=>x<0)) return;
    const panel=clipping ? clipLine(g,i=>mask[i]!) : g;
    const start=atlas.length/3;
    const p=panel.getAttribute("position"),uv=panel.getAttribute("uv"),b=panel.getAttribute("border");
    for(let i=0;i<p.count;i++) {
      atlas.push(p.getX(i),p.getY(i),p.getZ(i));
      yarn.push(uv.getX(i),uv.getY(i));
      finish.push(b.getX(i),max(0,b.getY(i)),b.getZ(i),b.getW(i));
    }
    const ix=panel.index!.array;
    for(let i=0;i<ix.length;i++) indices.push(start+ix[i]!);
    if(!turned) return;
    // Return the outermost row towards the interlining. This keeps
    // even a bias-cut armhole from ending in a zero-thickness edge.
    const boundary=new Map<number,number>();
    for(let j=0;j<ix.length;j++) {
      const a=ix[j]!,b=ix[j%3===2 ? j-2 : j+1]!;
      if(turned==="loop") {
        const x=uv.getX(a);
        if(x===uv.getX(b) && (x===0 || abs(x-width)<1.e-6)) continue;
      }
      const key=min(a,b)*p.count+max(a,b);
      if(!boundary.delete(key)) boundary.set(key,j);
    }
    const back=new Map<number,number>();
    const slot=(id:number)=>{
      let i=back.get(id);
      if(i===undefined) {
        i=atlas.length/3;back.set(id,i);
        for(const depth of [.00054,.0022]) {
          atlas.push(p.getX(id),p.getY(id),p.getZ(id)-depth);
          yarn.push(uv.getX(id),uv.getY(id));
          finish.push(.61*b.getX(id),.0003,b.getZ(id),b.getW(id));
        }
      }
      return i;
    };
    for(const j of boundary.values()) {
      const a=ix[j]!,b=ix[j%3===2 ? j-2 : j+1]!,l=slot(a),r=slot(b);
      indices.push(start+a,l,start+b,l,r,start+b,l,l+1,r,l+1,r+1,r);
    }
  }
  // End-on buttons have a recessed centre, a raised rim and a shank.
  // A low-profile metal stud uses the same construction without holes.
  function button(a:number,h:number,d:number,r=.0065,tone=.82,metal=.94) {
    const size=radius(a,h,d);
    const radii=[.09,.18,.56,.76,.927,.992,.976,.774,.12];
    const depths=[-.003,.0021,.0031,.00376,.00328,.00241,.0011,.0006,.0005];
    sheet(16,8,tau*r,2*r,(u,v)=>{
      const k=Math.round(v*8),s=u*tau;
      return {a:a+r*radii[k]!*cos(s)/size,h:h+r*radii[k]!*sin(s),d:d+depths[k]!,
        tone:tone*(1+.17*smooth(v,.31,.62)),metal,rim:1};
    },false);
  }
  // A patch pocket stands proud of the garment at its turned mouth.
  function pocket(a:number,h:number,d:number,w=.118,l=.134,flap=true) {
    const half=.5*w/.176;
    sheet(12,12,w,l,(u,v)=>({
      a:a+(2*u-1)*half,h:h-v*l,
      d:d+.0026+.0022*16*u*(1-u)*v*(1-v)+.0013*(1-smooth(v,0,.18)),
      clip:l*(1.049-v)-.019*smooth(abs(2*u-1),.64,1),
      tone:1.016,
    }));
    if(flap) {
      sheet(12,6,w,.049,(u,v)=>({
        a:a+(2*u-1)*half,h:h+.012-v*(.035+.013*sin(PI*u)),
        d:d+.0063+.0016*v,tone:.929,
      }));
      button(a,h-.019,d+.008,.0049);
    }
  }
  function waist(h:number,width:number,d:number,tone=.79) {
    sheet(82,7,1.05,width,(u,v)=>({
      a:tau*u,h:h+width*(.5-v)+.002*sin(2*tau*u+.59),
      d:d+.0017*sin(v*PI)+.00072*cos(3*tau*v-1.17*sin(tau*u)),
      tone,rim:width*min(v,1-v),motion:.33,
    }));
  }
  function hardware(h:number,d:number,a=0) {
    const ring=(u:number,t:number)=>({a:a+.174*max(-1,min(1,1.56*cos(u*tau)))+t*.015*cos(u*tau),
      h:h+.021*max(-1,min(1,1.59*sin(u*tau)))+t*.00225*sin(u*tau)});
    sheet(40,6,.168,.016,(u,v)=>{
      const s=tau*v,pos=ring(u,cos(s));
      return {...pos,d:d+.004+.00225*sin(s),tone:1.29,metal:1,rim:1,motion:.33};
    },false);
    sheet(4,4,.043,.003,(u,v)=>({a:a-.16+.22*u,h:h+.003*(.5-v),d:d+.006,tone:1.29,metal:1,rim:1,motion:.33}));
  }
  function build() {
    const g=new BufferGeometry().setIndex(indices);
    g.setAttribute("chart",new BufferAttribute(Float32Array.from(atlas),3));
    g.setAttribute("cutUV",new BufferAttribute(Float32Array.from(yarn),2));
    g.setAttribute("border",new BufferAttribute(Float32Array.from(finish),4));
    return g;
  }
  return {sheet,button,pocket,waist,hardware,radius,build,get count(){return atlas.length/3;}};
}
export type Drafting=ReturnType<typeof drafting>;
