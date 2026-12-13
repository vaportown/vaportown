// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {batch} from './stage.mjs';
import {measures} from './score-stage.mjs';

// Curved smoked glass behind each player. Short segments share the
// curvature of the glass, so the bright cursor stays over its note.
function strip() {
  const vertices = [], indices = [];
  for (let i=0;i<=16;i++) {
    const k = 2*i;
    vertices.push(i/16,-.5,0, i/16,.5,0);
    if (i) indices.push(k-2,k-1,k,k,k-1,k+1);
  }
  return {vertices, indices, depth: true, glslVersion: T.GLSL3};
}
const vertex = `
precision highp float;
in vec3 position;
in vec4 a0,a1,a2,a3;
uniform mat4 projectionMatrix;
out vec4 ink, shape;
out vec2 uv;
void main(){
  float x=mix(a1.x,a1.y,position.x);
  float y=a1.z+a1.w*position.y;
  float z=a0.z*(1.+x*x*.33);
  vec2 p=a0.xy+vec2(x*a0.w,(y-1.08*x*x)*a3.x);
  gl_Position=projectionMatrix*vec4(p*z,-1.45*z,1.);
  ink=a2;
  uv=vec2(x,y);
  shape=vec4(position.xy,a3.yz);
}`;
const fragment = `
precision highp float;
in vec4 ink, shape;
in vec2 uv;
out vec4 color;
void main(){
  float u=abs(uv.x);
  float edge=1.-smoothstep(.31,.5,u);
  float pin=1.-smoothstep(.0,.012+fwidth(u),u);
  vec3 c=ink.rgb;
  float alpha=ink.a*edge;
  if(shape.z<0.){
    float v=abs(uv.y);
    float rail=1.-smoothstep(.01,.04+fwidth(v),abs(v-.43));
    float dotLine=step(.69,fract(uv.x*28.))*exp(-v*29.);
    c=c*(.009+rail*.49+dotLine*.29)+vec3(.004,.005,.014);
    c+=pin*(ink.rgb+.3)*(.68+shape.w*1.47);
    alpha*=.95*(1.-smoothstep(.43,.5,v));
  }else{
    float hot=shape.z;
    float line=1.-smoothstep(.24,.5,abs(shape.y));
    float gloss=1.-smoothstep(.0,.3,abs(shape.y-.17));
    c=ink.rgb*(.81+shape.w*.91+hot*1.45)+vec3(.087*gloss+hot*.49+pin*.39);
    alpha*=.69+.31*line;
  }
  color=vec4(c,alpha);
}`;

export function staves(scene, uniforms) {
  const rolls = batch(scene, 4, vertex, fragment, uniforms, 5, false, strip());
  const rows = [];
  return {
    draw(stage, song, frame, places, aspect, motion) {
      rows.length = 0;
      for (const {place, w, h, y, marks} of measures(stage,song,frame,places,aspect,motion)) {
        const {u,depth,visibility,player,primary} = place;
        const ink = player.voice.ink;
        const alpha = Math.min(1, visibility*(primary ? 1.43 : 1.56));
        const z = depth*(primary ? .62 : .84);
        rows.push(u,y,z,w,-.5,.5,0,1,...ink,alpha,h,-1,player.onset,0);
        for (const mark of marks) {
          const {x0,x1,y:height,active,note} = mark;
          const thick = (primary ? .127 : .185)*(active ? 1.5 : 1);
          rows.push(u,y,z,w,x0,x1,height*.39,thick,...ink,alpha,h,Number(active),note.level,0);
        }
      }
      rolls.set(rows);
    },
    dispose() { rolls.dispose(); },
  };
}
