// Work in deformed polar coordinates. The pupil and limbus anchor the
// two ends of each radial column. The collarette, crypts and interrupted
// contraction folds move between them as the pupil changes size.
// Morphology reference https://pmc.ncbi.nlm.nih.gov/articles/PMC4736923/
export const stroma=`
  uniform vec2 ocularTraits;
  vec3 irisColor(vec3 baseColor,vec2 polar,float radius,float pupilSize,float seed,float smear) {
    float detail=1.-smoothstep(.039,.32,smear);
    vec2 lateral=vec2(-polar.y,polar.x);
    float sector=irisNoise(seed+polar*4.7);
    float wobble=irisNoise(polar*9.6+seed*3.17);
    float aperture=pupilSize+.075*(sector-.5)+.035*(wobble-.5);
    float r=clamp((radius-aperture)/(5.54-aperture),0.,1.);
    float cloud=irisNoise(polar*(6.7+2.6*r)+seed*5.47);
    float stream=.58*(sector-.5)*r+.56*(cloud-.5);
    float collar=.322+.25*(wobble-.5)+.12*(cloud-.5);
    float dr=r-collar;
    vec2 radial=polar*(18.4+2.64*r)+lateral*stream+seed;
    float columns=irisNoise(radial);
    float fibre=irisNoise(radial*1.87+.93*columns);
    float grain=irisNoise(radial*4.93+.38*fibre);
    float ridge=dr+.148*(columns-.5)+.052*(fibre-.5);
    float arch=streak(ridge,.055+.11*smear);
    float cell=irisNoise(polar*(11.6+5.47*r)+lateral*stream+seed*1.712);
    float hollow=smoothstep(.46,.815,cell)*streak(dr-.094,.191);
    float root=smoothstep(.31,.75,cloud)*streak(r-.826,.17);
    float crypt=clamp(hollow+.57*root,0.,1.);
    float tone=.74+.39*cloud+.34*(wobble-.42)+.42*(columns-.49);
    float foldRadius=r+.035*(wobble-.5)+.023*(columns-.5);
    float ring=streak(foldRadius-.713,.021+.13*smear)+.76*streak(foldRadius-.801,.023+.14*smear);
    float furrow=ring*smoothstep(.28,.68,sector)*(.39+.18*pupilSize);
    float strands=(.84*fibre+.82*grain-.83)*(.68+.52*detail);
    float layer=1.+detail*(strands+.21*arch-.29*furrow);
    float inner=1.-smoothstep(-.038,.067,ridge);
    float frill=streak(radius-aperture-.081,.093+.47*smear);
    float haze=streak(ridge+.013,.093);
    vec3 tint=mix(baseColor,baseColor*vec3(1.31,.93,.58)+vec3(.031,.013,.002),
      min(1.,.67*inner+.39*haze)*(.37+sector));
    float relief=max(.19,layer*(1.-.59*crypt)+.39*detail*arch);
    tint*=tone*relief*(1.-.67*frill);
    tint+=vec3(.028,.018,.008)*haze*sector*detail;
    float rim=.13*(wobble-.5)+.07*(columns-.5);
    float band=smoothstep(4.92-smear,5.62+smear,radius+rim);
    tint*=1.-(.88-.12*ocularTraits.y)*band;
    float pupilMask=1.-smoothstep(aperture-smear,aperture+smear,radius);
    return mix(tint,vec3(.0013,.00087,.00074),pupilMask);
  }

  // A parent vessel approaches from each side of the globe and forks
  // into smaller capillaries. Stay in the rotating eye frame. Widen
  // subpixel filaments and reduce their contrast by the same factor.
  float vesselLine(float y,float width,float pixel) {
    float a=sqrt(width*width+.24*pixel*pixel);
    return width/a*streak(y,a);
  }
  float vessels(vec2 p,float seed,float pixel) {
    seed+=42.*step(0.,p.x);
    float x=abs(p.x);
    float inward=12.4-x;
    float drift=.17*(irisNoise(seed+p*.86)-.5)+.114*(irisNoise(seed*8.+p*2.14)-.5);
    float y=p.y*(1.+.031*inward)+drift+.12*sin(x*.79+seed);
    float row=floor(y/1.69+.5);
    vec2 id=vec2(seed,row);
    float a=pigmentNoise(id),b=pigmentNoise(id+23.917),c=pigmentNoise(id+91.);
    float base=y-row*1.69-.65*(a-.5)-.181*sin(x*(.76+b)+a*4.);
    float origin=1.06+3.48*b;
    float fork=max(0.,inward-origin);
    float spread=fork*(.22+.17*a);
    float thick=.024+.025*b;
    float cap=(1.-smoothstep(.42,1.06,spread))*smoothstep(0.,.11,fork);
    float parent=vesselLine(base,thick*(1.-.36*smoothstep(-.6,1.,inward-origin)),pixel);
    float daughter=vesselLine(base+(c>.54 ? 1. : -1.)*spread,.61*thick,pixel);
    float fade=1.-smoothstep(.53,.856,abs(y-row*1.69));
    return fade*(parent+.74*cap*daughter)*(.35+.78*c)*smoothstep(6.08+1.9*a,10.6,length(p));
  }
`;
