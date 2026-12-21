import * as T from "three";
import { garmentMaps } from "./fitness-wardrobe";
import { softShadow } from "./fitness-light";

import { upperTones, soleTones } from "./fitness-footwear";
import type { Profile } from "./roster";

// Retain the original atlas and stitched detail at zero. A colour
// edit only updates these two uniforms, keeping the measured sole,
// gait solution, and cords on the same last.
export function shoeDyes() {
  const upper={value:new T.Vector4(0,0,0,0)},sole={value:new T.Vector4(0,0,0,0)};
  const tone=new T.Color();
  function tint(target:T.Vector4,code:number) {
    if(!code) {target.w=0;return;}
    tone.setHex(code);
    target.set(tone.r,tone.g,tone.b,1);
  }
  return {
    apply(p:Profile) {
      tint(upper.value,upperTones[p.shoeColor]??0);
      tint(sole.value,soleTones[p.soleColor]??0);
    },
    shader(s:T.WebGLProgramParametersWithUniforms) {
      s.uniforms.upperTint=upper;
      s.uniforms.soleTint=sole;
      s.fragmentShader=`
        uniform vec4 upperTint,soleTint;
        vec3 shoeTint(vec3 ink,vec4 dye) {
          if(dye.w<.5) return ink;
          float v=dot(ink,vec3(.286,.518,.196));
          return dye.rgb*(.419+.938*smoothstep(.0,.94,sqrt(max(v,0.))));
        }
      `+s.fragmentShader;
    },
  };
}

// Measure the two hinges in the current bone palette. The shaft buckles
// as the shin advances over the foot. The vamp folds further forwards as
// the heel rises, even with the same ankle angle.
export function shoeFinish(material:T.MeshPhysicalMaterial,rig:T.Skeleton,paint=shoeDyes()) {
  const axes=["Left","Right"].map(s=>["Foot","Leg","ToeBase"].map(j=>
    rig.bones.findIndex(b=>b.name===s+j)));
  const m=new T.Matrix4(),v=new T.Vector3(),u=new T.Vector3(),f=new T.Vector3();
  const flex={value:new T.Vector4()},cut={value:0};
  const smooth=T.MathUtils.smoothstep;
  const pose=(id:number,ties?:number[])=>{
    cut.value=id;
    for(let i=0;i<2;i++) {
      const [foot,leg,toe]=axes[i]!;
      m.multiplyMatrices(rig.bones[foot!]!.matrixWorld,rig.boneInverses[foot!]!);
      u.set(0,1,0).transformDirection(m);
      f.set(0,0,1).transformDirection(m);
      // Project the change in gravity from the tied pose onto the
      // slope of each tongue, in the current foot's local frame.
      if(ties) ties[i]=T.MathUtils.clamp(.86*(u.y-1)-1.29*f.y,-1,1);
      m.multiplyMatrices(rig.bones[toe!]!.matrixWorld,rig.boneInverses[toe!]!);
      v.set(0,0,1).transformDirection(m);
      flex.value.setComponent(i,smooth(u.dot(v),0,.62));
      m.multiplyMatrices(rig.bones[leg!]!.matrixWorld,rig.boneInverses[leg!]!);
      v.set(0,1,0).transformDirection(m);
      flex.value.setComponent(i+2,smooth(f.dot(v),-.05,.58));
    }
  };
  material.customProgramCacheKey=()=>"fitness-footwear";
  material.onBeforeCompile=shader=>{
    shader.uniforms.shoeFlex=flex;
    shader.uniforms.shoeCut=cut;
    shader.vertexShader="attribute float shoePiece,treadDepth; varying vec4 lastP; varying vec2 outsole;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nlastP=vec4(position,shoePiece); outsole=vec2(.125*treadDepth,-normal.y);");
    shader.fragmentShader=finish+shader.fragmentShader
      .replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        float shoeHeight=upperRelief(diffuseColor.rgb,roughnessFactor);
        if(abs(lastP.w-1.)>.5) diffuseColor.rgb=shoeTint(diffuseColor.rgb,lastP.w<1.5 ? upperTint : soleTint);
      `).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        vec3 shoeX=dFdx(-vViewPosition),shoeY=dFdy(-vViewPosition);
        vec3 shoeU=cross(shoeY,normal),shoeV=cross(normal,shoeX);
        float shoeArea=dot(shoeX,shoeU);
        vec3 shoeSlope=sign(shoeArea)*(shoeU*dFdx(shoeHeight)+shoeV*dFdy(shoeHeight));
        normal=normalize(normal-shoeSlope/max(abs(shoeArea),1.e-10+2.26*length(shoeSlope)));
      `);
    paint.shader(shader);
    garmentMaps(shader);
    softShadow(shader);
  };
  return Object.assign(pose,{flex});
}

