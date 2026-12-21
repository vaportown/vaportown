// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { voxel } from "./animals";

import { rideShade } from "./ride-shaders";

// The terrain has no meshes. Each pixel walks a ray over the ground, the water and the
// sparse voxels, so a landslide or a burning tree needs an upload and no new geometry.
// Far away, the ground is one smooth surface. Close up, it breaks into voxels an eighth
// of the size the simulation uses.
const top = /* glsl */ `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp usampler2D;precision highp usampler3D;precision highp isampler2D;
`;
export const screen = /* glsl */ `#version 300 es
out vec2 uv;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;uv=p*.5+.5;gl_Position=vec4(p,0,1);}`;

const hashes = /* glsl */ `
float h1(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
`;
/** The state of the world and the camera, shared by every pass that looks at it. */
const world = /* glsl */ `
uniform isampler2D G;uniform sampler2D M,E,RA,LG,NT,SK,CS;uniform usampler2D R;uniform usampler3D P,V;uniform sampler3D A,C3;
uniform vec3 O,CR,CU,CD,S,sunc,moonc;uniform vec2 size,tan2,jit;uniform float time,day,flash,frame,N,bricks,wetness,calm;uniform vec4 aim;uniform vec2 wind,blown;
const float SEA=64.;
`;
const sky = /* glsl */ `
vec2 skyuv(vec3 d){float e=clamp(d.y,-1.,1.);return vec2(atan(d.z,d.x)*.15915494+.5,.5+.5*sign(e)*sqrt(abs(e)));}
vec3 sky(vec3 d,float lod){return textureLod(SK,skyuv(d),lod).rgb;}
`;
// One traversal serves sight, shadow, reflection and refraction.
const march = /* glsl */ `
const int AIR=0,LAND=1,WATER=2,VOX=3;
struct Hit{float t;int k;uint m;vec3 n;vec3 leafCenter;};
ivec2 cl(ivec2 c){return clamp(c,ivec2(0),ivec2(int(N)-1));}
// Ground and water levels at the four corners of a square, in voxels.
void corners(vec2 p,out vec4 g,out vec4 w){
  ivec2 c=ivec2(floor(p));
  ivec2 a=texelFetch(G,cl(c),0).rg,b=texelFetch(G,cl(c+ivec2(1,0)),0).rg,d=texelFetch(G,cl(c+ivec2(0,1)),0).rg,e=texelFetch(G,cl(c+1),0).rg;
  g=vec4(a.r,b.r,d.r,e.r)/96.;w=vec4(a.g,b.g,d.g,e.g)/96.;
}
float bil(vec4 v,vec2 f){return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);}
float ground(vec2 p){vec4 g,w;corners(p,g,w);return bil(g,fract(p));}
// Dry corners take the level of the wet ones, so a pool meets its bank flat.
vec4 levels(vec4 g,vec4 w){vec4 on=step(.01,w);float n=on.x+on.y+on.z+on.w;if(n<.5)return vec4(-9.);float m=dot((g+w)*on,vec4(1))/n;return mix(vec4(m),g+w,on);}
uint vox(ivec3 c){
  if(any(lessThan(c,ivec3(0)))||c.y>255||c.x>=int(N)||c.z>=int(N))return 0u;
  uint b=texelFetch(P,c>>3,0).r;if(b==0u)return 0u;
  return texelFetch(V,ivec3(int(b&63u),int(b>>6&63u),int(b>>12))*8+(c&7),0).r;
}
bool thing(uint m){return m>1u&&m<32u;}
bool leaf(uint m){return m>7u&&m<16u;}
bool wood(uint m){return m>2u&&m<6u;}
vec3 face(vec3 f){vec3 q=abs(f);return q.x>q.y&&q.x>q.z?vec3(sign(f.x),0,0):q.y>q.z?vec3(0,sign(f.y),0):vec3(0,0,sign(f.z));}
vec3 tuftCenter(vec3 v){return v+.5+(vec3(h3(v+.3),h3(v+7.7),h3(v+13.1))-.5)*.5;}
// One grid at every zoom. Walk the eighths inside this voxel in local
// coordinates so a grazing ray never skips a leaf or repeats a boundary.
bool tuft(vec3 v,vec3 o,vec3 d,vec3 inv,float t,float end,out float th,out vec3 mid){
  vec3 center=tuftCenter(v)-v,dir=sign(d);
  float radius=.41+.4*h3(v+21.9);
  vec3 start=clamp((o-v)+d*t,0.,1.)*8.;
  vec3 cell=clamp(floor(start+dir*.0005),0.,7.);
  vec3 edge=(cell+step(0.,d)-start)*inv*.125;
  float dt=0.;
  // Up to seven crossings on each axis, plus the first cell.
  for(int i=0;i<22;i++){
    vec3 local=(cell+.5)*.125;
    if(length(local-center)+h3(v*8.+cell+.5)*.32<radius){
      mid=v+local;th=t+dt;return true;
    }
    dt=min(min(edge.x,edge.y),edge.z);
    if(dt>=end-t)break;
    vec3 axes=step(edge,vec3(dt));
    cell+=axes*dir;
    if(any(lessThan(cell,vec3(0)))||any(greaterThan(cell,vec3(7))))break;
    edge+=axes*abs(inv)*.125;
  }
  return false;
}
// Leaves in the way of the sun dim it a little at a time.
float veil;
Hit march(vec3 o,vec3 d,float t0,float t1,int limit,bool wet,float crisp,bool soft){
  Hit h;h.k=AIR;h.t=t1;h.m=0u;h.n=-d;h.leafCenter=vec3(0);veil=1.;
  d+=vec3(equal(d,vec3(0)))*1e-6;
  // Look a hair past each boundary on every axis. A ray almost parallel to a side
  // would otherwise stop on it.
  vec3 inv=1./d,up=step(0.,d),in3=sign(d)*.0015;
  vec3 a=(vec3(0)-o)*inv,b=(vec3(N,256,N)-o)*inv,lo=min(a,b),hi=max(a,b);
  float t=max(t0,max(max(lo.x,lo.y),lo.z));t1=min(t1,min(min(hi.x,hi.y),hi.z));
  int L=3;
  for(int i=0;i<limit;i++){
    if(t>=t1)return h;
    vec3 p=o+d*t+in3;
    ivec2 c=clamp(ivec2(floor(p.xz))>>(2+L),ivec2(0),ivec2(int(N)>>(2+L))-1);
    float s=float(4<<L);
    float roof=float(texelFetch(R,c,L).r);
    vec2 q=((vec2(c)+up.xz)*s-o.xz)*inv.xz;
    float te=min(min(q.x,q.y),t1);
    if(min(p.y,o.y+d.y*te)>roof){t=max(te,t+1e-4);if(L<5)L++;continue;}
    if(p.y>roof&&d.y<0.)t=max(t,(roof-o.y)*inv.y);
    if(L>0){L--;continue;}
    // Walk one 4 by 4 cell. Above its ground there are only trees and stones.
    float land=texelFetch(RA,c,0).g*255.;
    vec4 g,w,lv=vec4(-9.);vec2 at=vec2(-1e6);float now=0.;bool have=false;
    for(int j=0;j<40&&t<te;j++){
      vec3 p=o+d*t+in3,v=floor(p);ivec3 c=ivec3(v);
      bool air=p.y>land;
      vec3 e=(v+up-o)*inv;
      uint br=texelFetch(P,clamp(c>>3,ivec3(0),ivec3(int(N)/8-1,31,int(N)/8-1)),0).r;
      float fall=d.y<0.?(land-o.y)*inv.y+1e-4:1e9;
      if(air&&br==0u){t=max(min(min(te,((floor(v.y/8.)+up.y)*8.-o.y)*inv.y),fall),t+1e-4);have=false;continue;}
      uint m=0u;
      if(br!=0u)m=texelFetch(V,ivec3(int(br&63u),int(br>>6&63u),int(br>>12))*8+(c&7),0).r;
      float tn=min(min(e.x,e.z),te);
      tn=min(tn,br!=0u?e.y:((floor(v.y/8.)+up.y)*8.-o.y)*inv.y);
      tn=max(tn,t+1e-4);
      if(!air){
        if(v.xz!=at){at=v.xz;corners(at+.5,g,w);if(wet)lv=levels(g,w);have=false;}
        if(!have){now=o.y+d.y*t-bil(g,clamp(o.xz+d.xz*t-at,0.,1.));have=true;}
        if(lv.x>0.&&m==0u){
          float f0=o.y+d.y*t-bil(lv,clamp(o.xz+d.xz*t-at,0.,1.)),f1=o.y+d.y*tn-bil(lv,clamp(o.xz+d.xz*tn-at,0.,1.));
          if(f0>=0.&&f1<0.){
            float x=t+(tn-t)*f0/max(f0-f1,1e-5);vec2 f=clamp(o.xz+d.xz*x-at,0.,1.);
            if(bil(lv,f)>bil(g,f)+.16){h.t=x;h.k=WATER;return h;}
          }
        }
      }
      // Light that leaves a rounded edge starts inside that edge's own voxel.
      if(thing(m)&&!(wood(m)&&crisp<=0.&&t<=t0+1e-3)){
        if(soft&&leaf(m)){veil*=exp(-.34*(tn-t));if(veil<.04){h.k=VOX;h.t=t;h.m=m;return h;}}
        else{
          bool hit=true;float th=t;vec3 mid=v+.5;
          if(crisp>0.&&leaf(m))hit=tuft(v,o,d,inv,t,tn,th,mid);
          else if(crisp>0.&&wood(m)&&t*crisp<.34){
            // Round off the sides of a trunk that stand in the open, and roughen them into bark.
            vec3 a0=vec3(!wood(vox(c-ivec3(1,0,0))),!wood(vox(c-ivec3(0,1,0))),!wood(vox(c-ivec3(0,0,1)))),a1=vec3(!wood(vox(c+ivec3(1,0,0))),!wood(vox(c+ivec3(0,1,0))),!wood(vox(c+ivec3(0,0,1))));
            hit=false;float x=t;
            for(int k=0;k<28&&x<tn;k++){
              vec3 mc=floor((o+d*x+in3)*8.),f=(mc+.5)/8.-mid,e1=abs(f)*mix(a0,a1,step(0.,f));
              float bark=h3(vec3(mc.x,floor(mc.y/5.+h2(mc.xz)*3.),mc.z));
              if(length(e1)<.56-.16*step(.55,bark)){hit=true;th=x;mid=(mc+.5)/8.;break;}
              vec3 ee=((mc+up)/8.-o)*inv;x=max(min(min(ee.x,ee.y),ee.z),x+1e-4);
            }
          }
          if(hit){h.n=face(o+d*th-mid);h.t=th;h.k=VOX;h.m=m;h.leafCenter=mid;return h;}
        }
      }
      if(m>31u&&wet&&d.y<0.){float y=v.y+float(m-31u)/96.;if(o.y+d.y*t>=y-.02){float x=(y-o.y)*inv.y;if(x<=tn&&x>=t-.02){h.t=max(x,t);h.k=WATER;return h;}}}
      if(!air){
        float next=o.y+d.y*tn-bil(g,clamp(o.xz+d.xz*tn-at,0.,1.));
        if(m!=1u&&m<32u){
          // Sides of a cut, the wall of a cave, or the edge of the world.
          if(now<=0.){h.t=t;h.k=LAND;h.m=br;h.n=face(o+d*t-(v+.5));return h;}
          if(next<0.){
            float x0=t,x1=tn,f0=now,f1=next;
            for(int k=0;k<3;k++){float x=x0+(x1-x0)*f0/max(f0-f1,1e-6);float f=o.y+d.y*x-bil(g,clamp(o.xz+d.xz*x-at,0.,1.));if(f<0.){x1=x;f1=f;}else{x0=x;f0=f;}}
            h.t=x0;h.k=LAND;h.n=vec3(0);return h;
          }
        }
        now=next;
        if(tn>=min(e.x,e.z))have=false;
      }
      t=tn;
    }
    t=max(t,min(te,t+1e-4));
  }
  h.t=t;h.k=LAND;h.n=vec3(0);if(o.y+d.y*t>ground((o+d*t).xz)+3.)h.k=AIR;
  return h;
}
// The slope of the ground over a wider area than one column, so light rolls across it.
vec3 slope(vec2 p){
  ivec2 c=ivec2(floor(p));vec2 f=fract(p);
  #define Q(a,b) float(texelFetch(G,cl(c+ivec2(a,b)),0).r)
  float a=Q(-1,0),b=Q(0,0),d=Q(1,0),e=Q(2,0),g=Q(-1,1),h=Q(0,1),i=Q(1,1),j=Q(2,1),k=Q(0,-1),l=Q(1,-1),m=Q(0,2),n=Q(1,2);
  float dx=mix(mix(d-a,e-b,f.x),mix(i-g,j-h,f.x),f.y),dz=mix(mix(h-k,i-l,f.x),mix(m-b,n-d,f.x),f.y);
  return normalize(vec3(-dx/192.,1,-dz/192.));
}
// How much of the sky a point sees, from how far it sits below what surrounds it.
float openness(vec3 p){
  vec2 q=p.xz/N;float a=1.;
  for(int i=0;i<5;i++){float w=float(4<<i);vec2 m=max(vec2(0),textureLod(RA,q,float(i)).rg*255.-p.y-1.5)/(w*1.9+3.);a*=exp(-m.g*.8-max(0.,m.r-m.g)*.26);}
  return mix(.22,1.,a);
}
`;
const clouds = /* glsl */ `
// The simulation keeps clouds among the peaks. They are drawn higher, over the land.
float puff(vec3 p,float lod){
  p.y=88.+(p.y-270.)*.95;if(p.y<84.||p.y>252.)return 0.;
  vec4 a=textureLod(A,vec3(p.x/N,p.y/256.,p.z/N),0.);
  // Past the edge of the world the same clouds go around again and thin out.
  vec2 over=max(abs(p.xz-N*.5)-N*.5,0.);
  float base=a.r*255./128.*(1.-smoothstep(N*.12,N*.48,length(over)));
  if(base<.06)return 0.;
  vec3 q=p-vec3(blown.x,0,blown.y)*.5;
  float n=textureLod(C3,q/150.,lod).r*.62+textureLod(C3,q.zyx/47.+vec3(0,time*.004,0),lod).g*.28+textureLod(C3,q/19.,lod).g*.10;
  float low=smoothstep(84.,122.,p.y),high=1.-smoothstep(205.,252.,p.y);
  return clamp((base*1.25-.10-n*.80)*2.8,0.,1.)*low*high;
}
float cover(vec3 p){
  vec2 q=p.xz-S.xz*((p.y-SEA)/max(S.y,.12));return textureLod(CS,(q/N+.5)*.5,0.).r;
}
`;
const light = /* glsl */ `
float shade(vec3 p,vec3 n,float far,int steps){
  if(S.y<.01)return 0.;
  Hit h=march(p,S,0.,far,steps,false,0.,true);
  return h.k==AIR?veil:0.;
}
vec3 glow(vec3 p,vec3 n){float g=textureLod(LG,(p.xz+n.xz*4.)/N,0.).r;float y=1.;return vec3(1.,.36,.08)*g*g*9.*(.82+.18*sin(time*11.+p.x*.1+p.z*.13));}
vec3 ambient(vec3 n,float open){
  vec3 up=sky(vec3(0,1,0),5.),side=sky(normalize(vec3(n.x,.18,n.z)+1e-4),5.);
  return mix(side,up,n.y*.5+.5)*open*1.45+moonc*.07*open;
}
`;
const surface = /* glsl */ `
vec3 grain(vec2 p){return textureLod(NT,p,0.).rgb;}
uniform vec2 bayHub;
struct Skin{vec3 c;float rough;vec3 n;float wet;float through;};
int roadCover(vec2 p){return int(texelFetch(M,cl(ivec2(floor(p))),0).g*255.+.5);}
// Ground: rock, soil and sand blend by how much of each a column holds.
Skin soil(vec3 p,vec3 n,float px){
  vec4 m=textureLod(M,(p.xz+.5)/N,0.),e=textureLod(E,(p.xz+.5)/N,0.);
  int packedRoad=roadCover(p.xz);
  int road=packedRoad>>4;
  m.g=float(packedRoad&15)/15.;
  float lod=log2(max(px*256./24.,1e-3));
  vec4 far=textureLod(NT,p.xz/310.,0.),mid=textureLod(NT,p.xz/57.,max(0.,lod-2.5)),fine=textureLod(NT,p.xz/9.,max(0.,lod));
  vec4 wall=textureLod(NT,vec2(p.x+p.z,p.y*2.4)/46.,max(0.,lod-2.));
  float steep=1.-n.y,bare=1.-smoothstep(.02,.15,m.b+(mid.r-.5)*.03);
  bare=max(bare,smoothstep(.33,.55,steep+(mid.g-.5)*.14));
  float damp=clamp((m.b-.157)/.843,0.,1.);
  // Rock shows its layers on a cliff and lichen where it is level.
  float band=fract(p.y*.085+far.r*1.7+wall.r*.35);
  vec3 rock=mix(vec3(.215,.200,.185),vec3(.36,.335,.30),wall.g*.55+mid.r*.5);
  rock=mix(rock,vec3(.30,.235,.185),smoothstep(.55,.8,band)*.5);rock*=.72+.56*fine.g;
  rock=mix(rock,vec3(.19,.205,.12),smoothstep(.55,.8,mid.b)*(1.-steep*1.8)*.5);
  vec3 sand=mix(vec3(.62,.50,.33),vec3(.75,.63,.44),far.g*.6+mid.r*.5)*(.90+.2*fine.r);
  vec3 dirt=mix(vec3(.17,.115,.075),vec3(.27,.19,.12),mid.g*.7+fine.r*.4);
  vec3 c=mix(dirt,sand,smoothstep(.25,.75,m.r+(mid.b-.5)*.22));
  float g=clamp(m.a*2.66,0.,1.);
  float lush=clamp(damp*1.25-.12+(far.r-.5)*.8,0.,1.);
  vec3 grass=mix(vec3(.185,.165,.060),vec3(.050,.098,.020),lush);
  grass=mix(grass,vec3(.085,.135,.026),smoothstep(.45,.75,far.b)*.55);grass*=.66+.5*mid.r+.34*fine.g;
  float cov=smoothstep(.12,.5,g+(fine.b-.5)*.5+(mid.g-.5)*.3);
  c=mix(c,grass,cov);
  c=mix(c,rock,bare);
  c=mix(c,vec3(.022,.020,.019),clamp(m.g*1.15+(fine.r-.5)*.3*step(.05,m.g),0.,1.)*.92);
  if(road>0){
    // Fade lane markings into the road bed before they are subpixel.
    vec3 asphalt=mix(vec3(.034,.039,.044),vec3(.066,.07,.075),mid.r);
    vec3 paint=road==2?vec3(.92,.52,.095):vec3(.79,.79,.7);
    vec3 paving=road==9?vec3(.21,.128,.074):road==8?vec3(.37,.33,.27):road==7?vec3(.30,.26,.21):vec3(.096,.094,.088);
    vec2 joint=abs(fract(p.xz*vec2(road==9?.2:.5,road==9?1.5:.5))-.5);
    paving*=1.-.3*smoothstep(.45,.5,max(joint.x,joint.y))*(1.-smoothstep(.02,.24,px));
    c=road==2||road==3||road==6?mix(paint,asphalt,smoothstep(.55,2.,px)):road>=5?paving:asphalt;
    c*=.81+.38*fine.r;cov=0.;bare=.4;
  }
  float snow=smoothstep(.10,.42,e.r*1.9+(mid.r-.5)*.4-steep*.65)*smoothstep(0.,.07,e.r);
  c=mix(c,vec3(.70,.75,.82)*(.94+.1*fine.r),snow);
  // Ground just above the tide stays dark and shines a little.
  float tide=1.-smoothstep(SEA+.25,SEA+1.5+mid.r*1.0,p.y);
  float wet=clamp(max(tide*step(SEA-1.,p.y),wetness*.8)*(1.-snow),0.,1.);
  // A rain film darkens only the paving that holds it. Sample the actual
  // depths, including dry corners, before the film is deep enough to trace.
  if(road>0){
    vec4 g0,w0;corners(p.xz,g0,w0);
    wet=.42*smoothstep(0.,.16,bil(w0,fract(p.xz)))*(1.-snow);
  }
  c*=mix(1.,.52,wet*(1.-bare*.4));
  Skin s;s.c=c;s.rough=mix(mix(.95,.6,snow),.35,wet);s.wet=wet;s.through=cov*(1.-bare)*(1.-snow)*.35;
  // Fine relief from the same texture that colors the ground.
  float bump=(bare*1.15+.45*(1.-cov)*(1.-.75*m.r)+.5*cov)*(1.-snow*.7)*clamp(1.15-px*1.5,0.,1.);
  vec2 k=vec2(.03,0);float b0=textureLod(NT,p.xz/9.,max(0.,lod)).g;
  vec2 b=vec2(textureLod(NT,(p.xz+k.xy*9.)/9.,max(0.,lod)).g-b0,textureLod(NT,(p.xz+k.yx*9.)/9.,max(0.,lod)).g-b0);
  float b1=textureLod(NT,p.xz/57.,max(0.,lod-2.5)).r;
  vec2 b2=vec2(textureLod(NT,p.xz/57.+k.xy*.3,max(0.,lod-2.5)).r-b1,textureLod(NT,p.xz/57.+k.yx*.3,max(0.,lod-2.5)).r-b1);
  // Wind leaves ripples in open sand.
  float rip=cos(dot(p.xz,normalize(vec2(.8,.35)))*5.2+far.r*30.+mid.r*7.)*smoothstep(.6,.95,m.r)*(1.-tide)*(1.-cov)*clamp(1.-px*3.,0.,1.);
  vec2 dr=normalize(vec2(.8,.35))*rip*.16;
  s.n=normalize(n-vec3(b.x*1.9+b2.x*3.4,0,b.y*1.9+b2.y*3.4)*bump+vec3(dr.x,0,dr.y));
  if(road>0){s.n=normalize(n+vec3(b.x,0.,b.y)*.24);s.wet=0.;}
  // Lava glows through its crust.
  if(e.b>.01){float hot=smoothstep(.02,.2,e.b)*(1.-smoothstep(.28,.62,textureLod(NT,p.xz/23.+time*.004,0.).b+.18*sin(time*.7+far.r*20.)));s.c=mix(s.c,vec3(.035,.028,.026),smoothstep(0.,.06,e.b));s.through=-1.-hot;}
  else if(e.a>.02)s.through=-1.-.55*step(.35,h2(floor(p.xz*3.)+floor(time*13.)));
  return s;
}
vec3 leafhue(uint m,vec3 p){
  float tree=h2(floor(p.xz/11.)),v=textureLod(NT,p.xz/210.,0.).r,f=h3(floor(p)+3.);
  vec3 c=m==8u?mix(vec3(.030,.068,.030),vec3(.052,.092,.036),v):m==9u?mix(vec3(.040,.088,.022),vec3(.082,.122,.028),v*.6+tree*.5):
    m==10u?mix(vec3(.095,.145,.034),vec3(.27,.20,.035),smoothstep(.62,.98,v*.7+tree*.5)):m==11u?vec3(.085,.150,.040):m==12u?mix(vec3(.050,.085,.026),vec3(.085,.100,.034),tree):m==14u?mix(vec3(.125,.14,.035),vec3(.22,.17,.055),tree):m==15u?mix(vec3(.018,.071,.041),vec3(.046,.123,.046),tree):mix(vec3(.42,.22,.25),vec3(.50,.32,.34),tree);
  return c*(.92+.16*f);
}
// Which way a clump of voxels faces as a whole, from what is missing around it.
vec3 round3(ivec3 c){vec3 o=vec3(0);for(int i=0;i<3;i++){ivec3 e=ivec3(i==0,i==1,i==2);o[i]=float(!thing(vox(c+e*2)))-float(!thing(vox(c-e*2)))+.6*(float(!thing(vox(c+e*4)))-float(!thing(vox(c-e*4))));}return o;}
Skin voxel(uint m,vec3 p,vec3 n,float px){
  Skin s;s.rough=.9;s.wet=wetness*.5;s.through=0.;s.n=n;
  ivec3 c=ivec3(floor(p-n*.02));
  float fine=h3(floor((p-n*.01)*8.));
  if(m>=16u&&m<=31u){
    vec3 base=vec3(.705,.565,.395);
    if(m==17u)base=vec3(.063,.081,.105);
    if(m==18u)base=vec3(.45,.116,.054);
    if(m==19u||m==25u)base=vec3(.185,.084,.036);
    if(m==22u||m==24u)base=vec3(.56,.535,.455);
    if(m==23u)base=vec3(.049,.196,.165);
    if(m==28u){base=vec3(.37,.43,.48);s.rough=.34;}
    if(m==29u){
      base=vec3(.80,.38,.255);
      if(bayHub.x>0.&&p.y>202.&&length(p.xz-bayHub)<N*.034){
        base=vec3(.86,.37,.043);s.rough=.23;s.through=-.14-.38*(1.-day);
      }
    }
    if(m==30u)base=vec3(.56,.043,.022);
    if(m==31u)base=vec3(.67,.585,.483);
    vec2 face=abs(n.y)>.5?p.xz:vec2(abs(n.x)>.5?p.z:p.x,p.y);
    vec2 edge=abs(fract(face)-.5);
    float close=1.-smoothstep(.05,.4,px);
    if(m==20u||m==21u||m==26u||m==27u){
      base=mix(vec3(.031,.066,.098),vec3(.19,.355,.44),mix(.5,fract(face.y),close));
      float frameLine=smoothstep(.405,.48,max(edge.x,edge.y))*close;
      base=mix(base,vec3(.036,.029,.021),frameLine);
      s.rough=.16;s.wet=.85;
      if(m==27u){
        base=mix(vec3(.03,.085,.13),vec3(.106,.255,.31),smoothstep(67.,200.,p.y));
        base=mix(base,vec3(.17,.217,.248),frameLine);
        s.rough=.12;
      }
      if(m==21u||m==26u)s.through=-.9*(1.-day)*(1.-frameLine);
    }else{
      float grain=h2(floor(face*vec2(1.,5.)));
      float seams=smoothstep(.42,.5,max(edge.x,edge.y));
      base*=1.+(.15*(grain-.5)+.14*(fine-.5)-.15*seams)*close;
    }
    s.c=base*(.91+.18*h3(vec3(c)));
  }else if(leaf(m)){
    // The same eighth keeps its pigment and its exposure to the sky. Fade
    // fine contrast as it shrinks, leaving the shape of the crown intact.
    vec3 v=vec3(c),outward=round3(c);
    float detail=1.-smoothstep(.035,.19,px),branch=1.-smoothstep(.16,.88,px);
    float light=smoothstep(.1,1.85,length(outward)+max(outward.y,0.)*.5);
    float fleck=h3(floor(p*8.)+.5)-.5;
    s.c=leafhue(m,v+.5)*mix(.54,1.,light)*(1.+.54*detail*fleck);
    vec3 radial=p-tuftCenter(v);
    radial/=max(length(radial),.16);
    s.n=normalize(outward*.55+vec3(0,.38,0)+radial*branch*.42+n*(.05+.19*detail));
    s.through=.8;s.rough=.75;
  }else if(m==3u)s.c=mix(vec3(.085,.060,.042),vec3(.15,.11,.078),h2(vec2(atan(p.z,p.x)*40.,floor(p.y*1.5)))*.5+fine*.5);
  else if(m==4u){float b=step(.78,h2(vec2(floor(p.y*3.),floor(p.x+p.z))));s.c=mix(vec3(.58,.56,.50),vec3(.08,.07,.06),b);}
  else if(m==5u)s.c=vec3(.020,.018,.017)*(1.+fine);
  else if(m==6u||m==7u){float f=h3(floor(p*2.)+floor(time*12.));s.c=m==6u?vec3(.2,.08,.02):vec3(.05,.03,.02);s.through=-1.-(m==6u?.9:.55)*(.35+.65*f);}
  else{float w=textureLod(NT,vec2(p.x+p.z,p.y*2.)/23.,0.).g;s.c=mix(vec3(.24,.225,.205),vec3(.40,.375,.34),w)*(.8+.4*fine);}
  if(m==3u||m==4u){vec3 r=round3(c);s.n=normalize(n*.4+vec3(r.x,0,r.z)*.7+1e-3);}
  return s;
}
// Sun, sky, light through leaves, and nearby fire.
vec3 lit(Skin s,vec3 p,vec3 n,vec3 d,float sh,float open,float cl){
  if(s.through<-1.){float hot=-1.-s.through;return s.c*.05+mix(vec3(2.4,.28,.015),vec3(7.,2.6,.35),hot)*hot*1.5;}
  float nl=dot(s.n,S),li=max(nl,0.);
  if(s.through>0.)li=mix(li,max(0.,(nl+.45)/1.45),s.through*.7)+s.through*.22*pow(max(0.,dot(d,S)),4.);
  vec3 sun=sunc*li*sh*cl;
  vec3 c=s.c*(sun*(1.+.10*s.through)+ambient(s.n,open)+glow(p,n)+flash*vec3(.55,.6,.8)*open);
  if(s.through<0.)c+=vec3(2.1,1.14,.38)*(-s.through);
  // Sunlit ground lights what faces it.
  c+=s.c*sunc*cl*.055*max(0.,S.y)*(1.-.5*s.n.y)*open*vec3(1.,.93,.78);
  vec3 h=normalize(S-d);float a=s.rough*s.rough,nh=max(dot(s.n,h),0.),q=nh*nh*(a*a-1.)+1.;
  c+=sunc*sh*cl*max(nl,0.)*min(a*a/(3.1416*q*q)*.04,3.)*(1.-s.rough*.6);
  if(s.wet>.05&&s.n.y>.3){vec3 r=reflect(d,s.n);r.y=abs(r.y);c+=sky(r,3.)*s.wet*open*(.02+.5*pow(1.-max(0.,dot(-d,s.n)),5.));}
  if(s.rough<.14&&abs(s.n.y)<.3){
    vec3 r=reflect(d,s.n);
    float fresnel=.09+.5*pow(1.-clamp(dot(-d,s.n),0.,1.),5.);
    c+=sky(vec3(r.x,abs(r.y),r.z),3.)*open*fresnel*smoothstep(-.46,.23,r.y);
  }
  return c;
}
vec3 haze(vec3 c,vec3 d,float t,float y){
  // Thicker near the sea and thin above the peaks.
  float k=(1.+wetness*1.6+3.*(1.-calm)*0.)/6800.;
  float a=abs(d.y)<1e-3?t:(1.-exp(-d.y*t/150.))/(d.y/150.);
  float f=1.-exp(-max(0.,a)*k*exp(-max(0.,O.y-SEA)/150.));
  vec3 far=sky(normalize(vec3(d.x,max(d.y,.004),d.z)),1.);
  return mix(c,far,clamp(f,0.,1.));
}
`;
const waves = /* glsl */ `
// Moving water shapes itself in the simulation. These are the ripples on top.
vec3 ripple(vec2 p,vec2 flow,float px,float deep){
  float w=length(wind),a=clamp(.25+w*.04,.25,1.25)*mix(.4,1.,smoothstep(.3,6.,deep));
  vec2 dir=w>.5?wind/w:vec2(.8,.6),s=vec2(0);
  for(int i=0;i<5;i++){
    // Each wave keeps its own line and grows as the wind comes around to it, so a turn of
    // the wind never swings the whole sea.
    float f=float(i),l=26./pow(1.82,f),turn=f*2.2+.4;vec2 q=vec2(cos(turn),sin(turn));float with=dot(q,dir);
    float k=6.2832/l,ph=dot(p,q)*k-sign(with)*time*sqrt(9.*k)*.9+textureLod(NT,p/260.+f*.17,0.).r*9.;
    s+=q*cos(ph)*.092*abs(with)*exp(-px*k*.35);
  }
  vec2 u=p-blown*.17;
  float lod=log2(max(px*256./15.,1e-3));
  // Two layers drift with the current and trade places, so a river never smears.
  float ta=fract(time*.35),tb=fract(time*.35+.5);
  vec2 n=vec2(0);
  for(int i=0;i<2;i++){float t=i==0?ta:tb,m=1.-abs(t*2.-1.);vec2 q=p-flow*(t-.5)*2.9;
    vec2 e=vec2(.6,0);float c=textureLod(NT,q/15.+float(i)*.37,max(0.,lod)).r;
    n+=m*vec2(textureLod(NT,(q+e.xy)/15.+float(i)*.37,max(0.,lod)).r-c,textureLod(NT,(q+e.yx)/15.+float(i)*.37,max(0.,lod)).r-c);}
  float c=textureLod(NT,u/38.,max(0.,lod-1.3)).g;vec2 e=vec2(1.3,0);
  n+=.8*vec2(textureLod(NT,(u+e.xy)/38.,max(0.,lod-1.3)).g-c,textureLod(NT,(u+e.yx)/38.,max(0.,lod-1.3)).g-c);
  s=s*a+n*(.30+.35*min(length(flow)*.35,1.))*min(a+length(flow)*.2,1.2);
  return normalize(vec3(-s.x,1,-s.y));
}
`;
/** Sight. Color and distance for every pixel of the scene. */
export const land = /* glsl */ `${top}${world}${hashes}${sky}${march}${clouds}${light}${surface}${waves}${rideShade}
in vec2 uv;layout(location=0)out vec4 color;layout(location=1)out float dist;
float noise1(){return fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(frame,64.),vec2(.06711056,.00583715))));}
// Near the camera, replace the smooth surface with voxels an eighth of the size.
bool mince(vec3 o,vec3 d,inout float t,out vec3 n,out float blade,float px){
  const float s=.125;blade=0.;
  vec3 inv=1./d,up=step(0.,d);float a=max(t-min(2.4/max(abs(d.y),.14),11.),.2),x=a,end=t+3.;n=vec3(0,1,0);
  vec4 m=textureLod(M,((o+d*t).xz+.5)/N,0.),ex=textureLod(E,((o+d*t).xz+.5)/N,0.);
  float tall=smoothstep(.1,.36,m.a)*(1.-smoothstep(.02,.2,ex.r))*1.5*(1.-smoothstep(.12,.3,px*8.));
  for(int i=0;i<120&&x<end;i++){
    vec3 p=o+d*(x+1e-3),c=floor(p/s),q=(c+.5)*s;
    float g=ground(q.xz);
    float up1=g+tall+.1;
    vec3 e=((c+up)*s-o)*inv;
    if(p.y>up1+.6){
      // Cross open air quickly. A level or climbing ray can meet a slope, so it goes by its clearance.
      x=d.y<-.2?max(x+.01,min((up1+.5-o.y)*inv.y,x+.8)):x+min((p.y-up1)*.4,.8);continue;
    }
    float rel=q.y-g;
    float bump=(textureLod(NT,q.xz/9.,0.).g-.5)*.34;
    if(rel<bump){t=x;return true;}
    if(tall>.06&&rel<tall){
      // Blades lean with the wind, more toward the tip.
      float sway=(sin(time*2.1+q.x*.21+q.z*.17)+.5*sin(time*4.7+q.x*.6))*.05*(1.+length(wind)*.07);
      vec2 w=floor((q.xz-normalize(wind+1e-3)*sway*rel*rel*2.)/s);
      float b=h2(w),hgt=tall*(.35+.75*h2(w+9.))*(.55+.75*textureLod(NT,q.xz/21.,0.).r);
      if(b>.50&&rel<hgt){t=x;blade=clamp(rel/tall,.04,1.);vec3 f=p-q,z=abs(f);n=z.x>z.y&&z.x>z.z?vec3(sign(f.x),0,0):z.y>z.z?vec3(0,sign(f.y),0):vec3(0,0,sign(f.z));return true;}
    }
    float was=x;x=min(min(e.x,e.y),e.z);x=max(x,was+1e-4);
    n=x==e.x?vec3(-sign(d.x),0,0):x==e.y?vec3(0,-sign(d.y),0):vec3(0,0,-sign(d.z));
  }
  return false;
}
vec3 shadeHit(Hit h,vec3 o,vec3 d,float px0,float rnd,bool main){
  float px=px0*h.t;vec3 p=o+d*h.t;
  vec3 n=h.n,ms=h.n;float mk=0.;Skin s;float blade=0.;
  bool foliage=h.k==VOX&&leaf(h.m);
  if(h.k==VOX){s=voxel(h.m,foliage?h.leafCenter:p,n,px);}
  else{
    bool flatside=dot(h.n,h.n)>.5;
    vec3 sm=slope(p.xz);
    if(flatside&&abs(p.y-ground(p.xz))<.6)flatside=false;
    n=flatside?h.n:sm;
    float close=1.-smoothstep(.10,.34,px*2.);
    if(main&&close>0.&&!flatside&&texelFetch(M,cl(ivec2(floor(p.xz))),0).g<.061){vec3 bn;float t=h.t;if(mince(o,d,t,bn,blade,px)){h.t=t;p=o+d*t;ms=bn;mk=close*(blade>0.?.35:.55);}}
    s=soil(p,n,px);
    if(mk>0.){n=normalize(mix(n,ms,mk));s.n=normalize(mix(s.n,ms,mk));s.c*=.9+.2*h3(floor(p*8.-ms*.05));}
    if(blade>0.){s.n=normalize(n+vec3(0,.6,0));s.c*=mix(.42,1.22,blade)*(.8+.4*h2(floor(p.xz*8.)));s.c=mix(s.c,s.c*vec3(1.25,1.02,.8),step(.86,h2(floor(p.xz*8.)+5.)));s.through=.5;}
    if(flatside){s.c=mix(s.c,vec3(.23,.20,.17)*(.7+.6*textureLod(NT,vec2(p.x+p.z,p.y*2.)/23.,0.).g),.8);s.n=n;}
  }
  vec3 q=p+n*(.06+h.t*.0007)+S*.03;if(h.k==LAND&&mk>0.)q.y=max(q.y,ground(q.xz)+.05);if(h.k==LAND)q.y+=blade>0.?.1:.04;
  // Sunlight already attenuates along its path through the leaves. A
  // random opaque probe inside the same tuft would blink between sky and
  // deep shade. Use the measured crown exposure above for local shading.
  if(foliage)q=p+S*.03;
  float sh=shade(q,n,main?900.:260.,main?110:40);
  float open=openness(p+(foliage?s.n:n)*1.2);
  if(main&&!foliage&&px<.8&&rnd>=0.){
    // One short ray toward a random part of the sky finds the small dark places.
    float a=h2(gl_FragCoord.xy+frame*7.13)*6.2832,u=rnd;vec3 r=normalize(n*1.02+vec3(cos(a)*sqrt(1.-u*u),u*2.-1.,sin(a)*sqrt(1.-u*u)));
    Hit k=march(q,r,0.,9.,22,false,0.,false);open*=k.k==AIR?1.12:.42;
  }
  return lit(s,p,n,d,sh,open,cover(p));
}
void main(){
  vec2 f=(gl_FragCoord.xy+jit)/size*2.-1.;
  vec3 d=normalize(CD+CR*f.x*tan2.x+CU*f.y*tan2.y),o=O;
  float px0=2.*tan2.y/size.y,rnd=noise1();
  Hit h=march(o,d,0.,9000.,300,true,px0,false);
  float seaT=d.y<0.?(SEA-o.y)/d.y:1e9;
  // From outside, the open sea comes before the edge of the world beneath it.
  vec2 so=o.xz+d.xz*seaT;bool past=any(lessThan(so,vec2(0)))||any(greaterThan(so,vec2(N)));
  bool off=d.y<0.&&seaT<60000.&&(h.k==AIR||past&&seaT<h.t);if(off)h.k=AIR;vec3 c;float t=h.t;
  if(h.k==AIR&&!off){
    c=sky(vec3(d.x,max(d.y,.004),d.z),0.);
    float night=1.-smoothstep(0.,.16,day);
    if(night>0.&&d.y>0.){
      vec3 q=floor(d*620.);float s=h3(q);c+=night*step(.9984,s)*h3(q+7.)*.5*smoothstep(0.,.2,d.y)*(.75+.25*sin(time*3.+s*900.));
      float m=dot(d,normalize(vec3(-S.x,max(.25,-S.y),-S.z)));c+=night*smoothstep(.99955,.9997,m)*vec3(.9,.92,.85)*1.6+night*pow(max(m,0.),900.)*.12;
    }
    float s=dot(d,S);c+=sunc*(smoothstep(.99975,.99988,s)*28.+pow(max(s,0.),700.)*.5)*step(-.02,S.y);
    t=1e5;
  }else if(h.k==WATER||off){
    if(off)t=seaT;
    vec3 p=o+d*t;float px=px0*t;
    vec4 g,w;corners(p.xz,g,w);vec2 fr=fract(p.xz);
    float bed=off?20.:bil(g,fr),deep=max(0.,p.y-bed);
    // A shallow sheet over paving still shows the street. Ease into open
    // water as it floods, without extending mirror reflections onto dry
    // corners where the shoreline calculation extrapolated a pool level.
    float flood=1.;
    float shore=off?1.:1.-smoothstep(10.,90.,min(min(p.x,p.z),min(N-p.x,N-p.z)));
    if(!off&&deep>0.&&deep<2.&&roadCover(p.xz)>=16){
      // The fade into deep ocean at the edge of the map would otherwise
      // hide even a thinly covered street in a port near the boundary.
      float ocean=smoothstep(.45,2.,deep);
      flood=max(ocean,smoothstep(.16,.45,min(deep,bil(w,fr))));
      shore*=ocean;
    }
    ivec4 cell=off?ivec4(0):texelFetch(G,cl(ivec2(floor(p.xz))),0);
    vec2 flow=clamp(vec2(cell.ba)/900.,-2.5,2.5);
    vec3 n=ripple(p.xz,flow,px,deep);
    // Waves and rapids from the simulation tilt the surface.
    if(!off){vec4 lv=levels(g,w);vec2 sl=vec2(mix(lv.y-lv.x,lv.w-lv.z,fr.y),mix(lv.z-lv.x,lv.w-lv.y,fr.x));n=normalize(n-vec3(sl.x,0,sl.y)*.85);}
    n=normalize(mix(vec3(0,1,0),n,flood/(1.+px*.5)));
    vec3 v=-d;float fres=.02+.98*pow(1.-max(dot(n,v),0.),5.);fres=mix(fres,.55*fres+.12*step(.4,fres),clamp(px*.08,0.,.5));
    fres*=flood*flood;
    vec3 r=reflect(d,normalize(n*vec3(.34,1,.34)));if(r.y<.004)r.y=.004-r.y*.2;r=normalize(r);
    vec3 up=sky(r,1.5+min(px,2.));
    if(!off&&fres>.03){Hit q=march(p+vec3(0,.06,0),r,.1,700.,56,false,0.,false);if(q.k!=AIR){vec3 k=p+r*q.t;Skin s;if(q.k==VOX)s=voxel(q.m,k,q.n,2.);else s=soil(k,slope(k.xz),px0*(t+q.t));up=haze(lit(s,k,s.n,r,.75,openness(k+s.n),1.),r,q.t,k.y);}}
    float cl=cover(p),sh=off?1.:shade(p+vec3(0,.1,0),n,700.,60);
    // Look down through the water. It takes red light first.
    vec3 under=vec3(0);float path=40.;
    vec3 rf=mix(d,refract(d,n,.752),flood);
    vec3 scatter=mix(vec3(.010,.060,.072),vec3(.016,.105,.098),exp(-mix(deep,40.,shore)*.10))*(sunc*cl*(.25+.75*sh)*max(S.y,0.)*.34+sky(vec3(0,1,0),5.)*.55+moonc*.04);
    if(!off&&deep<46.){
      // The ground under water is smooth, so two guesses land close to it.
      float fall=max(-rf.y,.25);path=deep/fall;
      for(int i=0;i<2;i++)path=mix(path,max(.02,p.y-ground(p.xz+rf.xz*path))/fall,.7);
      if(path<50.){
        vec3 k=p+rf*path;vec3 bn=slope(k.xz);Skin s=soil(k,bn,px);s.wet=0.;
        float down=max(0.,p.y-k.y)*flood;
        // Ripples focus sunlight into moving lines on the bed.
        float a=textureLod(NT,k.xz/17.+time*.013,0.).b,b=textureLod(NT,k.xz/13.-time*.017+.4,0.).b;
        float caus=1.+flood*(2.2*pow(1.-abs(a-b),14.)*exp(-down*.16)*smoothstep(.1,1.,down)*clamp(1.3-px,0.,1.)-.25);
        float dim=1.-.1*flood;
        under=s.c*(sunc*cl*sh*max(dot(s.n,S),0.)*caus*exp(-vec3(.30,.07,.05)*down)+ambient(s.n,openness(p))*dim+glow(k,bn))*dim;
        path*=flood;
      }
    }
    path=mix(path,60.,shore);vec3 ab=exp(-vec3(.24,.062,.048)*path);
    c=mix(scatter,under,ab*exp(-path*.018));
    c=mix(c,up,fres);
    // The sun on the ripples.
    vec3 hv=normalize(S+v);float ro=mix(.45,mix(.055,.22,clamp(px*.22,0.,1.)),flood),a2=ro*ro*ro*ro,nh=max(dot(n,hv),0.),q=nh*nh*(a2-1.)+1.;
    c+=sunc*sh*cl*min(a2/(3.1416*q*q)*.25*(.02+.98*pow(1.-max(dot(hv,v),0.),5.))/max(.12,dot(n,v)),14.)*step(0.,S.y)*flood;
    // Foam rides the current, and the sea leaves a line of it along the shore.
    if(!off){
      float fo=textureLod(E,(p.xz+.5)/N,0.).g;
      float lace=textureLod(NT,(p.xz-flow*fract(time*.3)*2.)/21.,max(0.,log2(px*12.))).b,thin=textureLod(NT,(p.xz+time*.4)/8.,max(0.,log2(px*32.))).g;
      float surge=.5+.5*sin(time*.9+textureLod(NT,p.xz/180.,0.).r*14.-deep*1.6);
      float edge=p.y<SEA+2.5?(1.-smoothstep(.05,1.5+surge*1.1,deep))*(.35+.65*surge):(1.-smoothstep(.02,.35,deep))*.25;
      float foam=smoothstep(.42,.80,max(fo*1.25,edge)+(lace-.5)*.55+(thin-.5)*.3)*clamp(max(fo*2.2,edge*1.3),0.,1.);
      c=mix(c,vec3(.86,.90,.91)*(sunc*cl*(.3+.7*sh)*max(S.y,.05)*.85+ambient(vec3(0,1,0),1.)),foam*.88*flood);
      c+=glow(p,vec3(0))*.06;
      // Drops make rings.
      if(wetness>.05&&px<.5){vec2 z=p.xz*1.2,i=floor(z);float u=fract(time*1.6+h2(i)*7.),rr=length(fract(z)-.5);c+=((1.-smoothstep(0.,.08,abs(rr-u*.45)))*(1.-u))*wetness*.12*sky(vec3(0,1,0),4.)*flood;}
    }
    c=haze(c,d,t,p.y);
  }else{
    c=shadeHit(h,o,d,px0,rnd,true);t=h.t;
    c=haze(c,d,t,(o+d*t).y);
  }
  if(t<9000.)c=rideShade(o+d*t,c);
  if(aim.w>0.&&t<9000.){vec3 p=o+d*t;float e=abs(length(p.xz-aim.xz)-aim.w),w=max(.18,px0*t*1.6);c=mix(c,vec3(1.3,1.15,.7),(1.-smoothstep(w*.4,w,e))*.8*(1.-smoothstep(aim.w+6.,aim.w*2.+14.,abs(p.y-aim.y))));}
  color=vec4(min(c,vec3(60.)),1);dist=t;
  // Match the depth that the animals and sparks are drawn with.
  float z=clamp(t*dot(d,CD),.6,11999.);gl_FragDepth=(12000./(11999.5))*(1.-.5/z);
}`;

