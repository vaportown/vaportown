import { A,B,C,ground,tau,type PrintPen } from "./fitness-print-pen";
import { stream } from "./fitness-ink-pen";

// Lay washes and dry strokes down in separate ink channels. Restart
// the flower's own sequence for each bleed across a repeat boundary.
function poppy({at,c,path,oval}:PrintPen,seed:number) {
  const random=stream(seed);
  const petals=4+Math.floor(random()*3);
  for(let i=0;i<petals;i++) {
    const tilt=(i+.31*random())*tau/petals;
    at(0,0,.89+random()*.53,tilt,()=>{
      const flank=random()>.5;
      c.globalAlpha=.51;
      path("M0 4Q-72 -44 -61 -84Q-53 -121 -27 -106Q24 -138 54 -99Q69 -75 57 -55Q38 -27 0 4",C);
      c.globalAlpha=.79;
      path("M-3 2C-29 -12 -52 -27 -59 -77Q-59 -107 -36 -107L-25 -102Q7 -112 14 -107L23 -109Q51 -103 50 -88C65 -68 48 -31 -3 2",flank ? A : C);
      c.globalAlpha=.88;
      path("M0 0Q-28 -16 -37 -58L-44 -97L-38 -88L-33 -105Q-6 -99 10 -104Q39 -111 47 -85Q45 -43 0 0",A);
      for(let j=0;j<34;j++) {
        const x=random()*99-46,y=-(65+44*random()),u=.36+3.5*random();
        c.globalAlpha=.14+.3*random();
        path(`M${.2*x} -17Q${.87*x-6} -50 ${x} ${y}`,undefined,
          j%9===0 ? ground : j%3===0 ? C : j%2 ? B : A,u);
      }
      c.globalAlpha=.77;
      path("M0 2Q-17 -7 -24 -38Q-11 -26 -4 -30L-1 -42Q9 -24 17 -36Q12 -16 0 2",B);
    },.94+random()*.28);
  }
  oval(0,0,14,B,12);
  for(let j=0;j<39;j++) {
    const t=random()*tau,r=10+random()*17;
    oval(Math.cos(t)*r,Math.sin(t)*r,1+random()*3,j%9===0 ? ground : B);
  }
}

