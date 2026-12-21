
import { MathUtils, type Vector3 } from "three";

// The bands sit on the cut, so a bend moves the optical strip and
// the reinforced cloth together. Extend the stiffness slightly beyond
// the tape edge into its two rows of stitching.
const lower=1.084,upper=1.187,brace=.106,width=.024;
const {smoothstep:smooth}=MathUtils;
export function vestSupport(p:Vector3) {
  const x=Math.abs(p.x);
  const ring=Math.min(Math.abs(p.y-lower),Math.abs(p.y-upper));
  const tape=Math.min(ring,Math.max(Math.abs(x-brace),upper-p.y));
  const joined=1-smooth(tape,width-.003,width+.008);
  const zip=smooth(p.z,.031,.067)*(1-smooth(x,.007,.019));
  return Math.max(joined,zip);
}

// An optical return peaks when the light is behind the viewer. Scale
// the reflected material without bypassing scene lights or shadows.
// Resolve the interruptions between thermally bonded segments in the
// tape's own frame and fade them to average reflectance at a distance.
const optics=`
  vec2 lens=vec2(tapeAcross,tapeAlong);
  float stripePhase=(lens.y+.46*lens.x)*147.;
  float period=min(.5,.58*fwidth(stripePhase))+.0001;
  float groove=abs(fract(stripePhase+.5)-.5);
  float slits=mix(1.-smoothstep(.064-period,.064+period,groove),.128,smoothstep(.14,.44,period));
  float glint=0.;
  #if NUM_DIR_LIGHTS > 0
    vec3 viewRay=normalize(vViewPosition);
    for(int lightId=0;lightId<NUM_DIR_LIGHTS;lightId++) {
      float angle=max(0.,dot(directionalLights[lightId].direction,viewRay));
      glint=max(glint,pow(angle,77.));
    }
  #endif
  float faceOn=clamp(abs(dot(normalize(vViewPosition),normalize(vNormal))),0.,1.);
  float brilliance=(.83+.17*faceOn)*(1.+1.14*glint*faceOn);
  vec3 silver=vec3(.494,.534,.522)*brilliance;
  silver*=1.-.79*slits;
`;

