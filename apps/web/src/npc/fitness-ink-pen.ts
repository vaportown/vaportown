import type { Ink } from "./fitness-ink-presets";

type Color=string|CanvasGradient|CanvasPattern;
type Form=string|Path2D;
const palettes=[
  ["#101d21","#394949","#9a9e90","#e5dbb9","#455454","#c7bfa7","#727d76","#a5ac98"],
  ["#12171b","#393c43","#aba9a3","#f4ebe0","#6b6a69","#c9bfb3","#48484a","#9ea1a2"],
  ["#121d38","#294464","#6e9cbb","#ebdcc1","#245f98","#bbad91","#3d6582","#99c4cc"],
  ["#3c1819","#773131","#c67a5f","#fee3b3","#c33127","#e99451","#8e3026","#d89e8e"],
  ["#171923","#263d4c","#719598","#f4dca4","#c84428","#e8973b","#236969","#d67a5c"],
  ["#1a142d","#333052","#9bb0b7","#f5dcc1","#c82141","#e9af44","#147061","#8873b3"],
  ["#122b28","#234740","#90a884","#f9dea0","#ab374b","#d9793a","#427547","#e69397"],
  ["#311f16","#594535","#ba8d60","#f7e2bb","#895236","#df9b58","#605a31","#b38262"],
  ["#081d2d","#293947","#8299a7","#e8dbbd","#1c4770","#a7bace","#365765","#97ada6"],
  ["#30142c","#422448","#a4788a","#efd3ba","#892250","#c45655","#574979","#d682a8"],
] as const;
export const tau=2*Math.PI;
export function stream(seed:number) {
  let x=(seed+1)*21841;
  return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};
}

function screen(c:CanvasRenderingContext2D,dot:boolean,color:string) {
  const tile=document.createElement("canvas");
  tile.width=tile.height=24;
  const b=tile.getContext("2d")!;
  b.fillStyle=b.strokeStyle=color;
  if(dot) {
    for(const [x,y] of [[6,6],[18,18]]) {
      b.beginPath();b.arc(x!,y!,4.95,0,tau);b.fill();
    }
  } else {
    b.lineWidth=3;
    for(let i=-12;i<=24;i+=12) {
      b.beginPath();b.moveTo(i,0);b.lineTo(i+24,24);b.stroke();
    }
  }
  const pattern=c.createPattern(tile,"repeat")!;
  pattern.setTransform(new DOMMatrix().scale(.159));
  return pattern;
}

// Coordinates inside a motif cover about 100 drawing units. Fill,
// outline and texture stay separate so a single contour can be
// rendered as fine linework, shaded color, or solid black ink.
export function pen(c:CanvasRenderingContext2D,p:Ink,index=p.inkPalette) {
  const [ink,dark,gray,paper,red,gold,leaf,pink]=palettes[index]!;
  const style=p.inkLine;
  const weight=[1,.672,1.47,.847,.79,.71,1.18][style]!;
  const wash=style===5,fine=style===1,solid=style===6;
  const shade=style===3 || style===4 ? screen(c,style===4,ink) : undefined;
  const paths=new Map<string,Path2D>();
  function path(d:Form) {
    if(typeof d!=="string") return d;
    const known=paths.get(d);
    if(known) return known;
    const a=new Path2D(d);
    paths.set(d,a);
    return a;
  }
  function at(x:number,y:number,s:number,angle:number,draw:()=>void,sy=s) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.scale(s,sy);
    draw();
    c.restore();
  }
  function fade(alpha:number,draw:()=>void) {
    const opacity=c.globalAlpha;
    c.globalAlpha=opacity*alpha;
    draw();
    c.globalAlpha=opacity;
  }
  function clip(d:Form,draw:()=>void) {
    c.save();
    c.clip(path(d));
    draw();
    c.restore();
  }
  function line(d:Form,w=1,color:Color=ink) {
    c.lineWidth=w*weight;
    c.strokeStyle=color;
    c.stroke(path(d));
  }
  function shape(d:Form,color:Color,w=1.47,stroke:Color=ink) {
    const f=path(d);
    const key=color===paper || color===ink;
    const alpha=c.globalAlpha;
    if(!key) c.globalAlpha*=fine ? .215 : wash ? .76 : shade ? .61 : 1;
    c.fillStyle=solid && !key ? ink : color;
    c.fill(f);
    if(shade && !key) {
      c.globalAlpha=alpha*.87;
      c.fillStyle=shade;
      c.fill(f);
    }
    c.globalAlpha=alpha;
    if(w>0) line(f,w,solid && !key && w<1.3 ? paper : stroke);
  }
  function oval(x:number,y:number,rx:number,ry=rx,a=0) {
    const d=new Path2D();
    d.ellipse(x,y,rx,ry,a,0,tau);
    return d;
  }
  function bead(x:number,y:number,r:number,color:Color=ink,w=0) {
    shape(oval(x,y,r),color,w);
  }
  function gradient(x:number,y:number,a:number,b:number,...colors:string[]) {
    const g=c.createLinearGradient(x,y,a,b);
    colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));
    return g;
  }
  function loop(n:number,draw:(i:number)=>void,start=0) {
    for(let i=0;i<n;i++) at(0,0,1,start+tau*i/n,()=>draw(i));
  }
  c.lineJoin=c.lineCap="round";
  return {c,ink,dark,gray,paper,red,gold,leaf,pink,at,clip,fade,bead,line,oval,gradient,shape,loop};
}
export type Pen=ReturnType<typeof pen>;
