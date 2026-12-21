import * as T from "three";

export type Optics={focal:number;distance:number;focus:number;aperture:number};
const filmHeight=.024;

export function qualityPlan(mode:string,view:string,people:number,width:number,height:number,dpr:number) {
  const auto=mode==="auto";
  const mobile=mode==="mobile";
  const group=mode==="crowd" || (auto && people>3);
  const fine=mode==="detail";
  const close=view==="face" || view==="detail";
  const portrait=view.startsWith("face");
  // Also limit physical pixels on Retina and oversize displays. Rendering
  // a portrait allocates depth, multisample color and two diffusion targets.
  const budget=mobile ? 780000 : group ? 1240000 : fine ? 4770000 : 3190000;
  const ratio=Math.max(.1,Math.min(Math.sqrt(budget/Math.max(1,width*height)),
    mobile ? 1.12 : group ? 1.25 : fine ? 2.5 : 2,
    fine ? Math.max(1.6,dpr*1.25) : dpr));
  return {
    ratio,
    shadows:group ? 0 : mobile ? 768 : fine ? 2048 : 1536,
    post:!group && (!mobile || portrait),
    crowd:people>1 && (group || mobile),
    hands:people===1 && !group && (view==="detail" || view==="one" && !mobile),
    feet:people===1 && !group && (view==="feet" || view==="detail" || view==="one" && !mobile),
    hairQuality:group || mobile ? Number(close) : fine || close ? 2 : 1,
  };
}

// Keep the vertical extent at the subject plane fixed as the user
// changes lenses. The standard position preserves the original framing.
// Conjugate distances and the sensor height are in metres.
export function optics(span:number,millimetres:number,aperture:number):Optics {
  const framing=1+span/filmHeight;
  const distance=millimetres ? framing*millimetres*.001 : 1.04;
  return {distance,focal:distance/framing,aperture,focus:distance};
}

// Radius of the circle of confusion at infinity in output pixels. A
// surface at z multiplies this by abs(1-focus/z). Cropping enlarges
// the projected disc in proportion to the digital zoom.
// https://developer.nvidia.com/gpugems/gpugems/part-iv-image-processing/chapter-23-depth-field-survey-techniques
export function blurRadius(shot:Optics,height:number,zoom:number) {
  const {focal,focus,aperture}=shot;
  if(aperture<=0 || focal<=0 || focus<=focal) return 0;
  return height*zoom/filmHeight*.5*focal*focal/(aperture*(focus-focal));
}

export function cameraOptions(renderer:T.WebGLRenderer,redraw:()=>void) {
  const input=(name:string)=>document.getElementById(name) as HTMLSelectElement;
  const quality=input("quality"),compensation=input("exposure"),lens=input("lens");
  const aperture=input("aperture"),target=input("focus");
  const controls=[quality,compensation,lens,aperture,target];
  const size=document.getElementById("image-size")!;
  const info=document.getElementById("lens-info")!;
  const available=renderer.extensions.has("EXT_color_buffer_float");
  const resolution=new T.Vector2(),prior=resolution.clone();
  const front=new T.Vector3(),back=new T.Vector3(),direction=new T.Vector3(),feature=new T.Vector3();
  const orient=new T.Quaternion(),matrix=new T.Matrix4();
  for(const item of controls) item.onchange=redraw;
  return {
    controls,
    configure(width:number,height:number,view:string,people:number,diagram:boolean) {
      const plan=qualityPlan(quality.value,view,people,width,height,devicePixelRatio);
      renderer.getSize(prior);
      if(renderer.getPixelRatio()!==plan.ratio) renderer.setPixelRatio(plan.ratio);
      if(prior.x!==width || prior.y!==height) renderer.setSize(width,height,false);
      renderer.getDrawingBufferSize(resolution);
      const caption=resolution.x+" × "+resolution.y;
      if(size.textContent!==caption) size.textContent=caption;
      renderer.toneMappingExposure=1.22*2**Number(compensation.value);
      const face=view==="face";
      const canBlur=available && plan.post && !diagram;
      aperture.disabled=!canBlur;
      target.disabled=!canBlur || aperture.value==="0";
      const advice=!face ? "Select Face for lens, aperture, and focus." :
        !available ? "Depth of field requires floating-point color on this device." :
        diagram ? "Choose Clothed under View for depth of field." :
        !canBlur ? "Choose Auto or Close-up for depth of field." :
        "Focus follows the head during movement. Exposure stays fixed when you change aperture.";
      if(info.textContent!==advice) info.textContent=advice;
      return plan;
    },
    lens(span:number) {return optics(span,Number(lens.value),Number(aperture.value));},
    aim(shot:Optics,eyes:T.Object3D[],offset:T.Vector3,pitch:number,skin:T.SkinnedMesh) {
      if(!shot.aperture) return;
      direction.set(0,Math.sin(pitch),Math.cos(pitch));
      const l=front.setFromMatrixPosition(eyes[0]!.matrixWorld).add(offset);
      const r=back.setFromMatrixPosition(eyes[1]!.matrixWorld).add(offset);
      // The eye bones are near the globe centres. Aim at the corneal
      // surface. Rotate nose and ear offsets in the common skull frame.
      let at=Math.max(l.dot(direction),r.dot(direction))+.012;
      if(target.value==="far") at=Math.min(l.dot(direction),r.dot(direction))+.012;
      if(target.value==="nose" || target.value==="ears") {
        const skeleton=skin.skeleton,head=skeleton.bones.findIndex(b=>b.name==="Head");
        matrix.multiplyMatrices(skeleton.bones[head]!.matrixWorld,skeleton.boneInverses[head]!);
        orient.setFromRotationMatrix(matrix).normalize();
        if(target.value==="nose") feature.set(0,-.034,.032);
        else feature.set(.074*Math.sign(l.dot(direction)-r.dot(direction)),-.024,-.083);
        feature.applyQuaternion(orient);
        at=feature.add(l.lerp(r,.5)).dot(direction);
      }
      shot.focus=T.MathUtils.clamp(shot.distance-at,.28,shot.distance+.31);
    },
  };
}
