import { solveCloth } from "./fitness-cloth";

type Request={id:number;inputs:Parameters<typeof solveCloth>};
self.onmessage=({data:{id,inputs}}:MessageEvent<Request>)=>{
  const track=solveCloth(...inputs);
  self.postMessage({id,track},{transfer:track.map(t=>t.buffer as ArrayBuffer)});
};
