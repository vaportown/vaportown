import type { Profile } from "./roster";
import type { Asset } from "./fitness-data";

const forms=["deltoids","biceps","forearms","pectorals","back","abdominals","quads","calves",
  "softArms","softLegs","softFace","softFemale","softMale"] as const;

export function checkForms(data:Asset) {
  for(const shape of forms) {
    const block=data.blocks.get("form:"+shape);
    if(!(block instanceof Int16Array) || block.length!==3*(data.vertices+data.skin))
      throw Error("Unexpected shape size for "+shape);
  }
}

// A single transform sets the display scale and converts studio loads
// into the units of the common rig.
export function actorScale(p:Profile) {
  const h=[.905,1,1.069][p.stature]!*(p.sex ? 1.06 : 1);
  return [h*(1+(p.build-1)*.048),h,h] as const;
}

// Both contact solvers and the tailors depend on the same rest surface.
export const bodyKey=(p:Profile)=>[p.sex,p.build,p.frame,p.definition,p.volume,p.chest,p.waist,p.hips,p.thighs,
  p.adiposity,p.deltoids,p.arms,p.pectorals,p.back,p.core,p.intersections,p.quads,p.calves,
  !p.sex && !p.surface ? p.bra : 0].join(",");

// The sliders are visual blends of the MPFB sculpts. They are not
// calibrated estimates of body fat percentage or muscle force.
export const adiposity=(p:Profile)=>p.adiposity ? [0,0,.26,.62,1][p.adiposity]! : [0,.32,.24,.68][p.volume]!;
export function strengths(p:Profile) {
  const fat=adiposity(p);
  const definition=[.33,.76,1][p.definition]!*(1-.59*fat);
  const base=[.21,.47,.74][p.build]!*definition;
  // The regional sculpt and the larger mass target both increase
  // circumference. Taper their overlap at the upper end of both ranges.
  const amount=(choice:number)=>choice ? [0,.06,.49,.92][choice]!*(1-.27*fat) : base;
  return {
    deltoids:amount(p.deltoids)*.83,
    biceps:amount(p.arms),forearms:amount(p.arms)*.68,
    pectorals:amount(p.pectorals)*(p.sex ? .51 : .14),
    back:amount(p.back)*.57,
    abdominals:amount(p.core)*.77,
    quads:amount(p.quads)*.75,calves:amount(p.calves)*.54,
    softArms:.67*fat,softLegs:.4*fat,softFace:.57*fat,
    softFemale:p.sex ? 0 : .64*fat,softMale:p.sex ? .64*fat : 0,
  };
}

export function physique(data:Asset) {
  const channels=forms.map(name=>({name,delta:data.blocks.get("form:"+name)!}));
  const offset=new Float32Array(3*(data.skin+data.vertices));
  let key="";
  return {
    offset,
    apply(p:Profile) {
      const shape=bodyKey(p);
      if(shape===key) return;
      key=shape;
      const values=strengths(p);
      offset.fill(0);
      for(const {name,delta} of channels) {
        const weight=values[name]/data.unit;
        if(!weight) continue;
        for(let i=0;i<offset.length;i++) offset[i]=offset[i]!+delta[i]!*weight;
      }
    },
  };
}
