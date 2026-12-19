import * as T from "three";
import { finish } from "./studio";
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

export function bindLook(model:T.Object3D) {
  const uniforms={
    topColor:{value:new T.Color()},bottomColor:{value:new T.Color()},iris:{value:new T.Color()},
    cut:{value:0},anatomy:{value:0},
  };
  const edits:((p:Profile)=>void)[]=[];
  model.traverse(node=>{
    if(!(node instanceof T.SkinnedMesh)) return;
    node.frustumCulled=false;
    const name=node.material.name;
    const skin=name.endsWith(".body"), hair=name.includes("ponytail"), suit=name.includes("casualsuit");
    if(suit) {
      const m=new T.MeshStandardMaterial({normalMap:node.material.normalMap,normalScale:new T.Vector2(.21,-.21),
        side:T.DoubleSide,roughness:.76});
      node.material=m;
      m.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,uniforms);
        shader.vertexShader="varying vec3 fitP;\n"+shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\nfitP=position;");
        shader.fragmentShader="varying vec3 fitP; uniform vec3 topColor,bottomColor; uniform float cut,anatomy;\n"+
          shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
          float h=fitP.y, x=abs(fitP.x);
          if(anatomy>.5 && h<.737) discard;
          float waist=h-1.025+.14*x;
          vec3 cloth=waist>0. ? topColor : bottomColor;
          float edge=abs(waist);
          if(cut==1.) {
            float hem=h-.706-.065*x;
            if(hem>0. && waist<0.) cloth=topColor*.65;
            if(waist>0. && x>.18) cloth=bottomColor;
            edge=min(edge,abs(hem));
          }
          if(cut==2.) {
            float panel=h+abs(x-.12)*.65-1.342;
            if(panel>0.) cloth=bottomColor;
            if(h<.94 && x>.202-.065*h && fitP.z<.055) cloth=mix(cloth,topColor,.65);
            edge=min(edge,abs(panel));
          }
          if(waist<0. && waist>-.045) cloth=bottomColor*.74;
          if(anatomy>.5 && h<.755) cloth=mix(bottomColor,topColor,.28);
          if(h<.115) cloth*=.72;
          float trim=1.-smoothstep(.001,.003+fwidth(edge),abs(edge-.008));
          diffuseColor.rgb=mix(cloth,vec3(.86,.83,.73),trim*.48);`);
      };
    } else {
      finish(node);
      const m=node.material as T.MeshStandardMaterial;
      if(skin) m.roughness=.62;
      const original=m.onBeforeCompile.bind(m);
      if(skin || name.includes("high-poly")) {
        m.customProgramCacheKey=()=>skin ? "fitness-skin" : "fitness-iris";
        m.onBeforeCompile=(shader,renderer)=>{
          original(shader,renderer);
          Object.assign(shader.uniforms,uniforms);
          if (skin) {
            shader.vertexShader="varying float restHeight;\n"+shader.vertexShader.replace("#include <begin_vertex>",
              "#include <begin_vertex>\nrestHeight=position.y;");
            shader.fragmentShader="varying float restHeight; uniform float anatomy;\n"+shader.fragmentShader.replace(
              "#include <color_fragment>","#include <color_fragment>\nif(anatomy>.5 && restHeight<.85) discard;");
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
    edits.push(profile=>{
      if(skin) node.material.color.setHex(skins[profile.skin]!);
      if(hair) node.material.color.setHex(hairs[profile.hair]!);
      const build=profile.build-1, frame=profile.frame-1;
      for(let i=0;i<p.count;i++){
        const x=rest[i*3]!, y=rest[i*3+1]!, z=rest[i*3+2]!;
        const ax=Math.abs(x);
        let X=x,Y=y,Z=z;
        if(suit) {
          const torso=bell(y-1.13,.31)*(1-smooth(ax,.16,.28));
          const pelvis=bell(y-.918,.129);
          const shoulder=bell(y-1.366,.095)*smooth(ax,.075,.18);
          const thigh=bell(y-.703,.163);
          X*=1+build*(.115*torso+.082*pelvis+.034*shoulder)+frame*(.058*shoulder-.096*pelvis);
          X+=Math.sign(x)*(ax-.131)*thigh*build*.21;
          Z+=(z-.025)*(build*(.094*torso+.13*thigh+.106*pelvis)-.068*frame*pelvis);
          if(profile.kit===1 && y>.70 && y<1.01) {
            const flare=.105*smooth(y,.70,.73)*(1-smooth(y,.75,.97));
            X+=Math.sign(x)*(ax-.115)*flare;
            Z+=(z-.03)*flare;
          }
        }
        // The source upper arm runs beneath the short sleeve. Taper only
        // the hidden overlap into the cuff in the bind-pose arm frame.
        const u=(ax-.18)*.67-(y-1.398)*.74;
        const r=(ax-.18)*.74+(y-1.398)*.67;
        if((skin || suit) && u>0 && u<.18 && Math.hypot(r,z-.02)<.076) {
          const seam=smooth(u,0,.062)*(1-smooth(u,.113,.168));
          const delta=seam*(skin ? -.19 : .082);
          X+=Math.sign(x)*.74*r*delta;
          Y+=.67*r*delta;
          Z+=(z-.02)*delta;
        }
        if(skin && ax>.18) X*=1+(.058*frame+.034*build)*bell(y-1.366,.095)*smooth(ax,.18,.225);
        if(!hair && !suit && y>1.5 && ax<.096) {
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
        if(hair) Y+=profile.length*.31*smooth(-z,.065,.11)*Math.max(0,1.68-y);
        p.setXYZ(i,X,Y,Z);
      }
      p.needsUpdate=true;
      if(suit || skin || hair) node.geometry.computeVertexNormals();
    });
  });
  return {
    anatomy:uniforms.anatomy,
    apply(profile:Profile){
      const kit=kits[profile.palette]!;
      uniforms.topColor.value.setHex(kit[0]!);
      uniforms.bottomColor.value.setHex(kit[1]!);
      uniforms.iris.value.setHex(irises[profile.eye]!);
      uniforms.cut.value=profile.kit;
      edits.forEach(edit=>edit(profile));
    },
  };
}
