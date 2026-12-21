import * as T from "three";
import { lashRoots } from "./fitness-lids";

// A second, low layer of short hairs under the 3-D brows. Generate the
// coverage once in arch coordinates. Minification filters the strands
// together so the arch retains its density when a face is a few pixels.
let atlas:T.DataTexture|undefined;
export function browFibres() {
  if(atlas) return atlas;
  const width=1024,height=384,rows=height/2;
  const alpha=new Uint8Array(width*height*2);
  let seed=137;
  const rand=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  for(let side=0;side<2;side++) for(let i=0;i<620;i++) {
    const u=.089+.729*rand();
    const strength=(.6+.4*rand())*T.MathUtils.smoothstep(u,.055,.16)*(1-T.MathUtils.smoothstep(u,.71,.86));
    const spread=1-.63*T.MathUtils.smoothstep(u,.48,.89);
    const root=(rand()+rand()-1)*spread*.233;
    const direction=T.MathUtils.smoothstep(u,.117,.34);
    const length=(.039+.085*rand())*(.37+.63*direction);
    const angle=(.062+.093*rand())*(1-.88*direction);
    const widthAtRoot=.47+.38*rand();
    const slope=angle-.81*root+.041*(rand()-.5);
    const curl=(.041+.047*rand())*spread;
    const n=Math.ceil(Math.hypot(length*width,(Math.abs(slope)+curl)*rows)*1.14);
    for(let k=0;k<=n;k++) {
      const t=k/n;
      const x=(u+length*t)*width;
      const y=(side+.486+root+slope*t+curl*t*(1-t))*rows;
      const radius=widthAtRoot*(1-.8*t*t);
      const value=strength*(.59-.38*t*t);
      for(let j=Math.floor(y)-1;j<=Math.ceil(y)+1;j++) for(let h=Math.floor(x)-1;h<=Math.ceil(x)+1;h++) {
        const d=(x-h)*(x-h)+(y-j)*(y-j);
        if(d>2.25) continue;
        const w=value*T.MathUtils.clamp(radius+.54-Math.sqrt(d),0,1);
        const index=(j*width+h)*2;
        alpha[index]=Math.round(alpha[index]!+(255-alpha[index]!)*w);
      }
    }
  }
  // The second channel follows the actual follicle sites before
  // deformation. Far from the camera the small shadows blend together.
  for(const {root,upper,depth} of lashRoots) {
    const u=(Number(root.x>0)+(Math.abs(root.x)-.016)/.036)*width*.5-.5;
    const v=(root.y-1.64)/.021*height-.5;
    for(let k=Math.floor(v)-9;k<=Math.ceil(v)+9;k++) for(let j=Math.floor(u)-7;j<=Math.ceil(u)+7;j++) {
      const dist=(j-u)**2+.66*(k-v)**2;
      const coverage=(.81+.17*depth)*(upper ? 1 : .75)*(.66*Math.exp(-dist/3.9)+.29*Math.exp(-dist/37));
      const at=2*(width*k+j)+1;
      alpha[at]=Math.round(alpha[at]!+(255-alpha[at]!)*coverage);
    }
  }
  atlas=new T.DataTexture(alpha,width,height,T.RGFormat);
  atlas.generateMipmaps=true;
  atlas.magFilter=T.LinearFilter;
  atlas.minFilter=T.LinearMipmapLinearFilter;
  atlas.anisotropy=4;
  atlas.needsUpdate=true;
  return atlas;
}
