import type { Pen } from "./fitness-ink-pen";

// The scale rows tilt with the spine. Draw into a clipped silhouette
// so each row ends at the flank rather than on a rectangular grid.
export function koi(p:Pen) {
  const {ink,red,gold,paper,dark,gray,at,bead,clip,fade,oval,gradient,shape,line}=p;
  // Forked tail, folded fins and stiff leading rays.
  shape("M3 20 C18 28 33 22 43 31 Q26 27 21 37 Q17 42 10 40 Q6 47 -9 50 Q-1 41 -6 33 Q-13 24 -7 17 Z",
    gradient(2,23,17,43,red,gold,paper),1.7);
  for(let i=0;i<7;i++) {
    line(`M-3 23 Q${9+i} ${27+i} ${28-2*i} ${28+i*1.43}`,.61);
    line(`M-6 23 Q${8-i} ${34-i*.58} ${4-i*1.51} ${40+i*1.25}`,.59);
  }
  function fin() {
    shape("M0 0 C9 -4 14 5 27 3 C23 9 27 14 22 16 C17 18 18 23 13 21 Q6 20 0 6 Z",
      gradient(2,3,20,11,red,gold,paper),1.29);
    for(let i=1;i<9;i++) line(`M2 3 Q${8+i*.45} ${i*1.87} ${13+i*1.47} ${22-i*1.93}`,.543);
  }
  at(9,-19,.99,.25,fin);
  at(-7,-11,-.75,-.83,fin,.96);
  at(-10,12,-.56,-.75,fin,.643);
  at(4,8,.56,.33,fin);
  const fish="M-17 -46 C-4 -46 15 -34 16 -14 C17 6 -10 13 5 25 L-5 29 C-22 13 -3 -2 -11 -15 C-15 -20 -31 -33 -22 -42 Q-21 -45 -17 -46 Z";
  shape(fish,gradient(-11,-14,19,-4,paper,gold,red,dark),1.87);
  clip(fish,()=>{
    shape("M-1 -24 Q-1 -15 -8 -16 Q-17 -19 -7 -5 Q-5 3 -14 7 Q-19 23 7 17 Q11 13 3 9 Q0 6 8 3 Q20 1 0 -12 Z",paper,0);
    shape("M-2 1 Q-12 7 -3 14 Q8 14 9 6 Z",red,0);
    fade(.84,()=>{
      for(let i=0;i<13;i++) {
        const y=-20+i*3.56,turn=.17*i;
        const x=4-10*Math.sin(turn-.47);
        const theta=i<9 ? .57*Math.sin(turn*2.2+.02) : -.4;
        const s=1-i*.032;
        at(x,y,s,theta,()=>{
          for(let j=-5;j<=5;j++) at((j+.5*(i%2))*5.87,0,1,0,()=>{
            line("M-3.2 0 Q-.4 6.1 3.2 0",.74);
            line("M-2.3 -.43 Q-.82 2.41 .78 1.83",.37);
          });
        });
      }
    });
  });
  shape("M7 -23 Q16 -11 4 2 Q10 -1 7 6 Q26 -12 14 -21 Z",gold,1.16);
  for(let i=0;i<6;i++) line(`M${10-i*.89} ${-18+i*4} l6 -4`,.65);
  shape("M-19 -28 Q-25 -34 -22 -41 Q-21 -47 -14 -46 Q4 -44 7 -27 Q-2 -16 -12 -20 Z",
    gradient(-21,-32,3,-36,paper,gold,red),1.21);
  shape("M-14 -42 Q-9 -42 -4 -36 T-6 -28 Q-18 -24 -13 -34 Q-10 -38 -14 -42",red,0);
  line("M-13 -23 Q0 -22 -1 -34 M-9 -20 Q-1 -19 6 -29 M-16 -41 Q-17 -37 -14 -37",.92);
  for(const [x,y,r] of [[-21,-34,1.89],[-6,-39,2.69]] as const) {
    shape(oval(x,y,r*1.25,r,-.34),paper,1.14);
    bead(x-.39,y-.57,r*.661,ink);bead(x-.73,y-1.36,.578,paper);
  }
  shape("M-23 -41 Q-24 -46 -17 -48 Q-12 -48 -11 -45 Q-19 -46 -23 -41",paper,1.08);
  line("M-21 -43 C-37 -44 -28 -17 -40 -18 M-14 -46 C-2 -51 11 -38 22 -43 Q30 -48 24 -48",1.05);
  line("M-23 -40 Q-34 -29 -33 -24 M-9 -44 Q-5 -44 2 -40",.54,dark);
  bead(20,-27,2.37,gray,.84);bead(23,-34,.92,paper,.5);
}

