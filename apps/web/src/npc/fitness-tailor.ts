import { clothCoverage } from "./fitness-cloth-design";
import { fitSuitCuffs } from "./fitness-sew-suit";
import { getFabricIndex } from "./fitness-fabric-presets";
import { wristRoom } from "./fitness-jewelry-size";
import { armPiece, setIn } from "./fitness-cut-setin";
import { waistGores } from "./fitness-cut-gores";
import { closeDarts, finishOpening, neckFacing, pressGathers } from "./fitness-cut-bodice";
import { trimPins } from "./fitness-cut-tape";
import { cutLayers } from "./fitness-cut-layers";
import { shapeSleeves } from "./fitness-cut-sleeve";
import { cutEdge, gradeLegs, gradeSkirt, legEdge } from "./fitness-cut-grade";
import { foldElbows, gradeElbows } from "./fitness-sew-elbow";
import { tuckBodice } from "./fitness-sew-tuck";
import { fitBelt } from "./fitness-sew-stay";
import { collarKey } from "./fitness-garment-key";
import { sleeveContact } from "./fitness-sew-sweater-contact";
import { cableTile } from "./fitness-fabric-cable";
import { sweaterChart } from "./fitness-sew-sweater";
import { turnedHem } from "./fitness-sew-lip";
import { supportYoke } from "./fitness-sew-yoke";
import { seatedSupport } from "./fitness-sew-seat";
import { cuffFit, sleeveLength } from "./fitness-wrist-cuff";
import type { wristMotion } from "./fitness-wrist";
import { poloChart } from "./fitness-sew-polo";
import { fieldCoat } from "./fitness-sew-field";
import { cutPrint } from "./fitness-fabric-print";
import { bodice, flowingTrim } from "./fitness-sew-bodice";
import { facingShade, fitNeckwear } from "./fitness-sew-neckwear";
import { supportShoulders } from "./fitness-sew-canvas";
import { sewButtons } from "./fitness-sew-buttons";
import { armhole } from "./fitness-armhole";
import { fitHem, tucked } from "./fitness-hem";
import { type Impact } from "./fitness-impact";
import { turnUp } from "./fitness-sew-turnup";
import { pressLegs } from "./fitness-sew-trouser";
import { fitCuffs } from "./fitness-cuffs";
import { fabricFinish, grain } from "./fitness-weave";
import { panelMotion } from "./fitness-panels";
import type { RigPath } from "./fitness-inertia";
import { skirtMotion } from "./fitness-skirt";
import { envelope, type Envelope } from "./fitness-envelope";
import { fitPanels } from "./fitness-fit";
import { garmentSurface } from "./fitness-surface";
import { gradeEase, fitKey } from "./fitness-size";
import { bodyKey } from "./fitness-physique";
import { contourShader, segmentField, type bindContours } from "./fitness-layers";
import * as T from "three";
import { patterns, goredSkirt, trackerTop, type Pattern } from "./fitness-patterns";
import { type Mannequin, type Outfits } from "./fitness-wardrobe";
import type { Profile } from "./roster";

export function liningShader(shader:T.WebGLProgramParametersWithUniforms) {
  shader.vertexShader="attribute float covered; varying float lining;\n"+shader.vertexShader
    .replace("#include <begin_vertex>","#include <begin_vertex>\nlining=covered;");
  shader.fragmentShader="varying float lining;\n"+shader.fragmentShader
    .replace("#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\nif(lining>.95) discard;")
    .replace("#include <opaque_fragment>", "outgoingLight*=1.-.86*clamp(-lining,0.,1.);\n#include <opaque_fragment>");
}

function design(sets:Outfits,pattern:Pattern,sex:number) {
  const id=pattern.panel===0 && !sex ? 1 : pattern.panel;
  return {id,pack:id<12 ? sets.tailoring : sets.daywear};
}

