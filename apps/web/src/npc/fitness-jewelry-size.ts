import { braceletAt, type Jewelry } from "./fitness-jewelry-presets";

export const gauge=(size:number)=>[1,.725,1.26,1.56][size]??1;
export const watchRadius=(size:number,width:number)=>(9.857+6.33*gauge(size))*Math.min(1.074,width/30);
export const wristStation=(style:number,size:number)=>style===9 ? .037 : .027+.003*gauge(size);

// Measured half widths along the arm, including the ends of an open
// cuff, curve of a wrap, a watch rim, and the hardware under the wrist.
// The extra gap allows a turned edge to move through wrist flexion.
export function wristRoom(p:Jewelry|undefined,side:number) {
  if(!p)return 0;
  const {style,size}=braceletAt(p,side);
  if(!style)return 0;
  const k=gauge(size);
  const width=style===9 ? .948*watchRadius(size,33)+.85 :
    style===4 ? 4.43*Math.sqrt(k) :
    ([0,2.74,6.79,8.58,0,2.32,3.39,4.43,8.28,0,3.48,7.66,7.11][style]??3.5)*k;
  return wristStation(style,size)+.001*width+.0053;
}

// The strap hugs a section normal to the *tangent* of the flexing
// forearm. The centre line is R(bend*ramp(u))*u*axis in fitness-wrist.
// Its tilt relative to the material section is atan(u*bend*ramp'(u)).
// A rigid case shares the tilt with the neighbouring strap, which limits
// rotation as the heel of the hand takes the person's weight.
export function wristTilt(u:number,bend:number) {
  const t=Math.min(1,Math.max(0,(u+.05)/.084));
  const slope=6*t*(1-t)/.084;
  return .52*Math.tanh(1.64*Math.atan(u*bend*slope));
}
