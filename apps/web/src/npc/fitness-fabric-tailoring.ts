// Meter-scale details stay on the pattern while the panel deforms.
// Keep the contact below each shell button on the same pitch as its
// physical mount. The two plackets have different button spacing.
export const shirtFinish=`
  float pressed=garmentCut==3. ? 1. : 0.;
  float seamBlur=clamp(.51*fwidth(hem),.00011,.003);
  float edgeRoll=1.-smoothstep(.0009,.0046+seamBlur,abs(hem-.0035));
  float edgeStitch=1.-smoothstep(.00014,.00066+seamBlur,abs(hem-.007));
  edgeStitch*=min(1.,.0011/seamBlur)*(.68+.32*cos((x+y)*1700.));
  finishYarn.y+=.00106*edgeRoll-.00038*edgeStitch;
  fabric*=1.+.041*edgeRoll-.26*edgeStitch;
  float base=mix(1.255,.980,pressed);
  float front=smoothstep(.036,.074,panel.z)*smoothstep(base-.003,base+.002,y);
  float aa=clamp(.61*max(fwidth(x),fwidth(y)),.00016,.005);
  float pitch=mix(.051,.074,pressed);
  float centre=mix(1.284,1.019,pressed);
  float height=y-centre;
  float dy=height-pitch*clamp(floor(.5+height/pitch),0.,mix(2.,5.,pressed));
  float fold=max(x-.0162,base-y);
  float facing=(1.-smoothstep(-aa,aa,fold))*front;
  float seam=exp(-pow(abs(fold)/(.00094+aa),2.))*front;
  float feed=.68+.32*sin((y+x*.32)*2062.)*(1.-smoothstep(.0008,.0026,fwidth(y)));
  float stitches=feed*exp(-pow(abs(fold+.00283)/(.00031+aa),2.))*front*min(1.,.00079/aa);
  float slot=length(vec2(panel.x-.0009,max(0.,abs(dy)-.0051)));
  float hole=(1.-smoothstep(.00027,.00081+aa,slot))*front;
  float shadow=front*exp(-pow(length(vec2(panel.x,dy+.00116))/.0056,2.));
  float edgeLight=exp(-pow(abs(fold+.00153)/(.00116+aa),2.))*front;
  finishYarn.y+=.0008*facing-.00054*seam+.00061*edgeLight-.00018*stitches-.00062*hole-.00046*shadow;
  fabric*=1.+.066*facing-.28*seam+.088*edgeLight-.22*stitches-.38*hole-.47*shadow;

  // A small tension fan radiates from the buttonhole only while
  // the fastening is loaded. Press the centre of the placket flat.
  float balance=1.-smoothstep(.011,.058,x);
  float pull=front*balance*smoothstep(.006,.017,x)*exp(-pow(abs(dy)/.021,2.));
  float fan=.66*cos((abs(dy)-.25*x)*318.)+.34*sin((dy+.19*x)*432.);
  float force=.11+.89*smoothstep(.004,.128,-yarnLoad.z+.242*abs(yarnLoad.w));
  clothSlope+=.00133*pull*force*vec2(dFdx(fan),dFdy(fan));
  fabric*=1.+.12*pull*force*fan;

  // Turn the upper edge of the patch pocket, stitch the other three
  // sides and reinforce both ends of the opening with bar tacks.
  float px=abs(panel.x-.093);
  float py=y-1.307-.036*(panel.x-.093);
  float side=.048-px;
  float pocket=min(side,min(-py,py+.112-.49*max(0.,px-.013)));
  float lip=exp(-pow(abs(py+.012)/(.0006+aa),2.));
  float sewn=min(side,py+.112-.49*max(0.,px-.013));
  float ease=front*pressed;
  float mask=ease*smoothstep(-aa,aa,pocket);
  float hemline=exp(-pow(abs(sewn-.002)/(.00045+aa),2.));
  float tack=exp(-pow(length(vec2(side-.002,2.*py+.005))/.003,2.));
  float shadowEdge=exp(-pow(abs(pocket+.00092)/(.00126+aa),2.));
  float ridge=exp(-pow(abs(pocket-.00121)/(.00133+aa),2.));
  float top=exp(-pow(abs(py+.006)/.0058,2.));
  float topThread=mask*(feed*min(1.,.00085/aa)*(lip+hemline)+tack);
  finishYarn.y+=mask*(.0012+.00072*top+.00042*ridge)-.00036*shadowEdge*ease-.00024*topThread;
  fabric*=1.+mask*(.044+.034*top+.095*ridge)-.34*shadowEdge*ease-.27*topThread;
`;

