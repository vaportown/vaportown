import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from "three";

// The knit is a small periodic yarn model in millimetres. Sample the
// strand crossings once, then filter that relief as the cloth deforms.
// Stitch mesh reference: https://research.cs.cornell.edu/stitchmeshes/
const columns=28, courses=10, wale=3.35, rise=2.76;
const width=columns*wale,height=courses*rise, nx=336,ny=120;
const sx=width/nx,sy=height/ny;
const {abs,sin,cos,sqrt,min,max,PI}=Math;

function loops(rib:boolean) {
  const field=new Float32Array(nx*ny).fill(-1.5);
  const samples=20;
  const repeat=rib ? 4 : columns;
  const rows=rib ? 1 : courses;
  const nxTile=nx*repeat/columns,nyTile=ny*rows/courses;
  // Each straight interval of a loop sweeps a circular yarn. Wrapping
  // the footprint at both boundaries also wraps the yarn crossings.
  function sweep(x0:number,y0:number,z0:number,x1:number,y1:number,z1:number,r:number) {
    const lo=Math.floor((min(x0,x1)-r)/sx),hi=Math.ceil((max(x0,x1)+r)/sx);
    const bottom=Math.floor((min(y0,y1)-r)/sy),top=Math.ceil((max(y0,y1)+r)/sy);
    const a=x1-x0,b=y1-y0,c=z1-z0;
    const inv=1/max(.0001,a*a+b*b);
    for(let j=bottom;j<=top;j++) {
      const start=((j+nyTile*3)%nyTile)*nx;
      const y=(j+.5)*sy-y0;
      for(let i=lo;i<=hi;i++) {
        const x=(i+.5)*sx-x0;
        const t=min(1,max(0,(a*x+b*y)*inv));
        const dx=x-a*t,dy=y-b*t,h=r*r-dx*dx-dy*dy;
        if(h<0) continue;
        const index=start+(i+nxTile*3)%nxTile;
        field[index]=max(field[index]!,z0+c*t+sqrt(h));
      }
    }
  }
  for(let j=0;j<rows;j++) for(let i=-repeat/2;i<repeat/2;i++) {
    // The two five-stitch bundles swap positions at the repeat.
    // The neighbouring twist crosses twice in the same height.
    // A pair of standing ribs separates the cables.
    const inner=abs(i+.5)<5,outer=abs(i+.5)>10;
    const plain=rib || !inner && !outer;
    const center=outer && !rib ? i<0 ? -columns/2 : columns/2 : 0;
    const offset=i+.5-center;
    const side=offset>0 ? 1 : -1;
    const span=inner ? 2.5 : 2;
    const local=offset-span*side;
    const raised=rib ? i>=0 : abs(i+.5)>6 && abs(i+.5)<9;
    const face=plain && !raised ? -1 : 1;
    const radius=face>0 ? .875 : .841;
    let x=0,y=0,z=0;
    for(let k=0;k<=samples;k++) {
      const a=2*PI*(k/samples-.5);
      const around=a/(2*PI)+.186*sin(a),v=j+.803*cos(a);
      const curl=face*(-.518*cos(2*a)+.077*sin(3*a));
      let u=offset+around,lift=raised ? .41 : -.45;
      if(!plain) {
        const phase=(v+(inner ? .91 : 2.36))*(inner ? 1 : -2)*PI/courses;
        const s=sin(phase),over=side*cos(phase);
        const exchange=s*(1.44-.44*s*s);
        u=center+local+around+side*span*exchange;
        const arc=(local+around)/span;
        lift=1.36-.95*arc*arc+over*(inner ? 1.56 : 1.17);
      }
      const X=u*wale,Y=v*rise,Z=lift+curl;
      if(k) sweep(x,y,z,X,Y,Z,radius);
      x=X;y=Y;z=Z;
    }
  }
  if(rib) for(let j=0;j<ny;j++) for(let i=0;i<nx;i++)
    field[j*nx+i]=field[(j%nyTile)*nx+i%nxTile]!;
  return field;
}

let tile:DataTexture|undefined;

// RG contain surface slopes, B stores the self-shadow of the stitches,
// and A holds a separate two-by-two rib for the turned bands.
export function cableTile() {
  if(tile) return tile;
  const h=loops(false),band=loops(true);
  const data=new Uint8Array(nx*ny*4);
  const byte=(x:number)=>min(255,max(0,Math.round(255*x)));
  function point(i:number,j:number) {return h[(j+ny)%ny*nx+(i+nx)%nx]!;}
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) {
    const id=j*nx+i,k=id*4;
    const x=point(i+2,j)-point(i-2,j),y=point(i,j+2)-point(i,j-2);
    const X=point(i+6,j)-point(i-6,j),Y=point(i,j+6)-point(i,j-6);
    const dx=(x*.157+X*.031)/sx,dy=(y*.157+Y*.031)/sy;
    const e=.54/max(1,sqrt(dx*dx+dy*dy));
    const neighborhood=.25*(point(i+4,j)+point(i-4,j)+point(i,j+4)+point(i,j-4));
    const shade=h[id]!-neighborhood;
    data[k]=byte(.5+e*dx);
    data[k+1]=byte(.5+e*dy);
    data[k+2]=byte(.359+.116*h[id]!+.206*shade);
    data[k+3]=byte(.40+.304*band[id]!);
  }
  tile=new DataTexture(data,nx,ny);
  tile.name="Cabled stockinette";
  tile.wrapS=tile.wrapT=RepeatWrapping;
  tile.magFilter=LinearFilter;
  tile.minFilter=LinearMipmapLinearFilter;
  tile.generateMipmaps=true;
  tile.anisotropy=8;
  tile.needsUpdate=true;
  return tile;
}
export const cableRepeat=[width*.001,height*.001] as const;
