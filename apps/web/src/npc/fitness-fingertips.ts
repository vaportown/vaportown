import { palmCreases,digitalCreases,palmFlexShader } from "./fitness-hand-folds";
import type { Texture, Vector3, WebGLProgramParametersWithUniforms } from "three";

// The palm axes are the frame through the wrist and metacarpals in
// fitness-hands. Distances below are in bind millimetres. Filter the
// smallest features in screen space so they don't swim at a distance.
const relief=`
  uniform sampler2D knuckles;
  uniform vec4 wristSwing[2];
  varying vec4 finger;
  varying vec3 curled;
  varying vec4 handPad;

  float palmarLine(float x,float w) {
    return hill(x/w)-.24*hill(x/(2.43*w));
  }
  float fingerSurface(vec3 bind,inout vec3 color,inout float roughness) {
    vec3 v=vec3(abs(bind.x),bind.yz)*1000.-vec3(480.22,1078.43,190.63);
    vec3 axes=vec3(dot(v,vec3(.42652,-.50324,.75155)),
      dot(v,vec3(.50429,-.55748,-.65948)),dot(v,vec3(.75085,.66028,.016)));
    float u=axes.x,y=axes.y,z=axes.z;
    float resolution=length(fwidth(v))*.58;
    float broad=1.-smoothstep(1.21,4.03,resolution);
    float close=1.-smoothstep(.34,1.19,resolution);
    float pore=1.-smoothstep(.135,.346,resolution);
    float palm=smoothstep(7.,28.,u)*(1.-smoothstep(82.,112.,u));
    float dorsal=smoothstep(-4.,6.,z+.057*u);
    float underside=1.-dorsal;
    float age=tissueTone.y,muscle=tissueTone.z;
    float fingers=handPad.y;
    float height=0.;

    // Retain small circulation changes through the lighter glabrous
    // skin. Blend the thumb heel toward the palm plane over the web,
    // then follow the thumb's own local axis toward the distal joint.
    vec4 marbling=texture(dermalMap,bind*3.17+vec3(.269,.517,.133))-.5;
    vec4 fibres=texture(dermalMap,bind*6.29)-.5;
    float thumbHeel=smoothstep(16.,39.,-y)*(1.-smoothstep(56.,84.,-y))
      *smoothstep(28.,54.,u)*(1.-smoothstep(83.,112.,u));
    float webPalm=1.-smoothstep(-15.,4.,z+.043*u);
    float insidePalm=mix(handPad.x,webPalm,.47*thumbHeel);
    float pad=hill((u-55.)/29.)*hill((y+25.)/19.)+hill((u-89.)/14.)*hill((y-7.)/32.);
    float heel=smoothstep(-16.,36.,u-.19*y+.94*sin(.31*y));
    float flow=.69*marbling.g+.54*fibres.b+.28*marbling.r;
    float palms=insidePalm*(.045+.955*heel)*(.68+.17*min(1.,pad)-.098*fingers+.106*marbling.r);
    float pigment=tissueTone.x;
    vec3 palmar=mix(vec3(.649,.344,.253),vec3(.438,.201,.137),pigment);
    palmar*=vec3(1.)+vec3(.117,.092,.079)*marbling.r+vec3(.072,-.119,-.093)*flow;
    color=mix(color,palmar,clamp(palms*(.34+.451*pigment),0.,.733));
    float shift=.76*fibres.r+.52*marbling.y;
    ${palmCreases}
    // Short diagonal branches break up the major arcs. Each joins a
    // larger line tangentially and loses contrast toward the free end.
    float creaseZone=hill((u-53.)/43.)*hill((y-1.)/38.);
    float ageLines=.292+.47*age;
    float thenarFork=thenar+.058*(u-74.)+.0061*(u-74.)*(u-74.);
    float crossFold=proximal-.0074*(y+13.)*(y+13.);
    float spur=distal+.141*(y-31.)-.0081*(y-31.)*(y-31.);
    float channel=y-.063*(u-62.)+.00174*(u-44.)*(u-44.)-.52*sign(bind.x);
    float furrows=.791*palmarLine(thenarFork+shift,.691)*hill((u-44.)/28.)+
      .64*palmarLine(crossFold-shift,.707)*hill((y-1.)/17.)+
      .635*palmarLine(spur+.73*shift,.584)*hill((y-16.)/18.);
    furrows+=.488*palmarLine(channel+.7*sin(.147*u)+shift,.819)*hill((u-43.)/32.);
    furrows+=.49*palmarLine(channel-.29*(u-63.)-.5*shift,.682)*hill((u-76.)/18.);
    float fan=.42*palmarLine(u+.28*y-48.+shift,.7)*hill((y-29.)/11.);
    fan+=.59*palmarLine(u-.35*y-42.-shift,.756)*hill((y-31.)/12.);
    furrows+=fan+.51*palmarLine(thenar+8.1+.057*u+shift,.677)*hill((u-36.)/18.);
    creases+=close*ageLines*furrows;
    float microFold=(.581*fibres.r+.169*marbling.b)*insidePalm*creaseZone*(1.-fingers);
    height+=.127*microFold*close;
    color*=vec3(1.)-vec3(.063,.102,.093)*microFold;
    roughness+=insidePalm*heel*(.019+.041*flow);
    // The folded side changes with the direction of flexion. Let
    // the short transverse lines taper across the tendon ridges.
    vec4 lift=wristSwing[bind.x>0.?0:1];
    vec3 axis=vec3(sign(bind.x)*.510921,-.516812,.686925);
    float flexion=dot(cross(lift.xyz,axis),vec3(sign(bind.x)*-.741639,-.669062,.048245))*lift.w;
    float extension=smoothstep(.12,1.27,-flexion);
    float wristLine=u+.094*y+.47*sin(.302*y)+shift;
    float inside=palmarLine(wristLine-6.6+.0028*y*y,1.14)*hill((y+4.)/22.)
      +.69*palmarLine(wristLine+.32-.085*y,.91)*hill((y-7.)/23.);
    float outer=palmarLine(wristLine+1.9-.0052*y*y,1.01)*hill((y-5.3)/17.)
      +.71*palmarLine(wristLine+7.9-.06*y,.89)*hill((y+4.)/16.);
    float wrist=inside*underside*(.5+.31*smoothstep(.07,.9,flexion))+
      (.07+.42*extension)*outer*dorsal;
    float crease=(1.-fingers)*handPad.x*palm*creases+wrist;
    color*=1.-vec3(.16,.29,.27)*broad*crease;
    height-=broad*.42*crease;

    // Four extensor tendons fan from the central wrist to the knuckles.
    float tendons=0.,joints=0.;
    for(int j=0;j<4;j++) {
      float c=float(j);
      float a=j==0 ? -26.3 : j==1 ? 0. : j==2 ? 19.5 : 38.2;
      float b=j==0 ? 104. : j==1 ? 103. : j==2 ? 97.3 : 87.8;
      float path=mix((c-1.36)*6.,a,smoothstep(-15.,b,u))+.81*sin(.044*u+c);
      float gap=y-path;
      joints+=hill(gap/7.4)*hill((u-b)/9.);
      tendons+=(hill(gap/3.6)-.21*hill((gap-4.2)/2.56))*hill((u-55.)/39.);
    }
    float vein=hill((y+7.-.31*u+4.*sin(.099*u+.7))/1.92)*hill((u-47.)/28.);
    vein+=.72*hill((y-2.+.23*u-3.6*sin(.123*u))/1.44)*hill((u-57.)/27.);
    color*=1.-dorsal*(vec3(.11,.039,.046)*vein*age+vec3(.035,.122,.107)*joints);
    height+=dorsal*(tendons*(.19+.25*muscle+.17*age)+vein*(.17+.39*age)+.33*joints);

    // Colour contrast, relative redness, and displacement are aligned to
    // the same wrist landmarks. The variants share a metric coordinate
    // system so age changes keep each fold anchored. Filter before use.
    float handSide=step(0.,bind.x)-.5;
    vec2 atlas=vec2(y+56.,u)+vec2(1.17*handSide,.73*handSide);
    vec2 tile=clamp(atlas/128.,vec2(.025),vec2(.975))*vec2(.5,2./3.);
    vec3 young=texture2D(knuckles,tile).rgb;
    vec3 mature=texture2D(knuckles,tile+vec2(.5,0.)).rgb;
    vec3 sampleHand=mix(young,mature,.04+.92*age)-vec3(128./255.);
    float handMask=dorsal*smoothstep(14.,38.,u)*(1.-smoothstep(106.,118.,u))
      *(1.-smoothstep(34.,50.,abs(y-1.)))*(1.-smoothstep(.14,.65,finger.x));
    handMask*=broad*(.79+.26*age);
    color*=exp(handMask*(.62*sampleHand.g+vec3(.121,-.25,-.327)*sampleHand.r));
    height+=handMask*(.74*sampleHand.b+.094*sampleHand.g);
    roughness+=handMask*(.014*sampleHand.r-.15*sampleHand.g);

    float coord=finger.x;
    float outside=1.-handPad.x;
    float openPalm=1.-outside;
    float width=finger.y;
    float fingerEdge=1.-smoothstep(.71,1.44,abs(width));
    float span=coord+.026*width*width+.019*shift;
    float first=hill((span-1.)/.17);
    float last=hill((span-2.)/.148);
    float band=hill((coord-.04)/.28)+first+last;
    float bends=dot(curled,vec3(hill(coord/.34),first,last));
    float grooves=palmarLine(span-1.,.032)+.63*palmarLine(span-1.096,.027)+
      .7*palmarLine(span-.919,.029)+.82*palmarLine(span-2.,.036)+.49*palmarLine(span-2.08,.029);
    grooves*=fingerEdge*(.4+.38*age+.46*openPalm+.21*bends);
    ${digitalCreases}
    // Use each knuckle's own folds. The outer skin stretches under
    // flexion, while the inside compresses. At the distal joint, shrink
    // the pattern and sample further up the fold.
    float column=digit<.5 ? 2. : digit-1.;
    float distalJoint=step(1.51,coord);
    float center=coord-(1.+distalJoint);
    float flex=clamp(mix(curled.y,curled.z,distalJoint),0.,1.);
    vec2 local=vec2(width*(.28+.046*distalJoint),center*(1.16-.18*flex));
    local+=vec2(.047*handSide-.112*distalJoint,.026*shift-.061*distalJoint);
    vec2 foldUV=vec2(.25,1./3.)*(vec2(clamp(column,0.,3.),2.)+clamp(.5+local,.02,.98));
    vec3 sampleFold=texture2D(knuckles,foldUV).rgb-vec3(128./255.);
    float knuckle=outside*fingers*(1.-smoothstep(.318,.48,abs(local.y)))*
      (1.-smoothstep(.198,.395,abs(local.x)))*(.84+.23*age-.37*flex);
    color*=exp(knuckle*close*(.77*sampleFold.g+vec3(.15,-.21,-.29)*sampleFold.r));
    height+=knuckle*close*(.36*sampleFold.b+.15*sampleFold.g);
    float incisions=grooves*(1.-.66*knuckle)*(1.-.72*openPalm)+
      .96*openPalm*folds*(.58+.39*age+.38*flex)*fingerEdge;
    color*=1.-fingers*(broad*band*vec3(-.015,.089,.062)+
      close*incisions*vec3(.17,.27,.24)+bends*vec3(.011,.063,.049));
    float pads=fingers*openPalm*smoothstep(1.45,2.63,coord);
    color=mix(color,palmar,pads*(.08+.16*pigment));
    height+=broad*fingers*((.59+.48*bends)*band*outside+.42*pads);
    height-=close*fingers*.315*incisions;
    float whorl=length(vec2(5.2*width,24.*(coord-2.65)));
    height+=pore*.029*pads*sin(14.*whorl+.25*shift);

    // A shallow groove just outside the proximal and lateral folds.
    float root=coord-.051*width*width-2.47;
    float side=.996-abs(width)-.136*pow(abs((coord-2.69)*3.47),4.);
    float sdf=min(24.*root,5.*side);
    float groove=hill((sdf+.42)/.49)*smoothstep(.23,.81,finger.z)*
      (1.-smoothstep(2.81,2.935,coord))*close;
    color*=1.-vec3(.11,.216,.2)*groove;
    height-=.117*groove;
    // Tight contact shades the pad and compresses the small ridges.
    float press=handPad.z,occlusion=handPad.w;
    height*=1.-.78*press;
    color*=vec3(1.)-vec3(.28,.335,.36)*occlusion+vec3(.056,.092,.099)*press;
    roughness=clamp(roughness-.13*press,.145,.83);
    return .001*height*broad;
  }
`;

