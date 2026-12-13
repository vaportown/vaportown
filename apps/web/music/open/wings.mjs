// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {batch} from './stage.mjs';
import {clamp, tau} from './motion.mjs';

// A membrane is attached at the shoulder of each player. Fold the spars
// in 3D, then let the free edge lag behind. Front and hind pairs have
// different hinges. The reflected view uses the same deformed triangles.
function membrane() {
  const vertices = [], indices = [], nx = 52, ny = 18;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    vertices.push(i/nx, j/ny, 0);
    if (i && j) {
      const k = i + j*(nx+1);
      indices.push(k-nx-2,k-nx-1,k, k,k-1,k-nx-2);
    }
  }
  return {vertices, indices, depth: true, glslVersion: T.GLSL3};
}

const vertex = `
precision highp float;
uniform mat4 projectionMatrix;
uniform vec4 hall, clock;
uniform vec2 skew;
uniform float lookingGlass;
in vec3 position;
in vec4 a0, a1, a2, a3, a4;
out vec3 v;
out vec2 uv;
out vec4 pigment, motion;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
  uv=position.xy;
  float r=uv.x, h=uv.y*2.-1., side=a1.w, rear=a2.x;
  float roll=a2.y, phase=a2.z, width=a2.w;
  float s=pow(max(0.,sin(3.141593*r)),.52);
  float beat=sin(phase-.95*r-.34*h-.66*rear);
  float ripple=.016*sin(30.*r+phase*3.)*s*(1.-h);
  float flap=.44+beat*.37+.09*rear+.18*a4.x;
  float x=r*mix(2.26,1.79,rear)*width;
  float rib=(.061+.48*s*(.75+.4*r))*(.91+.09*cos(21.*r+.74))*h;
  float slope=mix(.14+.78*pow(r,1.37),.04-.57*r,rear);
  float bend=s*(.15*beat+.08*sin(phase*1.71)+.13*h*h);
  vec3 p=vec3(x,(slope+rib+.12*r*beat+ripple)*a4.w,-.26-bend-.13*rear);
  p.xz=rot(-flap)*p.xz;
  p.x=side*(p.x+.158);
  p.yz=rot(a1.x)*p.yz;
  p.xz=rot(a1.y)*p.xz;
  p.xy=rot(a1.z+side*roll)*p.xy;
  v=a0.xyz+p*a0.w;
  gl_Position=projectionMatrix*vec4(v,1.);
  if(lookingGlass>.5){
    float y=-(hall.y+skew.y)*v.z/1.45-skew.y-.6*hall.w;
    gl_Position=projectionMatrix*vec4(-v.x,2.*y-v.y,v.z,1.);
  }
  pigment=a3;
  motion=vec4(a4.yz,rear,a4.w);
}`;

