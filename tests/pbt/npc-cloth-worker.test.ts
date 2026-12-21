
import assert from "node:assert/strict";
import { it } from "node:test";
import { Bone, BufferAttribute, BufferGeometry, Matrix4, Skeleton, Vector3 } from "three";
import { solveCloth } from "../../apps/web/src/npc/fitness-cloth.ts";
import { garmentPanel } from "../../apps/web/src/npc/fitness-panels.ts";
import { profile } from "../../apps/web/src/npc/roster.ts";

type Submission={id:number;inputs:Parameters<typeof solveCloth>};

function fixture() {
  const bone=new Bone();
  bone.name="Spine2";
  const g=new BufferGeometry(),skeleton=new Skeleton([bone]);
  const samples=Array.from({length:60},(_,id)=>({
    id,u:id%12/12,s:Math.floor(id/12)*.041,r:.134+.003*Math.floor(id/12),amount:1,
  }));
  g.setAttribute("skinIndex",new BufferAttribute(new Uint16Array(4*samples.length),4));
  g.setAttribute("skinWeight",new BufferAttribute(Float32Array.from({length:4*samples.length},(_,i)=>Number(i%4===0)),4));
  g.setAttribute("warp",new BufferAttribute(new Float32Array(4*samples.length),4));
  const panel=garmentPanel(g,skeleton,{
    zone:"trunk",origin:new Vector3(0,1.349,.026),along:new Vector3(0,-1,0),
    side:new Vector3(1,0,0),front:new Vector3(0,0,1),samples,
  },profile(0,0))!;
  const path=(reach:number)=>({
    distance:.37,indices:new Map([["Spine2",0]]),
    frames:Array.from({length:12},(_,i)=>[new Matrix4().makeTranslation(0,0,reach*Math.cos(i*Math.PI/6))]),
  });
  return {panel,path};
}

it("uses the same cloth solve across cancellation, late delivery, and changes to a staged row",()=>{
  // Schedule worker completions explicitly. A stale job must never
  // mutate a track the viewer has already started playing.
  const before=Object.getOwnPropertyDescriptor(globalThis,"Worker");
  const instances:TestWorker[]=[];
  class TestWorker {
    closed=false;
    queue:Submission[]=[];
    onmessage=(_event:{data:{id:number;track:Float32Array[]}})=>{};
    constructor(url:URL,options:WorkerOptions) {
      assert.match(url.pathname,/fitness-sew-worker\.ts$/);
      assert.equal(options.type,"module");
      instances.push(this);
    }
    postMessage(job:Submission) {this.queue.push(structuredClone(job));}
    terminate() {this.closed=true;}
    send(corrupt=false) {
      const {id,inputs}=this.queue.shift()!;
      const track=solveCloth(...inputs);
      if(corrupt) for(const row of track) row.fill(7);
      this.onmessage({data:{id,track}});
      return track;
    }
  }
  Object.defineProperty(globalThis,"Worker",{configurable:true,value:TestWorker});
  try {
    const {panel,path}=fixture(),p=path(.031),other=path(.049);
    const baseline=panel.solve(p,.74,0,1.8);
    const first=new AbortController();
    panel.stage(p,.74,0,1.8,first.signal);
    const worker=instances[0]!,answer=worker.send();
    const received=panel.solve(p,.74,0,1.8);
    assert.equal(received.track,answer);
    assert.deepEqual(received.track,baseline.track);
    assert.deepEqual(received.strain,baseline.strain);
    panel.stage(p,.74,0,1.8,first.signal);
    const late=panel.solve(p,.74,0,1.8);
    worker.send(true);
    assert.deepEqual(late.track,baseline.track);
    panel.stage(p,.74,0,1.8,first.signal);
    first.abort();
    assert.ok(worker.closed);
    assert.deepEqual(panel.solve(p,.74,0,1.8).track,baseline.track);
    const batch=new AbortController();
    for(const args of [[other,.74,0,1.8],[p,.92,0,1.8],[p,.74,4,1.8],[p,.74,0,0]] as const) {
      panel.stage(p,.74,0,1.8,batch.signal);
      if(worker.queue.length) worker.send(true);
      instances[1]!.send(true);
      const [motion,seconds,material,wind]=args;
      const edited=panel.solve(motion,seconds,material,wind);
      assert.deepEqual(edited.track,panel.solve(motion,seconds,material,wind).track);
      assert.notDeepEqual(edited.track,baseline.track);
    }
    batch.abort();
    panel.stage(p,.74,0,1.8,batch.signal);
    assert.equal(instances.length,2);
    assert.ok(instances.every(w=>w.closed));
  } finally {
    if(before) Object.defineProperty(globalThis,"Worker",before);
    else Reflect.deleteProperty(globalThis,"Worker");
  }
});
