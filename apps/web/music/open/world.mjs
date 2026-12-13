// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {screenVertex} from './lens.mjs';
import {gallery, simpleHall} from './hall.mjs';
import {locationShader, sets} from './sets.mjs';
import {clamp, smooth} from './motion.mjs';

// All the backdrops use the same lens centre as the perspective camera.
// In a narrow viewport, the sun and the vanishing point stay behind the cast.
const sky = `
precision highp float;
uniform vec4 frame, pulse, optics, travel;
uniform vec3 keyLight, fillLight;
uniform float world;
in vec2 uv;
out vec4 pixelColour;
const float pi = 3.14159265;
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float hash(vec2 p) {
  vec3 h = fract(p.xyx * vec3(.1031,.1030,.0973));
  h += dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float noise(vec2 v){
  vec2 i=floor(v), f=fract(v);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+vec2(1)), f.x), f.y);
}
float cloud(vec2 v) {
  mat2 m = mat2(1.65,1.28,-1.28,1.65);
  float n = .53*noise(v);
  v=m*v+38.; n+=.265*noise(v);
  v=m*v+29.; n+=.132*noise(v);
  v=m*v+49.; n+=.066*noise(v);
  v=m*v+13.; n+=.033*noise(v);
  return n;
}
float shine(float x, float width){
  float k = max(width, .65*fwidth(x));
  return (width/k) * exp2(-abs(x)/k);
}
float stars(vec2 p, float n) {
  vec2 grid = p*n;
  float h = hash(floor(grid));
  vec2 st = fract(grid)-.5 + .56*(vec2(fract(h*231.1),fract(h*1323.43))-.5);
  float r = dot(st,st);
  return pow(h,18.)*exp(-r*130.);
}
vec3 space(vec2 q, float t) {
  vec2 p = q + vec2(t*.004,t*.001);
  float nebula = cloud(p*3. + 12.);
  float band = exp(-abs(p.y-.37*p.x+nebula*.33-.2)*4.6);
  vec3 skyLight = mix(fillLight,keyLight,smoothstep(-.7,.7,p.x));
  vec3 col = .0016*vec3(.55,.66,1.7) + skyLight * (.012+.45*band) * pow(nebula,3.6);
  col += (.09 + band*.4) * (stars(p,74.) + .45*stars(p*.98,152.)) * vec3(.72,.82,1.);
  return col;
}
vec3 eclipse(vec2 p,float t) {
  vec3 col = space(p,t);
  float r=length(p), radius=optics.w;
  float a=atan(p.y,p.x);
  vec2 light = vec2(cos(travel.w),sin(travel.w));
  vec2 n=p/max(.0001,r);
  float sun = max(0.,dot(n,light));
  float d=r-radius;
  float sparkle = pow(sun,48.);
  float m = cloud(n*6.+vec2(t*.02,d*5.));
  float ray = noise(n*130.+t*.03);
  vec3 ion = mix(fillLight,keyLight,sun);
  col += ion*(.05 + .7*sun) * exp(-abs(d)*5.5) * (m+.2);
  col += keyLight * (.28+sparkle*2.) * exp(-abs(d)*(18.+ray*23.)) * (.2+1.7*m);
  float z = sqrt(max(0.,1.-r*r/(radius*radius)));
  vec2 surface = p * (2. + 2.*(1.-z)) + vec2(t*.019,1.);
  float rock = cloud(surface*5. + cloud(surface*18.));
  float c = max(0.,sun*.8-z);
  vec3 dark = vec3(.001,.002,.005) + fillLight*.05*rock + keyLight*c*c*.53*(rock+.18);
  col = mix(dark,col,smoothstep(-.001,.001,d));
  col += ion * (.35+5.*sun*sun) * shine(d,.0016);
  col += keyLight * 5.*sparkle*exp(-abs(d)*95.);
  vec2 hot = p - light*radius;
  col += vec3(1.,.78,.52) * .0022 / (.0005+dot(hot,hot));
  col += keyLight * (.32+.34*pulse.y)*shine(hot.y,.003) * exp(-abs(hot.x)*4.);
  // The far side of each orbit disappears behind the planet.
  vec2 b = turn(.27+.15*sin(.18*t))*p;
  float ring = length(b*vec2(1.,5.));
  float front = max(step(0.,d),step(b.y,0.));
  col += front * (keyLight+.15)*(.38*shine(ring-radius*1.32,.0017)+.13*shine(ring-radius*1.45,.003));
  col += front * mix(fillLight,keyLight,.66)*smoothstep(1.18,1.38,ring/radius)*(1.-smoothstep(1.4,1.84,ring/radius))
       * (.16+.84*noise(vec2(ring*300.,8.))) * .12;
  return col;
}
// Intersect the eye ray with a moving, faceted tube. The panels are defined
// in tube coordinates so they foreshorten toward the bend in the distance.
vec3 tunnel(vec2 p, float t){
  float r=length(p);
  float a=atan(p.y,p.x);
  float k=9.;
  float side=cos((fract(a/pi*4.+.5)-.5)*pi/4.);
  float z=1./max(.08,r*side);
  float v=z+travel.x;
  float u=a/pi*4. + .17*sin(z*.72+t*.4) + travel.z;
  float s=abs(fract(u+.5)-.5);
  float band=abs(fract(v*.45)-.5);
  float groove=abs(fract(u*k)-.5);
  float env=smoothstep(.06,.58,r);
  float rib=smoothstep(.21,.40,band);
  vec3 wall=mix(fillLight,keyLight,.5+.47*sin(u*pi*.5+t*.31));
  vec3 col=mix(keyLight,fillLight,.72)*(.008+.052*exp(-4.*r));
  col += wall * (.012 + .031*noise(vec2(u*6.,v*7.))+.012*groove) * env;
  col *= 1.-.83*rib;
  col += wall * (.016+.084*pulse.x)*smoothstep(.35,.5,s)*env;
  float led = shine(band-.29,.009) + .35*shine(band-.255,.004);
  float strip = step(.44,hash(vec2(floor(u+.5),floor(v*.45))));
  float lane = exp2(-s*58.)*2. + .8*shine(s-.04,.004);
  float rails = (shine(s-.47,.005)+.26*shine(s-.41,.002)) * (.34+rib) * .34;
  float dim= 1.-smoothstep(.24,.43,band);
  float small=step(.69,hash(vec2(floor(u*k),floor(v*1.9))));
  float detail=small * shine(groove,.025) * (.55+.45*sin(v*5.))*dim;
  col += (keyLight+.055)*env*(rails + .44*detail + (.47+.36*pulse.x)*lane*dim);
  col += (fillLight+.066)*env*(shine(s-.18,.004)+shine(s-.21,.002))*(.58+.43*pulse.z)*smoothstep(.08,.39,band);
  col += (wall+.032)*env*(led*(.12+strip*(.64+pulse.y*.5))*(.25+smoothstep(.12,.17,s))+.3*strip*shine(band-.32,.001));
  col += keyLight*exp(-r*8.)*(.82+pulse.w*3.);
  return col * (1.-.64*smoothstep(.62,1.35,r));
}

vec3 tide(vec2 q,float t){
  float horizon = -.123 + .04*sin(t*.31);
  float h = q.y-horizon;
  vec2 p = vec2(q.x,abs(h));
  float n=cloud(p*vec2(2.,5.)+vec2(-t*.014,5.));
  if(h<0.) {
    float f=.075/(.06-h);
    vec2 wave=vec2(p.x*f*17.,42.*f-t*.55);
    float w=cloud(wave)*.9 + .1*noise(wave*vec2(6.,32.));
    p += (w-.45)*vec2(.048,.09);
  }
  vec3 col=space(p,t);
  float r=length(p-vec2(0.,.107));
  float glow=exp(-3.*r);
  float curtain=cloud(vec2(p.x*4.+t*.034,p.y+n*1.7));
  col += mix(fillLight,keyLight,clamp(p.y*2.,0.,1.))*pow(curtain,2.)*(.1+glow*.7);
  col += keyLight*glow*(.24+.68*exp(-4.*p.y))*(n+.12);
  col += keyLight*(2.*shine(r-.245,.0016)+.38*shine(r-.255,.00063)+.6*max(.0,1.-4.1*r));
  for(int i=0;i<4;i++){
    float layer=float(i);
    float x=p.x*(3.+layer)+t*(.009+.007*layer)+19.*layer;
    float peak=cloud(vec2(x,47.));
    float ridge=(.048+.21*smoothstep(.14,.9,abs(p.x)))*(.1+peak)*(.92-.23*layer);
    col=mix(col,mix(keyLight,fillLight,layer*.28)*(.22-.064*layer)*(.23+peak*peak),
      1.-smoothstep(ridge-.002,ridge+.002,p.y));
  }
  col += keyLight*(.04+.25*exp(-abs(q.x)*2.))*exp(-abs(h)*30.);
  if(h<0.) col=col*.46 + fillLight*.023*pow(n,2.);
  return col;
}

// A fly-through. Intersect rows of towers along the road and project the
// same lights into the wet pavement, breaking them up with short ripples.
vec3 city(vec2 p, float t){
  float h=p.y+.094;
  float height=.125;
  float road=travel.x*.265;
  float y=abs(h);
  vec2 sky=vec2(p.x,y);
  vec3 col=space(sky,t);
  vec2 sun=sky-vec2(.02,.131);
  float r=length(sun);
  float mask=1.-smoothstep(.181,.183,r);
  float blade=smoothstep(.12,.19,fract(y*43.))+.8*smoothstep(.09,.24,y);
  vec3 amber=vec3(1.,.29,.08);
  vec3 lamp=mix(amber,keyLight,.52);
  col+=lamp*(.15+1.6*exp(-r*4.))*exp(-y*3.3);
  col+=mix(keyLight,vec3(1.,.71,.35),smoothstep(.03,.36,y))*mask*min(1.,blade)*2.1;
  col+=fillLight*.12*cloud(sky*vec2(3.,11.)+vec2(0.,.012*t));
  float lane=p.x<0.?-1.:1.;
  float edge=max(abs(p.x),.0001);
  float laneShift=sin(t*.67)*.102;
  if(h<0.){
    float wave=noise(vec2(p.x*129.,road+1./(.011+y)*3.));
    y*=.95+.1*wave;
    edge+=.009*wave;
  }
  for(int row=3;row>=0;row--){
    float l=float(row);
    float inner=.46+.53*l+lane*laneShift;
    float side=inner/edge;
    float period=.77+.13*l;
    float index=floor((side+road)/period);
    float front=(index+1.)*period-road;
    float onSide=step(fract((side+road)/period),.79);
    float z=mix(front,side,onSide);
    float id=index+1.-onSide;
    vec2 cell=vec2(id,l+lane*9.);
    float a=hash(cell), b=hash(cell+17.);
    float roof=(.21+a*a*.56)*(.67+1.2*l);
    float py=height+y*z;
    float u=mix(z*edge-inner,mod(z+road,period),onSide);
    float visible=(1.-smoothstep(roof-.006*z,roof+.002*z,py))*(1.-smoothstep(.4,.43,u*(1.-onSide)));
    vec2 windowUV=vec2(u*16.,py*38.);
    vec2 f=fract(windowUV);
    float lit=step(.73,hash(cell*2.+floor(windowUV)))*(.37+.63*hash(cell+floor(windowUV.y)));
    float detail=(1.-smoothstep(2.,9.,z))*lit*smoothstep(.38,.65,f.y)*smoothstep(.08,.39,f.x);
    vec3 neon=mix(fillLight,keyLight,step(.51,b));
    vec3 facade=vec3(.0016,.0027,.009)+fillLight*(.008+.031*a)*onSide;
    facade+=neon*(.36+1.1*b)*detail+lamp*.067*exp(-abs(py-roof)*6.);
    facade+=neon*(shine(u-.018,.003)*.54+shine(roof-py-.017,.005)*.69)*(1.+pulse.y*.6);
    facade+=lamp*shine(py-.177,.003)*.6;
    col=mix(col,facade,visible*(1.-smoothstep(6.,26.,z)));
  }
  if(h<0.){
    float z=height/max(.001,-h);
    float x=abs(p.x*z-laneShift);
    float asphalt=noise(vec2(p.x*210.,(road+z)*28.));
    float light=exp(-x*3.)*(.09+.31*asphalt);
    col=col*(.07+light)*(.38+.48*asphalt)+keyLight*.04*light;
    float marker=shine(x-.157,.002)*smoothstep(.57,.62,fract((road+z)*1.6));
    float trim=shine(x-.33,.003)+.59*shine(x-.358,.0018);
    float dash=shine(x-.391,.012)*smoothstep(.26,.31,fract((road+z)*.86));
    col+=((fillLight+.06)*(trim*2.4+marker)+keyLight*dash*1.6)*(1.-smoothstep(1.,4.,z));
    col+=fillLight*.16*exp(-abs(x-.33)*18.)*asphalt;
  }
  col+=lamp*(.48+.34*pulse.x)*exp(-abs(h)*71.-abs(p.x)*9.);
  return col;
}

vec3 iris(vec2 p,float t){
  float r=length(p);
  float a=atan(p.y,p.x);
  float open=travel.x*.13;
  vec3 col=space(p,t)*.72;
  for(int j=0;j<6;j++){
    float layer=float(j);
    float ang = a + .34*r + .13*layer + .13*sin(.42*t+layer*.47);
    float phase = cos(ang*8.);
    float path=.29+.048*layer + (.113+.014*layer)*phase+.052*sin(open+.8*layer);
    float d=r-path;
    float f=shine(d,.00086)+.29*shine(d+.008,.0015);
    float light=.6+.4*cos(phase*4.+.6*layer-open);
    vec3 c=mix(fillLight,keyLight,.5+.5*cos(.71*layer+t*.46));
    col += (c+.03)*light*(f*.76 + .081*exp(-abs(d)*21.))*(.62+.51*pulse.y);
  }
  float spokes=pow(.5+.5*cos((a+.21*r)*104.),13.);
  col += keyLight*spokes*.14*exp(-abs(r-.51)*9.);
  col += fillLight*.07*exp(-abs(r-.22)*8.);
  return col;
}
` + gallery + locationShader + `
void main(){
  vec2 q = (uv - frame.xy) * frame.zw;
  if(setLight.x>.5){
    pixelColour=vec4(setLight.x>2.5 ? sketch(q) : locationLight(q),0.);
    return;
  }
  vec2 p = turn(optics.z)*(q-optics.xy);
  float t=travel.y;
  vec3 col;
  if(world<.5) col=eclipse(p,t);
  else if(world<1.5) col=tunnel(p,t);
  else if(world<2.5) col=tide(p,t);
  else if(world<3.5) col=iris(p,t);
  else col=city(p,t);
  pixelColour=vec4(max(vec3(0.),room(q,col)),0.);
}`;