export function garden(id:number,p:PrintPen) {
  const {at,path,ring,line,oval,tile,random}=p;
  const needle=(d:string,col:string,w=2)=>path(d,undefined,col,w);
  function leaf(x:number,y:number,s:number,r:number,col=B) {
    at(x,y,s,r,()=>{
      path("M0 0Q-61 -54 -5 -105Q51 -51 0 0",col);
      needle("M0 0Q-12 -43 -5 -95",ground,3.3);
      for(let j=1;j<=3;j++) {
        const y=-15*j;
        line(-4,y,-21,y-19,ground,1.6);
        line(-4,y,14,y-22,ground,1.6);
      }
    });
  }
  function blossom(petals:number,size:number,col:string,centre:string) {
    for(let j=0;j<petals;j++) at(0,0,size,tau*j/petals,()=>{
      path("M0 5Q-11 -3 -22 -39 C-37 -92 -16 -105 0 -93 C21 -104 30 -89 24 -52 Q19 -21 0 5",col,ground,2);
      needle("M-11 -73Q-17 -50 -7 -18 M2 -79L0 -9 M12 -75Q16 -48 8 -29",centre,1.48);
    });
    oval(0,0,19*size,centre);
    for(let j=0;j<11;j++) oval(13*size*Math.cos(tau*j/11),13*size*Math.sin(tau*j/11),1.7*size,ground);
  }
  function rose(deep:boolean) {
    for(let j=0;j<6;j++) leaf(10,19,.73+.26*Math.cos(j*2),j*tau/6-.18);
    for(let layer=0;layer<(deep ? 4 : 3);layer++) {
      const n=(deep ? 9 : 7)-layer;
      const color=layer%2 ? C : A;
      for(let k=0;k<n;k++) at(0,0,(1-layer*.206)*(.94+.057*Math.sin(2*k+layer)),.511*layer+tau*k/n,()=>{
        const d="M-45 -42Q-62 -80 -31 -83C-21 -106 3 -95 15 -92C34 -102 60 -65 39 -52Q-1 -36 -6 -13Q-34 -19 -45 -42Z";
        path(d,color,ground,3);
        const thread=color===A ? C : A;
        needle("M-39 -57Q-42 -69 -28 -71 Q-14 -90 12 -81 Q33 -88 42 -66",thread,2.8);
        for(let j=-2;j<=2;j++) line(j*12,-62-Math.cos(j)*13,j*6-2,-36+j,thread,1.6);
      });
    }
    oval(0,0,20,ground);
    for(let j=0;j<19;j++) {
      const r=(j%2 ? 12 : 19)*.87;
      oval(r*Math.cos(j*tau/19),r*Math.sin(j*tau/19),2.5,C);
    }
  }
  function palm(fern:boolean) {
    const n=fern ? 17 : 7;
    for(let j=0;j<n;j++) for(const s of [-1,1]) {
      const t=j/n,y=83-163*t;
      const size=(.62+.34*Math.sin(2.1*t))*(1-.64*t);
      at(5*Math.cos(4*t),y,1,s*(.43+(1-t)*.56),()=>{
        if(fern) oval(0,-33*size,4.7*size,A,38*size);
        else {
          path("M0 1Q-26 -29 -19 -75 Q-10 -93 8 -108 Q27 -63 0 1",j%4 ? B : A);
          needle("M-2 -7 Q-11 -46 3 -96",C,2);
        }
      },size);
    }
    needle("M0 114 Q12 29 -4 -87",fern ? B : C,4.1);
    leaf(-3,-81,.38,-.071,fern ? A : B);
  }
  function fleur() {
    path("M0 -122C58 -55 12 -41 10 25Q-1 60 0 88Q-32 43 -47 47L-12 26C-78 -24 -26 -76 0 -122",A,B,3);
    for(const d of [-1,1]) at(0,0,d,0,()=>{
      path("M6 26 C40 -103 158 -2 68 15 C106 -27 42 -48 18 26Q19 70 59 54Q36 93 6 42Z",A,B,3);
      needle("M13 21 Q37 -52 83 -20",C,5);
    },1);
    path("M-34 23H34V42H-34Z",C,B,3);
    ring(0,31,6,A,4);
  }
  function paisley() {
    const drop="M57 -170C-42 -104 -15 -28 44 18C138 112 -46 196 -101 89C-151 -5 -66 -162 57 -170Z";
    path(drop,B,A,11);
    path(drop,undefined,C,3.4);
    at(-7,5,.856,0,()=>path(drop,ground,C,6));
    at(-23,63,.83,.4,()=>blossom(9,1,A,C));
    at(-57,-43,.34,.12,()=>blossom(6,1,C,B));
    leaf(-82,21,.48,.46);
    leaf(-38,-72,.44,.61);
    for(let j=0;j<41;j++) {
      const a=tau*j/41;
      oval(-23+74*Math.cos(a),63+74*Math.sin(a),3.47,B);
    }
  }
  function damask() {
    for(const s of [-1,1]) at(0,0,s,0,()=>{
      const spire="M0 147C130 97 137 -28 63 -12C94 -116 42 -83 2 -172Q1 -99 28 -93C-4 -35 95 -53 22 57Q170 -34 0 147Z";
      path(spire,A,B,3);
      needle("M12 -122C92 2 -22 -73 36 19 M32 31C62 -13 110 9 76 46",C,3);
      for(let k=0;k<4;k++) leaf(18+k*18,106-k*19,.52-.045*k,1.4+.069*k,C);
      needle("M-14 71C88 22 6 -49 20 -67M12 146Q172 86 123 -56Q141 -27 160 -27 M145 27C131 -5 177 -10 156 12",A,5.8);
      oval(156,12,6,A);
    },1);
    at(0,53,.52,0,fleur);
  }
  if(id===31 || id===35) {
    for(let i=-1;i<4;i++) for(const side of (id===31 ? [1] : [1,-1])) {
      at(i*500,0,1,0,()=>{
        if(id===31) {
          needle("M0 0 C287 250 -287 250 0 500 S-287 750 0 1000",B,12);
          for(let k=0;k<4;k++) {
            const s=k%2===0 ? 1 : -1;
            leaf(0,k*250,s*1.31,s*1.75);
            leaf(s*77,k*250+101,1.16,s*.94);
          }
        } else {
          line(-500*side,0,500*side,1000,B,22);
          line(-500*side,0,500*side,1000,C,6);
        }
      });
    }
  }
  const formal=[32,33,34,35].includes(id);
  const count=id===25 ? 6 : id===29 ? 4 : id===28 || id===33 ? 2 : id===32 ? 4 : 3;
  const rows=formal || id===31 ? 4 : count+(count%2);
  const pitch=1000/count;
  for(let j=0;j<rows;j++) for(let i=0;i<count;i++) {
    const jitter=()=>formal || id===31 ? 0 : (random()-.5)*.32;
    let x=(i+j%2*.5+jitter())*pitch,y=(j+jitter())*1000/rows;
    if(id===31) x=i%2 ? 563 : 63;
    const angle=formal ? (id===33 ? (i+j)%2 ? .28 : Math.PI+.28 : 0) : random()*tau;
    const s=(id===25 ? .47 : id===29 ? .88 : id===28 ? 1.88 : id===33 ? .931 : id===34 ? .74 :
      id===31 ? .637 : id===35 ? .772 : id===36 ? 1.46 : 1.075)*(1+jitter()*1.6);
    if(id===31 && i===2) continue;
    if(id===35) x=i*500-j%2*250;
    if(id===35 && i===2) continue;
    tile(x,y,231*s,()=>at(0,0,s,angle,()=>{
      switch(id) {
        case 25:leaf(4,4,1.52,-1.72);leaf(11,9,1.21,.85);blossom(6,1,(i+j)%3 ? A : C,B);break;
        case 26:case 27:rose(id===27);break;
        case 30:poppy(p,p.seed*100+j*10+i);break;
        case 28:case 36:palm(id===36);break;
        case 29:leaf(10,15,1.52,1.12);blossom(13,1,C,A);break;
        case 31:blossom(7,1,A,C);break;
        case 32:fleur();break;
        case 33:paisley();break;
        case 34:damask();break;
        case 35:rose(false);break;
      }
    }));
  }
}
