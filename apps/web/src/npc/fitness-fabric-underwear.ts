import { Vector3 } from "three";
import { bras, briefs, type Underwear } from "./fitness-underwear";

// Styles of the same construction share a program. Stocking every
// variant should cost two shader programs, independent of the palette.
export function underwearFinish(cut:Underwear,overlay:boolean) {
  const index="hem" in cut ? bras.indexOf(cut) : briefs.indexOf(cut);
  return {value:new Vector3(index,cut.width,Number(overlay))};
}

export const underwearKnit=`
  vec3 p=panel.xyz;
  float ax=abs(p.x),y=p.y,z=p.z;
  float style=finishing.x,width=finishing.y;
  bool liningBrief=!jersey && style==5. && finishing.z==0.;
  bool overlay=finishing.z>0.;
  bool boxer=!jersey && (style==2. || style==3.);
  bool plunge=jersey && style==0.;
  bool softCup=jersey && style==1.;
  bool longline=jersey && style==2.;
  bool strapless=jersey && style==3.;
  float trim=liningBrief ? 1. : decoration>0. ? decoration :
    plunge || overlay ? 4. : boxer || longline ? 5. : softCup ? 3. : 1.;
  float opening=min(measuredEdge.x,measuredEdge.y);
  float course=layoutKnit.z;
  float belt=course-width;
  float stretch=layoutKnit.w;
  float aa=.00009+.36*length(fwidth(p));
  float beltAA=clamp(.00009+.47*fwidth(belt),.00017,.0041);
  float edgeAA=clamp(.00012+.51*fwidth(opening),.00016,.0039);
  float fine=1.-smoothstep(.00071,.00196,aa);
  float mid=1.-smoothstep(.0015,.0047,aa);
  float binding=overlay ? .0038 : boxer ? .0147 : strapless ? .009 : .0064;
  float folded=1.-smoothstep(binding-edgeAA,binding+edgeAA,opening);
  float beltWeight=1.-smoothstep(-beltAA,beltAA,belt);
  float band=liningBrief ? 0. : beltWeight;
  float tape=max(band,folded);
  float front=smoothstep(.044,.112,z);
  float rear=1.-smoothstep(-.051,.009,z);
  float bridge=0.,flank=0.,dart=0.,cup=0.,lock=0.;
  float joint=1.,inset=1.,lengthwise=0.,shadowTape=0.,tack=0.,fold=0.;
  float strap=jersey && !strapless ? smoothstep(1.31,1.393,y) : 0.;
  vec2 grainKnit=layoutKnit.xy;
  if(jersey) {
    float under=longline ? 1.201 : 1.197;
    float rise=smoothstep(under,1.34,y);
    float lateral=.132+.009*sin(3.14159*rise)-.017*rise;
    float side=.73*(ax-lateral)+.49*(.099-z);
    flank=smoothstep(-.006,.003,side)*(1.-.77*rear);
    float cradle=length(vec2(ax-.089,min(0.,y-1.287)*.977))-.078;
    cup=(1.-smoothstep(-.003,.003,cradle))*front*(1.-strap);
    bridge=(1.-smoothstep(.006,.021,ax))*front*(1.-smoothstep(1.217,1.277,y));
    // Stop at a folded edge or another seam. An arbitrary y cutoff
    // can leave a loose thread in the middle of a curved front piece.
    float sling=abs(cradle)+max(0.,.025-z);
    float dartAxis=ax-.082+.014*smoothstep(1.21,1.279,y);
    float cupU=clamp((ax-.022)/.145,0.,1.);
    float crossCup=y-1.244-.079*cupU*(.55+cupU*(1.93-1.48*cupU));
    float stays=abs(side)+max(0.,.023-z);
    float crossLine=abs(crossCup)+max(0.,.052-z);
    if(plunge) {
      joint=min(min(stays,sling),crossLine+max(0.,cradle));
      inset=abs(dartAxis)+max(0.,crossCup)+max(0.,cradle)+max(0.,.085-z);
      dart=.67*roll(inset,.0029);
      float tab=rear*(1.-smoothstep(.0085,.011,abs(ax-.083)));
      float turn=abs(y-1.332)-.0065;
      shadowTape=tab*(.31*roll(turn,.0025)+.14*roll(turn+.0025,.0018));
      tack=tab*lineWeight(y-1.316,.00145,aa);
      fold=tab*smoothstep(1.312,1.315,y)*(1.-smoothstep(1.332,1.337,y));
    } else if(softCup) {
      joint=abs(side-.027);
      dart=roll(dartAxis,.0015)*(1.-smoothstep(1.203,1.265,y))*front;
    } else if(longline) {
      joint=min(stays,abs(ax-.105+.019*rise)+max(0.,.063-z)+max(0.,crossCup));
      joint=min(joint,crossLine+max(0.,side));
      inset=abs(y-1.189);
    } else {
      joint=abs(ax-.145+.056*(y-1.24))+max(0.,.04-z);
      inset=abs(z-.036)+max(0.,.124-ax);
    }
    if(plunge || strapless) {
      // Hook tape overlaps at the back. The folded end is anchored
      // by a short box of stitches independent of the cup seams.
      float end=abs(p.x+.003)-.026;
      lock=(1.-smoothstep(-aa,aa,end))*rear;
      float lap=abs(p.x-.008);
      float edge=min(abs(end),lap);
      joint=min(joint,edge+max(0.,z+.019));
      shadowTape+=lock*(.21*roll(lap,.00272)+.11*roll(end,.0034));
      float stepY=strapless ? .026 : .023;
      float row=(y-(strapless ? 1.179 : 1.184))/stepY;
      float hook=stepY*abs(fract(row+.5)-.5);
      float gap=min(abs(p.x-.006),min(abs(p.x+.006),abs(p.x+.017)));
      float dotMask=roll(gap-.00156,.0011)*roll(hook-.00218,.00095);
      shadowTape+=lock*(.12*dotMask+.16*roll(gap,.0023)*roll(hook,.0038));
      tack+=lock*lineWeight(edge-.0032,.00064,aa);
    }
    float collarTurn=atan(max(.001,y-1.34)*.66,z-.021);
    vec2 shoulderGrain=vec2(ax,.097*collarTurn);
    if(y>1.379) grainKnit=shoulderGrain;
    lengthwise=y+.22*ax+.41*z;
  } else {
    // The front and back panels meet at the side seam. Two inset
    // pieces run towards the gusset on trunks and boxer briefs.
    float rise=smoothstep(.802,.973,y);
    float seamAxis=z-.041-.014*rise;
    float seam=abs(seamAxis)+max(0.,.143-ax);
    float inside=length(vec2(ax,1.64*min(0.,y-.871)))-.05-.019*rise;
    float split=abs(inside)+max(0.,.06-z);
    joint=seam;
    if(boxer) {
      joint=min(joint,split);
      // Bias-cut fly joins the curved lower edge to the band.
      float lap=.009-.035*smoothstep(.84,.947,y)+.008*rise;
      inset=abs(p.x-lap)+max(0.,.06-z)+max(0.,inside);
      fold=.5*roll(p.x-lap-.006,.005)*front*(1.-smoothstep(-aa,aa,inside));
      float innerLeg=abs(z-.03+.087*(y-.78))+max(0.,ax-.092)+max(0.,y-.84);
      joint=min(joint,innerLeg);
      cup=front*(1.-smoothstep(-aa,aa,inside));
    }
    if(!boxer && !overlay) {
      // The gusset is enclosed at each end with a curved join.
      joint=min(joint,abs(y-.855+.013*smoothstep(.0,.09,ax))+max(0.,.054-z));
      joint=min(joint,abs(y-.837+.017*smoothstep(0.,.067,ax))+max(0.,z+.006));
    }
    flank=(1.-smoothstep(.008,.048,abs(seamAxis)))*smoothstep(.137,.19,ax);
    lengthwise=y+.54*z+.87*ax;
  }
  float cutOut=smoothstep(.001,.012,belt)*(1.-strap)*smoothstep(.002,.008,opening);
  if(liningBrief) cutOut=.28;
  float seam=min(joint,inset);
  float seamAA=clamp(.000095+.47*fwidth(seam),.00016,.0026);
  vec2 creaseGrad=vec2(0.);
  float creaseWell=knitCrease(opening-binding,.00092,creaseGrad);
  creaseWell+=knitCrease(max(seam,-belt),.0014,creaseGrad);
  if(!liningBrief) creaseWell+=knitCrease(belt,.00114,creaseGrad);
  float insetShadow=roll(seam,.0032)*cutOut;
  float edgeThread=lineWeight(opening-binding+.002,.00047,edgeAA);
  float seamThread=lineWeight(seam-.0022,.00043,seamAA)*cutOut;
  float bandThread=(lineWeight(belt+.0022,.00042,beltAA)
    +lineWeight(belt-.00168,.00032,beltAA))*(liningBrief ? 0. : 1.);
  float stitches=sin(2240.*lengthwise+.07*sin(103.*lengthwise));
  float thread=clamp(bandThread+seamThread+edgeThread*(1.-.64*band),0.,1.);
  thread*=.78+.22*stitches*fine;
  thread+=tack*(1.+.4*cos(3710.*p.x)*fine);
  float stripe=lineWeight(course-.0051,.00083,beltAA);
  stripe+=.68*lineWeight(belt+.005,.00064,beltAA);
  float stripeStrength=trim==5. ? .71 : trim==2. ? .53 : .06;
  float highlight=thread*.145+stripeStrength*stripe;
  float elastic=band*(1.-.67*folded);
  float phase=1328.*belt;
  vec2 phaseGrad=knitGrad(phase);
  float resolved=elastic*exp(-.195*dot(phaseGrad,phaseGrad));
  float channel=sin(phase)*resolved;
  vec2 ribSlope=.000069*cos(phase)*resolved*phaseGrad;
  float pitch=softCup ? 1778. : 3128.;
  float ribPhase=pitch*grainKnit.x;
  vec2 ribAxis=knitGrad(ribPhase);
  float vis=(1.-tape)*exp(-.16*dot(ribAxis,ribAxis));
  float rib=vis*cos(ribPhase);
  ribSlope-=(softCup ? .000139 : .000021)*vis*sin(ribPhase)*ribAxis;
  vec2 woven=vec2(grainKnit.x+.027*grainKnit.y,grainKnit.y-.015*grainKnit.x);
  float cell=sin(4810.*woven.x)*cos(4120.*woven.y);
  float yarnMask=1.-smoothstep(.00056,.0017,length(fwidth(woven)));
  float knit=cell*yarnMask;
  float fleck=.65*yarn(woven*vec2(255.,668.))*fine+
    .32*yarn(woven*vec2(103.,171.))*mid;
  float vents=(1.-tape)*(1.-.98*cup)*(1.-strap)*(.44*flank+.39*rear);
  if(textile==2.) vents=max(vents,.98*(1.-tape));
  float hole=meshKnit(woven*vec2(207.,223.),.25,mid)*vents*(1.-lock);
  // Periodic material coordinates have no join at the spine. For an
  // open edge use its measured distance, even on a sloping waistband.
  float along=atan(p.x,z-.034+.000001)*.149;
  float tube=smoothstep(.074,.135,length(vec2(p.x,z-.034)));
  float baseMask=(1.-lock)*(1.-strap)*(1.-band)*tube;
  float edgeSpace=smoothstep(.004,.007,opening);
  float decorate=baseMask*edgeSpace;
  float embroider=0.,recess=0.,raised=0.;
  if(trim==2.) {
    float piping=lineWeight(opening-.0039,.00181,edgeAA)*(1.-band);
    embroider=.85*piping+.38*lineWeight(seam,.00148,seamAA)*cutOut;
    raised=.00038*piping;
  } else if(trim==3.) {
    // Pointelle has offset columns of eyelets. Filter into the darker
    // mean of the backed stitch at small screen footprints.
    vec2 tile=vec2(along*(137./.93619),y*97.);
    tile.x+=.5*mod(floor(tile.y),2.);
    vec2 eye=abs(fract(tile)-.5)*vec2(1.,1.51);
    float d=.72*eye.x+.8*eye.y;
    float threadAA=clamp(aa*121.,.047,.4);
    float gap=1.-smoothstep(.17-threadAA,.17+threadAA,d);
    float ridge=lineWeight(d-.227,.061,threadAA);
    recess=decorate*mix(.065,gap,mid);
    embroider=.14*decorate*ridge*mid;
    raised=.000136*decorate*ridge*mid-.00041*recess;
  } else if(trim==4.) {
    // A corded scallop and a staggered, six-petal repeat. The centre
    // spacing is in metres. Keep the relief independent of skin colour.
    float angle=atan(p.x,z-.034+.000001);
    float cord=.012+.0033*cos(39.*angle+.031*sin(13.*angle));
    float outer=opening-cord;
    float border=lineWeight(outer,.00088,edgeAA)+.72*lineWeight(outer-.00246,.00045,edgeAA);
    float net=1.-smoothstep(-edgeAA,edgeAA,outer);
    vec2 stitch=vec2(angle*(29./6.2831853),y/.0272);
    stitch.x+=.5*mod(floor(stitch.y),2.);
    vec2 flower=fract(stitch)-.5;
    float r=length(flower);
    float phi=atan(flower.y,flower.x+.000001);
    float detail=clamp(aa*28.,.007,.24);
    float petal=r-.237-.116*cos(6.*phi);
    float petals=lineWeight(petal,.028,detail)+lineWeight(r-.073,.032,detail);
    float threadwork=petals+.38*lineWeight(petal+.079,.016,detail);
    float veil=.35+.55*flank+.37*net;
    float garden=threadwork*decorate*min(1.,veil)*(1.-.35*net);
    float lace=border*baseMask;
    embroider=mid*(.49*garden+.36*lace+.096*net*baseMask);
    recess=decorate*(.125*net+.19*meshKnit(woven*239.,.33,mid)*veil);
    raised=mid*(.00032*garden+.00039*lace+.00018*net*baseMask);
  } else if(trim==5.) {
    float ribbon=lineWeight(course-.43*width,.00153,beltAA);
    float edgeTwin=lineWeight(opening-.0035,.00093,edgeAA)*(1.-band);
    embroider=.61*ribbon+.45*edgeTwin;
    raised=.00012*(ribbon+edgeTwin);
  } else if(trim==6.) {
    vec2 lattice=vec2(along*(43./.93619),y*32.);
    vec2 repeatCell=abs(fract(lattice+.5)-.5);
    float diamond=repeatCell.x+repeatCell.y;
    float thickness=clamp(aa*42.,.012,.27);
    float weave=lineWeight(diamond-.397,.055,thickness);
    weave+=.6*lineWeight(abs(diamond-.5)-.32,.022,thickness);
    float crossed=decorate*weave*mid;
    embroider=.33*crossed;
    recess=mid*decorate*step(.6,diamond)*.18;
    raised=.00026*crossed;
  } else if(trim==7.) {
    vec2 dots=vec2(along*(83./.93619),y*91.);
    dots.x+=.5*mod(floor(dots.y),2.);
    float r=length(fract(dots)-.5);
    float a=clamp(aa*78.,.016,.38);
    embroider=.74*decorate*mix(.068,1.-smoothstep(.147-a,.147+a,r),mid);
  }
  vec4 strain=clothStrain(bound,stretch);
  float slack=smoothstep(.023,.34,strain.x);
  float hold=smoothstep(.028,.174,-min(strain.y,strain.z));
  float swing=sin(19.*ax+8.1*z-.61*sin(y*69.));
  float bias=(jersey ? .022 : .032)*swing;
  float phaseA=229.*(y+bias)+.48*sin(73.*y+21.*z);
  float wave=sin(phaseA)+.28*sin(1.67*phaseA+18.*ax);
  float pressure=jersey ? roll(y-1.214,.053) : roll(y-.857,.089);
  float ripple=(.095+.76*slack)*pressure*(1.-.85*tape)*(1.-.78*hold)
    *(.47+.53*flank)*(1.-.68*cup)*(1.-.8*strap)*mid;
  vec2 waveGrad=.00118*ripple*knitGrad(wave);
  vec3 colorKnit=liningBrief ? mix(vec3(.068,.083,.11),dyed,.055) : dyed;
  vec3 swatch=colorKnit*(1.+.082*cup-.098*flank-.143*bridge-.052*rear);
  swatch*=1.-.24*tape-.109*lock-.18*strap-.069*fold+.091*tack;
  swatch*=1.-shadowTape-.62*recess;
  vec3 cordColor=mix(colorKnit,vec3(.943,.873,.769),.703);
  if(dot(colorKnit,vec3(.22,.67,.11))>.485) cordColor=colorKnit*.31;
  swatch=mix(swatch,cordColor,clamp(embroider,0.,1.));
  swatch*=1.-.24*creaseWell-.093*insetShadow+.056*ripple*wave-.088*dart;
  swatch*=1.+.042*channel+(softCup ? .096 : .025)*rib+.16*fleck+.097*knit-.43*hole;
  swatch=mix(swatch,mix(colorKnit,vec3(.88,.85,.8),.58),clamp(highlight,0.,1.));
  float facing=abs(dot(normalize(vViewPosition),normalize(vNormal)));
  if(textile==3.) swatch*=.80+.22*(1.-smoothstep(.0,.88,facing));
  vec3 finishYarn=clothSurface(grainKnit,textile,facing);
  diffuseColor.rgb=swatch*mix(1.,finishYarn.x,.68)*(panel.w<0. ? .87 : 1.);
  float heightKnit=raised+.00027*tape+.00049*roll(opening-.003,.0021)+.00017*thread
    -.000215*insetShadow+.00048*lock+.00045*fold+.00013*tack+.000055*fleck+.000033*knit-.00034*hole+.56*finishYarn.y;
`;
