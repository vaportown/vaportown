// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Two optical treatments for the live scene. A tape shot trades colour
// resolution for light sensitivity. The paper shot uses the subject matte
// written by the 3D pass for a cut edge, an offset shadow and two screens.
export const print = `
uniform vec4 setLight, clock;

vec2 handheld(vec2 p){
  float t=clock.y;
  float row=floor(p.y*471.);
  float field=floor(t*30.);
  float line=hash(vec2(row,field))-.5;
  float bank=.011*sin(t*1.9)+.007*sin(t*2.44)+.003*cos(5.84*t);
  float zoom=1.-.03*(.56+.37*sin(t*1.93)+.067*cos(6.8*t));
  vec2 off=vec2(.009*sin(t*2.01)+.003*sin(t*7.3),.005*cos(t*2.74)+.002*sin(t*5.6));
  vec2 ray=zoom*rotate(p,bank)+off;
  // A thin line at the foot of the picture slips sideways when a head
  // switches. Anchor the roll to the frame to keep it playable.
  float jump=1.-smoothstep(.001,.008,abs(p.y+.469-.007*sin(t*3.)));
  ray.x+=(.00063+.009*jump)*line;
  return ray;
}

float digit(vec2 p,int d){
  const int display[10]=int[10](119,36,93,109,46,107,123,37,127,111);
  int bits=display[d];
  vec2 g=floor(p);
  int bar=int(g.y==.0 ? 0 : g.y==3. ? 3 : g.y==6. ? 6 :
    (g.x==.0 ? 1 : 2)+(g.y>3. ? 3 : 0));
  bool ink=g.y==.0 || g.y==3. || g.y==6. || g.x==.0 || g.x==3.;
  return g.x>=.0 && g.x<4. && g.y>=.0 && g.y<7. && ink && ((bits>>bar)&1)==1 ? 1.:0.;
}
float tapeTime(vec2 p){
  if(p.x<.0||p.y<.0||p.x>=33.||p.y>=7.)return .0;
  int frames=int(floor(clock.y*30.));
  int value=frames/1800%100;
  if(p.x>=24.){value=frames%30;p.x-=24.;}
  else if(p.x>=12.){value=frames/30%60;p.x-=12.;}
  if(p.x>=10.)return (p.x<11.&&(floor(p.y)==2.||floor(p.y)==4.))?1.:.0;
  if(p.x>=5.)return digit(p-vec2(5.,0.),value%10);
  return digit(p,value/10);
}
vec3 camcorder(vec2 q,vec2 st,vec3 c,vec3 glow){
  float t=clock.y;
  float a=clock.w;
  vec2 gate=q*vec2(1./a,1.);
  // Lower bandwidth on chroma than luma. Sample a displaced, blurred
  // colour field and mix back into the sharp luminance at the lens.
  vec2 dv=vec2(.0037+.0018*sin(11.*q.y+2.*t),.00032)/frame.zw;
  vec3 chroma=texture(midGlow,fold(st-dv)).rgb;
  vec3 lag=pow(film(chroma*grade.x),vec3(.45455));
  float luma=lightness(c);
  c+=((lag-lightness(lag))-(c-luma))*.37;
  float halation=max(0.,glow.r-.116);
  c+=vec3(.072,.026,.009)*min(1.,halation);
  vec2 cell=floor(q*vec2(830.,477.));
  float field=floor(t*30.);
  float noise=hash(cell+field)-.5;
  float row=hash(vec2(cell.y,field));
  float comb=sin((q.y+.5)*1498.48+field*3.14159);
  float pickup=pow(row,58.)*(.75+.25*comb)*smoothstep(.83,.992,hash(vec2(floor(q.x*7.),field+cell.y)));
  c=c*vec3(1.,.972,.958)+vec3(.031,.016,.022);
  c+=noise*(.044+.06*(1.-luma))+.023*(row-.5)+.012*comb+pickup*.16;
  float lightLeak=exp(-9.1*(gate.x+.5))*(.57+.43*sin(2.54*t+9.*gate.y));
  c+=vec3(1.,.23,.04)*lightLeak*(setLight.x<1.5 ? .26 : .08);
  vec2 radius=abs(gate);
  float edge=length(max(radius-vec2(.458),vec2(.0)));
  c*=1.-.93*smoothstep(.036,.045,edge);
  // A recording counter on the exposed border, in elapsed song time.
  vec2 pos=vec2(gate.x+.045-.5,.453-gate.y);
  vec2 px=vec2(pos.x*a,pos.y)/.00303+vec2(33.,0.);
  if(a>1.02 && px.x>-1. && px.x<37. && px.y>-1. && px.y<8.) {
    float stamp=tapeTime(px);
    float shadow=tapeTime(px-vec2(.58,.69));
    c=mix(c,vec3(.034,.011,.015),.62*shadow);
    c=mix(c,vec3(.99,.91,.726),stamp*.84);
  }
  return clamp(c,0.,1.);
}

float matte(vec2 st,vec2 delta){
  return smoothstep(.8,.99,texture(source,fold(st+delta/frame.zw)).a);
}
vec3 pasteUp(vec2 q,vec2 st,vec3 c,float alpha){
  vec2 uv=q*vec2(1.,1.06);
  float grain=hash(floor(uv*581.))-.5;
  float subject=smoothstep(.7,.96,alpha);
  float outside=.0;
  float r=.006+.001*grain;
  for(int i=0;i<8;i++){
    float phi=.785398*float(i);
    vec2 offset=vec2(cos(phi),sin(phi))*r;
    outside=max(outside,matte(st,offset));
  }
  float carbon=matte(st,vec2(-.009,.014));
  float blue=matte(st,vec2(.013,.003));
  float warm=matte(st,vec2(-.012,-.002));
  vec3 paper=vec3(.98,.96,.86);
  vec3 ink=vec3(.034,.028,.068);
  vec3 edge=mix(c,ink,carbon*.91);
  edge=mix(edge,vec3(.097,.147,.922),blue*.82);
  edge=mix(edge,vec3(1.,.146,.087),warm*.8);
  edge=mix(edge,paper,outside*.99);
  float l=clamp(lightness(c),.0,1.);
  vec3 tiled=mix(ink,paper,smoothstep(.16,.82,l));
  float dots=screenDots(q*min(142.,resolution.y*.155),.46,max(.0,1.-l));
  tiled*=.86+.29*(1.-dots);
  vec3 photo=mix(tiled,c,.66)+grain*.097;
  photo=mix(photo,ink,dots*.4*(1.-l));
  float middle=1.-smoothstep(.272,.346,q.y);
  return mix(c,mix(edge,photo,subject),.23+.77*middle);
}
`;
