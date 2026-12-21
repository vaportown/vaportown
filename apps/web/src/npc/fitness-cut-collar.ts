import { type BufferGeometry, MathUtils } from "three";
import { frontAngle, type Drafting } from "./fitness-cut-draft";
import type { CutShape } from "./fitness-cut-book";

const {abs,PI,sin,cos,min,max}=Math;
const {smoothstep:smooth,lerp}=MathUtils;
const tau=2*PI;

// Grade from the two centre seams of the fitted bodice. Its throat
// drops farther than the nape on a broad neck. Use the cut, so changing
// the collar mid-stride doesn't bake a moving fold into the new band.
function standSeam(top:BufferGeometry) {
  const cut=top.getAttribute("cutPosition");
  let throat=0,nape=0;
  for(let i=0;i<cut.count;i++) {
    if(abs(cut.getX(i))>.012) continue;
    if(cut.getZ(i)>.025) throat=max(throat,cut.getY(i));
    else nape=max(nape,cut.getY(i));
  }
  return {throat,nape};
}

// All collars have a separate neck seam. The stand rolls out from
// the back of the neck, while a facing opens down the front. The
// two parts of a notched collar only meet at the gorge.
function neck(d:Drafting,kind:number,base:number,seam?:ReturnType<typeof standSeam>) {
  const round=kind===1,stand=kind===2,shawl=kind===4,sailor=kind===5;
  const turn=round ? 0 : stand ? .057 : shawl ? .33 : .573;
  // Leave 8 mm below the neckline for the seam allowance. Taper
  // the opening to the stud, keeping the neck closed beneath it.
  const depth=seam ? .042 : stand ? .034 : round ? .025 : .037;
  const riseAbove=.034;
  d.sheet(64,8,.493,depth,(u,v)=>{
    const gap=seam ? turn*(1-smooth(v,.09,.45)) : turn;
    const a=lerp(gap,tau-gap,u),angle=abs(frontAngle(a));
    const front=1-smooth(angle,.04,1.675);
    const height=seam ? lerp(seam.throat,seam.nape,smooth(angle,.32,1.675))+riseAbove :
      stand ? 1.524-.019*front : round ? 1.469-.062*front : 1.487-.038*front;
    const rise=stand ? .0029*sin(PI*v)+.0017*(1-v) : .0029*sin(PI*v);
    return {a,h:height-v*depth,d:base+rise,
      tone:round ? .739 : sailor ? .55 : 1.086,motion:.124,rim:round ? depth*min(v,1-v) : min(depth*min(v,1-v),.493*min(u,1-u))};
  });
  if(stand) d.button(0,seam ? seam.throat+riseAbove-depth/2 : 1.488,base+.0046,.0052);
}

function lapel(d:Drafting,deep:boolean,base:number) {
  for(const side of [-1,1]) {
    // Variable distance from the fold makes a pair of ribbed rolls.
    d.sheet(12,26,.078,.241,(u,v)=>{
      const x=side<0 ? 1-u : u;
      const a=.418*(1-v)+(.19+.295*x)*(1-.915*v);
      const h=1.439-(deep ? .229 : .144)*v-.018*x;
      const fold=.0128*sin(PI*x)*(.92-.57*v)+.0041*smooth(v,.7,1);
      const notch=.058*max(abs(v-.151)*5.1-.125,.93-x);
      return {a:side*a,h,d:base+.0038+fold,clip:notch,tone:.96,motion:.371};
    });
    d.sheet(15,11,.104,.072,(u,v)=>{
      const x=side<0 ? 1-u : u;
      const a=lerp(.38,1.81-.665*v,x);
      const h=1.474-.112*v*(1-.54*x)-.022*(1-x);
      return {a:side*a,h,d:base+.008+.0059*sin(PI*v)+.0029*x,
        clip:.055*(.731+.45*v-x+.245*(1-v)**3),tone:1.081,motion:.239};
    });
  }
}

function shawl(d:Drafting,base:number) {
  for(const side of [-1,1]) d.sheet(16,49,.091,.475,(u,v)=>{
    const x=side<0 ? 1-u : u;
    const x0=(.477+.526*(1-v)**3)*(1-smooth(v,.02,.78));
    const width=.518-.282*smooth(v,.415,.79);
    const a=x0+width*x-.052;
    const roll=.013*(.574+.426*(1-v))*sin(PI*x)**2;
    return {a:side*a,h:1.467-.498*v-.034*x*(1-v),
      d:base+.003+roll+.002*(side>0 ? 1 : 0),tone:.87,motion:.41};
  });
}

function sailor(d:Drafting,base:number) {
  // Squared fall on the back, two tapering tails, three piped rows
  // running around the outer edge of the fall.
  d.sheet(55,27,.339,.253,(u,v)=>{
    const a=PI+(2*u-1)*(1.813-.751*smooth(v,0,.367));
    const h=lerp(1.482,1.216,v);
    const edge=min(.339*min(u,1-u),.253*(1-v));
    const braid=smooth(edge,.001,.011)*(1-smooth(edge,.028,.034))*(.5+.5*cos(tau*edge/.008));
    return {a,h,d:base+.0026+.0029*v+.00084*braid,tone:.454+.827*braid,motion:.596};
  });
  for(const side of [-1,1]) d.sheet(14,28,.065,.269,(u,v)=>{
    const x=side<0 ? 1-u : u;
    const a=(.976+.709*x)*(1-v)**1.44+.155*x;
    const h=1.477-.246*v-.03*x*(1-v);
    const braid=smooth(x,.43,.55)*(1-smooth(x,.81,.96))*(.5+.5*cos(tau*x*7));
    return {a:side*a,h,d:base+.003+.0034*sin(PI*x),tone:.454+.887*braid,motion:.375};
  });
  for(const side of [-1,1]) d.sheet(7,16,.034,.159,(u,v)=>({
    a:side*(.048+.149*v)+.183*(u-.5),
    h:1.26-.145*v-.016*u,d:base+.012+.006*cos(v*6)+.007*v,
    tone:.683,motion:.71,
  }));
  d.button(0,1.25,base+.019,.0138,.77,.11);
}

function cross(d:Drafting,base:number) {
  for(const side of [-1,1]) d.sheet(10,42,.052,.579,(u,v)=>{
    const edge=lerp(1.148,-.985,v**.74);
    const a=side*edge+(.569-.219*v)*(u-.5);
    const overlap=side>0 ? .0045*smooth(v,.047,.272) : 0;
    return {a,h:1.472-.414*v+side*.02*(u-.5),d:base+.008+overlap+.0026*sin(PI*u),
      tone:side>0 ? .68 : .779,motion:.226};
  });
}

export function sewCollar(d:Drafting,id:number,shape:CutShape|undefined,base:number,top?:BufferGeometry) {
  if(!id) return;
  neck(d,id,base,id===2 && shape==="bodice" && top ? standSeam(top) : undefined);
  if(id===3) lapel(d,shape==="belted" || shape==="cutaway",base);
  if(id===4) shawl(d,base);
  if(id===5) sailor(d,base);
  if(id===6) cross(d,base);
}
