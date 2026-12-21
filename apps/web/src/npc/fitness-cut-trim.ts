import { Color, Vector4, type WebGLProgramParametersWithUniforms } from "three";
import { goredSkirt, patterns, skirtRise } from "./fitness-patterns";
import { costumeTint } from "./fitness-costume-book";
import type { Profile } from "./roster";

// Coordinates in the pattern, carried through drape and skinning.
// Pin x measures the distance to the opening along the warp. Pin y
// measures displacement from the side seam across the filling. Pin z
// gates the outside of a leg, and pin w selects a cuff or trouser.
export function trimFinish(lower:boolean) {
  const code={value:new Vector4()},waist={value:0};
  const accent={value:new Color()},detail={value:new Color()};
  return {
    set(p:Profile,id:number) {
      const short=!lower && (id===9 || id===10);
      const hem=[.031,.021,.032,.042,.052][p.legVolume]??.031;
      const sleeve=short ? .019 : p.sleeveShape===8 ? .051 : p.sleeveShape===7 ? .039 : .028;
      const stripe=[.016,.009,.017,.021,.027][p.legVolume]??.016;
      waist.value=lower && goredSkirt(patterns(p).bottom?.shape) ? skirtRise(p) : 0;
      const top=lower ? undefined : patterns(p).top;
      if(top?.shape==="bodice")
        code.value.set(p.costumeTrim || (p.costumeAccent ? 1 : .75),top.waisted ? 1.067 : top.hem!,.037,-stripe);
      else code.value.set(p.costumeTrim??0,hem,sleeve,stripe);
      accent.value.setHex(costumeTint(p,"accent"));
      detail.value.setHex(costumeTint(p,"detail"));
    },
    shader(shader:WebGLProgramParametersWithUniforms) {
      Object.assign(shader.uniforms,{regalia:code,pressedWaist:waist,regaliaEdge:accent,regaliaSeam:detail});
      shader.vertexShader="attribute vec4 trimPin; varying vec4 edgeTape;\n"+
        shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nedgeTape=trimPin;");
      shader.fragmentShader=`uniform vec4 regalia;
        uniform float pressedWaist;
        uniform vec3 regaliaEdge,regaliaSeam;
        varying vec4 edgeTape;
        float cord(float c,float w,float aa) {
          return 1.-smoothstep(w-aa,w+aa,abs(c));
        }
      `+shader.fragmentShader.replace("#include <lights_physical_fragment>",`
        if(pressedWaist>.5) {
          float bandH=pressedWaist-clothRest.y+.007*(1.-smoothstep(-.078,.063,clothRest.z-.025));
          float slope=clamp(.57*fwidth(bandH),.0001,.006);
          float fold=cord(bandH-.034,.0012,slope)+.81*cord(bandH-.004,.00072,slope);
          float border=1.-smoothstep(.033-slope,.033+slope,bandH);
          diffuseColor.rgb*=1.-.141*fold-.077*border;
          roughnessFactor*=1.-.034*border;
        }
        if(regalia.x>.5) {
          float choice=regalia.x;
          float h=edgeTape.x;
          float side=edgeTape.y;
          float band=edgeTape.w<0. ? regalia.z : regalia.y;
          float a=clamp(.57*fwidth(h),.0001,.012);
          float b=clamp(.57*fwidth(side),.0001,.014);
          float cuff=(1.-smoothstep(band-a,band+a,h))*smoothstep(.12,.88,abs(edgeTape.w));
          float stripe=cord(side,abs(regalia.w),b)*edgeTape.z;
          float braid=cord(h-.21*band,.00166,a)+cord(h-.86*band,.00122,a);
          float bead=cord(side,regalia.w+.0028,b)-cord(side,regalia.w+.0013,b);
          float gilt=choice==4. ? cuff : 0.;
          if(choice==1. || choice==4.) stripe=bead=0.;
          if(choice==2.) cuff=braid=0.;
          if(choice==5.) {
            stripe*=1.-cord(side,.47*regalia.w,b);
            cuff*=1.-cord(h-.51*band,.174*band,a);
          }
          float yarn=1.+.041*cos(side*2540.)/(1.+fwidth(side)*1445.);
          if(regalia.w<0.) {
            // The dart terminates below the chest and takes up the
            // skirt seam. Shade the turned edges on the same piece of
            // fabric, including the matching stitches on the cuff.
            float y=clothRest.y;
            float join=regalia.y;
            float c=clamp(.57*fwidth(y),.0001,.012);
            float neck=edgeTape.z;
            float e=clamp(.57*fwidth(neck),.0001,.012);
            float border=cord(neck-.006,.00086,e)+.58*cord(neck-.0021,.00051,e);
            float crease=abs(clothRest.x)-mix(.068,.083,smoothstep(1.074,1.251,y));
            float dart=cord(crease,.00089,clamp(.57*fwidth(crease),.0001,.009));
            dart*=smoothstep(join+.029,join+.045,y)*(1.-smoothstep(1.185,1.238,y));
            float line=cord(y-join-.031,.001,c)+.6*cord(y-join-.027,.00048,c);
            float stay=1.-smoothstep(join+.032-c,join+.032+c,y);
            float gathered=smoothstep(-b,b,side);
            float edge=cord(side,.002,b);
            float cuffTop=cord(h-regalia.z,.00118,a);
            float pick=cord(h-regalia.z+.004,.00064,a)+cord(h-.004,.00062,a);
            float feed=(clothRest.x+.72*clothRest.y)*245.;
            float stitch=.62+.38*cos(6.283*feed)*(1.-smoothstep(.16,.54,fwidth(feed)));
            float shade=1.-(.21*border+.196*dart+.15*line+.087*stay)*(1.-gathered);
            shade+=.143*stitch*cord(neck-.004,.00074,e);
            shade*=1.-.173*edge-gathered*(.245*cuffTop+.136*pick+.121*cuff);
            // The same weft relief and print cross the raised sleeve.
            // Preserve its changing brightness when recolouring it.
            vec3 luma=vec3(.213,.715,.072);
            float wash=dot(diffuseColor.rgb,luma)/max(.001,dot(tint,luma)*.828);
            yarn*=.912*clamp(wash,.57,1.53);
            braid=choice==3. || choice==5. ? braid : 0.;
            stripe=bead=0.;
            if(choice<1.) cuff=0.;
            else cuff=gathered;
            yarn*=shade;
            diffuseColor.rgb*=shade;
          }
          float bright=clamp(cuff+bead*edgeTape.z,0.,1.);
          float dark=clamp(stripe*(1.-cuff)+cuff*braid,0.,1.);
          diffuseColor.rgb=mix(diffuseColor.rgb,regaliaEdge*yarn,bright);
          diffuseColor.rgb=mix(diffuseColor.rgb,regaliaSeam*yarn,dark);
          roughnessFactor=mix(roughnessFactor,.294,gilt);
          metalnessFactor=mix(metalnessFactor,.804,gilt);
          diffuseColor.a=mix(diffuseColor.a,1.,max(bright,dark));
        }
        #include <lights_physical_fragment>`);
    },
  };
}
