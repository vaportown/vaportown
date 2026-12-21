import { type BufferGeometry, type SkinnedMesh, Vector3, Vector4, MathUtils } from "three";

// Long folds start at the closures, yoke, and sleeve head. Measure the
// change in chord lengths on those sewn pieces after dressing and arm
// rotation. A rigid turn leaves the samples unchanged. These low-frequency
// readings complement the local strain of individual shaded triangles.
export function shellLoads(mesh:SkinnedMesh,g:BufferGeometry,shirt:boolean,target:Vector4[]) {
  const cut=g.getAttribute("cutPosition"),panel=g.getAttribute("panelCut");
  function marker(x:number,y:number,z:number) {
    return {x,y,z,id:-1,error:Infinity,point:new Vector3()};
  }
  const readings=target.map(()=>[
    marker(.055,1.206,.22),marker(.063,1.236,-.117),
    marker(.186,1.297,.081),marker(.186,1.294,-.052),marker(.176,1.075,.047),
    marker(.288,1.296,.065),marker(.282,1.292,-.058),
    marker(.432,1.141,.156),marker(.447,1.146,.014),
  ]);
  for(let i=0;i<cut.count;i++) {
    const px=cut.getX(i),x=Math.abs(px),y=cut.getY(i),z=cut.getZ(i);
    if(y<.995 || y>1.397 || x<.023 || x>.49 || panel.getZ(i)<-.5) continue;
    const side=readings[Number(px>0)]!;
    const piece=Math.round(panel.getW(i)*(shirt ? 4 : 1));
    if(piece!==2 && piece!==3 && !(shirt && piece===1)) continue;
    for(let j=piece===3 ? 5 : 0;j<(piece===3 ? side.length : 5);j++) {
      const m=side[j]!;
      const d=(x-m.x)**2+3*(y-m.y)**2+.83*(z-m.z)**2;
      if(d<m.error) {
        m.id=i;
        m.error=d;
      }
    }
  }
  const pairs=[[0,2],[0,5],[1,3],[1,6],[2,4],[3,4],[5,7],[6,8]] as const;
  const loads=readings.map((points,i)=>{
    const t=target[i]!;
    t.setScalar(0);
    if(points.some(m=>m.id<0)) return;
    for(const m of points) m.point.fromBufferAttribute(cut,m.id);
    const spans=pairs.map(([i,j])=>{
      const a=points[i]!.point,b=points[j]!.point;
      const rest=a.distanceTo(b);
      return rest>.034 ? ()=>a.distanceTo(b)/rest-1 : ()=>0;
    });
    const bone=(end:string)=>mesh.skeleton.bones.find(b=>b.name===(i ? "Left" : "Right")+end)!;
    const arm=bone("Arm"),fore=bone("ForeArm"),hand=bone("Hand");
    const elbow=new Vector3(),upper=new Vector3(),lower=new Vector3();
    const blend=(a:number,t:number)=>MathUtils.clamp(
      MathUtils.lerp(spans[a]!(),spans[a+1]!(),t),-.58,.58);
    return ()=>{
      for(const m of points) mesh.getVertexPosition(m.id,m.point);
      elbow.setFromMatrixPosition(fore.matrixWorld);
      upper.setFromMatrixPosition(arm.matrixWorld).sub(elbow).normalize();
      lower.setFromMatrixPosition(hand.matrixWorld).sub(elbow).normalize();
      // A sleeve can also twist around an almost straight elbow. Do
      // not confuse that torsion with the shortened inside of a bend.
      const curl=.273*(1+upper.dot(lower));
      const twist=.147*Math.min(.49,Math.abs(spans[7]!()-spans[6]!()));
      t.set(blend(0,.57),blend(2,.57),blend(4,.5),curl+twist);
    };
  });
  return ()=>{for(const read of loads) read?.();};
}


