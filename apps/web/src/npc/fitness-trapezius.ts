import { MathUtils } from "three";

// The clothed shoulder and a necklace resting on it share the same
// elevation above the skinned surface. Distances are in rig metres.
const x0=.134,y0=1.456,z0=.001;
const sx=.06,sy=.068,sz=.077,travel=.0073;
const {smoothstep}=MathUtils;
export function trapeziusHeight(x:number,y:number,z:number,lift:number) {
  if(!lift || x<.012 || y<1.125 || y>1.534 || x>.381) return 0;
  const gate=smoothstep(x,.012,.058)*(1-smoothstep(x,.32,.381))
    *smoothstep(y,1.125,1.196)*(1-smoothstep(y,1.473,1.534));
  const a=(x-x0)/sx,b=(y-y0)/sy,c=(z-z0)/sz;
  return gate*travel*lift*Math.exp(-a*a-b*b-c*c);
}

const literal=(v:number)=>String(v).replace(/^0\./,".");
export const trapeziusGLSL=`float trap=shoulderPatch(vec3((x-${literal(x0)})/${literal(sx)},(h-${literal(y0)})/${literal(sy)},(p.z-${literal(z0)})/${literal(sz)}));
      q.y+=trap*lift*${literal(travel)};`;
