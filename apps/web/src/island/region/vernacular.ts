// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { core, foot, frontage, reachable, shell } from "./architecture";
import type { Building } from "./buildings";
import { hash, type Style } from "./districts";
import { frame, type Blocks, type Point } from "./mesh";
import type { Road } from "./roads";
import { fittings, mappedRoof, storeys } from "./roofscape";
import { rooftop } from "./rooftops";
import { climate } from "./vernacular-climate";
import { balcony } from "./night-buildings";

// One character per Köppen-Geiger class followed by an optional repeat
// count. Keep sampling synchronous even when the first tile arrives offline.
const classes = new Uint8Array(720 * 360);
let offset = 0;
for (const row of climate) {
  for (const [run] of row.matchAll(/[a-zA-Z]\d*/g)) {
    const ch = run.charCodeAt(0);
    const end = offset + (Number(run.slice(1)) || 1);
    classes.fill(ch >= 97 ? ch - 97 : ch - 65 + 26, offset, end);
    offset = end;
  }
}

function koppen(lon:number, lat:number) {
  const col = (Math.floor((lon+180)*2)%720+720)%720;
  const row = Math.max(0,Math.min(359,Math.floor((90-lat)*2)));
  return classes[row*720+col] ?? 0;
}

// Af and Am on the historical climate grid. Pair this coarse climate
// test with mapped forest polygons before drawing a rain forest.
export function humidTropics(lon:number,lat:number) {
  const code=koppen(lon,lat);
  return code===1 || code===2;
}

export function ecology(lon:number, lat:number) {
  const code = koppen(lon,lat);
  // Offshore and islands smaller than a cell have no classification.
  if (!code) return Math.abs(lat)>67?"polar":Math.abs(lat)>53?"boreal":Math.abs(lat)<24?"tropical":"temperate";
  if (code<=3) return "tropical";
  if (code<=7) return "arid";
  if (code>=29) return "polar";
  if (code>=17) return "boreal";
  return "temperate";
}

// Local housing stock is an interpretation. Climate sets the constraints,
// geography shapes the materials, and each block has its own favourite finish.
const materials = {
  ochre:  {walls:[0xf5daab,0xd59f71,0xc97e57,0xd1ad92,0xf6ead3], roofs:[0xdeaa75,0xe2c1a5,0xc89467], ink:0x267878, trim:0xffefce},
  coral:  {walls:[0xe88683,0xffcc68,0x80c6ba,0x94bdd5,0xcc9bb6], roofs:[0xd9c5ae,0xc7624b,0x9a5847,0xe2d9c8,0x8ca8a3,0xceb490,0xcd8260], ink:0x245563, trim:0xfff1d1},
  canopy: {walls:[0xddbb81,0xf3d5bb,0xd98762,0xf2e3cc,0x88b8a4], roofs:[0xb86346,0x4f7873,0x754942], ink:0x5d3b34, trim:0xf7ddac},
  tile:   {walls:[0xf2ebda,0xcbbcac,0xe8dbc2,0xb4bfc2,0xae8475], roofs:[0x37515b,0x555765,0x577778], ink:0x983b34, trim:0xf6e2bc},
  terra:  {walls:[0xe3ac7d,0xfaf0d6,0xf1daab,0xe0a48f,0xefeadf], roofs:[0xb95839,0xcb7353,0xa24c36], ink:0x335c67, trim:0xffefd0},
  timber: {walls:[0xb15041,0xdbac5f,0xbdd3d6,0x629390,0xeeebd2], roofs:[0x5b5860,0x465468,0x984836], ink:0x324654, trim:0xfbf7ed},
  brick:  {walls:[0x9e5345,0xb97253,0xb4977c,0x82483d,0xd6bd9f], roofs:[0x676063,0x858582,0xa3a09b,0x4b575b,0xc4b99d,0x94a9a1], ink:0x36434a, trim:0xf1d8bb},
  stone:  {walls:[0xe4cfa8,0xeddfc2,0xbcb29f,0xd9a288,0xb7c3bb], roofs:[0x556479,0x647c80,0x6c6771], ink:0x34505e, trim:0xf6e8d3},
} as const;
type Region = keyof typeof materials;
function region(lon:number, lat:number):Region {
  const zone = ecology(lon,lat);
  if (zone==="arid") return "ochre";
  if (zone==="polar" || lat>=58 || lat<=-46) return "timber";
  if (zone==="tropical") return lon < -30 && lon > -112 ? "coral":"canopy";
  if (lon>=100 && lon<148 && lat>=14 && lat<49) return "tile";
  if (zone==="boreal" && (lat>=51 || lon>=48)) return "timber";
  if (lon>=-125 && lon<-55 && lat>=34) return "brick";
  if (lon>=-10 && lon<48 && lat>45) return "stone";
  return "terra";
}

