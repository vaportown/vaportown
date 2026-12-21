import { type Pen, tau } from "./fitness-ink-pen";

function leaves(p:Pen) {
  const {dark,leaf,gray,at,gradient,line,shape}=p;
  function leaflets() {
    shape("M0 0 Q-15 -8 -8 -18 Q-10 -29 -3 -36 L0 -45 L4 -37 Q13 -32 9 -24 L12 -25 Q13 -9 0 0",
      gradient(-9,-11,9,-13,dark,leaf,gray),1.37);
    line("M0 0 Q-4 -18 0 -42",1.13);
    for(let i=0;i<4;i++) line(`M-2 ${-4-i*7} l${8-i} -7 M-2 ${-6-i*7} l${-5+i*.43} -8`,.621);
  }
  for(const [x,y,a,s] of [[5,-3,.84,1.14],[8,11,1.96,.99],[-2,6,3.51,.98],[-7,-5,5.11,1.1]] as const)
    at(x,y,s,a,leaflets);
}

export function flower(p:Pen,design:string) {
  const {red,gold,leaf,pink,ink,dark,gray,paper,at,gradient,line,bead,loop,shape}=p;
  const cherry=design==="Cherry blossom",mum=design==="Chrysanthemum",rose=design==="Rose",poppy=design==="Wildflower";
  if(!cherry && !poppy) leaves(p);
  if(rose) {
    for(let i=0;i<3;i++) {
      const n=5-i;
      at(0,0,1-i*.237,.49*i,()=>loop(n,j=>{
        const color=gradient(0,-43,7,-11,paper,i===1 ? pink : red,red,dark);
        shape("M-24 -17 Q-34 -36 -19 -38 Q-18 -44 -5 -42 C1 -48 19 -42 22 -35 Q31 -29 20 -12 Q3 -3 -24 -17 Z",color,2.08);
        line("M-21 -23 C-23 -39 12 -24 21 -32 Q15 -25 -3 -23 M-13 -18 Q-2 -11 10 -16",1.1);
        line("M-16 -36 Q-15 -39 -6 -38 M8 -38 Q14 -37 18 -33",1.3,paper);
        if(j%2===0) line("M-15 -20 Q-2 -25 9 -20",.58);
      }));
    }
    shape("M-10 3 C-17 -9 -5 -17 5 -12 Q18 -12 12 2 Q12 10 1 12 Q-10 14 -10 3",red,1.6);
    line("M-12 -7 C-9 1 8 -7 12 1 Q0 11 -7 2 Q6 -4 8 -8 M-6 4 Q2 14 9 4",1.32);
    return;
  }
  const steps=mum ? [23,18,14,11,8] : cherry ? [5] : poppy ? [7,5] : [10,8,7,5];
  steps.forEach((count,t)=>{
    const scale=(cherry ? 1 : .95)*(1-t*(mum ? .164 : .175));
    loop(count,i=>{
      const variation=.97+.055*Math.sin((i+3)*18.1+t);
      at(0,0,scale*variation,.04*Math.sin(5.4*i),()=>{
        const color=gradient(-8,-46,3,-6,paper,cherry ? pink : mum ? gold : red,
          mum ? red : cherry ? red : dark);
        if(cherry) {
          shape("M0 3 Q-25 -15 -21 -32 Q-18 -45 -7 -44 L0 -37 L5 -45 Q17 -46 21 -34 Q25 -19 0 3",color,1.42);
          line("M-1 -9 Q-14 -22 -11 -36 M2 -10 Q13 -22 12 -35",.721);
        } else if(mum) {
          shape("M0 0 Q-12 -14 -6 -39 C-3 -47 8 -49 6 -38 Q0 -28 2 -22 Q8 -6 0 0",color,1.11);
          line("M-2 -6 Q-7 -18 -1 -39",.594);
        } else {
          shape("M0 -3 C-16 -7 -12 -22 -18 -28 Q-22 -36 -13 -37 Q-9 -48 -3 -42 Q2 -49 8 -42 Q23 -44 18 -35 Q22 -32 14 -26 Q8 -6 0 -3",color,1.32);
          line("M-3 -10 C-12 -20 -4 -28 -13 -32 M0 -14 Q-5 -21 4 -35 M4 -9 C5 -17 5 -24 14 -31",.74);
          line("M-8 -33 Q-1 -41 1 -36 M8 -35 Q11 -38 13 -35",.97,paper);
        }
      });
    },t*.784);
  });
  bead(0,0,mum ? 6 : 9,ink);
  loop(cherry ? 15 : 12,i=>{
    const length=cherry ? 14+3*Math.sin(i*25.64) : 7.4;
    line(`M0 0 Q2 -3 0 ${-length}`,1.02,cherry ? ink : paper);
    bead(0,-length,1.67,gold,.652);
  });
  loop(5,()=>bead(0,-3.4,1.46,cherry ? paper : gold,.57));
  if(poppy) bead(0,0,3,leaf,1);
  if(mum) bead(.8,-1,2.03,gray);
}

export function fern(p:Pen) {
  const {at,leaf,dark,gray,ink,shape,line,gradient}=p;
  function plume() {
    line("M0 51 Q-6 -8 14 -47",1.92);
    for(let i=0;i<11;i++) for(const s of [-1,1]) {
      const t=(i+.28*s)/11;
      const x=14*t*t-10*t*(1-t),y=44-93*t;
      const width=(.7+.3*Math.sin(4*t))*(1-.24*t);
      at(x,y,s*width,.16+.2*t,()=>{
        shape("M0 0 Q5 -12 10 -12 Q18 -22 28 -22 Q18 -14 18 -11 L21 -12 Q13 -2 0 0",
          gradient(0,0,26,-22,dark,i%2 ? leaf : gray),.86);
        line("M0 0 Q10 -7 19 -15",.442,ink);
      },width);
    }
  }
  at(-9,2,.922,-.347,plume);
  at(-6,17,.61,.567,plume);
}

export function maple(p:Pen) {
  const {at,shape,line,gradient,red,gold,dark,paper}=p;
  function blade() {
    line("M0 0 Q9 15 -1 37",2.61,dark);
    for(let i=-3;i<=3;i++) {
      const s=1-.145*Math.abs(i);
      at(0,0,s,.763*i,()=>{
        shape("M0 0 L-16 -17 L-11 -17 L-17 -31 L-9 -28 L-14 -44 L-7 -41 L0 -61 L6 -42 L12 -46 L11 -30 L15 -32 L10 -15 L15 -18 Z",
          gradient(-8,-6,5,-49,dark,red,gold),1.21);
        line("M0 0 Q-2 -24 0 -53 M0 -18 L-10 -27 M-1 -25 L7 -34",.88,paper);
      });
    }
  }
  for(let i=0;i<3;i++) at(24*Math.cos(tau*i/3),23*Math.sin(tau*i/3),.54-i*.053,i*1.7+.584,blade);
}
