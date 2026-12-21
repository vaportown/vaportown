import assert from "node:assert/strict";
import { it } from "node:test";
import { Bone, BufferGeometry, Float32BufferAttribute, Matrix4, PlaneGeometry, Skeleton, SkinnedMesh, Vector3, Vector4 } from "three";
import { tailor } from "../../apps/web/src/npc/fitness-drape.ts";
import { vestSupport } from "../../apps/web/src/npc/fitness-fabric-visibility.ts";
import { supportYoke } from "../../apps/web/src/npc/fitness-sew-yoke.ts";
import { shellLoads } from "../../apps/web/src/npc/fitness-sew-stress.ts";
import { impulseCloth, solveCloth, textiles } from "../../apps/web/src/npc/fitness-cloth.ts";
import { fabricMap, fabricMoment } from "../../apps/web/src/npc/fitness-fabric-grain.ts";
import { fabrics } from "../../apps/web/src/npc/fitness-fabric-presets.ts";
import { panelCharts } from "../../apps/web/src/npc/fitness-sew-charts.ts";
import { draftPattern } from "../../apps/web/src/npc/fitness-sew-pattern.ts";
import { traits } from "../../apps/web/src/npc/roster.ts";

function tapered(columns:number) {
  const rows=9,points=new Float32Array(columns*rows*3);
  for(let r=0;r<rows;r++) for(let c=0;c<columns;c++) {
    const at=(r*columns+c)*3,angle=c*2*Math.PI/columns;
    const radius=.109+.012*r;
    points[at]=radius*Math.sin(angle);
    points[at+1]=1.017-.047*r;
    points[at+2]=.028+radius*.82*Math.cos(angle);
  }
  return {points,columns,rows};
}

it("grades each flat piece in metres and pairs equal seam lengths on a tapered body",()=>{
  for(const [part,columns,n] of [
    ["trunk",20,4],["leg",12,2],["sleeve",10,1],["skirt",32,8],
  ] as const) {
    const {points,rows}=tapered(columns);
    const cut=draftPattern(points,columns,part);
    assert.equal(cut.pieces.length,n);
    const counts=new Uint8Array(rows*columns);
    const around=new Float64Array(rows);
    for(const p of cut.pieces) {
      const {uv,stitch,columns:stride}=p;
      const distance=(i:number,j:number)=>Math.hypot(uv[2*i]!-uv[2*j]!,uv[2*i+1]!-uv[2*j+1]!);
      for(let i=0;i<stitch.length;i++) {
        const k=stitch[i]!;
        counts[k]=counts[k]!+1;
        if(i>=stride) assert.ok(Math.abs(cut.warp[k]!-distance(i,i-stride))<2e-6);
        if(i%stride) {
          assert.ok(Math.abs(cut.weft[k]!-distance(i,i-1))<2e-6);
          assert.ok(uv[i*2]!>uv[i*2-2]!);
        }
      }
      for(let r=0;r<rows;r++) around[r]=around[r]!+uv[2*((r+1)*stride-1)]!-uv[2*r*stride]!;
    }
    for(const [i,value] of counts.entries()) assert.equal(value,1+cut.seam[i]!);
    for(let r=0;r<rows;r++) assert.ok(Math.abs(around[r]!-cut.girth[r]!)<.00002);
    assert.ok(cut.area.every(x=>x>0 && Number.isFinite(x)));
    const close=draftPattern(points,columns,part,1),relaxed=draftPattern(points,columns,part,3);
    assert.ok(relaxed.girth[3]!>close.girth[3]!);
    assert.equal(relaxed.girth[0],close.girth[0]);
  }
});

it("uses the measured rest lengths during drape and leaves a settled seam at rest on zero impulse",()=>{
  const grid=tapered(12);
  const cut=draftPattern(grid.points,grid.columns,"leg",3);
  const path=Array.from({length:12},()=>({guide:grid.points,capsules:new Float32Array(0)}));
  const air={gravity:9.80665,wind:1.2,travel:0};
  const cloth=textiles[8]!;
  const plain=solveCloth(grid,path,cloth,.8,air);
  const sewn=solveCloth({...grid,draft:cut},path,cloth,.8,air);
  assert.notDeepEqual(sewn[0],plain[0]);
  for(const row of sewn) {
    assert.ok(row.every(Number.isFinite));
    assert.deepEqual(row.slice(0,3*grid.columns),grid.points.slice(0,3*grid.columns));
  }
  const drift=impulseCloth({...grid,draft:cut},cloth,new Float32Array(grid.points.length),.65);
  for(const row of drift) assert.ok(row.every(d=>Math.abs(d)<1e-6));
  assert.throws(()=>draftPattern(grid.points,12,"leg",-1),RangeError);
  assert.throws(()=>draftPattern(grid.points,4,"trunk"),RangeError);
  assert.throws(()=>draftPattern(grid.points.fill(0),12,"leg"),RangeError);
});

