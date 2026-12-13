// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {batch, unit} from './stage.mjs';
import {clamp, smooth, tau} from './motion.mjs';
import {timbre} from './score-stage.mjs';
import {stringEnd} from './articulation.mjs';

// All attachments share the pose of the 5 × 5 mark. Model the rim and skin
// as a surface of revolution so they also read from the side and in the floor.
const speaker = [[.001,.02],[.22,.01],[.27,-.02],[.32,-.1],[.69,-.035],
  [.75,.027],[.8,.04],[.83,.022],[.85,0],[.875,.09],[.95,.09],[.99,.055],[1,.004],[1,-.45],[.95,-.49],[.001,-.49]];
const bell = [[.001,0],[.21,0],[.235,-.275],[.426,-.341],[.556,-.53],[.616,-.77],
  [.661,-1.16],[.73,-1.47],[.87,-1.73],[1,-1.829],[1,-1.926],[.95,-1.97],[.89,-1.97],
  [.82,-1.83],[.59,-1.33],[.06,-1.33],[.06,-1.895],[.173,-1.98],[.19,-2.11],[.137,-2.213],[.001,-2.27]];
function lathe(profile, steps) {
  const vertices = [], indices = [];
  for (const [i,[r,z]] of profile.entries()) for (let j = 0; j <= steps; j++) {
    const a = j * tau / steps;
    vertices.push(Math.cos(a)*r, Math.sin(a)*r, z);
    const k = i*(steps+1) + j, prev = k - steps - 1;
    if (i && j) indices.push(prev-1, k-1, k, prev-1, k, prev);
  }
  return {vertices, indices};
}
const head = `
precision highp float;
uniform vec4 hall;
uniform vec2 skew;
uniform mat4 projectionMatrix;
uniform float lookingGlass;
uniform vec4 clock;
in vec3 position;
in vec4 a0, a1, a2, a3, a4, a5;
out vec4 pigment, signal, surface;
out vec3 worldPoint, uvw;
mat2 turn(float t){float c=cos(t),s=sin(t);return mat2(c,s,-s,c);}
void project(vec3 pt) {
  pt.xy*=a1.w;
  pt+=a1.xyz;
  pt.yz=turn(a2.x)*pt.yz;
  pt.xz=turn(a2.y)*pt.xz;
  pt.xy=turn(a2.z)*pt.xy;
  worldPoint=a0.xyz+pt*a0.w;
  vec3 p=worldPoint;
  if(lookingGlass>.5)p.xy=vec2(-p.x,-2.*(hall.y+skew.y)*p.z/1.45-2.*skew.y-1.2*hall.w-p.y);
  gl_Position=projectionMatrix*vec4(p,1.);
  pigment=a3; signal=a4; surface=a5;
}`;

const skin = `
precision highp float;
uniform vec3 leftLamp,rightLamp,keyLight,fillLight;
in vec4 pigment, signal, surface;
in vec3 worldPoint, uvw;
out vec4 pixelColour;
const float tau=6.28318531;
float strip(float d,float w) {
  float a=max(.0001,fwidth(d)*.61);
  return 1.-smoothstep(w-a,w+a,abs(d));
}
vec3 rim(vec3 n, vec3 pigment) {
  vec3 view=normalize(-worldPoint), v=reflect(-view,n);
  float f=pow(1.-max(0.,dot(n,view)),3.);
  vec3 chrome=mix(fillLight,keyLight,.5+.5*v.x);
  vec3 spectrum=.5+.5*cos(vec3(1.,3.,5.)+v.y*8.+2.*v.x+signal.x);
  float sky=pow(max(0.,v.y),3.);
  vec3 metal=pigment*(.025+.09*n.y)+chrome*(.046+.41*f);
  metal+=sky*vec3(.5,.68,.9)+spectrum*(f+.11)*.77;
  metal+=leftLamp*strip(v.x+.81,.096)+rightLamp*strip(v.x-.84,.079);
  metal+=vec3(.83,.91,1.)*(strip(v.y+.72,.074)+2.4*strip(v.y-.37,.05));
  return metal;
}`;

