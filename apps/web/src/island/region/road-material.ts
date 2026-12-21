// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The street, its paint, and its tyre wear share one depth sample. UVs
// encode the lateral offset in metres minus 32 and a longitudinal phase.
// Rows packs the finish and half-width instead of allocating a material
// per road. Filter narrow paint by its coverage of the screen pixel.
export const roadSurface = `
  if (faceUV.x < -2.5) {
    float kind = floor(storeys/32.);
    float w = storeys-32.*kind;
    bool flushRoad = kind>=8.;
    if(flushRoad) kind-=8.;
    float d = abs(faceUV.x+32.);
    vec2 fw = max(fwidth(faceUV),vec2(.001));
    vec2 st = sitePosition.xz;
    float grit = grainAt(st*.17);
    float patchy = grainAt(st*.0017)+.36*grainAt(st*.012);
    // Damp aggregate darkens in patches. Limit the effect to diffuse
    // colour so there is no mirror layer over dry streets or crosswalks.
    float damp=pavingWeather.x*clamp(.64+.63*patchy+.35*grit,.12,1.);
    diffuseColor.rgb*=1.-.34*damp;
    float dusting=pavingWeather.y*clamp(.77+.54*patchy+.31*grit,.2,1.);
    if (kind==4.) {
      vec2 joints = interval(abs(fract(vec2(d,faceUV.y))-.5),vec2(.492),fw);
      float kerb = 1.-smoothstep(.16-fw.x*.5,.16+fw.x*.5,d);
      diffuseColor.rgb *= (.86+.15*patchy+.22*grit+.14*kerb)*(.72+.28*joints.x*joints.y);
    } else {
      if(kind==6.) {
        vec2 paver=vec2((faceUV.x+32.)/.24+.5*mod(floor(faceUV.y),2.),faceUV.y);
        vec2 span=vec2(fw.x/.24,fw.y);
        float mortar=coverage(abs(fract(paver)-.5),vec2(.477,.457),span);
        float brick=(variation(floor(paver))-.5)*(1.-smoothstep(.22,1.,max(span.x,span.y)));
        diffuseColor.rgb=mix(vec3(.159,.115,.088),vec3(.326,.104,.062)*(1.+.39*brick),mortar);
      }
      float lane = kind==3. ? w*.5 : min(w*.55,2.35);
      float tracks = 1.-smoothstep(.04,.44+fw.x,abs(abs(d-lane)-.75));
      float gutter = smoothstep(w-.58,w,d);
      if(kind==6.)diffuseColor.rgb*=1.-.26*damp;
      else dusting*=mix(.56,.94,gutter)*(1.-.85*tracks/(1.+fw.x));
      diffuseColor.rgb *= .99+.16*patchy+.37*grit-.15*gutter-.105*tracks/(1.+fw.x);
      float stroke = min(1.,.155/fw.x);
      float white = 0.;
      float amber = 0.;
      if (kind==2. || kind==3.) {
        float line = abs(d-.15);
        amber = stroke*(1.-smoothstep(.077-.5*fw.x,.077+.5*fw.x,line));
        amber = mix(amber,min(1.,.30/fw.x)*(1.-smoothstep(.15-.5*fw.x,.15+.5*fw.x,d)),
          smoothstep(.15,.35,fw.x));
      }
      if (kind==2. || kind==3. || kind==7.) {
        float edge = w-(kind==2. && w>=5.65 ? 2.06 : .32);
        white = stroke*(1.-smoothstep(.065-.5*fw.x,.065+.5*fw.x,abs(d-edge)));
      }
      if (kind==3. && w>5.) {
        float dash = coverage(vec2(abs(d-w*.55),abs(fract(faceUV.y)-.5)),vec2(.068,.185),fw);
        white = max(white,stroke*dash);
      }
      if (kind==7. && w>=3.6) {
        float dash = coverage(vec2(d,abs(fract(faceUV.y)-.5)),vec2(.068,.185),fw);
        white = max(white,stroke*dash);
      }
      if (kind==5.) {
        float zebra = interval(vec2(abs(fract(d/1.06)-.5),0.),vec2(.26,.5),fw).x;
        white = zebra*(1.-smoothstep(w-.52,w-.35,d));
        white *= smoothstep(.04,.16,faceUV.y)*(1.-smoothstep(.84,.96,faceUV.y));
      }
      float wear = clamp(.76+grit*.23+patchy*.12,.46,.96);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.96,.62,.12),amber*wear);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.86,.84,.76),white*wear);
      if(flushRoad) diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.423,.405,.35),
        smoothstep(w-fw.x*.5,w+fw.x*.5,d));
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.862,.895),dusting*.72);
    if(night>.005 && streetGrid.z>0.){
      vec3 beam=poolOfLight(sitePosition);
      totalEmissiveRadiance+=beam*night*(.04+diffuseColor.rgb*.46);
    }
  }
`;
