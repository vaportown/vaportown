// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Length includes the two lamp faces. Grounded dimensions keep the same
// wheelbase, stop line, and bumper gap for parked and moving vehicles.
const fleet={
  compact: {length:3.72,width:1.67,axle:1.16,top:1.47,cab:2.36,shift:-.28},
  sedan:   {length:4.61,width:1.8, axle:1.39,top:1.45,cab:2.61,shift:-.19},
  wagon:   {length:4.77,width:1.84,axle:1.42,top:1.57,cab:3.45,shift:-.46},
  minivan: {length:5.05,width:1.94,axle:1.52,top:1.85,cab:3.94,shift:-.38},
  pickup:  {length:5.56,width:1.98,axle:1.72,top:1.88,cab:2.41,shift:.49},
  van:     {length:5.68,width:1.99,axle:1.77,top:2.34,cab:1.51,shift:1.35},
  truck:   {length:6.88,width:2.16,axle:2.1, top:2.58,cab:1.66,shift:2.35},
};
export type Vehicle=keyof typeof fleet;
export function vehicle(seed:number,width:number):Vehicle {
  if(width<5.2 || seed<.19)return "compact";
  if(seed<.53)return "sedan";
  if(seed<.67 || width<6.5)return "wagon";
  if(seed<.79)return "minivan";
  if(seed<.9)return "pickup";
  return seed<.966 || width<9.4?"van":"truck";
}
export const dimensions=(kind:Vehicle)=>fleet[kind];

type Part=(along:number,h:number,side:number,long:number,height:number,wide:number,ink:number)=>void;
// Largest body has a cab, bed liner, two rails, four wheels, and pillars.
// Four lamps share a separate unlit batch.
export const maxParts=12,extraParts=20;
export function vehicleBody(kind:Vehicle,ink:number,box:Part,lamp?:Part,round?:Part){
  const {length,width:w,axle,top,cab,shift}=fleet[kind];
  const truck=kind==="truck",van=kind==="van",pickup=kind==="pickup";
  const tall=truck||van||pickup||kind==="minivan";
  const belt=tall?1.07:.92;
  const shell=length-.12;
  const glass=0x2c4659;
  box(0,.6,0,shell,2*(belt-.6),w,ink);
  const sill=top-belt-.12;
  box(shift,belt+sill*.5,0,cab,sill,w*.92,glass);
  box(shift,top-.06,0,cab*(tall?.97:.88),.12,w*.91,ink);
  box(shift,belt+sill*.5,0,.14,sill,w*.94,ink);
  if(van || truck){
    // Opaque load compartment behind a separate cab. The delivery truck
    // carries a taller insulated box, the panel van a flush painted roof.
    const tail=shift-cab*.5;
    const extent=shell*.5+tail;
    const rise=top-belt+(truck?.75:0);
    box(tail-extent*.5,belt+rise*.5,0,extent,rise,w,truck?0xe7e6dc:ink);
    box(-shell*.5,belt+rise*.5,0,.05,rise*.9,.055,0x575d60);
  }else if(pickup){
    const bed=shell*.5+shift-cab*.5;
    const center=(bed-shell)*.5;
    box(center,belt+.03,0,bed,.06,w*.88,0x313b3f);
    for(const s of [-1,1])box(center,belt+.16,s*w*.46,bed,.32,.08*w,ink);
    box(-shell*.5+.08,belt+.16,0,.16,.32,w,ink);
  }else if(kind!=="sedan"){
    box(shift-.29*cab,belt+sill*.5,0,.12,sill,w*.94,ink);
  }
  const wheel=truck?.44:tall?.37:.31;
  const chrome=0xc0c8cd,trim=0x252d37;
  if(round){
    box(shell/2,belt-.235,0,.056,.235,w*.42,trim);
    for(const h of [-.056,.056])box(shell/2+.029,belt-.235+h,0,.024,.021,w*.405,chrome);
    for(const end of [-1,1]){
      box((shell/2+.014)*end,.425,0,.052,.14,w*.93,trim);
      box((shell/2+.04)*end,.49,0,.032,.16,.35,0xf0ebd2);
    }
    if(pickup)box(-shell/2-.006,belt+.19,0,.035,.05,.28,trim);
  }
  for(const side of [-1,1]){
    for(const end of [-1,1]){
      if(round){
        round(end*axle,wheel,side*(w*.5-.059),2*wheel,2*wheel,.21,0x22252b);
        round(end*axle,wheel,side*(w*.5+.044),1.17*wheel,1.17*wheel,.042,chrome);
      }else box(end*axle,wheel*.85,side*(w*.5-.06),2*wheel,1.7*wheel,.2,0x242627);
    }
    if(round){
      const x=shift+cab*.41;
      box(x,belt+.094,side*w*.5,.134,.066,.26,trim);
      box(x,belt+.163,side*(w*.5+.105),.11,.135,.186,ink);
      box(x-.057,belt+.163,side*(w*.5+.105),.021,.09,.14,chrome);
      box(shift,belt+.012,side*w*.494,cab,.047,.045,chrome);
      box(shift+.215,belt-.11,side*w*.5,.205,.052,.041,trim);
      if(!pickup && !van && !truck)box(shift-.215,belt-.11,side*w*.5,.205,.052,.041,trim);
      box(shift+cab*.5-.048,belt+sill*.5,side*w*.45,.102,sill,.084,ink);
    }
    lamp?.(shell*.5,belt-.23,w*.33*side,.12,.19,.38,0xffedc7);
    lamp?.(-shell*.5,belt-.23,w*.33*side,.12,tall?.27:.18,.32,0xd62e19);
  }
}
