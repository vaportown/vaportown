import * as T from "three";
import { scalpCenter } from "./fitness-follicles";
import { hairOption } from "./fitness-hair-presets";
import type { Groom } from "./fitness-locks";
import type { Profile } from "./roster";

// sRGB swatches in the order exposed by the hair controls. The base
// pigment comes from the wearer, independent of these treatments.
export const dyeSwatches=[
  0,0x15203c,0xf7ead6,0xe8a58e,0x9c4029,0xa21134,0xe52522,0xf37320,0xf9d338,0xa1db32,
  0x118363,0x0abac5,0x184fda,0x373499,0xb896ef,0x7835bd,0xd01e99,0xf36ea2,0xf2acb9,0xa9d9fa,0x738398,
];
const amounts=[.836,.384,.954,1];
const smooth=T.MathUtils.smoothstep;
const byte=(x:number)=>Math.round(255*T.MathUtils.clamp(x,0,1));

// Sample in the comb's rest space. A dye line follows the same hair
// through turns, wind, and contact with clothing. Its phase never
// depends on a displaced vertex or the order in which frames arrive.
function region(pattern:number,x:number,y:number,z:number,grain:number,depth:number) {
  switch(pattern) {
    case 4:{
      const band=Math.sin(x*94+z*38+1.67*Math.sin(z*69+x*37))+.31*Math.sin(x*155-y*43);
      return .041+.959*smooth(band+.61*grain,.58,1.29);
    }
    case 5:return smooth(z+.077*grain,.445,.707)*(1-smooth(Math.abs(x),.6,.871));
    case 6:return 1-smooth(y+.108*z+.11*grain+.247*depth,.023,.507);
    case 7:return smooth(x+.046*(grain-.5),-.031,.048);
    case 8:return 1-smooth(Math.abs(x)+.037*grain,.186,.329);
    default:return 1;
  }
}

const deposit=`
  if(salonColor.w>0.) {
    float coverage=section.x;
    float t=mix(section.y,section.z,position.y/lockSteps);
    float grain=section.w-.5;
    float scatter=(hairTint.y-.5)*.056;
    float edge=t+grain*.103+scatter;
    if(salonPattern==1.) coverage*=1.-smoothstep(.162,.353,edge);
    if(salonPattern==2.) coverage*=smoothstep(.617,.839,edge);
    if(salonPattern==3.) coverage*=smoothstep(.052,.932,t+grain*.16+scatter);
    if(salonPattern==9.) {
      float phase=fract(2.97*(t+.036*grain+.51*scatter));
      coverage*=smoothstep(.063,.207,phase)*(1.-smoothstep(.532,.733,phase));
    }
    colorDeposit=salonColor.w*coverage*(.937+.063*hairTint.y);
  } else colorDeposit=0.;
`;
const shade=`
  if(colorDeposit>0.) {
    // Mix in a perceptual space so a dark base can take a light
    // tint without washing the darker hairs out near a blend line.
    vec3 bleached=mix(sqrt(max(vec3(0.),diffuseColor.rgb)),salonColor.xyz,colorDeposit);
    diffuseColor.rgb=bleached*bleached;
  }
`;