// Independent of local metre origin, arrival order, and level of detail.
function roll(home:Building, salt:number) {
  return hash(home.id % 65536, Math.floor(home.id/65536), salt);
}
export function localStyle(lon:number, lat:number, home:Building):Style {
  if (home.height>=32) return "highrise";
  const district = region(lon,lat);
  if (Math.min(home.maxX-home.minX,home.maxZ-home.minZ)>37 && home.height<15) return "loft";
  if (home.height>=12) return "apartment";
  if (district==="brick") return roll(home,18)<.38?"loft":"apartment";
  if (district==="timber" || district==="canopy" || district==="tile") return "cottage";
  return "stucco";
}

// Restrict whole-building roof changes to convex lots. Keep internal gardens
// and alleys open. Each intermediate ring stays within the original polygon.
function convex(p:number[]) {
  if (p.length>32) return false;
  for (let i=0;i<p.length;i+=2) {
    const j=(i+2)%p.length, k=(i+4)%p.length;
    if ((p[j]!-p[i]!)*(p[k+1]!-p[j+1]!) < (p[j+1]!-p[i+1]!)*(p[k]!-p[j]!)) return false;
  }
  return true;
}

type Palette = { wall:number; roof:number; ink:number; trim:number; finish:number };
function roofline(b:Blocks, home:Building, base:number, rise:number, area:Region, palette:Palette) {
  const {roof}=palette, p=home.outline;
  // Align the ridge to the longest wall, even before road tiles arrive.
  const {u,v,depth,span}=frontage(home);
  const ridge = Math.min(.79, Math.max(.15, 1-.65*depth/span));
  const profile =
    area==="stone" ? [[1,1,0],[.88,.72,.83],[.7,.6,1]] :
    area==="tile" ? [[1,1,0],[.91,.66,.16],[ridge,.06,1]] :
    area==="canopy" ? [[1,1,0],[.75,.52,.54],[.68,.46,.54],[.68,.46,.68],[ridge,.09,1]] :
    [[1,1,0],[ridge,.055,1]];
  // Only scale nonuniformly if the plan is a rectangle.
  const rect=p.length===8 && Math.abs(span*depth - Math.abs(
    (p[2]!-p[0]!)*(p[7]!-p[1]!)-(p[3]!-p[1]!)*(p[6]!-p[0]!)))<.05;
  const at = (i:number, layer:number):Point=>{
    const row=profile[layer]!;
    const dx=p[i]!-home.x, dz=p[i+1]!-home.z;
    const a=(dx*u+dz*v)*(rect?row[0]!:row[1]!), d=(-dx*v+dz*u)*row[1]!;
    return [home.x+u*a-v*d,base+rise*row[2]!,home.z+v*a+u*d];
  };
  for (let i=0;i<p.length;i+=2) {
    const j=(i+2)%p.length;
    for (let k=1;k<profile.length;k++) {
      b.roof(at(i,k-1),at(i,k),at(j,k),roof,u,v,true,at(j,k-1));
    }
    b.roof(at(i,profile.length-1),[home.x,base+rise,home.z],at(j,profile.length-1),roof,u,v,true);
  }
}

