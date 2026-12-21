import { lightBracelet } from "./fitness-jewelry-glow";
import { gauge,watchRadius } from "./fitness-jewelry-size";
import * as T from "three";
import { station, sweep, tau, workshop, type Oval, type Setting } from "./fitness-jewelry-bands";

// Distribute links by arc length. Equiangular placement leaves gaps on
// the dorsal side and causes neighbouring links to cross at the ulna.
function chain(oval:Oval,rise:number,pitch:number,even=false) {
  const n=192;
  const u=new Float64Array(n+1);
  for(let i=1;i<=n;i++) {
    const t=(i-.5)*tau/n;
    u[i]=u[i-1]!+Math.hypot((oval.x+rise)*Math.cos(t),(oval.y+rise)*Math.sin(t))*tau/n;
  }
  const step=even ? 2 : 1;
  const count=step*Math.round(u[n]!/(pitch*step));
  const length=u[n]!/count;
  let j=0;
  const angles=Array.from({length:count},(_,i)=>{
    const target=length*i;
    while(j<n-1 && u[j+1]!<target)j++;
    return tau/n*(j+(target-u[j]!)/(u[j+1]!-u[j]!));
  });
  return {angles,length};
}

const dark=(color:number,roughness=.55)=>new T.MeshStandardMaterial({color,roughness});
const hide=[0x493126,0x6e4027,0x763f32,0x181e24,0x334554,0x161516,0x754331,0x38332f,0x312b29,0x183352];
export function braceletGeometry(name:string,cfg:Setting,oval:Oval) {
  if(cfg.style>=10)return lightBracelet(name,cfg,oval);
  const {add,ball,seat,block,finish}=workshop(cfg,name);
  const k=gauge(cfg.size),style=cfg.style;
  const band=(w:number,d:number,z=0,f=.6,key="metal")=>add(sweep(oval,{width:w,depth:d,center:z,power:f,count:92}),key);
  const face=(x:number,y:number,z:number)=>new T.Matrix4().makeTranslation(x,oval.y+y,z);
  function clasp(w:number,key="metal") {
    const m=station(oval,Math.PI,2.175);
    add(block(8.042,3.77,w,.866),key,m);
    for(const s of [-1,1])add(block(.742,4.03,w+.331,.291).translate(s*2.314,0,0),"metal",m);
    add(block(2.84,.81,w*.7,.344).translate(0,1.98,0),"metal",m);
  }
  if(style===1) {
    band(4.83*k,2.612,0,.66);
    for(const s of [-1,1])band(.706,2.687,s*1.411*k,.85);
    clasp(4.995*k);
  }
  if(style===2) {
    for(const s of [-1,0,1]) {
      add(sweep(oval,{width:s ? 2.363*k : 3.088*k,depth:s ? 2.559 : 2.187,
        offset:s ? 0 : .836,count:88,power:s ? .946 : .414,
        shape:(a,p)=>{p.z+=k*(s*4.18+1.26*Math.cos(a+s*.94));}}));
    }
    const {angles}=chain(oval,3.2,4.091);
    for(const a of angles)seat(station(oval,a,3.473,1.26*k*Math.cos(a)),.844*Math.sqrt(k));
  }
  if(style===3) {
    const w=12.58*k;
    const shape=(a:number,p:T.Vector3)=>{p.z*=1+.245*Math.cos(a);};
    add(sweep(oval,{width:w,depth:2.064,power:.42,start:-2.484,span:4.968,count:80,shape}));
    for(const s of [-1,1])
      add(sweep(oval,{width:1.174,depth:2.81,center:s*(w*.5-.38),power:.79,start:-2.484,span:4.968,count:80,shape}));
    seat(face(0,4.899,0),4.226*Math.sqrt(k),5);
    for(const side of [-1,1])for(let j=0;j<5;j++)
      ball(1.123,0,0,0,"metal",station(oval,side*(.298+.17*j),2.018));
  }
  if(style===4) {
    const {angles,length}=chain(oval,2.846,6.892*Math.sqrt(k),true);
    const r=1.063*Math.sqrt(k);
    angles.forEach((a,i)=>{
      // A raised, bevelled curb passes through both of its neighbours.
      const link=new T.TorusGeometry(.537*length,r,9,24)
        .scale(1.431,.864,1).rotateX(i%2 ? .313 : 1.884);
      add(link,"metal",station(oval,a,3.589*Math.sqrt(k)));
    });
    clasp(5.62*k);
  }
  if(style===5) {
    const {angles,length}=chain(oval,2.601,4.41*k);
    const r=length*.419;
    band(1.788*k,1.44);
    for(const a of angles)seat(station(oval,a,1.069+.868*r),r,0,4);
    clasp(3.795*k);
  }
  if(style===6) {
    const v=3.215*k;
    const {angles,length}=chain(oval,v,2*v,true);
    add(sweep(oval,{width:.739,depth:.752,offset:.48*length-.376,power:1,count:92}));
    angles.forEach((a,i)=>{
      const stationZ=station(oval,a,.48*length);
      ball(.49*length,0,0,0,i%6 ? "gem" : "metal",stationZ,16);
      if(i%6===0)for(const s of [-1,1])
        add(new T.TorusGeometry(.355*length,.285,6,14).rotateY(Math.PI/2).translate(s*.309*length,0,0),"metal",stationZ);
    });
  }
  if(style===7 || style===8) {
    if(style===7) {
      // Counter-wound pairs around a core. Alternating the distance
      // to the core interlaces the four strands at their crossings.
      add(sweep(oval,{width:.64*k,depth:.52*k,offset:2.67*k,power:1}),"hide");
      for(const side of [-1,1])for(const row of [0,1]) {
        const r=.744*k;
        add(sweep(oval,{width:2*r,depth:2*r,power:1,count:352,steps:8,
          shape:(a,p)=>{
            const t=9*a;
            const phase=side*t+Math.PI*row+(side===1 ? 0 : Math.PI*.5);
            const helix=(1.831+side*.977*Math.sin(2*t))*k;
            const h=2.276*k+helix*Math.cos(phase);
            p.x+=h;p.y+=h;p.z+=1.297*helix*Math.sin(phase);
          }}),side===1 && row===1 ? "wax" : "hide");
      }
      clasp(7.514*k);
    } else {
      // One leather thong winds three times, with a shared clasp.
      add(sweep(oval,{width:3.473*k,depth:2.295,power:.61,count:272,steps:10,
        span:3*tau-.085,start:-3*Math.PI+.0425,
        shape:(a,p)=>{p.z+=4.364*k*a/tau;}}),"hide");
      for(const side of [-1,1]) {
        add(sweep(oval,{width:.52,depth:.521,power:.98,count:242,steps:6,offset:2.051,
          span:3*tau-.085,start:-3*Math.PI+.0425,
          shape:(a,p)=>{p.z+=(4.364*a/tau+side*.958)*k;}}),"wax");
        add(block(3.88,3.18,13.1*k,1.013),"metal",station(oval,side*.485,1.637));
      }
      clasp(13.037*k);
    }
  }
  if(style===9) {
    // The band ends in independent lugs. Raise the case above the
    // curved strap and seat the dial, recessed indices, and crown.
    const r=watchRadius(cfg.size,oval.x);
    const edge=Math.asin(Math.min(.879,1.048*r/oval.x));
    const bandWidth=1.087*r;
    // A leather strap cups the forearm, which widens above the
    // styloids. Ease the proximal edge over each side. Both stitch
    // rows take the same taper, fading into the rigid lugs and clasp.
    const cup=(a:number,p:T.Vector3)=>{
      const u=Math.sin(a),v=Math.cos(a);
      const side=T.MathUtils.smoothstep(Math.abs(u),.045,.49)*
        (1-T.MathUtils.smoothstep(v,.094,.827));
      const s=.33-p.z;
      const lift=side*(.433+.095*(s+Math.hypot(s,.693)));
      p.x+=lift;
      p.y+=lift;
    };
    const strip=(width:number,center:number,depth:number,key:string)=>
      add(sweep(oval,{start:edge,span:tau-2*edge,width,depth,center,
        power:.415,count:78,shape:cup}),key);
    strip(bandWidth,0,2.621,"hide");
    for(const side of [-1,1]) {
      strip(.462,side*(bandWidth*.5-.78),2.762,"wax");
      for(const lug of [-1,1]) {
        const z=lug*(bandWidth*.5+.86);
        const bridge=block(r*.555,3.369,2.32,1.047)
          .rotateZ(-side*.512).translate(side*.99*r,-.138,z);
        add(bridge,"metal",face(0,0,0));
      }
      add(new T.CylinderGeometry(1.319,1.319,bandWidth+3.672,16)
        .rotateX(Math.PI/2),"metal",station(oval,side*(edge+.019),1.414));
    }
    const disk=(radius:number,h:number,y:number,key="metal")=>
      add(new T.CylinderGeometry(radius,radius,h,72),key,face(0,y,0));
    disk(.932*r,4.91,2.304);
    disk(.864*r,.86,5.019,"dial");
    for(const y of [.817,4.34,5.37])
      add(new T.TorusGeometry(r*(y>5 ? .916 : .948),y>5 ? 1.087 : .841,10,80).rotateX(1.571),"metal",face(0,y,0));
    for(let i=0;i<60;i++) {
      const a=i*tau/60;
      const tick=i%5===0;
      const mark=new T.BoxGeometry(tick ? .991 : .241,.337,(tick ? .192 : .047)*r)
        .translate(0,0,(tick ? .684 : .785)*r).rotateY(a);
      add(mark,"metal",face(0,5.568,0));
    }
    // Different heights keep the hands distinct in a grazing view.
    for(const [a,l,w,h] of [[-.974,.47,1.197,.097],[1.059,.744,.83,.328],[3.921,.786,.284,.54]] as const)
      add(new T.BoxGeometry(w,.221,l*r).translate(0,0,(.5*l-.044)*r).rotateY(a),"metal",face(0,5.741+h,0));
    ball(.823,0,0,0,"metal",face(0,6.167,0));
    add(new T.CylinderGeometry(1.954,1.954,2.846,24).rotateX(Math.PI/2),"metal",face(0,2.603,1.017*r));
    clasp(bandWidth);
  }
  return finish({
    hide:()=>dark(hide[cfg.metal]??0x432d19,.706),wax:()=>dark(0xc6a786,.617),
    dial:()=>new T.MeshStandardMaterial({color:cfg.gem===10 ? 0xf5efe2 : 0x101823,
      metalness:.352,roughness:.255}),
  });
}
