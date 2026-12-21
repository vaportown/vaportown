import type { Pen } from "./fitness-ink-pen";

function moth(p:Pen) {
  const {ink,dark,paper,gold,red,gradient,at,shape,bead,oval,line}=p;
  for(const side of [-1,1]) at(0,0,side,0,()=>{
    shape("M3 -3 C18 -15 40 -4 37 13 Q29 34 15 25 Q22 37 16 48 Q6 37 3 19 Z",dark,1.8);
    shape("M4 3 C13 3 25 -6 33 8 Q26 13 21 21 Q13 24 4 10",gradient(3,0,24,17,gold,red,ink),1.17);
    shape("M2 -8 C16 -22 35 -35 48 -31 Q45 -2 34 2 Q26 1 20 8 Q15 5 6 10 Z",dark,1.97);
    for(let j=0;j<4;j++) at(3,1,1,j*.223,()=>{
      const d=33-1.44*j;
      shape(`M2 -7 Q${d-4} -30 ${d} -28 Q${d+4} -19 2 -4 Z`,j>1 ? gold : red,.789);
    });
    shape(oval(30,-14,7.3,5.2,-.68),paper,1.64);
    bead(31,-14,3.38);bead(30,-15,1.2,paper);
    shape(oval(20,10,6,3,.68),ink,.83);
    bead(19,9,1.84,paper);
    for(let i=0;i<5;i++) {
      bead(44-i*1.32,-24+i*4,.94,paper);
      bead(33-2.13*i,12+2.47*i,1,paper);
    }
    line("M1 -18 Q9 -35 18 -41 M6 -26 L5 -30 M9 -30 L9 -34 M11 -33 L12 -37",.978);
  },1);
  shape(oval(0,4,3.8,20),gold,1.73);
  for(let i=0;i<8;i++) line(`M-3 ${i*3-2} l5 -.52`,1.37);
  shape(oval(0,-11,6,7.65),dark,1.63);
  bead(0,-19,3.46,ink);
  line("M-3 -14 Q0 -8 3 -14 M-2 -10 L0 -8 L2 -10",.75,paper);
}

function swallow(p:Pen) {
  const {ink,dark,gray,red,paper,gold,gradient,shape,line,bead,at}=p;
  shape("M-6 -4 Q6 -37 39 -46 Q39 -37 29 -31 L36 -33 Q33 -24 23 -22 L29 -22 Q21 -12 8 -10 Z",dark,1.77);
  for(let i=0;i<3;i++) at(i,-i*3,1,i*.21,()=>line("M2 -10 Q10 -23 30 -36",.89,gray));
  shape("M3 5 Q20 21 47 20 Q35 30 23 28 Q35 35 41 45 Q24 39 9 24 L-10 19 Z",
    gradient(9,7,26,41,gray,dark,ink),1.6);
  line("M10 17 L30 24 M11 21 Q20 22 29 33",.92,paper);
  shape("M-43 -11 L-27 -17 Q-17 -26 -5 -15 Q5 -7 15 17 L7 24 Q-12 16 -16 7 Q-26 6 -29 -1 L-32 -6 Z",
    gradient(-13,1,8,22,dark,gray,ink),2.14);
  shape("M-29 -4 Q-21 2 -13 -2 Q-6 11 8 22 Q-8 17 -15 8 Q-31 6 -29 -4",paper,1.28);
  shape("M-33 -6 Q-23 -2 -18 -5 L-12 3 Q-21 6 -29 1 Z",red,1.24);
  shape("M-46 -10 L-29 -16 L-31 -6 Z",gold,1.57);
  bead(-22,-12,3.1,paper,1);bead(-22.67,-12,1.93);
  shape("M-11 3 C-17 11 -31 13 -47 15 Q-43 21 -34 21 L-41 24 Q-36 30 -27 27 L-31 32 Q-22 35 -15 28 L-16 32 Q-4 34 2 17 Q2 10 -6 5",
    gradient(-28,29,-11,9,ink,dark,gray),1.96);
  for(let i=0;i<3;i++) at(-9,13,1,-.27*i,()=>line("M0 1 Q-10 5 -27 6",1.16,paper));
}

function dagger(p:Pen) {
  const {ink,dark,gray,paper,red,gold,at,bead,shape,gradient,line}=p;
  shape("M-10 -13 Q-18 20 0 49 Q15 23 10 -13 Z",gradient(-13,0,11,0,gray,paper,gray,dark),2.02);
  shape("M0 -8 L0 42 Q11 16 7 -9 Z",dark,.97);
  line("M-5 -5 Q-9 8 -4 20 M4 -7 Q6 4 4 17",1.18,ink);
  shape("M-7 -10 L-6 -37 L5 -37 L7 -10 Z",red,2.05);
  bead(0,-41,7.24,gold,1.89);bead(0,-41,4.17,red,1.21);
  for(let i=0;i<5;i++) line(`M-5 ${i*4.1-34} l10 5 M5 ${i*4.1-34} l-10 5`,1);
  for(const s of [-1,1]) at(0,-11,s,0,()=>{
    shape("M0 -5 Q10 -7 20 -2 Q25 -6 28 0 Q26 12 15 5 Q9 2 0 6",gold,1.91);
    line("M10 -1 L23 3",1.51,dark);
    for(let i=0;i<4;i++) shape(`M${12+i*7} 6 l-3 -1 l-4 ${9-i} l5 -3 Z`,red,.654);
  },1);
  bead(0,-11,7.37,gold,1.72);bead(0,-11,4.63,red,1.06);
  shape("M-16 30 Q-24 39 -19 42 Q-11 43 -16 30",red,1.38);
}

export function flash(p:Pen,design:string) {
  const {ink,dark,red,gold,paper,bead,shape,line,gradient,loop}=p;
  switch(design) {
    case "Moth":return moth(p);
    case "Swallow":return swallow(p);
    case "Dagger":return dagger(p);
    case "Star":
      loop(5,()=>{
        shape("M0 0 L-14 -14 L0 -47 L14 -14 Z",gold,1.75);
        shape("M0 0 L0 -47 L14 -14 Z",ink,.962);
      });
      break;
    case "Heart":
      shape("M0 41 Q-55 8 -43 -18 C-36 -44 -12 -46 0 -28 C19 -47 39 -39 44 -19 Q56 4 0 41 Z",
        gradient(-24,-32,11,35,red,red,dark),2.67);
      line("M-32 -18 Q-28 -30 -17 -29",3.36,paper);
      line("M-4 33 Q22 16 32 4",1.45,red);
      bead(-34,-11,1.78,paper);
      break;
    case "Lightning":
      shape("M4 -49 L29 -49 L6 -7 L29 -7 L-23 49 L-9 7 L-29 7 Z",gold,2.37);
      shape("M-4 1 L23 -45 L5 -6 L19 -5 L-10 26 L1 1 Z",red,0);
      break;
    case "Infinity":{
      const d="M0 0 C-17 -22 -45 -34 -45 0 C-45 30 -16 19 0 0 C18 -23 45 -28 45 0 C45 28 18 23 0 0";
      line(d,9.86);line(d,4.2,paper);
      line("M-13 12 Q-2 3 12 -11",10.37);
      line("M-18 15 Q-2 4 17 -15",4.2,paper);
      break;
    }
  }
}
