// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The reference mesh and the cubes use the same pose, face, and wardrobe.
// Positions and normals stay resident. A pose update is 33 dual quaternions
// and two rings of displacement samples per row, independent of resolution.
export const camera = `
uniform mat3 eye;
uniform vec3 target;
uniform float scale;
uniform vec2 screen;
uniform float clock;
uniform float breeze;
uniform vec3 sun;
vec3 project(vec3 world) {
  vec3 p=(world-target)*eye;
  return vec3(p.xy*scale*2./screen,-p.z/6.);
}
`;

const swivel = `
vec3 rotateBy(vec4 q,vec3 p) {
  return p+2.*cross(q.xyz, cross(q.xyz,p)+q.w*p);
}
`;
const pigment = `
uniform vec3 dye;
uniform vec3 wrap;
uniform vec3 hairTint;
uniform vec3 irisColor;
uniform float beard;
vec3 tint(vec3 p,vec3 color,int mat) {
  float ax=abs(p.x);
  if(mat==0 && p.z>.105 && ax<.084 && p.y>1.53) {
    // Freckles are attached to the bind surface, even as the face turns.
    vec2 f=p.xy*219.;
    vec2 seed=floor(f);
    vec2 jitter=fract(sin(vec2(dot(seed,vec2(73.5,12.3)),dot(seed,vec2(21.9,43.7))))*1531.24);
    float spots=(1.-smoothstep(.04,.235,length(fract(f)-.23-.54*jitter)))*step(.82,jitter.y);
    color*=1.-spots*vec3(.18,.28,.31)*(1.-smoothstep(.004,.018,abs(p.y-1.63+.006*cos(62.*p.x))));
  }
#ifndef CUBES
  if(mat==0 && p.y>1.51) {
    vec2 detail=p.xy*670.;
    float grain=fract(52.982*fract(dot(floor(detail),vec2(.06711056,.00583715))))-.5;
    color*=1.+grain*.055*(1.-smoothstep(.65,2.2,length(fwidth(detail))));
  }
#endif
  if(mat==0) {
    // The ponytail has a painted underlayer along the hairline.
    float roots=(1.-smoothstep(.46,.73,color.r))*max(smoothstep(1.66,1.685,p.y),
      smoothstep(1.552,1.599,p.y)*(1.-smoothstep(.08,.123,p.z)));
    color*=mix(skinTone,hairTint,roots);
    // The lip gap follows the smile. Place pigment in bind space so
    // whiskers keep their shape as the mouth and neck move.
    if(beard>0. && p.y>1.512 && p.y<1.64 && p.z>.06) {
      float h=p.y-1.584;
      float lip=abs(h)-.009+.003*smoothstep(.014,.029,ax);
      float upper=(1.-smoothstep(.003,.008,abs(h-.014+.12*ax)))*(1.-smoothstep(.022,.031,ax));
      float jaw=smoothstep(.05,.081,p.z)*smoothstep(1.514,1.542,p.y)*
        (1.-smoothstep(-.008,.008,h+.018-.59*ax-.026*smoothstep(.044,.071,ax)));
      float mask=max(upper,beard<2.5?jaw:0.)*
        max(smoothstep(.001,.006,lip),smoothstep(.023,.032,ax));
      float grain=fract(52.982*fract(dot(floor(p.xy*741.),vec2(.06711056,.00583715))));
      color=mix(color,vec3(.26,.145,.118)*hairTint*(.77+.46*grain),mask*(beard<1.5?.30:.938));
    }
  }
  if(mat==3)color*=min(hairTint,mix(vec3(1.),hairTint,p.y>1.66?.66:.1));
  if(mat==5)color*=hairTint;
  if(mat==1) {
    color*=dye;
    if (p.z>.069 && ax<.196) {
      // Inset side panels and the stitched chevrons on Mira's shirt.
      float edge=ax-.106-.089*(p.y-1.16);
      color*=1.-.17*smoothstep(-.003,.003,edge);
      color*=1.+.21*(1.-smoothstep(.001,.003,abs(edge+.008)));
      vec2 u=vec2(p.x-.085,p.y-1.34);
      if(abs(u.x)<.029 && abs(u.y)<.034) {
        float k=u.y+.52*abs(u.x);
        if(abs(k)<.005 || abs(k-.016)<.005)color=vec3(.94,.76,.49);
      }
    }
  }
  if(mat==7 && p.y>.77 && p.y<.965) {
    // Follow the curve of the hip. No floating decal or extra surface.
    float y=.961-ax*ax*3.7;
    if(p.z>.052 && ax>.064) {
      color*=1.-.34*(1.-smoothstep(.003,.007,abs(p.y-y)));
      color+=vec3(.16,.115,.067)*(1.-smoothstep(.001,.003,abs(p.y-y+.008)));
    } else if(p.z<0. && ax>.026 && ax<.133) {
      float k=abs(ax-.079);
      float e=max(k-.046,max(p.y-.908,.784+.68*k-p.y));
      color*=1.-.16*step(e,0.);
      color+=vec3(.132,.093,.062)*(1.-smoothstep(.001,.003,abs(e)));
    }
  }
  if(mat==4 && color.g<.51) color*=wrap;
  if(mat==5) {
    // Hair flow curves from the part back toward the tie.
    float t=p.y-1.648;
    float slope=(p.z+.119);
    float stream=t/max(.24,.4+4.2*slope);
    float a=mix(stream,p.y-.035*sin(17.*p.x),smoothstep(.088,.135,p.z));
    float lane=a*715.+sin(p.z*65.+a*102.);
    float lock=fract(52.982*fract(floor(lane)*.06711056));
    color*=.95+.1*lock+.018*sin(lane*3.);
  }
  if(mat==2) {
    vec2 q=vec2(ax-.0324,p.y-1.6515);
    float r=length(q);
    float fiber=sin(47.*atan(q.y,q.x+.000001)+1550.*r);
    vec3 iris=mix(irisColor,vec3(.108,.073,.067),smoothstep(.0039,.00575,r));
    iris*=1.+.15*fiber;
    iris+=vec3(.042,.063,.027)*(1.-smoothstep(.0003,.0014,abs(r-.004)));
    iris=mix(vec3(.039,.033,.04),iris,smoothstep(.00223,.00272,r));
    color=mix(iris,color,smoothstep(.00552,.00602,r));
    color*=1.-.28*smoothstep(-.002,.0049,q.y);
    color*=1.-.25*smoothstep(.006,.014,abs(q.x));
    float glint=length(vec2(q.x+.00195*sign(p.x),q.y-.0018));
    color+=vec3(.99,.98,.93)*(1.-smoothstep(.00057,.00122,glint));
  }
  return color;
}
`;