/** Clouds, smoke and rain shafts at a lower resolution, as light and how much is let through. */
export const mist = /* glsl */ `${top}${world}uniform sampler2D D,MS;uniform float murk,keep,marine;uniform vec3 eyeDelta,PR,PU,PD;uniform vec2 ptan;${hashes}${sky}${clouds}
in vec2 uv;out vec4 color;
void main(){
  vec2 f=uv*2.-1.;vec3 d=normalize(CD+CR*f.x*tan2.x+CU*f.y*tan2.y);
  float end=texture(D,uv).r;
  vec3 c=vec3(0);float through=1.,jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(frame,64.),vec2(.06711056,.00583715))));
  float mu=dot(d,S),hg=mix((1.-.3844)/pow(1.3844-1.24*mu,1.5)*.25,(1.-.09)/pow(1.09+.6*mu,1.5)*.25,.45);
  vec3 amb=sky(vec3(0,1,0),5.)*.9+moonc*.08,low=sky(normalize(vec3(d.x,.1,d.z)),5.),inv=1./(d+vec3(equal(d,vec3(0)))*1e-6);
  // Smoke and rain near the ground, then the clouds, or the other way round from above.
  for(int half0=0;half0<2;half0++){
    bool high=(half0==1)==(O.y<262.);
    if(!high&&murk<.5)continue;
    float rim=high?.5:0.;
    vec3 a=(vec3(-N*rim,high?266.:2.,-N*rim)-O)*inv,b=(vec3(N*(1.+rim),high?443.:262.,N*(1.+rim))-O)*inv,l=min(a,b),h=max(a,b);
    float t0=max(max(l.x,l.y),max(l.z,0.)),t1=min(min(h.x,h.y),min(h.z,end));
    if(t1<=t0||through<.02)continue;
    float n=high?30.:26.,dt=min(t1-t0,high?2600.:2000.)/n;
    for(float i=0.;i<n;i++){
      float t=t0+(i+jitter)*dt;vec3 p=O+d*t;float k=0.,sm=0.,ra=0.,e=0.,sh=0.;
      if(high){k=e=puff(p,0.)*.075;if(k<1e-4)continue;for(int j=0;j<4;j++)sh+=puff(p+S*(4.+float(j*j)*9.),1.)*(6.+float(j)*6.);}
      else{
        vec4 s=textureLod(A,vec3(p.x/N,p.y/256.,p.z/N),0.);
        sm=max(0.,s.g*1.5-.10-.5*textureLod(C3,(p-vec3(blown.x,1.5*time,blown.y)*.7)/44.,0.).r)*.05*(1.-smoothstep(195.,250.,p.y));
        vec2 rim2=min(p.xz,N-p.xz);ra=s.b*smoothstep(0.,160.,min(rim2.x,rim2.y))*.0013*(.35+.65*textureLod(NT,vec2(p.x+p.z,p.y*.12)/170.-vec2(0,-time*.02),0.).r);
        k=sm+ra;
        // The marine inversion traps fog below the tower crowns.
        if(marine>0. && p.y<185.){
          float bank=textureLod(C3,(p-vec3(blown.x,0.,blown.y))/210.,0.).r;
          k+=marine*(.003+.007*bank)*(1.-smoothstep(94.,185.,p.y+24.*bank));
        }
        if(k<1e-4)continue;
      }
      vec3 li=sunc*((high?1.:cover(p))*exp(-sh*.075)*hg*3.1+.10*exp(-sh*.018))*(1.-.55*exp(-e*26.))*step(0.,S.y)+mix(low,amb,high?smoothstep(270.,420.,p.y)*.6+.4:.5)*.62+flash*vec3(.8,.85,1.2)*1.6;
      vec3 al=high?vec3(1):mix(vec3(.6,.66,.72),vec3(.16,.14,.13),clamp(sm/k,0.,1.));
      float tr=exp(-k*dt);
      // Distant cloud fades into the sky behind it.
      vec3 q=mix(li*al,sky(normalize(vec3(d.x,max(d.y,.004),d.z)),1.),1.-exp(-t/4200.));
      c+=through*(1.-tr)*q;through*=tr;
      if(through<.02)break;
    }
  }
  color=vec4(c,through);
  // Join with the last picture of the same part of the sky.
  vec3 z=eyeDelta+d*min(end,1400.);float w=dot(z,PD);vec2 old=vec2(dot(z,PR)/ptan.x,dot(z,PU)/ptan.y)/w*.5+.5;
  if(w>0.&&all(greaterThan(old,vec2(0)))&&all(lessThan(old,vec2(1))))color=mix(color,textureLod(MS,old,0.),keep*(1.-smoothstep(0.,.03,length(old-uv))*.5));
}`;