export function buildLocal(b:Blocks, home:Building, y:number, style:Style, detail:number,
  road:Road|undefined, lon:number, lat:number) {
  const district = region(lon,lat), mat = materials[district];
  const block = hash(Math.floor(lon*265),Math.floor(lat*290),31);
  const r = roll(home,75), h=home.height;
  const wall = mat.walls[Math.floor((roll(home,5)<.45 ? block : roll(home,1))*mat.walls.length)]!;
  const roof = home.roofColor??mat.roofs[Math.floor(roll(home,2)*mat.roofs.length)]!;
  const tower=style==="highrise";
  const finishSeed=roll(home,15)<.32 ? block : roll(home,57);
  const finish=tower ? 3+Math.floor(finishSeed*4) : finishSeed<.42?1:finishSeed<.9?2:3;
  const bayWidth=tower ? 1.46+finishSeed*1.27 : style==="loft"?3.8:2.28+finishSeed*1.43;
  const palette = {wall: home.wallColor??(tower && roll(home,72)<.62 ?
    [0x82acbf,0xd2b68a,0x4a788b,0xe1d8bc][finish-3]! : wall),
    roof,trim:mat.trim,ink:mat.ink,finish};
  // Keep measured setbacks, spires and podiums.
  // Above-ground pieces start exactly at the mapped level with no plinth.
  if (home.parts?.length) {
    for (const part of home.parts) {
      const base=y+part.base;
      const stories=part.height<2 ? 0 : Math.max(1,Math.round(part.height/3.4));
      shell(b,part,base,base+part.height,part.wallColor??palette.wall,part.roofColor??roof,stories,bayWidth,part.outline,part.base===0,finish,home,style);
    }
    return;
  }
  const radius=core(home);
  const slope = district==="brick" ? .21 : district==="ochre" ? 0 :
    district==="coral" ? .54 : district==="timber" ? .93 : .75;
  const axis=frontage(home);
  const mapped=mappedRoof(b,home,axis,y+h,palette.wall,roof,palette.trim,detail);
  const rise=mapped?.rise??(!home.roofShape && !home.holes?.length && !tower &&
    style!=="loft" && radius>1.7 && h>4 && r<slope && convex(home.outline)
    ? Math.min(h*.27,radius*(district==="timber"?.97:.57),4.6):0);
  const eave=h-rise, stories=storeys(home,eave,style==="loft"?4.2:3.3);
  shell(b,home,y,y+eave,palette.wall,roof,stories,bayWidth,home.outline,true,finish,home,style,mapped?.cover);
  if (rise && !mapped) roofline(b,home,y+eave,rise,district,palette);
  else if (!rise && h>4) {
    if (!rooftop(b,home,y+h,style,detail,radius,axis,palette.trim,district)){
      if(!tower && radius<4.4 && axis.depth<12)fittings(b,home,y+h,axis,detail,palette.trim);
      else if(radius>1.7)crown(b,home,y+h,radius,district,palette,detail,lat);
    }
    if (detail && !tower && home.outline.length<=48 && r>.48) parapet(b,home,y+h,palette.trim);
  }
  if (detail) {
    facade(b,home,road,y,eave,stories,district,palette,detail);
  }
}

type Facade = ReturnType<typeof frame>;

// Fit secondary roofs in an inscribed circle, leaving skylights and alleys
// untouched. The largest silhouettes survive the switch to distant tiles.
function crown(b:Blocks, home:Building, top:number, radius:number, district:Region,
  palette:Palette, detail:number, lat:number) {
  const {x,z}=home, f=frontage(home), {ink,trim,roof}=palette;
  const {box,at}=frame(b,x,top,z,f.u,f.v);
  const pick=roll(home,9), tower=home.height>=32;
  const r=Math.min(tower?14:11,radius*(.54+.31*roll(home,601)),home.height*(tower?.16:.59));
  if ((tower && pick<.27) || (district==="ochre" && pick<.31)) {
    const h=Math.min(3.6,r*(.34+roll(home,145)*.6),home.height*.15);
    box(0,0,0,r,h,r*.7,roll(home,228)<.5?trim:roof);
    if (detail) {
      for (let i=1;i<=2;i++) box(0,h*i*.33,0,r+.07,.096*h,r*.7+.07,ink);
      if(tower && pick>.15) box(0,h,0,.31,Math.min(home.height*.045,6),.31,trim);
    }
  } else if (detail && district==="brick" && pick<.38 && home.height>9) {
    // Water tank on steel legs.
    const size=Math.min(1.9,r);
    for (let j=0;j<8;j++) {
      const rim=(i:number,y:number)=>at(size*Math.sin(i*Math.PI/4),y,size*Math.cos(i*Math.PI/4));
      b.quad(rim(j,1),rim(j,3.2),rim(j+1,3.2),rim(j+1,1),j%2?0x986341:0x83583e);
      b.triangle(rim(j,3.2),rim(j+1,3.2),at(0,3.85,0),ink);
      if (j%2===0) box(.72*size*Math.sin(j*Math.PI/4),0,.72*size*Math.cos(j*Math.PI/4),.2,1.1,.2,ink);
    }
    box(0,.92,0,size*1.45,.12,size*1.45,ink);
  } else if (detail && pick>.82) {
    // Equator-facing solar glass. Tilt varies with latitude.
    const s=lat>0?1:-1, slope=Math.min(.26,Math.abs(lat)*.006);
    for (let i=0;i<3;i++) {
      const a=(i-1)*.5*r;
      const panel=(end:number,z:number):Point=>[x+a+end*.22*r,top+.19+r*slope*(1-z),home.z+s*z*r*.64];
      b.quad(panel(-1,-1),panel(-1,1),panel(1,1),panel(1,-1),i===1?0x415d83:0x2f4967);
      for (const end of [-1,1]) {
        const [px,py,pz]=panel(0,end*.82);
        b.quad([px-.09,top,pz],[px-.09,py,pz],[px+.09,py,pz],[px+.09,top,pz],ink);
      }
    }
  } else if (detail && district!=="timber" && pick<.52 && r>2.3) {
    // Pergola framing a roof garden, with openings between the beams.
    const h=Math.min(2.46,r*.81);
    for (const side of [-1,1]) {
      box(side*.53*r,0,0,.31*r,.43,.99*r,ink);
      box(side*.53*r,.43,0,.26*r,.36+.45*roll(home,side*73),1.03*r,0x729257);
      for (const end of [-1,1]) box(side*.34*r,0,end*.55*r,.16,h,.16,trim);
    }
    for(let j=0;j<4;j++) box(0,h,(j-1.5)*.37*r,.86*r,.15,.21*r,trim);
  } else if (detail && pick<.69 && r>2.1) {
    // A staggered penthouse, staircase block, or skylight on a flat roof.
    const h=Math.min(tower?6:2.63, r*(.17+roll(home,82)*.51));
    box(.17*r,0,-.15*r,.96*r,h,.65*r,roll(home,155)>.5?palette.wall:trim,h>2.4);
    box(.17*r,h,-.15*r,1.02*r,.2,.74*r,ink);
    if (r>5) box(-.42*r,0,.32*r,.45*r,.72*h,.55*r,0x9e9c94);
  }
}

