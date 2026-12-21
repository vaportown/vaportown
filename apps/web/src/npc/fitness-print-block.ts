import { CanvasTexture, RepeatWrapping } from "three";
import { solidPrint } from "./fitness-print-book";
import { garden } from "./fitness-print-botany";
import { dye } from "./fitness-print-dye";
import { checks } from "./fitness-print-geometry";
import { printPen } from "./fitness-print-pen";
import { symbols } from "./fitness-print-symbols";

export function block(id:number,seed:number,size=512) {
  if(!Number.isInteger(id) || id<=0 || id>=solidPrint) throw RangeError("Unknown repeat block");
  const surface=document.createElement("canvas");
  surface.width=surface.height=size;
  const c=surface.getContext("2d",{alpha:false})!;
  const pen=printPen(c,seed*187+id);
  pen.seed=seed;
  if(id<=24) checks(id,pen);
  else if(id<=36) garden(id,pen);
  else if(id<=52) dye(id,pen);
  else symbols(id,pen);
  return surface;
}

// Coordinates, finishes and inks live on the garment, so every material
// with the same block can share a single mip pyramid across the lineup.
const cache=new Map<number,CanvasTexture>();
export function printBlock(id:number,seed:number) {
  if(!id || id===solidPrint || typeof document==="undefined") return null;
  const k=id*16+seed;
  let image=cache.get(k);
  if(image) cache.delete(k);
  else {
    image=new CanvasTexture(block(id,seed));
    image.flipY=false;
    image.wrapS=image.wrapT=RepeatWrapping;
    image.anisotropy=8;
    image.name=`Fabric repeat ${id}.${seed}`;
    if(cache.size>=27) {
      const oldest=cache.keys().next().value!;
      cache.get(oldest)!.dispose();
      cache.delete(oldest);
    }
  }
  cache.set(k,image);
  return image;
}