/** Where clouds stand between the sun and the sea, for the island and the water around it. */
export const shadows = /* glsl */ `${top}${world}${clouds}
in vec2 uv;out vec4 color;
void main(){vec2 q=(uv*2.-.5)*N;float s=0.;for(int i=0;i<7;i++){float y=282.+float(i)*22.;s+=puff(vec3(q.x,y,q.y)+S*vec3(1,0,1)*((y-SEA)/max(S.y,.12)),1.);}color=vec4(.12+.88*exp(-s*.62));}`;

/** The sky in every direction, from sunlight scattered by a round atmosphere. */
export const air = /* glsl */ `${top}uniform vec3 S;uniform float storm;in vec2 uv;out vec4 color;
const float RE=6360.,RA=6420.;const vec3 BR=vec3(5.8e-3,13.5e-3,33.1e-3);const float BM=4.4e-3;const vec3 OZ=vec3(.65e-3,1.88e-3,.085e-3);
float ball(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;return h<0.?-1.:-b+sqrt(h);}
vec3 thick(vec3 o,vec3 d){float l=ball(o,d,RA);vec3 s=vec3(0);for(int i=0;i<8;i++){vec3 p=o+d*l*(float(i)+.5)/8.;float h=length(p)-RE;s+=(BR*exp(-h/8.)+BM*1.1*exp(-h/1.2)+OZ*max(0.,1.-abs(h-25.)/15.))*l/8.;}return s;}
void main(){
  float az=(uv.x-.5)*6.2831853,e=uv.y*2.-1.;float y=sign(e)*e*e;y=abs(y)+.0015;
  vec3 d=vec3(cos(az)*sqrt(max(0.,1.-y*y)),y,sin(az)*sqrt(max(0.,1.-y*y))),o=vec3(0,RE+.25,0);
  float l=ball(o,d,RA),mu=dot(d,S),g=.78;vec3 c=vec3(0),th=vec3(0);
  float pr=.0597*(1.+mu*mu),pm=.1194*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  for(int i=0;i<18;i++){
    float a=float(i)/18.,b=float(i+1)/18.;a*=a;b*=b;float dt=(b-a)*l;vec3 p=o+d*l*(a+b)*.5;float h=max(0.,length(p)-RE);
    vec3 r=BR*exp(-h/8.);float m=BM*exp(-h/1.2);th+=(r+m*1.1+OZ*max(0.,1.-abs(h-25.)/15.))*dt;
    vec3 up=normalize(p);float lit=smoothstep(-.10,.02,dot(up,S)+sqrt(max(0.,1.-RE*RE/dot(p,p))));
    vec3 t=exp(-th-thick(p,S)*1.)*lit;
    c+=(r*pr+m*pm)*t*dt+r*.042*exp(-th*.4)*smoothstep(-.18,.35,S.y)*dt;
  }
  c*=20.;
  c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.72,.78,.86)*.62,storm*.75);
  c+=vec3(.0035,.0060,.0130)*(1.-.5*y);
  color=vec4(c,1);
}`;

