// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { dice } from "./coast";
import { camera } from "./shaders";

export const terrainVertex =
  camera +
  `
uniform highp sampler2D blocks;
uniform bool inspectLegs;
uniform vec3 foot[2];
uniform float jump;
out vec3 surface;
out vec3 color;
void main(){
  // Derive the box from a flat vertex stream. Thousands of tiny hardware
  // instances also become thousands of draws on some software drivers.
  int id=gl_VertexID/18;
  ivec2 base=ivec2(3*(id%64),id/64);
  vec4 origin=texelFetch(blocks,base,0);
  vec3 dim=texelFetch(blocks,base+ivec2(1,0),0).xyz;
  vec3 pigment=texelFetch(blocks,base+ivec2(2,0),0).xyz;
  int axis=(gl_VertexID/6)%3;
  int index=gl_VertexID%6;
  int corner=index==3?0:(index==4?2:(index==5?3:index));
  float u=(corner==1||corner==2)?1.:-1.;
  float v=(corner>1)?1.:-1.;
  float dir=eye[2][axis]>=0.?1.:-1.;
  vec3 off=axis==0?vec3(dir,u,v):axis==1?vec3(v,dir,u):vec3(u,v,dir);
  vec3 n=vec3(0.);
  n[axis]=dir;
  float phase=clock*1.5707963;
  vec3 center=origin.xyz;
  // Clear foreground stems when inspecting the point of contact.
  if(inspectLegs && dot(origin.xz,eye[2].xz)>.38 && origin.y>0.){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  if(origin.w>0.) {
    float gust=sin(phase*2.+center.x*2.1+center.z*4.)+.37*cos(center.z*7.+center.x*3.+phase*3.);
    float bend=origin.w*(.44+.27*gust)*breeze;
    center.x+=bend;
    center.z-=bend*.24;
    off.x+=off.y*min(1.32,dim.y/dim.x)*.35*(gust+.7)*breeze;
  }
  if(origin.w<0.){
    float t=phase+origin.w;
    center.x+=breeze*.27*sin(t)+.122*cos(2.*t);
    center.z+=.15*cos(t*2.);
    center.y+=.139*sin(t*2.);
    off*=.66+.35*cos(3.*t);
  }
  vec3 p=center+.5*off*dim;
  gl_Position=vec4(project(p),1.);
  surface=p;
  vec3 l=eye*normalize(sun);
  float sunny=max(0.,dot(n,l));
  float high=step(.9,n.y);
  float shade=.51+.28*high+.47*sunny;
  vec3 c=pigment*mix(vec3(.83,.83,1.12),vec3(1.15,1.,.82),sunny)*shade;
  if(origin.w>0.)c=mix(c,pigment*vec3(1.14,.98,.77),.39);
  if(sun.x>0.)c=mix(c*vec3(.61,.81,1.04),vec3(.134,.19,.30),.18);
  if(origin.w<0.)c=pigment;
  color=c;
}
`;
export const terrainPixel = `
in vec3 surface;
in vec3 color;
uniform vec3 foot[2];
uniform float jump;
uniform mat3 eye;
uniform vec3 sun;
out vec4 frag;
void main(){
  vec3 c=color;
  vec2 p=surface.xz;
  if(surface.y>=-.06 && surface.y<.18 && dot(p,p)<1.6){
    vec2 l=normalize((eye*sun).xz);
    vec2 k=p+l*clamp(dot(-p,l),0.,.72);
    float occ=.57*(1.-smoothstep(.04,.35,length(k)))*(1.-1.72*jump);
    for(int j=0;j<2;j++){
      vec2 f=foot[j].xz+vec2(0.,.043);
      float d=length((p-f)*vec2(1.35,.70));
      occ=max(occ,(1.-smoothstep(.05,.18,d))*.85*(1.-smoothstep(.06,.23,foot[j].y)));
    }
    c*=mix(vec3(1.),vec3(.26,.29,.44),occ);
  }
  frag=vec4(c,1.);
}
`;

