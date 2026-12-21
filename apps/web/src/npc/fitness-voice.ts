import { phrasePhase } from "./fitness-kinetic-dialogue";
import type { Vector4 } from "three";
import { respiration } from "./fitness-kinetic-breath";
import { articulation, running } from "./fitness-motion";

const ease=(v:number)=>{
  const w=Math.max(0,Math.min(1,v));
  return w*w*(3-2*w);
};
const idle={open:0,wide:0,round:0};

// Treat jaw opening, lip shape, and oral contact as separate tracks.
// Based on the distinction in JALI (https://www.dgp.toronto.edu/~elf/jali.html).
// This is an authored silent performance. There is no dialogue track in
// the source motion. Time is absolute so a scrub also rewinds the face.
export function facePerformance(phase:number,seconds:number,speaking:boolean,natural:boolean,
    mood:number,seed:number,motion:string,breathMix?:Vector4) {
  const t=phrasePhase(motion,phase);
  const wave=(a:number,b:number,c:number,d:number)=>ease((t-a)/(b-a))*ease((d-t)/(d-c));
  const lips=speaking ? articulation(t) : idle;
  // Lips begin rounding ahead of the vowel and release after the jaw
  // has moved. A bilabial closure compresses the lips independently.
  const plan=speaking ? articulation(t+.016) : idle;
  const trail=speaking ? articulation(t-.009) : idle;
  const press=speaking ? wave(.01,.027,.044,.082)+wave(.341,.383,.42,.48)+
    wave(.707,.729,.738,.766)+.77*wave(.877,.911,.932,.978) : 0;
  const air=speaking ? wave(.026,.065,.344,.409)+wave(.421,.469,.861,.929) : 0;
  const stress=speaking ? .8*wave(.021,.094,.154,.253)+.57*wave(.175,.273,.296,.376)+
    wave(.422,.505,.536,.631)+.68*wave(.613,.692,.715,.804)-.41*wave(.808,.85,.898,.96) : 0;
  const sec=Number.isFinite(seconds) ? seconds : 0;
  const cycle=respiration(sec,seed,motion,breathMix);
  const breath=natural ? cycle.inhale : 0;
  const action=running(motion) ? .72+.22*Math.cos(4*Math.PI*t) :
    motion==="jump" ? .66*wave(.18,.36,.54,.78) :
    motion==="squat" || motion==="pickup" || motion==="hoist" ? .59*wave(.08,.48,.64,.92) : 0;
  const easeOff=natural ? .017*Math.sin(sec*2.13+.513*seed)+.012*Math.cos(sec*3.19+.97*seed) : 0;
  const wide=(lips.wide*.7+plan.wide*.17+trail.wide*.13)*(1-press);
  const round=(lips.round*.51+plan.round*.36+trail.round*.13)*(1-press);
  const open=(lips.open*.73+trail.open*.27)*(1-.95*press);
  const smile=[0,.185,.314,.038,.18,0,0,0][mood]!;
  const draw=.31*wide+.066*air+.12*Math.max(0,stress)-.1*round+.075*action;
  const laugh=mood===2 ? 1 : 0;
  const held=laugh*(1-.83*air)*(1-press);
  const mouth=smile*(1-.6*round-.35*press-.18*air)+Math.max(0,easeOff)+.046*draw;
  const lean=(natural ? .009*Math.sin(1.93*sec+seed) : 0)+.017*stress;
  const forehead=[0,.05,.12,.4,.24,.69,0,.35][mood]!;
  const brow=Math.min(.9,Math.max(0,forehead+1.5*easeOff+stress*.165));
  const arch=.34*stress+.74*easeOff-.11*action;
  const tension=[0,.34,.94,0,.55,0,.18,0][mood]!;
  const effort=action*.7+.52*round+.35*press;
  return {
    jaw:.159*open+.0075*held+.019*action+.017*air*(1-press)+(mood===7 ? .038*(1-press) : 0),
    open:.47*open+.221*held+.037*action-.09*press*laugh,
    round:round*1.17,wide:wide+.093*held,
    press:press*(.43+.11*laugh),draw,arch,
    respiration:cycle.stroke,
    breath:action*.64+breath*.24+air*.1+open*.24+.11*tension,
    left:Math.max(0,mouth+lean+(mood===4 ? .135 : 0)),right:Math.max(0,mouth-lean),
    brow,smile:tension+.37*draw,raise:[0,.06,.12,.47,.12,.48,0,.92][mood]!+.78*arch,
    furrow:(mood===6 ? .94 : mood===5 ? .49 : 0)+.35*action+.066*press,
    narrow:.052*action+.048*draw-.058*stress,effort,
  };
}