/** Repeating noise: soft, rough and cell-like patterns, and one random value. */
export const noise2 = /* glsl */ `${top}${hashes}in vec2 uv;out vec4 color;
float g(vec2 p,float w,float s){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  #define K(a) h2(mod(i+a,w)+s)
  return mix(mix(K(vec2(0)),K(vec2(1,0)),f.x),mix(K(vec2(0,1)),K(vec2(1)),f.x),f.y);}
float fb(vec2 p,float w,int n,float s){float a=.5,r=0.,t=0.;for(int i=0;i<n;i++){r+=a*g(p*w,w,s+float(i)*17.);t+=a;a*=.5;w*=2.;}return r/t;}
void main(){
  float a=fb(uv,4.,6,1.),b=fb(uv,16.,5,50.),c=0.;
  a=clamp((a-.5)*1.7+.5,0.,1.);b=clamp((b-.5)*1.7+.5,0.,1.);
  for(int k=0;k<2;k++){float w=k==0?9.:21.,m=9.,m2=9.;vec2 p=uv*w,i=floor(p);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 q=i+vec2(x,y),o=vec2(h2(mod(q,w)+3.),h2(mod(q,w)+71.));float d=length(q+o-p);if(d<m){m2=m;m=d;}else m2=min(m2,d);}c+=(1.-smoothstep(0.,.42,m2-m))*(k==0?.65:.35);}
  color=vec4(a,b,c,h2(gl_FragCoord.xy));
}`;
export const noise3 = /* glsl */ `${top}${hashes}uniform float z;in vec2 uv;out vec4 color;
float cell(vec3 p,float w){p*=w;vec3 i=floor(p);float m=9.;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){vec3 q=i+vec3(a,b,c),k=mod(q,w);vec3 o=vec3(h3(k+1.),h3(k+31.),h3(k+57.));m=min(m,dot(q+o-p,q+o-p));}return sqrt(m);}
float soft(vec3 p,float w){p*=w;vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  #define J(a) h3(mod(i+a,w)+9.)
  return mix(mix(mix(J(vec3(0)),J(vec3(1,0,0)),f.x),mix(J(vec3(0,1,0)),J(vec3(1,1,0)),f.x),f.y),mix(mix(J(vec3(0,0,1)),J(vec3(1,0,1)),f.x),mix(J(vec3(0,1,1)),J(vec3(1)),f.x),f.y),f.z);}
void main(){vec3 p=vec3(uv,z);
  float a=cell(p,4.)*.60+cell(p,9.)*.28+cell(p,19.)*.12,s=soft(p,5.)*.6+soft(p,11.)*.4;
  color=vec4(clamp(a*.72+s*.42-.02,0.,1.),clamp(cell(p,7.)*.6+cell(p,15.)*.4,0.,1.),0,1);}`;

