import { A,B,C,ground,tau,type PrintPen } from "./fitness-print-pen";

// Two cloth directions are applied independently for a check. A float
// has one dominant colour at a crossing, a plain weave splits it equally.
export function checks(id:number,p:PrintPen) {
  const {c,seed,random,at,box,path,line,oval,ring,star,tile}=p;
  const g=seed ? .72+.61*random() : 1;
  const rail=(y:number,w:number,col=A)=>box(-10,y-w*.5,1020,w,col);
  const cross=(paint:()=>void,h=.63)=>{
    paint();
    c.globalAlpha=h;
    at(1000,0,1,Math.PI/2,paint);
    c.globalAlpha=1;
  };
  const ribs=(step:number,paint:(x:number,i:number)=>void)=>{
    for(let i=0;i<step;i++) paint(1000*(i+.5)/step,i);
  };
  if(id===1) {
    ribs(4,x=>box(x-9*g,-2,18*g,1004));
    if(seed%2) ribs(4,x=>box(x+23,0,6,1000,C));
  } else if(id===2) ribs(4,x=>box(x-59*g,0,118*g,1000));
  else if(id===3) ribs(4,y=>rail(y,78*g));
  else if(id===4) {
    rail(344,337*g);rail(344,173*g,B);rail(344,33,C);
    for(const y of [684,724,784]) rail(y,y===724 ? 16 : 22,C);
  } else if(id===5) cross(()=>{
    rail(241,18*g);rail(270,6,C);rail(742,18*g);rail(771,6,C);
  },1);
  else if(id===6 || id===11) {
    const n=id===6 ? 4 : 2;
    c.globalAlpha=.53;
    cross(()=>ribs(n,y=>rail(y,500/n)),.53);
    ribs(n,y=>ribs(n,x=>{
      box(x-250/n,y-250/n,500/n,500/n,id===11 ? B : A);
    }));
  } else if(id===7) {
    cross(()=>{
      rail(265,369);rail(270,198,B);rail(270,49*g);
      for(const j of [-1,1]) {
        rail(271+77*j,11,C);
        rail(271+234*j,31*g,A);
        rail(271+292*j,17*g,A);
      }
      rail(771,71,B);rail(771,14*g,C);
    });
    c.globalAlpha=.176;
    for(let x=-1000;x<=1000;x+=12) line(x,0,x+1000,1000,B,4);
  } else if(id===8) {
    cross(()=>{
      for(let j=0;j<24;j++) rail(32+j*40,j<6 || j>17 ? 26*g : 9*g);
      for(const y of [259,740]) rail(y,8,C);
      rail(501,14,B);
    },.57);
    c.globalAlpha=.235;
    for(let x=-1000;x<=1000;x+=20) line(x,0,x+1000,1000,B,7);
  } else if(id===9) {
    // Four dark and four pale yarns in 2/2 twill. The jagged tails
    // result from the floats themselves, including at repeat corners.
    const step=1000/32;
    for(let i=0;i<32;i++) for(let j=0;j<32;j++) {
      const over=(i-j+32)%4<2;
      if((over ? i : j)%8<4) box(i*step,j*step,step+.32,step+.32,A);
    }
  } else if(id===10 || id===15) {
    const n=id===10 ? 2 : 4,dx=1000/n;
    for(let j=0;j<=n*2;j++) for(let i=0;i<=n;i++) {
      const u=i*dx+j%2*dx/2,v=j*dx/2;
      const pen=j%2 ? "" : (i+j/2)%2 ? B : A;
      if(pen) at(u,v,dx/1000,0,()=>path("M-501 0L0 -501 501 0 0 501Z",pen));
    }
    if(id===10) {
      c.setLineDash([8,7]);
      for(let i=-3;i<3;i++) for(const d of [-1,1])
        line(i*dx+dx*.5,0,i*dx+dx*.5+d*1000,1000,C,6*g);
    }
  } else if(id===12) {
    for(let j=0;j<8;j++) {
      const x=j*125;
      c.save();
      c.beginPath();c.rect(x,0,125,1000);c.clip();
      for(let k=-2;k<18;k++) line(x,k*62.5,x+125,k*62.5+(j%2 ? -125 : 125),A,19*g);
      c.restore();
    }
  } else if(id===13) {
    for(let j=0;j<=6;j++) for(let i=-1;i<=3;i++)
      oval((i+j%2*.5)*1000/3,j*1000/6,57*g,seed%2 && j%2 ? C : A);
  } else if(id===14) {
    for(let i=0;i<114;i++) {
      const x=random()*1000,y=random()*1000,r=random()*tau,w=7+11*random();
      tile(x,y,42,()=>at(0,0,1,r,()=>box(-w,-w*.29,2*w,.58*w,[A,B,C][i%3])));
    }
  } else if(id===16) {
    for(let j=-1;j<4;j++) for(let i=-1;i<5;i++) {
      const x=i*250,y=250*j;
      at(x,y,1,0,()=>path("M-1 -1L125 121 251 -1V127L125 249 -1 127Z",A));
    }
  } else if(id===17) {
    for(let j=0;j<=4;j++) for(let i=0;i<=4;i++) {
      const x=i*250,y=j*250;
      ring(x,y,175,A,12*g);ring(x,y,158,B,5);oval(x,y,11,C);
    }
  } else if(id===18) {
    // Each sector of the hexagon carries a central vein.
    for(let j=-1;j<=6;j++) for(let i=-1;i<=5;i++) {
      const x=(i+j%2*.5)*200,y=j*1000/6;
      at(x,y,1,0,()=>{
        for(let k=0;k<6;k++) at(0,0,1,k*tau/6,()=>{
          path("M0 0L100 57.735L100 -57.735Z",undefined,A,6*g);
          line(100,0,100,57.735,B,3*g);
          path("M0 0L0 115.47",undefined,A,4*g);
        });
        oval(0,0,7.8,C);
      },1000/(600*Math.sqrt(3)));
    }
  } else if(id===19) {
    for(let j=0;j<=6;j++) for(let i=-1;i<=3;i++) {
      const x=(i+j%2*.5)*1000/3,y=j*1000/6;
      star(x,y,139,8,.55,A);star(x,y,114,8,.51,B);
      star(x,y,81,8,.48,C,Math.PI/8);star(x,y,43,8,.59,A);
    }
  } else if(id===20 || id===21 || id===24) {
    const n=id===20 ? 4 : 3,w=1000/n;
    for(let j=-1;j<=2*n+1;j++) for(let i=-1;i<=n;i++) {
      const x=(i+j%2*.5)*w,y=j*w/2;
      at(x,y,w/250,0,()=>{
        const fan=id===21;
        oval(0,0,189,ground);
        if(id===20) {
          for(let k=0;k<6;k++) ring(0,0,184-k*30,A,11*g,Math.PI,tau);
        } else {
          for(let k=0;k<=20;k++) {
            const angle=Math.PI+k*Math.PI/20;
            line(0,0,179*Math.cos(angle),179*Math.sin(angle),fan ? k%2 ? A : B : A,k%2 ? 4 : 7);
          }
          ring(0,0,185,C,8,Math.PI,tau);ring(0,0,169,A,4,Math.PI,tau);
          if(fan) {
            ring(0,0,112,B,56,Math.PI,tau);
            for(let k=0;k<9;k++) {
              const t=Math.PI*(k+.5)/9;
              star(-112*Math.cos(t),-112*Math.sin(t),14,5,.5,C);
            }
          } else {
            ring(0,0,93,B,31,Math.PI,tau);
            ring(0,0,101,C,5,Math.PI,tau);
          }
        }
      });
    }
  } else if(id===22) {
    c.lineCap="square";
    c.lineJoin="miter";
    for(let y=0;y<1000;y+=250) for(let x=0;x<1000;x+=250) {
      at(x,y,1,0,()=>path("M-20 199H178V101H129V150H80V52H230V199H270",undefined,A,26*g));
      line(x,y+14,x+250,y+14,B,10);
    }
  } else if(id===23) {
    for(let x=0;x<1000;x+=25) for(let y=0;y<1000;y+=25) {
      const d=Math.abs((x/25)%10-5)+Math.abs((y/25)%20-10)*.5;
      const mode=Math.floor(Math.min(d,10-d));
      box(x,y,25.5,25.5,[A,ground,B,A,C][mode]??B);
    }
  }
}
