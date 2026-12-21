import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector2, Vector3,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { fabrics } from "./fitness-fabric-presets";

const size=128,tau=Math.PI*2;
const maps=new Map<number,DataTexture>();
const f=(x:number)=>x-Math.floor(x);
const wave=(x:number)=>Math.cos(x*tau);
const fade=(x:number)=>x*x*(3-2*x);
const byte=(v:number)=>Math.max(0,Math.min(255,Math.round(255*(.5+v))));

// Four 6.4 mm squares per ripstop tile. Centre the two reinforcing
// threads on texels, 0.6 mm apart, with a filtered edge on each side.
// The same tile supplies dye, thickness and roughness at every scale.
const stripe=Float32Array.from({length:size},(_,i)=>{
  const x=Math.abs(f(4*(i+.5)/size+.5)-.5);
  return Math.exp(-(((x-.046875)/.0275)**2));
});

// Periodic value noise keeps slubs and pile continuous at tile boundaries.
function hash(x:number,y:number) {
  let i=Math.imul(x,0x1f1f1f1f)^Math.imul(y,0x6c8e9cf5);
  i=Math.imul(i^(i>>>16),0x45d9f3b);
  return ((i^(i>>>16))>>>0)/2147483648-1;
}
function noise(x:number,y:number,u:number,v:number) {
  const i=Math.floor(x*u),j=Math.floor(y*v);
  const a=(i+1)%u,b=(j+1)%v;
  const s=fade(f(x*u)),t=fade(f(y*v));
  return (hash(i,j)*(1-s)+hash(a,j)*s)*(1-t)+(hash(i,b)*(1-s)+hash(a,b)*s)*t;
}
function pebble(x:number,y:number) {
  const n=21,i=Math.floor(x*n),j=Math.floor(y*n);
  let first=4,second=4;
  for(let a=i-1;a<=i+1;a++) for(let b=j-1;b<=j+1;b++) {
    const u=(n+a)%n,v=(n+b)%n;
    const dx=x*n-a-.5+.41*hash(u,v);
    const dy=y*n-b-.5+.41*hash(v+37,u+13);
    const d=dx*dx+dy*dy;
    if(d<first) {second=first;first=d;}
    else if(d<second) second=d;
  }
  return Math.min(.55,1.87*(second-first))-.31;
}