// A compressed facing gathers into a broader wave. At a loaded
// buttonhole, a narrow pair of wrinkles follows the pull toward the
// armhole. Compute the gradient before multiplying by triangle strain.
export const panelRelief=`
  float ridgeEnvelope(float d) {
    float q=d*d;
    return (1.-1.41*q)*exp(-q);
  }
  void panelRelief(vec3 p,vec4 strain,float amount,bool shirt,bool sleeve,
                   inout vec2 slope,inout vec3 color) {
    vec4 changes=p.x<0. ? anchorLoads[0] : anchorLoads[1];
    float x=abs(p.x),y=p.y,z=p.z-.019;
    float front=smoothstep(-.047,.054,z);
    float tension=mix(changes.y,changes.x,front);
    float extension=smoothstep(.014,.422,tension+.135*changes.z);
    float buckle=smoothstep(.014,.378,-tension+.14*abs(changes.z));
    float elbow=smoothstep(.012,.423,abs(changes.w));
    float twist=clamp(changes.x-changes.y,-.48,.48);
    float lift=clamp(changes.z,-.26,.31);
    float width=shirt ? .0104 : .0151;
    float h=0.;
    if(!sleeve) {
      float side=smoothstep(.041,.132,x);
      float lateral=1.-smoothstep(.192,.297,x);
      float level=y-1.263-.326*(x-.169);
      float yoke=1.-smoothstep(.048,.155,abs(level));
      float arm=side*lateral*yoke;
      float seam=x-.196;
      float turn=level-.017+.246*seam-.042*twist;
      float fold=turn+(.517+.149*lift)*abs(z)-.024*lift;
      float fan=ridgeEnvelope(fold/(width*1.41))-.44*ridgeEnvelope((fold+.026)/width);
      float gather=ridgeEnvelope((turn-.33*z+.018*sin(11.*x-6.*y))/(width*1.58));
      h+=arm*((.00091+.0047*buckle)*fan+.00351*(.14+.86*extension)*gather);
      float belt=1.-smoothstep(.04,.113,abs(y-1.103));
      float crease=y+.32*x-.072*z+.013*sin(20.*x+14.*y)+lift*.022;
      float hem=sin(143.*crease)+.47*sin(281.*crease+1.52);
      h+=.00134*belt*(.35+.65*side)*lateral*(.35+.42*buckle+1.68*abs(lift))*hem;
      // The tension fan narrows as it approaches a buttonhole.
      // One long fold runs to the armhole, with shorter puckers at
      // adjacent closures. Do not tile an identical V on every stud.
      float opening=shirt ? .0124 : .038;
      float line=y-.114*x+.069*x*x;
      float stress=0.;
      // Add a compact contribution per stud. Selecting only the
      // closest one would introduce a step in height halfway between
      // buttons and a narrow flash in the normal as the shirt turns.
      for(int j=0;j<7;j++) {
        vec4 stud=buttons[j];
        if(stud.w<.001) continue;
        float along=abs(p.x-stud.x);
        float tilt=clamp((1.268-stud.y)*2.85,-.343,.478)+.127*lift;
        float d=line-stud.y+.11*abs(stud.x)-along*tilt;
        if(abs(d)>.063 || along>.208) continue;
        float spread=exp(-pow(abs(stud.y-1.189-.064*lift)/.064,2.));
        float reach=.058+.129*spread;
        float free=(1.-smoothstep(.47*reach,reach,along))*(1.-smoothstep(.035,.061,abs(d)));
        float curve=along*(.12*sin(29.*along+31.*stud.y)+.135*twist);
        float taper=width*(.65+2.3*along);
        float lineB=d+.003-.12*along+curve;
        float fan=.83*ridgeEnvelope((d+curve)/taper)-
          .38*ridgeEnvelope((lineB+.012+.154*along)/(taper*.76));
        stress+=fan*free*(.42+.58*spread);
      }
      float draw=front*smoothstep(opening,opening+.022,x)*(1.-smoothstep(1.27,1.394,y));
      h+=draw*(.0004+.00228*extension+.00172*buckle)*stress;
      h*=smoothstep(.936,1.032,y)*smoothstep(.011,.031,x);
    } else {
      // A flexing elbow is shorter on the inside and longer on the
      // outside. Keep the rolled cuff and the wrist facing clear.
      float u=.69*(x-.364)-.723*(y-1.211);
      float roll=smoothstep(-.043,.061,z);
      float grip=1.-smoothstep(.028,.133,abs(u));
      float d=u+.25*z-.0067*sin(.6+41.*z+14.*x);
      float pitch=shirt ? 193. : 161.;
      float fillet=.65*sin(pitch*d)+.31*sin(2.11*pitch*d-.72)+.55*cos(.63*pitch*d+21.*z);
      float bicep=1.-smoothstep(.012,.11,abs(u+.133));
      float flank=u-.37*z+.037*twist;
      float fold=ridgeEnvelope((flank+.118)/(.014+.008*roll))-
        .43*ridgeEnvelope((flank+.091)/.017);
      h+=grip*(.45+.55*roll)*(.00068+.00253*elbow)*fillet;
      h+=bicep*(.0004+.00433*buckle+.00176*extension)*fold;
      h*=smoothstep(.194,.246,x)*(1.-smoothstep(.421,.481,x));
    }
    float fine=1.-smoothstep(.0038,.014,max(fwidth(p.y),fwidth(p.x)));
    float stressGain=smoothstep(.012,.248,strain.x+.27*abs(strain.w));
    float response=amount*fine*(.86+.39*stressGain);
    slope+=response*vec2(dFdx(h),dFdy(h));
    color*=1.+response*clamp(37.*h-21.*abs(h),-.264,.087);
  }
`;