/**
 * Join this picture with the ones before it. Each frame looks from a slightly different
 * place inside the pixel, so edges and fine detail settle instead of shimmering.
 */
export const settle = /* glsl */ `${top}uniform sampler2D F,D,H,MS;uniform vec2 size,full,jit,tan2,ptan;uniform vec3 CR,CU,CD,eyeDelta,PR,PU,PD;uniform float keep;in vec2 uv;out vec4 color;
vec3 ty(vec3 c){c=c/(1.+max(c.r,max(c.g,c.b)));return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0,-.5)),dot(c,vec3(-.25,.5,-.25)));}
vec3 fy(vec3 c){float t=c.x-c.z;vec3 r=vec3(t+c.y,c.x+c.z,t-c.y);r=max(r,0.);return r/max(1e-3,1.-max(r.r,max(r.g,r.b)));}
vec3 hist(vec2 p){
  vec2 s=p*full,c=floor(s-.5)+.5,f=s-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2;
  vec2 a=(c-1.)/full,b=(c+w2/w12)/full,e=(c+2.)/full;
  vec4 r=vec4(texture(H,vec2(b.x,a.y)).rgb,1)*w12.x*w0.y+vec4(texture(H,vec2(a.x,b.y)).rgb,1)*w0.x*w12.y+vec4(texture(H,b).rgb,1)*w12.x*w12.y+vec4(texture(H,vec2(e.x,b.y)).rgb,1)*w3.x*w12.y+vec4(texture(H,vec2(b.x,e.y)).rgb,1)*w12.x*w3.y;
  return max(r.rgb/r.a,0.);
}
void main(){
  vec2 q=uv*size-jit;ivec2 c=ivec2(floor(q));
  vec4 mi=textureLod(MS,uv,0.);
  vec3 sum=vec3(0),m1=vec3(0),m2=vec3(0);float ws=0.,best=1e9,wb=0.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
    ivec2 k=clamp(c+ivec2(x,y),ivec2(0),ivec2(size)-1);
    vec3 s=ty(min(texelFetch(F,k,0).rgb*mi.a+mi.rgb,vec3(60.)));
    vec2 o=vec2(c+ivec2(x,y))+.5-q;float w=exp(-dot(o,o)*2.4);
    sum+=s*w;ws+=w;wb=max(wb,w);m1+=s;m2+=s*s;best=min(best,texelFetch(D,k,0).r);
  }
  vec3 now=sum/ws;m1/=9.;vec3 sd=sqrt(max(m2/9.-m1*m1,0.));
  vec2 f=uv*2.-1.;vec3 d=normalize(CD+CR*f.x*tan2.x+CU*f.y*tan2.y),p=eyeDelta+d*best;
  float z=dot(p,PD);vec2 old=vec2(dot(p,PR)/ptan.x,dot(p,PU)/ptan.y)/z*.5+.5;
  float a=1.-keep;
  if(z<=0.||any(lessThan(old,vec2(0)))||any(greaterThan(old,vec2(1)))||keep<=0.){color=vec4(fy(now),1);return;}
  vec3 was=ty(hist(old));
  float move=length((old-uv)*full);
  vec3 lo=m1-sd*1.35,hi=m1+sd*1.35;
  vec3 cen=(lo+hi)*.5,ext=(hi-lo)*.5+1e-4,v=was-cen,k=abs(v/ext);float over=max(k.x,max(k.y,k.z));
  if(over>1.)was=cen+v/over;
  // Trust a sample less when it fell far from the middle of this pixel.
  float scale=full.x/size.x;
  a=mix(a,min(a*2.5,.35),smoothstep(0.,12.,move))*mix(1.,clamp(wb*1.15,.25,1.),smoothstep(1.05,1.5,scale));
  color=vec4(fy(mix(was,now,a)),1);
}`;
export const shrink = /* glsl */ `${top}uniform sampler2D F;uniform vec2 px;uniform float first;in vec2 uv;out vec4 color;
vec3 s(vec2 o){vec3 c=texture(F,uv+o*px).rgb;return first>0.?c/(1.+max(c.r,max(c.g,c.b))*.12):c;}
void main(){vec3 c=s(vec2(0))*.25+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125+(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625;
  if(first>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.9,2.6,l);}color=vec4(c,1);}`;
