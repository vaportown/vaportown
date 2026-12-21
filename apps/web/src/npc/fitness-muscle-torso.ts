import { MathUtils } from "three";
import { abdominalDepth, abdominalShape } from "./fitness-abdomen";
import { torsoDepth } from "./fitness-muscle";
import { legShape } from "./fitness-muscle-leg";
import { adiposity } from "./fitness-physique";
import type { Profile } from "./roster";

const smooth=MathUtils.smoothstep;
const bell=(u:number,r:number)=>Math.exp(-u*u/(r*r));

const abdominalBulk=(p:Profile)=>.54*adiposity(p)+.27*p.waist/3+(p.volume===1 || p.volume===3 ? .19 : 0);

// All coordinates are in the neutral atlas, in metres. Apply the same
// contour to the muscle targets, contact mesh and both halves of the suit.
// A lined top changes the contact surface before the panels are cut.
export function torsoForm(p:Profile,suit:boolean,rest:Float32Array) {
  const build=p.build-1,frame=p.frame-1,sex=p.sex;
  const soft=adiposity(p),girth=1-.20*soft;
  const relief=[0,.55,1][p.definition]!*(1-.77*soft);
  const waistVolume=p.volume===1 || p.volume===3,hipVolume=p.volume>=2;
  const abdomen=abdominalBulk(p),wall=abdominalShape(p);
  const hip=.33*soft+.37*p.hips/3+(hipVolume ? .3 : 0);
  const chest=.46*soft+.54*p.chest/3;
  const rearMass=hip*(.4+.6*hip);
  const width=.124+.021*abdomen;
  const flatten=(.007+.0185*abdomen)*abdomen;
  return (x:number,y:number,z:number,X:number,Y:number,Z:number,k:number,i:number)=>{
    const ax=Math.abs(x),side=Math.sign(x);
    const torso=bell(y-1.13,.31)*(1-smooth(ax,.16,.28));
    const pelvis=bell(y-.918,.129);
    const shoulder=bell(y-1.366,.095)*smooth(ax,.075,.18);
    const thigh=bell(y-.703,.163);
    const waist=waistVolume ? bell(y-1.094,.164)*(1-smooth(ax,.091,.244)) : 0;
    const hips=hipVolume ? pelvis : 0;
    const leg=p.volume===3 ? thigh : 0;
    const outer=smooth(ax,.045,.18);
    const lowCore=bell(y-1.088,.132)*(1-smooth(ax,.076,.238));
    const upperLeg=bell(y-.693,.121)*smooth(y,.50,.59)*(1-smooth(y,.788,.87));
    X+=k*(x*(.18*waist+.10*hips+.045*p.waist*lowCore+.034*p.hips*pelvis)
      +.055*p.thighs*side*(ax-.118)*upperLeg*smooth(ax,.068,.132));
    X*=1+k*(build*(.083*torso+.035*shoulder)+frame*(.058*shoulder-.046*pelvis)
      -outer*((sex ? .049 : .087)*bell(y-.846,.136)+.102*bell(y-.688,.138)));
    Z+=k*((z-.025)*(.285*waist*girth+.19*hips+.16*leg+.066*p.thighs*upperLeg
      +build*(.094*torso+.13*thigh+.106*pelvis)-.068*frame*pelvis)
      +.104*p.waist*girth*(z-.018)*lowCore);

    // The inside of each thigh can only expand into its half of the gap.
    const delta=(ax-.131)*(.19*leg+.21*thigh*build)*(1-smooth(y,.779,.88))
      -.014*bell(y-.747,.099)*bell(ax-.038,.033)*smooth(ax,.004,.024);
    const room=Math.max(1e-6,.59*Math.abs(X));
    X+=k*side*(delta<0 ? room*Math.tanh(delta/room) : delta);
    Z+=k*torsoDepth(x,y,z,relief,suit);
    const frontWall=smooth(rest[3*i+2]!,.056,.112);
    if(frontWall && y>.82 && y<1.39)
      Z+=k*(suit ? .38 : 1)*frontWall*abdominalDepth(wall,rest[3*i]!,rest[3*i+1]!);
    if(y>.139 && y<.866) {
      const [dx,dz]=legShape(p,x,y,z,suit);
      X+=k*dx;
      Z+=k*dz;
    }

    if(y>.56 && y<1.24) {
      // Transition from the iliac crest past the greater trochanter
      // into the lateral thigh. The two bases differ by over 20 mm in
      // the height and depth of the natural narrowing here.
      const trochanter=bell(y-.898+.043*hip,.083);
      const lateral=smooth(ax,.086,.171);
      const band=(.0035+.0098*sex+.0029*soft-.0045*sex*soft)*trochanter;
      const taper=(.002+.0058*sex)*(1-.64*hip)*bell(y-.746,.102);
      X+=k*side*lateral*(band-taper);

      // Broad gluteal contour. Distribute a large volume change into
      // the proximal hamstring and high hip before the base, regional
      // and pelvic depth edits can stack at the same point.
      const rear=k*(1-smooth(z,-.055,.012));
      const lobe=bell(ax-.077+.1*(y-.919),.094);
      const seat=bell(y-.909,.111),ham=bell(y-.793,.076);
      const glute=(.0074+.0017*(1-hip))*p.hips*seat*lobe;
      // Carry the soft tissue over the crest into the lower back. Use
      // overlapping lobes instead of a sharp turn at the waistband.
      const lumbar=bell(y-1.059,.116)*(.86+.14*bell(ax-.072,.061));
      const loaded=rearMass*(.015*bell(y-.912,.098)-.012*ham-.0175*lumbar)
        *(1-smooth(y,1.167,1.237));
      Z+=rear*(loaded-glute-(.002+.0038*sex)*seat*lobe-.0033*ham*bell(ax-.095,.072));
      // Carry the lower contour down the hamstring instead of letting
      // the seat and thigh meet at a sharp shelf. The opposed lobes
      // exchange equal sagittal area before edge taper and skinning.
      const width=.071;
      const sweep=bell(y-.879,width)-bell(y-.772,width);
      const transfer=.0019*relief+.0066*rearMass;
      Z+=rear*transfer*sweep*bell(ax-.099,.078)*smooth(y,.56,.65);
      const tract=bell(y-.82,.069)-.65*bell(y-.713,.096);
      X+=side*k*lateral*tract*(.0011+.0037*hip)*smooth(y,.56,.627);
      Y-=rear*.0095*hip*seat*lobe;
    }

    if(y>.84 && y<1.44 && z>.031) {
      // A fuller lower abdomen hangs below the centre of the waist.
      // Limit the hollow at the midline as the superficial layer grows.
      const front=k*smooth(z,.031,.105);
      const envelope=bell(ax,.149+.022*abdomen)*bell(y-1.044,.117);
      const rib=bell(ax,.14)*bell(y-1.144,.077);
      const navel=bell(x,.039)*bell(y-1.105,.081);
      Z+=front*abdomen*(.0195*envelope+.011*navel+(.0065+.004*sex)*rib);
      Y-=front*abdomen*.019*envelope;

      // A broad chest and a projecting front are independent changes.
      // Carry the lower pole with the weight of the added material.
      const center=.076+.005*sex;
      const panel=bell(ax-center,.074+.012*sex)*bell(y-1.279-.017*sex,.078);
      const mass=chest*bell(ax-center,.086)*bell(y-1.264,.087);
      Z+=front*(.0086*p.chest*panel+.0052*mass);
      Y-=front*(.012-.005*sex)*mass;
    }
    // The costal arch spreads a broad upper abdomen to either side.
    // In each horizontal slice use the area-preserving map generated
    // by depth * x * exp(-(x/width)^2) * smooth(z). Evaluate both
    // derivatives at the same implicit X, before sewing the panel.
    if(flatten && k && Y>1.055 && Y<1.313 && Z>.031) {
      const depth=flatten*k*bell(Y-1.188,.079)*smooth(Y,1.055,1.108)*(1-smooth(Y,1.262,1.313));
      const t=Math.min(1,(Z-.031)/.198);
      const g=t*t*(3-2*t),slope=6*t*(1-t)/.198;
      const q=X;
      for(let i=0;i<5;i++) X=q+depth*slope*X*bell(X,width);
      const ratio=X/width;
      Z-=depth*g*(1-2*ratio*ratio)*Math.exp(-ratio*ratio);
    }
    return [X,Y,Z] as const;
  };
}
