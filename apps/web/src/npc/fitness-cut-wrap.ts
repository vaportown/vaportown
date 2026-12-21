import { MathUtils } from "three";
import { sewCollar } from "./fitness-cut-collar";
import { frontAngle, type Drafting } from "./fitness-cut-draft";

const {abs,PI,sin,cos,min}=Math;
const {smoothstep:smooth,lerp}=MathUtils;
const waist=1.055,knot=-.944;

// Follow the dress scoop from each shoulder. The underlap stops
// inside the fold at centre front. Only the outer edge reaches the tie.
function facing(d:Drafting,outer:boolean,crossed:boolean) {
  const full=outer || crossed;
  const length=full ? 1 : .56;
  let sweep=0;
  d.sheet(12,full ? 54 : 30,.043,.493*length,(u,v)=>{
    const t=v*length,x=outer ? u : 1-u;
    const edge=1.52*(1-t)**3-.27*t*t*(1-t)+knot*t**3;
    const top=lerp(1.41,waist,t*(.12+t*(.172+.708*t)));
    const turn=smooth(t,.11,.51);
    if(u===0) sweep=.043*turn/d.radius(outer ? edge : -edge,top,.004);
    const a=(outer ? 1 : -1)*(edge+x*sweep);
    const h=top-x*lerp(.036,.018,turn)*(1-smooth(t,.88,1));
    const overlap=smooth(t,.23,.47)*(1-smooth(t,.59,.711));
    const rise=outer ? (.0035*overlap+.0013*(1-x))*(1-smooth(t,.88,.965)) : 0;
    const roll=.00145*sin(PI*x)*(1-smooth(t,.89,.97));
    return {a,h,d:.0023+rise+roll,tone:.938+.062*x,rim:.043*x,motion:.23};
  });
}

export function wrapDress(d:Drafting,collar:number,depth:number) {
  const crossed=collar===6;
  if(!collar || crossed) {
    facing(d,false,crossed);
    facing(d,true,crossed);
  } else sewCollar(d,collar,"wrap",depth);
  // Both edges gather towards the tie. Leave the join at the back
  // and a seam allowance above the end of the diagonal.
  d.sheet(96,10,1,.05,(u,v)=>{
    const a=(u-.5)*2*PI;
    const gather=1-smooth(abs(frontAngle(a-knot)),0,.67);
    const overlap=crossed ? .002*(1-smooth(abs(a+knot),.26,.53)) : 0;
    const width=.05-.021*gather;
    const fold=sin(PI*v)*(.0012+.0008*gather*cos(4*PI*v));
    return {a,h:waist+.003*sin(a-knot)+width*(.5-v),
      d:.0027+.0027*gather+overlap+fold,tone:.849,rim:width*min(v,1-v),motion:.28};
  },"loop");
  // Two short folded ends emerge below the knot and fan apart over
  // the hip. Grade their widths against the fitted skirt at each row.
  for(const side of [-1,1]) {
    const length=side<0 ? .091 : .137;
    let sweep=0;
    d.sheet(9,18,.036,length,(u,v)=>{
      const center=knot+side*(.068+.214*sin(v*1.39));
      const h=waist-v*(length+.018*side*(u-.5));
      if(u===0) sweep=(.021+.015*smooth(v,0,.39))/d.radius(center,waist-v*length,.008);
      const lift=.0052*(1-smooth(v,.15,.49))+.0023*sin(PI*u);
      return {a:center+sweep*(u-.5),h,d:.0041+lift,tone:.916,motion:.39};
    });
  }
  const span=.042/d.radius(knot,waist,.016);
  d.sheet(12,10,.042,.047,(u,v)=>({
    a:knot+span*(u-.5+.21*(v-.5)),h:waist+.047*(.5-v)+.008*(u-.5),
    d:.0128+.005*sin(PI*u)+.0032*sin(PI*v),tone:.934,motion:.28,
  }));
}