export const trouserFinish=`
  float front=smoothstep(.029,.067,panel.z);
  float aa=clamp(.6*max(fwidth(x),fwidth(y)),.00017,.0046);
  float bandY=.984+.009*smoothstep(.061,.201,x);
  float belt=smoothstep(.95,.956,y);
  float strap=belt*(1.-smoothstep(.015-aa,.015+aa,abs(y-bandY)));
  float loops=1.-smoothstep(.0058-aa,.0058+aa,min(abs(x-.088),abs(x-.19)));
  float stud=front*(1.-smoothstep(.025-aa,.025+aa,x));
  float loopsEdge=exp(-pow(abs(y-.953)/(.0013+aa),2.));
  float side=abs(x-.132-.36*(y-.88));
  float slash=front*smoothstep(.84,.869,y)*(1.-smoothstep(.945,.96,y));
  float pocket=slash*exp(-pow(side/(.00159+aa),2.));
  float rim=slash*exp(-pow(abs(side-.00221)/(.00107+aa),2.));
  float waist=(1.-.48*loops)*(1.-.45*stud);
  fabric*=1.-.1*belt-.32*strap*waist-.32*loopsEdge-.51*pocket+.086*rim;
  float clasp=stud*(1.-smoothstep(.014-aa,.014+aa,abs(y-bandY)));
  float edge=exp(-pow(abs(x-.021)/(.0022+aa),2.))+exp(-pow(abs(abs(y-bandY)-.011)/(.0018+aa),2.));
  fabric=mix(fabric,vec3(.34,.29,.239),clasp*clamp(.12+.78*edge,0.,1.));
  finishYarn.y+=.0012*strap+.0011*loops*belt+.0017*clasp-.0004*loopsEdge-.00068*pocket+.00088*rim;
  float press=abs(x-(.192-.096*y));
  float run=front*(1.-smoothstep(.658,.832,y));
  float blade=exp(-pow(press/.0058,2.))*run;
  finishYarn.y+=.00148*blade;
  fabric*=1.+.068*blade;
  if(garmentCut==4.) {
    float z=abs(panel.z-.014);
    float wall=smoothstep(.12,.163,x);
    float dist=min(.067-z,.08-abs(y-.682)-.45*max(0.,z-.046));
    float body=wall*smoothstep(-aa,aa,dist);
    float gusset=exp(-pow(abs(dist-.011)/.0044,2.));
    float seam=exp(-pow(abs(dist)/(.0016+aa),2.));
    float flap=smoothstep(.718-aa,.718+aa,y);
    float shade=exp(-pow(abs(y-.717)/(.0027+aa),2.));
    fabric*=1.-.046*body-.205*seam*wall-.13*body*gusset-.105*body*flap-.39*shade*body;
    finishYarn.y+=.0026*body-.00079*seam*wall-.0022*body*gusset+.0016*body*flap;
    float snap=body*(1.-smoothstep(.0045-aa,.0045+aa,length(vec2(z-.043,y-.736))));
    fabric=mix(fabric,vec3(.051,.048,.041),snap);
    finishYarn.y+=.00151*snap;
    float tape=min(abs(y-.283)-.024,abs(y-.365)-.016);
    float reflective=1.-smoothstep(-aa,aa,tape);
    fabric=mix(fabric,vec3(.51,.55,.54)*(.97+.03*sin(2188.*y)*min(1.,.0008/aa)),reflective);
    finishYarn.y+=.00072*reflective;
  }
`;

// Sample the actual change of the treated fabric surface. Shortening
// creates a fold normal to the compressed grain. The shear blend tilts
// the two ends of a diagonal wrinkle in opposite directions. Derive
// height gradients before applying the measured load to avoid taking a
// second derivative of a screen-space strain estimate.
export const foldResponse=`
  void foldResponse(vec3 rest,vec4 strain,float flex,float spread,float bias,
                    inout vec2 slope,inout vec3 color) {
    float x=abs(rest.x),y=rest.y,z=rest.z;
    float shoulder=smoothstep(.172,.283,x)*smoothstep(1.18,1.33,y);
    float belt=exp(-pow(abs(y-1.073)/.098,2.));
    float elbow=exp(-pow(abs(y-1.204)/.081,2.))*smoothstep(.24,.376,x);
    float arm=1.-smoothstep(.028,.097,abs(y-1.31-.5*(x-.18)));
    arm*=smoothstep(.127,.167,x)*(1.-smoothstep(.211,.335,x));
    float hip=exp(-pow(abs(y-.831)/.095,2.));
    float knee=exp(-pow(abs(y-.52)/.097,2.));
    float compression=smoothstep(.012,.285,strain.x);
    float crossGrain=smoothstep(.012,.296,strain.z);
    float skinning=smoothstep(.009,.28,strain.y+.212*abs(strain.w));
    float oblique=.42*strain.w;
    float tension=smoothstep(.032,.268,-strain.z);
    float front=smoothstep(.015,.11,z);
    float tensionMask=1.-.62*tension;
    float side=smoothstep(.042,.194,x);
    float anchor=.093*arm+.083*elbow+.056*(.3+.7*side)*belt+.052*hip+.044*knee;
    float limit=clamp(.22+arm+elbow+belt+.84*knee+.77*hip,0.,1.);
    float press=mix(.18,1.,smoothstep(.012,.026,x)+1.-front);
    float response=clamp(press,.1,1.)*spread*flex*(1.-.46*shoulder);
    float wave=(y-.333*x*elbow+.13*x*front+.19*x*belt+.08*rest.x)*mix(104.,153.,flex);
    wave+=1.07*sin(21.*x-14.*y+5.*z)+.47*sin(6.*y+5.*x+1.1);
    float flutter=sin(14.*x+10.*y-17.*z);
    float pivot=flutter*flutter;
    float wrinkles=.64*sin(wave)+.17*sin(wave*2.+.68)+.34*cos(.672*wave+2.1);
    float biasLine=wave+bias*23.*x+1.58*sin(16.*z+5.*y);
    float first=sin(biasLine)+.29*sin(2.*biasLine+.53);
    float second=sin(biasLine-59.*x+35.*z-1.2)+.25*sin(2.*biasLine-118.*x+70.*z);
    float crossLine=139.*x+64.*z+1.34*sin(19.*y+4.*x)+.74*cos(11.*y+1.781);
    float ridges=sin(crossLine)+.24*sin(2.1*crossLine+.29);
    float filterY=1.-smoothstep(.84,2.94,fwidth(wave));
    float filterX=1.-smoothstep(.87,2.90,fwidth(crossLine));
    float vertical=response*filterY*(.27+.73*pivot)*(.62*skinning*limit+anchor);
    float horizontal=response*filterX*.45*crossGrain*(.24+.76*limit)*tensionMask;
    float diagonal=response*filterY*(.25+.75*limit)*(.41*compression+.05*(arm+hip))*tensionMask;
    float one=diagonal*(.5+oblique);
    float two=diagonal*(.5-oblique);
    slope+=.00276*(vertical*vec2(dFdx(wrinkles),dFdy(wrinkles))+
      one*vec2(dFdx(first),dFdy(first))+two*vec2(dFdx(second),dFdy(second))+
      horizontal*vec2(dFdx(ridges),dFdy(ridges)));
    float shade=vertical*wrinkles+one*first+two*second+horizontal*ridges;
    color*=clamp(1.+.16*shade-.076*abs(shade),.73,1.108);
  }
`;