const coneVS = head + `
void main(){
  float r=length(position.xy);
  float cone=step(1.5,a5.x);
  float shake=cos(a4.x*4.+r*6.)*a3.w*.068*clock.z;
  vec3 p=position;
  if(r<.84){
    p.z=mix(.006+shake*(1.-r),p.z-.205*smoothstep(.68,.98,1.-r*.64)+shake,cone);
  }
  if(a5.x>2.5){
    p.y*=a2.w;
    p.z*=.21;
    if(r<.856)p.z=a5.x<3.5?.238*(1.-r*r):-.58*(1.-r);
  }
  uvw=p;
  p.z*=a1.w;
  project(p);
}`;
const bellVS = head + `
void main(){
  uvw=position;
  vec3 p=vec3(position.x,position.z,-position.y*a1.w);
  p.xy=turn(a4.y)*p.xy;
  project(p);
}`;
const coneFS = skin + `
void main(){
  float r=length(uvw.xy), a=atan(uvw.y,uvw.x);
  float energy=pigment.a;
  vec3 base=pigment.rgb;
  vec3 N=normalize(cross(dFdx(worldPoint),dFdy(worldPoint)));
  vec3 metal=rim(N,base);
  float thread=.5+.5*sin(r*179.+sin(a*9.));
  float ribs=pow(.5+.5*cos(a*14.),6.);
  float radial=.5+.5*cos(3.*a+signal.x*.34);
  float type=surface.x;
  vec3 col=metal;
  if(type>4.5){
    float lip=strip(uvw.z+1.8,.137)+strip(uvw.z+1.47,.017)+strip(uvw.z+.653,.033);
    col=metal*(.73+.37*ribs)+base*(.11+.12*radial+energy*.39);
    col+=vec3(.96,.76,.31)*(.2+energy*1.32)*(lip+1.-step(.24,r));
    col+=base*strip(uvw.z+signal.w*2.1,.044)*energy*4.;
  }else if(type>2.5){
    float horn=step(3.5,type);
    vec3 gold=vec3(.96,.56,.12)*(.17+.18*thread+.28*radial+energy*.22);
    col=metal*vec3(1.25,.85,.28)+gold;
    col*=mix(1.,.06+.94*smoothstep(.12,.97,r),horn);
    col+=vec3(1.,.69,.22)*(strip(r-.952,.022)+strip(r-.31,.013))*(1.+energy*2.);
    col+=vec3(.92,.86,.59)*strip(sin(a*2.+signal.x),.16)*(.18+.27*energy);
  }else if(uvw.z<-.36 && r>.83){
    col=metal*.47+base*(.15+.58*energy)*ribs;
  }else if(r>.846){
    float bolt=length(vec2(abs(fract(a/tau*12.+.5)-.5)*.47,r-.916));
    col=metal*(.57+.48*radial)+.04*base;
    col=mix(col,vec3(.025,.017,.05),strip(bolt,.028));
    col+=vec3(.72,.83,1.)*strip(bolt-.031,.006);
    col+=(base+.071)*(.42+energy*3.)*(strip(r-.974,.012)+.35*strip(r-.872,.008));
  }else if(type>1.5){
    float dome=1.-smoothstep(.24,.26,r);
    vec3 carbon=vec3(.01,.013,.018)+base*(.027+.05*thread);
    col=mix(carbon,metal*.47,dome);
    col+=base*strip(r-.26,.014)*(.56+1.72*energy);
    col+=metal*.32*strip(r-.754,.053);
    col+=(base+.04)*strip(r-.669,.009)*(.72+energy);
    col+=base*(.09+.33*energy)*exp(-abs(r-.31-.32*energy)*16.);
  }else{
    float rings=strip(r-.15-.59*signal.y,.019)+.42*strip(r-.031-.55*signal.y,.011);
    col=base*(.059+.088*thread+(.3+.2*radial)*energy)+metal*.15;
    col+=(base+.19)*rings*(.16+energy*3.9);
    col+=(base+.18)*strip(r-.79,.019)*(.7+energy*2.4);
    col+=vec3(.84,.9,1.)*energy*.4*exp(-r*r*9.);
    if(type>.5){
      vec2 wires=uvw.xy;
      wires.x+=.043*sin(wires.y*18.+signal.x*6.)*energy;
      col+=vec3(.83,.67,.33)*strip(fract(wires.x*15.)-.5,.118)*(1.-smoothstep(.28,.31,abs(wires.x)));
    }
  }
  pixelColour=vec4(max(vec3(.001),col)*surface.w,1.);
}`;