// One shared mipmapped sample per material. Store dye variation, yarn
// height, roughness variation and low-frequency nap in linear channels.
// Trilinear filtering integrates unresolved fibres as the camera recedes.
export function fabricMap(id:number) {
  const previous=maps.get(id);
  if(previous) return previous;
  const settings=fabrics[id];
  if(!settings) throw RangeError("Unknown fabric");
  const data=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
    const x=(i+.5)/size,y=(j+.5)/size;
    const dust=hash(i+5,j+43);
    const long=noise(x,y,48,4),short=noise(x,y,3,44);
    const clump=noise(x,y,9,11);
    const plain=wave(x*22)*wave(y*22);
    let relief=.30*plain+.12*dust;
    let dye=.15*dust+.09*(long+short);
    let rough=.18*dust+.07*clump;
    switch(id) {
      case 0: // plain cotton
        relief+=.12*(wave(44*x)+wave(44*y));
        dye+=.20*plain;
        break;
      case 1: // five-end satin
        relief=.21*wave(40*x)+.14*wave(8*x+16*y);
        dye=.09*long+.05*dust;
        break;
      case 2: // mesh loops around a backed opening
        relief=.17*wave(30*y)+.17*wave(24*x+.23*wave(12*y));
        dye+=.084*wave(12*y);
        break;
      case 3: // fine voile
        relief=.16*(wave(34*y)+wave(34*x));
        dye=.10*dust+.06*plain;
        break;
      case 4: // two-over-two twill
        relief=.31*wave(22*x+22*y)+.16*plain;
        dye+=.38*relief;
        break;
      case 5: // long flax slubs
        relief=.19*plain+.15*(long+short)+.11*dust;
        dye+=.23*long+.19*short;
        break;
      case 6: { // paired reinforcement threads
        const rail=Math.max(stripe[i]!,stripe[j]!);
        relief=.091*plain+.386*rail-.069;
        dye=.094*dust-.204*rail+.037;
        rough=.08*clump-.126*rail;
        break;
      }
      case 7: { // heathered herringbone
        const turn=2*Math.abs(f(4*x)-.5);
        relief=.23*wave(16*y-3*turn)+.19*dust;
        dye+=.26*clump+.31*relief;
        break;
      }
      case 8: { // three warp floats and one pale weft
        const float=.5+.5*wave(19*x-19*y+.12*long);
        const pick=Math.pow(float,2.74)-.335;
        relief=.24*wave(19*x-19*y+.07*clump)+.19*wave(38*x)+.12*dust;
        dye=.51*pick+.25*long+.23*dust;
        break;
      }
      case 9: // double knit
        relief=.19*wave(23*x+.25*wave(22*y))+.18*wave(36*y);
        dye=.14*short+.09*dust;
        break;
      case 10: { // raised ribs with recessed courses
        const rib=wave(14*x+.043*clump);
        relief=.35*rib+.11*wave(28*x)*wave(33*y)+.06*dust;
        dye+=.24*rib;
        break;
      }
      case 11: // brushed pile
        relief=.29*noise(x,y,37,29)+.19*clump+.19*dust;
        dye=.32*dust+.13*clump+.23*relief;
        rough=.21*clump+.23*dust;
        break;
      case 12: // paired interlock stitches
        relief=.25*wave(24*x+.24*wave(23*y))+.18*wave(46*y-.2*wave(12*x));
        dye+=.22*relief;
        break;
      case 13: // narrow nylon wales
        relief=.23*wave(39*x+.12*wave(26*y));
        dye=.084*long+.074*dust;
        break;
      case 14: { // rounded corduroy ribs, short pile
        const nap=Math.sqrt(.5+.5*wave(12*x+.028*clump))-.638;
        relief=.86*nap+.11*dust;
        dye=.64*nap+.16*long+.16*dust;
        rough=.38*nap+.17*dust;
        break;
      }
      case 15: // velvet nap
        relief=.23*dust+.17*noise(x,y,32,19);
        dye=.26*dust+.23*clump;
        rough=.19*long+.18*clump;
        break;
      case 16: { // pebbled hide
        const grain=pebble(x,y);
        relief=1.15*grain+.14*clump+.12*dust;
        dye=.24*grain+.1*dust+.08*clump;
        rough=.33*grain+.13*clump+.13*dust;
        break;
      }
      case 17: // crosswise taffeta ribs
        relief=.28*wave(35*y+.039*long)+.14*plain;
        dye=.12*short+.08*dust;
        break;
      case 18: { // crinkled chiffon, paired S and Z twists
        const turn=wave(9*x)*wave(9*y);
        relief=.14*wave(36*x+.21*turn)+.147*wave(36*y-.21*turn)+.097*clump;
        dye=.114*turn+.09*dust+.07*long;
        rough=.12*turn+.14*dust;
        break;
      }
      case 19: { // satin face with a narrow, long float
        const satin=wave(42*x+.041*clump);
        relief=.17*satin+.065*wave(6*x+18*y);
        dye=.09*long+.03*dust-.054*satin;
        rough=.06*wave(6*x+18*y)+.1*long;
        break;
      }
      case 20: { // sparse, taut organza grid
        const crossing=wave(26*x)*wave(26*y);
        relief=.18*crossing+.12*(wave(26*x)+wave(26*y));
        dye=.26*crossing+.09*long+.04*dust;
        rough=.19*crossing+.11*dust;
        break;
      }
      case 21: { // paired flax warp on either side of the weft
        const warp=wave(16*x+.12*wave(7*y)+.04*long);
        const weft=wave(14*y+.048*short);
        const slub=.24*long+.21*short;
        relief=.215*warp+.157*weft+.31*slub+.054*dust;
        dye=.136*(warp+weft)+slub;
        rough=.31*slub+.24*dust;
        break;
      }
      case 22: { // glaze gathers along the compressed grain of a hide
        const leather=pebble(y,x);
        relief=.81*leather+.105*clump+.056*dust;
        dye=.41*leather+.119*clump;
        rough=.38*leather-.15*clump+.04*dust;
        break;
      }
      case 23: { // fine suede fibres with a brushed direction
        const raised=noise(x,y,17,23);
        relief=.24*dust+.19*raised;
        dye=.245*dust+.21*raised+.094*long+.133*clump;
        rough=.23*dust+.201*raised;
        break;
      }
      case 24: { // supplementary brocade weft
        const scroll=wave(4*y+.35*wave(3*x))*.79+.28*wave(6*x);
        const raised=fade(Math.min(1,Math.max(0,.32+.94*scroll)));
        relief=.39*(raised-.44)+.21*wave(32*y+.12*long);
        dye=.46*(raised-.44)+.068*long+.09*dust;
        rough=-.29*(raised-.44)+.091*dust;
        break;
      }
      case 25: { // lightly embossed film
        const ripple=noise(x,y,21,17);
        relief=.19*ripple+.045*plain+.076*clump;
        dye=.046*ripple+.021*dust+.013*clump;
        rough=.051*ripple+.064*clump;
        break;
      }
      case 26: { // flat reflective ribbons pass over two yarns
        const ribbon=wave(26*x+.062*long);
        relief=.21*ribbon+.19*wave(13*y-13*x);
        dye=.147*ribbon+.093*long+.13*dust;
        rough=-.313*ribbon+.087*dust;
        break;
      }
      case 27: { // paired canvas threads
        const basket=wave(12*x)*wave(12*y);
        relief=.24*basket+.152*(wave(24*x)+wave(24*y))+.079*dust;
        dye=.21*basket+.14*dust+.11*(long+short);
        break;
      }
      case 28: { // irregular pebbling from twisted yarn
        const twisted=noise(x,y,31,37);
        relief=.227*twisted+.19*wave(21*y+.51*long)+.089*dust;
        dye=.24*twisted+.17*dust+.069*short;
        rough=.25*twisted+.21*dust;
        break;
      }
      case 29: { // six-petal lace over a diamond ground
        const u=f(2*x+.5*Math.floor(2*y))-.5,v=f(2*y)-.5;
        const r=Math.hypot(u,v),petal=.251+.106*Math.cos(6*Math.atan2(v,u));
        const edge=Math.min(Math.abs(r-petal),Math.abs(r-.083));
        const flower=Math.exp(-((edge/.029)**2));
        const net=Math.pow(.5+.5*Math.max(wave(12*x-12*y),wave(12*x+12*y)),4);
        relief=.53*flower+.31*net-.245+.08*dust;
        dye=.48*flower+.19*net-.164+.08*long;
        rough=-.172*flower+.13*dust;
        break;
      }
      case 30: { // two raised ropes twist through a stockinette ground
        const cable=wave(2*y),cross=Math.sin(2*tau*y);
        const a=wave(3*x+.215*cable),b=wave(3*x-.215*cable);
        const knit=wave(27*y+1.8*Math.abs(f(21*x)-.5));
        const rope=Math.max(a+.266*cross,b-.266*cross);
        relief=.309*(rope-.37)+.132*knit+.09*dust;
        dye=.28*(rope-.37)+.113*long+.156*dust;
        rough=.134*knit-.21*(rope-.37)+.16*dust;
        break;
      }
      case 31: { // cut silk pile
        const pile=noise(x,y,43,17);
        relief=.141*pile+.24*dust;
        dye=.231*dust+.158*pile+.109*long;
        rough=.193*long+.162*pile;
        break;
      }
      case 32: { // alternating fields of tightly twisted silk
        const twist=.21*wave(10*x+10*y);
        relief=.18*wave(30*x+twist)+.19*wave(30*y-twist)+.061*dust;
        dye=.32*twist+.114*dust+.078*(long+short);
        rough=.19*dust+.42*twist;
        break;
      }
      case 33: { // reverse the warp and weft faces within the repeat
        const lozenge=wave(4*x-2*y)*wave(4*x+2*y);
        const exposed=fade(Math.min(1,Math.max(0,.5+1.14*lozenge)));
        const floats=(1-exposed)*wave(30*x)+exposed*wave(26*y);
        relief=.235*floats+.229*lozenge+.051*dust;
        dye=.271*lozenge+.118*floats+.07*dust;
        rough=.279*lozenge+.077*dust;
        break;
      }
      case 34: { // nylon facing bonded to a closed-cell sheet
        relief=.142*wave(29*x+.16*wave(21*y))+.11*wave(42*y)+.064*dust;
        dye=.059*dust+.034*clump+.096*relief;
        rough=.108*dust+.064*short;
        break;
      }
      case 35: { // staggered, inclined rows of rings
        let surface=-.5;
        for(const side of [-1,1]) {
          const u=f(6*x+.25*side)-.5,v=f(4*y+.25*side)-.5;
          const radius=Math.hypot(1.09*u,1.56*v);
          const wire=(radius-.417)/.122;
          if(Math.abs(wire)<1)
            surface=Math.max(surface,.377*Math.sqrt(1-wire*wire)+.51*side*v-.049);
        }
        relief=surface;
        dye=.71*surface+.04*dust;
        rough=.093*dust-.294*surface;
        break;
      }
    }
    const k=(i+j*size)*4;
    data[k]=byte(dye);
    data[k+1]=byte(relief);
    data[k+2]=byte(rough);
    data[k+3]=byte(.39*clump+.24*noise(x,y,16,8));
  }
  const map=new DataTexture(data,size,size);
  map.name=settings.name;
  map.wrapS=map.wrapT=RepeatWrapping;
  map.magFilter=LinearFilter;
  map.minFilter=LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.needsUpdate=true;
  maps.set(id,map);
  return map;
}