// Grade the zip jacket's insert by distance around each quadrant.
// A fixed plane intersects only part of a fuller waist or a wider hip.
export const zipFinish=`
  float aa=clamp(.58*max(fwidth(x),fwidth(y)),.00016,.0046);
  float center=.025-.011*smoothstep(1.077,1.323,y);
  float back=panel.z-center;
  float radius=length(vec2(x,back));
  float angle=atan(abs(back),max(.0001,x));
  float taper=sin(3.142*clamp((y-1.013)/.284,0.,1.));
  float insert=radius*(angle-(.384-.093*taper));
  // Smoothly join the insert to the shoulder cap and waist ribbing.
  float yoke=1.398-.482*x-y;
  float side=min(insert,yoke)-.25*pow(max(0.,.031-abs(insert-yoke)),2.)/.031;
  float panelEdge=hem-.037;
  float contrast=min(side,panelEdge);
  float topstitch=min(abs(side-.0031),abs(panelEdge-.0031));
  float seamAAj=clamp(fwidth(contrast)*.59+.00012,.00017,.0043);
  float dark=1.-smoothstep(-seamAAj,seamAAj,contrast);
  float join=exp(-pow(abs(contrast)/(.00115+seamAAj),2.));
  float roll=exp(-pow(abs(contrast+.00197)/(.00138+seamAAj),2.));
  float dwell=1.-smoothstep(.0009,.0024,aa);
  float feed=.68+.32*sin(2192.*(x+y+panel.z))*dwell;
  float sewing=(1.-smoothstep(.00015,.0004+seamAAj,topstitch))*feed*min(1.,.00074/seamAAj);
  float band=1.-smoothstep(-aa,aa,panelEdge);
  float elastic=band*dwell*cos(2380.*radius*angle);
  fabric*=1.-.386*dark-.163*join+.073*roll-.186*sewing+.037*elastic;
  finishYarn.y+=.00052*dark-.00042*join+.00053*roll-.00013*sewing+.000085*elastic;
  // Welt pockets and centre zipper stay in bind coordinates, so
  // bending the cloth carries the zip teeth with their stitching.
  float front=smoothstep(.034,.077,back);
  float handY=y-1.148;
  float pocket=length(vec2(x-.106-.331*handY,max(0.,abs(handY)-.061)));
  float slot=1.-smoothstep(.0011,.0023+aa,pocket);
  float welt=1.-smoothstep(.005-aa,.005+aa,pocket);
  float lip=exp(-pow(abs(pocket-.00369)/(.00109+aa),2.));
  float zip=1.-smoothstep(.0096-aa,.0096+aa,x);
  float spine=1.-smoothstep(.0021-aa,.0021+aa,x);
  float tooth=.5+.5*sin(2086.*y+1.4*sign(panel.x))*dwell;
  float cord=exp(-pow(abs(x-.00727)/(.00113+aa),2.));
  fabric*=1.-front*(.42*slot+.214*welt-.091*lip+.49*zip-.147*cord);
  fabric=mix(fabric,vec3(.12,.129,.126)+tooth*.117,spine*front);
  finishYarn.y+=front*(.00147*welt-.00152*slot+.00065*lip+.00126*zip+.00072*spine*tooth+.00048*cord);
`;
