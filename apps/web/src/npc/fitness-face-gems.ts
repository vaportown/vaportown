import * as T from "three";
import { frontSites, type Attachment } from "./fitness-fibres";
import { cutStone, gem } from "./fitness-jewelry";
import { shade, type Makeup } from "./fitness-makeup-book";
import type { Profile } from "./roster";

type Dot={x:number;y:number;r:number};

// Coordinates follow the neutral face atlas, in millimetres. Reject
// overlapping stones in the design plane before fitting to the skin.
export function gemPattern(p:Makeup) {
  const dots:Dot[]=[];
  if(!p.faceGems) return dots;
  const size=[1,.67,1.21,1.49][p.jewelScale]!;
  function pin(x:number,y:number,r:number) {
    for(const sign of [1,-1]) {
      if(!x && sign<0) continue;
      if(x && (p.makeupSide===1 && sign<0 || p.makeupSide===2 && sign>0)) continue;
      const a=sign*x,b=y+1651,s=r*size*(sign===-1 && p.makeupSide===3 ? .58 : 1);
      if(dots.some(d=>Math.hypot(d.x-a,d.y-b)<d.r+s+.26)) continue;
      dots.push({x:a,y:b,r:s});
    }
  }
  function arch() {
    for(let k=0;k<=8;k++) pin(40+5*(k%2 ? -(k+1)/2 : k/2),26-.238*(k*(k+1)),2.18-.132*k);
  }
  function trail(x:number,y:number,n:number,r:number) {
    for(let i=0;i<n;i++) pin(x+.87*i,y-6.65*i,r*(1-.129*i));
  }
  function chain() {
    pin(0,25,3.55);
    pin(0,34,2.11);
    for(let i=1;i<=8;i++) pin(i*6.92,27+.125*i*i,1.14+(i%3===1 ? .91 : 0));
  }
  switch(p.faceGems) {
    case 1:trail(34,-14,4,2.39);break;
    case 2:arch();break;
    case 3:
      pin(0,28,3.38);
      for(let i=0;i<=5;i++) {
        const a=i*.3;
        pin(12*Math.sin(a),28+12*Math.cos(a),1.28);
        pin(18.5*Math.sin(a),28+18.5*Math.cos(a),i%2 ? 1.57 : 2.13);
      }
      break;
    case 4:
      pin(55,-4,2.65);
      for(let i=-2;i<=2;i++) for(let j=1;j<=2;j++)
        pin(55+5.57*j*Math.cos(.56*i),-4+8*j*Math.sin(.56*i),2.01-.413*j);
      break;
    case 5:
      for(const [x,y,r] of [[26,-16,1.3],[38,-18,2.28],[57,-6,1.85],[34,-27,1],
        [48,-11,1.54],[61,-13,1],[47,-21,1],[55,-17,.87],[62,5,1.55],[50,-26,.88],
        [21,-22,.83],[30,-19,.66],[53,2,.94]] as const) pin(x,y,r);
      break;
    case 6:
      arch();
      for(let i=0;i<=8;i++) pin(20+5.19*i,-13+.47*i*(i-4),1.07+.108*i);
      break;
    case 7:
      trail(33,-14,5,2.03);trail(41,-13,3,1.65);
      trail(51,-10,4,1.64);trail(59,-6,2,1.14);
      break;
    case 8:chain();break;
  }
  return dots.map(d=>({x:d.x*.001,y:d.y*.001,r:d.r*.001}));
}

const maps=new WeakMap<T.BufferGeometry,ReturnType<typeof frontSites>>();
function sites(g:T.BufferGeometry) {
  let query=maps.get(g);
  if(!query) maps.set(g,query=frontSites(g,1.592,1.706));
  return query;
}

// Adhesive stones follow a material triangle even as a cheek moves
// during speech. Resolve those triangles again on a change of detail.
export function faceGems(skin:T.SkinnedMesh) {
  type Stone=T.InstancedMesh<T.BufferGeometry,T.MeshPhysicalMaterial>;
  let stones:Stone|undefined,base:T.BufferGeometry|undefined;
  let dots:Dot[]=[],anchors:{site:Attachment;r:number}[]=[];
  let key="";
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),normal=a.clone(),at=a.clone();
  const matrix=new T.Matrix4(),rotation=new T.Quaternion(),scale=a.clone(),up=new T.Vector3(0,1,0);
  function clear() {
    if(stones) {
      stones.removeFromParent();
      stones.geometry.dispose();
      stones.material.dispose();
      stones.dispose();
    }
    base=stones=undefined;
    key="";
    dots=[];
    anchors=[];
  }
  return {
    fit(p:Profile) {
      if(!p.faceGems || p.surface) {
        if(stones) clear();
        return;
      }
      const form=[p.faceGems,p.makeupSide,p.jewelScale].join("/");
      if(!stones || form!==key) {
        clear();
        dots=gemPattern(p);
        const shape=p.faceGems===1 ? 4 : p.faceGems===8 ? 1 : 0;
        stones=new T.InstancedMesh(cutStone(shape),gem(0),dots.length);
        stones.name="Face crystals";
        stones.visible=false;
        stones.frustumCulled=false;
        stones.instanceMatrix.setUsage(T.DynamicDrawUsage);
        skin.add(stones);
        key=form;
      }
      stones.material.color.setHex(shade(p.jewelColor ? p.jewelColor-1 : p.glitterColor));
    },
    move(detail?:T.SkinnedMesh) {
      if(!stones) return;
      const m=detail??skin;
      if(m.geometry!==base) {
        const find=sites(m.geometry);
        anchors=[];
        for(const d of dots) {
          const site=find(d.x,d.y);
          if(site) anchors.push({site,r:d.r});
        }
        base=m.geometry;
      }
      let count=0;
      for(const {site,r} of anchors) {
        m.getVertexPosition(site.a,a);
        m.getVertexPosition(site.b,b).sub(a);
        m.getVertexPosition(site.c,c).sub(a);
        normal.crossVectors(b,c);
        if(normal.lengthSq()<1.e-21) continue;
        normal.normalize();
        at.copy(a).addScaledVector(b,site.u).addScaledVector(c,site.v).addScaledVector(normal,.16*r);
        rotation.setFromUnitVectors(up,normal);
        matrix.compose(at,rotation,scale.setScalar(r));
        stones.setMatrixAt(count++,matrix);
      }
      stones.count=count;
      stones.instanceMatrix.needsUpdate=true;
      stones.visible=count>0;
    },
  };
}
