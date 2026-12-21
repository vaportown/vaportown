import { stream } from "./fitness-ink-pen";

// Paint an opaque, black-ground separation. Each primary stores the
// fractional coverage of a separate ink. Black restores the garment.
// Linear filtering and mipmaps commute with recolouring these masks.
export const ground="#000",A="#f00",B="#0f0",C="#00f",inks=[A,B,C];
export const tau=2*Math.PI;
export function printPen(c:CanvasRenderingContext2D,seed:number) {
  const random=stream(seed^0x3f240c);
  const size=c.canvas.width;
  c.fillStyle=ground;
  c.fillRect(0,0,size,size);
  c.setTransform(size*.001,0,0,size*.001,0,0);
  c.lineCap="round";
  c.lineJoin="round";
  function at(x:number,y:number,s:number,r:number,draw:()=>void,sy=s) {
    c.save();
    c.translate(x,y);
    if(r) c.rotate(r);
    c.scale(s,sy);
    draw();
    c.restore();
  }
  const box=(x:number,y:number,w:number,h:number,color=A)=>{
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  };
  function path(p:Path2D|string,fill?:string|undefined,pen?:string|undefined,width=4) {
    const d=typeof p==="string" ? new Path2D(p) : p;
    if(fill) {c.fillStyle=fill;c.fill(d);}
    if(pen) {c.lineWidth=width;c.strokeStyle=pen;c.stroke(d);}
  }
  function line(x:number,y:number,u:number,v:number,color=A,width=4) {
    const d=new Path2D();
    d.moveTo(x,y);
    d.lineTo(u,v);
    path(d,undefined,color,width);
  }
  function oval(x:number,y:number,r:number,color=A,h=r,tilt=0) {
    c.fillStyle=color;
    c.beginPath();
    c.ellipse(x,y,r,h,tilt,0,tau);
    c.fill();
  }
  function ring(x:number,y:number,r:number,pen=A,width=5,begin=0,end=tau) {
    c.beginPath();
    c.arc(x,y,r,begin,end);
    c.lineWidth=width;
    c.strokeStyle=pen;
    c.stroke();
  }
  function star(x:number,y:number,r:number,arms:number,inside:number,fill:string,turn=0) {
    const d=new Path2D();
    for(let i=0;i<2*arms;i++) {
      const a=turn+Math.PI*i/arms,w=i%2 ? r*inside : r;
      d.lineTo(x+w*Math.cos(a),y+w*Math.sin(a));
    }
    d.closePath();
    path(d,fill);
  }
  // Draw one authored unit and wrap its bleed into adjacent repeats.
  // The same seed must describe the part on both sides of a tile edge.
  function tile(x:number,y:number,r:number,draw:()=>void) {
    for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++) {
      const u=x+1000*i,v=y+1000*j;
      if(u+r>0 && v+r>0 && u-r<1000 && v-r<1000) at(u,v,1,0,draw);
    }
  }
  return {c,seed,random,at,box,path,line,oval,ring,star,tile};
}
export type PrintPen=ReturnType<typeof printPen>;
