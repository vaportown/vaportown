import { Data3DTexture, LinearFilter, RedFormat } from "three";

// One anterior model for fitting the globe, refraction of the view ray,
// and transport of direct illumination. Dimensions in millimetres.
// https://doi.org/10.1111/opo.12861
const globe=12.1,limbus=5.85,radius=7.8,chamber=3.64;
const centre=Math.sqrt(globe*globe-limbus*limbus)-Math.sqrt(radius*radius-limbus*limbus);
export const eyeModel={globe,limbus,radius,centre,chamber,iris:centre+radius-chamber,eta:1/1.336};

// Rotate the light onto +X in the iris plane. Reflection in Y leaves
// the result unchanged, so store only the upper half of each slice.
// 48 x 24 x 41 bytes, shared by both eyes and all actors.
const width=48,height=width/2,slices=41,span=12,angle=Math.PI*2/3;
const pitch=span/width,density=2,step=pitch/density,scale=3;
let map:Data3DTexture|undefined;
export function irisIrradiance() {
  if(map) return map;
  const {eta}=eyeModel,bin=new Float32Array(width*height);
  const data=new Uint8Array(bin.length*slices);
  for(let k=0;k<slices;k++) {
    const theta=k*angle/(slices-1),sx=Math.sin(theta),sz=Math.cos(theta);
    bin.fill(0);
    // Forward trace equal projected areas. The incident area is
    // multiplied by cos(i) / normal.z, then split by Fresnel and
    // bilinearly deposited where the ray meets the pigment plane.
    for(let y=.5*step;y<limbus;y+=step) for(let x=-span/2+.5*step;x<limbus;x+=step) {
      const d2=x*x+y*y;
      if(d2>=limbus*limbus) continue;
      const z=Math.sqrt(radius*radius-d2),nz=z/radius;
      const c=(sx*x+sz*z)/radius;
      if(c<=0) continue;
      const t=Math.sqrt(1-eta*eta*(1-c*c)),a=(t-eta*c)/radius;
      const dz=eta*sz+a*z;
      if(dz<=0) continue;
      const travel=(z-radius+chamber)/dz;
      const u=(x-travel*(eta*sx+a*x))/pitch+height-.5;
      const v=Math.abs(y-travel*a*y)/pitch-.5;
      const i=Math.floor(u),j=Math.floor(v);
      if(i<0 || i+1>=width || j+1>=height) continue;
      const rs=(eta*c-t)/(eta*c+t),rp=(c-eta*t)/(c+eta*t);
      const flux=(1-.5*(rs*rs+rp*rp))*c/(nz*density*density);
      const b=i+Math.max(0,j)*width,h=i+(j+1)*width;
      bin[b]!+=flux*(1-u+i)*(1-v+j);
      bin[b+1]!+=flux*(u-i)*(1-v+j);
      bin[h]!+=flux*(1-u+i)*(v-j);
      bin[h+1]!+=flux*(u-i)*(v-j);
    }
    for(let j=0;j<height;j++) for(let i=0;i<width;i++) {
      const q=i+width*j;
      // Approximate an extended source with a compact reconstruction
      // filter. Reflect at the symmetry plane, not at the far edge.
      const near=j ? q-width : q,far=j+1<height ? q+width : q;
      const value=.5*bin[q]!+.125*(bin[near]!+bin[far]!+
        bin[i ? q-1 : q]!+bin[i+1<width ? q+1 : q]!);
      data[k*bin.length+q]=Math.round(255*Math.min(1,value/scale));
    }
  }
  map=new Data3DTexture(data,width,height,slices);
  map.format=RedFormat;
  map.minFilter=map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return map;
}

export const irisTransport=`
  uniform highp sampler3D irisFlux;
  vec3 lightFrame(vec3 l) {
    float r=length(l.xy);
    return vec3(r<.0001 ? vec2(1.,0.) : l.xy/r,acos(clamp(l.z,-1.,1.)));
  }
  vec2 oriented(vec3 basis,vec2 p) {
    return vec2(dot(basis.xy,p),abs(dot(vec2(-basis.y,basis.x),p)));
  }
  float beam(vec3 basis,vec2 p) {
    vec2 uv=oriented(basis,p)*vec2(1.,2.)/${span.toFixed(1)}+vec2(.5,0.);
    float slice=(basis.z*${((slices-1)/angle).toFixed(6)}+.5)/${slices.toFixed(1)};
    return ${scale.toFixed(1)}*texture(irisFlux,vec3(uv,slice)).r;
  }
`;
