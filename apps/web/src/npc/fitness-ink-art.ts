import { type Ink, motifs } from "./fitness-ink-presets";
import type { Panel, layout } from "./fitness-ink-map";
import { type Pen, pen, stream, tau } from "./fitness-ink-pen";
import { border, motif } from "./fitness-ink-print";

type Layout=NonNullable<ReturnType<typeof layout>>;
const suites=[
  ["Koi","Breaking wave","Cherry blossom","Peony","Koi","Maple leaves"],
  ["Dragon","Clouds","Chrysanthemum","Maple leaves","Dragon","Peony"],
  ["Peony","Chrysanthemum","Maple leaves","Clouds","Cherry blossom","Wildflower"],
  ["Dagger","Rose","Swallow","Star","Serpent","Heart"],
  ["Fern","Moth","Wildflower","Cherry blossom","Maple leaves","Rose"],
  ["Mandala","Knot","Chrysanthemum","Sacred geometry","Peony","Mandala"],
  ["Sacred geometry","Chevron","Knot","Mandala","Compass","Infinity"],
  ["Sun and moon","Star","Mountain","Moth","Compass","Sun and moon"],
  ["Serpent","Chevron","Moth","Knot","Swallow","Lightning"],
  motifs,
];

function repeat(p:Pen,w:number,x:number,y:number,r:number,draw:()=>void) {
  p.at(x,y,1,0,draw);
  if(x<=r+8) p.at(x+w,y,1,0,draw);
  if(x>=w-r-8) p.at(x-w,y,1,0,draw);
}

// Render the large layout beneath individual marks. An armhole has a
// rounded cap, the upper back is continuous, and the open composition
// leaves an undyed strip on both sides of the sternum.
function layoutMask(panel:Panel) {
  const {start,end,kind}=panel.span!;
  const {w}=panel;
  const mask=new Path2D();
  if(kind==="sleeve" || kind==="leg" || kind==="extension") {
    const cap=kind==="sleeve" ? 64 : 19;
    mask.moveTo(-10,start+cap);
    mask.bezierCurveTo(w*.23,start+cap,w*.25,start,w*.46,start);
    mask.bezierCurveTo(w*.741,start,w*.81,start+cap,w+10,start+cap);
    mask.lineTo(w+10,end-8);
    mask.quadraticCurveTo(w/2,end+7,-10,end-8);
    mask.closePath();
  } else if(kind==="back") {
    mask.addPath(new Path2D("M448 63 C313 28 163 94 217 222 C262 316 241 412 257 496 Q299 636 443 665 Q594 639 640 497 Q628 363 677 211 C721 80 568 21 448 63 Z"));
  } else if(kind==="front") {
    mask.addPath(new Path2D("M27 117 Q120 96 224 49 Q270 60 224 176 C206 247 59 316 32 240 Z M863 117 Q770 96 666 49 Q620 60 666 176 C684 247 831 316 858 240 Z"));
  } else if(kind==="open") {
    mask.addPath(new Path2D("M28 122 C81 116 120 84 164 51 C266 0 364 73 445 64 Q622 31 732 51 Q810 116 862 122 Q848 324 858 473 L855 729 L29 729 L31 444 Q38 203 28 122 Z"));
  } else mask.addPath(new Path2D("M-12 111 C157 106 109 9 286 39 C469 87 529 19 717 51 Q812 126 902 111 L902 725 L-12 725 Z"));
  return mask;
}

// Wind bars extend past either side of the panel by a full period.
// Both ends therefore have the same value and first derivative.
function ground(p:Pen,panel:Panel,choice:Ink,random:()=>number) {
  const {ink,paper,dark,gray,gradient,at,shape,line,fade,bead,c}=p;
  const {w,h}=panel,{start,end}=panel.span!;
  const wide=panel.id===0;
  c.fillStyle=dark;
  fade(.72,()=>c.fillRect(-10,0,w+20,h));
  const n=wide ? 3 : 1;
  const span=w/n;
  const phase=random()*span;
  for(let j=0;j<=Math.ceil((end-start)/42)+1;j++) {
    const y=start+j*42-29;
    const x=(phase+j*span*.196)%span;
    const rise=46+26*random();
    const width=18+16*random();
    for(let i=-2;i<=n;i++) at(x+i*span,y,span/260,0,()=>{
      const curve=`M0 0 C89 ${rise} 171 ${-rise} 260 0`;
      line(curve,width,gradient(0,-23,0,24,dark,ink,dark));
      fade(.632,()=>{
        line(curve,1.67,gray);
        at(0,-4,1,0,()=>line(curve,.714,gray));
        at(0,5,1,0,()=>line(curve,.641,gray));
      });
      // Short tapered strokes follow the wind through the blank areas.
      for(let k=0;k<4;k++) at(4,7+k*1.83,1+.014*k,0,()=>{
        line(`M30 ${.235*rise} Q68 ${.488*rise} 104 ${.107*rise}`,1.18-.21*k,dark);
        line(`M153 ${-.15*rise} Q199 ${-.412*rise} 228 ${-.16*rise}`,1.18-.21*k,gray);
      });
    },1);
  }
  for(let j=0;j<(end-start)/28*n;j++) {
    const x=random()*w,y=start+(end-start)*random(),s=.416+random()*1.1,a=random()*tau;
    repeat(p,w,x,y,38*s,()=>at(0,0,s,a,()=>{
      shape("M-33 -3 Q-17 -31 7 -23 Q37 -26 30 5 Q32 22 14 24 Q7 32 -2 27 Q-18 32 -26 15 Q-39 12 -33 -3",dark,1.82);
      line("M-36 -5 C-25 -17 6 -33 21 -13 C40 13 -5 31 -11 6 C-18 -10 14 -16 15 1 Q15 14 3 11 Q-5 10 0 3",3.46,ink);
      line("M-27 -8 C2 -32 29 -19 22 6 Q16 18 2 16 M-14 8 Q-17 -1 -9 -6",1.37,gray);
      for(let i=0;i<6;i++) bead(-24+i*2.71,19+i,1.53-i*.175,paper);
    }));
  }
  if(choice.inkArt===8) fade(.78,()=>{c.fillStyle=ink;c.fillRect(-10,0,w+20,h);});
}

