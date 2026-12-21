import type { Profile } from "./roster";

// Match the prepared atlas columns in scripts/npc-portraits. Each tile
// blends registered features from several adult subjects. Pigmentation
// stays independent of the facial surface and the geometry shares these
// weights with the material.
export function portraitMix(p:Profile):[number,number,number] {
  const shape=[0,1,2,1,0,2,1,0][p.face]!;
  const alternative=(shape+1+(p.face%2))%3;
  if(!p.sex) {
    if(p.age===3) return [3,shape,.13];
    if(p.age===2) return [shape,3,.52];
    return [shape,alternative,p.age ? .31 : .12];
  }
  const senior=p.face===0 || p.face===5 || p.face===4 ? 7 : 6;
  if(p.age===3) return [senior,5,.24];
  if(p.age===2) return [5,senior,.26];
  // Vary the primary surface as well as the proportions. A different
  // jaw shape alone does not change how skin sits over the cheekbone.
  const primary=[4,5,6,4,5,4,6,4][p.face]!;
  if(primary===5) return [5,4,p.age ? .37 : .51];
  if(primary===6) return [4,6,p.age ? .54 : .41];
  return [4,[5,6,7][shape]!,p.age ? .29 : .14];
}

export const scanColor=`
  // Use the undeformed surface as a cylindrical coordinate chart. This
  // keeps pigmentation fixed on the eyelids and lips during articulation.
  vec2 faceUV=vec2(.104+.105*atan(browPoint.x,browPoint.z-.041),1.73-browPoint.y)/.208;
  vec2 border=min(faceUV,1.-faceUV);
  float scanWeight=smoothstep(.035,.148,min(border.x,border.y))*
     smoothstep(.075,.115,browPoint.z)*smoothstep(1.520,1.551,browPoint.y);
  vec2 atlasUv=clamp(faceUV,.005,.995);
  vec2 tileA=(vec2(mod(scanIndex.x,4.),floor(scanIndex.x*.25))+atlasUv)*vec2(.25,.5);
  vec2 tileB=(vec2(mod(scanIndex.y,4.),floor(scanIndex.y*.25))+atlasUv)*vec2(.25,.5);
  vec3 observed=mix(texture2D(scanAlbedo,tileA).rgb,texture2D(scanAlbedo,tileB).rgb,scanIndex.z);
  vec3 localRatio=exp2((observed-vec3(128./255.))*(255./57.));
  vec3 reliefMap=mix(texture2D(scanSurface,tileA).rgb,texture2D(scanSurface,tileB).rgb,scanIndex.z);
  float capturedHeight=(dot(reliefMap.gb,vec2(.60,.40))-127./255.)*(.255/457.);
  float capturedGloss=(reliefMap.b-reliefMap.g)*(255./152.);
  float fineSkin=1.-smoothstep(.005,.016,length(fwidth(faceUV)));
  float highContrast=1.-smoothstep(.002,.009,length(fwidth(faceUV)));
  vec3 localColor=localRatio*skinRatio*vec3(.962,.934,.918);
  diffuseColor.rgb=mix(diffuseColor.rgb,localColor,.86*scanWeight);
`;