// Respect the source artist's covered vertices under opaque panels only.
// Keep the two garment masks separate at the waist. The shape and all
// its collision triangles remain intact when an occluded pixel is culled.
function lining(skin:T.SkinnedMesh,body:T.SkinnedMesh,sets:Outfits) {
  const joint=(name:string)=>new T.Vector3().setFromMatrixPosition(
    skin.skeleton.boneInverses[skin.skeleton.bones.findIndex(b=>b.name===name)]!.clone().invert());
  const wrists=["Left","Right"].map(side=>{
    const root=joint(side+"Hand");
    return {root,inward:joint(side+"ForeArm").sub(root).normalize()};
  });
  const q=new T.Vector3();
  const pieces=[skin,body].map(m=>{
    const p=m.geometry.getAttribute("position");
    const attr=new T.BufferAttribute(new Float32Array(p.count),1);
    m.geometry.setAttribute("covered",attr);
    return {p,attr};
  });
  return (p:Profile)=>{
    const {top,bottom,complete}=patterns(p);
    const count=pieces[0]!.p.count+pieces[1]!.p.count;
    const topSolid=!p.surface && clothCoverage(p.fabric)===1;
    const lowerSolid=!p.surface && clothCoverage(getFabricIndex(p,"bottom"))===1;
    const mask=(item?:Pattern)=>{
      if(!item) return undefined;
      const {id,pack}=design(sets,item,p.sex);
      const cover=pack.blocks.get("inside:"+id%12);
      if(cover && cover.length!==count) throw Error("Incompatible clothing coverage");
      return cover;
    };
    const upper=topSolid ? mask(top) : undefined,lower=lowerSolid ? mask(bottom) : undefined;
    // Some long trousers ship without a visibility map. Keep the
    // continuous thigh panel opaque during deep hip flexion. Leave
    // both openings, and any mesh or voile backing, untouched.
    const end=legEdge(complete ? top : bottom,p);
    const a=complete ? (top?.cut==="dress" ? .87 : Math.max(.218,end+.042)) : Math.max(1.061,(top?.hem??0)+.048);
    const b=bottom?.cut==="skirt" ? .87 : Math.max(.22,end+.042);
    const solidLeg=lowerSolid && !lower && bottom?.cut==="trousers";
    // The bodice panel has no coverage map. Only the closed waist
    // shared by two opaque pieces can omit its backing. Keep it for
    // translucent fabric and when either hem is free to open.
    const solidWaist=top?.waisted && topSolid && lowerSolid;
    const portrait=top?.shape==="bodice" && !p.neckline;
    const long=upper && (top?.cut==="jacket" || top?.cut==="shirt");
    let offset=0;
    for(const {p:position,attr} of pieces) {
      const stay=solidWaist && position===body.geometry.getAttribute("position");
      for(let i=0;i<position.count;i++) {
        const y=position.getY(i);
        const omit=(y>a && y<1.476 && upper?.[offset+i] &&
          (!portrait || neckFacing(position.getX(i),y,position.getZ(i))>.031)) ||
          (y>b && y<.938 && lower?.[offset+i]) ||
          (stay && y>1.001 && y<1.201 && Math.abs(position.getX(i))<.25) ||
          (solidLeg && y>Math.max(.318,b) && y<.893 && Math.abs(position.getX(i))<.31);
        let value=omit ? 1 : 0;
        // Keep the distal forearm behind an open sleeve. A wrist in
        // flexion exposes the lining and up to several cm of recessed
        // skin. Negative values represent shade inside the opening.
        if(long && Math.abs(position.getX(i))>.334 && y<1.24) {
          const {root,inward}=wrists[Number(position.getX(i)<0)]!;
          q.fromBufferAttribute(position,i).sub(root);
          const depth=q.dot(inward);
          if(depth<.118 && q.lengthSq()<.0256)
            value=-T.MathUtils.smoothstep(depth,-.024,.06);
        }
        attr.setX(i,value);
      }
      attr.needsUpdate=true;
      offset+=position.count;
    }
  };
}