export const skin =
  `
uniform vec3 skinTone;
layout(location=0) in vec3 position;
layout(location=1) in vec2 type;
layout(location=2) in vec4 shade;
layout(location=3) in vec3 normal;
layout(location=4) in float jointA;
layout(location=5) in vec3 blink;
layout(location=6) in float jointB;
layout(location=7) in vec3 smile;
layout(location=8) in float alpha;
uniform vec4 bones[66];
uniform vec4 action;
uniform vec4 flex;
uniform sampler2D calves;
uniform float maxSize;
uniform float underlay;
out vec3 albedo;
#ifndef CUBES
out vec3 bindPoint;
#endif
out vec3 N;
out float opacity;
flat out vec4 spin;
flat out vec4 center;
flat out float kind;
flat out float width;
` +
  camera +
  swivel +
  `
vec3 ring(int y,int i,float t){
  return mix(texelFetch(calves,ivec2(i & 7,y),0).xyz,texelFetch(calves,ivec2((i+1)&7,y),0).xyz,t);
}
vec3 response(vec3 p) {
  float row=clamp((p.y-.07148)*18.10,0.,7.999);
  vec2 radial = p.xz-vec2(sign(p.x)*mix(.1914,.1507,row*.125),mix(.019,.0478,row*.125));
  float a=atan(radial.x,radial.y)*1.2732395;
  int y=int(row)+(p.x<0.?9:0);
  int i=int(floor(a));
  return mix(ring(y,i,fract(a)),ring(y+1,i,fract(a)),fract(row));
}
#ifdef CUBES
` +
  pigment +
  `
#endif
void main(){
  vec3 p=position*(1.8/32768.);
  kind=type.x;
  // The fitting form keeps the same mechanical role under a flat finish.
  bool plain=kind>=16.;
  int mat=int(kind)&15;
  opacity=alpha;
#ifdef CUBES
  albedo=plain ? shade.rgb : tint(p,shade.rgb,mat);
#else
  bindPoint=p;
  albedo=shade.rgb;
#endif
  if(p.y<.514 && p.y>.071) p+=response(p);
  float lid = mat==0 ? .705 : 1.;
  // The scan uses the facial channels for contact below the knee.
  float weight=action.x*lid/8192.;
  if(p.y>1.1 && p.y<1.50) weight=p.x>0.?flex.x:flex.y;
  if(p.y>.52 && p.y<.925) weight=p.x>0.?flex.z:flex.w;
  p+=blink*weight+smile*(action.y/8192.);
  // Keep the sweeping upper lid on the cornea. The original blend target
  // can otherwise pass behind the eye during the final third of a blink.
  if(mat==0 && p.z>.122){
    vec2 q=vec2(abs(p.x)-.0324,p.y-1.6515);
    float sphere=.1271+sqrt(max(0.,.00043-dot(q,q)));
    float upper=1.-smoothstep(.017,.022,length(q));
    p.z=mix(p.z,max(p.z,sphere+.0007),upper*smoothstep(0.,.45,action.x));
  }
  if(mat==2){
    p.z-=.003*action.x;
    float closed=smoothstep(.62,.97,action.x);
    if(plain)albedo=mix(albedo,vec3(109.,176.,191.)/255.,closed);
#ifdef CUBES
    else albedo=mix(albedo,vec3(.73,.43,.31)*skinTone,closed);
#endif
  }
  // Breathing is a field in body space, shared across garment seams.
  if(p.y>1.12 && p.y<1.49 && abs(p.x)<.19)
    p.z+=action.z*.006*smoothstep(1.12,1.33,p.y)*(1.-smoothstep(1.36,1.49,p.y))*(1.-smoothstep(.12,.19,abs(p.x)));
  int i=2*int(jointA),j=2*int(jointB);
  float w=shade.w;
  vec4 q0=bones[i],q1=bones[j];
  float b=(1.-w)*(dot(q0,q1)<0.?-1.:1.);
  vec4 q=q0*w+q1*b;
  float f=inversesqrt(max(.00001,dot(q,q)));
  q*=f;
  vec4 d=(bones[i+1]*w+bones[j+1]*b)*f;
  vec3 world=rotateBy(q,p)+2.*(q.w*d.xyz-d.w*q.xyz+cross(q.xyz,d.xyz));
  N=rotateBy(q,normal)*eye;
  if(mat==0 && p.z>.115 && p.y>1.627 && p.y<1.677){
    vec4 qFace=q;
    vec2 q=vec2(p.x-.0324*sign(p.x),p.y-1.6515);
    // The folded lid carries discontinuous rest normals from the inner
    // rim. Smooth the closed patch while leaving the lash geometry intact.
    float closing=(1.-smoothstep(.016,.026,length(q*vec2(.91,1.26))))*action.x;
    N=mix(N,rotateBy(qFace,normalize(vec3(q.x*24.+sign(p.x)*.16,q.y*23.,1.)))*eye,closing);
    // Mesh fragments tint the interpolated patch. Cubes already carry
    // their final pigment from the vertex stage.
    vec3 patchTone=vec3(.824,.536,.437);
#ifdef CUBES
    patchTone*=skinTone;
#endif
    if(!plain)albedo=mix(albedo,patchTone,closing);
  }
  if(mat==4 && N.z<0.) N=-N;
  spin=q;
  vec3 clip=project(world);
  gl_Position=vec4(clip,1.);
#ifdef CUBES
  width=1.8*exp2(-type.y);
  // A single point encloses the projected cube. Preserve the true center
  // when bringing a point across the clip plane at the viewport edge.
  float stretch=(mat==4 || mat==7 || mat==1) ? 1.+.50*(1.-shade.w) : 1.;
  if(mat==0 && p.z>.125 && p.y>1.63 && p.y<1.67) stretch+=action.x*.36;
  width*=stretch;
  float size=ceil(width*scale*1.98+1.);
  vec2 inside=clamp(clip.xy,vec2(-.99999),vec2(.99999));
  vec2 over=abs(inside-clip.xy)*screen;
  float pad=max(over.x,over.y);
  if(pad>size) {
    gl_Position=vec4(3.,3.,0.,1.);
    gl_PointSize=1.;
  }else{
    gl_Position.xy=inside;
    gl_PointSize=min(maxSize,size+pad);
  }
  center=vec4((.5*clip.xy+.5)*screen,clip.z,scale*width);
#else
  width=0.;
  center=vec4(0.);
  gl_Position.z+=p.y>1.52?min(underlay,.00021):underlay;
#endif
}
`;

