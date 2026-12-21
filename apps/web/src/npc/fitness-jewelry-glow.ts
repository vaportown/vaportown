import * as T from "three";
import { gauge } from "./fitness-jewelry-size";
import { station, sweep, tau, workshop, type Oval, type Setting } from "./fitness-jewelry-bands";
import { diffuser, stationU } from "./fitness-kinetic-party-lamp";

// Flexible light pipes, sleeved joiners and a strip of individual
// diffusers. Positions and sections share the fitted wrist's frame.
export function lightBracelet(name:string,cfg:Setting,oval:Oval) {
  const {add,block,finish}=workshop(cfg,name);
  const k=gauge(cfg.size);
  if(cfg.style===12) {
    const width=13.48*k;
    // Continuous silicone substrate and metal rails beside each lens.
    add(sweep(oval,{width,depth:2.02,power:.47,count:104}),"rubber");
    for(const edge of [-1,1])add(sweep(oval,{width:1.16*k,depth:2.66,power:.58,count:104,
      center:edge*(width*.5-.65*k)}));
    const radius=oval.x+oval.y+5,slots=2*Math.round(Math.PI*radius/13.5);
    // Uniform arc-length spacing around a noncircular section keeps
    // the pitch constant where the band wraps around the ulna.
    const arc=new Float64Array(193);
    for(let i=1;i<arc.length;i++) {
      const a=tau*(i-.5)/(arc.length-1);
      arc[i]=arc[i-1]!+tau/(arc.length-1)*Math.hypot((oval.x+2.6)*Math.cos(a),(oval.y+2.6)*Math.sin(a));
    }
    const spacing=arc[192]!/slots;
    for(let i=0,j=0;i<slots;i++) {
      const d=(i+.5)*spacing;
      while(j<191 && arc[j+1]!<d)j++;
      const a=tau*(j+(d-arc[j]!)/(arc[j+1]!-arc[j]!))/192;
      const face=station(oval,a,2.18);
      const lens=block(spacing*.772,2.32,width*.716,.827);
      add(stationU(lens,x=>(i+.5+x/spacing)/slots),"light",face);
      if(i%3===0)add(block(.51,1.21,width*.77,.182), "metal",station(oval,a-Math.PI/slots,2.03));
    }
    add(block(8.44,4.03,13.79*k,1.03),"metal",station(oval,Math.PI,2.12));
    add(block(6.53,4.55,10.17*k,1.08),"rubber",station(oval,Math.PI,2.64));
  } else {
    const single=cfg.style===10;
    const w=single?5.32:3.806;
    for(const row of single?[0]:[-1,0,1]) {
      const shift=single?0:.683*Math.sin(1.9*row);
      const z=row*4.66*k,diameter=w*Math.sqrt(k);
      const path=sweep(oval,{width:w*k,depth:diameter,power:1,count:112,steps:16,center:z,
        shape:(a,p)=>{p.z+=k*(single?.23:.42)*Math.cos(a+shift);}});
      add(stationU(path,(_x,_y,_z,u)=>u+row/3),"light");
      const a=Math.PI+shift;
      const collar=station(oval,a,diameter*.5,z-k*(single?.23:.42)*Math.cos(shift*2));
      add(block(single?12.7:9.38,diameter+.728,(w+.71)*k,1.57),"metal",collar);
      for(const d of [-1,1])add(block(.72,diameter+1.022,(w+1.024)*k,.245)
        .translate(d*(single?4.76:3.21),0,0),"rubber",collar);
    }
  }
  return finish({
    rubber:()=>new T.MeshStandardMaterial({color:0x191c28,roughness:.57}),
    light:()=>diffuser(cfg.style===12?1.34:1.17),
  });
}
