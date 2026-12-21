import type { Stance } from "./fitness-kinetic-support";
import { MathUtils, type Vector4 } from "three";
import { adiposity } from "./fitness-physique";
import type { Profile } from "./roster";

const smooth=MathUtils.smoothstep;
const bell=(x:number,r:number)=>Math.exp(-((x/r)**2));

// The lower limb atlas has one broad channel each for the anterior thigh,
// posterior thigh and calf. Split the shapes by location and orientation.
// Vastus medialis is fuller distally, lateralis and rectus more proximally
// (PMCID PMC2100333, Fig. 3). Dimensions are rig-space metres.
export function legShape(p:Profile,x:number,h:number,z:number,suit:boolean) {
  const side=Math.sign(x);
  const u=Math.abs(x)-(.151-.102*(h-.513)-.032*bell(h-.695,.164)+.013*bell(h-.362,.109));
  const v=z-(.047+.013*bell(h-.601,.158)-.03*bell(h-.329,.153));
  const radius=Math.max(.026,Math.hypot(u,v));
  const lateral=u/radius,anterior=v/radius;
  const front=smooth(anterior,.12,.79),back=1-smooth(anterior,-.78,-.16);
  const margin=smooth(h,.139,.221)*(1-smooth(h,.762,.866))*smooth(Math.abs(x),.012,.049);
  const soft=adiposity(p),fat=1-.83*soft;
  const tone=.25+.375*p.definition;
  const thigh=(p.quads ? .54+.21*p.quads : .95)*tone*fat;
  const calf=(p.calves ? .54+.21*p.calves : .95)*tone*fat;
  const bone=(.41+.59*fat)*(suit ? .49 : 1);
  let radial=0;
  if(h>.4 && h<.636) {
    const cap=bell(u+.003+.11*(h-.516),.029)*bell(h-.516,.029);
    const edge=bell(Math.abs(u)-.033,.012)*bell(h-.511,.03);
    const tendon=bell(u+.006,.016)*bell(h-.478,.037);
    const tibia=bell(u+.003,.02)*bell(h-.455,.018);
    const condyles=bell(h-.504,.027)*smooth(Math.abs(lateral),.58,.992);
    radial+=bone*(front*(.008*cap-.0022*edge+.0021*tendon+.0026*tibia)+.0033*condyles);
    const hamstring=bell(Math.abs(lateral)-.66,.21)*bell(h-.529,.095);
    radial+=back*bone*(.0045*hamstring-.0038*bell(lateral,.42)*bell(h-.507,.044));
  }
  if(h>.481) {
    const medial=bell(lateral+.54-2.34*(h-.586),.36)*bell(h-.587,.059);
    const outer=bell(lateral-.79,.36)*bell(h-.689,.115);
    const rectus=bell(lateral-.085,.30)*bell(h-.715,.111);
    const cleft=bell(lateral-.395,.164)*bell(h-.687,.082);
    const biceps=bell(lateral-.552,.38)*bell(h-.707,.126);
    const semi=bell(lateral+.31,.392)*bell(h-.679,.124);
    radial+=thigh*smooth(h,.488,.548)*(front*(.0074*medial+.0053*rectus-.0024*cleft)
      +smooth(anterior,-.43,.26)*.0062*outer+back*(.0064*biceps+.0054*semi));
  }
  if(h<.515) {
    const ridge=bell(lateral+.117-.88*(h-.34),.148)*bell(h-.362,.101);
    const shin=bell(lateral-.49,.327)*bell(h-.342,.114);
    const medial=bell(lateral+.395-.96*(h-.361),.504)*bell(h-.353,.089);
    const outer=bell(lateral-.469,.413)*bell(h-.387,.069);
    const fork=bell(lateral-.073,.199)*bell(h-.411,.051);
    const heel=bell(lateral,.254)*bell(h-.201,.071);
    radial+=(1-smooth(h,.445,.515))*(front*(bone*.0025*ridge+.0046*calf*shin)
      +back*(calf*(.0069*medial+.006*outer-.0027*fork)+bone*.0041*heel));
  }
  radial*=margin*(suit ? .72 : 1);
  // On the largest thigh the atlas, build and circumference edits
  // accumulate toward the hem. Exchange sagittal area across the
  // rectus belly with the derivative of a compact fourth-power lobe.
  // Taper toward the sartorius and lateral tract, away from both seams.
  const q=(h-.731)/.134;
  const bulk=.21*soft+.35*p.thighs/3+(p.volume===3 ? .23 : 0)+.21*Math.max(0,p.build-1);
  const wall=smooth(z,.063,.124)*smooth(Math.abs(x),.043,.088)*(1-smooth(Math.abs(x),.153,.206));
  const carry=(.0026*thigh+.026*bulk)*wall*q*Math.max(0,1-q*q)**3;
  return [side*lateral*radial,anterior*radial+carry] as const;
}