function compose(p:Pen,panel:Panel,choice:Ink) {
  const {start,end,kind}=panel.span!,{w,id}=panel;
  const random=stream((choice.inkSeed+1)*87+id*79+choice.inkArt*43);
  const set=suites[choice.inkArt]!,mirror=id===3 || id===5 || id===7;
  const sign=mirror ? -1 : 1;
  const next=(n:number)=>set[(n+set.length)%set.length]!;
  const main=choice.inkArt===9 ? next(Math.floor(random()*set.length)) : next(0);
  const flow=choice.inkFlow,connected=flow===0 && choice.inkArt!==9;
  function tattoo(design:string,u:number,v:number,d:number,turn:number,flip=false) {
    const x=u*w,y=start+(end-start)*v,s=d/100;
    repeat(p,w,x,y,d*.719,()=>{
      if(flow===2) {
        p.bead(0,0,d*.511,p.ink);
        p.bead(0,0,d*.49,p.paper);
        p.bead(0,0,d*.456,p.gray);
      }
      const scale=flow===2 ? s*.864 : s;
      p.at(0,0,flip ? -scale : scale,turn,()=>motif(p,design,choice),scale);
    });
  }
  p.clip(layoutMask(panel),()=>{
    if(connected) ground(p,panel,choice,random);
    if(flow===3 || choice.inkArt===9) {
      const n=kind==="extension" ? 1 : id===0 ? 6 : id<4 ? 3 : 4;
      const step=w/n,count=Math.max(1,Math.round((end-start)/step));
      for(let i=0;i<count;i++) for(let j=0;j<n;j++) {
        const x=(j+.5+.5*(i%2))/n;
        tattoo(next(i+j+choice.inkSeed),x,(i+.5)/count,.848*step,(random()-.5)*.836,i%2===1);
      }
      return;
    }
    if(id===0) {
      if(kind!=="back") for(const dir of [-1,1]) {
        const x=.5-dir*.356,v=kind==="front" ? .514 : .22;
        tattoo(next(3),x,v,173,-dir*.54,dir<0);
        if(kind!=="front") {
          tattoo(next(1),x,.51,184,dir*.33,dir<0);
          tattoo(next(2),x,.806,162,dir*.69);
        }
      }
      if(kind==="front") return;
      tattoo(next(3),.337,.244,162,-.452);
      tattoo(next(2),.664,.42,174,.41);
      tattoo(next(1),.47,.743,294,-.19);
      tattoo(next(5),.676,.742,132,.704);
      tattoo(main,.497,.37,378,.145+(random()-.5)*.37);
    } else if(kind==="extension") tattoo(next(2),.5,.5,111,.21*sign);
    else {
      const length=end-start;
      const width=Math.min(w*.72,length*.704);
      // Interleave secondary art on the biceps, back of the arm and
      // inner forearm, with one or two large pieces on the outside.
      for(let i=0;i<4;i++) {
        const x=(.597*(i+1)+.351*random())%1;
        tattoo(next(i+2),x,.168+i*.21,width*(.42+.264*random()),sign*(random()-.5)*1.22,i%2===0);
      }
      if(length>372) {
        tattoo(next(1),.443+sign*.035,.772,width*.936,-sign*.27,mirror);
        tattoo(next(3),.73,.562,width*.66,sign*.73);
        tattoo(next(2),.075,.68,width*.671,-.36*sign);
      }
      tattoo(main,.494-sign*.021,length>372 ? .32 : .546,width,sign*(random()-.486)*.81,mirror);
    }
  });
}

export function printSheet(choice:Ink,layout:Layout) {
  const canvas=document.createElement("canvas");
  canvas.width=layout.width;
  canvas.height=layout.height;
  const c=canvas.getContext("2d")!;
  const brushes=new Map<number,Pen>();
  function brush(id:number) {
    let out=brushes.get(id);
    if(!out) brushes.set(id,out=pen(c,choice,id));
    return out;
  }
  const p=brush(choice.inkPalette);
  c.scale(layout.scale,layout.scale);
  for(const {panel,x,y} of layout.tiles) {
    const {w,h}=panel;
    c.save();
    c.translate(x,y);
    c.beginPath();
    c.rect(-8,0,w+16,h);
    c.clip();
    if(panel.span) compose(p,panel,choice);
    for(const mark of panel.marks) {
      const pen=brush(mark.palette),d=mark.diameter;
      if(mark.design.endsWith("band")) {
        pen.at(0,mark.y,1,0,()=>border(pen,mark.design,w,d,mark.angle,mark.x));
      } else repeat(pen,w,mark.x,mark.y,.746*d,()=>{
        pen.at(0,0,d/100,mark.angle,()=>motif(pen,mark.design,choice));
      });
    }
    c.restore();
  }
  return canvas;
}