export const vestOptics=`
  float aa=clamp(.57*max(fwidth(y),fwidth(x)),.00016,.0048);
  float front=smoothstep(.036,.072,panel.z);
  float collarSide=1.-smoothstep(-.034,.016,panel.z);
  float neck=(1.344+1.334*(sqrt(x*x+.000033)-.0057)-y)*.594+.124*collarSide;
  if(neck<0.) discard;
  float upperBand=y-${upper};
  float lowerBand=y-${lower};
  float stripe=abs(lowerBand)<abs(upperBand) ? lowerBand : upperBand;
  float suspender=x-${brace};
  float across=max(abs(suspender),-upperBand);
  float bandDistance=min(abs(stripe),across);
  float edge=bandDistance-${width};
  float backing=1.-smoothstep(.0011-aa,.0011+aa,edge);
  float tape=1.-smoothstep(-aa,aa,edge);
  float top=y-1.374-.246*(x-.144);
  float sideYoke=1.-smoothstep(-.041,.028,panel.z);
  float inset=top+.028*sideYoke;
  float pad=smoothstep(-aa,aa,inset);
  float yokeSeam=exp(-pow(abs(inset+.0021)/(.00064+aa),2.));
  float turned=exp(-pow(abs(inset-.00239)/(.00121+aa),2.));
  float grain=materialPanel.x+materialPanel.y;
  float stitch=.64+.36*sin(1964.*grain)*(1.-smoothstep(.00084,.0029,fwidth(grain)));
  float hemline=1.-smoothstep(.00021,.00054+aa,abs(edge+.0021));
  float sewn=stitch*min(1.,.00091/aa);
  // A planar projection makes the diagonal segments widen to
  // infinity on the flanks. Wrap a whole number of repeats around
  // the waist and run a separate length up each shoulder.
  float radius=.041-.013*smoothstep(1.02,1.34,y);
  float waistAngle=atan(panel.x,panel.z-radius+.000001);
  float horizontal=step(abs(stripe),across);
  float tapeAcross=mix(sign(panel.x)*suspender,stripe,horizontal);
  float tapeAlong=mix(y+.069*panel.z,waistAngle*(173./(147.*6.2831853)),horizontal);
  ${optics}
  vec3 ripstop=vec3(.013,.024,.039);
  fabric=mix(fabric,ripstop*finishYarn.x,pad);
  fabric*=1.-.46*yokeSeam*sewn+.128*turned;
  fabric=mix(fabric,vec3(.065,.079,.052),backing);
  fabric=mix(fabric,silver*(1.-.43*hemline*sewn),tape);
  finishYarn.y*=1.-.84*tape;
  finishYarn.y+=.00033*pad-.00024*yokeSeam+.00051*turned+.00088*backing
    +tape*(.00041-.00029*slits)-.00036*hemline*sewn;
  finishYarn.z+=tape*(-.199+.138*slits);
  clothSlope*=1.-.67*tape;
  // Bound neckline, armholes, and lower turn. The zip has two
  // opposing rows of teeth and a raised slider below the V.
  float zip=x+.061*(1.-front);
  float hemlineD=min(hem-.008,zipRim);
  float trim=min(min(opening-x,neck),min(hemlineD,zip));
  float rim=1.-smoothstep(.011-aa,.011+aa,trim);
  float cord=exp(-pow(abs(trim-.0084)/(.00072+aa),2.));
  float toothPhase=244.*y+.5*step(0.,panel.x);
  float tooth=.5+.5*cos(6.283*toothPhase)*(1.-smoothstep(.18,.59,fwidth(toothPhase)));
  float teeth=1.-smoothstep(.0027-aa,.0027+aa,zip);
  float tapeThread=exp(-pow(abs(trim-.0031)/(.00034+aa),2.));
  float slider=front*(1.-smoothstep(-aa,aa,max(x-.0055,abs(y-1.331)-.0092)));
  float along=y-1.315;
  float tabX=abs(panel.x-.23*along-.0022);
  float steel=front*(1.-smoothstep(-aa,aa,max(tabX-.0057,abs(along)-.0122)));
  float vent=1.-smoothstep(-aa,aa,max(tabX-.0028,abs(along+.0027)-.0061));
  float runner=max(steel*(1.-vent),slider);
  float shine=exp(-pow(abs(tabX-.0043)/(.00107+aa),2.));
  fabric=mix(fabric,ripstop*(1.+.53*cord+.31*sewn*tapeThread),rim);
  fabric=mix(fabric,vec3(.089,.101,.109)*(.48+1.39*tooth),teeth);
  fabric=mix(fabric,vec3(.153,.163,.176)*(.85+1.21*shine),runner);
  finishYarn.y+=.00074*rim+.00048*cord+.00069*teeth*tooth-.00024*tapeThread*sewn
    +.00166*slider+.00194*steel*(1.-vent)+.00058*runner*shine;
  finishYarn.z-=.24*runner;

  // A patch behind the radio loop and a welt between the waist and
  // lower stripe. End tacks cross the loop at each side of the patch.
  float tab=abs(panel.x-.048);
  float tabY=abs(y-1.291);
  float reinforce=max(tab-.021,tabY-.013);
  float box=front*(1.-smoothstep(-aa,aa,reinforce));
  float loop=front*(1.-smoothstep(-aa,aa,max(tab-.024,tabY-.0059)));
  float edgeLine=exp(-pow(abs(reinforce+.002)/(.00051+aa),2.));
  float tack=loop*exp(-pow(abs(tab-.0194)/(.00099+aa),2.));
  float patchShadow=front*exp(-pow(abs(reinforce-.00093)/(.00174+aa),2.));
  float slope=y-1.023-.134*(x-.089);
  float seam=max(abs(slope)-.0082,abs(x-.093)-.055);
  float welt=front*(1.-smoothstep(-aa,aa,seam));
  float slot=welt*exp(-pow(abs(slope-.0051)/(.00094+aa),2.));
  float flap=exp(-pow(abs(seam-.00092)/(.00114+aa),2.))*front;
  fabric*=1.-.14*box-.32*box*edgeLine*sewn-.28*patchShadow;
  fabric=mix(fabric,vec3(.019,.035,.047),loop);
  fabric+=vec3(.24,.277,.17)*sewn*tack;
  fabric*=1.-.58*slot-.156*welt-.21*flap;
  finishYarn.y+=.00089*box+.00114*loop-.00048*tack-.00027*patchShadow
    +.00112*welt-.00081*slot-.00039*flap;


  diffuseColor.a=max(diffuseColor.a,max(backing,rim)*smoothstep(-pixel,pixel,hem));
`;


// Both lengths keep the upper band above the bent elbow. The long
// sleeve gains a second band in the clear span before its wrist facing.
export const sleeveOptics=`
  if(workTape>.5) {
    float upper=sleeve.x+.087;
    float lower=sleeve.x-.132;
    float tapeAcross=cuff>.1855 && abs(lower)<abs(upper) ? lower : upper;
    float tapeAlong=sleeve.y*(51./147.);
    ${optics}
    float edge=abs(tapeAcross)-.0215;
    float facing=1.-smoothstep(.0026-aa,.0026+aa,edge);
    float tape=1.-smoothstep(-aa,aa,edge);
    float line=exp(-pow(abs(edge-.0011)/(.00052+aa),2.));
    float inset=exp(-pow(abs(edge+.0024)/(.00059+aa),2.));
    float thread=.72+.28*sin(sleeve.y*697.43)*(1.-smoothstep(.001,.004,fwidth(turn)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.472,.629,.0043),facing);
    diffuseColor.rgb=mix(diffuseColor.rgb,silver,tape);
    diffuseColor.rgb*=1.-thread*(.37*line+.28*inset);
    height=mix(height,.00051*buckle,tape*.84)+.00072*facing
      +tape*(.00047-.00019*slits)-.00029*(line+inset);
    finishYarn.z+=tape*(-.193+.115*slits);
  }
`;
