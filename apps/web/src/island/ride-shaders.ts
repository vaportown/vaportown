// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/** Soft contact darkening at the tires and waterline, plus a longer shadow
 * away from the sun. The glider's shadow spreads as it gains altitude. */
export const rideShade = /* glsl */ `
uniform vec4 rides[4];
vec3 rideShade(vec3 p,vec3 c){
  for(int i=0;i<3;i++){
    vec4 b=rides[i];
    if(b.x==0.)continue;
    vec3 v=p-b.xyz;
    float h=-v.y;
    if(h < -1. || h>120. || dot(v.xz,v.xz)>65536.)continue;
    float co=cos(b.w),si=sin(b.w);
    mat2 rot=mat2(co,-si,si,co);
    vec2 foot=rot*v.xz,span=i==0?vec2(5.,2.6):i==1?vec2(5.4,2.35):vec2(4.,1.);
    float near=1.-smoothstep(.35,1.25,length(foot/span));
    float castShade=0.;
    if(S.y>.05){
      float softness=.54+.067*max(0.,h);
      vec2 d=abs(foot+rot*S.xz*(h+.72)/S.y);
      float edge=max(d.x-span.x*.89,d.y-span.y*.88);
      if(i==2)edge=min(edge,max(d.x-1.45,d.y-8.));
      castShade=(1.-smoothstep(-.32,softness,edge))*smoothstep(.05,.25,S.y)*exp(-.021*max(0.,h));
    }
    c*=1.-max(.61*near*(1.-smoothstep(2.,6.,h)),.56*castShade)*smoothstep(-1.,0.,h);
    // Headlamp cones on the verge and a short, transient tire scuff on sand.
    if(i==0&&h>0.&&h<7.){
      if(rides[3].w>.5&&foot.x>4.&&foot.x<42.){
        float beam=1.-smoothstep(.02,.24,abs(abs(foot.y)-1.47)/(foot.x-2.));
        float bright=(1.-smoothstep(4.,42.,foot.x))*(1.-smoothstep(.0,.25,S.y));
        c+=vec3(.46,.39,.27)*beam*bright;
      }
      if(foot.x< -2.5&&foot.x> -10.&&abs(foot.y)<2.3){
        float sand=textureLod(M,(p.xz+.5)/N,0.).r;
        float tire=1.-smoothstep(.22,.48,abs(abs(foot.y)-1.74));
        c*=1.-.33*tire*sand*smoothstep(-10.,-3.,foot.x)*smoothstep(.1,4.,rides[3].x);
      }
    }
    // Foam affects the reflection, never the water volume or depth queries.
    if(i==1&&abs(h)<.8&&foot.x<3.&&foot.x> -26.&&rides[3].y>.5){
      float wake=abs(foot.y)-(2.2-foot.x*.25);
      float lace=h3(floor(vec3(p.xz*4.,time*10.)));
      float rim=(1.-smoothstep(.08,1.4,abs(wake+.8*(lace-.5))));
      float churn=(1.-smoothstep(.0,1.,abs(foot.y)))*smoothstep(-14.,-5.,foot.x);
      float foam=max(rim,churn)*smoothstep(-26.,-6.,foot.x)*smoothstep(.5,14.,rides[3].y);
      c=mix(c,vec3(.72,.83,.91)*(.08+max(.0,S.y)),foam*(.38+.62*lace));
    }
  }
  return c;
}`;
