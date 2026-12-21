import { type Pen, tau } from "./fitness-ink-pen";

function roseWindow(p:Pen) {
  const {loop,line,ink,dark,gold,gray,paper,at,shape,bead,oval}=p;
  loop(16,i=>{
    shape("M0 -48 Q3 -42 8 -35 Q2 -30 0 -21 Q-8 -36 -7 -35 Q-3 -39 0 -48",i%2 ? gray : dark,1.01);
    line("M0 -43 L4 -36 L0 -31 L-4 -36 Z",.71,paper);
    bead(0,-36.5,1.51,gold);
    bead(0,-49,.866,ink);
  });
  loop(12,()=>{
    line("M0 -39 Q3 -32 8 -29 Q12 -16 0 -9 Q-12 -16 -8 -29 Q-4 -31 0 -39",3.19);
    shape("M0 -36 Q2 -30 7 -28 Q11 -18 0 -10 Q-10 -19 -7 -28 Q-2 -30 0 -36",paper,.59);
    shape("M0 -31 Q9 -21 0 -15 Q-9 -21 0 -31",dark,.873);
    bead(0,-23,1.85,gold);bead(0,-27,.734,paper);
    for(let i=0;i<4;i++) at(0,-33+i*2,1,.19*i,()=>bead(4.28,-1,.43));
  },.114);
  bead(0,0,16,gold,1.61);
  loop(8,()=>{
    shape(oval(0,-7,3.68,7.03),dark,.874);
    line("M0 -11 L0 -7",.84,paper);
  });
  bead(0,0,5,paper,1.84);bead(0,0,2.61,ink);
}

export function geometry(p:Pen,design:string) {
  const {ink,dark,gold,red,paper,at,shape,line,loop,bead,oval,gradient,clip,fade}=p;
  const circle=(r:number)=>oval(0,0,r);
  switch(design) {
    case "Mandala":return roseWindow(p);
    case "Sacred geometry":{
      const hex="M0 -43.3 L37.5 -21.65 L37.5 21.65 L0 43.3 L-37.5 21.65 L-37.5 -21.65 Z";
      line(circle(49),1.2);line(circle(46.4),.642);
      clip(hex,()=>loop(6,()=>{
        line(oval(0,24,23.96),1.14,dark);
        line("M0 0 L38 22 L38 -22 Z",.81);
        line(oval(0,42,10),.88);
      }));
      line(hex,1.46);
      at(0,0,.58,tau/12,()=>line(hex,2.864,ink));
      loop(6,()=>{bead(0,43.3,2.45,gold,1.19);bead(0,24.6,2.31);bead(0,16,1);});
      bead(0,0,4.3,gold,1.34);
      break;
    }
    case "Mountain":{
      const edge=circle(43);
      clip(edge,()=>{
        bead(9,-14,15,red);
        for(let i=0;i<17;i++) line(`M-40 ${-28+i*2.53} h78`,.438,dark);
        shape("M-50 24 L-35 -3 L-32 0 L-21 -12 L-16 -6 L-7 -26 L9 -9 L14 -12 L23 -2 L26 -5 L49 25 L41 47 L-40 47 Z",paper,1.72);
        shape("M-7 -25 L-6 -15 L-10 -10 L-7 -8 L-15 11 L-4 3 L2 9 L9 -8 Z",dark,1);
        shape("M14 -12 L9 -2 L11 0 L10 9 L21 -2 Z",ink,.71);
        line("M-34 -1 L-24 9 L-18 1 M-20 -9 L-14 -2 M-3 14 L12 9 L15 5 L29 9 L34 7",1.14);
        for(let j=0;j<19;j++) at(-42+4.54*j,19+6*Math.sin(j*.36),.52+.3*Math.cos(j*2.427),0,()=>{
          shape("M0 -15 L-4 -6 L-1 -7 L-6 1 L-2 0 L-8 8 L-2 8 L-1 15 L1 15 L2 8 L9 8 L2 -2 L5 -1 L1 -8 L4 -7 Z",ink,.68);
        });
        for(let j=0;j<8;j++) line(`M-32 ${25+j*2.79} l${24+j*3.6} -1.71`,1.03);
      });
      line(edge,1.91);
      line("M-15 -40 Q-7 -52 1 -44 M23 -35 Q30 -42 38 -34",1.32);
      break;
    }
    case "Sun and moon":{
      loop(16,i=>{
        line("M0 -47 L0 -35",1.09);
        shape("M0 -42 L4 -31 L0 -32 L-4 -31 Z",i%2 ? gold : dark,.94);
        bead(0,-49,.827);
      });
      bead(0,0,30,paper,2.32);
      shape("M-7 -28 A29 29 0 1 1 -7 28 C15 22 15 -23 -7 -28 Z",gradient(1,-29,9,30,ink,dark,ink),1.53);
      shape("M-5 -18 Q-2 -11 -4 -6 Q-2 -4 -10 3 Q-6 5 -4 4 Q-7 10 -4 11 Q-6 13 -4 16",gold,1.22);
      line("M-21 -7 Q-13 -13 -8 -7 M-20 -6 Q-16 -2 -10 -6 M-6 9 Q-2 10 1 8",1.28);
      for(const [x,y] of [[5,-22],[16,-8],[11,8],[19,14],[23,-3],[6,17],[18,-16]] as const)
        at(x,y,.87,0,()=>shape("M0 -4 L.64 -1 L3 0 L.64 1 L0 4 L-.64 1 L-3 0 L-.64 -1 Z",paper,0));
      break;
    }
    case "Compass":
      line(circle(35),1.09);line(circle(32),1.31);
      loop(72,i=>line(i%3 ? "M0 -31 L0 -29" : "M0 -31 L0 -26",.71));
      loop(8,i=>at(0,0,i%2 ? .64 : 1,0,()=>{
        shape("M-9 -7 L0 -47 L9 -7 L0 0 Z",paper,1.28);
        shape("M0 -44 L8 -8 L0 0 Z",ink,0);
      }));
      bead(0,0,6,gold,1.62);
      bead(0,0,2,dark);
      break;
    case "Knot":{
      const strand="M0 40 Q-15 25 -31 17 Q-42 1 -29 -9 Q-10 -24 0 -42 Q13 -25 30 -9 Q43 1 31 17 Q11 26 0 40 Z";
      for(const [w,color] of [[8,ink],[4.42,gold],[.68,dark]] as const)
        loop(3,()=>line(strand,w,color));
      loop(6,()=>at(0,-27,.8,.58,()=>{
        line("M0 -4 L0 4",9,ink);line("M0 -5 L0 5",5.3,gold);line("M0 -5 L0 5",.96);
      }));
      break;
    }
    case "Chevron":
      for(let i=0;i<5;i++) at(0,-33+14*i,1-.08*i,0,()=>{
        shape("M-42 -6 L0 8 L42 -6 L27 5 L0 16 L-27 5 Z",i%2 ? gold : ink,1.54);
        line("M-31 -7 L0 4 L31 -7",1);
      });
      fade(.9,()=>bead(0,44,2));
      break;
  }
}