export function wave(p:Pen) {
  const {ink,dark,gray,leaf,paper,bead,shape,line,at,gradient,fade}=p;
  const water=gradient(-29,23,8,-24,ink,dark,leaf,gray);
  shape("M-48 40 C-25 37 -35 -34 2 -38 Q36 -42 40 -13 Q31 -31 15 -24 C3 -19 -6 16 33 27 Q48 32 49 43 Q27 34 18 41 Q1 33 -8 44 Q-21 40 -29 46 Z",water,2.01);
  for(let i=0;i<7;i++) {
    at(2*(i-3),1.14*(i-3),1-.043*i,.043*(i-3),()=>{
      line("M-34 37 C-18 26 -29 -23 8 -32",i%2 ? .68 : 1.18,i%2 ? paper : gray);
    });
  }
  fade(.82,()=>{
    for(let i=0;i<4;i++) at(-3.15*i,i*1.7,.94,-.18*i,()=>{
      line("M10 -16 C-1 16 17 21 32 27",.97,gray);
    });
  });
  // Crest and spray with reverse hooks under the breaking wave.
  shape("M-30 -6 Q-32 -20 -23 -25 Q-33 -23 -31 -16 Q-37 -26 -22 -32 Q-23 -36 -13 -37 Q-15 -39 -22 -38 Q-10 -48 1 -43 Q10 -50 19 -42 Q27 -43 33 -36 Q42 -32 44 -22 Q49 -14 43 -7 Q43 -16 38 -16 Q34 -26 27 -24 Q38 -17 31 -10 Q30 -18 22 -15 Q16 -21 12 -13 Q9 -22 4 -12 Q2 -18 -6 -13 Q-1 -21 4 -23 Q-14 -19 -14 -9 Q-19 -18 -25 -5 Q-24 -15 -20 -19 Q-28 -17 -30 -6 Z",paper,1.46);
  line("M-22 -26 Q-15 -36 -2 -32 Q-6 -35 -12 -34 Q7 -43 14 -34 Q24 -38 30 -31 Q17 -35 15 -27 Q3 -32 -10 -26 Q-17 -28 -22 -26",.84);
  line("M-15 -25 Q-5 -30 4 -28 M19 -34 Q30 -34 36 -25",.6,gray);
  shape("M-14 43 Q-2 18 12 26 Q24 14 38 26 Q33 26 30 30 Q44 30 47 40 Q28 36 26 45 Q16 37 9 41 Q10 32 1 38 Q-9 35 -14 43",paper,1.24);
  line("M-4 34 Q11 24 14 33 Q18 25 28 26 M25 36 Q31 33 39 36",1.06,dark);
  for(const [x,y,r] of [[-36,-11,1.8],[-32,-4,.78],[-15,-3,1.35],[23,-9,1.15],[17,-6,2.37],[13,-1,1.12],[36,-7,2.15],[31,-2,1.67],[37,3,.67],[45,17,2.5],[40,13,1.38],[21,18,1.08]] as const)
    bead(x,y,r,paper,.7);
}

export function clouds(p:Pen) {
  const {ink,dark,gray,paper,shape,line,gradient,at}=p;
  function curl() {
    shape("M-44 11 Q-49 0 -41 -7 Q-45 -20 -28 -21 C-23 -38 7 -29 3 -13 C19 -15 18 3 3 6 Q-19 12 -44 11 Z",
      gradient(-26,9,-13,-28,ink,dark,gray),1.27);
    line("M-42 8 C-11 10 -14 1 -3 2 Q13 1 10 -6 Q9 -10 3 -9 Q-3 -1 -10 -2 Q-23 -1 -22 -12 Q-17 -22 -9 -16 Q-5 -12 -13 -10",1.93,paper);
    line("M-35 4 Q-32 -14 -23 -15 Q-12 -32 -1 -16 M-37 5 Q-37 -12 -30 -13",.78,gray);
  }
  at(27,-11,1.13,-.08,curl);
  at(2,5,.91,.19,curl);
  at(0,17,-.93,.16,curl,.87);
  line("M-44 18 Q-23 24 -7 21 Q-11 8 12 3 M-32 30 Q-10 38 30 33 M-23 37 Q-8 42 41 36",2.38,ink);
  line("M-34 25 Q-15 31 -7 28 M-15 44 Q2 46 27 40",1.27,dark);
}
