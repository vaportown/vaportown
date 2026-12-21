import { BufferAttribute, Vector3, type BufferGeometry } from "three";
import { panelContact } from "./fitness-sew-surface";

// Suit trousers already have a turnback. Reuse that cut and sew the
// lining to the outer cloth instead of allowing the instep projection
// to push through the outside panel. Transfer the same three anchors
// after the boot flexes and when the foot becomes bare.
function pinTurn(g:BufferGeometry) {
  const p=g.getAttribute("position"),normal=g.getAttribute("normal");
  const inside=new Uint8Array(p.count);
  const q=new Vector3(),n=new Vector3();
  const axis=(i:number)=>{
    q.fromBufferAttribute(p,i);
    return n.set(q.x-.19*Math.sign(q.x),0,q.z-.019).normalize();
  };
  for(let i=0;i<p.count;i++) if(p.getY(i)<.168) {
    axis(i);
    if(n.x*normal.getX(i)+n.z*normal.getZ(i)<-.33) inside[i]=1;
  }
  const exterior=panelContact(g,p,.038,.229,.328,i=>!inside[i]);
  const sites:{i:number;a:number;b:number;c:number;u:number;v:number;w:number;x:number;z:number}[]=[];
  for(let i=0;i<p.count;i++) if(inside[i]) {
    axis(i);
    const hit=exterior(q,n);
    if(hit && hit.point.distanceTo(q)<.019) {
      const {i:a,j:b,k:c,weights}=hit;
      sites.push({i,a,b,c,u:weights.x,v:weights.y,w:weights.z,x:n.x,z:n.z});
    } else inside[i]=0;
  }
  if(!sites.length) return;
  return {
    held:(i:number)=>!!inside[i],
    mark(chart:BufferAttribute) { for(const s of sites) chart.setW(s.i,.237); },
    follow(g:BufferGeometry,bind=false) {
      const p=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),mass=g.getAttribute("skinWeight");
      for(const {i,a,b,c,u,v,w,x,z} of sites) {
        p.setXYZ(i,
          p.getX(a)*u+p.getX(b)*v+p.getX(c)*w-.00143*x,
          p.getY(a)*u+p.getY(b)*v+p.getY(c)*w,
          p.getZ(a)*u+p.getZ(b)*v+p.getZ(c)*w-.00143*z);
        if(bind) {
          ids.setXYZW(i,ids.getX(a),ids.getY(a),ids.getZ(a),ids.getW(a));
          mass.setXYZW(i,mass.getX(a),mass.getY(a),mass.getZ(a),mass.getW(a));
        }
      }
    },
  };
}



// Distances into the return and above the end of the fall. The visible
// edge turns through a rounded lip, then continues up inside the hem.
const courses=[[.00019,-.00061],[.00091,-.00098],[.00169,-.00061],[.00208,.00021],[.00216,.00137]] as const;

export type Hem=ReturnType<typeof turnUp>;
export function turnUp(g:BufferGeometry,weld:number[],suit:boolean) {
  if(suit) return pinTurn(g);
  const p=g.getAttribute("position"),ix=g.index!.array,start=p.count;
  const rim=new Map<number,[number,number,number]>();
  for(let j=0;j<ix.length;j++) {
    const a=ix[j]!;
    if(p.getY(a)>.195) continue;
    const b=ix[j%3===2 ? j-2 : j+1]!;
    if(p.getY(b)>.195) continue;
    const u=weld[a]!,v=weld[b]!;
    const key=Math.min(u,v)*start+Math.max(u,v);
    if(u!==v && !rim.delete(key)) rim.set(key,[a,b,ix[j%3===0 ? j+2 : j-1]!]);
  }
  if(!rim.size) return;
  const vertices=new Map<number,number>(),sites:{i:number;base:number;next:number}[]=[];
  const at=(i:number,next:number)=>{
    const previous=vertices.get(i);
    if(previous!==undefined) return previous;
    const base=start+courses.length*sites.length;
    sites.push({i,base,next});
    vertices.set(i,base);
    return base;
  };
  const edges=Array.from(rim.values(),([a,b,k])=>[a,b,at(a,k),at(b,k)] as const);
  const end=start+sites.length*courses.length;
  const index=end>65535 ? new Uint32Array(ix.length+edges.length*courses.length*6) :
    new Uint16Array(ix.length+edges.length*courses.length*6);
  index.set(ix);
  let k=ix.length;
  for(const [u,v,a,b] of edges) {
    let j=u,l=v;
    for(let r=0;r<courses.length;r++) {
      index[k++]=j;index[k++]=a+r;index[k++]=l;
      index[k++]=l;index[k++]=a+r;index[k++]=b+r;
      j=a+r;l=b+r;
    }
  }
  g.setIndex(new BufferAttribute(index,1));
  for(const [name,source] of Object.entries(g.attributes)) {
    const n=source.itemSize;
    const data=name==="skinIndex" ? new Uint16Array(end*n) : new Float32Array(end*n);
    data.set(source.array);
    for(const {i,base,next} of sites) for(let r=0;r<courses.length;r++) {
      for(let a=0;a<n;a++) {
        const value=data[n*i+a]!;
        const slope=name==="uv" ? (data[n*next+a]!-value)*.067 : 0;
        data[(base+r)*n+a]=value+slope*(1+r);
      }
    }
    g.setAttribute(name,new BufferAttribute(data,n));
  }
  function follow(g:BufferGeometry,bind=false) {
    const pos=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),mass=g.getAttribute("skinWeight");
    const axis=[{x:0,z:0,n:0},{x:0,z:0,n:0}];
    for(const [i,j] of edges) {
      const x=pos.getX(i),z=pos.getZ(i),u=pos.getX(j),v=pos.getZ(j);
      const width=Math.sqrt((x-u)**2+(z-v)**2);
      const center=axis[Number(x>0)]!;
      center.x+=.5*width*(x+u);
      center.z+=.5*width*(z+v);
      center.n+=width;
    }
    for(const {i,base} of sites) {
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const center=axis[Number(x>0)]!;
      const a=x-center.x/Math.max(.01,center.n),b=z-center.z/Math.max(.01,center.n);
      const radius=Math.max(.01,Math.sqrt(a*a+b*b));
      for(let r=0;r<courses.length;r++) {
        const [depth,lift]=courses[r]!;
        pos.setXYZ(base+r,x-depth*a/radius,y+lift,z-depth*b/radius);
        if(bind) {
          ids.setXYZW(base+r,ids.getX(i),ids.getY(i),ids.getZ(i),ids.getW(i));
          mass.setXYZW(base+r,mass.getX(i),mass.getY(i),mass.getZ(i),mass.getW(i));
        }
      }
    }
  }
  // Establish a distinct edge before subdivision builds the weld map.
  // Once the cuff returns from shoe contact, move its lining as one turn.
  follow(g);
  return {
    held:(i:number)=>i>=start && i<end,
    mark(chart:BufferAttribute) { for(let i=start;i<end;i++) chart.setW(i,.237); },
    follow,
  };
}