const settings = ['eclipse', 'tunnel', 'tide', 'iris', 'city'];
// Pairs of stage lights in linear RGB. The parts keep the same colours
// across scene changes, even when the light swings from sodium to ice.
const palettes = [
  [[1,.027,.37], [.081,.21,1]], [[1,.012,.082], [.015,.64,1]],
  [[.013,.62,1], [.53,.014,.78]], [[.65,1,.016], [.29,.007,1]],
  [[1,.018,.54], [.01,.68,.84]], [[.022,1,.78], [.63,.04,.37]],
];

export function createWorld(scene, uniforms, software) {
  const locations = sets(uniforms);
  const material = new T.RawShaderMaterial({glslVersion: T.GLSL3, vertexShader: screenVertex, fragmentShader: software ? simpleHall : sky, uniforms,
    depthTest: false, depthWrite: false});
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  scene.add(mesh);
  return {
    set(shot, f, aspect, movement, turn, tilt, places) {
      const index = shot.sec.index, dir = shot.direction;
      const style = !movement ? 'eclipse' : shot.world;
      const studio = locations.select(shot, movement, places);
      const [key, fill] = studio === 1 ? [[.89,.45,.16],[.41,.55,.94]]
        : studio === 2 ? [[.67,.93,.33],[.18,.48,.71]]
        : studio === 3 ? [[.99,.088,.044],[.072,.23,.81]]
        : palettes[!movement ? 0 : shot.quiet ? [0, 5, 2, 3][shot.take % 4] : (1 + Math.floor(shot.take * .75)) % palettes.length];
      uniforms.keyLight.value.fromArray(key);
      uniforms.fillLight.value.fromArray(fill);
      uniforms.world.value = settings.indexOf(style);
      const shift = movement * (f.x - .5), t = f.t * movement;
      const roll = movement * dir * (.15 * Math.sin(f.x * Math.PI) + (style === 'tunnel' ? shift * .61 : shift * .12));
      const x = aspect * (.022 * dir * shift - turn * .078);
      const y = .134 + tilt * .11 + movement * (.011 * Math.sin(f.x * 4 + index) + .005 * f.thump);
      const skew = uniforms.skew.value;
      const panorama = style === 'city' || style === 'tide';
      uniforms.optics.value.set(x*2.1+skew.x*(panorama ? .31 : .69), y + skew.y*(panorama ? .17 : .57),
        roll, .25 + .06 * shift + movement * .029 * Math.sin(index));
      uniforms.hall.value.set(x, y, aspect * .401, .756);
      uniforms.clock.value.set(f.beat * movement, t, movement, aspect);
      let bass = 0, top = 0, room = 0, echo = 0;
      const left = uniforms.leftLamp.value.fromArray(fill), right = uniforms.rightLamp.value.fromArray(key);
      const foot = uniforms.footLight.value.set(.14, .17, .25);
      for (const {voice, fx, energy, body, room: wet, echo: tap} of f.players) {
        if (voice.part.family === 'bass') bass = Math.max(body, bass);
        if (voice.part.kind !== 'kit') top = Math.max(energy, top);
        room = Math.max(room, wet); echo = Math.max(echo, tap);
        const rgb = voice.colour;
        const level = movement * (energy + wet + tap) * .087;
        for (let i = 0; i < 3; i++) {
          const c = level * rgb[i] ** 3;
          left.setComponent(i, left.getComponent(i) + c * (1 - fx.pan));
          right.setComponent(i, right.getComponent(i) + c * (1 + fx.pan));
          foot.setComponent(i, foot.getComponent(i) + c * 1.6);
        }
      }
      const rise = clamp(f.rise + room + echo);
      uniforms.sound.value.set(bass, top, f.thump, rise).multiplyScalar(movement);
      uniforms.wave.value.set(Math.min(5, f.sinceKick * 7.5), movement * (1 - smooth(.08, .5, f.sinceKick)), 0, 0);
      const side = .68 + movement * (.37 * f.snare + .18 * f.hat + .37 * top - .32 * f.pump);
      left.multiplyScalar(side); right.multiplyScalar(side);
      foot.multiplyScalar(.64 + movement * (bass * .61 + f.kick * .43));
      const road = movement * (f.beat * (1.12 + shot.intensity) + f.thump * .053 + 1.3 * f.rise);
      uniforms.travel.value.set(road, t, roll * 2, 1.06 + dir * shift * 1.4 + movement * index * .75);
    },
    dispose() { locations.dispose(); mesh.geometry.dispose(); material.dispose(); },
  };
}
