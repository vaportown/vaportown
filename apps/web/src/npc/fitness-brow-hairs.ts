import * as T from "three";
import type { Profile } from "./roster";
import { faceFibres, type frontSites, sampleSite } from "./fitness-fibres";

const steps=5;
const smooth=T.MathUtils.smoothstep;

// The flow starts nearly vertical at the medial end and turns towards
// the temple. The upper and lower rows meet in an off-centre ridge.
// Bind each knot independently so raising the brow moves the whole arc.
const browCuts=[
  {spread:1,reach:1,tilt:1,volume:1},
  {spread:.78,reach:.83,tilt:.94,volume:.61},
  {spread:1.15,reach:1.19,tilt:1.11,volume:1.38},
  {spread:1.05,reach:1.15,tilt:1.55,volume:.94},
  {spread:.92,reach:1.08,tilt:.87,volume:1.17},
];
export function browSpread(q:Profile) {
  return (q.sex ? .00518 : .00372)*browCuts[q.browHair]!.spread;
}

function pattern(locate:ReturnType<typeof frontSites>,q:Profile,g:T.BufferGeometry) {
  const rest=g.getAttribute("headRest");
  const first=new T.Vector3(),next=new T.Vector3();
  const strands=[];
  let seed=39082+7127*q.face+173*q.brows+561*q.sex;
  const random=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  const half=browSpread(q),cut=browCuts[q.browHair]!;
  const variant=1+.135*Math.sin(12*q.face+8*q.brows+5*q.sex);
  for(const side of [1,-1]) {
    const skew=side*q.asymmetry;
    const start=.0131+.00033*skew+.0013*random();
    const span=.0394+.0024*random()-.00018*skew;
    for(let i=0;i<515;i++) {
      const u=random();
      const tail=smooth(u,q.browHair===4 ? .35 : .56,1);
      const envelope=(.74+.26*smooth(u,0,.22))*(1-.68*tail)*variant;
      const root=(random()+random()+random()-1.57)*1.34*half*envelope;
      const stand=1-smooth(u,.002,.263);
      const length=(.00337+.00455*random())*cut.reach;
      const reach=length*(1-.756*stand)*(.94+.16*random());
      const lift=length*((.616*stand+.216*(random()-.49)+.093)*cut.tilt-.17*tail)-root*(.49+.46*random());
      const bow=length*(.17+.42*random())*(1-.44*tail);
      const rise=(.00045+.0008*random())*(1+stand*.26);
      const width=(.00003+.000022*random())*(q.sex ? 1.09 : .99)*cut.volume;
      const ramp=(.69+.31*smooth(u,.003,.081))*(1-.21*tail);
      const shade=.63+.83*random(),grey=random();
      // A fixed x increment gets stretched across the temples. Use
      // the length along the surface to limit the projected arc.
      const knots=[];
      const target=length*1.13+.00055;
      let extent=1;
      for(let fit=0;fit<3;fit++) {
        let arc=0;
        knots.length=0;
        for(let j=0;j<=steps;j++) {
          const t=j/steps;
          const x=start+span*u+t*reach*extent;
          const arch=1.668-.005*((x-.037)/.022)**2;
          const y=arch+root+(lift*t+t*(1-t)*bow)*extent;
          const site=locate(x*side,y);
          if(!site) break;
          sampleSite(next,rest,site);
          if(j) arc+=first.distanceTo(next);
          first.copy(next);
          knots.push({site,height:-.000034+rise*t*(2.72-2.12*t)});
        }
        if(arc<=target*1.03) break;
        extent*=target/arc;
      }
      if(knots.length===steps+1) strands.push({knots,width,ramp,shade,grey});
    }
  }
  return strands;
}

export function browHairs(skin:T.SkinnedMesh,g:T.BufferGeometry,locate:ReturnType<typeof frontSites>) {
  const hair=faceFibres("Brow fibres",skin,skin.skeleton.bones.findIndex(b=>b.name==="Head"),1030,steps);
  const p=g.getAttribute("position"),n=g.getAttribute("normal");
  const center=new T.Vector3(),normal=new T.Vector3(),hue=new T.Color();
  let hairs:ReturnType<typeof pattern>=[],key=-1;
  function fit(q:Profile,tint:T.Color) {
    const style=(((q.face*4+q.brows)*4+q.asymmetry)*2+q.sex)*browCuts.length+q.browHair;
    if(key!==style) {
      hairs=pattern(locate,q,g);
      hair.mesh.geometry.setDrawRange(0,hairs.length*steps*6);
      key=style;
    }
    const grey=q.hair===6 ? .27 : q.age===3 ? .097 : q.age===2 ? .018 : 0;
    let i=0;
    for(const {knots,width,ramp,shade,grey:seed} of hairs) {
      hue.copy(tint);
      if(q.hair===6) hue.setHex(0x342922);
      if(seed<grey) hue.setHex(0xaaa699);
      hue.multiplyScalar(shade);
      for(let j=0;j<knots.length;j++,i++) {
        const t=j/steps;
        hair.tint(i,hue,ramp*(1-.28*t),width*(1-.96*t*t));
      }
    }
    hair.paint();
  }
  function move() {
    let i=0;
    for(const {knots} of hairs) for(const {site,height} of knots) {
      sampleSite(normal,n,site).normalize();
      sampleSite(center,p,site).addScaledVector(normal,height);
      hair.point(i++,center,normal);
    }
    hair.finish();
  }
  return {fit,move,mesh:hair.mesh};
}
