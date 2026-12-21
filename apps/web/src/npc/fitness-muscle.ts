import { MathUtils } from "three";
import { adiposity } from "./fitness-physique";
import type { Profile } from "./roster";

const smooth=MathUtils.smoothstep;
const bell=(d:number,width:number)=>Math.exp(-(d*d)/(width*width));

// Add the chest and back silhouette over the MPFB mass targets.
export function torsoDepth(x:number,y:number,z:number,relief:number,suit:boolean) {
  const ax=Math.abs(x);
  if(y<.84 || y>1.52 || ax>.266 || !relief) return 0;
  if(z<.008) {
    // The long columns beside the spinous processes run from the
    // pelvis toward the ribs. Blend the latissimus into the same
    // sheet before adding the much shallower scapular relief.
    const spine=bell(x,.024)*bell(y-1.226,.197);
    const column=bell(ax-.038-.097*(y-1.105),.035)*bell(y-1.137,.176);
    const blade=bell(ax-.097-.22*(y-1.31),.059)*bell(y-1.312,.083);
    const lat=bell(ax-.107-.25*(y-1.21),.051)*bell(y-1.215,.127);
    return -relief*(1-smooth(z,-.049,.008))
      *(.0039*blade+.0057*lat+.0035*column-.0022*spine);
  }
  const front=smooth(z,.045,.105);
  if(!front) return 0;
  return relief*front*(suit ? .38 : 1)*.008*bell(ax-.084,.071)*bell(y-1.306,.05);
}

// Use the humerus frame for deltoid breadth so a frame edit cannot also
// scale the distance of the entire arm from the spine. Clavicle and
// scapular landmarks cross the collar and use identical coordinates on
// the upper arm, restored torso and undershirt.
export function shoulderShape(p:Profile,x:number,y:number,z:number,suit:boolean,
  shiftX:number,shiftY:number,shiftZ:number) {
  const ax=Math.abs(x),sign=Math.sign(x);
  const u=.669*(ax-.181)-.743*(y-1.4),r=.743*(ax-.181)+.669*(y-1.4);
  const fit=p.definition*.5,fat=adiposity(p);
  const relief=(.31+.69*fit)*(1-.75*fat);
  const crest=bell(ax-.185,.045)*bell(y-1.452,.043)*bell(z-.011,.071);
  const cuff=smooth(ax,.135,.202)*smooth(y,1.183,1.267)*(1-smooth(y,1.456,1.516));
  const cap=cuff*bell(u-.051,.104)*bell(z-.022,.092);
  const radius=cap*smooth(r,-.012,.044)*(.009*(p.frame-1)+.003*(p.build-1)
    +(.0052*p.sex-.0054)*(.46+.54*fit));
  const front=smooth(z,.021,.064),rear=1-smooth(z,-.023,.017);
  // The three heads converge on the shaft. A small relief between the
  // heads fades before the actual insertion.
  const overlap=bell(u-.104+.51*Math.abs(z-.022),.027)*bell(r-.037,.036);
  const bellies=cap*bell(r-.012,.052)*bell(u-.036,.076);
  let depth=relief*((.0035*front-.0046*rear)*bellies-.0024*(front-rear)*overlap);
  const fold=bell(ax-.181,.033)*bell(y-1.319,.06);
  depth+=.005*fold*smooth(z,.032,.081);
  if(ax<.238 && y>1.209) {
    // The clavicle changes curvature before the acromion. Leave a soft
    // hollow above it, and carry the scapular spine across the back.
    const shoulder=smooth(ax,.008,.042)*(1-smooth(ax,.145,.217));
    const h=1.394+.213*ax+.0058*Math.sin(30*ax);
    const notch=bell(x,.015)*bell(y-1.403,.016);
    const clavicle=shoulder*(.0058*bell(y-h,.013)-.0031*bell(y-h-.022,.018))-.0034*notch;
    const joint=bell(ax-.149+.57*(y-1.342),.015)*bell(y-1.347,.057);
    const ridge=bell(ax-.111,.077)*bell(y-1.358-.34*(ax-.095),.034);
    const medial=bell(ax-.055+.15*(y-1.329),.026)*bell(y-1.32,.076);
    const infra=bell(ax-.107-.21*(y-1.328),.055)*bell(y-1.322,.065);
    const layer=suit ? .57 : 1;
    depth+=layer*relief*(front*(clavicle-.0028*joint)
      -rear*(.0032*ridge-.0009*medial+.0029*infra));
  }
  // The upper arm and lateral rib cage can grow into each other at
  // the axillary apex. Retain the crease of the fitted base, sharing a
  // translation across both lips. Allow free expansion farther away.
  const base=p.build-1,wide=p.frame-1;
  const gain=MathUtils.clamp(.47*base+.59*fat+.09*wide,0,.92);
  const share=gain*bell(ax-.173,.034)*bell(y-1.333,.046)*bell(z-.008,.056);
  const carry=.0051*base+.0037*wide+.0025*fat;
  const drop=-(.011-.004*p.sex)*fat;
  const X=sign*.743*radius+share*(sign*carry-shiftX);
  const Y=.669*radius-.007*fold-.004*crest+share*(drop-shiftY);
  return [X,Y,depth+share*(-.002*fat-shiftZ)] as const;
}
