// The neutral frame is shared by the spine, arm, hand and foot patches.
// These eight charts avoid a decal mesh per tattoo or per level of detail.
// Keep the angular branch cut away from the outer elbow and kneecap.
export const inkProjection=`
  uniform sampler2D inkAtlas;
  uniform vec4 inkFrames[8];
  uniform vec2 inkStrength;

  vec4 printPanel(int index,vec2 chart) {
    vec4 frame=inkFrames[index];
    vec2 dx=dFdx(chart),dy=dFdy(chart);
    if(frame.z==0. || chart.y<0. || chart.y>1.) return vec4(0.);
    // Take the short difference through the wrap. The canvas repeats
    // the seam into the margin used by the trilinear filter.
    dx.x-=floor(dx.x+.5);
    dy.x-=floor(dy.x+.5);
    chart.x=fract(chart.x);
    return textureGrad(inkAtlas,frame.xy+chart*frame.zw,dx*frame.zw,dy*frame.zw);
  }
  float wrapAngle(float lateral,float forward) {
    return .5+.159154943*atan(lateral,forward+.00001);
  }
  vec4 sleeveInk(vec3 p,float side,int arm) {
    // The upper arm and forearm point in different directions at rest.
    // Bend the coordinate lines with the ulna instead of projecting the
    // entire sleeve along a single shoulder-to-wrist line.
    vec3 a=p-vec3(136.,1454.,12.);
    vec3 b=p-vec3(480.22,1078.43,190.63);
    float upper=dot(a,vec3(.65,-.759,.042));
    float lower=573.+dot(b,vec3(.510921,-.516812,.686925));
    float bend=smoothstep(277.,388.,(upper+lower)*.5);
    float t=mix(upper,lower,bend);
    vec2 radial=vec2(dot(a,vec3(.759,.65,0.)),dot(a,vec3(-.0273,.03186,.9991)));
    vec2 wrist=vec2(dot(b,vec3(.741639,.669062,-.048245)),dot(b,vec3(-.434662,.534100,.725126)));
    // The palm broadens and angles toward the fingers below the carpus.
    wrist+=vec2(7.,-7.)*smoothstep(563.,645.,t);
    wrist.y*=1.-.562*smoothstep(564.,624.,t);
    radial=mix(radial,wrist,bend);
    vec4 paint=printPanel(arm,vec2(wrapAngle(-side*radial.y,radial.x),t/690.));
    return paint*(1.-smoothstep(656.,684.,t));
  }
  vec4 lowerInk(vec3 p,float side,int leg) {
    float h=p.y;
    // From ankle to tibia to femur, including the anterior knee bend.
    vec2 center=vec2(195.,18.)+vec2(-16.,.5)*smoothstep(85.,348.,h)
      +vec2(-35.,43.)*smoothstep(337.,519.,h)
      +vec2(-29.,-5.)*smoothstep(486.,731.,h)
      -vec2(5.,38.)*smoothstep(737.,901.,h);
    vec2 q=p.xz-center;
    vec4 paint=printPanel(leg,vec2(wrapAngle(-side*q.y,q.x),(964.-h)/933.));
    if(h<109.) {
      vec2 top=vec2(.5+side*(p.x-195.-.049*p.z)/145.,(p.z+13.)/224.);
      vec4 shoe=printPanel(leg+2,top);
      shoe*=smoothstep(4.,27.,h)*(1.-smoothstep(.424,.49,abs(top.x-.5)));
      float arch=smoothstep(30.,64.,p.z)*(1.-smoothstep(78.,108.,h));
      paint=mix(paint,shoe,arch);
    }
    return paint*smoothstep(21.,52.,h);
  }
  vec4 inkAt(vec3 rest) {
    vec3 p=1000.*rest;
    float side=p.x<0. ? -1. : 1.;
    int opposite=p.x<0. ? 1 : 0;
    float x=abs(p.x),y=p.y;
    if(y>1610. || y<3.) return vec4(0.);
    float boundary=145.+.79*max(0.,1371.-y)-27.*smoothstep(1416.,1490.,y);
    // Keep the armpit and the side of the torso distinct where the
    // two surfaces approach one another in the source skeleton.
    float sleeve=smoothstep(boundary-18.,boundary+20.,x);
    if(y<1245.) sleeve=smoothstep(229.,266.,x)*smoothstep(922.,980.,y);
    vec3 halfBody=vec3(x,p.yz);
    if(sleeve>=1.) return sleeveInk(halfBody,side,2+opposite);
    if(y<840.) return lowerInk(halfBody,side,4+opposite);
    float mid=16.+42.*smoothstep(895.,1155.,y)-44.*smoothstep(1270.,1466.,y);
    vec4 base=printPanel(0,vec2(wrapAngle(-p.x,mid-p.z),(1536.-y)/710.));
    if(y<966.) {
      vec4 legs=lowerInk(halfBody,side,4+opposite);
      base=mix(legs,base,smoothstep(844.,916.,y));
    }
    if(y>1454. && x<106.) {
      vec4 collar=printPanel(1,vec2(wrapAngle(-p.x,32.-p.z),(1610.-y)/156.));
      collar*=1.-smoothstep(80.,107.,p.z);
      float arc=smoothstep(1456.,1495.,y)*(1.-smoothstep(66.,95.,x));
      base=mix(base,collar,arc);
    }
    if(sleeve>0.) base=mix(base,sleeveInk(halfBody,side,2+opposite),sleeve);
    return base;
  }
  vec3 skinInk(vec3 albedo,vec3 rest,float exposure) {
    if(inkStrength.x<=0.) return albedo;
    vec4 pigment=inkAt(rest);
    // Pigment filters the light beneath the skin. Keep the same pore,
    // specular, pressure and sweat response in both regions.
    vec3 dye=pigment.rgb/max(.001,pigment.a);
    vec3 filterColor=dye*dye;
    float coverage=pigment.a*inkStrength.x*exposure;
    vec3 carbon=vec3(.028,.047,.058)+inkStrength.y*vec3(.036,.077,.081);
    vec3 imprint=albedo*(carbon+.822*filterColor)+vec3(.006,.008,.011)+filterColor*.026;
    return mix(albedo,imprint,coverage);
  }
`;
