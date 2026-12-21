import { BufferAttribute, type BufferGeometry, MathUtils, type Skeleton, Vector3 } from "three";

// Place the repeat on each cut piece. The atlas is mirrored on one
// sleeve and its front halves can have different scales. Regress the
// grain displacement along the placket so a row of buttons follows
// one straight stripe, then turn the grain at the cuffs and rear yoke.
export function poplinChart(g:BufferGeometry,groups:Uint32Array,rig?:Skeleton) {
  const p=g.getAttribute("position"),chart=g.getAttribute("panelCut");
  const data=new BufferAttribute(new Float32Array(4*p.count),4);
  const pieces:number[][]=[];
  const arm=rig ? [sleeveAxis(rig,-1),sleeveAxis(rig,1)] : undefined;
  const v=new Vector3();
  for(let i=0;i<p.count;i++) (pieces[groups[i]!]??=[]).push(i);
  for(const ids of pieces) {
    let minY=Infinity,maxZ=-Infinity,minV=Infinity;
    let midX=0,midU=0,xu=0;
    for(const i of ids) {
      minY=Math.min(minY,p.getY(i));
      maxZ=Math.max(maxZ,p.getZ(i));
      minV=Math.min(minV,chart.getY(i));
      midX+=p.getX(i);
      midU+=chart.getX(i);
      xu+=p.getX(i)*chart.getX(i);
    }
    midX/=ids.length;
    midU/=ids.length;
    const turn=xu/ids.length-midX*midU<0 ? -1 : 1;
    const role=minY>1.391 ? 4 : Math.abs(midX)>.196 ? 3 : maxZ<.064 ? 2 : 1;
    let mass=0,mean=0,height=0,cross=0,spread=0;
    if(role<=2) for(const i of ids) {
      const x=p.getX(i),y=p.getY(i)-1.176;
      const w=(1-MathUtils.smoothstep(Math.abs(x),.014,.051))*(1-MathUtils.smoothstep(Math.abs(y),.172,.228));
      const u=turn*(chart.getX(i)-midU)-x;
      mass+=w;
      mean+=w*u;
      height+=w*y;
      cross+=w*u*y;
      spread+=w*y*y;
    }
    const shear=(mass*cross-mean*height)/Math.max(1.e-10,mass*spread-height*height);
    const intercept=(mean-shear*height)/Math.max(1.e-10,mass);
    // A woven stripe follows a continuous material line. Fit its
    // projected spacing and side curvature at the cut's horizontal
    // stations. Reconstruct the crossing per fragment to avoid
    // interpolating a narrow stripe over long diagonal triangles.
    const widths=new Float32Array(17),spacing=widths.slice();
    if(role<=2) for(let row=0;row<widths.length;row++) {
      const h=.97+row*.025;
      let moment=0,xx=0,width=.12;
      for(const i of ids) {
        const x=p.getX(i),y=p.getY(i),d=Math.abs(y-h);
        if(d>.132) continue;
        width=Math.max(width,Math.abs(x)-2.6*d*d);
        const k=Math.exp(-((d/.058)**2))*(1-MathUtils.smoothstep(Math.abs(x),.085,.136));
        const u=turn*(chart.getX(i)-midU)-intercept-shear*(y-1.176);
        moment+=k*x*u;
        xx+=k*x*x;
      }
      widths[row]=width;
      spacing[row]=MathUtils.clamp(.17+.83*moment/Math.max(xx,1.e-8),.82,1.21);
    }
    let turnWidth=0;
    for(let row=4;row<=12;row++) turnWidth+=widths[row]!*spacing[row]!/9;
    const arc=MathUtils.clamp(1.45*turnWidth,.191,.37);
    for(const i of ids) {
      if(role<=2) {
        const d=MathUtils.clamp((p.getY(i)-.97)/.025,0,15.9999),j=Math.floor(d);
        const gain=MathUtils.lerp(spacing[j]!,spacing[j+1]!,d-j);
        const radius=MathUtils.lerp(widths[j]!,widths[j+1]!,d-j);
        // The integral part of four times W names the panel. The
        // fraction carries half its measured arc to the side seam.
        data.setXYZW(i,gain,radius,chart.getZ(i),role*.25+arc*.125);
      } else if(role===3 && arm) {
        const ref=arm[Number(midX>0)]!(v.fromBufferAttribute(p,i));
        data.setXYZW(i,ref.x,ref.y,chart.getZ(i),.75+ref.z*.125);
      } else data.setXYZW(i,turn*(chart.getX(i)-midU),chart.getY(i)-minV,chart.getZ(i),role*.25);
    }
  }
  g.setAttribute("panelCut",data);
}

// Carry each stripe through the shoulder, elbow, and cuff as an
// angle around the wearer's own arm. Interpolate the unit vectors
// across the inside join and recover the angle in the fragment.
function sleeveAxis(rig:Skeleton,side:number) {
  const {bones,boneInverses}=rig;
  const at=(name:string)=>{
    const joint=bones.findIndex(b=>b.name===(side>0 ? "Left" : "Right")+name);
    const q=new Vector3().setFromMatrixPosition(boneInverses[joint]!.clone().invert());
    q.x*=side;
    return q;
  };
  const elbow=at("ForeArm"),upper=elbow.clone().sub(at("Arm")),lower=at("Hand").sub(elbow);
  const span=lower.length();
  upper.normalize();
  lower.normalize();
  const middle=upper.clone().add(lower).normalize();
  const tangent=new Vector3(),u=new Vector3(),v=new Vector3(),q=new Vector3();
  return (p:Vector3)=>{
    p.x*=side;
    p.sub(elbow);
    const a=MathUtils.smoothstep(p.dot(middle),-.079,.079);
    tangent.copy(upper).lerp(lower,a).normalize();
    u.set(-tangent.y,tangent.x,0).normalize();
    v.crossVectors(tangent,u);
    q.set(p.dot(u),p.dot(v),0).normalize();
    q.z=MathUtils.clamp(span-p.dot(tangent),0,.693);
    return q;
  };
}

