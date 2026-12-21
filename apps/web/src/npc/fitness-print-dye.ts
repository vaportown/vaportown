import { A,B,C,ground,tau,type PrintPen } from "./fitness-print-pen";

const unit=(v:number)=>v-Math.floor(v);
const clip=(v:number)=>Math.min(1,Math.max(0,v));
const ease=(v:number)=>v*v*(3-2*v);
const wave=(v:number)=>Math.sin(v*tau);
const centre=(v:number)=>unit(v)-.5;
const fade=(a:number,b:number,v:number)=>ease(clip((v-a)/(b-a)));

// Wrap the noise lattice before interpolation. Dyed edges meet in
// value and slope across the block, including half-drop repeats.
function field(random:()=>number) {
  const d=Float32Array.from({length:128*128},()=>random()-.5);
  return (u:number,v:number,n:number,m=n)=>{
    const x=n*unit(u),y=m*unit(v),i=Math.floor(x),j=Math.floor(y);
    const a=(i+1)%n,b=(j+1)%m;
    const dx=ease(x-i),dy=ease(y-j);
    return (d[i+j*128]!*(1-dx)+d[a+j*128]!*dx)*(1-dy)
      +(d[i+b*128]!*(1-dx)+d[a+b*128]!*dx)*dy;
  };
}

function spots(p:PrintPen) {
  const {random,tile,at,oval}=p;
  for(let j=0;j<6;j++) for(let i=0;i<6;i++) {
    const x=(i+j%2*.5+random()*.52)*1000/6,y=(j+random()*.49)*1000/6;
    const rotation=random()*tau,r=.61+random()*.74;
    const parts=Array.from({length:6},(_,n)=>({
      theta:n*tau/6+random()*.58,width:16+11*random(),radius:32+16*random(),shade:random()>.14,
    }));
    tile(x,y,118,()=>at(0,0,r,rotation,()=>{
      oval(0,0,44,B,38);
      for(const {theta:t,radius:w,width,shade} of parts) {
        if(shade) oval(w*Math.cos(t),.87*w*Math.sin(t),width,A,11.5,t+Math.PI*.5);
      }
      oval(-8,61,12,A,15);
    }));
  }
}

