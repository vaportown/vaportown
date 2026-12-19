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
export const skin =
  `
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
uniform sampler2D calves;
uniform float maxSize;
uniform float underlay;
out vec3 albedo;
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
uniform vec3 dye;
uniform vec3 wrap;
vec3 tint(vec3 p,vec3 color,int mat) {
  if(mat==0 && p.z>.123 && abs(p.x)<.064) {
    // Irregular freckle clusters on either cheek and the bridge of the nose.
    vec2 f=p.xy*242.;
    vec2 seed=floor(f);
    float seedValue=fract(sin(dot(seed, vec2(127.1,311.7)))*4375.545);
    float spots=(1.-smoothstep(.09,.22,length(fract(f)-.5)))*step(.79,seedValue);
    color*=1.-spots*.27*(1.-smoothstep(.005,.018,abs(p.y-1.633+.006*cos(62.*p.x))));
  }
  if(mat==1) {
    float seam=1.-smoothstep(.002,.005,abs(abs(p.x)-.012));
    color*=dye;
    if (p.z>.069 && abs(p.x)<.196) {
      color*=1.-.32*seam;
      if(abs(p.x)<.003)color=vec3(.89,.66,.34);
      // Stitched chevrons on the left lapel.
      vec2 u=vec2(p.x-.095,p.y-1.34);
      if(abs(u.x)<.034 && abs(u.y)<.036) {
        float k=u.y+.52*abs(u.x);
        if(abs(k)<.006 || abs(k-.019)<.006)color=vec3(1.,.81,.45);
      }
    }
  }
  if(mat==4 && color.g<.51) color*=wrap;
  if(mat==2) {
    vec2 q=vec2(abs(p.x)-.0324,p.y-1.6515);
    float r=length(q);
    vec3 iris=mix(vec3(.47,.255,.109),vec3(.085,.07,.07),smoothstep(.0036,.0064,r));
    iris=mix(vec3(.056,.032,.051),iris,smoothstep(.0022,.003,r));
    color=mix(iris,color,smoothstep(.0059,.0065,r));
    float glint=length(vec2(q.x+.0019*sign(p.x),q.y-.0017));
    color+=vec3(.93,.85,.67)*(1.-smoothstep(.0007,.00145,glint));
  }
  return color;
}
void main(){
  vec3 p=position*(1.8/32768.);
  kind=type.x;
  int mat=int(kind);
  opacity=alpha;
  albedo=tint(p,shade.rgb,mat);
  if(p.y<.514 && p.y>.071) p+=response(p);
  float lid = mat==0 ? .705 : 1.;
  p+=(blink*action.x*lid+smile*action.y)/8192.;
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
    albedo=mix(albedo,vec3(.73,.43,.31),smoothstep(.62,.97,action.x));
  }
  if(mat==1) p.z+=action.z*.006*smoothstep(1.12,1.36,p.y);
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
    albedo=mix(albedo,vec3(.824,.536,.437),closing);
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
  n=normalize(soft+.45*face);
  gl_FragDepth=.5+center.z*.5-entry*width/12.;
  vec3 edge=abs(p+entry*look)*(1.-axis);
  float radius=clamp(1./center.w,.008,.09);
  bevel+=.052*smoothstep(halfEdge-radius,halfEdge,max(edge.x,max(edge.y,edge.z)))*smoothstep(3.,12.,center.w);
#endif
  vec3 l=normalize(sun);
  float sk=kind==0.?1.:0.;
  float light=smoothstep(-.45,1.,dot(l,n)+.08*sk);
  vec3 diff=mix(vec3(.54,.53,.66),vec3(1.19,1.08,.97),light);
  float ambient=.91+.09*n.y;
  vec3 c=albedo*diff*ambient;
  c+=vec3(.082,.031,.019)*sk*(1.-light);
  vec3 rimL=normalize(vec3(-.83,.35,-.52));
  vec3 rimR=normalize(vec3(.85,.21,-.48));
  float rim=max(0.,dot(n,rimL));
  c+=vec3(.91,.46,.21)*rim*rim+vec3(.16,.27,.34)*pow(max(0.,dot(n,rimR)),2.);
  vec3 halfWay=normalize(l+vec3(0.,0.,1.));
  c+=vec3(1.,.85,.68)*pow(max(0.,dot(n,halfWay)),23.)*(kind==5.?.115:kind==8.?.23:.043);
  if(kind==2.) c=albedo*(.72+.27*light);
  ink=vec4(c*bevel,1.);
}
`;