export function separates(skin:T.SkinnedMesh,body:T.SkinnedMesh,field:ReturnType<typeof bindContours>,fit:Mannequin,sets:Outfits,anatomy:{value:number},topTint:T.Color,bottomTint:T.Color,shoe:T.SkinnedMesh,wrists:ReturnType<typeof wristMotion>,outerTint=topTint) {
  const occlude=lining(skin,body,sets);
  const neck=collarKey(skin.geometry);
  const support={roll:field.roll.value,hinge:field.hinge,world:skin.matrixWorld};
  const clothes=(lower:boolean,sleeve=false)=>{
    const material=new T.MeshPhysicalMaterial({side:T.DoubleSide,roughness:.98});
    const wrap={value:0},free={value:0};
    const finish=fabricFinish(material,lower ? bottomTint : topTint,lower);
    const grip=cuffFit();
    material.customProgramCacheKey=()=>lower ? "sewn-lower" : "sewn-upper";
    material.onBeforeCompile=shader=>{
      contourShader(shader,field,wrap,free);
      if(!lower) wrists.bind(shader,false,grip.fit);
      finish.shader(shader);
      shader.uniforms.anatomy=anatomy;
      shader.fragmentShader="uniform float anatomy;\n"+shader.fragmentShader
        .replace("#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\nif(anatomy>.5 && clothRest.y<.737) discard;");
    };
    const mesh=new T.SkinnedMesh(new T.BufferGeometry(),material);
    mesh.name=sleeve ? "Set-in sleeves" : lower ? "Lower garment" : "Upper garment";
    if(!lower) {
      const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
      depth.onBeforeCompile=shader=>{
        // The color program receives this attribute from fabricFinish.
        shader.vertexShader="attribute vec3 cutPosition;\n"+shader.vertexShader.replace("#ifdef USE_DISPLACEMENTMAP",
          "#if defined(USE_DISPLACEMENTMAP) || defined(USE_SKINNING)");
        contourShader(shader,field,wrap,free);
        wrists.bind(shader,true,grip.fit);
      };
      mesh.customDepthMaterial=depth;
    }
    mesh.renderOrder=lower ? 2 : 3;
    mesh.frustumCulled=false;
    mesh.visible=false;
    mesh.bind(skin.skeleton,skin.bindMatrix);
    skin.parent!.add(mesh);
    let key="",coarse=false;
    let normals:Float32Array|undefined;
    let fasten:ReturnType<typeof sewButtons>;
    let turn:ReturnType<typeof turnedHem>;
    let movement:ReturnType<typeof panelMotion>|undefined;
    return {
      mesh,
      move(path:RigPath|undefined,t:number,seconds:number,fabric:number,wind:number,events:readonly Impact[],crowd:boolean,preflight?:AbortSignal,fullView=true) {
        if(!mesh.visible || !movement) return;
        if(preflight) {
          if(!free.value) movement(path,t,seconds,fabric,wind,events,crowd,preflight);
          return;
        }
        const normal=mesh.geometry.getAttribute("normal");
        if(crowd!==coarse) {
          if(crowd && normals) {
            normal.array.set(normals);
            normal.needsUpdate=true;
          }
          coarse=crowd;
          finish.crowd(crowd);
        }
        if(!crowd && !normals) normals=Float32Array.from(normal.array);
        movement(path,t,seconds,fabric,wind,events,crowd);
        turn?.move(fabric,!crowd && !anatomy.value,!fullView);
        fasten?.();
        finish.load();
      },
      apply(p:Profile,build:string,shape:()=>Envelope,pattern?:Pattern,layer?:T.SkinnedMesh) {
        mesh.visible=!!pattern && !p.surface;
        if(!pattern || !mesh.visible) {
          turn?.dispose();
          turn=undefined;
          key="";
          return;
        }
        if(!lower) grip.set(getFabricIndex(p,"top"),p.ease);
        free.value=Number(pattern.cut==="dress" || pattern.cut==="skirt");
        wrap.value=Number(pattern.cut==="trousers" || pattern.cut==="one-piece");
        const {id,pack}=design(sets,pattern,p.sex);
        finish.set(p,id);
        if(key===build) return;
        const gores=lower && goredSkirt(pattern.shape);
        const raw=gores ? waistGores(body.geometry,skin.skeleton,p,legEdge(pattern,p),pattern.shape==="kilt")
          : fit.geometry(pack,id%12,p,false,lower);
        const base=sleeve ? armPiece(raw) : cutEdge(raw,pattern,p);
        const cropped=!!wrap.value && legEdge(pattern,p)>.197;
        // An unchanged skirt may already be draped across a lap.
        // Use its fitted cut for sizing. The waistband solver takes
        // the live surface again once both layers move.
        const lining=layer?.visible && pattern.cut!=="dress" && !tucked(pattern)
          ? envelope([layer.geometry],.79,1.085,"cutPosition") : undefined;
        const projectAfter=base.getAttribute("position").count<3150;
        if(!gores && !projectAfter) fitPanels(base,shape(),pattern,p,lower,lining);
        if(!lower && (id===2 || id===3) && !pattern.shape && !p.sleeveShape && !p.sleeveVolume)
          fitSuitCuffs(base,skin.geometry,p,id===3);
        segmentField(base,skin.skeleton);
        let surface=garmentSurface(base,y=>pattern.cut==="jacket" || pattern.cut==="one-piece" ?
          .68-.48*T.MathUtils.smoothstep(y,1.028,1.263) : .77);
        let {geometry}=surface;
        if(!gores && projectAfter) {
          fitPanels(geometry,shape(),pattern,p,lower,lining);
          surface.normals(geometry);
          segmentField(geometry,skin.skeleton);
        }
        if(lower && id===7) {
          // Keep the front of a pencil skirt from spanning a knee
          // with a single long chord. The back has enough samples.
          const smooth=T.MathUtils.smoothstep;
          surface=garmentSurface(geometry,()=>.78,(p,i)=>
            smooth(p.getZ(i),.043,.105)*(1-smooth(p.getY(i),.796,.89)));
          geometry=surface.geometry;
          segmentField(geometry,skin.skeleton);
        }
        if(!lower && !sleeve && (pattern.cut==="shirt" || pattern.cut==="tee")) {
          fitHem(geometry,body.geometry,skin.skeleton,pattern,p,layer?.visible ? layer.geometry : undefined);
          surface.normals(geometry);
          segmentField(geometry,skin.skeleton);
        }
        let cuffs:ReturnType<typeof fitCuffs>;
        let trouserSeams:ReturnType<typeof pressLegs>;
        let belt:ReturnType<typeof fitBelt>;
        if(wrap.value) {
          const turn=lower && id<4 && !cropped ? turnUp(geometry,surface.weld,id<2) : undefined;
          // The cargo pattern uses a sparse saddle as well as a
          // coarse knee. Continue the graded split across its seat.
          const cargo=lower && id===11;
          const puff=pattern.shape==="breeches" || pattern.shape==="jump" || pattern.shape==="lowrise";
          const flare=pattern.shape==="flare";
          surface=garmentSurface(geometry,()=>.73,(p,i)=>{
            const y=p.getY(i);
            const support=1-T.MathUtils.smoothstep(cargo ? .508-y : Math.abs(y-.508),.092,.167);
            if(puff) return Math.max(support,1-T.MathUtils.smoothstep(y,.887,.957));
            if(flare) return Math.max(support,1-T.MathUtils.smoothstep(y,.522,.649));
            return support;
          });
          geometry=surface.geometry;
          // Keep the moving cuff on the final, subdivided surface.
          if(lower && id<4) trouserSeams=pressLegs(geometry,id>=2,p.ease,getFabricIndex(p,"bottom"),turn);
          gradeLegs(geometry,body.geometry,pattern,p);
          // An ankle or calf opening must keep its cut height. The
          // shoe-contact solver otherwise lowers the rim to the instep.
          if(legEdge(pattern,p)<.163) cuffs=fitCuffs(geometry,skin,shoe,p.footwear,turn);
        }
        if(lower && !gores) belt=fitBelt(geometry,surface.weld,body.geometry,p.ease,id>=4,pattern.turnedWaist);
        if(free.value && !gores) gradeSkirt(geometry,body.geometry,pattern,p);
        if(cuffs || belt || wrap.value && (pattern.shape || p.legVolume) || free.value) surface.normals(geometry);
        if(wrap.value || belt) segmentField(geometry,skin.skeleton,!!wrap.value);
        // Refine through the elbow of the coat and only across the
        // sleeve head of the double-breasted jacket. Leave the cuffs,
        // front and lapel intact on both cuts.
        if(!lower && id===4) {
          const smooth=T.MathUtils.smoothstep;
          surface=garmentSurface(geometry,()=>.825,(pos,i)=>{
            const x=Math.abs(pos.getX(i)),y=pos.getY(i);
            const reach=.669*(x-.181)-.743*(y-1.398);
            const sleeve=smooth(x,.243,.295)*(1-smooth(reach,.317,.384));
            const scye=smooth(x,.182,.227)*smooth(y,1.216,1.262);
            return Math.max(sleeve,scye);
          });
          geometry=surface.geometry;
        }
        if(!lower && id<2) {
          const smooth=T.MathUtils.smoothstep;
          surface=garmentSurface(geometry,()=>.88,(pos,i)=>{
            const x=Math.abs(pos.getX(i));
            return smooth(x,.124,.179)*(1-smooth(x,.361,.448))*smooth(pos.getY(i),1.132,1.231);
          });
          geometry=surface.geometry;
        }
        // Subdivide the sleeve fold on the sparse shirt and dinner
        // jacket. Carry the split up the front of the striped shirt so
        // that its pattern turns smoothly over the chest.
        if(!lower && (id===6 || id===7 || id===3)) {
          const smooth=T.MathUtils.smoothstep;
          surface=garmentSurface(geometry,()=>.629,(p,i)=>{
            const x=Math.abs(p.getX(i))-.352,y=p.getY(i)-1.208,z=p.getZ(i)-.019;
            const s=.636*x-.679*y+.367*z;
            const r=-.213*x+.303*y+.929*z;
            const elbow=(1-smooth(Math.abs(s),.065,.113))*(1-smooth(x*x+y*y+z*z,.133**2,.164**2))*
              smooth(Math.abs(r),.014,.039);
            const front=id===3 ? 0 : smooth(z,.032,.073)*smooth(y,-.136,-.058)
              *(1-smooth(y,.102,.163))*(1-smooth(x,-.211,-.145));
            return Math.max(elbow,front);
          });
          geometry=surface.geometry;
        }
        let roll:ReturnType<typeof supportShoulders>|undefined;
        if(!lower) {
          armhole(geometry,skin.skeleton,pattern);
          if(pattern.shape!=="bodice") shapeSleeves(geometry,skin.skeleton,shape,pattern,p);
          if(id<=3 || id>=6 && id<=8) cuffs=sleeveLength(geometry,skin.geometry,p);
          if(id===8 || id===9 || pattern.shape==="bodice") {
            const arm=body.parent!.getObjectByName("Arm surface") as T.SkinnedMesh;
            let cap:ReturnType<typeof sleeveContact>|undefined;
            roll=()=>(cap??=sleeveContact(mesh,arm,id===9,pattern.shape==="bodice"))();
          } else if(id<=3) roll=supportShoulders(geometry,id,skin.skeleton);
          else if(id===6 || id===7) {
            // The refined shoulder inherits the current shape after
            // this fitting pass. Bind samples on the first movement.
            let lift:ReturnType<typeof supportYoke>|undefined;
            const detail=body.parent!.getObjectByName("Skin surface") as T.SkinnedMesh;
            roll=()=>(lift??=supportYoke(geometry,detail.geometry,skin.skeleton))();
          }
          if(pattern.cut==="dress") bodice(geometry,body.geometry,shape(),id,p.ease,skin.skeleton);
          surface.normals(geometry);
          if(pattern.cut==="tee") {
            const smooth=T.MathUtils.smoothstep;
            surface=garmentSurface(geometry,()=>.83,(p,i)=>{
              const x=Math.abs(p.getX(i)),y=p.getY(i);
              const shoulder=smooth(y,1.158,1.222)*smooth(x,.125,.173)*(1-smooth(x,.298,.371));
              // Keep the roll of the polo collar continuous up to the
              // opening, without subdividing the full shirt a second time.
              const front=id===10 ? smooth(p.getZ(i),.052,.096)*smooth(y,1.057,1.153)
                *(1-smooth(y,1.318,1.396))*(1-smooth(x,.157,.203)) : 0;
              if(pattern.shape==="bodice") return smooth(y,1.143,1.22);
              return id===9 ? Math.max(shoulder,smooth(y,1.329,1.376)*(1-smooth(x,.126,.174))) : Math.max(shoulder,front);
            });
            geometry=surface.geometry;
            if(pattern.shape==="bodice") {
              trimPins(geometry,skin.skeleton,pattern);
              closeDarts(geometry,body.geometry,skin.skeleton,p,pattern.hem!,shape());
              shapeSleeves(geometry,skin.skeleton,shape,pattern,p);
              pressGathers(geometry,surface.weld);
              if(!p.neckline) finishOpening(geometry,surface.weld,shape());
              surface.normals(geometry);
            }
            segmentField(geometry,skin.skeleton);
          }
        }
        const sized=!sleeve && gradeEase(geometry,body.geometry,skin.skeleton,p,pattern,lower);
        const joined=!sleeve && pattern.waisted && layer?.visible;
        if(joined) tuckBodice(geometry,layer.geometry);
        if(sized || joined) {
          surface.normals(geometry);
          segmentField(geometry,skin.skeleton,!!wrap.value);
        }
        if(p.costumeTrim && pattern.shape!=="bodice") trimPins(geometry,skin.skeleton,pattern);
        const poplin=!lower && (id===6 || id===7);
        const pieces=grain(geometry,!lower && (id<=3 || poplin) ? id : undefined,skin.skeleton);
        trouserSeams?.();
        if(belt && !free.value) belt(geometry.getAttribute("panelCut"));
        if(!lower && id===8) sweaterChart(geometry,pieces,surface.weld);
        if(!lower && id===9) {
          poloChart(geometry,pieces,surface.weld,p.ease);
          surface.normals(geometry);
        }
        if(!lower && id===4) {
          cuffs=fieldCoat(geometry,surface.weld,skin,p.ease,pieces,p);
        }
        if(!lower && (id<=4 || poplin || id===8)) {
          gradeElbows(geometry,skin.skeleton);
          const upper=roll;
          const bend=foldElbows(mesh,body.parent!.getObjectByName("Arm surface") as T.SkinnedMesh);
          roll=()=>{upper?.();bend();};
        }
        if(!lower && id<=4) {
          fitNeckwear(geometry,id,shape());
          surface.normals(geometry);
          facingShade(geometry);
        }
        if(free.value) {
          flowingTrim(geometry,pattern.cut==="dress");
          cutPrint(geometry,id,gores);
        }
        const mounts=finish.mounts(geometry,!lower && (poplin || id<=3) ? mesh : undefined,poplin);
        fasten=poplin || !lower && (id===4 || id===9) ? sewButtons(geometry,mounts,id===7 ? .0051 : .0057,skin.skeleton,id) :
          !lower && id<=3 ? sewButtons(geometry,mounts,id===3 ? .0093 : .0101,skin.skeleton) : undefined;
        normals=undefined;
        movement=pattern.cut==="dress" || pattern.cut==="skirt" ? skirtMotion(surface,body.geometry,skin.skeleton,seatedSupport(body,field,p),lower && id===7) : panelMotion(surface,skin.skeleton,pattern,p,layer?.visible ? layer.geometry : undefined,cuffs,
          !sleeve && (pattern.cut==="tee" || pattern.cut==="shirt" || pattern.cut==="jacket") ? body.geometry : undefined,roll,support);
        key=build;
        turn?.dispose();
        mesh.geometry.dispose();
        mesh.geometry=geometry;
        const ribbed=!lower && !sleeve && id===8;
        const shirt=patterns(p).top;
        // A pre-turned cut already has a facing. Its recessed edge can
        // point either way on a shaped waist, so preserve the pattern.
        const exposed=!!belt && !pattern.turnedWaist && (p.top===0 || p.top===2 || p.top===trackerTop || !!shirt && tucked(shirt));
        const rim=!!free.value || cropped;
        const portrait=pattern.shape==="bodice" && !p.neckline;
        turn=rim || ribbed || exposed || portrait ? turnedHem(mesh,surface.weld,ribbed,exposed || gores,rim,portrait) : undefined;
        material.map=pack.diffuse??null;
        // The sweater stores its mipmapped crossing relief in the
        // same texture slot as the normal atlas on the woven cuts.
        material.normalMap=!lower && id===8 ? cableTile() : pack.detail??null;
        material.roughnessMap=material.normalMap;
        material.color.setScalar(1.38);
        material.needsUpdate=true;
      },
    };
  };
  const top=clothes(false),bottom=clothes(true);
  let sleeves:ReturnType<typeof clothes>|undefined;
  let fabric=0,lowerFabric=0;
  return {
    top:top.mesh,lower:bottom.mesh,over:cutLayers(skin,body,field,top.mesh,bottom.mesh,topTint,outerTint),
    move(path:RigPath|undefined,t:number,seconds:number,wind=0,events:readonly Impact[]=[],crowd=false,preflight?:AbortSignal,fullView=true) {
      bottom.move(path,t,seconds,lowerFabric,wind,events,crowd,preflight,fullView);
      top.move(path,t,seconds,fabric,wind,events,crowd,preflight,fullView);
      sleeves?.move(path,t,seconds,fabric,wind,events,crowd,preflight,fullView);
    },
    apply(p:Profile) {
      fabric=getFabricIndex(p,"top");
      lowerFabric=getFabricIndex(p,"bottom");
      occlude(p);
      const parts=patterns(p);
      let env:Envelope|undefined;
      const shape=()=>env??=envelope([skin.geometry,body.geometry]);
      // The pressed trouser leg uses fabric stiffness in the cut.
      // Its outer layer must also rebind to that replacement mesh.
      const press=parts.bottom && parts.bottom.panel<4 ? lowerFabric : "";
      const key=[p.top,p.bottom,p.legLength,p.legVolume,p.hemLength,p.sleeveShape,p.sleeveVolume,!!p.costumeTrim,p.footwear,p.heelHeight,p.lacing,bodyKey(p),fitKey(p),p.support,p.ease,press].join("/");
      bottom.apply(p,key,shape,parts.bottom);
      const shirtKey=parts.top ? [key,neck(),parts.top.shape==="bodice" && !p.neckline,wristRoom(p,0),wristRoom(p,1)].join("/") : key;
      top.apply(p,shirtKey,shape,parts.top,bottom.mesh);
      const piece=setIn(parts.top,p);
      if(piece) sleeves??=clothes(false,true);
      sleeves?.apply(p,shirtKey,shape,piece);
      return bottom.mesh.visible ? bottom.mesh.geometry : undefined;
    },
  };
}
