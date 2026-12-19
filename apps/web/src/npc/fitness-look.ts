import * as T from "three";
import { finish } from "./studio";
import { bindContours, contourShader, hairPiece, kneeShift, outerLayer, segmentField, tailMask, trainers } from "./fitness-layers";
import { garmentGLSL, hairShell, seams, shapeChannels, trainingMesh, type Training } from "./fitness-body";
import type { Profile } from "./roster";

const kits=[
  [0x28654e,0x163b34],[0xc15b3c,0x492f31],[0x4d78ac,0x203b61],
  [0xba5375,0x582a48],[0xe6a632,0x353643],[0x434456,0x222632],
  [0x319497,0x104754],[0xe97562,0x732d40],[0x845683,0x392841],
];
const skins=[0xffede1,0xc09377,0x704e40];
const hairs=[0x362727,0xc1683e,0xe9bc79];
const irises=[0x643921,0x716038,0x486376];
const smooth=T.MathUtils.smoothstep;
const bell=(x:number,width:number)=>Math.exp(-((x/width)**2));

// Which surface shows each half of the torso and legs. The suit covers a
// half unless the profile wears a sports bra, no top or spandex shorts
// there. The restored body shows exactly the other halves.
export function coverage(p:Pick<Profile,"top"|"bottom">) {
  return {suitTop:p.top<2,suitBottom:p.bottom<2,jacket:p.top===1,shorts:p.bottom===1};
}

// Workspace tests can load meshes from a second Three.js installation, so
// check the public type flag instead of the constructor.
// The rig's meshes all use one MeshStandardMaterial each.
const skinned=(node:T.Object3D):node is T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>=>
  (node as T.SkinnedMesh).isSkinnedMesh===true;

// The vertical centre of the brow at each vertex's horizontal position.
function browCenters(rest:Float32Array) {
  const bins=new Map<number,[number,number]>();
  const bin=(x:number)=>Math.round(x*400);
  for(let i=0;i<rest.length;i+=3) {
    const b=bins.get(bin(rest[i]!))??[0,0];
    bins.set(bin(rest[i]!),[b[0]+rest[i+1]!,b[1]+1]);
  }
  return Float32Array.from({length:rest.length/3},(_,i)=>{
    const [sum,count]=bins.get(bin(rest[i*3]!))!;
    return sum/count;
  });
}

