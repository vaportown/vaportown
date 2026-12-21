import * as T from "three";
import { partyTone } from "./fitness-kinetic-party-color";

// A closed, one-dimensional strip drives all of the light segments in
// one material. An edit to speed or tint never rebuilds the geometry.
// Keep the emitter off the scene light list, including in crowd view.
type Strip={map:T.DataTexture;pixels:Uint8Array;step:number;color:number;pulse:number};
const strips=new WeakMap<T.Material,Strip>();
const stations=128;

export function diffuser(intensity=1) {
  const pixels=new Uint8Array(4*stations);
  const map=new T.DataTexture(pixels,stations,1,T.RGBAFormat);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=map.minFilter=T.LinearFilter;
  map.wrapS=T.RepeatWrapping;
  map.generateMipmaps=false;
  const shell=new T.MeshPhysicalMaterial({
    color:0x14151c,emissive:0xffffff,emissiveMap:map,emissiveIntensity:intensity,
    clearcoat:.46,clearcoatRoughness:.19,roughness:.345,metalness:.031,toneMapped:false,
  });
  const strip={map,pixels,step:-1,color:-1,pulse:-1};
  strips.set(shell,strip);
  shell.addEventListener("dispose",()=>{strips.delete(shell);map.dispose();});
  illuminate(shell,0,0,0);
  return shell;
}

export function illuminate(material:T.Material,color:number,pulse:number,phase:number) {
  const lamp=strips.get(material);
  if(!lamp)return;
  const step=pulse ? phase-Math.floor(phase) : 0;
  if(lamp.step===step && lamp.color===color && lamp.pulse===pulse)return;
  lamp.step=step;lamp.color=color;lamp.pulse=pulse;
  for(let i=0;i<stations;i++) {
    const rgb=partyTone(color,pulse,step,(i+.5)/stations);
    lamp.pixels[4*i]=rgb>>16;
    lamp.pixels[4*i+1]=(rgb>>8)&255;
    lamp.pixels[4*i+2]=rgb&255;
    lamp.pixels[4*i+3]=255;
  }
  lamp.map.needsUpdate=true;
}

// Remap U by physical placement, so one pulse crosses a joint between
// lenses without restarting at the start of every texture island.
export function stationU(g:T.BufferGeometry,u:(x:number,y:number,z:number,t:number)=>number) {
  const p=g.getAttribute("position"),uv=g.getAttribute("uv");
  for(let i=0;i<p.count;i++)uv.setX(i,u(p.getX(i),p.getY(i),p.getZ(i),uv.getX(i)));
  return g;
}
