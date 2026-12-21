// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";

// Red supplies surface grain. The other channels describe a room’s switch
// threshold, bulb power and working hours. Suites share a switch group
// with some variation per room. Floors tend towards early or late shifts.
function grainMap() {
  const bytes=new Uint8Array(256*256*4);
  let seed=175;
  const random=()=>{
    seed=Math.imul(seed,1664525)+1013904223;
    return (seed>>>0)/4294967296;
  };
  for(let y=0;y<256;y++) {
    const shift=random();
    let suite=0,remaining=0;
    for(let x=0;x<256;x++) {
      if(!remaining) {
        suite=random();
        remaining=1+Math.floor(random()*5);
      }
      remaining--;
      const p=(y*256+x)*4;
      const threshold=(suite+.19*(random()-.5)+1)%1;
      const power=Math.round(45+210*random()**2);
      bytes[p]=Math.floor(random()*256);
      bytes[p+1]=Math.floor(threshold*256);
      bytes[p+2]=power;
      bytes[p+3]=Math.floor(((shift+.37*(suite-.5)+1)%1)*256);
    }
  }
  const map=new T.DataTexture(bytes,256,256,T.RGBAFormat);
  map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.needsUpdate=true;
  return map;
}
export const grain={value:grainMap()};

export const materialVaryings=`
  varying vec2 faceUV;
  varying float storeys;
  varying float finish;
  varying float lampSeed;
  varying float roomType;
  varying vec4 floorSchedule;
  varying vec3 sitePosition;
`;

export const materialFunctions=`
  uniform sampler2D roofHeights;
  uniform vec3 roofProjection;
  uniform sampler2D grain;
  uniform float night;

  float variation(vec2 cell) {
    vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }

  // Antialias each axis independently. Distant bays approach their
  // integrated area before the taller, still-resolved storeys fade.
  vec2 interval(vec2 edge,vec2 halfWidth,vec2 fw) {
    return mix(1.-smoothstep(halfWidth-fw*.5,halfWidth+fw*.5,edge),
      min(vec2(1.),2.*halfWidth),smoothstep(.39,1.,fw));
  }
  float coverage(vec2 edge,vec2 halfWidth,vec2 fw) {
    vec2 c=interval(edge,halfWidth,fw);
    return c.x*c.y;
  }

  float grainAt(vec2 p) {return texture2D(grain,p).r-.5;}

  // A texel contains the height of the highest mapped roof at that point.
  // Bound the sample area so a roof on the perimeter cannot stretch forever.
  float skyline(vec2 p) {
    vec2 u=(p-roofProjection.xy)*roofProjection.z;
    float edge=max(abs(u.x),abs(u.y));
    float height=dot(texture2D(roofHeights,u+.5).rg,vec2(16320.,63.75));
    return height*(1.-smoothstep(.423,.5,edge))*step(.0001,roofProjection.z);
  }
  float obstruction(vec3 p) {
    return smoothstep(-3.,4.,skyline(p.xz)-max(3.,p.y));
  }

  // The eye ray enters a box behind the reveal. Stop at the first wall,
  // ceiling or floor, keeping the furniture and blind on different planes.
  vec3 room(vec2 pane, vec3 ray, float key, vec3 lamp, float closeView) {
    vec3 base=mix(vec3(.016,.023,.034),vec3(.103,.094,.084),key)*(1.-.93*night);
    base+=lamp;
    if (closeView<.01) return base;
    vec3 v=vec3(pane,0.);
    vec3 exitAt=abs(step(vec3(0.),ray)-v)/max(abs(ray),vec3(.0001));
    float t=min(exitAt.x,min(exitAt.y,exitAt.z));
    vec3 p=clamp(v+t*ray,0.,1.);
    float shade=mix(.44,1.,p.y)*(.72+.28*p.z);
    if (exitAt.x<t+.001) shade*=.59;
    if (exitAt.y<t+.001) shade*=.32+.47*p.y;
    // Cabinets against the far wall and a pendant on the ceiling.
    shade*=1.-.54*step(.98,p.z)*step(p.y,.29)*step(.2,p.x);
    float bulb=step(.98,p.y)*(1.-smoothstep(.06,.12,length(p.xz-vec2(.51,.62))));
    vec3 inside=base*shade + bulb*lamp;
    float blind=step(1.-max(0.,(key-.31)*1.14),pane.y);
    float slat=.86+.14*cos(pane.y*101.);
    inside=mix(inside,vec3(.17,.158,.145)*slat*(1.-night)+lamp*.51,blind);
    return mix(base,inside,closeView);
  }
`;