export const grow = /* glsl */ `${top}uniform sampler2D F;uniform vec2 px;uniform float mixin;in vec2 uv;out vec4 color;
void main(){vec3 c=vec3(0);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)c+=texture(F,uv+vec2(x,y)*px).rgb*float((2-abs(x))*(2-abs(y)))/16.;color=vec4(c*mixin,1);}`;
/** Exposure, bloom, film response and a light sharpen. */
export const finish = /* glsl */ `${top}uniform sampler2D F,BL;uniform vec2 full;uniform float gain,sharp,frame;in vec2 uv;out vec4 color;
vec3 film(vec3 c){
  const mat3 a=mat3(.842479,.0423282,.0423756,.0784336,.878469,.0784336,.0792237,.0791661,.879143),b=mat3(1.19688,-.0528969,-.0529716,-.0980209,1.15190,-.0980435,-.0990297,-.0989612,1.15107);
  c=a*c;c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.);
  vec3 x=c*c,y=x*x;c=15.5*y*x-40.14*y*c+31.96*y-6.868*x*c+.4298*x+.1191*c-.00232;
  float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(1.30));l=dot(c,vec3(.2126,.7152,.0722));c=l+(c-l)*1.34;
  return clamp(b*c,0.,1.);
}
void main(){
  vec2 p=1./full;vec3 c=texture(F,uv).rgb;
  vec3 n=texture(F,uv+vec2(0,p.y)).rgb,s=texture(F,uv-vec2(0,p.y)).rgb,e=texture(F,uv+vec2(p.x,0)).rgb,w=texture(F,uv-vec2(p.x,0)).rgb;
  vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w)));
  c=clamp(c+(c*4.-n-s-e-w)*sharp,lo*.96,hi*1.04);
  c+=texture(BL,uv).rgb*.16;
  vec2 q=uv-.5;c*=1.-dot(q,q)*.38;
  c=film(c*gain);
  // A little grain hides the steps between colors.
  float g=fract(52.9829189*fract(dot(gl_FragCoord.xy+3.1*mod(frame,32.),vec2(.06711056,.00583715))));
  color=vec4(c+(g-.5)/255.,1);
}`;