export const surface =
  `
in vec3 albedo;
#ifndef CUBES
in vec3 bindPoint;
uniform vec3 skinTone;
uniform vec4 action;
` +
  pigment +
  `
#endif
in vec3 N;
in float opacity;
flat in vec4 spin;
flat in vec4 center;
flat in float kind;
flat in float width;
out vec4 ink;
` +
  camera +
  swivel +
  `
void main(){
  if(opacity<.205)discard;
  vec3 paint=albedo;
#ifndef CUBES
  if(kind<16.)paint=tint(bindPoint,paint,int(kind));
  if(kind==2.)paint=mix(paint,vec3(.73,.43,.31)*skinTone,smoothstep(.62,.97,action.x));
#endif
  vec3 soft=N*inversesqrt(max(dot(N,N),.00001));
  vec3 n=soft;
  float bevel=1.;
#ifdef CUBES
  // Intersect the orthographic view ray with three slabs in bind axes.
  // Writing the real hit depth preserves occlusion through a full turn.
  vec4 invQ=vec4(-spin.xyz,spin.w);
  vec2 screenOffset=(gl_FragCoord.xy-center.xy)/center.w;
  vec3 p=rotateBy(invQ,eye*vec3(screenOffset,0.));
  vec3 look=rotateBy(invQ,eye[2]);
  vec3 signs=mix(vec3(-1.),vec3(1.),greaterThanEqual(look,vec3(0.)));
  vec3 inv=signs/max(abs(look),vec3(.000001));
  float halfEdge=.55;
  vec3 a=(signs*halfEdge-p)*inv;
  vec3 z=(-signs*halfEdge-p)*inv;
  float entry=min(min(a.x,a.y),a.z);
  if(entry < max(max(z.x,z.y),z.z))discard;
  vec3 axis=a.x<=a.y && a.x<=a.z ? vec3(1.,0.,0.) : (a.y<=a.z ? vec3(0.,1.,0.) : vec3(0.,0.,1.));
  vec3 face=rotateBy(spin,axis*signs)*eye;
  float detail=smoothstep(1.,6.,center.w);
  float faceting=kind==0. ? mix(.085,.315,detail) : .45;
  n=normalize(soft+faceting*face);
  gl_FragDepth=.5+center.z*.5-entry*width/12.;
  vec3 edge=abs(p+entry*look)*(1.-axis);
  float radius=clamp(1./center.w,.008,.09);
  bevel+=.037*smoothstep(halfEdge-radius,halfEdge,max(edge.x,max(edge.y,edge.z)))*smoothstep(3.,12.,center.w);
#endif
  vec3 l=normalize(sun);
  float nl=dot(l,n);
  float light=smoothstep(-.45,1.,nl);
  vec3 diff=mix(vec3(.54,.53,.66),vec3(1.19,1.08,.97),light);
  if(kind==0.) {
    // NPC's warm diffuse wrap, evaluated on the blended cube normal.
    vec3 spread=vec3(.26,.10,.055);
    vec3 wrapped=smoothstep(vec3(-.36),vec3(1.),(nl+spread)/(1.+spread));
    diff=vec3(.62,.607,.685)+vec3(.56,.455,.349)*wrapped;
  }
  vec3 c=paint*diff*(.91+.09*n.y);
  float rim=max(0.,dot(n,normalize(vec3(-.83,.35,-.52))));
  float cool=max(0.,dot(n,normalize(vec3(.85,.21,-.48))));
  c+=vec3(.54,.31,.175)*rim*rim+vec3(.158,.228,.265)*cool*cool;
  vec3 halfWay=normalize(l+vec3(0.,0.,1.));
  float spec=pow(max(0.,dot(n,halfWay)),23.);
  c+=vec3(1.,.91,.81)*spec*(kind==5.?.094:kind==8.?.27:kind==0.?.065:.032);
  if(kind==2.) c=paint*(.79+.19*light);
  ink=vec4(c*bevel,1.);
}
`;
