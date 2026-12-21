// Four non-verbal exchanges from the D3 recording. Each phase is a
// fraction of the cut after looping. There was no audio or finger data.
export function speaking(motion:string) {
  return motion==="talk" || motion==="explain" || motion==="lean";
}

// Center the accented vowel (.508) over the brake after the upward
// sweep (.356 for Explain, .302 for Lean in). The cyclic offset preserves
// closure timing and phase continuity even on a backwards seek.
export function phrasePhase(motion:string,phase:number) {
  const t=(Number.isFinite(phase) ? phase : 0)+(motion==="explain" ? .152 : motion==="lean" ? .206 : 0);
  return t-Math.floor(t);
}

function rise(t:number,a:number,b:number) {
  const w=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return w*w*(3-2*w);
}

// A little extension leads the elbow. Relax between the recorded beats
// and close before the hand approaches the leg on the return. The left
// arm only gestures in the two-handed response.
export function handPhrase(motion:string,right:boolean,t:number) {
  if(motion==="shrug") {
    const u=t+(right ? .009 : -.008);
    return -rise(u,.046,.172)*(1-rise(u,.759,.882))*
      (.68-.25*rise(u,.214,.406)+.33*rise(u,.616,.766));
  }
  if(right && motion==="explain") return -rise(t,.211,.356)*(1-rise(t,.807,.931))*
    (.77-.42*rise(t,.385,.48)+.22*rise(t,.525,.59));
  if(right && motion==="lean") return -rise(t,.142,.306)*(1-rise(t,.831,.966))*
    (.64-.26*rise(t,.38,.573)+.28*rise(t,.662,.775));
  return undefined;
}