const lens = /* glsl */ `
uniform vec3 O,CR,CU,CD;uniform vec2 tan2,jit,size;
vec4 see(vec3 p){vec3 e=p-O;float z=dot(e,CD);return vec4(dot(e,CR)/tan2.x-jit.x*2./size.x*z,dot(e,CU)/tan2.y-jit.y*2./size.y*z,(12000.5/11999.5)*z-12000./11999.5,z);}
`;
/** Smoke, sparks, stones and drops, each as one soft square that faces the camera. */
export const bitVertex = /* glsl */ `#version 300 es
precision highp float;precision highp int;layout(location=0)in ivec3 p;layout(location=1)in ivec3 v;layout(location=2)in ivec2 m;
${lens}uniform float ahead;out vec2 q;flat out int kind;out float age;out vec3 at;flat out float seed;
void main(){
  vec3 w=(vec3(p)+vec3(v)*ahead)/256.;kind=m.x;age=m.x==7?float(m.y&65535)/260.:float(m.y)/150.;seed=fract(float(p.x^p.z)*.013);
  q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  float s=kind==7?float(m.y>>16)/256.*(1.6+7.*sqrt(age)):kind==5?.22*(1.2-age):kind==6?.9:kind==8?.35:.45;
  float z=max(1.,dot(w-O,CD));if(kind!=7)s=max(s,z*tan2.y/size.y*1.3);
  at=w;gl_Position=see(w+(CR*q.x+CU*q.y)*s);
}`;
export const bitColor = /* glsl */ `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
in vec2 q;flat in int kind;in float age;in vec3 at;flat in float seed;uniform sampler2D SK,NT;uniform vec3 sunc,S;out vec4 c;
void main(){
  float r=dot(q,q);if(r>1.)discard;
  vec3 am=textureLod(SK,vec2(.5,1.),5.).rgb;
  if(kind==7){float n=texture(NT,q*.11+seed).r;float a=(1.-r)*(1.-age)*smoothstep(0.,.06,age)*.42*smoothstep(.2,.7,n+.35*(1.-r));vec3 l=mix(vec3(.10,.09,.085),vec3(.32,.31,.30),age);c=vec4(l*(sunc*.35*max(S.y,0.)+am)+vec3(2.2,.5,.05)*exp(-age*26.),a);c.rgb*=a;return;}
  if(kind==5){c=vec4(mix(vec3(9.,3.4,.6),vec3(3.,.35,.03),age),0.);c.rgb*=(1.-r);return;}
  if(kind==6){c=vec4(vec3(8.,1.6,.12)*(1.1-r),1);return;}
  vec3 a=kind==2?vec3(.68,.55,.36):kind==1?vec3(.2,.14,.09):kind==3?vec3(.28,.26,.24):kind==8?vec3(.12,.16,.04):vec3(.7,.8,.85);
  c=vec4(a*(sunc*.6*max(S.y,0.)+am),1);
}`;
/** Rain around the camera. The simulation says where it rains and the wind bends it. */
export const rainVertex = /* glsl */ `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;
${lens}uniform sampler3D A;uniform float time,N;uniform vec2 wind,blown;out float a;
float h(float n){return fract(sin(n)*43758.5453);}
void main(){
  int i=gl_VertexID>>1;float k=float(i);vec3 s=vec3(h(k*1.7),h(k*3.1+1.),h(k*5.3+2.));const float W=72.;
  vec3 v=vec3(wind.x*.9,-92.,wind.y*.9);
  vec3 p=s*W+vec3(blown.x*.9,-92.*time,blown.y*.9);p=O+CD*30.+mod(p-(O+CD*30.),W)-W*.5;
  float r=texture(A,vec3(p.x/N,.3,p.z/N)).b*smoothstep(.05,.3,texture(A,vec3(O.x/N,.3,O.z/N)).b);
  a=smoothstep(0.,.35,r-s.x*.22)*(1.-smoothstep(24.,38.,length(p-O)))*.16;
  if((gl_VertexID&1)==1)p-=v*.016;
  gl_Position=a>.002?see(p):vec4(3,3,3,1);
}`;
export const rainColor = /* glsl */ `#version 300 es
precision highp float;precision highp sampler2D;in float a;uniform sampler2D SK;out vec4 c;void main(){c=vec4((textureLod(SK,vec2(.5,1.),5.).rgb*2.2+.02)*a,a);}`;
export const boltVertex = /* glsl */ `#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec3 q;layout(location=2)in float w;
${lens}out float e;
void main(){float s=float(gl_VertexID&1)*2.-1.;vec3 a=(gl_VertexID>>1)==0?p:q,d=normalize(cross(q-p,a-O));float z=max(1.,dot(a-O,CD));e=s;gl_Position=see(a+d*s*max(w,z*tan2.y/size.y*2.2*w));}`;
export const boltColor = /* glsl */ `#version 300 es
precision highp float;in float e;uniform float flash;out vec4 c;void main(){float a=1.-abs(e);c=vec4(vec3(13.,14.,22.)*a*a*flash,0.);}`;
/** The same instanced draw handles rounded animals and rigid vehicle parts. */
export const animalVertex = /* glsl */ `#version 300 es
precision highp float;precision highp int;layout(location=0)in vec4 at;layout(location=1)in vec4 box;layout(location=2)in vec4 hue;
${lens}out vec3 local;flat out vec4 tint;flat out vec3 half3;flat out vec2 turn;out vec3 place;flat out vec3 mid;
flat out vec3 panel;
void main(){
  int f=gl_VertexID/6,c=int[6](0,1,2,2,1,3)[gl_VertexID%6],a=f>>1;float s=(f&1)==0?1.:-1.;
  vec2 q=vec2(c&1,c>>1)*2.-1.;vec3 v=a==0?vec3(s,q):a==1?vec3(q.x,s,q.y):vec3(q,s);
  half3=box.xyz*.5;float co=cos(at.w),si=sin(at.w),p=box.w,cp=cos(p),sp=sin(p);
  v*=half3;local=v;panel=vec3(0.);
  if(hue.a>2.){
    // The spare channel carries eight times the material number plus roll.
    float roll=hue.a-8.*round(hue.a/8.);
    mat2 bank=mat2(cos(roll),sin(roll),-sin(roll),cos(roll));
    v.yz=bank*v.yz;
    panel[a]=s;
    panel.yz=bank*panel.yz;
    panel.xy=mat2(cp,sp,-sp,cp)*panel.xy;
    panel.xz=mat2(co,si,-si,co)*panel.xz;
  }
  vec3 u=vec3(v.x*cp-v.y*sp,v.x*sp+v.y*cp,v.z);
  mid=at.xyz;place=at.xyz+vec3(u.x*co-u.z*si,u.y,u.x*si+u.z*co);turn=vec2(at.w,p);tint=hue;
  gl_Position=see(place);
}`;
export const animalColor = /* glsl */ `${top}${world}${hashes}${sky}${march}${clouds}${light}
flat in vec3 panel;
in vec3 local;flat in vec4 tint;flat in vec3 half3;flat in vec2 turn;in vec3 place;flat in vec3 mid;layout(location=0)out vec4 color;layout(location=1)out float dist;
vec3 back(vec3 v){float c=cos(turn.x),s=sin(turn.x);v=vec3(v.x*c+v.z*s,v.y,-v.x*s+v.z*c);c=cos(turn.y);s=sin(turn.y);return vec3(v.x*c+v.y*s,-v.x*s+v.y*c,v.z);}
vec3 forth(vec3 v){float c=cos(turn.y),s=sin(turn.y);v=vec3(v.x*c-v.y*s,v.x*s+v.y*c,v.z);c=cos(turn.x);s=sin(turn.x);return vec3(v.x*c-v.z*s,v.y,v.x*s+v.z*c);}
void main(){
  if(tint.a>2.){
    vec3 p=place,d=normalize(p-O),n=panel;
    if(dot(d,n)>=0.)discard;
    float t=length(p-O),z=clamp(t*dot(d,CD),.6,11999.);
    float sh=shade(p+n*.2+S*.2,n,460.,32)*cover(p),sun=max(dot(n,S),0.)*sh;
    vec3 c=tint.rgb*(ambient(n,openness(p+n*.35))+glow(p,n)+sun*sunc+flash*.4);
    int mat=int(round(tint.a/8.));
    if(mat<=2){
      vec3 r=reflect(d,n);
      float fres=pow(1.-clamp(dot(-d,n),0.,1.),5.);
      float reflection=mat==2?.24+.58*fres:.028+.15*fres;
      c=mix(c,sky(r,mat==2?1.1:3.)*.9,reflection);
      c+=sunc*sun*pow(clamp(dot(r,S),0.,1.),mat==2?180.:60.)*.28;
    }
    if(mat==3)c+=tint.rgb*2.15;
    c=mix(c,sky(normalize(vec3(d.x,max(d.y,.03),d.z)),2.5),1.-exp(-t/6800.));
    color=vec4(c,1);dist=t;gl_FragDepth=(12000./11999.5)*(1.-.5/z);
    return;
  }
  // Each part is an ellipsoid inside its box, built from small voxels when it is close.
  vec3 d=normalize(place-O),ro=back(O-mid),rd=back(d);rd+=vec3(equal(rd,vec3(0)))*1e-6;
  float px=2.*tan2.y/size.y*length(place-O);bool fine=px<.06;
  const float V=${(1 / voxel).toFixed(1)};
  vec3 hull=half3+(fine?.6/V:0.),a=ro/hull,b=rd/hull;
  float A2=dot(b,b),B2=dot(a,b),C2=dot(a,a)-1.,q=B2*B2-A2*C2;if(q<0.)discard;
  float t=max((-B2-sqrt(q))/A2,0.),far=(-B2+sqrt(q))/A2;if(far<0.)discard;
  vec3 l=ro+rd*t,n=normalize(l/(half3*half3));
  if(fine){
    vec3 inv=1./rd,up=step(0.,rd),c=floor(l*V),face=vec3(0);bool hit=false;
    for(int i=0;i<40&&t<far;i++){
      vec3 m=(c+.5)/(V*half3);if(dot(m,m)<1.){hit=true;break;}
      vec3 e=((c+up)/V-ro)*inv;t=min(min(e.x,e.y),e.z);
      face=t==e.x?vec3(1,0,0):t==e.y?vec3(0,1,0):vec3(0,0,1);c+=face*sign(rd);
    }
    if(!hit)discard;
    l=(c+.5)/V;n=normalize(l/(half3*half3));
    if(dot(face,face)>0.)n=normalize(mix(n,-face*sign(rd),.5*(1.-smoothstep(.03,.06,px))));
  }
  n=forth(n);vec3 p=O+d*t;
  float sh=shade(p+n*.3+S*.2,n,500.,50),nl=max(dot(n,S),0.);
  float fur=.82+.36*h3(floor(l*V));
  vec3 c=tint.rgb*fur*(sunc*nl*sh*cover(p)+ambient(n,openness(p+n))+glow(p,n)+flash*.4);
  float deep=t;
  if(tint.a>.5){
    // Fish are seen through the water above them.
    vec4 g,w;corners(p.xz,g,w);vec4 lv=levels(g,w);float down=max(0.,bil(lv,fract(p.xz))-p.y),path=down/max(.2,-d.y);
    if(ground(p.xz)>p.y+.3)discard;
    // The scene holds the depth of the surface, so fish lie just in front of where the ray
    // meets it. Land before the water hides them, and their own parts keep their order.
    // The gap grows with distance, where stored depths are coarser. A ray that climbs never
    // crossed the surface, so it keeps the true depth.
    if(d.y<0.){float top=t-down/max(-d.y,.02),gap=max(.3,t*.006),sunk=max(t-top,0.);deep=max(top-gap+gap*.9*sunk/(sunk+8.),.6);}
    // Sunlight fades on its way down, as it does on the sea bed.
    c*=exp(-vec3(.30,.07,.05)*down)*.22;
    c=mix(vec3(.012,.07,.075)*(sunc*max(S.y,0.)*.4+ambient(vec3(0,1,0),1.)),c,exp(-vec3(.24,.062,.048)*path*1.6));
    c=mix(c,sky(reflect(d,vec3(0,1,0)),3.),.02+.9*pow(1.-max(-d.y,0.),5.));
  }
  float k=1.-exp(-t/6800.);c=mix(c,sky(normalize(vec3(d.x,max(d.y,.03),d.z)),2.5),k);
  color=vec4(c,1);dist=t;
  // Parts overlap, so each pixel needs the depth of its own surface.
  float z=clamp(deep*dot(d,CD),.6,11999.);gl_FragDepth=(12000./(11999.5))*(1.-.5/z);
}`;
/** Entrance plates and rooftop boards share the scene depth, fog, and jitter. */
export const signVertex = /* glsl */ `#version 300 es
precision highp float;
layout(location=0)in vec4 base;layout(location=1)in vec4 board;
${lens}
out vec3 at;out vec3 letter;
void main(){
  vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);
  vec2 axis=(p.x-.5)*board.xy*board.z;
  float mast=board.w*4.8/board.z;
  at=base.xyz+vec3(axis.x,p.y*(1.+mast)*board.z/4.8,axis.y);
  letter=vec3(p.x,(1.-p.y)*(1.+mast),base.w);
  gl_Position=see(at);
}`;
export const signColor = /* glsl */ `#version 300 es
precision highp float;
uniform highp sampler2DArray boards;uniform vec3 O;uniform float day;
in vec3 at;in vec3 letter;layout(location=0)out vec4 color;layout(location=1)out float dist;
void main(){
  vec3 q=letter;if(!gl_FrontFacing)q.x=1.-q.x;
  vec3 ink=texture(boards,q).rgb;
  if(q.y>1.){
    if(abs(q.x-.5)>.035)discard;
    ink=vec3(.21,.24,.25);
  }
  color=vec4(ink*ink*(.86+day*.62),1.);
  dist=length(at-O);
}`;
