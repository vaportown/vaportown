import { MathUtils, type Vector3 } from "three";
import { along, radial, side } from "./fitness-forearm";
import { adiposity, strengths } from "./fitness-physique";
import type { Profile } from "./roster";

const smooth=MathUtils.smoothstep;
const bell=(x:number)=>Math.exp(-x*x);

// A wider biceps also carries a broader proximal forearm. Preserve a
// smaller distal radius and taper to zero before reaching the hand.
// Relative muscle volumes tend to scale together (PMID 17241636).
// The specific radial offsets are estimates for these two meshes.
export function armSection(p:Profile) {
  const fat=adiposity(p),tone=strengths(p).biceps;
  const breadth=(.0012+.0053*tone+.00055*p.sex+.00065*(p.build-1))*(1-.65*fat);
  const relief=(.33+.77*tone)*(1-.69*fat);
  const landmark=(.87+.14*p.definition)*(1-.69*fat);
  const result:[number,number,number]=[0,0,0];
  return (x:number,y:number,z:number)=>{
    const sign=Math.sign(x),l=Math.abs(x)-.352475,h=y-1.207650,d=z-.018880;
    const u=.669657*l-.742654*h-.004924*d;
    const a=l*along[0]+h*along[1]+d*along[2];
    const r=l*side[0]+h*side[1]+d*side[2];
    const q=l*radial[0]+h*radial[1]+d*radial[2];
    const t=.636050*l-.678551*h+.367435*d;
    const wrist=1-smooth(a,.115,.184);
    const lower=wrist*smooth(t,-.012,.04)*smooth(a,-.026,.065);
    const upper=smooth(u,-.219,-.154)*(1-smooth(u,-.087,-.034))*(1-smooth(t,-.053,.006));
    if(!lower && !upper && (t<-.128 || t>.061)) return;
    const v=r-.005*wrist,f=q+.007*wrist;
    const radius=Math.hypot(v,f);
    const radialWeight=lower*(1-smooth(radius,.067,.086))/Math.max(.023,radius);
    const facing=f/Math.max(.023,radius);
    // Carry the radial ridge across the side of the joint into the
    // loading part of the forearm. The extensor group tapers sooner.
    const ridge=bell((a-.082)/.069)*smooth(facing,-.35,.68);
    const size=breadth*radialWeight*(.75+.32*ridge+.1*bell((a-.066)/.059));
    const span=Math.hypot(r,d);
    const biceps=upper*relief*smooth(d,-.004,.046)*(1-smooth(span,.077,.092))
      *(.0042*bell((u+.136)/.049)-.0031*bell((u+.072)/.041));
    // The fold runs across the angle bisector of the bent arm. Let
    // the distal belly taper as it approaches the crease and turn
    // toward the forearm.
    const front=smooth(d,.004,.035)*(1-smooth(span,.077,.098));
    const arc=front*smooth(t,-.128,-.09)*(1-smooth(t,.039,.061));
    const stem=bell((t-.004+.105*r)/.025);
    const belly=bell((t+.034-.23*r)/.032);
    const width=bell((r+.003)/.057);
    const taper=arc*width*(.70+.33*tone+.112*p.sex)*(.0128*stem-.0148*belly);
    const slide=taper*.31;
    const vx=size*v,vy=size*f;
    result[0]=x+sign*(vx*side[0]+vy*radial[0]+biceps*.039124+slide*.669657);
    result[1]=y+vx*side[1]+vy*radial[1]+biceps*.028655-slide*.742654;
    result[2]=z+vx*side[2]+vy*radial[2]+biceps*.998823+taper;
    // The epicondyles bracket the fold. The triceps tendon descends
    // between them to the olecranon. Leave a groove on its medial side
    // and continue the posterior ridge along the ulna (PMCID PMC5439187).
    // Millimetre offsets here are estimates for the common skeleton.
    const depth=-.213101*l+.30319*h+.928797*d;
    const band=smooth(t,-.107,-.055)*(1-smooth(t,.04,.098))*(1-smooth(Math.hypot(r,depth),.068,.091));
    if(band && depth<.033) {
      const margin=(1-smooth(depth,.003,.033))*landmark*band;
      const tip=bell((t+.008)/.026)*bell((r-.006)/.019);
      const tendon=bell((t+.052)/.039)*bell((r-.01)/.018);
      const ulna=bell((t-.048)/.056)*bell((r+.04*t-.005)/.014);
      const groove=bell((t+.012)/.04)*bell((r-.026)/.01);
      const medial=bell((t+.019)/.022)*bell((depth+.006)/.022)*smooth(r,.012,.037);
      const lateral=bell((t+.017)/.02)*bell((depth+.004)/.023)*smooth(-r,.013,.036);
      const head=bell((t-.018)/.018)*bell((depth-.007)/.023)*smooth(-r,.016,.039);
      const hollow=bell((t-.0005)/.017)*bell((depth+.011)/.024)*smooth(-r,.017,.041);
      const back=margin*smooth(-depth,.004,.029)
        *(.0031*tip+.00172*tendon+.00164*ulna-.00198*groove-.00053*bell((t+.036)/.017));
      const across=margin*(.00305*medial-.00232*lateral-.00148*head+.00148*hollow);
      result[0]+=sign*(across*side[0]+back*.213101);
      result[1]+=across*side[1]-back*.30319;
      result[2]+=across*side[2]-back*.928797;
    }
    return result;
  };
}

// During resisted elbow flexion brachioradialis also activates
// (PMID 29409427). Preserve the posterior border and shorten the
// proximal radial ridge toward the humerus. Its volume contribution
// is balanced with that of the upper arm in preserveFlex.
export function forearmFlex(x:number,y:number,z:number,sign:number,out:Vector3) {
  if(x*sign<.264 || y<1.12 || y>1.31 || z<-.071 || z>.165) return 0;
  const l=x*sign-.352475,h=y-1.207650,d=z-.018880;
  const a=l*along[0]+h*along[1]+d*along[2];
  if(a<=-.027 || a>=.138) return 0;
  const v=l*side[0]+h*side[1]+d*side[2]-.005;
  const f=l*radial[0]+h*radial[1]+d*radial[2]+.007;
  const radius=Math.hypot(v,f),r=Math.max(.019,radius);
  const gate=smooth(y,1.124,1.153)*smooth(a,-.027,.035)*(1-smooth(a,.087,.138))*(1-smooth(radius,.057,.076));
  if(!gate) return 0;
  const ridge=smooth((f-.24*v)/r,-.43,.67);
  const offset=gate*bell((a-.061)/.057);
  const b=offset*(.0038*ridge-.0013)/r;
  const shortening=-.0019*offset*ridge;
  out.set(sign*(b*(side[0]*v+radial[0]*f)+along[0]*shortening),
    b*(side[1]*v+radial[1]*f)+along[1]*shortening,
    b*(side[2]*v+radial[2]*f)+along[2]*shortening);
  return gate;
}
