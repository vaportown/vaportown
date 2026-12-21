import type { solveCloth } from "./fitness-cloth";

type Inputs=Parameters<typeof solveCloth>;
type Solve=ReturnType<typeof solveCloth>;
type Entry={inputs:Inputs;track?:Solve};

const pending=new Map<number,Entry>();
let owner:AbortSignal|undefined,engine:Worker|undefined;
let unavailable=false,serial=0;

// A single worker handles one staged row. A canceled fitting cannot
// retain its panel tracks or publish results into a later row.
function reset() {
  owner?.removeEventListener("abort",reset);
  owner=undefined;
  engine?.terminate();
  engine=undefined;
  pending.clear();
}

export function canStage(signal:AbortSignal) {
  return !signal.aborted && !unavailable && typeof Worker!=="undefined";
}

function start(signal:AbortSignal) {
  reset();
  const worker=new Worker(new URL("./fitness-sew-worker.ts",import.meta.url),{type:"module"});
  engine=worker;
  owner=signal;
  signal.addEventListener("abort",reset,{once:true});
  worker.onmessage=({data}:{data:{id:number;track:Solve}})=>{
    if(engine!==worker) return;
    const entry=data && pending.get(data.id);
    if(!entry || !Array.isArray(data.track) || data.track.length!==entry.inputs[1].length) return;
    const size=entry.inputs[0].points.length;
    for(const row of data.track) if(!(row instanceof Float32Array) || row.length!==size) return;
    entry.track=data.track;
  };
  worker.onerror=worker.onmessageerror=()=>{
    if(engine!==worker) return;
    unavailable=true;
    reset();
  };
}

function collect(id:number) {
  return ()=>{
    const job=pending.get(id);
    pending.delete(id);
    return job;
  };
}

// Keep the original guide frames until the synchronous presentation
// pass. If a result is late or a worker is blocked, that pass runs the
// exact same solver locally without waiting on a message or a timeout.
export function stageCloth(signal:AbortSignal,inputs:Inputs) {
  if(!canStage(signal)) return;
  try {
    if(signal!==owner) start(signal);
    const id=++serial;
    pending.set(id,{inputs});
    engine!.postMessage({id,inputs});
    return collect(id);
  } catch {
    unavailable=true;
    reset();
  }
}