const finish=`
  varying vec4 lastP;
  varying vec2 outsole;
  uniform vec4 shoeFlex;
  uniform float shoeCut;
  float grainHill(float x) {return exp(-x*x);}
  float ripple(float x) {
    return grainHill(x)-.53*grainHill((x+1.5)*.94)-.4*grainHill((x-1.69)*1.06);
  }
  // Scale patterns on the unbent last so seams, vent holes and
  // stitches remain attached at plantar flexion. Distances are in mm.
  float piped(float d,float arc,float detail,inout vec3 dye) {
    float trench=grainHill(d/.81);
    float dash=1.-smoothstep(.228,.414,abs(fract(arc*.308)-.5));
    float thread=grainHill((d+1.84)/.416)*dash;
    dye*=1.+detail*(.43*thread-.31*trench);
    return .266*thread-.381*trench;
  }
  float stocking(float x,float y,float z,float shin,float crisp,inout vec3 dye,inout float rough) {
    float ankle=(z-24.)*.788;
    float angle=atan(ankle,x+.086*(y-138.));
    float wave=.24*sin(.224*y)+.108*cos(.59*y+3.17*angle);
    float rib=67.*angle+wave;
    float ridge=cos(rib)+.46*cos(2.*rib+.33);
    float course=cos(y*7.93+.69*sin(rib*2.));
    float bunch=ripple((y-122.+.23*z+1.93*sin(.161*x))/2.48);
    bunch+=.72*ripple((y-99.-.19*x+3.44*sin(.017*z)+.056*z)/2.75);
    float wrinkle=bunch*(.423+.671*shin);
    float dress=step(1.5,shoeCut);
    vec3 cotton=mix(vec3(.526,.512,.481),vec3(.411,.443,.492),step(.5,shoeCut));
    vec3 wool=mix(vec3(.037,.034,.033),vec3(.081,.049,.039),step(2.5,shoeCut));
    dye=mix(cotton,wool,dress);
    float ribbing=(.61+.39*smoothstep(122.,146.,y))*ridge;
    float margin=(1.-smoothstep(.31,.74,abs(y-155.)))+.63*(1.-smoothstep(.52,.88,abs(y-151.)));
    dye*=1.+crisp*(.091*ribbing+.039*course)-.104*wrinkle-.19*margin;
    float contact=95.+.014*(z-29.)*(z-29.)+.105*x;
    dye*=.472+.528*smoothstep(contact-14.,contact+18.,y);
    rough=.91;
    return crisp*(.179*ribbing+.046*course)-.48*wrinkle-.14*margin;
  }
  float grip(float x,float y,float z,float court,float crisp,inout vec3 dye,inout float rough) {
    float arch=grainHill((z-69.)/32.);
    float traction=abs(fract((z+.59*abs(x-5.)+.86*sin(x*.079))*.086)-.5);
    float block=1.-smoothstep(.049,.126,traction);
    float channel=grainHill((x-4.-3.*sin(.057*z))/2.23);
    float groove=max(block,channel);
    vec3 rubber=mix(vec3(.036,.031,.028),vec3(.092,.052,.024),court);
    dye=mix(rubber,vec3(.106,.096,.091),arch*.46);
    dye*=1.-.507*groove+.048*crisp*sin(z*2.41+.33*x);
    rough=.856;
    return -.824*groove;
  }
  float sportsUpper(float x,float y,float z,float court,float crisp,float detail,
                    inout vec3 dye,inout float rough) {
    // Knit channels wrap from the instep onto the outside of the shoe.
    float lateral=x-.048*z;
    float across=54.*atan(lateral,max(.13,y+8.));
    float lengthwise=z-.32*y*smoothstep(171.,214.,z)+.14*abs(lateral);
    float gauge=across*4.79+.61*sin(lengthwise*3.91);
    float weave=.62*cos(gauge)+.35*cos(lengthwise*5.18+.269*sin(gauge));
    float strand=weave*crisp*crisp;
    vec2 cell=vec2(across*.337,lengthwise*.31);
    cell.x+=.5*mod(floor(cell.y),2.);
    float vent=1.-smoothstep(.138,.31,length((fract(cell)-.5)*vec2(1.48,.89)));
    vent*=detail*(1.-.75*court);
    float us=abs(x+5.);
    float tongue=(1.-smoothstep(17.,24.,us))*(1.-smoothstep(127.,144.,z))*smoothstep(52.,86.,z);
    vec3 textile=mix(vec3(.573,.533,.458),vec3(.030,.059,.114),court);
    vec3 facing=mix(vec3(.277,.267,.241),vec3(.019,.038,.078),court);
    vec3 counter=mix(vec3(.072,.074,.07),vec3(.012,.023,.048),court);
    vec3 piping=mix(vec3(.128,.171,.151),vec3(.478,.436,.338),court);
    dye=textile*(1.-.456*vent+.166*strand-.249*tongue);
    rough=.842;
    float height=.16*strand-.41*vent-.67*tongue;
    // The heel cup rolls forward into a lateral brace. Its cut curves
    // down on the instep and rounds back beneath the lacing stay.
    float heel=z-19.-.46*(y-31.)+.009*(y-43.)*(y-43.);
    float under=1.-smoothstep(-.54,.36,heel);
    float high=max(0.,66.-y);
    float front=98.+.31*high+.0042*high*high;
    float back=18.+.72*y+.003*y*y;
    float side=max(22.-abs(x+5.),y-65.);
    float facingEdge=max(max(back-z,z-front),side);
    // The lacing stay flares out on the side of the foot. Leave a
    // window in the brace for the knit beneath.
    float hollow=min(z-back,front-z);
    float holeEdge=max(max(7.6-hollow,23.-y),y-47.);
    float cutout=1.-smoothstep(-.54,.36,holeEdge);
    float brace=(1.-smoothstep(-.54,.36,facingEdge))*(1.-cutout);
    float accent=max(abs(z-back-4.12)-1.38,side+4.);
    float band=(1.-smoothstep(-.53,.51,accent))*(1.-under);
    float fleck=fract(sin(dot(floor(vec2(across,lengthwise)*1.47),vec2(4.671,19.77)))*533.69)-.5;
    float leather=detail*(.071*fleck+.031*strand);
    dye=mix(dye,facing*(1.+leather),brace);
    dye=mix(dye,counter*(1.+leather),under);
    dye=mix(dye,piping,band);
    height=mix(height,.37+leather,brace);
    height=mix(height,.51+leather,under);
    height+=piped(heel,x*.146+y+.43*z,detail,dye);
    height+=(1.-under)*(piped(facingEdge,y+.476*z,detail,dye)+
      piped(-holeEdge,y+.53*z,detail,dye));
    height+=.162*band;
    // A suede tab folds over the rear stay.
    float heelTab=max(abs(lateral-.008*z)-9.11,23.-y);
    float tab=(1.-smoothstep(-.45,.41,heelTab))*(1.-smoothstep(-18.,-8.,z));
    dye=mix(dye,facing*(1.+.13*crisp*cos(x*3.67)),tab);
    height+=.63*tab;
    float stripe=max(heel+3.,abs(y-26.-.27*z)-2.6);
    float stripeMask=(1.-smoothstep(-.51,.38,stripe))*(1.-tab);
    dye=mix(dye,piping*(1.+leather),stripeMask);
    height+=.371*stripeMask;
    // The toe guard wraps the sole. A smaller flexible cap borders
    // the flexing knit on the ball side of the stitched seam.
    float guard=198.-z+.732*(y-18.)-.0044*lateral*lateral-.014*lateral;
    float welt=y-11.8+.075*(z-119.)-.024*x;
    float perimeter=max(welt,69.-z);
    float edge=min(guard,perimeter);
    float cap=1.-smoothstep(-.5,.48,edge);
    dye=mix(dye,facing*(1.+leather),cap);
    height=mix(height,.49+leather,cap);
    height+=piped(edge,z*.73+x*.81+.27*y,detail,dye);
    float bumper=1.-smoothstep(-.86,.2,guard+7.29-.14*y);
    dye=mix(dye,counter,bumper);
    height+=.4*bumper;
    rough-=.234*max(under,max(brace,cap));
    // Eyelets and the stay use the same positions as the lace geometry.
    float stay=length(max(abs(vec2(us-23.,z-108.))-vec2(.46,22.1),0.))-6.92;
    float lace=1.-smoothstep(-.412,.58,stay);
    dye=mix(dye,mix(facing,piping,court*.76)*(1.+leather),lace);
    float stitch=piped(stay,z+.322*x,detail,dye);
    float eyeZ=clamp(floor((z-86.)/11.+.5),0.,4.)*11.+86.;
    float hole=length(vec2(us-23.,1.123*(z-eyeZ)));
    float opening=1.-smoothstep(1.52,2.77,hole);
    float pressure=grainHill((hole-3.14)/1.69);
    dye*=1.-.791*opening-.162*pressure;
    height+=stitch+.83*lace-1.35*opening-.52*pressure;
    rough-=.172*lace;
    return height;
  }
  float stipple(vec2 p) {
    vec2 a=floor(p),f=smoothstep(vec2(.05),vec2(.95),fract(p));
    vec4 corners=dot(a,vec2(31.713,73.481))+vec4(0.,31.713,73.481,105.194);
    vec4 grain=fract(sin(corners)*1458.78);
    vec2 pair=mix(grain.xz,grain.yw,f.x);
    return mix(pair.x,pair.y,f.y)-.5;
  }
  // Two rows of thread ride on the folded edge. Both follow the
  // same curve as the channel at the base of the leather step.
  float lockstitch(float d,float arc,float mask,float detail,inout vec3 dye) {
    float roll=grainHill((d+1.)/.92);
    float trench=grainHill(d/.73);
    float dash=1.-smoothstep(.174,.401,abs(fract(arc*.342)-.5));
    float stitch=(grainHill((d+1.93)/.41)+.724*grainHill((d+4.)/.366))*dash;
    dye*=1.+detail*mask*(.594*stitch-.434*trench+.091*roll);
    return mask*(.208*stitch-.429*trench+.324*roll);
  }
  float oxford(vec3 p,float brown,float detail,inout vec3 dye,inout float rough) {
    float x=p.x,y=p.y,z=p.z;
    float edge=y-2.66-5.84*grainHill((z-47.)/33.)-5.68*smoothstep(152.,213.,z);
    float upper=smoothstep(-.58,.4,edge);
    float waist=grainHill((z-58.)/62.);
    float burnish=.79+.21*smoothstep(0.,18.,edge)-.233*smoothstep(163.,216.,z);
    float height=0.;
    vec3 stain=mix(vec3(.019,.016,.015),vec3(.146,.048,.018),brown);
    vec3 scan=clamp(dye,stain*.48,stain*1.73);
    dye=mix(stain,scan,.107)*burnish;
    rough=.365+.054*brown+.101*waist;
    // The quarter descends across the side of the foot. Its arclength
    // includes the drop past the ball where the normal turns sideways.
    float drop=max(0.,58.-y);
    float quarterEdge=(z-117.+.0034*x*x+.0174*drop*drop)*inversesqrt(1.+.00121*drop*drop);
    float arc=abs(x)+.63*drop+.408*(117.-z);
    float quarter=1.-smoothstep(-.62,.51,quarterEdge);
    height+=lockstitch(quarterEdge,arc,upper,detail,dye)+.51*quarter;
    dye*=1.-.104*quarter;
    // Closed throat, punched eyelets and the pressure ring beneath
    // each crossing. The centres match the fitted lace geometry.
    float u=abs(x);
    float edgeZ=114.-z;
    float opening=u-1.16-.0058*edgeZ*edgeZ;
    float throat=smoothstep(71.,81.,z)*(1.-smoothstep(111.,116.,z))*smoothstep(44.,61.,y);
    float slit=(1.-smoothstep(-.49,.38,opening))*throat;
    float lip=grainHill((opening-2.24)/1.82)*throat;
    height+=lockstitch(-opening,1.144*z,throat,detail,dye)+.82*lip-1.39*slit;
    float eyeZ=clamp(floor((z-83.)/9.+.5),0.,3.)*9.+83.;
    float hole=length(vec2(u-12.,1.14*(z-eyeZ)));
    float punch=1.-smoothstep(.86,1.94,hole);
    float rim=grainHill((hole-2.1)/1.03);
    dye*=(1.-.754*slit+.104*lip)*(1.-.754*punch-.329*rim);
    height-=1.14*punch+.441*rim;
    // Counter and a second reinforcing strip on the backstay.
    float back=z-18.+.355*(y-32.);
    float counter=1.-smoothstep(-.42,.43,back);
    height+=lockstitch(back,y+.157*x,upper,detail,dye)+.382*counter;
    float heel=counter*(1.-smoothstep(-21.,-11.,z));
    float tab=1.-smoothstep(8.91,9.78,u);
    height+=heel*tab*.415+lockstitch(u-9.36,y,heel*upper,detail,dye);
    dye*=1.-.127*counter-.139*heel*tab;
    // The black cap is sewn to the vamp. A row of broguing follows
    // the wider sweep of the chestnut cap.
    float seam=157.-z-.0041*x*x-1.2*sin(.064*x);
    float along=abs(x)+.77*max(0.,34.-y);
    float curved=seam+brown*(8.54*cos(.089*x)+4.2);
    float cap=1.-smoothstep(-.52,.45,curved);
    height+=lockstitch(curved,along,upper,detail,dye)+.405*cap;
    float perforation=length(vec2(curved+7.1,(fract(along/4.71+.5)-.5)*4.71));
    float brogue=brown*upper;
    float imprint=1.-smoothstep(.47,1.19,perforation);
    float collar=grainHill((perforation-1.16)/.364);
    dye*=(1.-.163*cap)*(1.+brogue*detail*(.067*collar-.737*imprint));
    height+=brogue*(.184*collar-.638*imprint);
    rough-=.063*cap;
    // The geometric seam runs under the sole. Carry the layered
    // binding up around the lip of the last and onto its bevel.
    vec3 binding=mix(vec3(.019,.016,.014),vec3(.054,.024,.011),brown);
    float layer=sin(2.63*edge+.146*sin(.64*z));
    dye=mix(binding*(1.+.126*layer*detail),dye,upper);
    rough=mix(.63,rough,upper);
    return height*upper+.044*layer*(1.-upper)-.42*grainHill(edge/.91);
  }
  // Recess the seam channel into leather, punch rubber pads into
  // the heel and ball, and abrade their high points. Use the unbent
  // position so the pattern folds with the shoe.
  float outsoleFinish(float x,float z,float brown,float boot,float flatShoe,
                      float crisp,float detail,inout vec3 dye,inout float rough) {
    float edge=outsole.x;
    float heel=1.-smoothstep(11.,39.,z);
    float bottom=smoothstep(.18,.88,outsole.y);
    float bevel=smoothstep(1.16,4.3,edge);
    float angle=atan(z-69.,2.62*(x-4.));
    float line=edge-(4.3+.6*boot);
    float welt=(1.-flatShoe)*grainHill(line/1.16);
    float arc=angle*33.103;
    float thread=(1.-smoothstep(.223,.378,abs(fract(arc)-.5)))*grainHill(line/.44)*crisp;
    float wear=grainHill((z-145.)/31.)*grainHill((x+14.)/24.)
      +grainHill((z+29.)/21.)*grainHill((x-18.)/22.);
    float grain=stipple(vec2(x,z)*.23)+crisp*stipple(vec2(x,z)*.89);
    float fleck=sin((.657*x+.94*z+.6*grain)*4.39)*crisp;
    vec3 leather=mix(vec3(.043,.029,.022),vec3(.193,.086,.032),brown);
    vec3 binding=mix(vec3(.019,.017,.015),vec3(.066,.031,.017),brown);
    vec3 base=mix(binding,leather,bevel);
    // Separate inserts preserve the thin waist under the arch.
    float split=z-93.+.21*x+.0062*x*x;
    float block=13.+9.*boot-z-.093*x-.0041*x*x;
    float reach=min(max(split,block),edge-8.2);
    float trim=(1.-brown*(1.-heel))*grainHill(reach/1.06);
    float inset=smoothstep(-.5,.62,reach);
    float chevron=z+.54*abs(x-.057*z)+.73*sin(.118*x);
    float pitch=mix(6.42,13.75,boot)-1.56*flatShoe;
    float channel=abs(fract(chevron/pitch)-.5);
    float lug=1.-smoothstep(.036,.11,channel);
    float slit=grainHill((x-3.1*sin(.046*z)-1.)/1.7);
    float blockCut=1.-smoothstep(.021,.109,abs(fract((x-.085*z)*.049)-.5));
    float notch=max(lug,boot*max(slit,blockCut));
    float relief=notch*(1.-.38*wear);
    float stippling=sin(.89*(x-.42*z))*sin(.89*(x+.68*z));
    vec3 rubber=vec3(.026,.023,.021)*(1.+.11*crisp*stippling-.516*detail*relief);
    float insert=mix(inset,heel*inset,brown);
    insert=mix(insert,bevel,flatShoe);
    base=mix(base,rubber,insert);
    base*=1.+.32*grain+.027*fleck+.25*wear-.42*welt-.41*trim*(1.-flatShoe);
    base+=vec3(.071,.046,.023)*thread*welt;
    // Short burnished scuffs run in the direction of travel.
    float scratch=stipple(vec2(.621*x+.094*z+.13*grain,.224*z));
    float scuff=smoothstep(.167,.458,scratch)*(.22+.78*detail);
    base+=vec3(.029,.021,.017)*crisp*scuff*wear;
    dye=mix(dye,base,bottom);
    rough=mix(rough,.686+.151*insert-.117*wear+.053*grain,bottom);
    float cut=insert*(.57+.652*boot)*relief;
    return bottom*(.24*thread*welt-.481*welt-.39*trim*(1.-flatShoe)
      +.349*insert-.043*scuff*wear+.061*grain-cut);
  }
  // Welted shoes, boots and flats keep their different thicknesses
  // and surface finish. Larger scuffs stay visible after the finer
  // pores filter out. Height is measured against the bent upper.
  float leatherUpper(vec3 p,float boot,float flatShoe,float crisp,float detail,
                     inout vec3 dye,inout float rough) {
    float x=p.x,y=p.y,z=p.z;
    vec2 chart=vec2(x+.566*y,z-.772*y-.23*x);
    float wax=stipple(chart*.067)+.6*stipple(chart*.142+3.14);
    float pores=crisp*(stipple(chart*1.44)+.55*stipple(chart*2.81+1.65));
    float dress=1.-boot-flatShoe;
    float brown=1.-step(.46,abs(shoeCut-3.));
    float cap=smoothstep(118.,217.,z);
    float upper=1.-step(1.5,lastP.w);
    float finish=.88+.27*smoothstep(28.,81.,y)-.19*cap;
    float lines=sin(.068*z+.116*x+.17*y+wax*.78);
    float textureWeight=1.+.135*wax+.074*pores+.021*lines;
    if(upper<.5 && lastP.w<2.5) {
      // Thin stacked layers follow the heel, around the side and
      // beneath the arch. Leave rubber at the wear edge.
      float stack=.58*sin(2.5*y+.041*z+.37*lines)+.42*sin(4.11*y-.036*x+wax);
      float heel=1.-smoothstep(24.,62.,z);
      float contact=mix(-9.,-12.4,boot);
      float rubber=mix(1.,smoothstep(contact-.14,contact+1.11,y),heel);
      vec3 sole=mix(vec3(.027,.019,.015),vec3(.079,.037,.017),brown+.423*boot);
      float wear=grainHill((y-contact-1.6)/1.11);
      vec3 rubberTone=vec3(.032,.027,.024);
      dye=mix(rubberTone,sole*(1.+.089*stack*crisp-.32*wear),rubber);
      dye*=textureWeight;
      rough=.61+.2*(1.-rubber);
      float wall=1.-smoothstep(.18,.88,outsole.y);
      return wall*(.037*stack*crisp-.106*wear)+outsoleFinish(x,z,brown,boot,flatShoe,crisp,detail,dye,rough);
    }
    vec3 base=vec3(.076,.037,.021);
    float height=.051*pores+.081*wax;
    if(dress>.5) {
      base=dye;
      height+=oxford(p,brown,detail,base,rough);
    } else if(flatShoe>.5) {
      // Polished cap and piping set into a less reflective upper.
      float edge=z-155.+.0094*x*x+1.24*sin(.143*x);
      float mask=smoothstep(-.4,.39,edge);
      base=mix(vec3(.061,.03,.027),vec3(.029,.013,.013),mask);
      height+=piped(edge,x+.47*y,detail,base);
      height+=.49*grainHill((edge-1.45)/.783);
      rough=.478-.181*mask;
      float cup=z-28.+.36*y;
      height+=piped(cup,x+.68*y,detail,base);
      base*=1.-.172*(1.-smoothstep(-.42,.13,cup));
    } else {
      float counter=y-62.+.196*(z+26.)+.0033*z*z+.027*x;
      float roll=1.-smoothstep(-.44,.29,counter);
      height+=piped(counter,.58*x+z,detail,base);
      height+=.67*piped(counter+3.1,.58*x+z,detail,base);
      base=mix(base,vec3(.047,.022,.011),roll*.76);
      float rear=abs(x)-9.53;
      float heelSide=(1.-smoothstep(-14.,-6.,z))*smoothstep(38.,63.,y);
      float strap=(1.-smoothstep(-.35,.48,rear))*heelSide;
      base=mix(base,vec3(.052,.023,.012),strap);
      height+=.531*strap+lockstitch(rear,y,heelSide,detail,base);
      rough=.493+.068*smoothstep(41.,121.,y)-.123*cap;
    }
    dye=base*finish*textureWeight;
    rough=clamp(rough+.041*wax+.036*pores,.265,.68);
    return height;
  }
  float upperRelief(inout vec3 dye,inout float rough) {
    vec2 angle=lastP.x<0. ? shoeFlex.yw : shoeFlex.xz;
    float x=1000.*abs(lastP.x)-196.,y=lastP.y*1000.,z=lastP.z*1000.;
    float res=length(fwidth(lastP.xyz))*650.;
    float crisp=1.-smoothstep(.59,2.13,res);
    float detail=1.-smoothstep(1.61,5.6,res);
    float flex=angle.x,shin=angle.y;
    float ballerina=step(4.5,shoeCut);
    float boot=step(3.5,shoeCut)-ballerina;
    float sport=1.-step(1.5,shoeCut);
    float vamp=smoothstep(5.,31.,y)*(1.-smoothstep(47.,79.,y))*
      smoothstep(99.,136.,z)*(1.-smoothstep(161.,184.,z));
    float arc=z-144.+.176*x+.0046*x*x+1.61*sin(.074*x)+2.6*flex;
    float folds=(ripple(arc/1.76)+.67*ripple((arc-6.2+.07*x)/1.41)+
      .46*ripple((arc+7.94-.131*x)/1.21))*vamp;
    float bend=folds*(.17+.93*flex)*(.73-.23*sport);
    float height=-.63*bend;
    if(abs(lastP.w-1.)<.5) {
      return stocking(x,y,z,shin,crisp,dye,rough)*.001*detail;
    }
    if(sport>.5) {
      if(abs(lastP.w-2.)<.5) return grip(x,y,z,shoeCut,crisp,dye,rough)*.001*detail;
      height+=sportsUpper(x,y,z,shoeCut,crisp,detail,dye,rough);
    } else {
      height+=leatherUpper(vec3(x,y,z),boot,ballerina,crisp,detail,dye,rough);
    }
    dye*=1.-detail*.118*bend;

    if(boot>.5) {
      float side=smoothstep(19.,32.,abs(x));
      float ankle=side*smoothstep(59.,101.,y);
      float crimp=y-103.+.31*x+1.18*sin(.117*x)+.3*(z-49.)+2.75*shin;
      float hinge=smoothstep(31.,63.,z)*(1.-smoothstep(82.,106.,z))*
        (ripple(crimp/2.06)+.68*ripple((crimp-8.4+.184*x)/1.91));
      height-=hinge*(.131+1.42*shin);
      dye*=1.-.122*hinge*shin*detail;
      // An elastic side panel follows the tread grain and has a
      // stitched leather lip on each side.
      vec2 at=vec2(z-13.+.043*(y-148.),y-162.);
      vec2 corner=abs(at)-vec2(14.7,31.);
      float edge=length(max(corner,0.))+min(max(corner.x,corner.y),0.)-8.1;
      float panel=(1.-smoothstep(-.72,.21,edge))*ankle;
      // The ribs foreshorten faster than the surrounding leather.
      float ribAngle=2.78*at.x+.13*sin(.22*y);
      float rib=sin(ribAngle)*crisp*(1.-smoothstep(.84,1.87,fwidth(ribAngle)));
      float trim=ankle*grainHill((edge-.58)/1.22);
      float stitch=ankle*grainHill((edge-2.43)/.45)*crisp*
        (1.-smoothstep(.21,.395,abs(fract((y+.21*z)*.32)-.5)));
      height+=panel*(.064*rib-.83)+trim*.417+stitch*.24;
      dye=mix(dye,vec3(.029,.022,.019)*(1.+.101*rib),.89*panel);
      dye*=1.-.32*trim+.49*stitch;
      rough=mix(clamp(rough,.46,.71),.89,panel);
    } else if(ballerina<.5) {
      rough=max(sport>.5 ? .341 : .286,rough);
      float eye=grainHill(x/(sport>.5 ? 27. : 14.))*smoothstep(57.,83.,z)*(1.-smoothstep(113.,142.,z));
      dye*=1.-.112*eye;
    }
    return height*.001*detail;
  }
`;

export function laceThread() {
  const m=new T.MeshStandardMaterial({roughness:.82,side:T.DoubleSide});
  m.customProgramCacheKey=()=>"fitness-lace";
  m.onBeforeCompile=shader=>{
    softShadow(shader);
    shader.vertexShader="attribute vec3 braid; varying vec3 yarn;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\nyarn=braid;");
    shader.fragmentShader="varying vec3 yarn;\n"+shader.fragmentShader
      .replace("#include <color_fragment>",`
        #include <color_fragment>
        float eyelet=1.-step(.5,abs(yarn.z-1.));
        float aglet=step(1.5,yarn.z);
        vec2 thread=yarn.xy*1000.;
        float fibre=sin(thread.x*10.7+thread.y*5.9)*sin(thread.y*9.2-thread.x*2.6);
        diffuseColor.rgb*=1.+.16*fibre*(1.-smoothstep(.19,1.4,fwidth(thread.x)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.154,.134,.126),eyelet);
        diffuseColor.rgb*=1.-aglet*.31;
      `).replace("#include <metalnessmap_fragment>",`
        #include <metalnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.329,eyelet+aglet);
        metalnessFactor=.61*eyelet;
      `);
  };
  return m;
}
