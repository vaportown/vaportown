import { MathUtils, type Vector3, type Vector4, type WebGLProgramParametersWithUniforms } from "three";

const cap={
  centre:.0025,bulge:1.94,spread:1.5,width:.013,softWidth:.003,
  sideLo:.098,sideHi:.148,neckLo:.073,neckHi:.101,reach:.65,
  crest:1.409,fade:1.48,end:1.533,
};
const f=(x:number)=>String(x).replace(/^0\./,".");

// Only the top of a strap or the neighbouring skin touches a chain.
// At this height the bridge is at full load and the rib term is zero.
// Keep its restoring lobes, including their sign at the cut edge.
export function crestPressure(p:Vector3,d:number,fit:Vector4,drive:Vector3) {
  if(fit.x<=0 || p.y<cap.crest || p.y>=cap.end || Math.abs(d)>=.074) return 0;
  const {smoothstep,lerp}=MathUtils;
  const x=Math.abs(p.x),side=smoothstep(x,cap.sideLo,cap.sideHi);
  const clavicle=1-smoothstep(x,cap.neckLo,cap.neckHi);
  const pull=Math.min(1,drive.z+cap.reach*drive.y);
  const hollow=(p.y-1.311)/.047;
  const depth=.16+.26*fit.x+.32+lerp(.25+.95*fit.z,.79,clavicle)
    +pull*lerp(.46,1.44,side)*(1-.69)+.33*Math.exp(-hollow*hollow)*side;
  const t=(d-cap.centre)/(cap.width+cap.softWidth*fit.w);
  const a=(t-cap.bulge)/cap.spread,b=(t+cap.bulge)/cap.spread;
  const ribbon=Math.exp(-t*t)-(Math.exp(-a*a)+Math.exp(-b*b))/3;
  return .001*(1-smoothstep(p.y,cap.fade,cap.end))*depth*ribbon;
}

export const pressureGLSL=`
    uniform vec4 elasticFit;
    float ribbon(float d,float span) {
      float t=(d-${f(cap.centre)})/span;
      vec2 q=(vec2(t)+vec2(-${f(cap.bulge)},${f(cap.bulge)}))/${f(cap.spread)};
      return exp(-t*t)-(exp(-q.x*q.x)+exp(-q.y*q.y))/3.;
    }
    float indentation(vec3 p,vec2 d) {
      float x=abs(p.x),h=p.y;
      float soft=elasticFit.w;
      if(elasticFit.x>0. && h>1.079 && h<1.538 && abs(d.x)<.074) {
        // A raised arm pulls the lateral tape taut. The back of the
        // neckline follows the collar even in a neutral pose.
        vec3 drive=bladeDrive[p.x>0.?0:1];
        float bridge=smoothstep(1.326,${f(cap.crest)},h);
        float side=smoothstep(${f(cap.sideLo)},${f(cap.sideHi)},x);
        float pull=min(1.,drive.z+${f(cap.reach)}*drive.y);
        float clavicle=1.-smoothstep(${f(cap.neckLo)},${f(cap.neckHi)},x);
        float hollow=exp(-pow(abs(h-1.311)/.047,2.))*side;
        float rib=1.-smoothstep(1.211,1.247,h);
        float depth=.16+.26*elasticFit.x+.32*bridge;
        depth+=bridge*mix(.25+.95*elasticFit.z,.79,clavicle);
        depth+=pull*mix(.46,1.44,side)*(1.-.69*bridge)+.33*hollow;
        depth=mix(depth,.31+.66*drive.y+.31*soft,rib);
        float gate=smoothstep(1.079,1.143,h)*(1.-smoothstep(${f(cap.fade)},${f(cap.end)},h));
        return .001*gate*depth*ribbon(d.x,${f(cap.width)}+${f(cap.softWidth)}*soft);
      }
      if(elasticFit.y>0. && h>.56 && h<1.131 && abs(d.y)<.075) {
        float belt=smoothstep(.89,.978,h);
        float grip=mix(.68,.43,belt)+.22*soft;
        float gate=smoothstep(.56,.621,h)*(1.-smoothstep(1.074,1.13,h));
        return .001*gate*grip*ribbon(d.y,.015+.004*soft);
      }
      return 0.;
    }
`;

// Approximate the short-range indentation under a binding separately
// from the broad shaping under a support top. d is distance into the
// garment in its graded cut. Material at the sides of a narrow elastic
// strip rises as the middle compresses. The two return lobes integrate
// to the missing area on a flat section.
export function elasticContact(shader:WebGLProgramParametersWithUniforms,band:{value:Vector4},legs=false) {
  shader.uniforms.elasticFit=band;
  shader.vertexShader=shader.vertexShader.replace("void main() {",`
    varying float elasticIndent;
    ${pressureGLSL}
    void main() {`).replace("#include <begin_vertex>",`#include <begin_vertex>
      elasticIndent=indentation(position,baseCut);
      transformed-=normal*elasticIndent;`);
  if(legs) shader.vertexShader=shader.vertexShader.replace("#include <project_vertex>",`
    if(elasticFit.y>0. && position.y>.53 && position.y<.78 && abs(baseCut.y)<.075) {
      // Carry part of the squeeze through the deep knee fold. The
      // normal offset applied in the bind frame flattens along with
      // the calf. The rest acts across the fabric in the posed frame.
      float closed=foldedLeg[position.x>0. ? 1 : 0][0].w;
      float press=1.-(position.x>0. ? hipRoll.z : hipRoll.w);
      float rear=1.-smoothstep(.006,.076,position.z);
      float inside=1.-smoothstep(.068,.142,abs(position.x));
      float release=smoothstep(.53,.596,position.y)*(1.-smoothstep(.712,.78,position.y));
      float load=max(closed,.65*press)*rear*(.00077+.00137*inside)*release*ribbon(baseCut.y,.017);
      transformed-=normalize(objectNormal)*load;
      elasticIndent+=load;
    }
    #include <project_vertex>`);
}