const fragment = `
precision highp float;
uniform vec4 clock, setLight;
uniform vec3 keyLight, fillLight;
in vec2 uv;
in vec3 v;
in vec4 pigment, motion;
out vec4 pixelColour;
float pen(float d,float width) {
  float aa=max(.0002,fwidth(d)*.73);
  return 1.-smoothstep(width-aa,width+aa,abs(d));
}
float stripes(float d,float width){
  float aa=max(.0002,fwidth(d)*.64);
  return (1.-smoothstep(width-aa,width+aa,abs(fract(d+.5)-.5)))*(1.-smoothstep(.3,.77,aa));
}
void main(){
  float t=clock.y, hot=motion.x, key=motion.y, rear=motion.z;
  bool paper=setLight.x>2.5;
  float r=uv.x, y=uv.y;
  vec3 n=normalize(cross(dFdx(v),dFdy(v))), view=normalize(-v);
  float face=abs(dot(n,view));
  // An interference film over mica. Colour depends on the thickness of
  // the wing, the angle of view and the pitch of the sounding voice.
  float spine=y-.47+.135*sin(r*3.5+rear)-.065*sin(r*9.1-y*2.);
  float ph=9.*r+4.*spine+13.*face+.9*sin(t+key)+.54*cos(22.*r+spine*19.);
  vec3 foil=.54+.46*cos(ph*vec3(1.,1.146,1.26)+vec3(.9,1.2,.8)+key);
  vec3 paint=mix(foil*foil,pigment.rgb,.27);
  float edge=min(min(1.-r,r)*1.72,min(y,1.-y));
  float border=pen(edge,.014)+.59*pen(edge-.046,.004);
  float costa=pen(spine,.008)+.48*pen(spine-.028,.004);
  float b=spine*5.1+.28*cos(3.*r+2.7*y);
  float fan=b+.24*sin(15.*r+3.*y)+.46*r*y;
  float cell=18.*r+2.73*y+.13*cos(fan*7.);
  float net=stripes(fan,.042)+.65*stripes(cell,.039);
  net+=.62*stripes(12.*r-2.9*y+.19*sin(cell*1.8),.025);
  float fine=stripes(95.*r+7.*y+.7*sin(fan*3.),.172);
  vec2 plum=vec2((r-.787)*2.25,y-.52+.06*rear);
  float rad=length(plum), phi=atan(plum.y,plum.x);
  float eye=pen(rad-.174,.018)+pen(rad-.25,.006)+pen(rad-.238,.003);
  eye+=pen(rad-.064,.008)*1.2+stripes(phi*2.39,.185)*pen(rad-.205,.018);
  float pearl=1.-smoothstep(.032,.041,length(plum-vec2(-.044,.043)));
  float dark=1.-smoothstep(.14,.18,rad);
  float pulse=pow(max(.0,.5+.5*cos(20.*r+key-6.*t)),7.);
  vec3 h=normalize(view+vec3(.49,.68,.52));
  float glitter=pow(abs(dot(h,n)),36.)+.54*pow(1.-face,2.);
  float core=border+costa;
  float fleck=stripes(cell,.14)*pen(edge-.083,.019);
  vec3 gold=vec3(1.,.73,.35);
  vec3 white=mix(vec3(1.),keyLight,.13);
  float wire=net*.51+core*.84+fleck*1.22;
  vec3 col=paint*(.42+glitter*2.+.12*fine)+(.065+.04*hot)*fillLight;
  col+=mix(paint,white,.44)*wire*(.36+glitter+pulse*.72+.46*hot);
  col=mix(col,.021*paint+vec3(.008,.004,.012),dark);
  col+=mix(white,gold,rear*.62)*eye*(.72+pulse*.73+1.1*hot)+pearl*3.;
  col+=gold*(core*.42+fleck)*(.62+1.1*hot);
  float alpha=.27+.13*hot+glitter*.33+.058*fine+.09*foil.g+wire*.65+eye+dark;
  if(paper){
    vec3 carbon=vec3(.002,.004,.012);
    vec3 ink=mix(vec3(.93,.027,.006),vec3(.015,.032,.725),rear);
    float dots=smoothstep(.19,.24,length(fract(vec2(cell*2.,fan*3.))-.5));
    col=mix(mix(vec3(.79,.67,.48),ink,.42*dots),carbon,clamp(.79*net+core+eye+dark,0.,1.));
    col+=ink*(core+eye)*hot+pearl;
    alpha+=.13;
  }
  pixelColour=vec4(col,clamp(alpha,0.,1.)*pigment.a);
}`;

export function wings(scene, uniforms) {
  const wings = batch(scene, 5, vertex, fragment, uniforms, 1, false, membrane());
  wings.mesh.layers.enable(1);
  const rows = [];
  return {
    draw(places, frame, motion, turn, tilt, aspect) {
      rows.length = 0;
      const set = uniforms.setLight.value.x;
      const group = places.filter(p => p.primary);
      const company = clamp(group.slice(1).reduce((n,p) => n+p.visibility,0));
      for (const p of places) {
        if (!motion || !p.primary || p.icon.drum || p.icon.bass || !set) continue;
        const {player, icon, u, y, depth, size} = p;
        const {energy, voice, height, fx, bounce, onset} = player;
        const phase = frame.beat*tau*(set === 3 ? .5 : .325) + icon.phase;
        const activity = clamp(.18*energy + .64*bounce + onset*.61);
        const width = Math.min(1-.37*company, Math.max(.29, (aspect*.435 - Math.abs(u)) / (size*2.34)));
        const span = Math.min(1-.21*company, Math.max(.38, (.323-y)/(size*1.62)));
        const ink = voice.colour.map(c => c**2.7);
        for (const rear of [1, 0]) for (const side of [-1, 1]) {
          const inside = Math.max(0,Math.min(1,-side*u*5));
          const strength = .99 - .42*company*inside;
          rows.push(u*depth, y*depth, -1.45*depth, size*depth,
            p.tilt+tilt*2.2, p.yaw*(1-.31*company)+turn*2.4, p.roll*.73, side,
            rear, .054*height+.044*activity, phase-.19*fx.pan*side, width,
            ...ink, p.visibility*strength, activity, clamp(energy+activity*.66),
            player.pitch*.15+fx.ring*fx.ringHz*.01, span);
        }
      }
      wings.set(rows);
    },
    dispose() { wings.dispose(); },
  };
}