// Runs after Three has resolved front/back normals. Reflected sky and light
// from rooms belong to outgoing radiance, not the Lambert diffuse albedo.
export const buildingSurface=`
  vec2 dx=dFdx(faceUV), dy=dFdy(faceUV);
  vec2 uvWidth=max(abs(dx)+abs(dy),vec2(.0005));
  vec3 wallNormal=normalize((vec4(normal,0.)*viewMatrix).xyz);
  if(abs(faceUV.x+1.5)<.1) {
    if(night>.001) {
      // Cool light behind the louvres. Solid stone gets a warm uplight.
      float t=faceUV.y;
      vec3 wash=t<0.?mix(vec3(.14,.063,.024),vec3(.61,.44,.21),smoothstep(1.,2.,-t)):
        mix(vec3(.042,.12,.23),vec3(.37,.68,.79),smoothstep(.0,.92,t));
      totalEmissiveRadiance+=wash*night*.68;
    }
  } else if (finish<-.5) {
    vec2 st=vec2(dot(sitePosition.xz,faceUV),dot(sitePosition.xz,vec2(-faceUV.y,faceUV.x)));
    // Courses follow the long edge, with a different roll offset for
    // each building. Resolve isolated joints only while they span pixels.
    float key=floor(lampSeed+.5);
    float kind=mod(key,4.);
    bool pitch=finish< -1.5;
    vec2 size=pitch?vec2(.36,.23):kind<.5?vec2(12.,1.36):kind<1.5?vec2(2.1,1.06):
      kind<2.5?vec2(6.,.48):vec2(9.,7.);
    vec2 p=st/size+key*vec2(.268,.79), fw=max(fwidth(p),vec2(.0001));
    float fine=1.-smoothstep(.28,1.,max(fw.x,fw.y));
    if(pitch || kind<1.5)p.x+=.5*mod(floor(p.y),2.);
    float unit=variation(mod(floor(p),4096.))-.5;
    vec2 seam=interval(abs(fract(p)-.5),pitch?vec2(.478,.452):vec2(.496,.483),fw);
    float aggregate=grainAt(st*.0018)+.43*grainAt(st*.039)+.28*grainAt(st*.17);
    float occlusion=obstruction(sitePosition+vec3(6.,6.,3.))+
      obstruction(sitePosition+vec3(-5.,5.,-5.));
    float joint=pitch?.41:kind>2.5?.0:kind>1.5?.32:.13;
    float mottling=pitch?.26:kind>2.5?.0:kind<1.5?.095:.055;
    diffuseColor.rgb*=max(.35,(.97+aggregate*.25+fine*(mottling*unit-joint*(1.-seam.x*seam.y)))*(1.-.18*occlusion));
  } else if(faceUV.x>=0. && finish>7.5 && finish<9.5) {
    // Party walls and service cores retain a solid, unlit surface. Stagger
    // brick headers and leave casting joints in the poured wall panels.
    vec3 tangent=vec3(-wallNormal.z,0.,wallNormal.x);
    vec2 st=vec2(dot(sitePosition,tangent),sitePosition.y);
    bool masonry=finish>8.5;
    vec2 p=st/(masonry?vec2(.29,.092):vec2(2.47,3.28));
    vec2 fw=max(fwidth(p),vec2(.0001));
    if(masonry)p.x+=.5*mod(floor(p.y),2.);
    float course=coverage(abs(fract(p)-.5),masonry?vec2(.477,.455):vec2(.494,.496),fw);
    float streaks=grainAt(st*vec2(.019,.0008))*.17+grainAt(st*.13)*.23;
    float grime=1.-smoothstep(.0,1.25,faceUV.y);
    float shadow=obstruction(sitePosition+wallNormal*6.+vec3(0.,3.,0.));
    vec3 clay=masonry?vec3(.34,.124,.078):vec3(.37,.33,.278);
    diffuseColor.rgb=mix(diffuseColor.rgb,clay,masonry?.36:.14)*
      (.49+.39*course+streaks)*(1.-.3*shadow-.28*grime);
  } else if(faceUV.x>=0.) {
    vec2 fw=uvWidth;
    vec2 q=fract(faceUV)-.5, edge=abs(q);
    float tower=smoothstep(4.,11.,storeys);
    vec2 opening=mix(vec2(.27,.325),vec2(.449,.401),tower);
    vec3 tint=vec3(.73,.87,.95);
    float period=4.;
    if(finish>.5 && finish<1.5) opening=vec2(.208,.32);
    if(finish>1.5 && finish<2.5) opening=vec2(.29,.373);
    if(finish>2.5 && finish<3.5) {
      opening=vec2(.482,.31);tint=vec3(.6,.79,.82);period=3.;
    }
    if(finish>3.5 && finish<4.5) {
      opening=vec2(.39,.42);tint=vec3(.86,.68,.47);period=5.;
    }
    if(finish>4.5 && finish<5.5) {
      opening=vec2(.469,.442);tint=vec3(.53,.78,1.);period=7.;
    }
    if(finish>5.5) {opening=vec2(.306,.412);tint=vec3(.67,.78,.8);}
    float storefront=step(6.5,finish)*(1.-step(7.5,finish));
    if(storefront>.5) opening=vec2(.461,.466);
    // Clerestories, service stairs, loading bays, sunshades, recessed
    // arches and paired sash windows use the same atlas as the offices.
    float industrial=step(9.5,finish)*(1.-step(10.5,finish));
    float service=step(10.5,finish)*(1.-step(11.5,finish));
    float loading=step(11.5,finish)*(1.-step(12.5,finish));
    float ribbon=step(12.5,finish)*(1.-step(13.5,finish));
    float arched=step(13.5,finish)*(1.-step(14.5,finish));
    float paired=step(14.5,finish);
    if(industrial>.5) {opening=vec2(.455,.116);q.y-=.213;}
    if(service>.5)opening=vec2(.115,.204);
    float shutter=loading*(1.-smoothstep(1.-fw.y*.5,1.+fw.y*.5,faceUV.y));
    if(loading>.5)opening=vec2(.344,.22);
    if(ribbon>.5) {opening=vec2(.49,.208);q.y-=.079;}
    if(arched>.5)opening=vec2(.217,.384);
    if(paired>.5) {opening=vec2(.306,.315);q.x=abs(q.x)-.161;opening.x=.121;}
    edge=abs(q);
    if(arched>.5){
      float head=length(vec2(q.x,max(0.,q.y-.162)));
      edge.x=max(edge.x,head);
    }
    float fine=1.-smoothstep(.16,.62,max(fw.x,fw.y));
    float closeView=1.-smoothstep(.014,.058,max(fw.x,fw.y));
    float id=floor(lampSeed+.5);
    // The angled faces of a projecting bay look into the same room.
    vec2 origin=mod(id*vec2(17.,43.)+(storefront>.5 && storeys<.5?vec2(0.):floor(wallNormal.xz*29.+.423)),256.);
    float key=variation(floor(faceUV)+origin);
    float base=1.-smoothstep(.045,1.9,faceUV.y);
    vec3 eye=normalize(cameraPosition-sitePosition);
    float facing=max(.03,dot(eye,wallNormal));
    vec3 tangent=vec3(-wallNormal.z,0.,wallNormal.x);
    vec2 lean=vec2(dot(eye,tangent),eye.y);
    vec2 recess=lean*mix(.054,.011,max(tower,storefront))/max(.19,facing);
    vec2 windowWidth=fw;
    if(paired>.5) windowWidth.x*=2.;
    float usable=1.-shutter;
    if(industrial>.5)usable*=smoothstep(storeys-1.-fw.y*.5,storeys-1.+fw.y*.5,faceUV.y);
    float hole=coverage(edge,opening,windowWidth)*usable;
    float outer=coverage(edge,opening+mix(.029,.013,tower),windowWidth)*usable;
    float glass=coverage(max(edge,abs(q-recess)),opening,windowWidth)*usable;
    vec2 sash=interval(abs(q-recess),vec2(.012,.011),fw);
    glass*=1.-fine*max(sash.x*mix(.92,.1,tower),sash.y*(1.-tower))*(1.-storefront);
    // Measure the pixel footprint on the continuous wall before wrapping
    // boards and blocks. A joint then reads the same mip as its neighbours.
    vec2 surface=vec2(dot(sitePosition,tangent),sitePosition.y);
    vec2 sx=dFdx(surface),sy=dFdy(surface),pixel=max(abs(sx)+abs(sy),vec2(.0001));
    float relief=1.-smoothstep(.022,.115,max(pixel.x,pixel.y));
    float clay=step(diffuseColor.g*1.82,diffuseColor.r)*step(diffuseColor.b*1.2,diffuseColor.g)*(1.-tower);
    diffuseColor.rgb*=1.+grainAt(surface*.007)*.22;
    if(relief>0. && outer<1.) {
      // The same grain texture supplies fine plaster and the much longer
      // fibres of painted timber. Keep the underlying mapped pigment.
      bool wood=paired>.5 && tower<.5;
      bool brick=!wood && (clay>.5 || loading>.5);
      vec2 density=wood?vec2(.031,.325):vec2(.41);
      vec2 tooth=textureGrad(grain,surface*density,sx*density,sy*density).rg-.5;
      float value=.21*tooth.x;
      vec2 slope=tooth*vec2(.17,.13);
      if(wood) {
        float pitch=.149+.037*fract(id*.613);
        float board=surface.y/pitch;
        float w=pixel.y/pitch;
        float bevel=fract(board+.5)-.5;
        float lip=1.-smoothstep(.062-w*.5,.062+w*.5,abs(bevel));
        float visible=1.-smoothstep(.17,.59,w);
        value+=visible*(.055*(fract(board)-.5)-.31*lip);
        slope.y+=visible*(.055-.42*lip);
      } else if(brick || arched>.5 || (tower<.5 && faceUV.y<.38)) {
        // Stagger the bed joints on the brick and dressed stone courses.
        vec2 size=brick?vec2(.245,.082):vec2(.78,.36);
        vec2 course=surface/size, cw=pixel/size;
        course.x+=.5*mod(floor(course.y),2.);
        vec2 local=fract(course)-.5;
        vec2 span=vec2(.5)-.005/size;
        vec2 bed=interval(abs(local),span,cw);
        vec2 bevel=interval(abs(local),span-.008/size,cw);
        float visible=1.-smoothstep(.18,.56,max(cw.x,cw.y));
        float unit=variation(mod(floor(course),4096.))-.5;
        value+=visible*((brick?.21:.082)*unit-(1.-bed.x*bed.y)*.28);
        slope+=visible*.4*sign(local)*(bed-bevel);
      } else {
        // Overlapping trowel passes vary at a coarser scale than grit.
        vec2 spread=vec2(.013,.032);
        vec2 plaster=textureGrad(grain,surface*spread,sx*spread,sy*spread).rg-.5;
        value+=.103*plaster.x;
        slope+=.086*plaster;
      }
      float amount=relief*(1.-outer);
      diffuseColor.rgb*=1.+amount*value;
      vec3 bump=tangent*slope.x+vec3(0.,slope.y,0.);
      normal=normalize(normal+amount*(mat3(viewMatrix)*bump));
    }
    vec2 rib=interval(abs(fract(surface/vec2(.22,.13))-.5),vec2(.29,.39),
      pixel/vec2(.22,.13));
    diffuseColor.rgb*=1.+industrial*(rib.x-.62)*.36;
    float door=coverage(abs(fract(faceUV)-vec2(.5,.376)),vec2(.39,.39),fw);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.19,.21)*(.69+.33*rib.y),shutter*door);
    float line=abs(fract(faceUV.y/period+.5)-.5);
    float band=(1.-smoothstep(.036-fw.y*.5/period,.036+fw.y*.5/period,line))*
      (1.-smoothstep(.19,.64,fw.y/period));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.267,.24),tower*band*.47);
    vec3 trim=mix(vec3(.72,.675,.563),vec3(.079,.091,.098),tower);
    diffuseColor.rgb=mix(diffuseColor.rgb,trim,max(0.,outer-hole)*.91);
    if(closeView>0. && tower<1.) {
      // The bottom rail casts a narrow contact shadow below the sill.
      float under=closeView*(1.-tower)*(1.-storefront)*usable;
      vec2 foot=vec2(edge.x,q.y+opening.y);
      vec2 ledge=vec2(opening.x+.05,.014);
      float sill=coverage(abs(foot+vec2(0.,.03)),ledge,windowWidth);
      float shade=coverage(abs(foot+vec2(0.,.056)),ledge,windowWidth);
      diffuseColor.rgb=mix(diffuseColor.rgb,trim*1.17,sill*under);
      diffuseColor.rgb*=1.-.31*shade*under;
    }
    float pier=1.-smoothstep(.093-fw.x*.5,.093+fw.x*.5,abs(fract(faceUV.x+.5)-.5));
    diffuseColor.rgb*=1.-.31*service*pier*fine;
    diffuseColor.rgb*=1.-.68*max(0.,hole-glass);
    float dirt=.27*base+.24*exp(-max(.0,storeys-faceUV.y)*5.);
    float canyon=obstruction(sitePosition+wallNormal*9.+vec3(0.,6.,0.))*.26+
      obstruction(sitePosition+wallNormal*29.+vec3(0.,18.,0.))*.22;
    diffuseColor.rgb*=(1.-canyon)*(1.-dirt);
    if(night>.001 && storeys>=12.) {
      // Illuminate a subset of crowns. Continuous storey coordinates
      // and pixel coverage keep the cornice stable at a distance.
      float kit=fract(id*.618034+.27);
      if(kit<.63) {
        float extent=storeys-faceUV.y;
        float strength=night*smoothstep(11.,26.,storeys);
        float shoulder=1.-smoothstep(.0,kit<.27?3.8:1.65,extent);
        float cornice=(1.-smoothstep(.16-fw.y*.5,.16+fw.y*.5,extent))*min(1.,.25/fw.y);
        vec3 accent=kit<.19?vec3(.29,.63,.86):kit<.42?vec3(1.,.59,.23):vec3(.64,.77,.95);
        totalEmissiveRadiance+=strength*accent*(.13*shoulder+.27*cornice)*(1.-.72*glass);
      }
    }
    if(glass>.001) {
      // Offset each pane a fraction of a degree to break up reflections.
      vec3 ray=reflect(-eye,wallNormal);
      ray.y+=(key-.5)*.027*fine;
      vec3 from=sitePosition+wallNormal*3.;
      vec3 target=from+ray*12.;
      vec3 hits=vec3(obstruction(target),obstruction(from+ray*34.),obstruction(from+ray*76.));
      float blocked=max(hits.x,max(hits.y,hits.z));
      float distanceToBlock=mix(mix(76.,34.,hits.y),12.,hits.x);
      vec3 facade=from+ray*distanceToBlock;
      float reflectedBay=abs(fract(facade.y/3.4)-.5);
      float darkGlass=1.-smoothstep(.24,.45,reflectedBay);
      vec3 sky=mix(vec3(.63,.72,.8),vec3(.09,.285,.56),smoothstep(-.03,.86,ray.y));
      vec3 sun=vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        vec3 sunDirection=normalize((vec4(directionalLights[0].direction,0.)*viewMatrix).xyz);
        vec3 sunlight=directionalLights[0].color;
        float glint=max(0.,dot(ray,sunDirection));
        sun=sunlight*(.11*pow(glint,9.)+1.44*pow(glint,210.));
        sky=mix(vec3(.5,.55,.6),sky,smoothstep(.35,2.4,sunlight.g));
      #endif
      sky=(sky+sun)*mix(1.,.026,night);
      float ground=1.-smoothstep(-.34,.028,ray.y);
      vec3 street=mix(vec3(.12,.126,.142),vec3(.016,.022,.035),night);
      vec3 adjacent=mix(vec3(.224,.183,.149),vec3(.012,.019,.028),night);
      adjacent*=1.-.59*mix(.66,darkGlass,fine);
      vec3 reflected=mix(mix(sky,street,ground),adjacent,blocked);
      float fresnel=.075+.9*pow(1.-min(1.,facing),5.);
      float reflectance=mix(.15,.44,tower)+.54*fresnel;
      vec2 pane=clamp(.5+(q-recess)/opening*.5,.001,.999);
      vec3 transmitted=vec3(-lean,max(.04,facing));
      vec3 lamp=vec3(0.);
      if(night>.001) {
        // Centre a sample on each pane and interpolate across its edges
        // over one screen pixel. Minification filters rooms together in
        // two dimensions rather than averaging an entire floor at once.
        vec2 cell=fract(faceUV)-.5;
        vec2 shift=sign(cell)*max((abs(cell)-.5)/min(vec2(1.),fw)+.5,0.);
        vec2 uv=(origin+faceUV-cell+shift)/256.;
        vec4 plan=textureGrad(grain,uv,dx/256.,dy/256.);
        // Each floor mixes the local early, regular and late shifts.
        // The same suite always switches at the same point in the curve.
        float cohort=plan.a*2.-1.;
        float activity=mix(floorSchedule.y,cohort<0.?floorSchedule.x:floorSchedule.z,abs(cohort));
        float occupied=smoothstep(plan.g-.038,plan.g+.038,activity);
        // Filtering a threshold directly would flash entire floors as the
        // camera recedes. Converge to mean power as rooms become subpixel.
        float resolved=1.-smoothstep(.29,1.3,max(fw.x,fw.y));
        float intensity=mix(floorSchedule.y*.45,occupied*plan.b,resolved);
        float lobby=step(0.,floorSchedule.w)*(1.-smoothstep(1.-.5*fw.y,1.+.5*fw.y,faceUV.y));
        float openingLight=.009+max(0.,floorSchedule.w)*(.38+.4*plan.b);
        intensity=mix(intensity,openingLight,lobby);
        // Tenant lighting varies by building, suite and individual room.
        // Preserve its average hue through mip transitions. Offices skew
        // cooler than homes and the lobby can have its own warmer fitout.
        float work=mod(floor(roomType+.5),2.)*(1.-.81*lobby);
        float fitting=fract(id*.41147+.15);
        float temp=.29+.36*work+.46*(fitting-.5)+resolved*(.58*(plan.r-.5)+.19*cohort);
        vec3 warm=mix(vec3(1.,.235,.038),vec3(1.,.64,.32),smoothstep(.025,.41,temp));
        vec3 cool=mix(vec3(.92,.86,.72),vec3(.34,.665,1.),smoothstep(.54,.95,temp));
        vec3 light=mix(warm,cool,smoothstep(.36,.62,temp));
        lamp=light*intensity*night*mix(1.84,1.18,fine);
      }
      vec3 inside=room(pane,transmitted,mix(.48,key,fine),lamp,closeView);
      float reveal=smoothstep(.01,.085,min(pane.x,1.-pane.x))*
        smoothstep(.0,.115,min(pane.y,1.-pane.y));
      inside*=mix(1.,.56+.44*reveal,closeView);
      inside*=mix(.37+.19*(1.-canyon),1.32,night);
      vec3 radiance=mix(inside,reflected*tint,reflectance);
      radiance+=.19*lamp*max(0.,.5-pane.y)*fine;
      if(night>.001) {
        // Roll off bright pendants without clipping their hue to white.
        float peak=max(radiance.r,max(radiance.g,radiance.b));
        float extra=max(.0,peak-.65);
        radiance*=1.-night*(extra*extra/(.35+extra))/max(.65,peak);
      }
      diffuseColor.rgb*=1.-glass;
      totalEmissiveRadiance+=glass*radiance;
    }
  }`;