// The glass oscilloscope displays the oscillator's shape. Slow the phase
// so a listener can see pitch changes without aliasing the audio carrier.
const displayVS = head + `
void main(){
  uvw=vec3(position.x*2.,position.y*2.-1.,0.);
  vec3 p=uvw;
  p.y*=a2.w;
  p.z=.085*(1.-p.x*p.x);
  project(p);
}`;
export const oscillator = `
float oscillator(float t, float type){
  float x=fract(t);
  if(type<.5) return sin(t*6.28318531);
  if(type<1.5) return abs(x-.5)*4.-1.;
  if(type<2.5) return -1.+2.*x;
  if(type<3.5) return x<.44?1.:-1.;
  return sin(t*6.28318531+1.25*sin(t*12.56637062));
}`;
const displayFS = skin + oscillator + `
void main(){
  float u=uvw.x,y=uvw.y;
  vec2 d=abs(uvw.xy)-vec2(.92,.81);
  float border=min(0.,max(d.x,d.y))+length(max(d,0.)*vec2(2.35,1.))-.168;
  if(border>0.)discard;
  float t=u*(1.16+.86*surface.z)+signal.x*.23;
  float amp=.19+.46*pigment.a;
  float wave=amp*oscillator(t,surface.x);
  float diff=y-wave;
  float trace=strip(diff,.062);
  if(surface.x>1.5&&surface.x<3.5){
    float edge=strip(fract(t+.5)-.5,.014);
    if(surface.x>2.5)edge+=strip(fract(t)-.44,.014);
    trace=max(trace,edge*step(abs(y),amp));
  }
  float grid=strip(fract(y*2.5+.5)-.5,.031)+strip(fract(u*7.+.5)-.5,.026);
  vec3 tint=pigment.rgb;
  vec3 col=tint*.022+vec3(.002,.005,.011);
  col+=tint*grid*.078;
  col+=(tint+.167)*(.25*exp(-abs(diff)*4.3)+trace*(1.5+pigment.a*2.35));
  col+=tint*signal.z*strip(diff-.17*sin(t*4.+signal.x),.017);
  float bevel=strip(border+.047,.049);
  col=mix(col,rim(normalize(vec3(u,-y,.56)),tint)*.7+tint*.11,bevel);
  col+=vec3(.13,.19,.27)*smoothstep(.4,.99,y);
  pixelColour=vec4(col*surface.w,1.);
}`;

// Plucked strings are pinned at both ends. Their first two modes ring
// down at different rates. Each note excites its own string.
function ribbon() {
  const vertices = [], indices = [];
  for (let i = 0; i <= 40; i++) {
    vertices.push(-1,i/40,0,1,i/40,0);
    const k = i * 2;
    if (i) indices.push(k-2,k-1,k,k,k-1,k+1);
  }
  return {vertices, indices};
}
const stringVS = head + `
void main(){
  float y=position.y, stroke=a4.y;
  float vib=(sin(y*3.14159265)*sin(a4.x)+.36*sin(y*6.28318531)*cos(a4.x*1.94))*stroke*clock.z;
  vec3 p=vec3(position.x*(.025+.084*stroke)+vib*.173,y-.5,.028*stroke);
  p.y*=a2.w;
  uvw=vec3(position.xy,vib);
  project(p);
}`;
const stringFS = skin + `
void main(){
  vec3 c=mix(vec3(.45,.26,.11),pigment.rgb,.73);
  vec3 col=c*(.63+1.84*signal.y+1.3*abs(uvw.z));
  col+=vec3(.69,.86,1.)*(.5+signal.y)*exp(-abs(uvw.x)*1.3);
  col+=pigment.rgb*3.6*signal.y*exp(-abs(uvw.y-signal.w)*9.);
  col+=vec3(1.,.9,.64)*signal.y*6.*exp(-abs(uvw.y-signal.w)*16.);
  pixelColour=vec4(col*surface.w,1.);
}`;

