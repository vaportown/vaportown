import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { cutStone, gem, metal } from "./fitness-jewelry";
import { earAt, piercingAt } from "./fitness-jewelry-presets";
import type { Profile } from "./roster";

const {PI,sin,cos}=Math;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
type Metal="wire"|"stone"|"pearl";
type Batch=Record<Metal,T.BufferGeometry[]>;
const batch=():Batch=>({wire:[],stone:[],pearl:[]});

// Dimensions below are millimetres. Each site has a local frame with
// +Z outward and +Y along the head. Small parts share one draw per
// material. A pendant is the only part that rotates around its own pin.
export function ornaments(p:Profile) {
  const setting=piercingAt(p),scale=[1,.79,1.19,1.42][p.piercingSize]!;
  const materials=new Map<Metal,T.Material>();
  const sites:{root:T.Group;point:T.Vector3;outward:T.Vector3;drop?:T.Group;length:number}[]=[];
  const geometry:T.BufferGeometry[]=[];
  function attach(tag:string,point:T.Vector3,outward:T.Vector3) {
    const root=new T.Group(),fixed=batch(),hanging=batch();
    let drop:T.Group|undefined,length=0;
    root.name=tag;
    root.matrixAutoUpdate=false;
    function join(group:T.Group,parts:Batch) {
      for(const kind of ["wire","stone","pearl"] as const) {
        const shapes=parts[kind];
        if(!shapes.length) continue;
        const merged=mergeGeometries(shapes);
        geometry.push(merged);
        for(const g of shapes) g.dispose();
        let finish=materials.get(kind);
        if(!finish) {
          finish=kind==="wire" ? metal(setting.metal,setting.finish) : gem(kind==="pearl" ? 10 : setting.gem);
          materials.set(kind,finish);
        }
        const mesh=new T.Mesh(merged,finish);
        mesh.name=tag+" "+kind;
        mesh.castShadow=mesh.receiveShadow=true;
        group.add(mesh);
      }
    }
    function bead(at:T.Vector3,r:number,kind:Metal="wire",parts=fixed) {
      parts[kind].push(new T.SphereGeometry(r,18,12).translate(at.x,at.y,at.z));
    }
    function tube(path:T.Vector3[],gauge:number,parts=fixed) {
      parts.wire.push(new T.TubeGeometry(new T.CatmullRomCurve3(path),24,gauge,10));
    }
    function rim(at:T.Vector3,r:number,gauge:number,parts=fixed) {
      parts.wire.push(new T.TorusGeometry(r,gauge,10,40).translate(at.x,at.y,at.z));
    }
    function mount(at:T.Vector3,r:number,pear=false,parts=fixed) {
      const cut=setting.gem>=8 ? 5 : pear ? 4 : 0;
      const stone=cutStone(cut).rotateX(PI/2);
      if(cut===4) stone.rotateZ(PI);
      stone.scale(r,r,r).translate(at.x,at.y,at.z);
      parts.stone.push(stone);
      if(cut!==4) rim(at,r*1.015,Math.min(.48,.213*r),parts);
      else {
        const wire=Array.from({length:40},(_,i)=>{
          const t=2*PI*i/40,x=cos(t),y=sin(t);
          return v(.765*r*x*(1-.38*y),r*(.83*y+.17*y*y),0).add(at);
        });
        parts.wire.push(new T.TubeGeometry(new T.CatmullRomCurve3(wire,true),56,.385,10,true));
      }
      // Taper the basket behind the girdle. Orient the small posts so
      // the tips wrap over the crown instead of leaving a bright gap.
      const shank=new T.CylinderGeometry(r*.97,r*.53,.62*r,24);
      shank.rotateX(PI/2).translate(at.x,at.y,at.z-.329*r);
      if(cut===4) {
        shank.translate(-at.x,-at.y,-at.z).scale(.62,.8,1).translate(at.x,at.y-.13*r,at.z);
      }
      parts.wire.push(shank);
      if(cut===0) for(let i=0;i<4;i++) {
        const angle=(i+.5)*PI/2;
        bead(v(.91*r*cos(angle),.91*r*sin(angle),.133*r).add(at),r*.145,"wire",parts);
      }
    }
    function stud(r:number,stone:boolean) {
      const radius=r*scale;
      if(stone) mount(v(0,0,.675*radius),radius);
      else bead(v(0,0,.68*radius),radius);
      fixed.wire.push(new T.CylinderGeometry(.42,.42,3.74,12).rotateX(PI/2).translate(0,0,-1.4));
    }
    function dropEarring(pear:boolean) {
      stud(1.46,false);
      const pivot=v(0,-2.34,1.96);
      rim(pivot,1.49,.394);
      drop=new T.Group();
      drop.name=tag+" pendant";
      drop.position.copy(pivot);
      root.add(drop);
      hanging.wire.push(new T.TorusGeometry(1.35,.338,9,20).rotateY(PI/2).translate(0,-1.78,0));
      const h=(pear ? 23.8 : 16.1)*scale,r=(pear ? 4.12 : 3.56)*scale;
      length=h*.001;
      const count=Math.max(2,Math.round((h-r-3)/2.43));
      const step=(h-r-2.82)/count;
      for(let i=0;i<count;i++) {
        const link=new T.TorusGeometry(.834,.246,8,20).scale(1,step*.81,1);
        link.rotateY(i%2 ? PI*.34 : -.145*PI).translate(0,-2.82-(i+.5)*step,0);
        hanging.wire.push(link);
      }
      const center=v(0,-h,0);
      if(pear) mount(center,r,true,hanging);
      else {
        bead(center,r,"pearl",hanging);
        hanging.wire.push(new T.CylinderGeometry(.72,1.82,1.02,16).translate(0,-h+r-.23,0));
      }
    }
    function finish() {
      join(root,fixed);
      if(drop) join(drop,hanging);
      sites.push({root,point:point.multiplyScalar(.001),outward:outward.normalize(),length,...(drop ? {drop} : {})});
    }
    return {fixed,bead,tube,mount,stud,dropEarring,finish};
  }

  for(const side of [0,1]) {
    const sign=side ? -1 : 1,prefix=side ? "Right " : "Left ";
    const {lobe,helix,nose,brow}=earAt(p,side);
    const pin=(name:string,pos:T.Vector3,n:T.Vector3)=>{
      pos.x*=sign;
      n.x*=sign;
      return attach(prefix+name,pos,n);
    };
    const ear=(x:number,y:number,z:number,label="lobe")=>pin(label,v(x,y,z),v(.837,-.093,.538));
    if(lobe) {
      const a=ear(81.27,1605.3,54.71);
      if(lobe<=3 || lobe===10) a.stud(lobe===1 ? 2.15 : 1.86,lobe!==1);
      else if(lobe===8 || lobe===9) a.dropEarring(lobe===9);
      else {
        const r=(lobe===4 || lobe===11 ? 5.69 : lobe===5 ? 11.29 : lobe===6 ? 13.45 : 7.55)*scale;
        const gauge=(lobe===6 ? 1.66 : lobe===7 ? 1.07 : lobe===4 ? 1.16 : .786)*Math.sqrt(scale);
        const tilt=sign*.275;
        const ring=new T.TorusGeometry(r,gauge,14,64).rotateY(-PI/2+tilt).translate(0,-r,-1.88);
        a.fixed.wire.push(ring);
        a.bead(v(0,-2*r,-1.88),gauge*1.22);
        if(lobe===7) for(let j=0;j<8;j++) {
          const t=.718+.234*j;
          a.bead(v(sin(tilt)*r*sin(t),r*(cos(t)-1),-1.88+cos(tilt)*r*sin(t)+gauge*.66),gauge*.77,"stone");
        }
      }
      a.finish();
      if([3,10,11].includes(lobe)) {
        const b=ear(84.7,1611.29,49.99,"upper lobe");
        b.stud(1.42,true);
        b.finish();
      }
      if(lobe===10) {
        const b=ear(86.67,1616.17,46.17,"ear climber");
        b.stud(1.12,true);
        b.finish();
      }
    }
    for(let k=0;k<(helix===2 || helix===4 ? 2 : helix ? 1 : 0);k++) {
      const a=pin("helix "+(k+1),v(92-k,1642.4-k*6.08,33.4),v(.951,.018,.309));
      if(helix<3) a.stud(1.47,k===0);
      else {
        // The open ends of the cuff sit behind the outer rim.
        const r=(helix===5 ? 4.14 : 3.38)*scale;
        const cuff=helix===5;
        const ring=new T.TorusGeometry(r,cuff ? 1.04 : .652,12,44,cuff ? 1.52*PI : 2*PI);
        ring.rotateZ(-.26*PI).rotateX(PI/2);
        if(cuff) ring.scale(1,2.12,1);
        a.fixed.wire.push(ring.translate(0,0,-r+.54));
      }
      a.finish();
    }
    for(let i=0;i<(nose===4 ? 2 : nose ? 1 : 0);i++) {
      const a=pin("nostril "+(i+1),v(14.63-i*2.17,1614.18-i*.48,165.46+i*3.12),v(.879,-.048,.475));
      if(nose<=2) a.stud(nose===1 ? 1.25 : 1.34,nose===2);
      else {
        const r=4.88*scale;
        const hoop=new T.TorusGeometry(r,.51*Math.sqrt(scale),12,44);
        hoop.rotateY(-PI/2+sign*.11).rotateX(-.184);
        a.fixed.wire.push(hoop.translate(0,-r*.866,-1.19));
      }
      a.finish();
    }
    if(brow>0 && brow<=2) {
      for(const top of [false,true]) {
        const a=pin(top ? "upper brow" : "lower brow",top ? v(47.8,1676.8,144.88) : v(50.6,1666.64,141.6),v(.621,.08,.78));
        a.stud(1.61,brow===2);
        a.finish();
      }
    }
    for(let i=0;i<(brow===3 ? 1 : brow===4 ? 2 : 0);i++) {
      const a=pin("brow hoop "+(i+1),v(48.8+i*3.02,1671.85-i*1.04,144.2-i*3.58),v(.621,.08,.78));
      const hoop=new T.TorusGeometry(5.23*scale,.71,10,44);
      hoop.rotateY(PI/2).rotateZ(sign*.252).translate(0,0,-.49);
      a.fixed.wire.push(hoop);
      a.finish();
    }
  }
  if(p.septum) {
    const a=attach("Septum",v(0,1605.3,170.44),v(0,-.41,.913));
    const r=5.85*scale,horseshoe=p.septum===3;
    const gap=horseshoe ? .591 : 0;
    const arc=2*PI-2*gap;
    const hoop=new T.TorusGeometry(r,(horseshoe ? .83 : .61)*Math.sqrt(scale),12,62,arc);
    // Turn the upper arc into the base of the nose while keeping
    // the lower edge off the moving lip on the largest size.
    const tilt=-.46-.25*Math.max(0,scale-1);
    const at=(t:number)=>v(r*sin(t),-r*.41-r*cos(t)*cos(tilt),1.01-r*cos(t)*sin(tilt));
    hoop.rotateZ(-PI/2+gap).rotateX(tilt).translate(0,-r*.41,1.01);
    a.fixed.wire.push(hoop);
    if(horseshoe) for(const s of [-1,1]) a.bead(at(s*gap),1.37*scale);
    if(p.septum===2) a.bead(at(0),1.48*scale);
    if(p.septum===4) for(let i=-3;i<=3;i++) {
      const q=at(i*.372);
      q.z+=.64;
      a.mount(q,.887*scale);
    }
    a.finish();
  }
  return {
    sites,
    dispose(){
      for(const mesh of geometry) mesh.dispose();
      for(const material of materials.values()) material.dispose();
    },
  };
}