// Parapets trace large, irregular roofs even when the centre is a courtyard.
function parapet(b:Blocks, home:Building, y:number, ink:number) {
  const p=home.outline, h=.4+.54*roll(home,27);
  for (let i=0;i<p.length;i+=2) {
    const j=(i+2)%p.length;
    const x=p[i]!, z=p[i+1]!, u=p[j]!, v=p[j+1]!;
    b.quad([x,y,z],[x,y+h,z],[u,y+h,v],[u,y,v],ink);
  }
}

// Small fittings use two-sided plates. Keep railings, reveals, and glass in
// the same indexed mesh without paying for five box faces on every slat.
function plate(b:Blocks, face:Facade, x:number, y:number, z:number, w:number, h:number, color:number, pane=false) {
  const {at}=face;
  b.quad(at(x-w/2,y,z),at(x-w/2,y+h,z),at(x+w/2,y+h,z),at(x+w/2,y,z),color,pane?1:0,1,0,7);
}

function arcade(b:Blocks, face:Facade, w:number, palette:Palette) {
  const {at,box}=face;
  const n=Math.min(6,Math.max(1,Math.floor(w/3.1))), span=w/n;
  const radius=Math.min(1.4,span*.42);
  const door=Math.floor((n-1)/2);
  plate(b,face,0,-.25,.04,w,3.6,palette.wall);
  for(let i=0;i<n;i++) {
    const x=(i+.5-n/2)*span;
    // Shadowed portico behind a cut stone arch.
    plate(b,face,x,-.25,.08,2*radius,2.15,0x33363e);
    if(i!==door) {
      for (const s of [-1,1]) plate(b,face,x+s*radius*.44,.53,.15,radius*.76,1.36,i%3?0x60888d:0xd5a162,true);
      box(x,.38,.16,2*radius,.17,.39,palette.ink);
    }
    for(const side of [-1,1]) box(x+side*(radius+.085),-.25,.13,.19,2.15,.36,palette.trim);
    const arch=(j:number,r:number)=>at(x+r*Math.cos(j*Math.PI/6),1.9+.86*r*Math.sin(j*Math.PI/6),.31);
    for(let j=0;j<6;j++) {
      const left=arch(j,radius),right=arch(j+1,radius);
      b.triangle(at(x,1.9,.08),left,right,0x33363e);
      b.quad(left,arch(j,radius+.18),arch(j+1,radius+.18),right,palette.trim);
    }
  }
  return (.5+door-n/2)*span;
}

