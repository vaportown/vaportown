import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, MathUtils, Vector3, type Skeleton } from "three";
import { bandAt, sections } from "./fitness-sew";
import { skirtRise } from "./fitness-patterns";
import { bindWaist } from "./fitness-sew-hip";
import type { Profile } from "./roster";

const {smoothstep:smooth,lerp,clamp}=MathUtils;
const {abs,max,cos,sin,PI}=Math;
const bell=(x:number)=>Math.exp(-x*x);

// A pre-folded ankle skirt can run back on itself along a pleat.
// Draft gores from waist and seat tapes at the requested length.
// Both sides of the centre-back seam repeat the joint blend with
// distinct UVs. The kilt has a smooth apron and a straighter edge.
export function waistGores(body:BufferGeometry,skeleton:Skeleton,p:Profile,goal:number,box:boolean) {
  const g=new BufferGeometry();
  const rise=skirtRise(p),length=rise-goal;
  // Five dense rows for the stay, including the turned rim. Grow
  // towards the hem in steps proportional to the length of the cut.
  const course=[0,.004,.012,.022,.030,.034,.039,.052];
  const rows=Math.ceil((length-.052)/.024);
  for(let j=1;j<=rows;j++) course.push(.052+(length-.052)*j/rows);
  const columns=box ? 84 : 96;
  const stride=columns+1;
  const points=stride*course.length;
  const pos=new Float32BufferAttribute(new Float32Array(3*points),3);
  const uv=new Float32BufferAttribute(new Float32Array(2*points),2);
  const joints=new Uint16BufferAttribute(new Uint16Array(4*points),4);
  const mass=new Float32BufferAttribute(new Float32Array(4*points),4);
  const hip=skeleton.bones.findIndex(b=>b.name==="Hips");
  const ix:number[]=[];
  const size=sections(body.getAttribute("position"),body.index!.array,.796,1.135,.014,0,.025);
  const tape=bandAt(size);
  const q=new Vector3();
  const fullness=[.018,0,.034,.055,.087][p.legVolume]??.018;
  const ease=[0,-.0024,.006,.011][p.ease]??0;
  const air=.5*ease;
  const sweep=(.046+fullness+ease)*clamp(length/.469,.88,1.42);
  for(let i=0;i<=columns;i++) {
    const a=(2*(i%columns)/columns-1)*PI;
    const x=sin(a),z=cos(a);
    const at=(y:number)=>tape(q.set(.18*x,y,.025+.18*z))?.radius??.151;
    const natural=at(rise-.042),seat=at(.858);
    const pitch=.006*(1-smooth(z,-.73,.42));
    for(let j=0;j<course.length;j++) {
      const drop=course[j]!;
      const t=drop/length;
      const h=rise-drop+pitch*(1-smooth(drop,.042,.174));
      const flare=max(0,(drop-.036)/(length-.036));
      const band=.0097+air+.00145*bell((drop-.031)/.0046)+.00063*bell((drop-.004)/.0024);
      const stay=at(h)+lerp(band,.015+air,smooth(drop,.038,.087));
      const bias=lerp(natural+.011+air,seat+sweep,flare);
      const free=lerp(seat+.012+ease,stay,smooth(h,.792,.864));
      const broad=max(free,bias)+max(0,.025-abs(free-bias))**2/.1;
      const spread=smooth(drop,.033,.154);
      const phase=(box ? 12 : 16)*a-.24*t+.27*sin(3*a);
      const arc=cos(phase);
      const gate=box ? .37+.63*smooth(abs(a),.256,.739) : 1;
      const pressed=box ? 2*smooth(arc,-.934,.934)-1 : arc;
      const fold=(.0048+.0133*flare)*gate*(.804*pressed-.196*cos(2*phase));
      const offset=.007+.0039*cos(4*a+.58)+.002*sin(7*a);
      const swing=sin(6*a-.29*t);
      const radius=lerp(stay,broad+offset+fold+.0045*swing*flare,spread);
      const k=j*stride+i;
      const edge=box ? .0029*arc-.0024*swing : .0051*arc-.0047*swing;
      pos.setXYZ(k,x*radius,h+edge*flare*flare,.025+z*radius);
      // The daywear skirt's texture chart runs crosswise on the bolt.
      uv.setXY(k,.682+.255*t,.477-.455*i/columns);
      joints.setX(k,hip);
      mass.setX(k,1);
      if(i===columns || j===course.length-1) continue;
      const b=k+stride;
      if((i+j)%2) ix.push(k,b,k+1,k+1,b,b+1);
      else ix.push(k,b,b+1,k,b+1,k+1);
    }
  }
  g.setIndex(ix);
  g.setAttribute("position",pos);
  g.setAttribute("uv",uv);
  g.setAttribute("skinIndex",joints);
  g.setAttribute("skinWeight",mass);
  g.setAttribute("proximity",new Float32BufferAttribute(new Float32Array(3*points),3));
  bindWaist(g,body);
  g.computeVertexNormals();
  return g;
}