export const poplinPoint=`
  if(tailoring.z>.5 && materialPanel.z>=0.) {
    float part=floor(4.*materialPanel.w+.5);
    float value=materialPanel.w*8.-part*2.;
    if(part<2.5) {
      float radius=max(.118,materialPanel.y);
      float x=clothRest.x,z=clothRest.z-.012;
      float dist=clamp(abs(x)/radius,0.,1.25);
      float scale=mix(1.,materialPanel.x,smoothstep(.019,.061,abs(x)));
      float course=abs(x)*(scale+dist*dist*.058);
      float seam=part<1.5 ? z : -z;
      float phase=atan(abs(x),seam+.00001);
      float arc=value*.63661977*(phase+.13*sin(2.*phase));
      float turn=smoothstep(.274,1.089,phase);
      float yoke=1.-smoothstep(1.259,1.401,clothRest.y);
      float corrected=arc+clamp(course-arc,-.023,.023);
      float center=mix(course,corrected,smoothstep(.215,.56,phase));
      fabricPoint=vec2(sign(x)*mix(course,mix(center,arc,turn),yoke),clothRest.y);
    } else if(part<3.5) {
      float repeats=tailoring.z>1.5 ? .024*17. : .0184*22.;
      fabricPoint=vec2(atan(materialPanel.y,materialPanel.x+.00001)*repeats/6.2831853,value);
    }
  }
`;

export const poplinFinish=`
  if(tailoring.z>.5 && materialPanel.z>-.5) {
    bool dark=tailoring.z>1.5;
    float part=floor(4.*materialPanel.w+.5);
    float face=part==1. ? 1. : 0.;
    float yoke=part==2. ? smoothstep(1.337,1.342,clothRest.y) : 0.;
    float wrist=part==3. ? 1.-smoothstep(.053,.055,fabricPoint.y) : 0.;
    float collar=part==4. ? 1. : 0.;
    float width=dark ? .0111 : .0131;
    float x=fabricPoint.x,y=fabricPoint.y,turned=materialPanel.z;
    float a=clamp(.55*fwidth(x),.00012,.0042);
    float b=clamp(.55*fwidth(y),.00012,.0042);
    float trim=abs(x)-width;
    float placket=face*(1.-smoothstep(-a,a,trim));
    float plain=max(placket,collar);
    float repeatSize=dark ? .024 : .0184;
    float course=max(wrist,yoke)>.5 ? y : x;
    float phase=course/repeatSize;
    float across=abs(fract(phase+.5)-.5)*repeatSize;
    float aa=clamp(.59*fwidth(course),.00012,.0074);
    float primary=1.-smoothstep(.00146-aa,.00146+aa,across);
    float accent=1.-smoothstep(.00053-aa,.00053+aa,abs(across-.00399));
    float visible=1.-smoothstep(.0036,.008,aa);
    primary=mix(.122,primary,visible);
    accent=mix(.089,accent,visible);
    vec3 ground=dark ? vec3(.043,.049,.064) : vec3(.666,.737,.82);
    vec3 stripe=dark ? vec3(.323,.058,.092) : vec3(.045,.112,.248);
    vec3 pick=dark ? vec3(.56,.438,.395) : vec3(.075,.163,.245);
    ground=mix(ground,tint,dye*(dark ? .69 : .49));
    vec3 printed=mix(mix(ground,stripe,primary),pick,accent*.84);
    vec3 poplin=mix(printed,ground*(1.+.21*placket),plain);
    float turn=abs(turned-.0039);
    float yokeLine=part==2. ? abs(clothRest.y-1.339) : .12;
    float cuff=part==3. ? abs(y-.054) : .12;
    float edge=face>0. ? min(abs(trim),turned) : turned;
    float crease=min(edge,min(yokeLine,cuff));
    float line=exp(-pow(abs(crease)/(.00061+min(a,b)),2.));
    float piping=exp(-pow(abs(crease-.0022)/(.0011+min(a,b)),2.));
    float threadDist=min(turn,min(abs(cuff-.0031),abs(yokeLine-.0029)));
    if(face>0.) threadDist=min(threadDist,abs(trim+.0025));
    float stitch=exp(-pow(threadDist/(.00047+min(a,b)),2.));
    float feed=2213.*(y+.48*x);
    float thread=.61+.39*sin(feed)*(1.-smoothstep(.89,3.12,fwidth(feed)));
    stitch*=thread*(1.-smoothstep(.00069,.0028,min(a,b)));
    float ridge=exp(-pow(abs(trim+.0026)/.003,2.))*placket;
    float weft=cos(2420.*x+1.21*sin(1380.*y))*(1.-smoothstep(.00039,.0013,a));
    float armhole=smoothstep(.139,.193,abs(clothRest.x))*(1.-smoothstep(.214,.316,abs(clothRest.x)));
    float hollow=armhole*exp(-pow(abs(clothRest.y-1.268)/.097,2.))*exp(-pow(abs(clothRest.z-.017)/.078,2.));
    poplin*=1.-.34*hollow-.077*wrist+.044*collar+.047*ridge;
    poplin*=1.-.32*line+.127*piping+(dark ? .33 : -.28)*stitch+.029*weft;
    diffuseColor.rgb=poplin*finishYarn.x*(1.-.217*valley);
    wrinkle+=.00057*wrist+.00078*placket+.00045*ridge+.00046*piping-.00038*line+.00019*stitch+.000036*weft;
  }
`;