export function instruments(scene, uniforms, software) {
  function build(vs, fs, shape) {
    const group = batch(scene, 6, vs, fs, uniforms, 2, false, {...shape, glslVersion: T.GLSL3, depth: true, solid: true});
    group.mesh.layers.enable(1);
    return group;
  }
  const steps = software ? 20 : 64;
  const cone = build(coneVS, coneFS, lathe(speaker, steps)), glass = build(displayVS, displayFS, unit);
  const chimes = build(bellVS, coneFS, lathe(bell, steps));
  const strings = build(stringVS, stringFS, ribbon());
  const drums = [], scopes = [], wires = [], bells = [];
  function play(p, f, motion, turn, tilt) {
    const {u, y, depth, size, player, icon, visibility} = p;
    const {voice, energy, pitch, strikes, fx, patch} = player;
    const fade = 1 - motion * smooth(.01, .85, f.tail);
    if (visibility < .001 || fade < .001) return;
    const t = motion * f.t;
    const hue = voice.ink;
    const light = visibility * (.68 + .49 * energy) * fade;
    function body(rows, x, y0, z, width, height, type, angle, phase, excitation, age) {
      rows.push(u*depth, y*depth, -1.45*depth, size*depth/5,
        x, y0, z, width*fade, p.tilt+tilt*2.2, p.yaw+turn*2.4+angle, p.roll, height, ...hue, energy,
        phase, excitation, fx.chorus, age, type, fx.fold, clamp((pitch-24)/72), light);
    }
    if (icon.drum) {
      const kind = icon.drumType;
      const age = strikes[0]?.age ?? .5;
      if (kind === 0 || kind === 2) {
        body(drums, 0, -1.72, 1.89, 1.27, 1, kind === 0 ? 0 : 1, 0, t*8., motion*clamp(age*4.4), 0);
      } else if (kind === 1) {
        for (const side of [-1, 1]) body(drums, side*1.17, -1.43, 1.8, .91, 1, 1, side*.11, t*8, motion*clamp(age*4), 0);
      } else {
        for (const side of [-1, 1]) for (const h of [0, 1]) {
          const lift = h*(.39+player.bounce*.72*motion);
          body(drums,side*1.9,.9+lift,1.61,1.29,.147,3,side*.11,t*3,energy,0);
        }
      }
    } else if (icon.bass) {
      for (const sign of [-1,1]) body(drums, sign*1.36, -1.44, 1.97, 1.075, 1, 2, sign*.14, t*6.+sign, energy, 0);
    } else if (voice.part.family === 'brass') {
      for (const side of [-1,1]) body(drums,side*1.72,-1.38,1.97,1.11,.94,4,side*.22,t*2,energy,0);
    } else if (icon.lead && voice.part.family !== 'winds') {
      body(scopes, 0, -1.35, 1.812, 1.93, .375, timbre(patch), 0, t*3.1, energy, 0);
    } else if (icon.bell) {
      for (let i=0; i<3; i++) {
        const hit = strikes.find(s => Math.round(s.pitch)%3 === i);
        const age = hit?.age ?? .5;
        const sway = Math.sin(age*26)*Math.exp(-age*7)*motion*(hit?.vel ?? 0)*.35;
        body(bells, (i-1)*1.47,-.713,1.84,i === 1 ? .771 : .594,1,5,0,t*3.1,sway,motion*clamp(age*5));
      }
    } else if (icon.strings) {
      for (let i = 0; i < 11; i++) {
        const s = strikes.find(s => Math.round(s.pitch) % 11 === i);
        const age = s?.age ?? 0;
        const tone = s ? clamp(s.vel * fx.level * (s.held*.63 + Math.exp(-age*6.4))) : 0;
        const phase = age * tau * (8 + i * .565);
        const [x, y] = stringEnd(i-5);
        const length = -.602-y;
        body(wires, x, -.602-length*.5, 1.923, 1, length, 0, 0, motion*phase, tone, 1-motion*clamp(age*6.8));
      }
    }
  }
  return {
    draw(places, frame, motion, turn, tilt) {
      drums.length = scopes.length = wires.length = bells.length = 0;
      for (const p of places) play(p, frame, motion, turn, tilt);
      cone.set(drums); glass.set(scopes); strings.set(wires); chimes.set(bells);
    },
    dispose() { cone.dispose(); glass.dispose(); strings.dispose(); chimes.dispose(); },
  };
}