function entrance(b:Blocks, face:Facade, w:number, h:number, district:Region, palette:Palette, pick:number, tenant=false) {
  const {box,at}=face, {trim,ink}=palette;
  const portico = !tenant && (district==="ochre" || district==="terra" || district==="coral") && pick<.69 && h>3.6;
  const center=portico ? arcade(b,face,w,palette) : 0;
  box(center,-.34,.14,1.54,2.78,.13,trim);
  plate(b,face,center,-.18,.23,1.27,2.48,ink);
  for(const s of [-1,1]) plate(b,face,center+s*.285,1.04,.28,.48,1.06,0x8db0b4,true);
  box(center,-.44,.37,1.72,.65,.74,0xb6aaa1);
  if(portico || tenant) return;
  const wide=Math.min(7.6,w*.88);
  if (district==="tile") {
    box(0,2.55,.35,wide,.21,.9,palette.roof);
    for(let i=-1;i<=1;i++) box(i*.55,2.02,.69,.51,.54,.12,ink);
    if(w>=5) for(const s of [-1,1]) {
      for(let j=0;j<4;j++) plate(b,face,s*(wide/2-.17-j*.21),.34,.18,.085,1.9,0x6a4733);
      box(s*1.08,1.87,.54,.29,.67,.31,0xffb455);
    }
  } else if (pick<.59) {
    const n=9;
    for(let j=0;j<n;j++) {
      const left=wide*(j/n-.5),right=left+wide/n,col=j%2?trim:ink;
      b.quad(at(left,2.49,.98),at(left,2.85,.04),at(right,2.85,.04),at(right,2.49,.98),col);
      b.quad(at(left,2.32,.98),at(left,2.49,.98),at(right,2.49,.98),at(right,2.32,.98),col);
    }
  } else {
    box(0,2.59,.4,wide,.19,1.17,ink);
    for(const s of [-1,1]) box(s*(wide*.5-.2),-.25,.83,.12,2.84,.12,trim);
  }
}

function facade(b:Blocks, home:Building, road:Road|undefined, y:number, eave:number,
  stories:number, district:Region, palette:Palette, detail:number) {
  const f=frontage(home,road);
  if (f.width<3.3 || eave<3 || b.occupied(home.id,f.x+.78*f.v,f.z-.78*f.u)) return;
  const face=frame(b,f.x,y,f.z,f.u,f.v), {box,at}=face;
  const w=f.width-.15;
  const {trim,ink}=palette;
  const variant=roll(home,13);
  box(0,eave-.22,.1,w,.24,.36,trim);
  const curb=road && foot(road,f.x,f.z);
  if (road && curb && (curb.x-f.x)*f.v-(curb.z-f.z)*f.u < road.width/2+.97) return;
  if (home.height<32 && detail===2 && stories>1 && eave/stories>2.4) {
    const rail=district==="timber" || district==="tile" ? ink : trim;
    for (let j=1;j<Math.min(stories,5);j++) {
      const span=Math.min(w*.85,10), base=j*eave/stories;
      if (j===1 && base<3.34) continue;
      if (variant>.24) {
        box(0,base,.41,span,.19,1,rail);
        box(0,base+.92,.84,span,.11,.12,ink);
        balcony(b,home.id,j,at,0,base+.99,.93,span);
        const n=Math.min(11,Math.ceil(span/.65));
        for (let i=0;i<=n;i++) plate(b,face,(span-.13)*(i/n-.5),base+.19,.84,.09,.73,rail);
        if (district!=="timber" && variant>.51) {
          const side=(j%2?1:-1)*span*.24;
          box(side,base+.19,.56,span*.44,.36,.42,0xb26342);
          b.leaves=true;
          for(let i=0;i<5;i++) {
            const x=side+(i-2)*span*.078;
            const h=base+1.11+.24*Math.sin(variant*5+3*j+i*7);
            const tip=at(x,h,.62);
            const a=at(x-span*.068,base+.52,.55), c=at(x+span*.068,base+.52,.55);
            const leaf=at(x+.07,base+.83,.97),end=at(x-.08,base-.11+.21*Math.cos(i*j),1.12);
            b.triangle(a,tip,leaf,i%2?0x7d9c52:0x94ac60);
            b.triangle(c,leaf,tip,0x60814e);
            b.triangle(a,leaf,end,0x486f45);
            b.triangle(c,end,leaf,0x5e8242);
          }
          b.leaves=false;
        }
      } else {
        // Timber or enamel sun screens.
        for(let i=0;i<4;i++) {
          const y=base+.65+.37*i;
          b.quad(at(-w*.44,y,.51),at(-w*.44,y+.19,.04),at(w*.44,y+.19,.04),at(w*.44,y,.51),ink);
        }
      }
    }
  }
  if (detail===2 && reachable(b,home,road,y)) entrance(b,face,w,eave,district,palette,roll(home,33),!!home.use);
}
