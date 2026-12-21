import type { Pen } from "./fitness-ink-pen";

// Both creatures follow the same curled spine. Its repeating scale rows
// turn perpendicular to the local tangent and narrow toward the tail.
export function coils(p:Pen,dragon:boolean) {
  const {at,dark,ink,red,gold,leaf,paper,gray,gradient,line,shape,clip,bead,oval}=p;
  const body="M-13 -39 C24 -53 50 -25 19 -10 C6 -4 -34 -4 -27 14 C-24 26 15 13 29 24 Q46 38 1 45 Q33 35 19 31 C-1 26 -40 46 -42 14 C-44 -16 -4 -16 9 -22 Q23 -31 -9 -19 Z";
  const spine=new Path2D("M-8 -30 Q33 -43 22 -23 Q19 -17 8 -15 C-9 -10 -35 -10 -35 13 Q-35 31 -3 24 Q58 21 5 44");
  if(dragon) {
    shape("M-15 -39 L5 -50 L0 -44 L24 -49 L21 -43 L38 -42 L31 -38 L46 -28 L38 -30 L45 -15 L36 -20 L37 -8 L30 -15 L20 -4 L17 -10 L1 -2 L-6 -5 L-20 8 L-24 3 L-33 18 L-29 20 L-38 38 L-38 29 L-47 21 L-43 18 L-50 7 L-44 8 L-43 -10 L-40 -5 L-32 -19 L-32 -12 L-17 -21 L-19 -17 L-3 -23 Z",red,1.04);
  }
  shape(body,gradient(-40,5,33,-1,dark,leaf,gray,leaf,dark),1.83);
  clip(body,()=>{
    line(spine,6,leaf);
    const segment=(x:number,y:number,s:number,a:number,j:number)=>at(x,y,s,a,()=>{
      for(let i=-2;i<=2;i++) {
        const h=4.47*(i+(j%2)*.5);
        shape(`M-3 ${h-2.6} Q5.3 ${h} -3 ${h+2.6} Z`,i%2 ? leaf : gray,.73);
      }
    });
    let j=0;
    for(let i=0;i<17;i++){
      const t=i/16,a=-1.92+3.12*t;
      segment(6+22*Math.cos(a),-25+10.6*Math.sin(a),1.14-.22*t,Math.atan2(.48*Math.cos(a),-Math.sin(a)),j++);
    }
    for(let i=0;i<=8;i++) segment(12-4.94*i,-15+i*1.1,.964,2.96,j++);
    for(let i=0;i<=13;i++){
      const a=-1.57-i*.244;
      segment(-18+17*Math.cos(a),8.4+15.2*Math.sin(a),.871,Math.atan2(-.894*Math.cos(a),Math.sin(a)),j++);
    }
    for(let i=0;i<=12;i++) segment(-16+3.46*i,22+Math.sin(.25*i+1.794)*-2,.76-i*.025,0,j++);
    line("M-15 -22 Q21 -39 17 -25 Q16 -19 1 -16 C-13 -13 -40 -9 -38 17 Q-35 34 -3 26 Q42 22 23 36",3.94,gold);
    line("M-15 -20 Q21 -37 16 -25 Q15 -21 1 -18 C-13 -15 -42 -10 -40 17 Q-38 37 -3 28 Q39 24 21 36",.96);
  });
  if(!dragon) {
    shape("M-4 -34 Q-19 -36 -29 -23 Q-31 -13 -23 -10 Q-13 -12 -7 -18 Q2 -24 -4 -34 Z",leaf,1.57);
    line("M-29 -17 Q-19 -17 -15 -12 M-16 -30 L-16 -27 Q-19 -26 -23 -27 M-7 -33 Q-4 -26 -7 -23",.921);
    bead(-23,-21,2.17,gold,.79);
    shape(oval(-23,-21,.71,1.57,-.278),ink,0);
    line("M-27 -11 Q-40 0 -48 -7 M-40 -5 Q-40 -2 -46 -1",1.11,red);
    for(let i=0;i<2;i++) bead(-26+4*i,-14.4,1.01);
    return;
  }

  // Pronged antlers, swept mane, cheek, and open jaws.
  at(-14,-23,.736,-.435,()=>{
    for(const s of [-1,1]) at(0,0,s,.02,()=>{
      shape("M11 -2 Q26 -14 35 -40 L33 -23 Q44 -27 51 -38 Q47 -23 30 -17 Q23 -5 12 7 Z",gold,1.64);
      shape("M8 -9 Q23 -5 33 -18 L26 -6 Q34 -6 42 -18 Q38 -4 30 0 L44 -4 Q40 8 24 10 L36 12 Q33 20 17 18 L12 32 L4 25 Z",red,1.31);
      line("M14 7 Q25 2 33 1 M10 16 L19 23 M16 11 Q19 14 25 13",1.6,gold);
      shape("M-4 -6 L-3 -17 Q8 -16 15 -8 Q11 2 24 7 Q23 16 11 20 L3 24 Z",leaf,1.39);
      shape("M1 1 Q10 -8 16 -6 Q15 5 9 6 Q6 7 1 1",paper,1.69);
      bead(8,.547,3.02,gold,.88);
      bead(7,1,1.69);bead(7,.3,.584,paper);
      shape("M0 -2 Q2 -14 11 -13 Q21 -9 26 -17 Q25 -5 11 -6 Q6 -6 1 2",gold,1.21);
      line("M13 8 Q23 6 27 0 M15 10 L22 11 M18 13 L15 16",.92);
    },1);
    shape("M-15 14 Q-18 30 -7 39 Q-1 42 10 37 Q17 27 14 13 Z",dark,1.6);
    shape("M-10 33 Q-3 21 8 35 L7 39 L-9 38 Z",red,1);
    shape("M-16 16 L-12 27 L-9 18 L-5 23 L-3 17 L2 21 L5 17 L8 23 L11 18 L13 27 L16 14 Z",paper,1.32);
    shape("M-17 15 Q-19 8 -9 9 Q-10 5 -4 2 Q0 -2 5 2 L10 9 Q17 7 18 14 L14 18 Q3 15 -2 19 Q-8 16 -14 18 Z",gold,1.64);
    for(const s of [-1,1]) {
      shape(oval(9*s,12,2.8,1.72,s*.32),ink,0);
      shape(`M${s*10} 37 l${s*3} -10 l${s*2} 7 L${s*17} 30 L${s*16} 41 L${s*2} 42 Z`,paper,1.28);
      const d=`M${8*s} 15 C${31*s} 16 ${39*s} 44 ${55*s} 22 Q${58*s} 17 ${53*s} 10`;
      line(d,3.24);line(d,1.63,gold);
    }
    shape("M-14 37 Q-2 43 14 35 L10 45 L7 41 L2 53 L0 48 L-5 51 L-6 42 L-11 45 Z",red,1.45);
  });
}