export function bindLook(model:T.Object3D,weights:Uint8Array,training:Training) {
  const field=bindContours(model);
  const style={value:0},sway={value:0};
  let suitMesh:T.SkinnedMesh|undefined, skinMesh:T.SkinnedMesh|undefined, hairMesh:T.SkinnedMesh|undefined;
  model.traverse(node=>{
    if(!skinned(node)) return;
    if(node.material.name.endsWith(".body")) skinMesh=node;
    if(node.material.name.includes("ponytail")) hairMesh=node;
  });
  if(!skinMesh || !hairMesh) throw Error("Missing skin");
  const body=trainingMesh(training,skinMesh);
  const joins=seams(body.geometry,skinMesh.geometry);
  const uniforms={
    topColor:{value:new T.Color()},bottomColor:{value:new T.Color()},iris:{value:new T.Color()},
    anatomy:{value:0},shod:{value:0},
    topStyle:{value:0},bottomStyle:{value:0},suitTop:{value:1},suitBottom:{value:1},
  };
  const edits:((p:Profile)=>void)[]=[];
  model.traverse(node=>{
    if(!skinned(node)) return;
    node.frustumCulled=false;
    const name=node.material.name;
    const skin=name.endsWith(".body"), hair=name.includes("ponytail"), suit=name.includes("casualsuit");
    const restored=node===body;
    if(suit) {
      suitMesh=node;
      segmentField(node.geometry,node.skeleton);
      if(weights.length!==node.geometry.getAttribute("position").count*3) throw Error("Unexpected contour table");
      node.geometry.setAttribute("proximity",new T.BufferAttribute(weights,3,true));
      // Fabric wins close depth ties with the restored skin beneath it.
      const m=new T.MeshStandardMaterial({normalMap:node.material.normalMap,normalScale:new T.Vector2(.21,-.21),
        side:T.DoubleSide,roughness:.76,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
      node.material=m;
      m.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,uniforms);
        contourShader(shader,field);
        shader.vertexShader="varying vec3 fitP;\n"+shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\nfitP=position;");
        shader.fragmentShader=`varying vec3 fitP; uniform vec3 topColor,bottomColor;
          uniform float anatomy,topStyle,bottomStyle,suitTop,suitBottom;\n`+
          shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
          float h=fitP.y, x=abs(fitP.x);
          if(anatomy>.5 && h<.737) discard;
          float waist=h-1.025+.14*x;
          if(waist>0. ? suitTop<.5 : suitBottom<.5) discard;
          vec3 cloth=waist>0. ? topColor : bottomColor;
          // The waist trim marks the join between the suit's two halves.
          float edge=suitTop>.5 && suitBottom>.5 ? abs(waist) : 1.;
          if(bottomStyle==1.) {
            float hem=h-.706-.065*x;
            if(hem>0. && waist<0.) cloth=topColor*.65;
            edge=min(edge,abs(hem));
          }
          if(topStyle==1.) {
            float panel=h+abs(x-.12)*.65-1.342;
            if(panel>0.) cloth=bottomColor;
            edge=min(edge,abs(panel));
          }
          if(waist<0. && waist>-.045) cloth=bottomColor*.74;
          if(anatomy>.5 && h<.755) cloth=mix(bottomColor,topColor,.28);
          if(h<.115) cloth*=.72;
          float trim=1.-smoothstep(.001,.003+fwidth(edge),abs(edge-.008));
          diffuseColor.rgb=mix(cloth,vec3(.86,.83,.73),trim*.48);`);
      };
    } else if(restored) {
      segmentField(node.geometry,node.skeleton);
      node.material=new T.MeshStandardMaterial({name:"Human.training.body",
        map:(skinMesh!.material as T.MeshStandardMaterial).map});
      finish(node);
      const m=node.material as T.MeshStandardMaterial;
      m.roughness=.62;
      const original=m.onBeforeCompile.bind(m);
      m.customProgramCacheKey=()=>"fitness-training";
      m.onBeforeCompile=(shader,renderer)=>{
        original(shader,renderer);
        // The atlas paints the source's anatomy on the torso. Use one
        // sampled belly tone there, and the full atlas only at the rings
        // where the restored body meets the textured skin.
        shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",
          "diffuseColor.rgb*=mix(texture2D(map,vec2(.44,.4),5.).rgb,texture2D(map,vMapUv).rgb,1.-ringFade);");
        Object.assign(shader.uniforms,uniforms);
        contourShader(shader,field);
        shader.vertexShader=`attribute float fade,cavity; varying float ringFade,groove; varying vec3 fitP;
          uniform float topStyle,suitTop,suitBottom;
          ${garmentGLSL}\n`+shader.vertexShader.replace("#include <skinning_vertex>",`
          ringFade=fade; groove=cavity; fitP=position;
          float waist=waistLine(position);
          float worn=waist>0. ? (topStyle==2. ? braCover(position,.004) : 0.) : shortsCover(position,.004);
          // Tuck the body under a suit hem that covers the other half, blending
          // across the waist line so no step opens there. Offsets use the bind
          // normal: objectNormal is already posed at this point.
          float hemmed=mix(suitTop,suitBottom,smoothstep(-.006,.006,waist))*(1.-smoothstep(.0,.03,abs(waist)));
          transformed+=normal*(.0018*worn-.01*hemmed);
          #include <skinning_vertex>`);
        shader.fragmentShader=`varying float ringFade,groove; varying vec3 fitP; uniform vec3 topColor,bottomColor;
          uniform float anatomy,topStyle,suitTop,suitBottom;
          ${garmentGLSL}\n`+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
          float waist=waistLine(fitP);
          // Overlap the suit by 1.2 cm so no gap opens at the waistband.
          if((waist>.012 && suitTop>.5) || (waist<-.012 && suitBottom>.5)) discard;
          if(anatomy>.5 && fitP.y<.737) discard;
          float aa=length(fwidth(fitP))*.7+.0004;
          float worn=waist>0. ? (topStyle==2. ? braCover(fitP,aa) : 0.) : shortsCover(fitP,aa);
          vec3 fabric=waist>0. ? topColor*(braUnderband(fitP)>.5 ? .62 : 1.)
            : bottomColor*(waist>-.04 ? .74 : 1.)*(fitP.y<shortsHem(fitP)+.03 ? .8 : 1.);
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.42*groove),fabric*(1.-.18*groove),worn);`);
      };
    } else {
      finish(node);
      const m=node.material as T.MeshStandardMaterial;
      if(skin) m.roughness=.62;
      if(hair) {
        node.geometry.setAttribute("tail",tailMask(node.geometry));
        m.onBeforeCompile=shader=>{
          shader.uniforms.style=style;
          shader.uniforms.sway=sway;
          shader.vertexShader="uniform float sway; attribute float tail; varying float strand;\n"+shader.vertexShader.replace(
            "#include <begin_vertex>",`#include <begin_vertex>
            strand=tail;
            transformed.x+=sway*tail*pow(max(0.,1.68-position.y),2.);`);
          shader.fragmentShader="uniform float style; varying float strand;\n"+shader.fragmentShader.replace(
            "#include <color_fragment>",`#include <color_fragment>
            if(style>.5 && strand>.5) discard;`);
        };
      }
      const original=m.onBeforeCompile.bind(m);
      if(skin || name.includes("high-poly")) {
        m.customProgramCacheKey=()=>skin ? "fitness-skin" : "fitness-iris";
        m.onBeforeCompile=(shader,renderer)=>{
          original(shader,renderer);
          Object.assign(shader.uniforms,uniforms);
          if (skin) {
            shader.vertexShader="varying float restHeight;\n"+shader.vertexShader.replace("#include <begin_vertex>",
              "#include <begin_vertex>\nrestHeight=position.y;");
            shader.fragmentShader="varying float restHeight; uniform float anatomy,shod;\n"+shader.fragmentShader.replace(
              "#include <color_fragment>",`#include <color_fragment>
              if((anatomy>.5 && restHeight<.85) || (shod>.5 && restHeight<.085)) discard;
              `);
          } else {
            shader.fragmentShader="uniform vec3 iris;\n"+shader.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
            float r=min(distance(vMapUv,vec2(.708,.297)),distance(vMapUv,vec2(.29,.71)));
            float ring=smoothstep(.031,.042,r)*(1.-smoothstep(.096,.113,r));
            diffuseColor.rgb=mix(diffuseColor.rgb,iris*(.13+3.2*diffuseColor.r),ring);`);
          }
        };
      }
    }
    const p=node.geometry.getAttribute("position");
    const rest=Float32Array.from({length:3*p.count},(_,i)=>p.getComponent(Math.floor(i/3),i%3));
    if(skin) node.geometry.setAttribute("headRest",new T.BufferAttribute(rest,3));
    const brows=name.includes("eyebrows") ? browCenters(rest) : undefined;
    const channels=shapeChannels(training,node,skin ? "skin" : restored ? "body" : "follow",name);
    const tail=hair ? node.geometry.getAttribute("tail") : undefined;
    edits.push(profile=>{
      for(const [name,index] of Object.entries(node.morphTargetDictionary??{})) {
        if(name.startsWith("mouthSmile")) node.morphTargetInfluences![index]=.32*profile.expression;
        if(name==="browInnerUp") node.morphTargetInfluences![index]=.055*profile.expression;
      }
      if(skin || restored) node.material.color.setHex(skins[profile.skin]!);
      if(hair) node.material.color.setHex(hairs[profile.hair]!);
      const build=profile.build-1, frame=profile.frame-1, muscle=profile.definition-1, sex=profile.sex;
      const sleeves=coverage(profile).suitTop;
      const m=sex ? 6 : 3;
      for(let i=0;i<p.count;i++){
        const c=i*9;
        const x=rest[i*3]!+sex*channels[c]!+muscle*channels[c+m]!;
        const y=rest[i*3+1]!+sex*channels[c+1]!+muscle*channels[c+m+1]!;
        const z=rest[i*3+2]!+sex*channels[c+2]!+muscle*channels[c+m+2]!;
        const ax=Math.abs(x);
        let X=x,Y=y,Z=z;
        if(suit || restored) {
          // Restored vertices fade the suit's fit to zero at the skin rings.
          const k=restored ? joins.fade[i]! : 1;
          const torso=bell(y-1.13,.31)*(1-smooth(ax,.16,.28));
          const pelvis=bell(y-.918,.129);
          const shoulder=bell(y-1.366,.095)*smooth(ax,.075,.18);
          const thigh=bell(y-.703,.163);
          X*=1+k*(build*(.115*torso+.082*pelvis+.034*shoulder)+frame*(.058*shoulder-.096*pelvis));
          X+=k*Math.sign(x)*(ax-.131)*thigh*build*.21;
          Z+=k*(z-.025)*(build*(.094*torso+.13*thigh+.106*pelvis)-.068*frame*pelvis);
        }
        // The source upper arm runs beneath the short sleeve. Taper only
        // the hidden overlap into the cuff in the bind-pose arm frame.
        const u=(ax-.18)*.67-(y-1.398)*.74;
        const r=(ax-.18)*.74+(y-1.398)*.67;
        if(((skin && sleeves) || suit) && u>0 && u<.18 && Math.hypot(r,z-.02)<.076) {
          const seam=smooth(u,0,.062)*(1-smooth(u,.113,.168));
          const delta=seam*(skin ? -.19 : .082);
          X+=Math.sign(x)*.74*r*delta;
          Y+=.67*r*delta;
          Z+=(z-.02)*delta;
        }
        if((skin || restored) && ax>.18) X*=1+(.058*frame+.034*build)*bell(y-1.366,.095)*smooth(ax,.18,.225);
        if(!hair && !suit && !restored && y>1.5 && ax<.096) {
          // Move the eyeballs, lids, brows and surrounding skin together.
          const orbit=bell(y-1.653,.042)*smooth(z,.085,.12)*smooth(ax,.004,.018);
          X+=Math.sign(x)*[-.0024,.0007,.0026][profile.face]!*orbit;
          Y+=[.002,-.0025,.001][profile.face]!*smooth(y,1.657,1.666)*orbit;
        }
        if(skin && y>1.50 && ax<.1) {
          const jaw=bell(y-1.57,.036), cheek=bell(y-1.62,.024);
          const nose=bell(x,.013)*bell(y-1.621,.022)*smooth(z,.125,.155);
          const chin=bell(y-1.548,.025)*smooth(z,.07,.13);
          const mask=smooth(z,.045,.095);
          X*=1+mask*([-.099,.086,.073][profile.face]!*jaw+[-.04,.024,.075][profile.face]!*cheek);
          Y+=[-.006,-.002,.004][profile.face]!*chin;
          Z+=[.002,.01,-.005][profile.face]!*nose+[0,.006,-.003][profile.face]!*chin;
        }
        if(tail) Y+=profile.length*.31*tail.getX(i)*Math.max(0,1.68-y);
        // Spread men's brow hairs about each brow's centre line.
        if(brows && sex) Y=brows[i]!+(Y-brows[i]!)*1.8;
        p.setXYZ(i,X,Y,Z);
      }
      p.needsUpdate=true;
      if(suit || skin || hair || restored) node.geometry.computeVertexNormals();
    });
  });
  if(!suitMesh) throw Error("Missing training suit");
  const crop=hairShell(skinMesh);
  const shorts=outerLayer(suitMesh,field,uniforms.topColor.value,1);
  const jacket=outerLayer(suitMesh,field,uniforms.topColor.value,2);
  const piece=hairPiece(model);
  const shoes=trainers(model,uniforms.topColor.value);
  let footwear=0;
  let ratio=1;
  return {
    anatomy:uniforms.anatomy,
    body,
    move(phase:number,motion:string) {
      field.update();
      field.shift.value=kneeShift(ratio,motion);
      const shod=footwear===1 && !uniforms.anatomy.value && !["hero","heels","cat","table","calf"].includes(motion);
      uniforms.shod.value=Number(shod);
      shoes(shod);
      const amount=motion==="walk" ? .14 : ["raise","squat","pulse","calf"].includes(motion) ? .048 : 0;
      sway.value=style.value===0 ? Math.sin(phase*2*Math.PI-.45)*amount*3 : 0;
      piece.move(phase,amount);
    },
    apply(profile:Profile){
      const kit=kits[profile.palette]!;
      const cover=coverage(profile);
      uniforms.topColor.value.setHex(kit[0]!);
      uniforms.bottomColor.value.setHex(kit[1]!);
      uniforms.iris.value.setHex(irises[profile.eye]!);
      const male=profile.sex===1;
      // Style 3 is a man's bare chest: no suit top and no sports bra.
      uniforms.topStyle.value=male && profile.top===2 ? 3 : profile.top;
      uniforms.bottomStyle.value=profile.bottom;
      uniforms.suitTop.value=Number(cover.suitTop);
      uniforms.suitBottom.value=Number(cover.suitBottom);
      field.definition.value=profile.definition-1;
      ratio=profile.ratio;
      // Men replace the ponytail cap with a short shell over the scalp.
      style.value=male ? 1 : profile.style;
      hairMesh!.visible=!male;
      crop.apply(male ? (profile.style===1 ? .0015 : .0065) : 0,hairs[profile.hair]!);
      footwear=profile.footwear;
      piece.apply(male ? (profile.style===2 ? 2 : 0) : profile.style,male ? 2 : profile.length,hairs[profile.hair]!);
      edits.forEach(edit=>edit(profile));
      joins.stitch();
      joins.cavity(3.2+1.6*(profile.definition-1)+1.2*profile.sex);
      shorts(cover.shorts);
      jacket(cover.jacket);
    },
  };
}