// Proxy for visible shortening. Angles are between bone axes, so a heel
// lift decreases the ankle angle on this skeleton. Keep the bent knee in
// the swing phase distinct from a load-bearing squat.
export function legActivation(load:Vector4,i:number,knee:number,ankle:number,heelY:number,toeY:number,stance?:Stance) {
  const contact=1-smooth(Math.min(heelY-.072,toeY-.011),.009,.086);
  const bend=smooth(knee,.06,1.565);
  const toeStand=1-smooth(ankle,.648,1.115);
  const rise=smooth(heelY-toeY,.059,.111);
  const kneeRelease=1-smooth(knee,1.38,2.18);
  const extensor=bend*(.21+.79*contact)*(.28+.72*kneeRelease);
  const plantar=(.59*toeStand+.41*rise)*(.28+.72*contact)*(.45+.55*kneeRelease);
  if(stance?.weight) {
    const q=stance.effort.getComponent(i),p=stance.effort.getComponent(i+2);
    const quad=(.21*bend+(.38+.41*bend)*q)*(.28+.72*kneeRelease);
    const calf=(.28*(.59*toeStand+.41*rise)+(.42+.3*rise)*p)*(.45+.55*kneeRelease);
    load.setComponent(i,extensor+stance.weight*(quad-extensor));
    load.setComponent(i+2,plantar+stance.weight*(calf-plantar));
    return;
  }
  load.setComponent(i,extensor);
  load.setComponent(i+2,plantar);
}

// Evaluate the same displacement on body, compression layers and clothing
// before skinning. Shortening of the calf redistributes the contour toward
// the two heads at different heights, leaving the ankle and heel fixed.
export const legShader=`
  float limbBell(float x) {return exp(-x*x);}
  vec3 limbShift(vec3 p,vec3 atlas,vec2 effort,float tone) {
    float h=p.y,side=sign(p.x);
    if(h<.13 || h>.891) return vec3(0.);
    vec2 center=vec2(.151-.102*(h-.513)-.032*limbBell((h-.695)/.164)+.013*limbBell((h-.362)/.109),
      .047+.013*limbBell((h-.601)/.158)-.03*limbBell((h-.329)/.153));
    vec2 d=vec2(abs(p.x),p.z)-center;
    vec2 axis=d/max(.028,length(d));
    float front=smoothstep(-.15,.68,axis.y),rear=1.-smoothstep(-.78,.01,axis.y);
    float medial=1.-smoothstep(-.65,.53,axis.x);
    float quad=smoothstep(.511,.575,h)*(1.-smoothstep(.744,.864,h));
    float calf=smoothstep(.163,.243,h)*(1.-smoothstep(.423,.49,h));
    float outer=limbBell((h-.692)/.102),inner=limbBell((h-.59)/.058);
    float heads=mix(limbBell((h-.4)/.061),limbBell((h-.367)/.081),medial);
    float tendon=limbBell((h-.251)/.071);
    float bellies=.0056*heads-.004*tendon;
    float size=tone*dot(atlas,vec3(.0042*quad,.003*quad,.0037*calf));
    float thigh=atlas.x*quad*effort.x*(.002+.0038*mix(outer,inner,medial))*(.42+.58*front);
    float back=atlas.y*quad*(1.-effort.x)*.0022*rear;
    float plant=atlas.z*calf*effort.y*bellies*(.25+.75*rear);
    float radius=size+thigh+back+plant;
    float shorten=effort.y*atlas.z*calf*rear*(.0034*tendon-.0018*heads);
    // Through-plane motion varies along and between quadriceps heads
    // (PMID 34943517). Center a shorter excursion over the medial
    // head and a longer one over the lateral head. The two components
    // below are the curl of C (1-u²)^3 z² / 2 in the sagittal plane.
    float head=smoothstep(.074,.163,abs(p.x));
    float span=.117+.032*head,u=(h-.661-.043*head)/span;
    float dome=max(0.,1.-u*u),z=max(0.,p.z-.051);
    float strength=.039*effort.x*atlas.x*dome*dome;
    shorten+=strength*dome*z;
    float transfer=3.*strength*u*z*z/span;
    float envelope=smoothstep(.13,.22,h)*(1.-smoothstep(.76,.89,h))*smoothstep(.014,.06,abs(p.x));
    return vec3(side*axis.x*radius,shorten,axis.y*radius+transfer)*envelope;
  }`;