export function headland() {
  const random = dice(1013),
    out: number[] = [];
  const pick = (palette: number[]) => palette[Math.floor(random() * palette.length)]!;
  const cube = (x: number, y: number, z: number, dx: number, dy: number, dz: number, hex: number, s = 1, phase = 0) => {
    out.push(
      x,
      y,
      z,
      phase,
      dx,
      dy,
      dz,
      0,
      ((hex >> 16) * s) / 255,
      (((hex >> 8) & 255) * s) / 255,
      ((hex & 255) * s) / 255,
      0,
    );
  };
  const grass = [0x3e8373, 0x417d64, 0x509763, 0x98ac57, 0x73a869, 0xada747];
  const stone = [0x59516a, 0x685c6c, 0x454662, 0x49465d, 0x393f61];
  const top = [0x658653, 0x4c7760, 0x547552, 0x5a8561];
  const flower = [0xff6640, 0xff592e, 0xf9d26c, 0xffeca4, 0xffeca4, 0xaca5ec];
  for (let a = -13; a <= 13; a++)
    for (let b = -12; b <= 12; b++) {
      const x = a * 0.103,
        z = b * 0.103;
      const r = Math.hypot(x * 0.94, z * 1.11),
        theta = Math.atan2(z, x);
      const rim = 1.145 + 0.069 * Math.cos(theta * 5) + 0.07 * Math.sin(theta * 7);
      if (r > rim + 0.033 * random()) continue;
      const path = r < 0.498 || (r < 0.62 && random() < 0.61);
      const y = path ? -0.008 : 0.023 * Math.round((0.51 + random()) * (1 + Math.sin(theta * 5.3)) * r * 1.23) - 0.019;
      if (r > 0.83) {
        const floor = -0.33 - random() * 0.34;
        const width = 0.103 + random() * 0.008;
        cube(x, (floor + y) / 2, z, width, y - floor, width, pick(stone), 0.64 + 0.49 * random());
        if (r > rim - 0.16 && random() < 0.55) cube(x * 1.05, y - 0.145, z * 1.05, 0.12, 0.19, 0.13, pick(stone), 0.84);
      }
      cube(
        x,
        y - 0.059,
        z,
        0.103,
        0.118,
        0.103,
        path ? pick([0xb08b74, 0xb89676, 0x987775, 0xbb9474]) : pick(top),
        0.83 + 0.26 * random(),
      );
      if (path) {
        if (r > 0.255 && random() < 0.47)
          cube(x, y + 0.003, z, 0.099, 0.006, 0.091, pick([0xcdab88, 0xd99e6e, 0xa8796c]));
        for (let n = 0; n < 2; n++)
          cube(
            x + random() * 0.078 - 0.04,
            y + 0.002,
            z + random() * 0.082 - 0.04,
            0.014 + random() * 0.024,
            0.004,
            0.013,
            0x836963,
            0.82 + random() * 0.56,
          );
        continue;
      }
      const wild = Math.sin(a * 4.7 + Math.sin(b)) + 0.54 * Math.cos(b * 1.65);
      if (wild > 1.1 && r > 0.93) {
        cube(x, y + 0.042, z, 0.086, 0.118, 0.115, pick(stone), 1.15);
        cube(x, y + 0.1, z, 0.082, 0.012, 0.11, pick(top));
        continue;
      }
      const green = pick(grass);
      const size = 0.03 + random() * 0.06 + 0.03 * wild;
      for (let i = 0; i < 4; i++) {
        const h = size * (0.45 + random());
        const xx = x + random() * 0.08 - 0.04,
          zz = z + random() * 0.08 - 0.04;
        cube(xx, y + h * 0.5, zz, 0.016, h, 0.015, i === 0 ? green : pick(grass), 0.93 + random() * 0.21, h * 0.19);
        if (h > 0.055) cube(xx + 0.012, y + h, zz, 0.021, 0.024, 0.013, green, 1.23, h * 0.55);
      }
      if (random() > 0.27) continue;
      const petal = pick(flower);
      for (let i = 0; i < 3; i++) {
        const h = size + 0.06 + random() * 0.083;
        const xx = x - 0.057 + random() * 0.118,
          zz = z - 0.046 + random() * 0.107;
        cube(xx, y + h * 0.5, zz, 0.009, h, 0.009, green, 0.97, h * 0.24);
        cube(xx, y + h, zz, 0.046, 0.023, 0.03, petal, 1, h * 0.4);
        cube(xx, y + h + 0.002, zz, 0.025, 0.025, 0.048, petal, 1.13, h * 0.4);
        cube(xx, y + h + 0.016, zz, 0.012, 0.017, 0.015, 0xffbd53, 1, h * 0.4);
      }
    }
  for (let i = 0; i < 72; i++) {
    const x = (random() - 0.5) * 3.18,
      y = random() ** 1.7 * 2.06,
      z = (random() - 0.55) * 2;
    if (Math.abs(x) < 0.51 && z > -0.18) continue;
    const m = 0.004 + random() * 0.008;
    cube(x, y, z, m, m, m, pick([0xffeb92, 0xffb761, 0xffe1ad]), 1.1, -random() * 6.2831);
  }
  return new Float32Array(out);
}
