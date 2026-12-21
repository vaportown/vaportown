import assert from "node:assert/strict";
import { it } from "node:test";
import { bendCurves } from "../../apps/web/src/npc/fitness-cloth-bend.ts";
import { impulseCloth, solveCloth, textiles } from "../../apps/web/src/npc/fitness-cloth.ts";
import { fabrics, getFabricIndex } from "../../apps/web/src/npc/fitness-fabric-presets.ts";
import { dynamics, textileTies } from "../../apps/web/src/npc/fitness-inertia.ts";
import { seatSupport } from "../../apps/web/src/npc/fitness-tissue-seat.ts";
import { profile } from "../../apps/web/src/npc/roster.ts";

it("keeps legacy material IDs and routes the selected fabric to the support of each layer",()=>{
  assert.ok(fabrics.length>=36);
  assert.deepEqual(fabrics.slice(0,18).map(a=>a.base),Array.from({length:18},(_,i)=>i));
  for(const [id,s] of fabrics.entries()) {
    assert.ok(s.base>=0 && s.base<18);
    assert.ok(s.response.thickness>0 && s.response.thickness<.006);
    assert.equal(getFabricIndex({fabric:id},"bottom"),id);
    assert.equal(getFabricIndex({fabric:0,bottomFabric:id+1},"bottom"),id);
    assert.equal(getFabricIndex({fabric:2,outerFabric:id+1},"outer"),id);
  }
  for(const invalid of [-1,NaN,Infinity,.34,200]) {
    assert.equal(getFabricIndex({fabric:6,bottomFabric:invalid},"bottom"),6);
    assert.equal(getFabricIndex({fabric:invalid},"top"),0);
  }
  const p={...profile(0,0),sex:0,top:2,bottom:2,ease:1,support:0,fabric:18,outerFabric:0,bottomFabric:0};
  const silk={...p,bottomFabric:19};
  const leather={...p,bottomFabric:23};
  const reversed={...leather,fabric:22};
  const ties=(q:typeof p)=>textileTies(q,dynamics(q));
  assert.deepEqual(ties(silk),ties(p));
  assert.deepEqual(ties({...p,outerFabric:36}),ties(p));
  assert.ok(seatSupport(leather)>seatSupport(silk));
  assert.deepEqual(ties(silk)[0],ties(leather)[0]);
  assert.notDeepEqual(ties(silk)[1],ties(leather)[1]);
  assert.notDeepEqual(ties(leather)[0],ties(reversed)[0]);
  assert.deepEqual(ties(leather)[1],ties(reversed)[1]);
});

const columns=5,rows=7,span=.041;
const points=Float32Array.from(Array.from({length:rows*columns},(_,i)=>
  [0,.77-span*Math.floor(i/columns),span*(i%columns-2)]).flat());
const grid={columns,points,open:true};
const base=Array.from({length:12},()=>({guide:points,capsules:new Float32Array()}));
const air={gravity:9.80665,wind:1.4,travel:0};

it("distinguishes directional bend, gravity, wind, and stopping between light and heavy swatches",()=>{
  const [warp,weft]=bendCurves(textiles[10]!);
  assert.ok(warp![3]!>1.9*warp![0]! && weft![3]!<1.4*weft![0]!);
  const sample=textiles[8]!;
  assert.throws(()=>solveCloth(grid,base,{...sample,sample:6},.75,air),RangeError);
  assert.throws(()=>solveCloth(grid,base,{...sample,thickness:NaN},.75,air),RangeError);
  const hem=points.length-9;
  const vel=Float32Array.from(points,(_,i)=>i%3===0 && i>3*columns?.6:0);
  function trial(id:number,wind=1.4) {
    const fabric=textiles[id]!;
    const loop=solveCloth(grid,base,fabric,.75,{...air,wind});
    const impact=impulseCloth(grid,fabric,vel,.8);
    for(const f of loop) {
      assert.ok(f.every(Number.isFinite));
      assert.deepEqual(f.subarray(0,columns*3),points.subarray(0,columns*3));
    }
    assert.ok(impact.at(-1)!.every(x=>x===0));
    return {travel:loop.reduce((a,f)=>a+f[hem]!,0)/loop.length,impact};
  }
  const chiffon=trial(18),organza=trial(20),hide=trial(22),mesh=trial(35);
  assert.ok(chiffon.travel>hide.travel+.05 && hide.travel>mesh.travel+.012);
  assert.ok(Math.abs(chiffon.impact[5]![hem]!-organza.impact[5]![hem]!)>.0005);
  const gust=trial(18,6);
  assert.ok(gust.travel>chiffon.travel && gust.travel<.26);
  assert.notDeepEqual(trial(19).impact,trial(32).impact);
});

it("keeps half the textile thickness between a particle and the contact capsule",()=>{
  const capsule=Float32Array.of(-.023,.48,-.5,-.023,.75,.5,.026);
  const here=base.map(({guide})=>({guide,capsules:capsule}));
  // Constant pressure against a vertical plane normal to X keeps the
  // free edge in contact as the material thickness changes.
  const pressure={...air,wind:-1.6};
  const clearance=(thickness:number)=>{
    const frames=solveCloth(grid,here,{...textiles[0]!,thickness},1,pressure);
    let best=1;
    for(const f of frames)for(let j=3*columns;j<points.length;j+=3) {
      const x=f[j]!+.023,y=f[j+1]!-.48,z=f[j+2]!+.5;
      const t=Math.max(0,Math.min(1,(.27*y+z)/(1+.27*.27)));
      best=Math.min(best,Math.hypot(x,y-.27*t,z-t)-.026);
    }
    return best;
  };
  const gauze=clearance(.00028),knit=clearance(.0038);
  assert.ok(gauze>.00013 && knit>.00188 && knit>gauze+.0017,[gauze,knit].join("/"));
});