it("recovers the same grain direction and spacing from a rotated, scaled UV island",()=>{
  const g=new BufferGeometry().setIndex([0,1,2,2,1,3]);
  const pos=new Float32BufferAttribute([0,0,.04,.12,0,.04,0,.16,.04,.12,.16,.04],3);
  g.setAttribute("position",pos);
  for(const coords of [[0,0,1,0,0,1,1,1],[.3,.2,.3,.32,.54,.2,.54,.32]]) {
    g.setAttribute("uv",new Float32BufferAttribute(coords,2));
    panelCharts(g)(pos);
    const uv=g.getAttribute("panelCut");
    assert.ok(Math.abs(Math.abs(uv.getX(1)-uv.getX(0))-.12)<1e-5);
    assert.ok(Math.abs(uv.getY(2)-uv.getY(0)-.16)<1e-5);
    assert.ok(Math.abs(uv.getY(1)-uv.getY(0))<1e-5);
  }
});

it("keeps the paired ripstop yarns on one 6.4 mm repeat in both directions",()=>{
  const i=fabrics.findIndex(f=>f.name==="Ripstop");
  const {data,width,height}=fabricMap(i).image;
  const repeat=.0064*width/fabrics[i]!.tile;
  assert.equal(width,height);
  assert.ok(Number.isInteger(repeat));
  const pixels=new Uint8Array(data!.buffer,data!.byteOffset,data!.byteLength);
  for(const across of [true,false]) {
    const profile=Array.from({length:width},(_,x)=>{
      let s=0;
      for(let y=0;y<height;y++) s+=pixels[4*(across ? y*width+x : x*width+y)+1]!;
      return s/(255*height);
    });
    const raised=profile.flatMap((value,j)=>value>.635 ? [j] : []);
    assert.equal(raised.length,8);
    for(let n=0;n<4;n++) {
      const a=raised[n*2]!,b=raised[n*2+1]!;
      assert.equal(a,repeat*n+1);
      assert.equal(b,repeat*(n+1)-2);
      assert.ok(profile[a]!-profile[a-1]!>.15 && profile[b]!-profile[b+1]!>.15);
    }
  }
});

it("projects diagonal floats and rib directions from the measured height tiles",()=>{
  for(const id of fabrics.keys()) {
    const {x,y,z}=fabricMoment(id);
    assert.ok(x>0 && z>0 && x*z>=y*y && Number.isFinite(x+z));
  }
  const twill=fabricMoment(4),denim=fabricMoment(8),rib=fabricMoment(14),taffeta=fabricMoment(17);
  const bias=(p:typeof twill)=>p.y/Math.sqrt(p.x*p.z);
  assert.ok(Math.abs(Math.sqrt(twill.x)-22)<2 && bias(twill)>.82);
  assert.ok(bias(denim)<-.42);
  assert.ok(rib.x>5*rib.z && taffeta.z>8*taffeta.x);
});

it("shares one filtered sample and one positive response per fabric selector entry",()=>{
  assert.deepEqual(fabrics.map(f=>f.name),traits.fabric);
  assert.equal(textiles.length,traits.fabric.length);
  const all=new Set<string>();
  for(const [id,entry] of fabrics.entries()) {
    const texture=fabricMap(id);
    assert.equal(fabricMap(id),texture);
    assert.ok(texture.generateMipmaps);
    assert.equal(texture.name,entry.name);
    assert.ok(Object.values(textiles[id]!).every(x=>Number.isFinite(x) && x>0));
    assert.ok(entry.height>0 && entry.height<.002 && entry.tile>.01);
    all.add(new Uint8Array(texture.image.data!.buffer,0,64).join(","));
  }
  assert.equal(all.size,fabrics.length);
  assert.throws(()=>fabricMap(-1),RangeError);
});

it("reinforces the bonded bands without immobilizing the fabric between them",()=>{
  const g=new PlaneGeometry(.38,.404,32,34).translate(0,1.185,.123);
  const p=g.getAttribute("position"),q=new Vector3();
  const pull=(_i:number,v:Vector3)=>{
    v.x*=1.14;
    v.y+=.025*Math.sin(26*v.x);
    v.z+=.016*Math.sin(23*v.y);
  };
  const measure=(reinforced:boolean)=>{
    const panel=tailor(g,false,1,1,false,false,reinforced);
    const delta=panel.fit(pull,.014,1.3);
    const at=(i:number,loaded:boolean)=>{
      const v=new Vector3().fromBufferAttribute(p,i).add(q.fromBufferAttribute(panel.cut,i));
      if(loaded) {
        pull(i,v);
        v.add(q.fromBufferAttribute(delta,i));
      }
      return v;
    };
    let tape=0,slack=0,stiffCount=0,freeCount=0;
    for(let i=0;i<p.count;i++) {
      if(i%33===32 || p.getY(i)<1.015 || p.getY(i)>1.29) continue;
      const stiffness=vestSupport(q.fromBufferAttribute(p,i));
      const span=(loaded:boolean)=>at(i,loaded).distanceTo(at(i+1,loaded));
      const strain=span(true)/span(false)-1;
      if(stiffness>.97) {tape+=strain;stiffCount++;}
      if(stiffness<.04) {slack+=strain;freeCount++;}
    }
    assert.ok(stiffCount>100 && freeCount>100);
    const saved=delta.array.slice();
    panel.fit(()=>{},0,0);
    assert.deepEqual(panel.fit(pull,.014,1.3).array,saved);
    return {tape:tape/stiffCount,slack:slack/freeCount};
  };
  const loose=measure(false),taped=measure(true);
  assert.ok(taped.tape<.96*loose.tape);
  assert.ok(Math.abs(taped.slack-loose.slack)<.012);
});

