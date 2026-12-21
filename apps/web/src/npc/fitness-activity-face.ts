import type { MouthState } from "./fitness-kinetic-mouth";
import type { facePerformance } from "./fitness-voice";
import { MathUtils } from "three";

type Expression=ReturnType<typeof facePerformance>;

// Blend out speech ahead of the hand. The hinge can move with the lips
// closed during chewing. The side of the jaw carrying the gum tightens.
// A sealed mouthpiece needs lip rounding with much less jaw rotation.
export function withActivity(face:Expression,s:MouthState) {
  const up=MathUtils.smootherstep(s.phase,.244,.396);
  const down=MathUtils.smootherstep(s.phase,s.kind===5 ? .578 : .889,s.kind===5 ? .715 : .998);
  const interrupt=up-down;
  const closure=s.kind===4 ? MathUtils.smootherstep(s.phase,.527,.623)*interrupt : 0;
  const draw=s.kind<4 ? s.inhale : 0;
  const blown=s.exhale;
  const open=s.jaw-.39*s.chewing;
  const purse=.67*draw+.56*blown;
  const roll=.026*closure*s.chewing;
  const corner=1-interrupt*.89;
  face.jaw=face.jaw*(1-interrupt)+.132*open+.049*s.chewing+.023*blown;
  face.press=face.press*(1-interrupt)+.27*closure+.19*s.chewing;
  face.open=face.open*(1-interrupt)+.43*open+.092*blown-.059*closure;
  face.wide=face.wide*(1-interrupt)+.165*s.contact*Number(s.kind>=4);
  face.round=face.round*(1-interrupt)+purse+.27*open;
  face.left=face.left*corner+(s.side ? .16 : 1)*roll;
  face.right=face.right*corner+(s.side ? 1 : .16)*roll;
  face.draw=face.draw*corner+.11*s.chewing-.27*draw;
  face.smile*=corner;
  face.effort+=.4*draw+.14*s.chewing;
  face.narrow+=.052*draw;
  face.breath+=.26*draw-.11*blown;
  face.respiration+=.15*draw-.17*blown;
}
