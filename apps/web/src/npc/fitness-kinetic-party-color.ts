// Display sRGB. Both phase and distance run over a closed interval so
// successive segments stay in phase at the clasp or the loop boundary.
const palette=[0xb4f3ff,0xb0ff2e,0x1ff2e9,0xac61ff,0xff3d9f,0xff7040,0xffcf33];
const spectrum=[0xff4061,0xff9832,0xffe739,0x61ff5a,0x11f5e6,0x3791ff,0xa251ff,0xff3fe2];
const tau=Math.PI*2;
const wrap=(u:number)=>u-Math.floor(u);
export function partyTone(color:number,pulse:number,phase:number,offset:number) {
  const t=wrap(phase),x=wrap(offset);
  const u=wrap(x+(pulse===2?-t:0))*spectrum.length;
  const i=Math.floor(u),a=u-i;
  const first=color===7 ? spectrum[i]! : palette[color]??palette[0]!;
  const next=color===7 ? spectrum[(i+1)%spectrum.length]! : first;
  let amplitude=1;
  // Keep a lit core throughout. Local oscillation carries a travelling
  // highlight without switching the whole light on and off.
  if(pulse===1) amplitude=.785+.215*Math.cos(tau*(t-.14));
  if(pulse===2) amplitude=.59+.41*(.5+.5*Math.cos(tau*(x-t)))**5;
  if(pulse===3) amplitude=.8+.2*Math.cos(2*tau*x)*Math.cos(tau*t);
  const channel=(bit:number)=>{
    const p=(first>>>bit)&255,q=(next>>>bit)&255;
    return Math.round(amplitude*(p+a*(q-p)));
  };
  return channel(16)<<16 | channel(8)<<8 | channel(0);
}