export function dye(id:number,p:PrintPen) {
  const {random,c,at,ring,path,oval,line}=p;
  if(id===47) return spots(p);
  if(id===48 || id===52) {
    const n=id===48 ? 6 : 4;
    for(let j=-1;j<=n*2+1;j++) for(let i=-1;i<=n;i++) {
      at((i+j%2*.5)*1000/n,j*500/n,6/n,0,()=>{
        if(id===48) {
          path("M-93 2 Q-78 -152 0 -123Q78 -152 93 2Z",ground,A,11);
          path("M-69 -18 Q0 -177 69 -18 Q25 -69 0 -33Q-25 -69 -69 -18Z",B);
          line(0,-102,0,-71,C,5);
        } else {
          const d="M-102 -1 C-147 -22 -116 -72 -74 -64Q-80 -93 -51 -86C-33 -145 50 -142 60 -83Q90 -101 93 -65 C154 -61 139 10 111 14Z";
          path(d,B,A,6.2);
          at(6,-7,.879,0,()=>path(d,ground,C,2));
          ring(-19,-73,26,A,4,Math.PI*.45,Math.PI*2.24);
          oval(-16,-72,14,C);
          line(-37,-37,56,-37,A,6);
        }
      });
    }
    return;
  }
  const noise=field(random);
  const size=c.canvas.width;
  const out=c.createImageData(size,size),bytes=out.data;
  const angle=random()*tau;
  for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
    const x=(i+.5)/size,y=(j+.5)/size;
    const u=id===50 ? Math.floor(x*60)/60 : x,v=id===50 ? Math.floor(y*60)/60 : y;
    const broad=noise(u,v,5),mid=noise(u,v,12),fine=noise(u,v,36);
    const t=broad+.48*mid+.163*fine;
    let a=0,b=0,k=0;
    switch(id) {
      case 37: { // dyed before weaving, with small offsets along warp
        const edge=.064*noise(x,y,112,3)+.072*noise(x,y,49,4);
        const shape=Math.abs(centre(4*x))+.68*Math.abs(centre(2*y+edge));
        a=fade(.46,.425,shape);
        b=fade(.35,.318,shape)-fade(.26,.228,shape);
        k=fade(.174,.136,shape)+.87*fade(.044,.013,Math.abs(shape-.615));
        break;
      }
      case 38: { // wax reserve with fine branching fissures
        const r=Math.hypot(centre(5*x),centre(5*y));
        const phi=Math.atan2(centre(5*y),centre(5*x));
        const edge=r+.074*Math.cos(8*phi)+.025*t;
        a=fade(.393,.372,edge);
        b=fade(.044,.02,Math.abs(edge-.303));
        const split=Math.abs(t+.04*noise(x,y,120));
        k=Math.max(fade(.028,.005,split),fade(.162,.12,r));
        break;
      }
      case 39: {
        const radial=Math.hypot(x-.5,y-.5);
        const phi=Math.atan2(y-.5,x-.5);
        const radius=radial+.08*t+.07*fine+.013*Math.cos(phi*51);
        const w=wave(5.68*radius);
        a=fade(-.26,.43,w)*fade(.495,.442,radial);
        b=fade(.22,.51,wave(4.18*radius+.13))*fade(.495,.44,radial);
        k=fade(.77,.945,wave(9*radius))*.76*fade(.495,.44,radial);
        break;
      }
      case 40: {
        const r=Math.hypot(centre(4*x+.034*t),centre(4*y+.021*mid));
        const phi=Math.atan2(centre(4*y),centre(4*x));
        const strand=.63+.39*Math.sin(29*phi+5*t);
        a=fade(.219,.116,Math.abs(r-.266))*strand;
        b=fade(.046,.006,Math.abs(r-.15+.026*t));
        k=fade(.038,.006,Math.abs(r-.512))*.72;
        break;
      }
      case 41: {
        const phase=4*x+2*y+2.1*wave(x+y+.069*mid)+.72*wave(y*2+.461*broad);
        a=fade(-.79,.39,wave(phase));
        b=fade(.59,.71,wave(phase-.189));
        k=fade(.899,.991,wave(phase*3))*.87;
        break;
      }
      case 42: {
        const tone=.5+.5*Math.cos(tau*y+angle);
        a=fade(.11,.69,tone);
        b=fade(.57,.95,tone);
        k=fade(.86,1,tone)*.41;
        break;
      }
      case 43:
        a=clip(1.25*t+.42);b=clip(.73*mid+.284);k=clip(.42*fine+.24*broad);
        break;
      case 44: {
        const stain=wave(2*y+.049*t+.029*fine+angle);
        a=fade(-.67,.55,stain);
        b=fade(-.27,.195,stain)*fade(.88,.633,stain);
        k=fade(.123,.042,Math.abs(stain-.18));
        break;
      }
      case 45:case 46: {
        const bend=3*broad+.831*mid+.158*fine;
        const stripe=wave(9*x-3*y+bend*.64+.357*wave(2*x+3*y));
        a=fade(.032,.196,stripe+1.35*broad);
        if(id===46) {
          const patch=wave(11*x-2*y+.61*bend+.59*broad);
          a*=fade(.262,-.032,mid);
          b=fade(.64,.944,patch)*.81;
          k=fade(.32,.54,broad);
        }
        break;
      }
      case 49:case 50: {
        const edge=id===49 ? .014 : .0001;
        const patch=t+.242*noise(u,v,23);
        a=fade(-.185,-.185+edge,patch);
        b=fade(.053,.053+edge,patch);
        k=fade(.273,.273+edge,patch);
        break;
      }
      case 51: {
        const contour=5.3*(broad+.31*mid+.036*fine);
        a=fade(.066,.026,Math.abs(centre(contour)));
        b=fade(.117,.072,Math.abs(centre(contour/4)));
        k=fade(.192,.02,Math.abs(t))*.36;
        break;
      }
    }
    // Later inks knock out the earlier ones. The sum stays at or
    // below one even at antialiased crossings.
    const w=(j*size+i)*4;
    k=clip(k);b=clip(b)*(1-k);a=clip(a)*(1-k-b);
    bytes[w]=255*a;bytes[w+1]=255*b;bytes[w+2]=255*k;bytes[w+3]=255;
  }
  c.putImageData(out,0,0);
}
