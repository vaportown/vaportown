// Sample in bind coordinates. The grain stays attached when the jaw,
// smile or orbit changes, and fades below the resolution of a pixel.
export const complexionGLSL=`
  uniform float freckles,stubble,creases,shortTemple;
  uniform sampler2D portraitAtlas,skinRelief,browMask;
  uniform vec3 skinRatio;
  uniform vec4 faceTile;
  float seedAt(vec2 p) {
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float skinNoise(vec2 p) {
    vec2 cell=floor(p);
    vec2 f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(seedAt(cell),seedAt(cell+vec2(1.,0.)),f.x),
      mix(seedAt(cell+vec2(0.,1.)),seedAt(cell+1.),f.x),f.y);
  }
  float fineSpots(vec2 p,float fill,float radius) {
    vec2 cell=floor(p);
    vec2 center=.23+.54*vec2(seedAt(cell+3.),seedAt(cell+17.));
    float r=radius*(.55+.65*seedAt(cell+9.));
    float aa=min(.42,.54*length(fwidth(p)));
    float spot=1.-smoothstep(r-aa,r+aa+.013,length(fract(p)-center));
    return spot*step(1.-fill,seedAt(cell))*(1.-smoothstep(.22,.42,aa));
  }
  // A moving whisker stays on the material chart as the jaw opens.
  // Sample four nearby follicles. The root is wider than the tapered
  // shaft, and a short pigment shadow survives at smaller screen sizes.
  vec2 whiskers(vec2 uv,float beard,float moustache,float grain) {
    float side=smoothstep(.031,.126,abs(uv.x));
    float lean=mix(.46,-.19,side)+.55*moustache+.54*grain;
    float footprint=.43*length(fwidth(uv));
    vec2 cells=mat2(.931,.365,-.365,.931)*uv*685.;
    float contrast=1.-smoothstep(.00049,.00126,footprint);
    float radius=.058+.044*stubble;
    float aa=max(.014,footprint*685.);
    float shadow=0.,hair=0.;
    if(beard>.001 && contrast>.001) {
      for(int i=0;i<4;i++) {
        vec2 site=floor(cells)+vec2(i%2,i/2);
        vec2 random=vec2(seedAt(site+6.03),seedAt(site+3.71));
        float seed=seedAt(site+22.7);
        vec2 q=cells-site-.77*(random-.5);
        q=mat2(.931,-.365,.365,.931)*q;
        vec2 axis=normalize(vec2(lean*sign(uv.x)+1.15*seed-.575,-1.));
        float lengthHair=(.16+.733*stubble)*(.37+.81*random.y);
        float t=clamp(.5+dot(q,axis)/lengthHair,0.,1.);
        vec2 delta=q-axis*((t-.5)*lengthHair);
        float activeRoot=smoothstep(.02,.34,seedAt(site+17.6))*(.41+.69*random.x);
        float width=radius*(1.42-.88*t);
        hair+=activeRoot*min(1.,1.61*width/(aa+.014))*
          (1.-smoothstep(max(0.,width-aa),width+aa,length(delta)));
        shadow+=activeRoot*(1.-smoothstep(.037,.26+.27*aa,length(delta+axis*.14)));
      }
    }
    return vec2(hair,shadow)*contrast;
  }
  vec3 complexion(vec3 color,vec3 p,vec3 hair,float mouth,float flush) {
    float x=abs(p.x),y=p.y;
    float front=smoothstep(.048,.125,p.z);
    vec2 uv=vec2(atan(p.x,p.z-.055)*.089,y-1.64);
    float scale=length(fwidth(uv));
    float skin=smoothstep(1.49,1.55,y)*(1.-smoothstep(1.76,1.79,y));
    float mottling=skinNoise(uv*164.)-.5;
    float speck=skinNoise(uv*620.)-.5;
    color*=1.+skin*vec3(.071,.118,.097)*(mottling+speck*(1.-smoothstep(.001,.003,scale)));
    float zone=exp(-pow(abs(y-1.635)/.018,2.))*front;
    float fleck=fineSpots(uv*215.,freckles*.19,.165)+fineSpots(uv*331.,freckles*.11,.13);
    color*=1.-vec3(.31,.48,.52)*fleck*min(1.,zone+.64*flush);
    float outline=1.572+.041*smoothstep(.017,.078,x)+.0061*mottling;
    float jaw=1.-smoothstep(outline-.018,outline+.013,y);
    float chin=1.-smoothstep(1.56,1.578,y);
    float moustache=smoothstep(1.582,1.591,y)*(1.-smoothstep(1.594,1.602,y))*(1.-smoothstep(.019,.03,x));
    float beard=max(max(jaw,chin),moustache)*(1.-smoothstep(.1,.64,mouth));
    beard*=skin*smoothstep(.019,.093,p.z)*(1.-smoothstep(1.602,1.63,y));
    float temple=smoothstep(1.598,1.643,y);
    float edge=skinNoise(uv*59.)-.5;
    float tip=mix(1.665,1.63,shortTemple)+.008*edge;
    float fade=smoothstep(1.58,1.615,y)*(1.-smoothstep(tip-.026,tip+.013,y));
    float strip=abs(abs(uv.x)-.104-.0034*mottling-.003*edge);
    float width=mix(.037,.0136,temple);
    float sideburn=(1.-smoothstep(.31*width,width+.004,strip))*fade;
    sideburn*=smoothstep(.058,.071,p.z)*smoothstep(.049,.069,x);
    float center=1.-smoothstep(.007,.014,x);
    float tuft=(1.-smoothstep(.004,.012,abs(y-1.565)))*center;
    beard=max(beard,sideburn*(.76-.13*temple+.23*edge));
    beard=max(beard,.67*front*tuft*(1.-smoothstep(.09,.5,mouth)));
    float grain=skinNoise(uv*107.)-.5;
    float density=stubble*beard*(.89+.26*grain+.097*mottling+.23*edge);
    vec2 stems=whiskers(uv,density,moustache,grain);
    float dots=.074*stems.y+.719*stems.x;
    float tint=density*(.48+.077*speck+.051*grain);
    color=mix(color,hair*.68,min(.93,tint+min(1.,density*1.5)*dots));
    return color;
  }
  uniform vec3 tension;
  float foldProfile(float d,float width) {
    float t=d/width;
    return exp(-t*t)-.23*exp(-.26*t*t);
  }
  // Compare equal increments in bind x and y across the two tangent
  // frames. The ratio cancels perspective and pixel size. Pure rigid
  // motion contributes no strain. Weight down grazing triangles.
  // Directional response inspired by Fast Dynamic Facial Wrinkles
  // https://studios.disneyresearch.com/2024/04/26/fast-dynamic-facial-wrinkles/
  vec2 compression(vec3 p,vec3 posed) {
    vec3 a=dFdx(p),b=dFdy(p),c=dFdx(posed),d=dFdy(posed);
    vec3 n=cross(a,b);
    float good=smoothstep(.28,.73,abs(n.z)/max(1.e-13,length(n)));
    vec2 before=vec2(length(a*b.y-b*a.y),length(a*b.x-b*a.x));
    vec2 after=vec2(length(c*b.y-d*a.y),length(c*b.x-d*a.x));
    return good*clamp((before-after)/max(before,vec2(1.e-12)),vec2(-.27),vec2(.32));
  }
  // Map the two rolls in bind millimetres. The philtral columns
  // end at the peaks of the bow. The lower arc has a broader middle.
  // Pigment follows this material chart even as the aperture widens.
  float lipBell(float x) { return exp(-x*x); }
  vec4 lipSurface(vec3 rest,float lateral,inout vec3 color) {
    float x=1000.*abs(rest.x),y=1000.*rest.y-1580.,z=1000.*rest.z;
    if(x>=34. || abs(y-5.)>=22. || z<125.) return vec4(0.,0.,1.,0.);
    float t=smoothstep(125.,146.,z);
    float rim=y+.12-1.13*lipBell((x-10.)/6.41)+.82*smoothstep(17.,24.,x);
    float side=1.-smoothstep(20.5,25.6,x);
    float taper=max(0.,1.-x*x/(24.7*24.7));
    float bow=lipBell((x-5.87)/3.18);
    float roll=(8.14+2.12*bow)*pow(taper,.83);
    float lower=(10.78-.61*lipBell(x/3.))*pow(taper,.73);
    float d=min(roll-rim,lower+rim);
    float pigment=t*side*smoothstep(-1.33,1.08,d);
    float bottom=1.-smoothstep(-.9,.8,rim);
    float corner=t*lipBell((x-22.7)/2.48)*lipBell((rim+.2)/2.);
    float water=pigment*lipBell((rim+.99)/3.5);
    float contact=0.;
    if(pigment+corner>.001) {
      // Inner surfaces see less of the studio as the gap closes.
      // This also occludes the specular lobe near the corners.
      vec3 margin=oralRim(lateral);
      float air=smoothstep(.0001,.006,margin.x-margin.y);
      float arch=1.96+1.09*smoothstep(3.,19.,x);
      float recess=1.-smoothstep(160.5,164.1,z+.0145*x*x);
      float boundary=1.-smoothstep(.46,arch,abs(rim));
      contact=pigment*mix(.31,1.,recess)*boundary*(1.-air*.69);
    }
    float shine=(.49+.51*bottom)*water*(1.-contact);
    float occlusion=(1.-.97*contact)*(1.-.91*corner);
    float trim=t*side*lipBell((d+.18)/.75);
    float column=t*lipBell((x-5.84+.127*(y-10.))/1.63)*lipBell((y-14.)/5.83);
    float trough=t*lipBell(x/3.1)*lipBell((y-14.4)/5.68);
    color*=1.+pigment*vec3(.064,-.123,-.104)+water*vec3(.046,-.066,-.032);
    color*=1.-vec3(.31,.48,.44)*contact-vec3(.36,.46,.4)*corner;
    color*=1.+.051*trim+.052*column-.064*trough;
    float lipHeight=.105*trim+.17*column-.19*trough-.142*corner;
    return vec4(pigment,shine,occlusion,.001*lipHeight);
  }
  float faceDetail(vec3 p,vec3 posed,float mouth,float lid,float flush,inout vec3 color,inout float gloss) {
    float x=abs(p.x),y=p.y;
    vec2 uv=vec2(atan(p.x,p.z-.064)*.086,y-1.64);
    float stepM=length(fwidth(uv));
    float front=smoothstep(.068,.128,p.z)*smoothstep(1.519,1.56,y)*(1.-smoothstep(1.719,1.75,y));
    float age=clamp((faceTile.w-.34)/.52,0.,1.);
    float medium=1.-smoothstep(.00078,.0023,stepM);
    float fine=1.-smoothstep(.00029,.00104,stepM);
    vec4 tissue=texture(dermalMap,vec3(uv*12.47,p.z*4.2))-.5;
    vec4 coarse=texture(dermalMap,vec3(uv*3.34,p.z*2.7))-.5;
    float irregular=.00054*tissue.x+.00131*coarse.y;
    float etched=creases*(.41+.94*age);
    vec2 load=compression(p,posed);
    float smile=tension.x;
    float eyebrow=max(0.,tension.y);
    float browDown=tension.z;
    float eyeFold=foldProfile(y-1.6403+.092*(x-.034)-.0014*cos(139.*x)+irregular,.00081);
    eyeFold+=.63*foldProfile(y-1.635+.17*(x-.04)-.0018*cos(164.*x)+irregular,.00106);
    eyeFold*=exp(-pow(abs(x-.036)/.018,2.))*(etched+.47*smile);
    float outer=x-.048;
    float tip=y-1.65+irregular+.00043*cos(341.*x);
    float fan=foldProfile(tip-.27*outer,.00057)+.87*foldProfile(tip+.094*outer,.00054)+
      .69*foldProfile(tip+.52*outer,.00066);
    fan*=smoothstep(.0,.005,outer)*(1.-smoothstep(.011,.025,outer))*(.844*etched+smile);
    float forehead=y-1.693+.0015*cos(147.*x)+.0024*cos(54.*x)+irregular;
    float lines=foldProfile(forehead,.00109)+.82*foldProfile(forehead-.0082-.00056*cos(236.*x),.00107)+
      .66*foldProfile(forehead-.016,.00128);
    lines*=1.-smoothstep(.025,.057,x);
    lines*=.74*etched+.86*eyebrow;
    float frown=foldProfile(x-.007-.119*(y-1.677)+irregular,.00122)*exp(-pow(abs(y-1.676)/.011,2.));
    lines+=frown*(browDown+.3*etched);
    float groove=x-.0138-.018*(1.-smoothstep(1.573,1.614,y))+irregular;
    float fold=foldProfile(groove,.00227)*exp(-pow(abs(y-1.592)/.015,2.));
    fold*=.81*etched+.91*smile;
    float squeeze=1.+1.36*load.y;
    float gather=1.+1.18*load.x;
    float relief=medium*(squeeze*(.112*eyeFold+.145*fan+.147*lines)+gather*.36*fold);
    // As the elevator shortens, a second, shallower arc forms on
    // the cheek side of the nasolabial fold.
    float cheek=exp(-pow(abs(y-1.594)/.017,2.));
    relief+=.147*medium*cheek*(.26*etched+smile)*gather*
      foldProfile(groove-.0039,.00133);
    float underLip=foldProfile(y-1.5631-.0028*cos(113.*x)+.35*irregular,.00174);
    relief+=.165*medium*underLip*exp(-pow(x/.017,2.))*(.71+.41*etched)*squeeze;
    float soft=smoothstep(.015,.14,mouth)*smoothstep(.141,.156,p.z);
    vec2 grooves=vec2((p.x+.22*p.x*(y-1.58)*60.+irregular*.5)*781.,y*154.);
    float fissure=mix(skinNoise(grooves),skinNoise(grooves*vec2(1.78,1.15)),.37);
    float lipLine=soft*pow(1.-fissure,2.)*medium*gather;
    color*=1.-vec3(.062,.10,.11)*lipLine;
    gloss=.022*tissue.w*medium;
    float pore=texture(dermalMap,p*31.71).y-.5;
    float pits=(.65+.35*flush-.39*lid)*(pore+.62*tissue.z);
    float layer=fine*(.067*pits+.027*tissue.y)+medium*(.048*tissue.w+.026*coarse.x);
    float mottling=coarse.x*.107+coarse.z*.063+medium*.095*tissue.w;
    color*=1.+front*vec3(.65,1.,.89)*mottling;
    color*=1.-front*vec3(.185,.28,.263)*clamp(relief,-.13,.64);
    color*=1.+front*vec3(.061,-.034,-.028)*clamp(load.x+load.y,-.29,.41);
    return front*(layer-relief-.116*lipLine)*.001;
  }
`;

