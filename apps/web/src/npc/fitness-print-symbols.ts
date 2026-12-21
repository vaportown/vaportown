import { A,B,C,ground,inks,tau,type PrintPen } from "./fitness-print-pen";

export function symbols(id:number,p:PrintPen) {
  const {c,random,at,path,box,tile,oval,line,star,ring}=p;
  if(id===53 || id===54) {
    for(let i=0;i<167;i++) {
      const x=random()*1000,y=random()*1000,r=2.6+7.1*random();
      tile(x,y,30,()=>i%6 ? oval(0,0,r,i%2 ? A : C) : star(0,0,2.8*r,4,.26,A));
    }
    if(id===54) return;
    for(let j=0;j<6;j++) {
      const x=random()*1000,y=random()*1000;
      const pts=Array.from({length:6},(_,q)=>[(random()-.5)*173,(q-3)*67+54*random()] as const);
      tile(x,y,284,()=>{
        for(let i=1;i<pts.length;i++) line(...pts[i-1]!,...pts[i]!,A,2.4);
        for(const [u,v] of pts) {
          oval(u,v,13,B);
          ring(u,v,19,C,3);
          star(u,v,17,6,.5,A);
        }
      });
    }
  } else if(id===55 || id===57 || id===59) {
    for(let i=0;i<6;i++) for(let j=0;j<3;j++) {
      const x=(j+i%2*.5)*1000/3,y=i*1000/6,rot=random()*tau;
      tile(x,y,155,()=>{
        if(id===57) {
          for(let k=0;k<6;k++) at(0,0,1,k*tau/6,()=>{
            path("M0 0V-108M-16 -97L0 -85 16 -97M-24 -82L0 -63 24 -82M-8 -20L-29 -57L0 -42L29 -57L8 -20",undefined,A,5);
            oval(0,-108,6,B);
          });
          star(0,0,46,6,.42,C,Math.PI/6);
          star(0,0,29,6,.64,B,Math.PI/6);
        } else if(id===59) {
          for(let k=0;k<3;k++) at(0,0,1,rot+k*tau/3,()=>{
            at(0,0,1,0,()=>ring(0,0,103,inks[k],7),.39);
            oval(103,0,13,inks[k]);
          });
          oval(0,0,18,C);
        } else if((i+j)%2) {
          oval(0,0,93,A);
          oval(38,-27,86,ground);
          star(34,-19,46,5,.4,C,rot);
          ring(0,0,105,B,5,.26*tau,.99*tau);
        } else {
          for(let k=0;k<12;k++) at(0,0,1,k*tau/12,()=>{
            path("M-18 -55Q2 -68 8 -112Q23 -97 14 -58Z",k%2 ? A : B);
          });
          oval(0,0,59,C);
          ring(0,0,46,B,6);
          star(0,0,22,8,.74,A);
        }
      });
    }
  } else if(id===56) {
    for(let j=-1;j<12;j++) for(let i=-1;i<=5;i++) at(i*200+j%2*100,j*100,1,0,()=>{
      path("M-98 -8Q-77 -90 0 -136 Q75 -93 98 -8Z",B,A,8);
      path("M-84 -8 Q-44 -81 0 -113 Q42 -71 84 -8Z",ground,A,4);
      path("M-11 -55L0 -103L12 -55L0 -29Z",C);
    });
  } else if(id===58) {
    for(let j=-1;j<=4;j++) for(let i=-1;i<=4;i++) at(i*250,j*250,1,0,()=>{
      ring(0,0,154,ground,44);
      ring(0,0,154,A,32);
      ring(0,0,154,B,7);
      star(0,0,61,4,.48,C);
    });
    // Alternate the visible ribbon at successive crossings.
    for(let j=-1;j<=4;j++) for(let i=-1;i<=4;i++) {
      for(let k=0;k<4;k++) for(const [index,w] of [44,32,7].entries())
        ring(i*250,j*250,154,[ground,A,B][index],w,k*tau/4+.385,k*tau/4+.913);
    }
  } else if(id===60) {
    c.lineCap="square";
    c.lineJoin="miter";
    for(let j=0;j<4;j++) for(let i=0;i<4;i++) {
      const flip=random()<.5 ? -1 : 1;
      at(i*250+125,j*250+125,flip,Math.floor(random()*4)*tau/4,()=>{
        for(let k=0;k<6;k++) {
          const a=k*28-72,u=k*23-75;
          path(`M-125 ${a}H${u-17}l30 -30 V-125`,undefined,k%3 ? A : B,k===2 ? 9 : 4);
          ring(u+13,a-30,6,C,4);
        }
        for(let k=0;k<4;k++) {
          const a=k*25;
          path(`M125 ${a-7}h${-70+k*16}l-30 30V125`,undefined,A,4);
        }
        box(-91,27,73,73,B);box(-83,35,57,57,ground);box(-76,42,43,43,C);
      });
    }
  } else if(id===61) {
    for(let i=0;i<=6;i++) {
      const u=i*1000/6;
      for(const w of [32,19,8,2]) {
        c.globalAlpha=w===2 ? 1 : .085*(32/w);
        line(0,u,1000,u,w===2 ? A : B,w);
        line(u,0,u,1000,w===2 ? A : C,w);
      }
      c.globalAlpha=1;
    }
  } else if(id===62) {
    for(let i=0;i<25;i++) {
      const x=random()*1000,y=random()*1000,s=.38+.79*random(),r=tau*random();
      tile(x,y,159,()=>at(0,0,s,r,()=>{
        for(let k=0;k<13;k++) at(0,0,1,k*tau/13,()=>{
          const color=inks[(i+k%2)%3]!;
          path("M-3 -31L0 -91L4 -31Z",color);
          oval(0,-101,6,C);
          if(k%2) oval(0,-119,3.57,color);
        });
        star(0,0,31,6,.56,B);
      }));
    }
  } else if(id===63) {
    c.lineCap="square";
    for(let j=0;j<40;j++) for(let i=0;i<40;i++) {
      const u=Math.abs(i%10-5),v=Math.abs(j%10-5);
      const shade=(v===u || u+v===7) ? A : u+v<=2 ? C : !u || !v ? B : "";
      if(!shade) continue;
      const x=i*25+12.5,y=j*25+12.5;
      line(x-7,y-7,x+7,y+7,shade,8);line(x-7,y+7,x+7,y-7,shade,8);
    }
  } else if(id===64) {
    for(let j=0;j<8;j++) for(let i=0;i<8;i++) {
      const x=(i+.5)*125,y=(j+.5)*125;
      const dx=Math.cos(tau*y*.001),dy=Math.sin(tau*x*.001);
      oval(x,y,62,A);
      oval(x+dx*14,y+dy*14,44,B);
      oval(x+dx*23,y+dy*23,31,C);
      oval(x+dx*31,y+dy*31,19,ground);
    }
  }
}