export function fingerLight(shader:WebGLProgramParametersWithUniforms,bend:Vector3[],knuckles?:Texture,depth=false) {
  shader.uniforms.fingerFlex={value:bend};
  shader.vertexShader=`
    attribute vec4 phalange;
    attribute vec4 volar;
    varying vec4 finger;
    uniform vec3 fingerFlex[10];
    varying vec3 curled;
  varying vec4 handPad;
  `+shader.vertexShader.replace("#include <skinbase_vertex>",`
    finger=phalange;
    handPad=vec4(volar.xy,0.,0.);
    curled=fingerFlex[int(clamp(phalange.w,0.,9.))];
    vec3 arc=exp(-pow(abs((finger.x-vec3(0.,1.,2.))/vec3(.39,.289,.294)),vec3(2.)));
    ${palmFlexShader}
    float raised=volar.w*flexGain;
    #include <skinbase_vertex>`).replace("#include <begin_vertex>",`#include <begin_vertex>
    transformed+=normal*raised;`);
  if(depth) return;
  shader.uniforms.knuckles={value:knuckles};
  shader.fragmentShader=shader.fragmentShader
    .replace("float hill(float t) { return exp(-t*t); }","$&"+relief)
    .replace("#include <normal_fragment_maps>",`
      skinHeight+=fingerSurface(browPoint,diffuseColor.rgb,roughnessFactor);
      #include <normal_fragment_maps>`);
}