const spectra=new Map<number,Vector3>();

// The second moment of the height spectrum is the covariance of
// its spatial derivative divided by the height variance. Recover it
// from the periodic tile, including the diagonal direction of a twill.
export function fabricMoment(id:number) {
  const saved=spectra.get(id);
  if(saved) return saved;
  const data=fabricMap(id).image.data! as Uint8Array;
  const mask=size-1;
  let sum=0,square=0,xx=0,xy=0,yy=0;
  const height=(x:number,y:number)=>data[((y&mask)*size+(x&mask))*4+1]!;
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const h=height(x,y);
    sum+=h;square+=h*h;
    const u=(8*(height(x+1,y)-height(x-1,y))+height(x-2,y)-height(x+2,y))/12;
    const v=(8*(height(x,y+1)-height(x,y-1))+height(x,y-2)-height(x,y+2))/12;
    xx+=u*u;xy+=u*v;yy+=v*v;
  }
  const scale=(size/tau)**2/Math.max(1,square-(sum/size)**2);
  const moment=new Vector3(xx,xy,yy).multiplyScalar(scale);
  spectra.set(id,moment);
  return moment;
}


export function clothGrain() {
  let index=0;
  const threadMap={value:null as DataTexture|null};
  const gauge={value:new Vector2()};
  function set(id:number) {
    index=id;
    const f=fabrics[id]!;
    gauge.value.set(1/f.tile,f.height);
    if(threadMap.value) threadMap.value=fabricMap(id);
  }
  return {
    set,
    shader(shader:WebGLProgramParametersWithUniforms) {
      threadMap.value=fabricMap(index);
      set(index);
      Object.assign(shader.uniforms,{threadMap,gauge});
      shader.fragmentShader=`
        uniform sampler2D threadMap;
        uniform vec2 gauge;
        // Return dye multiplier, relief in metres and roughness change.
        vec3 sampleWeave(sampler2D yarnTile,vec2 rate,vec2 metres,float style,float incidence) {
          vec2 at=metres*rate.x;
          vec4 fine=texture2D(yarnTile,at)-.5;
          float wide=texture2D(yarnTile,mat2(.211,.086,-.086,.211)*at).w-.5;
          float nap=.32*fine.w+.68*wide;
          float grazing=pow(1.-clamp(incidence,0.,1.),2.);
          float dye=1.+.72*fine.x+.117*nap;
          if(style==8.) dye+=.23*nap+.09*grazing;
          if(style==11.) dye+=.32*nap;
          if(style==14.) dye+=.46*fine.y+.22*nap;
          if(style==15.) dye*=.69+.41*nap+.41*grazing;
          if(style==16. || style==22.) dye*=.78+.22*nap+.11*grazing;
          if(style==23.) dye*=.898+.29*nap+.162*grazing;
          if(style==30.) dye+=.4*fine.y+.16*nap;
          if(style==31.) dye*=.684+.28*nap+.55*grazing;
          return vec3(max(.28,dye),rate.y*fine.y,.21*fine.z);
        }
        vec3 clothSurface(vec2 metres,float style,float incidence) {
          return sampleWeave(threadMap,gauge,metres,style,incidence);
        }
        // On open structures the height tile doubles as a fibre mask.
        // While individual openings are resolved keep their boundaries.
        // At distance preserve the average area occupied by the yarn.
        float sheetAlpha(vec2 metres,float style,float fill,float cosine) {
          if(fill>=1.) return 1.;
          vec2 chart=metres*gauge.x;
          vec4 fibre=texture2D(threadMap,chart);
          float fine=1.-smoothstep(.035,.117,max(length(dFdx(chart)),length(dFdy(chart))));
          float line=fill;
          if(style==2.) {
            vec2 cell=fract(metres*106.)-.5;
            line=smoothstep(.222,.32,length(cell));
          }
          if(style==21.) line=mix(.31,.963,smoothstep(.16,.541,fibre.g));
          if(style==29.) line=mix(.108,.978,smoothstep(.224,.526,fibre.g));
          if(style==35.) line=mix(.048,1.,smoothstep(.055,.387,fibre.g));
          float density=mix(fill,line,fine);
          return 1.-pow(max(.0001,1.-density),1./max(.36,abs(cosine)));
        }
        vec3 coatSurface(vec2 metres,vec3 p,float style,float incidence) {
          vec3 base=clothSurface(metres,style,incidence);
          // A visible reinforcement grid must stay in one panel frame.
          if(style==6.) return base;
          // Straight grain through the centre front and back. Retain
          // the shoulder pattern where the sleeve turns at the armscye.
          float centre=(1.-smoothstep(.157,.197,abs(p.x)))*smoothstep(.96,1.064,p.y);
          float u=p.x*(1.+4.1*p.x*p.x);
          float v=p.y+.022*smoothstep(1.103,1.336,p.y);
          return mix(base,clothSurface(vec2(u,v),style,incidence),centre);
        }
      `+shader.fragmentShader;
    },
  };
}