it("separates changes in the sewn spans from a rigid turn and a one-sided elbow bend",()=>{
  const g=new BufferGeometry(),positions:number[]=[],tags:number[]=[];
  const front=[[.06,1.219,.181],[.073,1.244,-.09],[.182,1.28,.08],[.182,1.28,-.056],[.156,1.088,.038]];
  const arm=[[.28,1.291,.068],[.28,1.29,-.071],[.432,1.139,.142],[.456,1.132,.026]];
  for(const side of [-1,1]) for(const band of [front,arm]) for(const point of band) {
    positions.push(side*point[0]!,point[1]!,point[2]!);
    tags.push(0,0,.017,band===front ? 2 : 3);
  }
  const p=new Float32BufferAttribute(positions,3);
  g.setAttribute("position",p);
  g.setAttribute("cutPosition",p.clone());
  g.setAttribute("panelCut",new Float32BufferAttribute(tags,4));
  g.setAttribute("skinIndex",new Float32BufferAttribute(new Float32Array(4*p.count),4));
  const weights=new Float32BufferAttribute(new Float32Array(4*p.count),4);
  for(let i=0;i<p.count;i++) weights.setX(i,1);
  g.setAttribute("skinWeight",weights);
  const make=(name:string,x:number,y:number)=>{
    const b=new Bone();
    b.name=name;
    b.position.set(x,y,0);
    b.updateMatrixWorld();
    return b;
  };
  const bones=[make("Spine2",0,1.28)];
  for(const side of ["Right","Left"]) {
    const x=side==="Right" ? -.21 : .21;
    bones.push(make(side+"Arm",x,1.38),make(side+"ForeArm",x,1.14),make(side+"Hand",x,.88));
  }
  const mesh=new SkinnedMesh(g);
  mesh.bind(new Skeleton(bones),new Matrix4());
  const target=[new Vector4(),new Vector4()];
  const measure=shellLoads(mesh,g,false,target);
  bones[0]!.rotation.y=.86;
  bones[0]!.updateMatrixWorld();
  measure();
  assert.ok(target.every(v=>v.length()<1e-6));
  bones.at(-1)!.position.set(.21,1.14,.252);
  bones.at(-1)!.updateMatrixWorld();
  p.setX(14,p.getX(14)+.036);
  measure();
  assert.ok(target[0]!.length()<1e-6);
  assert.ok(target[1]!.x>.04 && target[1]!.w>.23);
  assert.ok(Math.abs(target[1]!.y)<1e-6);
});


it("lifts only the loaded shoulder of the shirt yoke",()=>{
  const bones=["Spine2","LeftShoulder","RightShoulder"].map(name=>{
    const b=new Bone();
    b.name=name;
    b.updateMatrixWorld();
    return b;
  });
  const rig=new Skeleton(bones);
  const shirt=new PlaneGeometry(.38,.15,36,12).rotateX(-Math.PI/2).translate(0,1.468,.021);
  const p=shirt.getAttribute("position"),rest=Float32Array.from(p.array);
  const weights=new Float32Array(4*p.count);
  for(let i=0;i<weights.length;i+=4) weights[i]=1;
  shirt.setAttribute("skinIndex",new Float32BufferAttribute(new Float32Array(4*p.count),4));
  shirt.setAttribute("skinWeight",new Float32BufferAttribute(weights,4));
  const skin=new BufferGeometry();
  skin.setAttribute("position",new Float32BufferAttribute([.142,1.446,.021,-.142,1.446,.021],3));
  skin.setAttribute("skinIndex",new Float32BufferAttribute([1,0,0,0,2,0,0,0],4));
  skin.setAttribute("skinWeight",new Float32BufferAttribute([1,0,0,0,1,0,0,0],4));
  const fit=supportYoke(shirt,skin,rig);
  fit();
  assert.deepEqual(p.array,rest);
  for(const side of [1,-1]) {
    p.array.set(rest);
    for(const [i,b] of bones.entries()) {
      b.position.y=i===(side>0 ? 1 : 2) ? .034 : 0;
      b.updateMatrixWorld();
    }
    fit();
    let rise=0;
    for(let i=0;i<p.count;i++) {
      const d=p.getY(i)-rest[3*i+1]!;
      if(p.getX(i)*side<=.07) assert.equal(d,0);
      rise=Math.max(rise,d);
    }
    assert.ok(rise>.013 && rise<.0171);
  }
});
