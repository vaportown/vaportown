import type { WebGLProgramParametersWithUniforms } from "three";

// Evaluate the metric change of the rendered surface itself. Both
// points live in the same model units, before studio and camera scaling.
// The short principal stretch catches a buckle hidden by simultaneous
// shear. Projected grain lengths distinguish a horizontal fold across
// the abdomen from a vertical fold gathered into a waistband.
export function clothLoad(shader:WebGLProgramParametersWithUniforms) {
  shader.vertexShader="varying vec3 loadedCloth;\n"+shader.vertexShader.replace(
    "#include <project_vertex>","loadedCloth=transformed;\n#include <project_vertex>");
  shader.fragmentShader=`
    varying vec3 loadedCloth;
    float yarnRatio(vec3 moved,vec3 rested) {
      return sqrt(clamp(dot(moved,moved)/max(1.e-19,dot(rested,rested)),.0625,4.));
    }
    vec4 clothStrain(vec3 point,float preload) {
      vec3 r=1000.*dFdx(point),s=1000.*dFdy(point);
      vec3 a=1000.*dFdx(loadedCloth),b=1000.*dFdy(loadedCloth);
      float rr=dot(r,r),ss=dot(s,s),rs=dot(r,s);
      float aa=dot(a,a),bb=dot(b,b),ab=dot(a,b);
      float det=max(1.e-20,rr*ss-rs*rs);
      float halfTrace=.5*(ss*aa+rr*bb-2.*rs*ab)/det;
      float area=max(0.,aa*bb-ab*ab)/det;
      float shortAxis=sqrt(max(0.,halfTrace-sqrt(max(0.,halfTrace*halfTrace-area))));
      // Intersect the patch with a horizontal plane for its cross-grain,
      // then follow the perpendicular direction on the resting tangent.
      vec3 restCourse=r*s.y-s*r.y;
      vec3 course=a*s.y-b*r.y;
      float u=dot(s,restCourse),v=dot(r,restCourse);
      vec3 restWale=r*u-s*v;
      vec3 wale=a*u-b*v;
      float height=yarnRatio(wale,restWale);
      float width=yarnRatio(course,restCourse);
      float shear=dot(course,wale)*inversesqrt(max(1.e-33,dot(course,course)*dot(wale,wale)));
      float valid=smoothstep(1.e-8,9.e-6,dot(restCourse,restCourse));
      float shortfall=1.-shortAxis*(1.+.41*preload);
      return clamp(vec4(shortfall,1.-height*(1.+.42*preload),1.-width*(1.+preload),shear)*valid,-.58,.68);
    }
  `+shader.fragmentShader;
}


// Bound split hem, a separate elastic strip and two narrower side
// panels on the running shorts. The vertical channels terminate in
// the side seam. Keep the elastic and the two hems opaque.
export const runningFinish=`
  float fineGauge=1.-smoothstep(.002,.007,fwidth(y));
  float sideHeight=abs(panel.z-.021-.035*cos((y-.711)*7.72));
  float sideGap=sideHeight-.042-.014*smoothstep(.698,.884,y);
  float sideCover=smoothstep(.093,.151,x);
  float back=1.-smoothstep(-.052,.005,panel.z);
  float beltY=.971+.012*smoothstep(.064,.174,x)-.008*back;
  float cut=y-beltY;
  float edgeAA=clamp(pixel,.00017,.0044);
  float band=smoothstep(-edgeAA,edgeAA,cut);
  float flank=(1.-smoothstep(-edgeAA,edgeAA,sideGap))*sideCover*(1.-band);
  float sideLine=abs(sideGap)+.02*(1.-sideCover)+max(0.,cut);
  float yoke=abs(y-.888-.146*x)+.04*(1.-back);
  float join=min(abs(cut),min(yoke,sideLine));
  float seam=exp(-pow(join/(.00084+edgeAA),2.));
  float piping=exp(-pow(abs(join-.0031)/(.00065+edgeAA),2.));
  float hemStitch=exp(-pow(abs(hem-.019)/(.00057+edgeAA),2.));
  float phase=materialPanel.x*2017.+materialPanel.y*1493.;
  float sewing=.69+.31*sin(phase)*(1.-smoothstep(1.,4.,fwidth(phase)));
  // Use the angle around the waist as the elastic course coordinate.
  // Filter each rib against its projected wavelength at steep angles.
  float around=atan(panel.x,panel.z-.025);
  float columns=around*318.+.7*sin(29.*around);
  float rows=938.*cut+1.82*panel.z;
  float pleat=sin(columns)*(1.-smoothstep(.74,2.8,fwidth(columns)));
  float narrow=sin(rows)*(1.-smoothstep(.64,2.8,fwidth(rows)));
  float rib=band*(.46*pleat+.37*narrow);
  float press=.0069-.0016*cos(around*2.);
  float topHem=1.036-.006*smoothstep(.056,.177,x)+.006*back;
  float hemDistance=abs(y-topHem+press);
  float casing=exp(-pow(hemDistance/(.00083+edgeAA),2.))*band;
  float rise=exp(-pow(abs(hem-.005)/.005,2.));
  float kneeFold=exp(-pow(abs(y-.84)/.079,2.));
  float stretch=smoothstep(.026,.31,yarnLoad.x);
  float crease=156.*y+(.251-.31*back)*x*137.+1.97*sin(19.*x+9.*panel.z);
  float gather=kneeFold*stretch*(1.-.87*back)*(.49+.51*sin(67.*x+13.*y));
  float buckle=fineGauge*gather*(sin(crease)+.37*sin(1.96*crease+1.41));
  float height=.00044*piping-.00046*seam+.00017*hemStitch*sewing
    +.00086*rise+.000115*rib+.00155*buckle-.00028*casing;
  finishYarn.y+=height;
  fabric*=1.-.24*band-.179*flank-.219*seam+.096*piping*sewing
    +.147*hemStitch*sewing+.083*rise+.047*rib+.116*buckle-.135*casing*sewing;
`;
