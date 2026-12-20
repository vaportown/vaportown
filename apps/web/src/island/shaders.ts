// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The scene has no meshes. Each pixel walks a ray through the voxel volume, so
// moving sand and water need an upload and no rebuilt geometry.
const head = /* glsl */ `#version 300 es
precision highp float;precision highp int;precision highp usampler3D;precision highp isampler2D;precision highp sampler3D;
uniform usampler3D V;uniform sampler3D A;uniform isampler2D L;
uniform vec3 O,R,U,D,S;uniform vec2 size;uniform float scale,day,time,flash,veil;uniform vec3 wind;uniform vec4 aim;
`;
const walk = /* glsl */ `
const vec3 B=vec3(384,128,384);
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float h2(vec2 p){return h3(vec3(p,7.));}
bool box(vec3 o,vec3 d,out float a,out float b){vec3 p=(0.-o)/d,q=(B-o)/d,l=min(p,q),h=max(p,q);a=max(max(l.x,l.y),l.z);b=min(min(h.x,h.y),h.z);return b>max(a,0.);}
// Cross empty air in eights and walk single voxels near matter.
uint walk(vec3 o,vec3 d,inout float t,float far,int limit,bool wet,out ivec3 c,out vec3 n,out uint dat){
  vec3 up=step(0.,d),inv=1./d;n=vec3(0,1,0);dat=0u;c=ivec3(0);
  for(int i=0;i<limit;i++){
    if(t>=far)return 0u;
    vec3 p=o+d*(t+2e-3);c=ivec3(floor(p));
    if(any(lessThan(c,ivec3(0)))||any(greaterThanEqual(c,ivec3(B))))return 0u;
    vec3 b;
    if(texelFetch(A,c>>3,0).r<.5)b=(floor(p/8.)+up)*8.;
    else{
      uvec2 v=texelFetch(V,c,0).rg;b=floor(p)+up;
      if(v.r==4u&&wet){
        // Open water fills part of its top voxel, in quarters.
        int l=texelFetch(L,c.xz,0).r,y=(l-1)/96;
        if(l==0||c.y!=y)return v.r;
        float h=float(y)+ceil(float(l-y*96)/24.)*.25;
        if(p.y<=h)return v.r;
        float at=(h-o.y)*inv.y;vec3 e=(b-o)*inv;
        if(d.y<0.&&at<min(min(e.x,e.y),e.z)){t=at;n=vec3(0,1,0);return v.r;}
      }else if(v.r!=0u&&v.r!=4u){dat=v.g;return v.r;}
    }
    vec3 q=(b-o)*inv;
    if(q.x<q.y&&q.x<q.z){t=q.x;n=vec3(-sign(d.x),0,0);}else if(q.y<q.z){t=q.y;n=vec3(0,-sign(d.y),0);}else{t=q.z;n=vec3(0,0,-sign(d.z));}
  }
  return 0u;
}
bool full(ivec3 c){if(any(lessThan(c,ivec3(0)))||any(greaterThanEqual(c,ivec3(B))))return false;uint m=texelFetch(V,c,0).r;return m!=0u&&m!=4u;}
`;
export const screen = /* glsl */ `#version 300 es
void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(p,0,1);}`;
export const land = /* glsl */ `${head}out vec4 color;${walk}vec3 paint(uint m,uint k,ivec3 c,vec3 n){
  float r=h3(vec3(c)),q=h3(vec3(c>>2)+9.),d=float(k)/255.;
  vec3 a=vec3(1,0,1);
  if(m==1u){float s=h3(vec3(c.y>>1,c.y>>1,3));a=mix(vec3(.36,.36,.40),vec3(.50,.47,.45),s*.6+q*.4);if(n.y>.5&&c.y>98)a=mix(a,vec3(.9,.94,.98),smoothstep(98.,110.,float(c.y)+r*6.));}
  else if(m==2u){a=mix(vec3(.53,.37,.24),vec3(.24,.16,.12),clamp(float(k)/170.,0.,1.));}
  else if(m==3u)a=mix(vec3(.93,.79,.52),vec3(.85,.68,.42),q*.7+r*.3)*(1.-.3*smoothstep(10.,90.,float(k)));
  else if(m==5u)a=mix(mix(vec3(.36,.60,.22),vec3(.50,.71,.27),q),vec3(.78,.66,.32),d);
  else if(m==6u)a=k>0u?vec3(.34,.22,.17):vec3(.47,.33,.22);
  else if(m==7u){float kind=h2(vec2(c.xz/33));vec3 g=kind<.1?vec3(.95,.62,.70):kind<.2?vec3(.86,.60,.25):kind<.6?vec3(.20,.46,.24):vec3(.33,.57,.23);a=mix(mix(g*.82,g*1.12,q),vec3(.66,.50,.24),d*.8);}
  else if(m==8u)a=mix(vec3(1.,.32,.06),vec3(1.,.83,.30),h3(vec3(c)+floor(time*12.)));
  else if(m==9u)a=vec3(.25,.24,.26);
  else if(m==10u)a=mix(vec3(.45,.42,.40),vec3(.60,.56,.52),r);
  else if(m==11u)a=mix(vec3(.95,.20,.04),vec3(1.,.66,.14),h3(vec3(c)+floor(time*3.)));
  else if(m==12u)a=vec3(.62,.90,.86);
  return a*(.93+r*.13);
}
float shade(vec3 p){float s=0.;for(int i=0;i<5;i++){vec3 q=p+S*((66.+float(i)*14.-p.y)/max(S.y,.25));s+=texture(A,q/B).g;}return clamp(1.-s*.62,.28,1.);}
float puff(vec3 p,out float soot){
  vec3 q=floor(p/2.)*2.+1.,w=q-floor(wind*time*8.);vec4 a=texture(A,q/B);
  float n=h3(floor(w/6.))*.5+h3(floor(w/2.))*.5;
  soot=max(0.,a.b*1.6-n*.35);
  return max(0.,a.g*1.5-.2-n*.46)*smoothstep(40.,78.,p.y)+soot;
}
void main(){
  vec2 f=gl_FragCoord.xy,uv=(f-size*.5)*scale;
  float night=1.-day;
  vec3 high=mix(vec3(.035,.06,.13),vec3(.42,.66,.80),day),low=mix(vec3(.07,.10,.19),vec3(.80,.87,.84),day);
  vec3 col=mix(low,high,f.y/size.y)+vec3(.35,.12,0)*(1.-abs(day*2.-1.))*(1.-f.y/size.y)*.6;
  if(night>.5&&h2(floor(f))>.9982)col+=(night-.5)*1.3;
  vec3 o=O+R*uv.x+U*uv.y,d=D;float a,b,depth=1.;
  if(box(o,d,a,b)){
    float t=max(a,0.),end=b;ivec3 c;vec3 n;uint dat;float wt=0.;vec3 wn=vec3(0);ivec3 wc;
    uint m=walk(o,d,t,b,640,true,c,n,dat);
    if(t<=a+1e-3){vec3 e=o+d*a;vec3 k=min(e,B-e);n=k.x<k.y&&k.x<k.z?vec3(-sign(d.x),0,0):k.y<k.z?vec3(0,-sign(d.y),0):vec3(0,0,-sign(d.z));}
    bool water=m==4u;
    if(water){wt=t;wn=n;wc=c;vec3 keep=n;m=walk(o,d,t,b,220,false,c,n,dat);if(t<=wt+1e-3)n=keep;}
    vec3 sun=mix(vec3(.30,.38,.60)*.55,mix(vec3(1.2,.66,.36),vec3(1.12,1.04,.90),smoothstep(0.,.5,day)),smoothstep(0.,.12,day));
    vec3 sky=mix(vec3(.30,.37,.58),vec3(.54,.62,.70),day)+flash*.8;
    if(m!=0u){
      end=t;vec3 p=o+d*t,g=p+n*.02;
      vec3 base=paint(m,dat,c,n);
      ivec3 k=c+ivec3(n),s=ivec3(abs(n.yzx)),v=ivec3(abs(n.zxy));
      float ao=1.-.13*(float(full(k+s))+float(full(k-s))+float(full(k+v))+float(full(k-v)));
      float li=max(dot(n,S),0.);
      if(li>0.){float q=0.;ivec3 sc;vec3 sn;uint sd;if(walk(g,S,q,390.,150,false,sc,sn,sd)!=0u)li=0.;else li*=shade(p);}
      vec3 warm=vec3(1.,.48,.16)*texture(A,(p+n*3.)/B).a*1.5;
      col=base*(sun*li+sky*(.74+.2*n.y+.1*abs(n.x))*ao+warm);
      if(m==8u||m==11u)col=base*1.25;
    }else if(water){col=vec3(.05,.20,.28);end=b;}
    if(water){
      float deep=max(0.,(m!=0u?t:b)-wt);vec3 p=o+d*wt;
      float li=shade(p)*(.35+.65*day);
      vec3 body=mix(vec3(.10,.50,.56),vec3(.04,.20,.36),clamp(deep/26.,0.,1.))*(li*.95+.12);
      col=mix(col*vec3(.62,.88,.94),body,clamp(1.-exp(-deep*.115),0.,.94));
      ivec2 k=wc.xz,far=ivec2(383);
      vec2 w=vec2(texelFetch(L,k,0).rg);
      if(wn.y>.5&&w.x>0.){
        // Wave faces catch or lose the light, in steps.
        #define H(v) (texelFetch(L,clamp(k+v,ivec2(0),far),0).r)
        float e=float(H(ivec2(-1,0))-H(ivec2(1,0))),g=float(H(ivec2(0,-1))-H(ivec2(0,1)));
        float tilt=clamp((e*S.x+g*S.z)/90.,-1.,1.);
        col+=floor(tilt*5.+.5)/5.*vec3(.13,.17,.17)*(.25+li);
        col+=step(.9,h2(vec2(k)+floor(time*3.))*.55+tilt*.6)*vec3(.35,.4,.36)*li;
        bool shore=full(wc+ivec3(1,0,0))||full(wc-ivec3(1,0,0))||full(wc+ivec3(0,0,1))||full(wc-ivec3(0,0,1));
        float foam=max(smoothstep(60.,170.,w.y+h2(vec2(k/2))*46.)*.8,shore?.38:0.);
        col=mix(col,vec3(.88,.96,.94)*(.28+li*.78),foam);
        col+=vec3(1.,.45,.15)*texture(A,(p+vec3(0,4,0))/B).a*.5;
      }else col*=.86;
      end=min(end,wt);
    }
    if(aim.w>0.&&(m!=0u||water)){vec3 p=o+d*end;float e=abs(length(p-aim.xyz)-aim.w);if(e<.7)col=mix(col,vec3(1.,.95,.75),.75);}
    if(m!=0u||water)depth=end/1800.;
    float q=max(a,0.)+h2(f)*3.,clear=1.;vec3 gas=vec3(0);
    for(int i=0;i<130&&q<end&&clear>.3;i++,q+=4.){
      vec3 p=o+d*q;float soot,e=puff(p,soot);
      if(e>.01){float s2,lit=1.-clamp(puff(p+S*9.,s2)*1.3,0.,.72);
        vec3 white=mix(vec3(.24,.29,.42),vec3(1.,.99,.96),day)*(lit*.62+.38)+flash*.7,dark=vec3(.16,.15,.17)*(.35+day*.7)+vec3(1.,.4,.1)*texture(A,p/B).a*.6;
        float al=1.-exp(-e*(.45+.35*day)*mix(1.,veil,step(soot,e*.5)));gas+=clear*al*mix(white,dark,clamp(soot/(e+.001),0.,1.));clear*=1.-al;}
    }
    col=col*clear+gas;
  }
  float by=float((int(f.x)&1)*2^((int(f.x)^int(f.y))&1)*3)/4.-.375;
  col=pow(clamp(col,0.,1.),vec3(.94));col=floor(col*30.+by+.5)/30.;
  color=vec4(col,1);gl_FragDepth=depth;
}`;
export const dropVertex = /* glsl */ `#version 300 es
layout(location=0)in ivec3 p;layout(location=1)in ivec3 v;layout(location=2)in ivec2 m;
uniform vec3 O,R,U,D;uniform vec2 size;uniform float scale;uniform int rain;out vec3 tint;
void main(){
  vec3 w=vec3(p)/256.;bool wet=m.x==4;
  if(rain==1)w-=vec3(v)/256.*float(gl_VertexID)*.9;
  vec3 e=w-O;gl_Position=vec4(dot(e,R)/scale/size.x*2.,dot(e,U)/scale/size.y*2.,dot(e,D)/1800.*2.-1.,1);
  if(wet!=(rain==1))gl_Position=vec4(3,3,3,1);
  gl_PointSize=max(1.,1./scale);
  tint=wet?vec3(.66,.83,.92):m.x==8?vec3(1.,.62,.16):m.x==11?vec3(1.,.45,.08):m.x==3?vec3(.93,.79,.52):m.x==2?vec3(.42,.29,.19):vec3(.48,.46,.45);
}`;
export const dropColor = /* glsl */ `#version 300 es
precision mediump float;in vec3 tint;uniform float bright;out vec4 c;void main(){c=vec4(tint*bright,1);}`;
export const boltVertex = /* glsl */ `#version 300 es
layout(location=0)in vec3 p;uniform vec3 O,R,U,D;uniform vec2 size;uniform float scale;
void main(){vec3 e=p-O;gl_Position=vec4(dot(e,R)/scale/size.x*2.,dot(e,U)/scale/size.y*2.,-1,1);}`;
export const boltColor = /* glsl */ `#version 300 es
precision mediump float;out vec4 c;void main(){c=vec4(1.,.98,.86,1);}`;
export const animalVertex = /* glsl */ `#version 300 es
layout(location=0)in vec4 at;layout(location=1)in vec4 box;layout(location=2)in vec4 hue;
uniform vec3 O,R,U,D;uniform vec2 size;uniform float scale;
flat out vec3 normal;flat out vec4 tint;out vec3 place;
void main(){
  // Thirty six corners of a cube. Each face has one normal.
  int f=gl_VertexID/6,c=int[6](0,1,2,2,1,3)[gl_VertexID%6],a=f>>1;float s=(f&1)==0?.5:-.5;
  vec2 q=vec2(c&1,c>>1)-.5;vec3 v=a==0?vec3(s,q):a==1?vec3(q.x,s,q.y):vec3(q,s),n=vec3(0);n[a]=sign(s);
  float k=cos(at.w),g=sin(at.w);v*=box.xyz;
  place=at.xyz+vec3(v.x*k-v.z*g,v.y,v.x*g+v.z*k);normal=vec3(n.x*k-n.z*g,n.y,n.x*g+n.z*k);tint=vec4(hue.rgb,box.w);
  vec3 e=place-O;gl_Position=vec4(dot(e,R)/scale/size.x*2.,dot(e,U)/scale/size.y*2.,dot(e,D)/1800.*2.-1.,1);
  // Fish sit behind the surface in depth, so they test against land themselves.
  if(box.w>.5)gl_Position.z=-.999;
}`;
export const animalColor = /* glsl */ `${head}flat in vec3 normal;flat in vec4 tint;in vec3 place;out vec4 color;${walk}void main(){
  float q=.6,li=max(dot(normal,S),0.);ivec3 c;vec3 n;uint k;
  if(tint.a>.5){if(walk(place,-D,q,600.,200,false,c,n,k)!=0u)discard;}
  else if(li>0.&&walk(place+normal*.6,S,q,260.,90,false,c,n,k)!=0u)li=0.;
  vec3 light=vec3(1.05,.98,.86)*li*day+mix(vec3(.28,.34,.52),vec3(.56,.62,.68),day)+vec3(1.,.45,.15)*texture(A,place/B).a;
  vec3 col=tint.rgb*light;
  if(tint.a>.5){float l=float(texelFetch(L,ivec2(place.xz),0).r)/96.-place.y;col=mix(col,vec3(.06,.3,.4)*(.3+day*.7),clamp(.25+l*.09,0.,.85));}
  color=vec4(floor(col*30.+.5)/30.,1);
}`;