export function treatment(g:T.BufferGeometry,shape?:Groom) {
  const source=g.getAttribute(shape ? "hairSeed" : "growth");
  const sections=shape ? new T.InstancedBufferAttribute(new Uint8Array(4*source.count),4,true) :
    new T.BufferAttribute(new Uint8Array(source.count),1,true);
  g.setAttribute("section",sections);
  const pigment=new T.Vector4(0,0,0,0),color=new T.Color();
  const mode={value:-1};
  let swatch=-1,amount=-1;

  function apply(p:Profile) {
    const dye=p.dye || 0;
    if(!dye || !hairOption("dye",p)) {pigment.w=0;swatch=0;return;}
    if(swatch!==dye || amount!==p.dyeAmount) {
      swatch=dye;
      amount=p.dyeAmount;
      color.setHex(dyeSwatches[dye]!).multiplyScalar(shape ? .96 : .58);
      if(amount===3) {
        const low=Math.min(color.r,color.g,color.b);
        color.addScalar(-.61*low*(1-smooth(low,.13,.68))).multiplyScalar(1.136);
      }
      pigment.set(Math.sqrt(color.r),Math.sqrt(color.g),Math.sqrt(color.b),amounts[amount]!);
    }
    const pattern=p.dyePattern;
    if(pattern===mode.value) return;
    mode.value=pattern;
    const field=sections.array;
    if(shape) {
      // Four bytes per instance encode its region, start and end
      // along a shaft, and the variation within a small lock.
      const {locks,steps}=shape;
      const cells=new Uint8Array(locks.length*4);
      const u=new T.Vector3();
      const knot=locks.some(l=>l.kind==="knot");
      const bound=knot || locks.some(l=>l.kind==="tail" || l.kind==="plait");
      const join=knot ? .592 : .393;
      const long=locks.some(l=>l.kind==="fall");
      for(let i=0;i<locks.length;i++) {
        const l=locks[i]!,k=4*i;
        const tied=l.kind==="tail" || l.kind==="plait" || l.kind==="knot";
        const top=l.kind==="sweep" && l.pin===steps;
        const fall=l.kind==="fall";
        // At a part the two sides start millimetres apart. Look
        // further along the comb to choose the side of a split dye.
        const pos=tied ? Math.floor(.31*steps) : fall ? l.pin : Math.floor(.173*steps);
        u.subVectors(l.rest[pos]!,scalpCenter).normalize();
        if(tied && (pattern===7 || pattern===4 || pattern===8)) {
          // Resolve the cross-section of the elastic without turning
          // a left/right block into a single colour below the tie.
          u.x=T.MathUtils.clamp(l.rest[pos]!.x/.038,-1,1);
        }
        const grain=l.grain;
        const ink=region(pattern,u.x,u.y,u.z,grain,(l.exposure??.85)-.85);
        const length=l.kind==="stubble" && l.pin===steps ? .193 :
          l.kind==="wisp" && (long || bound) ? .357 : bound && !tied ? join : 1;
        cells[k]=byte(ink);
        cells[k+1]=tied ? byte(join) : 0;
        cells[k+2]=byte(top ? join : length);
        cells[k+3]=byte(grain);
      }
      for(let i=0;i<source.count;i++) {
        const k=4*i,j=4*source.getX(i);
        field[k]=cells[j]!;
        field[k+1]=cells[j+1]!;
        field[k+2]=cells[j+2]!;
        field[k+3]=cells[j+3]!;
      }
    } else {
      const root=pattern!==2 && pattern!==3 && pattern!==9;
      for(let i=0;i<source.count;i++) {
        const a=(source.getX(i)-.5)*2*Math.PI,b=source.getY(i);
        field[i]=root ? byte(region(pattern,Math.sin(a)*Math.sin(b),Math.cos(b),Math.cos(a)*Math.sin(b),.5,0)) : 0;
      }
    }
    sections.needsUpdate=true;
  }

  function shader(s:T.WebGLProgramParametersWithUniforms) {
    s.uniforms.salonColor={value:pigment};
    s.uniforms.salonPattern=mode;
    const header="uniform vec4 salonColor; varying float colorDeposit;\n";
    const input=shape ? "attribute vec4 section; uniform float salonPattern;\n" : "attribute float section;\n";
    s.vertexShader=header+input+s.vertexShader.replace("#include <project_vertex>",
      (shape ? deposit : "colorDeposit=section*salonColor.w;\n")+"#include <project_vertex>");
    s.fragmentShader=header+s.fragmentShader.replace("#include <color_fragment>",shade+"\n#include <color_fragment>");
  }
  return {apply,shader};
}
