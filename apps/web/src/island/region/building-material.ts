// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";

// Red supplies grain from a few centimetres to a city block. The remaining
// channels carry three occupancy levels of one window plan. Lit rooms
// share a floor schedule, and smaller suites often share a switch.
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
      const occupied=.25*shift+.41*suite+.34*random();
      const power=Math.round(45+210*random()**2);
      bytes[p]=Math.floor(random()*256);
      bytes[p+1]=occupied>.709?power:0;
      bytes[p+2]=occupied>.616?power:0;
      bytes[p+3]=occupied>.526?power:0;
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
  if (finish<-.5) {
    vec2 st=vec2(dot(sitePosition.xz,faceUV),dot(sitePosition.xz,vec2(-faceUV.y,faceUV.x)));
    vec2 size=finish< -1.5 ? vec2(.31,.26) : vec2(1.12,5.4);
    vec2 p=st/size, fw=max(fwidth(p),vec2(.0001));
    if(finish< -1.5) p.x+=.5*mod(floor(p.y),2.);
    vec2 seam=interval(abs(fract(p)-.5),vec2(.471,.457),fw);
    float aggregate=grainAt(st*.002)+.43*grainAt(st*.039)+.28*grainAt(st*.17);
    float occlusion=obstruction(sitePosition+vec3(6.,6.,3.))+
      obstruction(sitePosition+vec3(-5.,5.,-5.));
    float slope=finish< -1.5 ? .36:.19;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.23,.65,.12))),.23);
    diffuseColor.rgb*=max(.25,(.82+aggregate*.49-slope*(1.-seam.x*seam.y))*(1.-.17*occlusion));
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
    float storefront=step(6.5,finish);
    if(storefront>.5) opening=vec2(.461,.466);
    float fine=1.-smoothstep(.16,.62,max(fw.x,fw.y));
    float closeView=1.-smoothstep(.014,.058,max(fw.x,fw.y));
    float id=floor(lampSeed+.5);
    vec2 origin=mod(id*vec2(17.,43.)+floor(wallNormal.xz*29.+.423),256.);
    float key=variation(floor(faceUV)+origin);
    float base=1.-smoothstep(.045,1.9,faceUV.y);
    vec3 eye=normalize(cameraPosition-sitePosition);
    float facing=max(.03,dot(eye,wallNormal));
    vec3 tangent=vec3(-wallNormal.z,0.,wallNormal.x);
    vec2 lean=vec2(dot(eye,tangent),eye.y);
    vec2 recess=lean*mix(.054,.011,max(tower,storefront))/max(.19,facing);
    float hole=coverage(edge,opening,fw);
    float outer=coverage(edge,opening+mix(.029,.013,tower),fw);
    float glass=coverage(max(edge,abs(q-recess)),opening,fw);
    vec2 sash=interval(abs(q-recess),vec2(.012,.011),fw);
    glass*=1.-fine*max(sash.x*mix(.92,.1,tower),sash.y*(1.-tower))*(1.-storefront);
    // Mortar and staining are tied to the wall, not the camera.
    vec2 surface=vec2(dot(sitePosition,tangent),sitePosition.y);
    float grainWall=grainAt(surface*.007)*.36 + grainAt(surface*.13)*.2;
    vec2 course=surface/vec2(.29,.091);
    vec2 cw=max(fwidth(course),vec2(.0001));
    course.x+=.5*mod(floor(course.y),2.);
    float brick=coverage(abs(fract(course)-.5),vec2(.474,.456),cw);
    float clay=step(diffuseColor.g*1.82,diffuseColor.r)*step(diffuseColor.b*1.2,diffuseColor.g)*(1.-tower);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.23,.65,.12))),.15);
    diffuseColor.rgb*=.88+grainWall+clay*(brick-.85)*.45;
    float line=abs(fract(faceUV.y/period+.5)-.5);
    float band=(1.-smoothstep(.036-fw.y*.5/period,.036+fw.y*.5/period,line))*
      (1.-smoothstep(.19,.64,fw.y/period));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.267,.24),tower*band*.47);
    vec3 trim=mix(vec3(.72,.675,.563),vec3(.079,.091,.098),tower);
    diffuseColor.rgb=mix(diffuseColor.rgb,trim,max(0.,outer-hole)*.91);
    diffuseColor.rgb*=1.-.68*max(0.,hole-glass);
    float dirt=.45*base+.24*exp(-max(.0,storeys-faceUV.y)*5.);
    float canyon=obstruction(sitePosition+wallNormal*9.+vec3(0.,6.,0.))*.26+
      obstruction(sitePosition+wallNormal*29.+vec3(0.,18.,0.))*.22;
    diffuseColor.rgb*=(1.-canyon)*(1.-dirt);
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
        vec2 shift=sign(q)*max((edge-.5)/min(vec2(1.),fw)+.5,0.);
        vec2 uv=(origin+faceUV-q+shift)/256.;
        vec4 plan=textureGrad(grain,uv,dx/256.,dy/256.);
        float activity=fract(id*.618034)*1.81+.19*tower;
        float intensity=mix(plan.g,plan.b,min(activity,1.));
        intensity=mix(intensity,plan.a,max(activity-1.,0.));
        float white=fract(id*.41147)*.85+.15*tower+.63*(plan.r-.5);
        vec3 warm=mix(vec3(1.,.36,.074),vec3(1.,.84,.54),smoothstep(.06,.61,white));
        vec3 light=mix(warm,vec3(.53,.8,1.),smoothstep(.53,.96,white));
        lamp=light*intensity*night*mix(2.48,1.25,fine);
      }
      vec3 inside=room(pane,transmitted,mix(.48,key,fine),lamp,closeView);
      float reveal=smoothstep(.01,.085,min(pane.x,1.-pane.x))*
        smoothstep(.0,.115,min(pane.y,1.-pane.y));
      inside*=mix(1.,.56+.44*reveal,closeView);
      inside*=mix(.37+.19*(1.-canyon),1.32,night);
      vec3 radiance=mix(inside,reflected*tint,reflectance);
      radiance+=.19*lamp*max(0.,.5-pane.y)*fine;
      diffuseColor.rgb*=1.-glass;
      totalEmissiveRadiance+=glass*radiance;
    }
  }`;