// Same 512px UV window used by scripts/npc-skin.mjs. Blend only over the
// outer head. Interior lips, lids, and the neck retain their base map.
export const portraitColor=`
  vec2 sector=(vMapUv*2048.-vec2(1504.,802.))/512.;
  vec2 margin=min(sector,1.-sector);
  float skinBlend=smoothstep(.004,.109,min(margin.x,margin.y))*
    smoothstep(1.51,1.557,browPoint.y)*(1.-smoothstep(1.70,1.728,browPoint.y))*
    smoothstep(.062,.128,browPoint.z);
  vec2 cellUV=clamp(sector,.008,.992);
  vec2 origin=(faceTile.xy+cellUV)*.25;
  vec3 lightTile=texture2D(portraitAtlas,origin).rgb;
  vec3 deepTile=texture2D(portraitAtlas,origin+vec2(.5,0.)).rgb;
  vec3 ratio=exp2((mix(lightTile,deepTile,faceTile.z)-vec3(128./255.))*(255./38.));
  vec3 tint=ratio*skinRatio*vec3(1.01,.956,.931);
  diffuseColor.rgb=mix(diffuseColor.rgb,tint,skinBlend*.94);
  vec3 reliefSample=texture2D(skinRelief,cellUV).rgb;
`;

// Reconstruct a cotangent frame from the posed surface, including mirrored
// UVs. Derivatives are taken before alpha rejection and across the full
// tile, with a fade for subpixel slopes and degenerate UV triangles.
export const portraitNormals=`
  #include <normal_fragment_maps>
  vec3 dp1=dFdx(-vViewPosition),dp2=dFdy(-vViewPosition);
  vec3 tangentX=cross(dp2,normal),tangentY=cross(normal,dp1);
  vec2 st1=dFdx(sector),st2=dFdy(sector);
  vec3 Tu=tangentX*st1.x+tangentY*st2.x;
  vec3 Tv=tangentX*st1.y+tangentY*st2.y;
  float longest=max(dot(Tu,Tu),dot(Tv,Tv));
  float normalWeight=skinBlend*faceTile.w*(1.-smoothstep(.002,.008,length(fwidth(vMapUv))));
  vec2 slopes=(reliefSample.rg-vec2(128./255.))*vec2(2.,-2.);
  normal=normalize(normal+(Tu*slopes.x+Tv*slopes.y)*inversesqrt(max(longest,1.e-18))*normalWeight);
  float determinantFace=dot(tangentX,dp1);
  vec3 wrinkles=sign(determinantFace)*(tangentX*dFdx(heightFace)+tangentY*dFdy(heightFace))/max(1.e-11,abs(determinantFace));
  normal=normalize(normal-wrinkles/max(1.,length(wrinkles)*3.8));
`;
