type Part="trunk"|"leg"|"sleeve"|"skirt";

export type CutPiece={
  // Flat material coordinates, without seam allowances, in metres.
  uv:Float32Array;
  columns:number;
  stitch:Uint16Array;
};
export type Draft={
  pieces:CutPiece[];
  rows:number;
  columns:number;
  girth:Float32Array;
  warp:Float32Array;
  weft:Float32Array;
  biasLeft:Float32Array;
  biasRight:Float32Array;
  area:Float32Array;
  seam:Uint8Array;
};

const length=(x:number,y:number)=>Math.sqrt(x*x+y*y);
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));

// An inseam closes one sleeve. Two seams join the front and back of a
// trouser leg. A bodice also has side-front panels and a flared skirt
// has multiple tapered gores. All seams share degrees of freedom, so
// even a compliant textile cannot open a gap at a stitch.
function edges(part:Part,n:number) {
  const quarter=Math.round(n/4);
  if(part==="sleeve") return [quarter];
  if(part==="leg") return [quarter,n-quarter];
  if(part==="trunk") {
    const dart=Math.max(1,Math.round(n/8));
    return [dart,quarter,n-quarter,n-dart];
  }
  const gores=n>=32 ? 8 : 4;
  return Array.from({length:gores},(_,j)=>Math.round(j*n/gores));
}

// Draft from the measured wrap at each station on the dressed guide.
// Most wearing ease is already present in its geometry. The small extra
// allowance permits bias movement away from the pinned yoke and cuffs.
export function draftPattern(points:Float32Array,columns:number,part:Part,ease=0):Draft {
  const count=points.length/3,rows=count/columns;
  if(!Number.isInteger(columns) || columns<8 || columns>96 || !Number.isInteger(rows) ||
    rows<2 || rows>96 || !Number.isInteger(ease) || ease<0 || ease>3 || !points.every(Number.isFinite))
    throw RangeError("Invalid sewing measurements");
  const index=(r:number,c:number)=>r*columns+(c+columns)%columns;
  const distance=(i:number,j:number)=>{
    const a=i*3,b=j*3;
    return Math.hypot(points[a]!-points[b]!,points[a+1]!-points[b+1]!,points[a+2]!-points[b+2]!);
  };
  const widths=new Float64Array(count),heights=widths.slice();
  const sideEase=[.005,-.002,.011,.021][ease]!;
  const lengthEase=[.002,-.001,.005,.009][ease]!;
  const girth=new Float32Array(rows);
  for(let r=0;r<rows;r++) {
    const h=r/(rows-1);
    const release=Math.min(1,3*h)*(part==="sleeve" && r===rows-1 ? 0 : 1);
    for(let c=0;c<columns;c++) {
      const i=index(r,c);
      const span=distance(i,index(r,c-1));
      if(!(span>.0001 && span<.6)) throw RangeError("Invalid panel width");
      widths[i]=span*(1+sideEase*release);
      girth[r]=girth[r]!+widths[i]!;
      if(r===0) continue;
      const depth=distance(i,i-columns);
      if(!(depth>.0001 && depth<.6)) throw RangeError("Invalid panel length");
      heights[i]=depth*(1+lengthEase*release);
    }
  }

  const borders=edges(part,columns);
  const area=new Float32Array(count),seam=new Uint8Array(count);
  const weft=area.slice(),warp=area.slice(),biasLeft=area.slice(),biasRight=area.slice();
  const pieces:CutPiece[]=[];
  for(let j=0;j<borders.length;j++) {
    const start=borders[j]!,end=borders[j+1]??borders[0]!+columns;
    const steps=end-start,stride=steps+1;
    const uv=new Float32Array(2*rows*stride);
    const stitch=new Uint16Array(rows*stride);
    const span=(a:number,b:number)=>length(uv[2*a]!-uv[2*b]!,uv[2*a+1]!-uv[2*b+1]!);
    let last=0;
    for(let r=0;r<rows;r++) {
      let measured=0;
      for(let c=1;c<=steps;c++) measured+=widths[index(r,start+c)]!;
      let width=measured;
      if(r>0) {
        // The side slope cannot exceed the available seam length.
        const change=1.84*Math.min(heights[index(r,start)]!,heights[index(r,end)]!);
        width=clamp(width,last-change,last+change);
      }
      let run=0;
      const first=r*stride;
      for(let c=0;c<=steps;c++) {
        const id=index(r,start+c),a=first+c;
        stitch[a]=id;
        if(c===0 || c===steps) seam[id]=1;
        if(c>0) run+=widths[id]!;
        uv[2*a]=width*(run/measured-.5);
      }
      if(r>0) {
        // Pair equal-length edges at either side of a tapered piece.
        // Different tapers need different drops on the flat pattern.
        const drop=(a:number)=>{
          const dx=uv[2*a]!-uv[2*(a-stride)]!;
          return Math.sqrt(Math.max(0,heights[stitch[a]!]!**2-dx*dx));
        };
        const left=drop(first),right=drop(first+steps);
        for(let c=0;c<=steps;c++) {
          const a=first+c;
          const v=c/steps;
          const side=left*(1-v)+right*v;
          const rise=side+.45*4*v*(1-v)*(drop(a)-side);
          uv[2*a+1]=uv[2*(a-stride)+1]!+rise;
        }
      }
      last=width;
    }
    pieces.push({uv,stitch,columns:stride});
    for(let r=0;r<rows;r++) for(let c=0;c<=steps;c++) {
      const a=r*stride+c,b=a-1,d=a-stride,e=d-1;
      const id=stitch[a]!;
      if(c) weft[id]=span(a,b);
      if(!r) continue;
      warp[id]=span(a,d);
      if(!c) continue;
      biasLeft[id]=span(a,e);
      biasRight[stitch[b]!]=span(b,d);
      const dx=uv[2*a]!-uv[2*e]!,dy=uv[2*a+1]!-uv[2*e+1]!;
      const ex=uv[2*b]!-uv[2*d]!,ey=uv[2*b+1]!-uv[2*d+1]!;
      const quarter=.125*Math.abs(dx*ey-dy*ex);
      for(const index of [stitch[a]!,stitch[b]!,stitch[d]!,stitch[e]!])
        area[index]=area[index]!+quarter;
    }
  }
  return {rows,columns,pieces,girth,warp,weft,biasLeft,biasRight,area,seam};
}
