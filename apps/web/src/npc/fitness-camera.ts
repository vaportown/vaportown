import { MathUtils, type OrthographicCamera, type PerspectiveCamera, type Vector3, type Object3D } from "three";

const clamp=MathUtils.clamp;
const stops=[1,1.25,1.6,2,2.5,3.2,4,5];

// Coordinates are fractions of the unzoomed frame. Keep the selected
// point under the pointer as the lens changes, even after a resize.
export class Framing {
  x=0;
  y=0;
  private index=0;
  get zoom() {return stops[this.index]!;}
  get atLimit() {return this.index===stops.length-1;}
  pan(x:number,y:number) {
    const limit=1-1/this.zoom;
    this.x=clamp(x,0,limit);
    this.y=clamp(y,0,limit);
  }
  step(direction:number,u=.5,v=.5) {
    const old=this.zoom;
    this.index=clamp(this.index+Math.sign(direction),0,stops.length-1);
    const change=1/old-1/this.zoom;
    this.pan(this.x+change*u,this.y+change*v);
  }
  reset() {this.index=0;this.pan(0,0);}
}

const button=(id:string)=>document.getElementById(id) as HTMLButtonElement;
export function orbit(canvas:HTMLCanvasElement,invalidate:()=>void,pick:(u:number)=>void) {
  const lens=new Framing();
  const zoomIn=button("zoom-in"),zoomOut=button("zoom-out"),home=button("zoom-home");
  const angles=document.querySelectorAll<HTMLButtonElement>("#angles button");
  const label=document.getElementById("bearing")!;
  const zoom=document.getElementById("zoom")!;
  let view="",yaw=.22,tilt=0,single=false;
  let drag:{id:number;x:number;y:number;left:number;top:number;yaw:number;tilt:number;pan:boolean;moved:boolean}|undefined;
  function change() {
    zoomIn.disabled=lens.atLimit;
    zoomOut.disabled=lens.zoom===1;
    home.textContent=lens.zoom+"×";
    const degrees=Math.round(MathUtils.radToDeg(yaw));
    label.textContent=(degrees%360+360)%360+"°";
    for(const [i,angle] of angles.entries())
      angle.setAttribute("aria-pressed",String(Math.cos(yaw-i*Math.PI/2)>.99998));
    canvas.dataset.pan=String(lens.zoom>1);
    invalidate();
  }
  function reset() {
    yaw=.22;
    tilt=0;
    lens.reset();
    change();
  }
  function step(direction:number,u=.5,v=.5) {
    if(!single) return;
    lens.step(direction,u,v);
    change();
  }
  zoomIn.onclick=()=>step(1);
  zoomOut.onclick=()=>step(-1);
  home.onclick=()=>{lens.reset();change();};
  for(const [i,angle] of angles.entries()) angle.onclick=()=>{
    yaw=i*Math.PI/2;
    tilt=0;
    change();
  };
  canvas.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,tilt,left:lens.x,top:lens.y,pan:lens.zoom>1 && !e.shiftKey,moved:false};
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId) return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved && dx*dx+dy*dy<16) return;
    drag.moved=true;
    if(drag.pan) lens.pan(drag.left-dx/(canvas.clientWidth*lens.zoom),drag.top-dy/(canvas.clientHeight*lens.zoom));
    else {
      yaw=drag.yaw+dx*.011;
      tilt=clamp(drag.tilt+dy*.005,-.38,.71);
    }
    change();
  };
  canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId || drag.moved || single) return;
    const rect=canvas.getBoundingClientRect();
    pick((e.clientX-rect.left)/rect.width);
  };
  canvas.onlostpointercapture=()=>{drag=undefined;};
  canvas.ondblclick=e=>{
    if(!single) return;
    const rect=canvas.getBoundingClientRect();
    if(lens.zoom>1) lens.reset();
    else for(let i=0;i<3;i++) lens.step(1,(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
    change();
  };
  canvas.onkeydown=e=>{
    const dx=Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft");
    const dy=Number(e.key==="ArrowDown")-Number(e.key==="ArrowUp");
    if(dx || dy) {
      if(lens.zoom>1 && !e.shiftKey) lens.pan(lens.x+dx*.14/lens.zoom,lens.y+dy*.14/lens.zoom);
      else {
        yaw+=dx*Math.PI/24;
        tilt=clamp(tilt+dy*.075,-.38,.71);
      }
      change();
    } else if(e.key==="+" || e.key==="=") step(1);
    else if(e.key==="-") step(-1);
    else if(e.key==="Home") reset();
    else return;
    e.preventDefault();
  };
  return {
    reset,
    recenter:(direction?:number)=>{
      if(direction!==undefined) {yaw=direction;tilt=0;}
      lens.reset();
      change();
    },
    save(params:URLSearchParams) {
      for(const [k,v] of Object.entries({yaw,tilt,x:lens.x,y:lens.y,zoom:lens.zoom})) params.set(k,String(v));
    },
    restore(state:{yaw:number;tilt:number;x:number;y:number;zoom:number}) {
      yaw=state.yaw;
      tilt=state.tilt;
      lens.reset();
      if(stops.includes(state.zoom)) while(lens.zoom<state.zoom) lens.step(1);
      lens.pan(state.x,state.y);
      change();
    },
    get yaw(){return yaw;},
    get pitch(){
      const base=view==="feet" ? .183 : view==="one" ? .094 : view==="three" || view==="nine" ? .063 : 0;
      return base+tilt;
    },
    show(next:string,solo:boolean) {
      if(view===next) return;
      view=next;
      single=solo;
      zoom.hidden=!single;
      lens.reset();
      tilt=0;
      drag=undefined;
      change();
    },
    frame(camera:PerspectiveCamera|OrthographicCamera,pitch:number,width:number,height:number,distance:number) {
      camera.position.set(0,distance*Math.sin(pitch),distance*Math.cos(pitch));
      camera.rotation.x=-pitch;
      if(lens.zoom===1) camera.clearViewOffset();
      else camera.setViewOffset(width,height,lens.x*width,lens.y*height,width/lens.zoom,height/lens.zoom);
    },
  };
}

// Track production rig landmarks after pose, shoe support, and IK. The
// lens follows their midpoint in all three dimensions so orbiting still
// pivots about the chosen region during a lift or a stride.
export const landmarks=[
  ["Torso","Hips","Spine2",.96,.72],
  ["Shoulders","LeftArm","RightArm",.64,.83],
  ["Waist","Spine","Spine1",.68,.73],
  ["Hips","LeftUpLeg","RightUpLeg",.68,.71],
  ["Knees","LeftLeg","RightLeg",.64,.85],
  ["Left elbow","LeftForeArm","LeftForeArm",.49,.5],
  ["Right elbow","RightForeArm","RightForeArm",.49,.5],
  ["Left hand","LeftHand","LeftHandMiddle1",.343,.34],
  ["Right hand","RightHand","RightHandMiddle1",.343,.34],
  ["Neck","Neck","Head",.285,.35],
  ["Chest","LeftBreast","RightBreast",.536,.58],
  ["Abdomen","Hips","Spine1",.493,.56],
  ["Glutes","LeftUpLeg","RightUpLeg",.495,.587],
  ["Left foot","LeftFoot","LeftToeBase",.304,.377],
  ["Right foot","RightFoot","RightToeBase",.304,.377],
  ["Left wrist","LeftHand","LeftHand",.219,.237],
  ["Right wrist","RightHand","RightHand",.219,.237],
  ["Left upper arm","LeftArm","LeftForeArm",.478,.411],
  ["Right upper arm","RightArm","RightForeArm",.478,.411],
  ["Left forearm","LeftForeArm","LeftHand",.382,.339],
  ["Right forearm","RightForeArm","RightHand",.382,.339],
  ["Left thigh","LeftUpLeg","LeftLeg",.555,.461],
  ["Right thigh","RightUpLeg","RightLeg",.555,.461],
  ["Left calf","LeftLeg","LeftFoot",.51,.412],
  ["Right calf","RightLeg","RightFoot",.51,.412],
] as const;

// The prop is in model space. Frame a sphere around the whole open
// fan or wand so neither the tip nor the wrist is lost during a sweep.
export function handFrame(action:number,side:number,region:number) {
  if(region!==7+side || action<6) return;
  if(action===6) return {height:.363,offset:.065};
  if(action===7) return {height:.493,offset:.105};
  return {height:.557,offset:.122};
}

export function tracking(select:HTMLSelectElement) {
  for(const [i,[name]] of landmarks.entries()) select.add(new Option(name,String(i)));
  const region=()=>landmarks[select.selectedIndex]??landmarks[0];
  return {
    foot:()=>region()[1].endsWith("Foot"),
    hand:()=>region()[1].endsWith("Hand"),
    initialYaw:()=>{
      const [name]=region();
      if(name==="Glutes") return Math.PI;
      if(name==="Chest" || name==="Abdomen") return 0;
      if(name==="Left foot") return Math.PI*.5;
      if(name==="Right foot") return -Math.PI*.5;
      return undefined;
    },
    frame:(aspect:number)=>Math.max(region()[3],region()[4]/aspect),
    bind(model:Object3D) {
      const joints=landmarks.map(([,a,b])=>[a,b].map(name=>model.getObjectByName(name)!));
      return (point:Vector3)=>{
        const [first,second]=joints[select.selectedIndex]??joints[0]!;
        const a=first!.matrixWorld.elements,b=second!.matrixWorld.elements;
        return point.set((a[12]+b[12])/2,(a[13]+b[13])/2,(a[14]+b[14])/2);
      };
    },
  };
}
